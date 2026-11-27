import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, Grid, Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box, Eye, EyeOff, Grid3x3, RotateCcw, Ruler, SlidersHorizontal } from 'lucide-react';
import type {
  CameraPreset,
  Measurement,
  PointCloudData,
  ProjectItem,
  RoomPlanData,
  RoomPlanSurface,
} from '../types';

interface Viewer3DProps {
  project: ProjectItem | null;
  wallThickness: number;
  measurements: Measurement[];
  onAddMeasurement: (m: Measurement) => void;
}

function PointCloudLayer({
  data,
  pointSize,
  onPickPoint,
}: {
  data: PointCloudData;
  pointSize: number;
  onPickPoint: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    if (data.colors) {
      geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    }
    geo.computeBoundingSphere();
    return geo;
  }, [data]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <points geometry={geometry} onClick={onPickPoint}>
      <pointsMaterial
        size={pointSize}
        sizeAttenuation
        vertexColors={Boolean(data.colors)}
        color={data.colors ? '#ffffff' : '#38bdf8'}
      />
    </points>
  );
}

function RoomPlanSurfaceMesh({
  surface,
  color,
  opacity,
  thickness,
  wireframe,
  onPickPoint,
}: {
  surface: RoomPlanSurface;
  color: string;
  opacity: number;
  thickness: number;
  wireframe: boolean;
  onPickPoint: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const { position, quaternion, args } = useMemo(() => {
    const m = new THREE.Matrix4().fromArray(
      surface.transform?.length === 16
        ? surface.transform
        : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    );
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    m.decompose(pos, quat, scl);

    const dims = surface.dimensions ?? [1, 2.8, 0.1];
    const w = Math.max(0.05, Number(dims[0]) || 1);
    const h = Math.max(0.05, Number(dims[1]) || 2.8);
    const d = Math.max(thickness, Number(dims[2]) || 0);
    return {
      position: [pos.x, pos.y, pos.z] as [number, number, number],
      quaternion: quat,
      args: [w, h, d] as [number, number, number],
    };
  }, [surface, thickness]);

  return (
    <mesh position={position} quaternion={quaternion} onClick={onPickPoint}>
      <boxGeometry args={args} />
      <meshStandardMaterial
        color={color}
        transparent={opacity < 1}
        opacity={opacity}
        wireframe={wireframe}
      />
    </mesh>
  );
}

function RoomPlanLayer({
  data,
  wallThickness,
  wireframe,
  onPickPoint,
}: {
  data: RoomPlanData;
  wallThickness: number;
  wireframe: boolean;
  onPickPoint: (e: ThreeEvent<MouseEvent>) => void;
}) {
  return (
    <group>
      {(data.walls ?? []).map((w, idx) => (
        <RoomPlanSurfaceMesh
          key={w.identifier ?? `wall-${idx}`}
          surface={w}
          color="#38bdf8"
          opacity={0.42}
          thickness={wallThickness}
          wireframe={wireframe}
          onPickPoint={onPickPoint}
        />
      ))}
      {(data.doors ?? []).map((d, idx) => (
        <RoomPlanSurfaceMesh
          key={d.identifier ?? `door-${idx}`}
          surface={d}
          color="#f59e0b"
          opacity={0.85}
          thickness={wallThickness + 0.03}
          wireframe={wireframe}
          onPickPoint={onPickPoint}
        />
      ))}
      {(data.windows ?? []).map((win, idx) => (
        <RoomPlanSurfaceMesh
          key={win.identifier ?? `win-${idx}`}
          surface={win}
          color="#2dd4bf"
          opacity={0.75}
          thickness={wallThickness + 0.03}
          wireframe={wireframe}
          onPickPoint={onPickPoint}
        />
      ))}
      {(data.openings ?? []).map((op, idx) => (
        <RoomPlanSurfaceMesh
          key={op.identifier ?? `op-${idx}`}
          surface={op}
          color="#a855f7"
          opacity={0.6}
          thickness={wallThickness + 0.02}
          wireframe={wireframe}
          onPickPoint={onPickPoint}
        />
      ))}
    </group>
  );
}

function GlbLayer({
  buffer,
  wireframe,
  onPickPoint,
}: {
  buffer: ArrayBuffer;
  wireframe: boolean;
  onPickPoint: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const [sceneObj, setSceneObj] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.parse(
      buffer.slice(0),
      '',
      (gltf) => {
        if (!cancelled) {
          setSceneObj(gltf.scene);
        }
      },
      () => {
        if (!cancelled) setSceneObj(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [buffer]);

  useEffect(() => {
    if (!sceneObj) return;
    sceneObj.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
  }, [sceneObj, wireframe]);

  if (!sceneObj) return null;
  return <primitive object={sceneObj} onClick={onPickPoint} />;
}

function SceneRig({
  preset,
  presetTrigger,
  measureMode,
  pointSize,
}: {
  preset: CameraPreset;
  presetTrigger: number;
  measureMode: boolean;
  pointSize: number;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera, raycaster } = useThree();

  useEffect(() => {
    raycaster.params.Points.threshold = measureMode ? Math.max(0.06, pointSize * 2.2) : 0.05;
  }, [raycaster, measureMode, pointSize]);

  useEffect(() => {
    const target = new THREE.Vector3(0, 1.2, 0);
    if (preset === 'top') {
      camera.position.set(0, 10, 0.01);
    } else if (preset === 'front') {
      camera.position.set(0, 1.8, 8.5);
    } else {
      camera.position.set(5.5, 4.5, 6.2);
    }
    camera.lookAt(target);
    if (controlsRef.current) {
      controlsRef.current.target.copy(target);
      controlsRef.current.update();
    }
  }, [preset, presetTrigger, camera]);

  return <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08} />;
}

export function Viewer3D({
  project,
  wallThickness,
  measurements,
  onAddMeasurement,
}: Viewer3DProps) {
  const [preset, setPreset] = useState<CameraPreset>('3d');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [pointSize, setPointSize] = useState(0.045);
  const [showPoints, setShowPoints] = useState(true);
  const [showBim, setShowBim] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [measureMode, setMeasureMode] = useState(false);
  const [showViewOpts, setShowViewOpts] = useState(false);
  const [pendingStart, setPendingStart] = useState<[number, number, number] | null>(null);

  const triggerPreset = (next: CameraPreset) => {
    setPreset(next);
    setPresetTrigger((n) => n + 1);
  };

  const handlePickPoint = (e: ThreeEvent<MouseEvent>) => {
    if (!measureMode) return;
    if (e.delta > 4) return;
    e.stopPropagation();

    const pt: [number, number, number] = [e.point.x, e.point.y, e.point.z];
    if (!pendingStart) {
      setPendingStart(pt);
    } else {
      const dx = pt[0] - pendingStart[0];
      const dy = pt[1] - pendingStart[1];
      const dz = pt[2] - pendingStart[2];
      const dist = Math.hypot(dx, dy, dz);
      onAddMeasurement({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        start: pendingStart,
        end: pt,
        distanceM: dist,
      });
      setPendingStart(null);
    }
  };

  const hasPointCloud = Boolean(project?.pointCloud);
  const hasRoomPlan = Boolean(project?.roomPlan);
  const hasGlb = Boolean(project?.glbBuffer);

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 touch-none flex-col overflow-hidden bg-slate-950">
      {/* Top Toolbar */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-10 flex flex-wrap items-start justify-between gap-2 sm:top-3 sm:right-3 sm:left-3">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/85 p-1 backdrop-blur">
          {(['3d', 'top', 'front'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => triggerPreset(p)}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium uppercase transition sm:px-2.5 sm:text-xs ${
                preset === p
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            onClick={() => triggerPreset('reset')}
            title="Reset Camera"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/85 p-1 backdrop-blur">
            <button
              type="button"
              onClick={() => {
                setMeasureMode((v) => !v);
                setPendingStart(null);
              }}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition sm:text-xs ${
                measureMode
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">2-Point Measure</span>
              <span className="sm:hidden">Measure</span>
            </button>

            <button
              type="button"
              onClick={() => setShowViewOpts((v) => !v)}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition sm:hidden ${
                showViewOpts ? 'bg-slate-800 text-cyan-300' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>View</span>
            </button>

            <div className="hidden items-center gap-1 sm:flex">
              {hasPointCloud && (
                <button
                  type="button"
                  onClick={() => setShowPoints((v) => !v)}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition ${
                    showPoints ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {showPoints ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span>Points</span>
                </button>
              )}

              {(hasRoomPlan || hasGlb) && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowBim((v) => !v)}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition ${
                      showBim ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    <span>BIM</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWireframe((v) => !v)}
                    className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition ${
                      wireframe ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    <Grid3x3 className="h-3.5 w-3.5" />
                    <span>Wire</span>
                  </button>
                </>
              )}

              {hasPointCloud && (
                <label className="flex items-center gap-1.5 px-2 text-[11px] text-slate-300">
                  <span>Pt Size</span>
                  <input
                    type="range"
                    min={0.01}
                    max={0.14}
                    step={0.005}
                    value={pointSize}
                    onChange={(e) => setPointSize(parseFloat(e.target.value))}
                    className="w-20 accent-cyan-400"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Mobile Collapsible View Controls */}
          {showViewOpts && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/95 p-2 shadow-xl backdrop-blur sm:hidden">
              {hasPointCloud && (
                <button
                  type="button"
                  onClick={() => setShowPoints((v) => !v)}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs ${
                    showPoints ? 'bg-slate-800 text-cyan-300' : 'text-slate-400'
                  }`}
                >
                  {showPoints ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span>Points</span>
                </button>
              )}
              {(hasRoomPlan || hasGlb) && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowBim((v) => !v)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs ${
                      showBim ? 'bg-slate-800 text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    <Box className="h-3.5 w-3.5" />
                    <span>BIM</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWireframe((v) => !v)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs ${
                      wireframe ? 'bg-slate-800 text-cyan-300' : 'text-slate-400'
                    }`}
                  >
                    <Grid3x3 className="h-3.5 w-3.5" />
                    <span>Wire</span>
                  </button>
                </>
              )}
              {hasPointCloud && (
                <label className="flex items-center gap-2 px-1 text-[11px] text-slate-300">
                  <span>Pt Size</span>
                  <input
                    type="range"
                    min={0.01}
                    max={0.14}
                    step={0.005}
                    value={pointSize}
                    onChange={(e) => setPointSize(parseFloat(e.target.value))}
                    className="w-24 accent-cyan-400"
                  />
                </label>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Measure Instruction Banner */}
      {measureMode && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-amber-500/40 bg-slate-900/90 px-4 py-1.5 text-xs font-medium text-amber-300 shadow-lg backdrop-blur">
          {pendingStart
            ? 'Click point 2 on the 3D model to complete measurement'
            : 'Measure Mode: Click point 1 on the 3D model'}
        </div>
      )}

      {/* Empty / Preview Unavailable Overlay */}
      {project && !hasPointCloud && !hasRoomPlan && !hasGlb && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="rounded-xl border border-slate-700 bg-slate-900/90 px-5 py-4 text-center text-xs text-slate-300 shadow-xl">
            <p className="font-semibold text-cyan-300">{project.name}</p>
            <p className="mt-1 text-slate-400">
              ไฟล์ .LAS / .LAZ ยังไม่มีพรีวิวบนเว็บ กดปุ่ม <strong>Process & Generate .E57</strong>{' '}
              ทางขวาเพื่อสร้างพรีวิวและไฟล์ .E57
            </p>
          </div>
        </div>
      )}

      <Canvas
        camera={{ position: [5.5, 4.5, 6.2], fov: 50, near: 0.05, far: 500 }}
        className={measureMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}
      >
        <color attach="background" args={['#020617']} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[6, 10, 6]} intensity={1.1} />
        <directionalLight position={[-6, 4, -6]} intensity={0.4} />

        <Grid
          infiniteGrid
          fadeDistance={30}
          cellSize={0.5}
          sectionSize={2}
          cellColor="#1e293b"
          sectionColor="#334155"
        />
        <axesHelper args={[1.5]} />

        {showPoints && project?.pointCloud && (
          <PointCloudLayer
            data={project.pointCloud}
            pointSize={pointSize}
            onPickPoint={handlePickPoint}
          />
        )}

        {showBim && project?.roomPlan && (
          <RoomPlanLayer
            data={project.roomPlan}
            wallThickness={wallThickness}
            wireframe={wireframe}
            onPickPoint={handlePickPoint}
          />
        )}

        {showBim && project?.glbBuffer && (
          <GlbLayer
            buffer={project.glbBuffer}
            wireframe={wireframe}
            onPickPoint={handlePickPoint}
          />
        )}

        {/* Pending Measure Point 1 */}
        {pendingStart && (
          <mesh position={pendingStart}>
            <sphereGeometry args={[0.045, 16, 16]} />
            <meshBasicMaterial color="#f59e0b" />
          </mesh>
        )}

        {/* Completed 2-Point Measurements */}
        {measurements.map((m) => {
          const mid: [number, number, number] = [
            (m.start[0] + m.end[0]) / 2,
            (m.start[1] + m.end[1]) / 2 + 0.12,
            (m.start[2] + m.end[2]) / 2,
          ];
          return (
            <group key={m.id}>
              <mesh position={m.start}>
                <sphereGeometry args={[0.04, 16, 16]} />
                <meshBasicMaterial color="#10b981" />
              </mesh>
              <mesh position={m.end}>
                <sphereGeometry args={[0.04, 16, 16]} />
                <meshBasicMaterial color="#10b981" />
              </mesh>
              <Line points={[m.start, m.end]} color="#34d399" lineWidth={2} />
              <Html position={mid} center distanceFactor={8}>
                <div className="whitespace-nowrap rounded-md border border-emerald-500/50 bg-slate-950/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300 shadow">
                  {m.distanceM.toFixed(2)} m ({(m.distanceM * 100).toFixed(1)} cm)
                </div>
              </Html>
            </group>
          );
        })}

        <SceneRig
          preset={preset}
          presetTrigger={presetTrigger}
          measureMode={measureMode}
          pointSize={pointSize}
        />

        <GizmoHelper alignment="bottom-right" margin={[52, 52]}>
          <GizmoViewport axisColors={['#ef4444', '#22c55e', '#3b82f6']} labelColor="white" />
        </GizmoHelper>
      </Canvas>
    </div>
  );
}
