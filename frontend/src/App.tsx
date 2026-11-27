import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Camera, FolderKanban, Layers } from 'lucide-react';
import { ExportPanel } from './components/ExportPanel';
import { HeaderBar } from './components/HeaderBar';
import { ProjectSidebar } from './components/ProjectSidebar';
import { ScanCaptureModal } from './components/ScanCaptureModal';
import { SettingsModal } from './components/SettingsModal';
import { Viewer3D } from './components/Viewer3D';
import {
  checkHealth,
  deleteProject,
  fetchPreviewBuffer,
  fetchPreviewJson,
  getFileUrl,
  listProjects,
  normalizeBaseUrl,
  processPointCloud,
  processRoomPlanToIfc,
  uploadProject,
} from './services/api';
import type {
  AppMode,
  BackendProjectRecord,
  Measurement,
  OriginAlignment,
  PointCloudProcessParams,
  ProjectItem,
  RoomPlanProcessParams,
} from './types';
import { generateCleanedPLY, generateClientIFC4, triggerDownload } from './utils/clientExporters';
import { createDemoRoom } from './utils/demoRoom';
import { parsePlyBuffer, parseRoomPlanText } from './utils/parsers';

const STORAGE_KEY_API_URL = 'lidar_revit_api_url';
const DEFAULT_API_URL = 'http://localhost:8000';

function mapBackendRecord(rec: BackendProjectRecord): ProjectItem {
  return {
    id: rec.id,
    name: rec.name,
    file_type: rec.file_type,
    original_filename: rec.original_filename,
    point_count: rec.point_count,
    file_size_bytes: rec.file_size_bytes,
    status: rec.status,
    scan_date: rec.scan_date,
    created_at: rec.created_at,
    preview_path: rec.preview_path,
    export_path: rec.export_path,
    metadata: rec.metadata,
    source: 'backend',
  };
}

export default function App() {
  const [apiUrl, setApiUrl] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY_API_URL) || DEFAULT_API_URL,
  );
  const [mode, setMode] = useState<AppMode>('standalone');
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'viewer' | 'projects' | 'export'>('viewer');
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [wallThickness, setWallThickness] = useState(0.1);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [toast, setToast] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDemoRoom = useCallback(() => {
    const demo = createDemoRoom();
    const demoId = `demo-${Date.now()}`;
    const demoItem: ProjectItem = {
      id: demoId,
      name: 'Demo Room (5m × 4m × 2.8m)',
      file_type: 'demo',
      original_filename: 'demo_room.ply',
      point_count: demo.pointCloud.count,
      file_size_bytes: demo.fileSizeBytes,
      status: 'demo',
      scan_date: new Date().toISOString(),
      created_at: new Date().toISOString(),
      metadata: {
        raw_points: demo.pointCloud.count,
        walls: demo.roomPlan.walls.length,
        doors: demo.roomPlan.doors.length,
        windows: demo.roomPlan.windows.length,
        openings: demo.roomPlan.openings?.length ?? 0,
      },
      source: 'local',
      pointCloud: demo.pointCloud,
      roomPlan: demo.roomPlan,
    };
    setProjects((prev) => [demoItem, ...prev.filter((p) => !p.id.startsWith('demo-'))]);
    setActiveProjectId(demoId);
    setMeasurements([]);
    setMobileTab('viewer');
    showToast('Loaded built-in 3D Demo Room (Point Cloud + RoomPlan)');
  }, [showToast]);

  const handleSimulatedScan = useCallback(
    (name: string, width: number, depth: number, height: number) => {
      const sim = createDemoRoom(width, depth, height);
      const simId = `sim-${Date.now()}`;
      const simItem: ProjectItem = {
        id: simId,
        name: `${name} (${width}m × ${depth}m × ${height}m)`,
        file_type: 'demo',
        original_filename: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'simulated_room'}.ply`,
        point_count: sim.pointCloud.count,
        file_size_bytes: sim.fileSizeBytes,
        status: 'demo',
        scan_date: new Date().toISOString(),
        created_at: new Date().toISOString(),
        metadata: {
          raw_points: sim.pointCloud.count,
          walls: sim.roomPlan.walls.length,
          doors: sim.roomPlan.doors.length,
          windows: sim.roomPlan.windows.length,
          openings: sim.roomPlan.openings?.length ?? 0,
        },
        source: 'local',
        pointCloud: sim.pointCloud,
        roomPlan: sim.roomPlan,
      };
      setProjects((prev) => [simItem, ...prev]);
      setActiveProjectId(simId);
      setMeasurements([]);
      setMobileTab('viewer');
      showToast(`Generated simulated scan: ${simItem.name}`);
    },
    [showToast],
  );

  const loadPreviewForProject = useCallback(
    async (item: ProjectItem, targetUrl: string) => {
      if (item.source !== 'backend' || !item.preview_path) return;
      if (item.pointCloud || item.roomPlan) return;

      try {
        if (item.file_type === 'roomplan') {
          const rp = await fetchPreviewJson(targetUrl, item.id);
          setProjects((prev) => prev.map((p) => (p.id === item.id ? { ...p, roomPlan: rp } : p)));
        } else if (item.file_type === 'pointcloud') {
          const buf = await fetchPreviewBuffer(targetUrl, item.id);
          const pc = parsePlyBuffer(buf);
          setProjects((prev) => prev.map((p) => (p.id === item.id ? { ...p, pointCloud: pc } : p)));
        }
      } catch (err) {
        showToast(
          `Preview load failed: ${err instanceof Error ? err.message : String(err)}`,
          'error',
        );
      }
    },
    [showToast],
  );

  const connectToBackend = useCallback(
    async (targetUrl: string, silentIfOffline = false): Promise<boolean> => {
      const normalized = normalizeBaseUrl(targetUrl) || DEFAULT_API_URL;
      const ok = await checkHealth(normalized);
      if (!ok) {
        setMode('standalone');
        if (!silentIfOffline) {
          showToast(`Cannot reach ${normalized} — running in Standalone Mode`, 'error');
        }
        return false;
      }

      setMode('backend');
      try {
        const recs = await listProjects(normalized);
        const mapped = recs.map(mapBackendRecord);
        setProjects(mapped);
        if (mapped.length > 0) {
          setActiveProjectId(mapped[0].id);
          void loadPreviewForProject(mapped[0], normalized);
        } else {
          loadDemoRoom();
        }
        if (!silentIfOffline) {
          showToast(`Connected to Backend (${normalized})`);
        }
      } catch (err) {
        showToast(
          `Failed to load projects: ${err instanceof Error ? err.message : String(err)}`,
          'error',
        );
      }
      return true;
    },
    [loadDemoRoom, loadPreviewForProject, showToast],
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const ok = await connectToBackend(apiUrl, true);
      if (mounted && !ok) {
        loadDemoRoom();
      }
    })();
    return () => {
      mounted = false;
    };
    // Run initial auto-detect once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const handleSelectProject = (id: string) => {
    setActiveProjectId(id);
    setMeasurements([]);
    setMobileTab('viewer');
    const found = projects.find((p) => p.id === id);
    if (found && mode === 'backend') {
      void loadPreviewForProject(found, apiUrl);
    }
  };

  const handleUploadFiles = async (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    try {
      for (const file of files) {
        const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
        if (!['ply', 'las', 'laz', 'glb', 'json'].includes(ext)) {
          showToast(`Unsupported file: ${file.name}`, 'error');
          continue;
        }

        if (ext === 'glb') {
          const buf = await file.arrayBuffer();
          const localItem: ProjectItem = {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            file_type: 'glb',
            original_filename: file.name,
            point_count: 0,
            file_size_bytes: file.size,
            status: 'local',
            scan_date: new Date().toISOString(),
            created_at: new Date().toISOString(),
            source: 'local',
            glbBuffer: buf,
          };
          setProjects((prev) => [localItem, ...prev]);
          setActiveProjectId(localItem.id);
          showToast(`Loaded 3D Mesh: ${file.name}`);
          continue;
        }

        if (mode === 'backend') {
          const rec = await uploadProject(apiUrl, file);
          const item = mapBackendRecord(rec);
          if (ext === 'ply') {
            item.pointCloud = parsePlyBuffer(await file.arrayBuffer());
          } else if (ext === 'json') {
            item.roomPlan = parseRoomPlanText(await file.text());
          }
          setProjects((prev) => [item, ...prev]);
          setActiveProjectId(item.id);
          setMeasurements([]);
          showToast(`Uploaded ${file.name} to Backend`);
        } else {
          if (ext === 'las' || ext === 'laz') {
            showToast(
              `${file.name} requires Python Backend (laspy/Open3D). Connect in Settings.`,
              'error',
            );
            continue;
          }
          if (ext === 'ply') {
            const pc = parsePlyBuffer(await file.arrayBuffer());
            const localItem: ProjectItem = {
              id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              file_type: 'pointcloud',
              original_filename: file.name,
              point_count: pc.count,
              file_size_bytes: file.size,
              status: 'local',
              scan_date: new Date().toISOString(),
              created_at: new Date().toISOString(),
              source: 'local',
              pointCloud: pc,
            };
            setProjects((prev) => [localItem, ...prev]);
            setActiveProjectId(localItem.id);
            setMeasurements([]);
            showToast(`Loaded ${file.name} (${pc.count.toLocaleString()} pts)`);
          } else if (ext === 'json') {
            const rp = parseRoomPlanText(await file.text());
            const localItem: ProjectItem = {
              id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              file_type: 'roomplan',
              original_filename: file.name,
              point_count: 0,
              file_size_bytes: file.size,
              status: 'local',
              scan_date: new Date().toISOString(),
              created_at: new Date().toISOString(),
              metadata: {
                walls: rp.walls.length,
                doors: rp.doors.length,
                windows: rp.windows.length,
                openings: rp.openings?.length ?? 0,
              },
              source: 'local',
              roomPlan: rp,
            };
            setProjects((prev) => [localItem, ...prev]);
            setActiveProjectId(localItem.id);
            setMeasurements([]);
            showToast(`Loaded RoomPlan ${file.name} (${rp.walls.length} walls)`);
          }
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
      setMobileTab('viewer');
    }
  };

  const handleDeleteProject = async (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    try {
      if (target.source === 'backend' && mode === 'backend') {
        await deleteProject(apiUrl, id);
      }
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (activeProjectId === id) {
          setActiveProjectId(next[0]?.id ?? null);
        }
        return next;
      });
      showToast(`Deleted ${target.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleProcessPointCloud = async (params: PointCloudProcessParams) => {
    if (!activeProject || activeProject.source !== 'backend') return;
    setProcessing(true);
    try {
      const res = await processPointCloud(apiUrl, activeProject.id, params);
      const updated = mapBackendRecord(res.project);
      const buf = await fetchPreviewBuffer(apiUrl, updated.id);
      const pc = parsePlyBuffer(buf);
      setProjects((prev) =>
        prev.map((p) => (p.id === updated.id ? { ...updated, pointCloud: pc } : p)),
      );
      showToast(`Generated .E57 (${res.stats.processed_points?.toLocaleString()} pts)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Processing failed', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleProcessRoomPlan = async (params: RoomPlanProcessParams) => {
    if (!activeProject || activeProject.source !== 'backend') return;
    setProcessing(true);
    try {
      const res = await processRoomPlanToIfc(apiUrl, activeProject.id, params);
      const updated = mapBackendRecord(res.project);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === updated.id ? { ...updated, roomPlan: activeProject.roomPlan } : p,
        ),
      );
      showToast(`Generated IFC4 (${res.counts.walls ?? 0} walls)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'IFC generation failed', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleExportClientPly = (
    voxelSize: number,
    convertZUp: boolean,
    originAlignment: OriginAlignment,
  ) => {
    if (!activeProject?.pointCloud) return;
    const { content, processedCount } = generateCleanedPLY(
      activeProject.pointCloud,
      voxelSize,
      convertZUp,
      originAlignment,
    );
    const stem = activeProject.original_filename.replace(/\.[^.]+$/, '');
    triggerDownload(`${stem}_cleaned.ply`, content, 'text/plain');
    showToast(`Exported ${processedCount.toLocaleString()} points to .PLY`);
  };

  const handleExportClientIfc = (
    thickness: number,
    convertZUp: boolean,
    alignFloorZero: boolean,
  ) => {
    if (!activeProject?.roomPlan) return;
    const ifcText = generateClientIFC4(
      activeProject.roomPlan,
      thickness,
      convertZUp,
      alignFloorZero,
    );
    const stem = activeProject.original_filename.replace(/\.[^.]+$/, '');
    triggerDownload(`${stem}_ifc4.ifc`, ifcText, 'application/x-step');
    showToast('Exported IFC4 (METRE) from Browser');
  };

  const handleDownloadBackendExport = () => {
    if (!activeProject || activeProject.source !== 'backend') return;
    window.open(getFileUrl(apiUrl, activeProject.id, 'export'), '_blank', 'noopener');
  };

  const handleSaveAndConnect = async (newUrl: string) => {
    setApiUrl(newUrl);
    localStorage.setItem(STORAGE_KEY_API_URL, newUrl);
    await connectToBackend(newUrl, false);
  };

  const handleSwitchStandalone = () => {
    setMode('standalone');
    if (projects.length === 0 || projects.every((p) => p.source === 'backend')) {
      loadDemoRoom();
    } else {
      showToast('Switched to Standalone Mode');
    }
  };

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <HeaderBar
        mode={mode}
        apiUrl={apiUrl}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenScan={() => setScanOpen(true)}
        onLoadDemo={loadDemoRoom}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <ProjectSidebar
          mode={mode}
          projects={projects}
          activeProjectId={activeProjectId}
          uploading={uploading}
          className={
            mobileTab === 'projects'
              ? 'absolute inset-0 z-20 flex w-full flex-col bg-slate-950 lg:static lg:z-auto lg:flex lg:w-72 lg:shrink-0 lg:border-r lg:border-slate-800 lg:bg-slate-900/70'
              : 'hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800 lg:bg-slate-900/70'
          }
          onUploadFiles={handleUploadFiles}
          onSelectProject={handleSelectProject}
          onDeleteProject={handleDeleteProject}
        />

        <Viewer3D
          project={activeProject}
          wallThickness={wallThickness}
          measurements={measurements}
          onAddMeasurement={(m) => setMeasurements((prev) => [...prev, m])}
        />

        <ExportPanel
          mode={mode}
          project={activeProject}
          wallThickness={wallThickness}
          onWallThicknessChange={setWallThickness}
          processing={processing}
          className={
            mobileTab === 'export'
              ? 'absolute inset-0 z-20 flex w-full flex-col bg-slate-950 lg:static lg:z-auto lg:flex lg:w-80 lg:shrink-0 lg:border-l lg:border-slate-800 lg:bg-slate-900/70'
              : 'hidden lg:flex lg:w-80 lg:shrink-0 lg:flex-col lg:border-l lg:border-slate-800 lg:bg-slate-900/70'
          }
          onProcessPointCloud={handleProcessPointCloud}
          onExportClientPly={handleExportClientPly}
          onProcessRoomPlan={handleProcessRoomPlan}
          onExportClientIfc={handleExportClientIfc}
          onDownloadBackendExport={handleDownloadBackendExport}
          measurements={measurements}
          onRemoveMeasurement={(id) =>
            setMeasurements((prev) => prev.filter((m) => m.id !== id))
          }
          onClearMeasurements={() => setMeasurements([])}
        />
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="safe-bottom grid shrink-0 grid-cols-4 border-t border-slate-800 bg-slate-900/95 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('projects')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition ${
            mobileTab === 'projects' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <FolderKanban className="h-4 w-4" />
            {projects.length > 0 && (
              <span className="absolute -top-1.5 -right-2.5 rounded-full bg-cyan-600 px-1 text-[9px] font-bold text-white">
                {projects.length}
              </span>
            )}
          </div>
          <span>Projects</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('viewer')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition ${
            mobileTab === 'viewer' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Box className="h-4 w-4" />
          <span>3D View</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('export')}
          className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition ${
            mobileTab === 'export' ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <div className="relative">
            <Layers className="h-4 w-4" />
            {measurements.length > 0 && (
              <span className="absolute -top-1.5 -right-2.5 rounded-full bg-emerald-600 px-1 text-[9px] font-bold text-white">
                {measurements.length}
              </span>
            )}
          </div>
          <span>Export</span>
        </button>

        <button
          type="button"
          onClick={() => setScanOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium text-cyan-300 transition hover:text-cyan-200"
        >
          <Camera className="h-4 w-4" />
          <span>Scan</span>
        </button>
      </nav>

      <SettingsModal
        open={settingsOpen}
        apiUrl={apiUrl}
        mode={mode}
        onClose={() => setSettingsOpen(false)}
        onSaveAndConnect={handleSaveAndConnect}
        onSwitchStandalone={handleSwitchStandalone}
      />

      <ScanCaptureModal
        open={scanOpen}
        apiUrl={apiUrl}
        onClose={() => setScanOpen(false)}
        onImportFiles={handleUploadFiles}
        onSimulatedScan={handleSimulatedScan}
      />

      {toast && (
        <div
          className={`fixed bottom-20 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-lg border px-4 py-2 text-center text-xs font-medium shadow-xl backdrop-blur lg:bottom-4 ${
            toast.kind === 'error'
              ? 'border-rose-500/50 bg-rose-950/90 text-rose-200'
              : 'border-cyan-500/50 bg-slate-900/95 text-cyan-200'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
