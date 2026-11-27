import { useEffect, useState } from 'react';
import { Download, Layers, Loader2, Ruler, Sparkles, Trash2 } from 'lucide-react';
import type {
  AppMode,
  Measurement,
  OriginAlignment,
  PointCloudProcessParams,
  ProjectItem,
  RoomPlanProcessParams,
} from '../types';

interface ExportPanelProps {
  mode: AppMode;
  project: ProjectItem | null;
  wallThickness: number;
  onWallThicknessChange: (val: number) => void;
  processing: boolean;
  className?: string;
  onProcessPointCloud: (params: PointCloudProcessParams) => void;
  onExportClientPly: (voxelSize: number, convertZUp: boolean, originAlignment: OriginAlignment) => void;
  onProcessRoomPlan: (params: RoomPlanProcessParams) => void;
  onExportClientIfc: (wallThickness: number, convertZUp: boolean, alignFloorZero: boolean) => void;
  onDownloadBackendExport: () => void;
  measurements: Measurement[];
  onRemoveMeasurement: (id: string) => void;
  onClearMeasurements: () => void;
}

export function ExportPanel({
  mode,
  project,
  wallThickness,
  onWallThicknessChange,
  processing,
  className = 'flex w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900/70',
  onProcessPointCloud,
  onExportClientPly,
  onProcessRoomPlan,
  onExportClientIfc,
  onDownloadBackendExport,
  measurements,
  onRemoveMeasurement,
  onClearMeasurements,
}: ExportPanelProps) {
  const [tab, setTab] = useState<'pointcloud' | 'roomplan'>('pointcloud');

  // Point Cloud params
  const [voxelSize, setVoxelSize] = useState(0.015);
  const [removeOutliers, setRemoveOutliers] = useState(true);
  const [convertZUpPc, setConvertZUpPc] = useState(true);
  const [originAlignment, setOriginAlignment] = useState<OriginAlignment>('floor_center');

  // RoomPlan params
  const [storeyElevation, setStoreyElevation] = useState(0.0);
  const [convertZUpRp, setConvertZUpRp] = useState(true);
  const [alignFloorZero, setAlignFloorZero] = useState(true);

  useEffect(() => {
    if (project?.file_type === 'roomplan') {
      setTab('roomplan');
    } else if (project?.file_type === 'pointcloud') {
      setTab('pointcloud');
    }
  }, [project?.id, project?.file_type]);

  const isBackendProject = mode === 'backend' && project?.source === 'backend';
  const hasPcData = Boolean(project?.pointCloud) || project?.file_type === 'pointcloud';
  const hasRpData = Boolean(project?.roomPlan) || project?.file_type === 'roomplan';

  return (
    <aside className={className}>
      <div className="border-b border-slate-800 p-3">
        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <Layers className="h-4 w-4 text-cyan-400" />
          <span>Revit Export Pipeline</span>
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('pointcloud')}
            className={`rounded-md py-1.5 font-medium transition ${
              tab === 'pointcloud' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Point Cloud → .E57
          </button>
          <button
            type="button"
            onClick={() => setTab('roomplan')}
            className={`rounded-md py-1.5 font-medium transition ${
              tab === 'roomplan' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            RoomPlan → .IFC
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
        {tab === 'pointcloud' ? (
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>Voxel Size (m)</span>
                <span className="font-mono text-cyan-300">{voxelSize.toFixed(3)} m</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.1}
                step={0.005}
                value={voxelSize}
                onChange={(e) => setVoxelSize(parseFloat(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span className="text-slate-300">Outlier Removal (Open3D)</span>
              <input
                type="checkbox"
                checked={removeOutliers}
                onChange={(e) => setRemoveOutliers(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span className="text-slate-300">Convert Y-up → Z-up (Revit)</span>
              <input
                type="checkbox"
                checked={convertZUpPc}
                onChange={(e) => setConvertZUpPc(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>

            <div>
              <label className="mb-1 block text-slate-300">Origin Alignment (Z = 0)</label>
              <select
                value={originAlignment}
                onChange={(e) => setOriginAlignment(e.target.value as OriginAlignment)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
              >
                <option value="floor_center">Floor Center (Auto Origin)</option>
                <option value="room_corner">Room Corner (Min X, Y, Z=0)</option>
                <option value="none">Keep Original Origin</option>
              </select>
            </div>

            {isBackendProject && project?.file_type === 'pointcloud' ? (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() =>
                    onProcessPointCloud({
                      voxel_size: voxelSize,
                      remove_outliers: removeOutliers,
                      nb_neighbors: 20,
                      std_ratio: 2.0,
                      convert_y_up_to_z_up: convertZUpPc,
                      origin_alignment: originAlignment,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 font-medium text-white transition hover:bg-cyan-500 disabled:opacity-50"
                >
                  {processing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>Process & Generate .E57</span>
                </button>

                {project.status === 'ready_e57' && (
                  <button
                    type="button"
                    onClick={onDownloadBackendExport}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white transition hover:bg-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .E57 for Revit</span>
                  </button>
                )}

                {project.metadata?.bounds_m && (
                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-400">
                    <div>
                      Points: {project.metadata.raw_points?.toLocaleString()} →{' '}
                      <strong className="text-emerald-300">
                        {project.metadata.processed_points?.toLocaleString()}
                      </strong>
                    </div>
                    <div className="mt-0.5 font-mono">
                      Bounds (m): {project.metadata.bounds_m.join(' × ')}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={!hasPcData || !project?.pointCloud}
                  onClick={() => onExportClientPly(voxelSize, convertZUpPc, originAlignment)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 font-medium text-white transition hover:bg-amber-500 disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Cleaned .PLY (Browser)</span>
                </button>
                <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 text-[11px] text-slate-400">
                  ต้องการไฟล์ <strong className="text-slate-200">.E57</strong> สำหรับ Revit? เชื่อมต่อ
                  Python Backend ในเมนู <strong>Settings</strong>
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>Default Wall Thickness (m)</span>
                <span className="font-mono text-cyan-300">{wallThickness.toFixed(2)} m</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.4}
                step={0.01}
                value={wallThickness}
                onChange={(e) => onWallThicknessChange(parseFloat(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-300">Storey Elevation (m)</label>
              <input
                type="number"
                step={0.1}
                value={storeyElevation}
                onChange={(e) => setStoreyElevation(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span className="text-slate-300">Convert Y-up → Z-up</span>
              <input
                type="checkbox"
                checked={convertZUpRp}
                onChange={(e) => setConvertZUpRp(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span className="text-slate-300">Align Floor to Z = 0</span>
              <input
                type="checkbox"
                checked={alignFloorZero}
                onChange={(e) => setAlignFloorZero(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>

            {isBackendProject && project?.file_type === 'roomplan' ? (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() =>
                    onProcessRoomPlan({
                      default_wall_thickness: wallThickness,
                      storey_elevation: storeyElevation,
                      convert_y_up_to_z_up: convertZUpRp,
                      align_floor_zero: alignFloorZero,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 font-medium text-white transition hover:bg-cyan-500 disabled:opacity-50"
                >
                  {processing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>Generate .IFC (IfcOpenShell)</span>
                </button>

                {project.status === 'ready_ifc' && (
                  <button
                    type="button"
                    onClick={onDownloadBackendExport}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white transition hover:bg-emerald-500"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download .IFC (IFC4 METRE)</span>
                  </button>
                )}

                {project.metadata && (
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-300">
                    <span>Walls: {project.metadata.walls ?? 0}</span>
                    <span>Doors: {project.metadata.doors ?? 0}</span>
                    <span>Windows: {project.metadata.windows ?? 0}</span>
                    <span>Openings: {project.metadata.openings ?? 0}</span>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={!hasRpData || !project?.roomPlan}
                onClick={() => onExportClientIfc(wallThickness, convertZUpRp, alignFloorZero)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 font-medium text-white transition hover:bg-emerald-500 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .IFC4 (Browser)</span>
              </button>
            )}
          </div>
        )}

        {/* 2-Point Measurements Section */}
        <div className="border-t border-slate-800 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Ruler className="h-3.5 w-3.5 text-emerald-400" />
              Measurements ({measurements.length})
            </span>
            {measurements.length > 0 && (
              <button
                type="button"
                onClick={onClearMeasurements}
                className="text-[11px] text-slate-400 hover:text-rose-400"
              >
                Clear All
              </button>
            )}
          </div>

          {measurements.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              เปิดโหมด <strong>2-Point Measure</strong> ด้านบน แล้วคลิก 2 จุดบนโมเดลเพื่อวัดระยะ
            </p>
          ) : (
            <div className="space-y-1.5">
              {measurements.map((m, idx) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5"
                >
                  <div>
                    <span className="text-slate-400">#{idx + 1}</span>{' '}
                    <span className="font-mono font-semibold text-emerald-300">
                      {m.distanceM.toFixed(3)} m
                    </span>{' '}
                    <span className="text-[11px] text-slate-500">
                      ({(m.distanceM * 100).toFixed(1)} cm)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveMeasurement(m.id)}
                    className="rounded p-1 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
