import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import type { PointCloudData, RoomPlanData } from '../types';

export function parsePlyBuffer(buffer: ArrayBuffer): PointCloudData {
  const loader = new PLYLoader();
  const geometry = loader.parse(buffer);
  const posAttr = geometry.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    geometry.dispose();
    throw new Error('PLY file contains 0 vertices.');
  }

  const count = posAttr.count;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = posAttr.getX(i);
    positions[i * 3 + 1] = posAttr.getY(i);
    positions[i * 3 + 2] = posAttr.getZ(i);
  }

  let colors: Float32Array | null = null;
  const colAttr = geometry.getAttribute('color');
  if (colAttr && colAttr.count === count) {
    colors = new Float32Array(count * 3);
    let maxVal = 0;
    for (let i = 0; i < count; i++) {
      const r = colAttr.getX(i);
      const g = colAttr.getY(i);
      const b = colAttr.getZ(i);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
      if (r > maxVal) maxVal = r;
      if (g > maxVal) maxVal = g;
      if (b > maxVal) maxVal = b;
    }
    if (maxVal > 1.001) {
      for (let i = 0; i < colors.length; i++) {
        colors[i] = Math.min(1, colors[i] / 255);
      }
    }
  }

  geometry.dispose();
  return { positions, colors, count };
}

export function parseRoomPlanText(text: string): RoomPlanData {
  const parsed = JSON.parse(text) as Partial<RoomPlanData>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (!Array.isArray(parsed.walls) &&
      !Array.isArray(parsed.doors) &&
      !Array.isArray(parsed.windows) &&
      !Array.isArray(parsed.openings))
  ) {
    throw new Error('Invalid RoomPlan JSON: expected walls/doors/windows/openings arrays.');
  }
  return {
    version: parsed.version ?? 2,
    story: parsed.story ?? 0,
    walls: Array.isArray(parsed.walls) ? parsed.walls : [],
    doors: Array.isArray(parsed.doors) ? parsed.doors : [],
    windows: Array.isArray(parsed.windows) ? parsed.windows : [],
    openings: Array.isArray(parsed.openings) ? parsed.openings : [],
  };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    year: '2-digit',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
