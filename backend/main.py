import json
import os
import shutil
import uuid
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from database import (
    STORAGE_DIR,
    create_project,
    delete_project,
    get_project,
    init_db,
    list_projects,
    update_project,
)
from models import PointCloudProcessRequest, RoomPlanToIfcRequest
from services.pointcloud import inspect_pointcloud_count, process_pointcloud_to_e57
from services.roomplan_ifc import convert_roomplan_json_to_ifc

app = FastAPI(title="LiDAR-to-Revit Hub API", version="0.1.0")
init_db()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_origin_regex=r"https://.*\.github\.io",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    allow_private_network=True,
)


@app.middleware("http")
async def add_private_network_header(request: Request, call_next):
    response = await call_next(request)
    # Required for HTTPS GitHub Pages -> http://localhost:8000 preflight in Chrome/Edge
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "lidar-to-revit-backend"}


@app.get("/api/projects")
def api_list_projects():
    return {"projects": list_projects()}


@app.post("/api/projects/upload")
async def api_upload_project(
    file: UploadFile = File(...),
    project_name: str | None = Form(default=None),
    scan_date: str | None = Form(default=None),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".ply", ".las", ".laz", ".json"):
        raise HTTPException(status_code=400, detail="Unsupported file type. Use .ply, .las, .laz, or .json")

    pid = str(uuid.uuid4())[:8]
    proj_dir = os.path.join(STORAGE_DIR, pid)
    os.makedirs(proj_dir, exist_ok=True)
    raw_path = os.path.join(proj_dir, f"raw{ext}")

    content = await file.read()
    with open(raw_path, "wb") as f:
        f.write(content)

    file_type = "roomplan" if ext == ".json" else "pointcloud"
    point_count = 0
    metadata: dict = {}

    try:
        if file_type == "roomplan":
            parsed = json.loads(content.decode("utf-8"))
            if not isinstance(parsed, dict) or not any(
                isinstance(parsed.get(k), list) for k in ("walls", "doors", "windows", "openings")
            ):
                raise ValueError("Invalid RoomPlan JSON: expected object with walls/doors/windows/openings lists.")
            metadata = {
                "walls": len(parsed.get("walls", [])),
                "doors": len(parsed.get("doors", [])),
                "windows": len(parsed.get("windows", [])),
                "openings": len(parsed.get("openings", [])),
            }
        else:
            point_count = inspect_pointcloud_count(raw_path)
            metadata = {"raw_points": point_count}
    except (ValueError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        shutil.rmtree(proj_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        shutil.rmtree(proj_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=f"Failed to read uploaded file: {exc}") from exc

    rec = create_project({
        "id": pid,
        "name": (project_name or "").strip() or file.filename or f"scan_{pid}{ext}",
        "file_type": file_type,
        "original_filename": file.filename or f"raw{ext}",
        "raw_path": raw_path,
        "preview_path": raw_path if ext in (".ply", ".json") else None,
        "point_count": point_count,
        "file_size_bytes": len(content),
        "status": "uploaded",
        "metadata": metadata,
        "scan_date": scan_date,
    })
    return rec


@app.delete("/api/projects/{project_id}")
def api_delete_project(project_id: str):
    proj = get_project(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")

    raw_path = proj.get("raw_path")
    if raw_path:
        proj_dir = os.path.abspath(os.path.dirname(raw_path))
        storage_root = os.path.abspath(STORAGE_DIR)
        try:
            if os.path.commonpath([storage_root, proj_dir]) == storage_root and proj_dir != storage_root:
                shutil.rmtree(proj_dir, ignore_errors=True)
        except ValueError:
            pass

    delete_project(project_id)
    return {"deleted": project_id}


@app.post("/api/process/pointcloud")
def api_process_pointcloud(req: PointCloudProcessRequest):
    proj = get_project(req.project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("file_type") != "pointcloud":
        raise HTTPException(status_code=400, detail="Project is not a point cloud (.ply, .las, .laz)")

    proj_dir = os.path.dirname(proj["raw_path"])
    preview_ply = os.path.join(proj_dir, "preview.ply")
    export_e57 = os.path.join(proj_dir, "revit_export.e57")

    try:
        stats = process_pointcloud_to_e57(
            input_path=proj["raw_path"],
            preview_ply_path=preview_ply,
            output_e57_path=export_e57,
            voxel_size=req.voxel_size,
            remove_outliers=req.remove_outliers,
            nb_neighbors=req.nb_neighbors,
            std_ratio=req.std_ratio,
            convert_y_up_to_z_up=req.convert_y_up_to_z_up,
            origin_alignment=req.origin_alignment,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    updated = update_project(
        req.project_id,
        preview_path=preview_ply,
        export_path=export_e57,
        point_count=stats["processed_points"],
        status="ready_e57",
        metadata_json=json.dumps(stats),
    )
    return {"project": updated, "stats": stats}


@app.post("/api/process/roomplan-to-ifc")
def api_process_roomplan(req: RoomPlanToIfcRequest):
    proj = get_project(req.project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.get("file_type") != "roomplan":
        raise HTTPException(status_code=400, detail="Project is not a RoomPlan JSON")

    proj_dir = os.path.dirname(proj["raw_path"])
    export_ifc = os.path.join(proj_dir, "revit_roomplan_metre.ifc")

    try:
        counts = convert_roomplan_json_to_ifc(
            json_path=proj["raw_path"],
            output_ifc_path=export_ifc,
            default_wall_thickness=req.default_wall_thickness,
            storey_elevation=req.storey_elevation,
            convert_y_up_to_z_up=req.convert_y_up_to_z_up,
            align_floor_zero=req.align_floor_zero,
        )
    except (ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    updated = update_project(
        req.project_id,
        export_path=export_ifc,
        status="ready_ifc",
        metadata_json=json.dumps(counts),
    )
    return {"project": updated, "counts": counts}


@app.get("/api/files/{project_id}/{kind}")
def api_get_file(project_id: str, kind: str):
    if kind not in ("preview", "export", "raw"):
        raise HTTPException(status_code=400, detail="kind must be 'preview', 'export', or 'raw'")

    proj = get_project(project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")

    if kind == "preview":
        path = proj.get("preview_path")
    elif kind == "export":
        path = proj.get("export_path")
    else:
        path = proj.get("raw_path")

    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not generated yet")

    stem = os.path.splitext(proj.get("original_filename") or f"scan_{project_id}")[0]
    ext = os.path.splitext(path)[1]
    if kind == "export":
        download_name = f"{stem}_revit{ext}"
    elif kind == "preview":
        download_name = f"{stem}_preview{ext}"
    else:
        download_name = proj.get("original_filename") or os.path.basename(path)

    return FileResponse(path, filename=download_name)
