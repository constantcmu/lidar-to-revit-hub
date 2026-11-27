import { useEffect, useState } from 'react';
import { CheckCircle2, Globe, Loader2, Server, X, XCircle } from 'lucide-react';
import { checkHealth, normalizeBaseUrl } from '../services/api';
import type { AppMode } from '../types';

interface SettingsModalProps {
  open: boolean;
  apiUrl: string;
  mode: AppMode;
  onClose: () => void;
  onSaveAndConnect: (newUrl: string) => Promise<void>;
  onSwitchStandalone: () => void;
}

export function SettingsModal({
  open,
  apiUrl,
  mode,
  onClose,
  onSaveAndConnect,
  onSwitchStandalone,
}: SettingsModalProps) {
  const [draftUrl, setDraftUrl] = useState(apiUrl);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'ok' | 'fail'>('idle');

  useEffect(() => {
    if (open) {
      setDraftUrl(apiUrl);
      setTestResult('idle');
    }
  }, [open, apiUrl]);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setTestResult('idle');
    const ok = await checkHealth(draftUrl);
    setTestResult(ok ? 'ok' : 'fail');
    setTesting(false);
  };

  const handleSave = async () => {
    setTesting(true);
    await onSaveAndConnect(normalizeBaseUrl(draftUrl) || 'http://localhost:8000');
    setTesting(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Backend API & Dual-Mode Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div>
            <label className="mb-1.5 block font-medium text-slate-300">
              Backend API URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={draftUrl}
                onChange={(e) => {
                  setDraftUrl(e.target.value);
                  setTestResult('idle');
                }}
                placeholder="http://localhost:8000 หรือ https://xxxx.trycloudflare.com"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleTest}
                disabled={testing}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Test</span>
              </button>
            </div>
            {testResult === 'ok' && (
              <p className="mt-1.5 flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                เชื่อมต่อ FastAPI Backend สำเร็จ (/api/health OK)
              </p>
            )}
            {testResult === 'fail' && (
              <p className="mt-1.5 flex items-center gap-1 text-rose-400">
                <XCircle className="h-3.5 w-3.5" />
                ไม่สามารถเชื่อมต่อได้ ตรวจสอบว่ารัน uvicorn พอร์ต 8000 หรือเปิด Tunnel แล้ว
              </p>
            )}
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-slate-300">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-cyan-300">
              <Globe className="h-3.5 w-3.5" />
              <span>การทำงานแบบ Dual-Mode</span>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-slate-400">
              <li>
                <strong className="text-slate-200">Standalone Mode:</strong> เปิดไฟล์{' '}
                <code className="text-cyan-300">.ply</code>, <code className="text-cyan-300">.glb</code>,
                RoomPlan <code className="text-cyan-300">.json</code> วัดระยะ 2 จุด และ Export{' '}
                <code className="text-cyan-300">.ifc</code> (Browser) ได้ทันทีบน GitHub Pages
              </li>
              <li>
                <strong className="text-slate-200">Backend Mode:</strong> เชื่อม{' '}
                <code className="text-cyan-300">http://localhost:8000</code> หรือ URL จาก{' '}
                <code className="text-cyan-300">Cloudflare Tunnel / ngrok</code> เพื่อใช้ Open3D +
                pye57 (Export <code className="text-cyan-300">.e57</code>), อ่าน{' '}
                <code className="text-cyan-300">.las/.laz</code>, IfcOpenShell และเก็บประวัติใน SQLite
              </li>
            </ul>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-800 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => {
                onSwitchStandalone();
                onClose();
              }}
              className={`rounded-lg px-3 py-2 font-medium transition ${
                mode === 'standalone'
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                  : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Use Standalone Mode
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3 py-2 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={testing}
                className="rounded-lg bg-cyan-600 px-4 py-2 font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
              >
                Save & Connect
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
