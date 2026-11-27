import { Box, Camera, Cuboid, Settings, Wifi, WifiOff } from 'lucide-react';
import type { AppMode } from '../types';

interface HeaderBarProps {
  mode: AppMode;
  apiUrl: string;
  onOpenSettings: () => void;
  onOpenScan: () => void;
  onLoadDemo: () => void;
}

export function HeaderBar({
  mode,
  apiUrl,
  onOpenSettings,
  onOpenScan,
  onLoadDemo,
}: HeaderBarProps) {
  const isBackend = mode === 'backend';

  return (
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2 backdrop-blur sm:px-4 sm:py-2.5">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30 sm:h-9 sm:w-9">
          <Box className="h-4 w-4 sm:h-5 sm:w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
            LiDAR-to-Revit Hub
          </h1>
          <p className="hidden text-xs text-slate-400 sm:block">
            iPhone LiDAR (.PLY / .LAS / RoomPlan .JSON) → Autodesk Revit (.E57 / .IFC4)
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          title={isBackend ? `Connected to ${apiUrl}` : 'Running in browser-only Standalone Mode'}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition sm:gap-1.5 sm:px-3 sm:text-xs ${
            isBackend
              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25'
              : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30 hover:bg-amber-500/25'
          }`}
        >
          {isBackend ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          <span className="sm:hidden">{isBackend ? 'Backend' : 'Local'}</span>
          <span className="hidden sm:inline">
            {isBackend ? 'Backend Connected' : 'Standalone Mode'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenScan}
          className="hidden items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 lg:flex"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>Scan / iPhone</span>
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          className="flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-cyan-500 sm:gap-1.5 sm:px-3"
        >
          <Cuboid className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Load Demo Room</span>
          <span className="sm:hidden">Demo</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-700 sm:px-2.5 sm:py-1.5"
        >
          <Settings className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          <span className="hidden md:inline">Settings</span>
        </button>
      </div>
    </header>
  );
}
