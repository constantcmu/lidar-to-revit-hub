"""Generate sample_room.ply, sample_room.las, and sample_roomplan.json for testing LiDAR-to-Revit Hub."""
import json
import math
import os
import random

OUT_DIR = os.path.join(os.path.dirname(__file__), "samples")
os.makedirs(OUT_DIR, exist_ok=True)


def _frange(start: float, stop: float, step: float):
    val = start
    while val <= stop + 1e-6:
        yield val
        val += step


def _build_room_points() -> list[tuple[float, float, float, int, int, int]]:
    """Build a 5.0m x 4.0m x 2.8m Y-up ARKit room point cloud with door/window openings and noise."""
    random.seed(42)
    W, D, H = 5.0, 4.0, 2.8
    pts: list[tuple[float, float, float, int, int, int]] = []

    # Floor (Y-up like ARKit / Scaniverse)
    for x in _frange(-W / 2, W / 2, 0.12):
        for z in _frange(-D / 2, D / 2, 0.12):
            pts.append((
                x + random.uniform(-0.01, 0.01),
                random.uniform(-0.005, 0.005),
                z + random.uniform(-0.01, 0.01),
                92, 112, 132,
            ))

    # 4 Walls (North, South with door, West, East with window)
    for y in _frange(0.08, H, 0.12):
        for x in _frange(-W / 2, W / 2, 0.12):
            pts.append((x, y, -D / 2 + random.uniform(-0.008, 0.008), 42, 198, 184))
            if not (-0.45 < x < 0.45 and y < 2.1):
                pts.append((x, y, D / 2 + random.uniform(-0.008, 0.008), 46, 184, 200))
        for z in _frange(-D / 2, D / 2, 0.12):
            pts.append((-W / 2 + random.uniform(-0.008, 0.008), y, z, 62, 158, 220))
            if not (-0.75 < z < 0.75 and 0.95 < y < 2.15):
                pts.append((W / 2 + random.uniform(-0.008, 0.008), y, z, 62, 158, 220))

    # Stray noise points for Statistical Outlier Removal testing
    for _ in range(80):
        pts.append((
            random.uniform(-2.9, 2.9),
            random.uniform(0.0, 3.0),
            random.uniform(-2.4, 2.4),
            240, 88, 115,
        ))

    return pts


def generate_sample_ply(path: str, pts: list[tuple[float, float, float, int, int, int]]) -> None:
    with open(path, "w", encoding="utf-8") as f:
        f.write("ply\nformat ascii 1.0\n")
        f.write(f"element vertex {len(pts)}\n")
        f.write("property float x\nproperty float y\nproperty float z\n")
        f.write("property uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n")
        for p in pts:
            f.write(f"{p[0]:.4f} {p[1]:.4f} {p[2]:.4f} {p[3]} {p[4]} {p[5]}\n")
    print(f"Generated {path} ({len(pts)} points)")


def generate_sample_las(path: str, pts: list[tuple[float, float, float, int, int, int]]) -> None:
    try:
        import laspy
        import numpy as np
    except ImportError as exc:
        print(f"Warning: skipping .las generation ({exc}). Run with backend/.venv Python to generate .las.")
        return

    arr = np.asarray(pts, dtype=np.float64)
    header = laspy.LasHeader(point_format=2, version="1.4")
    header.scales = np.array([0.001, 0.001, 0.001])
    header.offsets = np.array([0.0, 0.0, 0.0])

    las = laspy.LasData(header)
    las.x = arr[:, 0]
    las.y = arr[:, 1]
    las.z = arr[:, 2]
    las.red = (arr[:, 3] * 257).astype(np.uint16)
    las.green = (arr[:, 4] * 257).astype(np.uint16)
    las.blue = (arr[:, 5] * 257).astype(np.uint16)
    las.write(path)
    print(f"Generated {path} ({len(pts)} points)")


def make_transform(tx: float, ty: float, tz: float, rot_y: float) -> list[float]:
    c, s = math.cos(rot_y), math.sin(rot_y)
    return [c, 0.0, -s, 0.0, 0.0, 1.0, 0.0, 0.0, s, 0.0, c, 0.0, tx, ty, tz, 1.0]


def generate_sample_roomplan(path: str) -> None:
    data = {
        "version": 2,
        "story": 0,
        "walls": [
            {"identifier": "wall-north", "dimensions": [5.0, 2.8, 0.0], "transform": make_transform(0.0, 1.4, -2.0, 0.0)},
            {"identifier": "wall-south", "dimensions": [5.0, 2.8, 0.0], "transform": make_transform(0.0, 1.4, 2.0, math.pi)},
            {"identifier": "wall-west", "dimensions": [4.0, 2.8, 0.0], "transform": make_transform(-2.5, 1.4, 0.0, math.pi / 2)},
            {"identifier": "wall-east", "dimensions": [4.0, 2.8, 0.0], "transform": make_transform(2.5, 1.4, 0.0, -math.pi / 2)},
        ],
        "doors": [
            {"identifier": "door-main", "parentIdentifier": "wall-south", "dimensions": [0.90, 2.10, 0.0], "transform": make_transform(0.0, 1.05, 2.0, math.pi)}
        ],
        "windows": [
            {"identifier": "window-east", "parentIdentifier": "wall-east", "dimensions": [1.50, 1.20, 0.0], "transform": make_transform(2.5, 1.55, 0.0, -math.pi / 2)}
        ],
        "openings": [],
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    print(f"Generated {path}")


if __name__ == "__main__":
    points = _build_room_points()
    generate_sample_ply(os.path.join(OUT_DIR, "sample_room.ply"), points)
    generate_sample_las(os.path.join(OUT_DIR, "sample_room.las"), points)
    generate_sample_roomplan(os.path.join(OUT_DIR, "sample_roomplan.json"))
