import type { PointCloudData, RoomPlanData } from '../types';

function makeSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeTransform(tx: number, ty: number, tz: number, rotY: number): number[] {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, tx, ty, tz, 1];
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function createDemoRoom(
  optW = 5.0,
  optD = 4.0,
  optH = 2.8,
): {
  pointCloud: PointCloudData;
  roomPlan: RoomPlanData;
  fileSizeBytes: number;
} {
  const rand = makeSeededRandom(42);
  const W = clamp(Number.isFinite(optW) ? optW : 5.0, 2.0, 20.0);
  const D = clamp(Number.isFinite(optD) ? optD : 4.0, 2.0, 20.0);
  const H = clamp(Number.isFinite(optH) ? optH : 2.8, 2.2, 6.0);
  const step = Math.max(0.12, Math.min(0.25, Math.max(W, D) / 40));

  const posList: number[] = [];
  const colList: number[] = [];

  const pushPt = (x: number, y: number, z: number, r: number, g: number, b: number) => {
    posList.push(x, y, z);
    colList.push(r / 255, g / 255, b / 255);
  };

  // Floor (Y-up)
  for (let x = -W / 2; x <= W / 2 + 1e-6; x += step) {
    for (let z = -D / 2; z <= D / 2 + 1e-6; z += step) {
      pushPt(
        x + (rand() - 0.5) * 0.02,
        (rand() - 0.5) * 0.01,
        z + (rand() - 0.5) * 0.02,
        92,
        112,
        132,
      );
    }
  }

  const doorW = Math.min(0.9, W * 0.35);
  const doorH = Math.min(2.1, H - 0.25);
  const winW = Math.min(1.5, D * 0.45);
  const winBottom = Math.min(0.95, H * 0.35);
  const winTop = Math.min(H - 0.25, winBottom + 1.2);

  // 4 Walls with door opening on South (+Z) and window opening on East (+X)
  for (let y = 0.08; y <= H + 1e-6; y += step) {
    for (let x = -W / 2; x <= W / 2 + 1e-6; x += step) {
      pushPt(x, y, -D / 2 + (rand() - 0.5) * 0.016, 42, 198, 184);
      if (!(x > -doorW / 2 && x < doorW / 2 && y < doorH)) {
        pushPt(x, y, D / 2 + (rand() - 0.5) * 0.016, 46, 184, 200);
      }
    }
    for (let z = -D / 2; z <= D / 2 + 1e-6; z += step) {
      pushPt(-W / 2 + (rand() - 0.5) * 0.016, y, z, 62, 158, 220);
      if (!(z > -winW / 2 && z < winW / 2 && y > winBottom && y < winTop)) {
        pushPt(W / 2 + (rand() - 0.5) * 0.016, y, z, 62, 158, 220);
      }
    }
  }

  // 80 stray noise points
  for (let i = 0; i < 80; i++) {
    pushPt(
      (rand() - 0.5) * (W + 0.8),
      rand() * (H + 0.2),
      (rand() - 0.5) * (D + 0.8),
      240,
      88,
      115,
    );
  }

  const count = posList.length / 3;
  const pointCloud: PointCloudData = {
    positions: new Float32Array(posList),
    colors: new Float32Array(colList),
    count,
  };

  const roomPlan: RoomPlanData = {
    version: 2,
    story: 0,
    walls: [
      { identifier: 'wall-north', dimensions: [W, H, 0.0], transform: makeTransform(0.0, H / 2, -D / 2, 0.0) },
      { identifier: 'wall-south', dimensions: [W, H, 0.0], transform: makeTransform(0.0, H / 2, D / 2, Math.PI) },
      { identifier: 'wall-west', dimensions: [D, H, 0.0], transform: makeTransform(-W / 2, H / 2, 0.0, Math.PI / 2) },
      { identifier: 'wall-east', dimensions: [D, H, 0.0], transform: makeTransform(W / 2, H / 2, 0.0, -Math.PI / 2) },
    ],
    doors: [
      {
        identifier: 'door-main',
        parentIdentifier: 'wall-south',
        dimensions: [doorW, doorH, 0.0],
        transform: makeTransform(0.0, doorH / 2, D / 2, Math.PI),
      },
    ],
    windows: [
      {
        identifier: 'window-east',
        parentIdentifier: 'wall-east',
        dimensions: [winW, Math.max(0.4, winTop - winBottom), 0.0],
        transform: makeTransform(W / 2, (winBottom + winTop) / 2, 0.0, -Math.PI / 2),
      },
    ],
    openings: [],
  };

  return {
    pointCloud,
    roomPlan,
    fileSizeBytes: count * 18,
  };
}
