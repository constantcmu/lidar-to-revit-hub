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

export function createDemoRoom(): {
  pointCloud: PointCloudData;
  roomPlan: RoomPlanData;
  fileSizeBytes: number;
} {
  const rand = makeSeededRandom(42);
  const W = 5.0;
  const D = 4.0;
  const H = 2.8;
  const step = 0.12;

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

  // 4 Walls with door opening on South (+Z) and window opening on East (+X)
  for (let y = 0.08; y <= H + 1e-6; y += step) {
    for (let x = -W / 2; x <= W / 2 + 1e-6; x += step) {
      pushPt(x, y, -D / 2 + (rand() - 0.5) * 0.016, 42, 198, 184);
      if (!(x > -0.45 && x < 0.45 && y < 2.1)) {
        pushPt(x, y, D / 2 + (rand() - 0.5) * 0.016, 46, 184, 200);
      }
    }
    for (let z = -D / 2; z <= D / 2 + 1e-6; z += step) {
      pushPt(-W / 2 + (rand() - 0.5) * 0.016, y, z, 62, 158, 220);
      if (!(z > -0.75 && z < 0.75 && y > 0.95 && y < 2.15)) {
        pushPt(W / 2 + (rand() - 0.5) * 0.016, y, z, 62, 158, 220);
      }
    }
  }

  // 80 stray noise points
  for (let i = 0; i < 80; i++) {
    pushPt(
      (rand() - 0.5) * 5.8,
      rand() * 3.0,
      (rand() - 0.5) * 4.8,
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
      { identifier: 'wall-north', dimensions: [5.0, 2.8, 0.0], transform: makeTransform(0.0, 1.4, -2.0, 0.0) },
      { identifier: 'wall-south', dimensions: [5.0, 2.8, 0.0], transform: makeTransform(0.0, 1.4, 2.0, Math.PI) },
      { identifier: 'wall-west', dimensions: [4.0, 2.8, 0.0], transform: makeTransform(-2.5, 1.4, 0.0, Math.PI / 2) },
      { identifier: 'wall-east', dimensions: [4.0, 2.8, 0.0], transform: makeTransform(2.5, 1.4, 0.0, -Math.PI / 2) },
    ],
    doors: [
      {
        identifier: 'door-main',
        parentIdentifier: 'wall-south',
        dimensions: [0.9, 2.1, 0.0],
        transform: makeTransform(0.0, 1.05, 2.0, Math.PI),
      },
    ],
    windows: [
      {
        identifier: 'window-east',
        parentIdentifier: 'wall-east',
        dimensions: [1.5, 1.2, 0.0],
        transform: makeTransform(2.5, 1.55, 0.0, -Math.PI / 2),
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
