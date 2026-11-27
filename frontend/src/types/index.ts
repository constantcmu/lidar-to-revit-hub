export type AppMode = 'backend' | 'standalone';

export type FileCategory = 'pointcloud' | 'roomplan' | 'glb' | 'demo';

export type OriginAlignment = 'floor_center' | 'room_corner' | 'none';

export type CameraPreset = '3d' | 'top' | 'front' | 'reset';

export interface RoomPlanSurface {
  identifier?: string;
  parentIdentifier?: string | null;
  dimensions: [number, number, number];
  transform: number[];
}

export interface RoomPlanData {
  version?: number;
  story?: number;
  walls: RoomPlanSurface[];
  doors: RoomPlanSurface[];
  windows: RoomPlanSurface[];
  openings?: RoomPlanSurface[];
}

export interface PointCloudData {
  positions: Float32Array;
  colors: Float32Array | null;
  count: number;
}

export interface ProjectMetadata {
  raw_points?: number;
  processed_points?: number;
  bounds_m?: [number, number, number];
  voxel_size?: number;
  remove_outliers?: boolean;
  origin_alignment?: OriginAlignment;
  export_up_axis?: string;
  preview_up_axis?: string;
  walls?: number;
  doors?: number;
  windows?: number;
  openings?: number;
  wall_thickness_m?: number;
  schema?: string;
  unit?: string;
}

export interface BackendProjectRecord {
  id: string;
  name: string;
  file_type: 'pointcloud' | 'roomplan';
  original_filename: string;
  raw_path: string;
  preview_path?: string | null;
  export_path?: string | null;
  point_count: number;
  file_size_bytes: number;
  status: string;
  metadata_json?: string;
  metadata?: ProjectMetadata;
  scan_date?: string | null;
  created_at: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  file_type: FileCategory;
  original_filename: string;
  point_count: number;
  file_size_bytes: number;
  status: string;
  scan_date?: string | null;
  created_at: string;
  preview_path?: string | null;
  export_path?: string | null;
  metadata?: ProjectMetadata;
  source: 'backend' | 'local';
  pointCloud?: PointCloudData;
  roomPlan?: RoomPlanData;
  glbBuffer?: ArrayBuffer;
}

export interface Measurement {
  id: string;
  start: [number, number, number];
  end: [number, number, number];
  distanceM: number;
}

export interface PointCloudProcessParams {
  voxel_size: number;
  remove_outliers: boolean;
  nb_neighbors: number;
  std_ratio: number;
  convert_y_up_to_z_up: boolean;
  origin_alignment: OriginAlignment;
}

export interface RoomPlanProcessParams {
  default_wall_thickness: number;
  storey_elevation: number;
  convert_y_up_to_z_up: boolean;
  align_floor_zero: boolean;
}
