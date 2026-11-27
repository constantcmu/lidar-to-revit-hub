"""Convert Apple RoomPlan CapturedRoom JSON into IFC4 (METRE) with IfcOpeningElement for Revit."""
import json
import math
import ifcopenshell
import ifcopenshell.api


def _extract_wall_frame(item: dict, convert_z_up: bool, min_elev: float, align_floor_zero: bool) -> dict:
    m = item.get("transform", [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    dims = item.get("dimensions", [1.0, 2.8, 0.1])
    length = max(0.05, float(dims[0]))
    height = max(0.05, float(dims[1]))
    cx, cy, cz = float(m[12]), float(m[13]), float(m[14])

    if convert_z_up:
        cy_adj = cy - min_elev if align_floor_zero else cy
        px, py, pz = cx, -cz, cy_adj - height / 2.0
        dx, dy = float(m[0]), -float(m[2])
    else:
        cz_adj = cz - min_elev if align_floor_zero else cz
        px, py, pz = cx, cy, cz_adj - height / 2.0
        dx, dy = float(m[0]), float(m[1])

    norm = math.hypot(dx, dy) or 1.0
    return {"x": px, "y": py, "z": pz, "dx": dx / norm, "dy": dy / norm, "len": length, "ht": height}


def _point_to_segment_dist_2d(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    abx, aby = bx - ax, by - ay
    ab_len_sq = abx * abx + aby * aby
    if ab_len_sq <= 1e-9:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * abx + (py - ay) * aby) / ab_len_sq))
    proj_x = ax + t * abx
    proj_y = ay + t * aby
    return math.hypot(px - proj_x, py - proj_y)


def _find_nearest_wall(fr: dict, wall_records: list[dict]):
    if not wall_records:
        return None

    def score(rec: dict, parallel_only: bool) -> tuple[float, float] | None:
        wfr = rec["frame"]
        dot = abs(fr["dx"] * wfr["dx"] + fr["dy"] * wfr["dy"])
        if parallel_only and dot <= 0.7:
            return None
        half_l = wfr["len"] / 2.0
        ax = wfr["x"] - half_l * wfr["dx"]
        ay = wfr["y"] - half_l * wfr["dy"]
        bx = wfr["x"] + half_l * wfr["dx"]
        by = wfr["y"] + half_l * wfr["dy"]
        dist = _point_to_segment_dist_2d(fr["x"], fr["y"], ax, ay, bx, by)
        return (dist, -dot)

    parallel_candidates = []
    for rec in wall_records:
        s = score(rec, parallel_only=True)
        if s is not None:
            parallel_candidates.append((s, rec["entity"]))
    if parallel_candidates:
        parallel_candidates.sort(key=lambda item: item[0])
        return parallel_candidates[0][1]

    all_candidates = [(score(rec, parallel_only=False), rec["entity"]) for rec in wall_records]
    all_candidates.sort(key=lambda item: item[0])  # type: ignore[arg-type]
    return all_candidates[0][1]


def _make_local_placement(ifc, rel_to, x: float, y: float, z: float, dx: float, dy: float):
    pt = ifc.createIfcCartesianPoint((float(x), float(y), float(z)))
    z_dir = ifc.createIfcDirection((0.0, 0.0, 1.0))
    x_dir = ifc.createIfcDirection((float(dx), float(dy), 0.0))
    axis = ifc.createIfcAxis2Placement3D(pt, z_dir, x_dir)
    return ifc.createIfcLocalPlacement(rel_to, axis)


def _make_extruded_box_rep(ifc, body_ctx, length: float, thickness: float, height: float):
    p2d = ifc.createIfcCartesianPoint((0.0, 0.0))
    ax2d = ifc.createIfcAxis2Placement2D(p2d, None)
    profile = ifc.createIfcRectangleProfileDef("AREA", None, ax2d, float(length), float(thickness))
    origin = ifc.createIfcCartesianPoint((0.0, 0.0, 0.0))
    ax3d = ifc.createIfcAxis2Placement3D(origin, None, None)
    extrude_dir = ifc.createIfcDirection((0.0, 0.0, 1.0))
    solid = ifc.createIfcExtrudedAreaSolid(profile, ax3d, extrude_dir, float(height))
    shape = ifc.createIfcShapeRepresentation(body_ctx, "Body", "SweptSolid", [solid])
    return ifc.createIfcProductDefinitionShape(None, None, [shape])


def convert_roomplan_json_to_ifc(
    json_path: str,
    output_ifc_path: str,
    default_wall_thickness: float = 0.10,
    storey_elevation: float = 0.0,
    convert_y_up_to_z_up: bool = True,
    align_floor_zero: bool = True,
) -> dict:
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    if not isinstance(data, dict):
        raise ValueError("RoomPlan JSON must be an object.")

    ifc = ifcopenshell.api.run("project.create_file", version="IFC4")
    project = ifcopenshell.api.run("root.create_entity", ifc, ifc_class="IfcProject", name="LiDAR RoomPlan Project")

    # Explicit METRE IfcUnitAssignment for Autodesk Revit scale accuracy
    ifcopenshell.api.run("unit.assign_unit", ifc, length={"is_metric": True, "raw": "METERS"})

    model_ctx = ifcopenshell.api.run("context.add_context", ifc, context_type="Model")
    body_ctx = ifcopenshell.api.run(
        "context.add_context",
        ifc,
        context_type="Model",
        context_identifier="Body",
        target_view="MODEL_VIEW",
        parent=model_ctx,
    )

    site = ifcopenshell.api.run("root.create_entity", ifc, ifc_class="IfcSite", name="Site")
    building = ifcopenshell.api.run("root.create_entity", ifc, ifc_class="IfcBuilding", name="Scanned Building")
    storey = ifcopenshell.api.run("root.create_entity", ifc, ifc_class="IfcBuildingStorey", name="Level 1")
    storey.Elevation = float(storey_elevation)

    ifcopenshell.api.run("aggregate.assign_object", ifc, relating_object=project, products=[site])
    ifcopenshell.api.run("aggregate.assign_object", ifc, relating_object=site, products=[building])
    ifcopenshell.api.run("aggregate.assign_object", ifc, relating_object=building, products=[storey])

    origin_place = _make_local_placement(ifc, None, 0.0, 0.0, float(storey_elevation), 1.0, 0.0)
    storey.ObjectPlacement = origin_place

    walls_in = data.get("walls", [])
    if convert_y_up_to_z_up:
        min_elev = min(
            (float(w["transform"][13]) - float(w["dimensions"][1]) / 2.0 for w in walls_in if "transform" in w),
            default=0.0,
        )
    else:
        min_elev = min(
            (float(w["transform"][14]) - float(w["dimensions"][1]) / 2.0 for w in walls_in if "transform" in w),
            default=0.0,
        )

    wall_map: dict[str, object] = {}
    wall_records: list[dict] = []
    counts = {"walls": 0, "doors": 0, "windows": 0, "openings": 0}

    for idx, w in enumerate(walls_in):
        fr = _extract_wall_frame(w, convert_y_up_to_z_up, min_elev, align_floor_zero)
        wall = ifcopenshell.api.run("root.create_entity", ifc, ifc_class="IfcWall", name=f"Wall_{idx + 1}")
        wall.ObjectPlacement = _make_local_placement(ifc, origin_place, fr["x"], fr["y"], fr["z"], fr["dx"], fr["dy"])
        wall.Representation = _make_extruded_box_rep(ifc, body_ctx, fr["len"], default_wall_thickness, fr["ht"])
        ifcopenshell.api.run("spatial.assign_container", ifc, relating_structure=storey, products=[wall])
        if w.get("identifier"):
            wall_map[w["identifier"]] = wall
        wall_records.append({"entity": wall, "frame": fr})
        counts["walls"] += 1

    def add_opening_and_fill(item: dict, kind: str, idx: int):
        fr = _extract_wall_frame(item, convert_y_up_to_z_up, min_elev, align_floor_zero)
        opening = ifcopenshell.api.run(
            "root.create_entity", ifc, ifc_class="IfcOpeningElement", name=f"Opening_{kind}_{idx + 1}"
        )
        opening.ObjectPlacement = _make_local_placement(ifc, origin_place, fr["x"], fr["y"], fr["z"], fr["dx"], fr["dy"])
        opening.Representation = _make_extruded_box_rep(ifc, body_ctx, fr["len"], default_wall_thickness + 0.06, fr["ht"])
        counts["openings"] += 1

        host_wall = wall_map.get(item.get("parentIdentifier")) or _find_nearest_wall(fr, wall_records)
        if host_wall is not None:
            ifcopenshell.api.run("feature.add_feature", ifc, feature=opening, element=host_wall)

        if kind in ("Door", "Window"):
            ifc_cls = "IfcDoor" if kind == "Door" else "IfcWindow"
            elem = ifcopenshell.api.run("root.create_entity", ifc, ifc_class=ifc_cls, name=f"{kind}_{idx + 1}")
            elem.ObjectPlacement = _make_local_placement(ifc, origin_place, fr["x"], fr["y"], fr["z"], fr["dx"], fr["dy"])
            elem.Representation = _make_extruded_box_rep(
                ifc, body_ctx, fr["len"], max(0.04, default_wall_thickness * 0.5), fr["ht"]
            )
            elem.OverallHeight = float(fr["ht"])
            elem.OverallWidth = float(fr["len"])
            ifcopenshell.api.run("spatial.assign_container", ifc, relating_structure=storey, products=[elem])
            ifcopenshell.api.run("feature.add_filling", ifc, opening=opening, element=elem)
            counts["doors" if kind == "Door" else "windows"] += 1

    for i, d in enumerate(data.get("doors", [])):
        add_opening_and_fill(d, "Door", i)
    for i, win in enumerate(data.get("windows", [])):
        add_opening_and_fill(win, "Window", i)
    for i, op in enumerate(data.get("openings", [])):
        add_opening_and_fill(op, "Opening", i)

    ifc.write(output_ifc_path)
    return {
        **counts,
        "wall_thickness_m": float(default_wall_thickness),
        "schema": "IFC4",
        "unit": "METRE",
    }
