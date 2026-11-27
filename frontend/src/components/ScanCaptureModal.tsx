import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Cuboid,
  FileUp,
  Smartphone,
  StopCircle,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { normalizeBaseUrl } from '../services/api';
import { triggerDownload } from '../utils/clientExporters';

interface ScanCaptureModalProps {
  open: boolean;
  apiUrl: string;
  onClose: () => void;
  onImportFiles: (files: FileList) => void;
  onSimulatedScan: (name: string, width: number, depth: number, height: number) => void;
}

interface CapturedPhoto {
  id: string;
  name: string;
  dataUrl: string;
  capturedAt: string;
}

type ScanTab = 'ios' | 'cam' | 'sim';

export function ScanCaptureModal({
  open,
  apiUrl,
  onClose,
  onImportFiles,
  onSimulatedScan,
}: ScanCaptureModalProps) {
  const [tab, setTab] = useState<ScanTab>('ios');
  const [copied, setCopied] = useState(false);

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobilePhotoRef = useRef<HTMLInputElement | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);

  // Simulator state
  const [simName, setSimName] = useState('Scanned Room');
  const [simW, setSimW] = useState(5.0);
  const [simD, setSimD] = useState(4.0);
  const [simH, setSimH] = useState(2.8);
  const [simProgress, setSimProgress] = useState<number | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setSimProgress(null);
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  if (!open) return null;

  const uploadEndpoint = `${normalizeBaseUrl(apiUrl) || 'http://localhost:8000'}/api/projects/upload`;

  const handleCopyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(uploadEndpoint);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleStartCamera = async () => {
    setCamError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('เบราว์เซอร์นี้ไม่รองรับ getUserMedia กรุณาใช้ปุ่มถ่ายภาพจากกล้อง iPhone ด้านล่างแทน');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCamActive(true);
    } catch (err) {
      setCamError(
        `เปิดกล้องไม่สำเร็จ: ${err instanceof Error ? err.message : 'ไม่ได้รับสิทธิ์เข้าถึงกล้อง'}`,
      );
    }
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !camActive) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setPhotos((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `scan_shot_${prev.length + 1}.jpg`,
        dataUrl,
        capturedAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleMobilePhotos = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: f.name,
              dataUrl: reader.result as string,
              capturedAt: new Date().toISOString(),
            },
            ...prev,
          ]);
        }
      };
      reader.readAsDataURL(f);
    });
  };

  const handleRunSim = () => {
    if (simProgress !== null) return;
    setSimProgress(15);
    let pct = 15;
    const timer = window.setInterval(() => {
      pct += 25;
      if (pct >= 100) {
        window.clearInterval(timer);
        setSimProgress(null);
        onSimulatedScan(simName.trim() || 'Scanned Room', simW, simD, simH);
        onClose();
      } else {
        setSimProgress(pct);
      }
    }, 180);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              iPhone LiDAR & Camera Scan Hub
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

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-slate-800 bg-slate-950/60 p-2 text-xs">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setTab('ios');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
              tab === 'ios' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>iPhone LiDAR</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cam')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
              tab === 'cam' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span>Camera Capture</span>
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setTab('sim');
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-medium transition ${
              tab === 'sim' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cuboid className="h-3.5 w-3.5" />
            <span>Scan Simulator</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs sm:p-5">
          {tab === 'ios' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-200">
                <p className="font-semibold">หมายเหตุเรื่อง iPhone Safari & LiDAR Sensor</p>
                <p className="mt-1 text-amber-200/85">
                  Apple จำกัดการเข้าถึงเซ็นเซอร์ LiDAR / RoomPlan ไว้เฉพาะแอป Native บน iOS (Safari
                  บนเว็บไม่สามารถอ่าน Depth LiDAR โดยตรงได้) คุณสามารถใช้งานได้ 2 วิธีนี้:
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                  <p className="font-semibold text-cyan-300">วิธีที่ 1: แอป App Store (ไม่ต้องมี Mac)</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-4 text-slate-300">
                    <li>ใช้แอป <strong>Scaniverse</strong> (ฟรี), <strong>Polycam</strong> หรือ <strong>RTAB-Map</strong> บน iPhone Pro</li>
                    <li>สแกนห้องเสร็จแล้ว Export เป็น <strong>.PLY</strong>, <strong>.GLB</strong> หรือ <strong>.LAS</strong></li>
                    <li>กดปุ่มนำเข้าด้านล่างเพื่อเปิดดู 3D และแปลงเข้า Revit</li>
                  </ol>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                  <p className="font-semibold text-emerald-300">วิธีที่ 2: แอป Native RoomPlan (/ios-scanner)</p>
                  <p className="mt-2 text-slate-300">
                    ใน Repository มีซอร์สโค้ด SwiftUI + RoomPlan อยู่ในโฟลเดอร์{' '}
                    <code className="text-cyan-300">ios-scanner/</code> สำหรับ Build ลง iPhone Pro (iOS
                    17+) และส่ง <code className="text-cyan-300">.json</code> มายัง Endpoint นี้:
                  </p>
                  <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5">
                    <code className="flex-1 truncate text-[11px] text-emerald-300">
                      {uploadEndpoint}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyEndpoint}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                      title="Copy Upload Endpoint"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".ply,.las,.laz,.glb,.json"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    onImportFiles(e.target.files);
                    e.target.value = '';
                    onClose();
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-cyan-500"
              >
                <FileUp className="h-4 w-4" />
                <span>เลือกไฟล์สแกนจาก iPhone / เครื่อง (.PLY, .GLB, .JSON, .LAS)</span>
              </button>
            </div>
          )}

          {tab === 'cam' && (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-video w-full bg-black object-cover"
                />
              </div>

              {camError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-rose-300">
                  {camError}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                {!camActive ? (
                  <button
                    type="button"
                    onClick={handleStartCamera}
                    className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 font-medium text-white hover:bg-cyan-500"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>Start Live Camera</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleSnapPhoto}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-medium text-white hover:bg-emerald-500"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Snap Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 font-medium text-white hover:bg-rose-500"
                    >
                      <StopCircle className="h-3.5 w-3.5" />
                      <span>Stop</span>
                    </button>
                  </>
                )}

                <input
                  ref={mobilePhotoRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleMobilePhotos(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => mobilePhotoRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 font-medium text-slate-200 hover:bg-slate-700"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>ถ่ายด้วยกล้อง iPhone (Native)</span>
                </button>
              </div>

              {photos.length > 0 && (
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-200">
                      Captured Photo Set ({photos.length})
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          triggerDownload(
                            `photo_manifest_${Date.now()}.json`,
                            JSON.stringify(
                              {
                                count: photos.length,
                                photos: photos.map((p) => ({
                                  name: p.name,
                                  capturedAt: p.capturedAt,
                                })),
                              },
                              null,
                              2,
                            ),
                            'application/json',
                          )
                        }
                        className="text-cyan-400 hover:underline"
                      >
                        Export Manifest
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotos([])}
                        className="text-rose-400 hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {photos.map((ph) => (
                      <div key={ph.id} className="group relative overflow-hidden rounded-lg border border-slate-800">
                        <img src={ph.dataUrl} alt={ph.name} className="aspect-square w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== ph.id))}
                          className="absolute top-1 right-1 rounded bg-black/70 p-1 text-rose-400 opacity-0 transition group-hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'sim' && (
            <div className="space-y-4">
              <p className="text-slate-400">
                จำลองการสแกนห้อง 3 มิติพร้อมกำหนดขนาด กว้าง × ยาว × สูง เพื่อสร้างทั้ง Point Cloud และ
                RoomPlan Parametric สำหรับทดสอบวัดระยะและส่งออกเข้า Revit
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-slate-300">Room / Project Name</label>
                  <input
                    type="text"
                    value={simName}
                    onChange={(e) => setSimName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Width X (m)</label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    step={0.5}
                    value={simW}
                    onChange={(e) => setSimW(parseFloat(e.target.value) || 5)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Depth Z (m)</label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    step={0.5}
                    value={simD}
                    onChange={(e) => setSimD(parseFloat(e.target.value) || 4)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Height Y (m)</label>
                  <input
                    type="number"
                    min={2.2}
                    max={6}
                    step={0.1}
                    value={simH}
                    onChange={(e) => setSimH(parseFloat(e.target.value) || 2.8)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
                  />
                </div>
              </div>

              {simProgress !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-cyan-300">
                    <span>Simulating LiDAR sweep...</span>
                    <span>{simProgress}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-cyan-500 transition-all"
                      style={{ width: `${simProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={simProgress !== null}
                onClick={handleRunSim}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50"
              >
                <Cuboid className="h-4 w-4" />
                <span>Generate Simulated LiDAR Scan</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
