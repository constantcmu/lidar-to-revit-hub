"""Point Cloud processing pipeline: PLY/LAS/LAZ -> Open3D clean -> Z-up E57 for Revit + Y-up PLY preview."""
import os
import numpy as np
import open3d as o3d


def inspect_pointcloud_count(path: str) -> int:
    """Return total point count of a PLY/LAS/LAZ file and validate it is non-empty."""
    ext = os.path.splitext(path)[1].lower()
    if ext in (".las", ".laz"):
        import laspy

        with laspy.open(path) as reader:
            count = int(reader.header.point_count)
    else:
        pcd = o3d.io.read_point_cloud(path)
        count = len(pcd.points)

    if count <= 0:
        raise ValueError("Point cloud file contains 0 points.")
    return count


def _load_las_laz(path: str) -> o3d.geometry.PointCloud:
    import laspy

    las = laspy.read(path)
    pts = np.vstack((las.x, las.y, las.z)).T.astype(np.float64)
    pcd = o3d.geometry.PointCloud()
    pcd.points = o3d.utility.Vector3dVector(pts)
    if hasattr(las, "red") and hasattr(las, "green") and hasattr(las, "blue"):
        r = np.asarray(las.red, dtype=np.float64)
        g = np.asarray(las.green, dtype=np.float64)
        b = np.asarray(las.blue, dtype=np.float64)
        scale = 65535.0 if max(r.max(initial=1), g.max(initial=1), b.max(initial=1)) > 255 else 255.0
        pcd.colors = o3d.utility.Vector3dVector(np.vstack((r, g, b)).T / scale)
    return pcd


def process_pointcloud_to_e57(
    input_path: str,
    preview_ply_path: str,
    output_e57_path: str,
    voxel_size: float = 0.015,
    remove_outliers: bool = True,
    nb_neighbors: int = 20,
    std_ratio: float = 2.0,
    convert_y_up_to_z_up: bool = True,
    origin_alignment: str = "floor_center",
) -> dict:
    ext = os.path.splitext(input_path)[1].lower()
    if ext in (".las", ".laz"):
        pcd = _load_las_laz(input_path)
    else:
        pcd = o3d.io.read_point_cloud(input_path)

    raw_count = len(pcd.points)
    if raw_count == 0:
        raise ValueError("Empty point cloud file.")

    if voxel_size > 0:
        pcd = pcd.voxel_down_sample(voxel_size=voxel_size)

    if remove_outliers and len(pcd.points) > nb_neighbors:
        pcd, _ = pcd.remove_statistical_outlier(nb_neighbors=nb_neighbors, std_ratio=std_ratio)

    pts_zup = np.asarray(pcd.points, dtype=np.float64)
    if len(pts_zup) == 0:
        raise ValueError("All points were filtered out during processing.")

    if convert_y_up_to_z_up:
        # ARKit / Three.js (X, Y-up, Z) -> Revit (X, -Z, Y)
        pts_zup = np.column_stack((pts_zup[:, 0], -pts_zup[:, 2], pts_zup[:, 1]))

    # Origin alignment in Z-up space for Revit Auto - Origin to Origin (Z = 0 at floor)
    min_b = pts_zup.min(axis=0)
    max_b = pts_zup.max(axis=0)
    if origin_alignment == "floor_center":
        offset = np.array([(min_b[0] + max_b[0]) / 2.0, (min_b[1] + max_b[1]) / 2.0, min_b[2]])
        pts_zup = pts_zup - offset
    elif origin_alignment == "room_corner":
        pts_zup = pts_zup - min_b

    pts_zup = np.ascontiguousarray(pts_zup, dtype=np.float64)

    # Export Z-up .E57 using pye57 for Autodesk Revit
    import pye57

    data: dict[str, np.ndarray] = {
        "cartesianX": pts_zup[:, 0],
        "cartesianY": pts_zup[:, 1],
        "cartesianZ": pts_zup[:, 2],
    }
    if pcd.has_colors():
        cols = np.clip(np.asarray(pcd.colors) * 255.0, 0, 255).astype(np.uint8)
        data["colorRed"] = np.ascontiguousarray(cols[:, 0])
        data["colorGreen"] = np.ascontiguousarray(cols[:, 1])
        data["colorBlue"] = np.ascontiguousarray(cols[:, 2])

    with pye57.E57(output_e57_path, mode="w") as e57:
        e57.write_scan_raw(data)

    # Convert aligned Z-up points back to Y-up for Three.js web preview (floor at Y = 0)
    pts_yup = np.column_stack((pts_zup[:, 0], pts_zup[:, 2], -pts_zup[:, 1]))
    preview_pcd = o3d.geometry.PointCloud()
    preview_pcd.points = o3d.utility.Vector3dVector(pts_yup)
    if pcd.has_colors():
        preview_pcd.colors = pcd.colors
    o3d.io.write_point_cloud(preview_ply_path, preview_pcd, write_ascii=False)

    return {
        "raw_points": raw_count,
        "processed_points": len(pts_zup),
        "bounds_m": (pts_zup.max(axis=0) - pts_zup.min(axis=0)).round(3).tolist(),
        "voxel_size": voxel_size,
        "remove_outliers": remove_outliers,
        "origin_alignment": origin_alignment,
        "export_up_axis": "Z-up",
        "preview_up_axis": "Y-up",
    }
