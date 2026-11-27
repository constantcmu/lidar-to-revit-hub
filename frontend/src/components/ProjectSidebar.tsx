import { useRef, useState, type DragEvent } from 'react';
import { FileBox, FolderKanban, Loader2, Trash2, UploadCloud } from 'lucide-react';
import type { AppMode, ProjectItem } from '../types';
import { formatBytes, formatDate } from '../utils/parsers';

interface ProjectSidebarProps {
  mode: AppMode;
  projects: ProjectItem[];
  activeProjectId: string | null;
  uploading: boolean;
  className?: string;
  onUploadFiles: (files: FileList) => void;
  onSelectProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
}

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  ready_e57: { label: 'E57 Ready', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  ready_ifc: { label: 'IFC Ready', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  uploaded: { label: 'Uploaded', cls: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  local: { label: 'Local', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30' },
  demo: { label: 'Demo', cls: 'bg-cyan-500/15 text-cyan-300 ring-cyan-500/30' },
};

export function ProjectSidebar({
  mode,
  projects,
  activeProjectId,
  uploading,
  className = 'flex w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/70',
  onUploadFiles,
  onSelectProject,
  onDeleteProject,
}: ProjectSidebarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  return (
    <aside className={className}>
      <div className="border-b border-slate-800 p-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-3 py-4 text-center transition ${
            dragOver
              ? 'border-cyan-400 bg-cyan-500/10'
              : 'border-slate-700 bg-slate-950/60 hover:border-slate-500 hover:bg-slate-900'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".ply,.las,.laz,.glb,.json"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          {uploading ? (
            <Loader2 className="mb-1.5 h-6 w-6 animate-spin text-cyan-400" />
          ) : (
            <UploadCloud className="mb-1.5 h-6 w-6 text-cyan-400" />
          )}
          <p className="text-xs font-medium text-slate-200">
            {uploading ? 'Uploading scan...' : 'Drop or Click to Upload'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {mode === 'backend'
              ? '.PLY, .LAS, .LAZ, .GLB, RoomPlan .JSON'
              : '.PLY, .GLB, RoomPlan .JSON (Browser)'}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between px-3.5 py-2 text-xs font-medium text-slate-400">
        <span className="flex items-center gap-1.5">
          <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
          Projects ({projects.length})
        </span>
        <span className="text-[11px] text-slate-500">
          {mode === 'backend' ? 'SQLite' : 'Session'}
        </span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {projects.length === 0 ? (
          <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-500">
            No scans yet. Upload a file or click <strong>Load Demo Room</strong>.
          </div>
        ) : (
          projects.map((p) => {
            const active = p.id === activeProjectId;
            const badge = STATUS_BADGES[p.status] ?? {
              label: p.status,
              cls: 'bg-slate-700/40 text-slate-300 ring-slate-600/40',
            };
            const elemSummary =
              p.file_type === 'roomplan' && p.metadata
                ? `${p.metadata.walls ?? 0} walls · ${p.metadata.doors ?? 0} doors`
                : p.point_count > 0
                  ? `${p.point_count.toLocaleString()} pts`
                  : p.file_type.toUpperCase();

            return (
              <div
                key={p.id}
                onClick={() => onSelectProject(p.id)}
                className={`group cursor-pointer rounded-xl border p-2.5 transition ${
                  active
                    ? 'border-cyan-500/70 bg-cyan-950/30 shadow-sm'
                    : 'border-slate-800 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <FileBox className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    <span className="truncate text-xs font-medium text-slate-100" title={p.name}>
                      {p.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProject(p.id);
                    }}
                    title="Delete project"
                    className="rounded p-1 text-slate-500 opacity-70 transition hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{elemSummary}</span>
                  <span>{formatBytes(p.file_size_bytes)}</span>
                </div>

                <div className="mt-1.5 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">
                    {formatDate(p.scan_date || p.created_at)}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
