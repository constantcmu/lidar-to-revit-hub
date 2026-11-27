from typing import Literal
from pydantic import BaseModel, Field


class PointCloudProcessRequest(BaseModel):
    project_id: str
    voxel_size: float = Field(default=0.015, ge=0.0, le=0.5)
    remove_outliers: bool = True
    nb_neighbors: int = Field(default=20, ge=5, le=100)
    std_ratio: float = Field(default=2.0, ge=0.5, le=5.0)
    convert_y_up_to_z_up: bool = True
    origin_alignment: Literal["floor_center", "room_corner", "none"] = "floor_center"


class RoomPlanToIfcRequest(BaseModel):
    project_id: str
    default_wall_thickness: float = Field(default=0.10, ge=0.04, le=0.60)
    storey_elevation: float = 0.0
    convert_y_up_to_z_up: bool = True
    align_floor_zero: bool = True
