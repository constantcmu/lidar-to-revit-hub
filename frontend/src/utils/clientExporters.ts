import type { OriginAlignment, PointCloudData, RoomPlanData, RoomPlanSurface } from '../types';

export function triggerDownload(filename: string, content: BlobPart, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeIfcGuid(): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  let out = '';
  for (let i = 0; i < 22; i++) {
    out += chars[Math.floor(Math.random() * 64)];
  }
  return out;
}

interface WallFrame {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  len: number;
  ht: number;
}

function extractWallFrame(
  item: RoomPlanSurface,
  convertZUp: boolean,
  minElev: number,
  alignFloorZero: boolean,
): WallFrame {
  const m = item.transform ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const dims = item.dimensions ?? [1, 2.8, 0.1];
  const len = Math.max(0.05, Number(dims[0]) || 1);
  const ht = Math.max(0.05, Number(dims[1]) || 2.8);
  const cx = Number(m[12]) || 0;
  const cy = Number(m[13]) || 0;
  const cz = Number(m[14]) || 0;

  let px: number;
  let py: number;
  let pz: number;
  let dx: number;
  let dy: number;

  if (convertZUp) {
    const cyAdj = alignFloorZero ? cy - minElev : cy;
    px = cx;
    py = -cz;
    pz = cyAdj - ht / 2;
    dx = Number(m[0]) || 0;
    dy = -(Number(m[2]) || 0);
  } else {
    const czAdj = alignFloorZero ? cz - minElev : cz;
    px = cx;
    py = cy;
    pz = czAdj - ht / 2;
    dx = Number(m[0]) || 0;
    dy = Number(m[1]) || 0;
  }

  const norm = Math.hypot(dx, dy) || 1;
  return { x: px, y: py, z: pz, dx: dx / norm, dy: dy / norm, len, ht };
}

function pointToSegDist2D(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-9) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + t * abx), py - (ay + t * aby));
}

function findNearestWallId(
  fr: WallFrame,
  wallRecords: Array<{ entityId: number; frame: WallFrame }>,
): number | null {
  if (wallRecords.length === 0) return null;

  const pickBest = (parallelOnly: boolean) => {
    let bestId: number | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const rec of wallRecords) {
      const wfr = rec.frame;
      const dot = Math.abs(fr.dx * wfr.dx + fr.dy * wfr.dy);
      if (parallelOnly && dot <= 0.7) continue;
      const halfL = wfr.len / 2;
      const d = pointToSegDist2D(
        fr.x,
        fr.y,
        wfr.x - halfL * wfr.dx,
        wfr.y - halfL * wfr.dy,
        wfr.x + halfL * wfr.dx,
        wfr.y + halfL * wfr.dy,
      );
      if (d < bestDist) {
        bestDist = d;
        bestId = rec.entityId;
      }
    }
    return bestId;
  };

  return pickBest(true) ?? pickBest(false);
}

export function generateClientIFC4(
  roomPlan: RoomPlanData,
  wallThickness: number,
  convertZUp: boolean,
  alignFloorZero: boolean,
): string {
  const lines: string[] = [];
  let nextId = 1;
  const add = (expr: string) => {
    const id = nextId++;
    lines.push(`#${id}=${expr};`);
    return id;
  };

  const ts = Math.floor(Date.now() / 1000);
  const owner = add(`IFCPERSONANDORGANIZATION(#2,#3,$)`);
  add(`IFCPERSON($,'LiDAR User',$,$,$,$,$,$)`);
  add(`IFCORGANIZATION($,'LiDAR-to-Revit Hub',$,$,$)`);
  const app = add(`IFCAPPLICATION(#3,'1.0','LiDAR-to-Revit Hub','L2RH')`);
  const hist = add(`IFCOWNERHISTORY(#${owner},#${app},$,.ADDED.,$,#${owner},#${app},${ts})`);

  const origin3d = add(`IFCCARTESIANPOINT((0.,0.,0.))`);
  const zAxis = add(`IFCDIRECTION((0.,0.,1.))`);
  const xAxis = add(`IFCDIRECTION((1.,0.,0.))`);
  const worldAx = add(`IFCAXIS2PLACEMENT3D(#${origin3d},#${zAxis},#${xAxis})`);
  const modelCtx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#${worldAx},$)`);
  const bodyCtx = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#${modelCtx},$,.MODEL_VIEW.,$)`);

  const lenUnit = add(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`);
  const areaUnit = add(`IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)`);
  const volUnit = add(`IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)`);
  const unitAss = add(`IFCUNITASSIGNMENT((#${lenUnit},#${areaUnit},#${volUnit}))`);

  const project = add(
    `IFCPROJECT('${makeIfcGuid()}',#${hist},'LiDAR RoomPlan Project',$,$,$,$,(#${modelCtx}),#${unitAss})`,
  );
  const sitePlace = add(`IFCLOCALPLACEMENT($,#${worldAx})`);
  const site = add(`IFCSITE('${makeIfcGuid()}',#${hist},'Site',$,$,#${sitePlace},$,$,.ELEMENT.,$,$,$,$,$)`);
  const bldgPlace = add(`IFCLOCALPLACEMENT(#${sitePlace},#${worldAx})`);
  const bldg = add(`IFCBUILDING('${makeIfcGuid()}',#${hist},'Scanned Building',$,$,#${bldgPlace},$,$,.ELEMENT.,$,$,$)`);
  const storeyPlace = add(`IFCLOCALPLACEMENT(#${bldgPlace},#${worldAx})`);
  const storey = add(`IFCBUILDINGSTOREY('${makeIfcGuid()}',#${hist},'Level 1',$,$,#${storeyPlace},$,$,.ELEMENT.,0.)`);

  add(`IFCRELAGGREGATES('${makeIfcGuid()}',#${hist},$,$,#${project},(#${site}))`);
  add(`IFCRELAGGREGATES('${makeIfcGuid()}',#${hist},$,$,#${site},(#${bldg}))`);
  add(`IFCRELAGGREGATES('${makeIfcGuid()}',#${hist},$,$,#${bldg},(#${storey}))`);

  const walls = roomPlan.walls ?? [];
  const minElev = walls.reduce((acc, w) => {
    const idx = convertZUp ? 13 : 14;
    const base = (Number(w.transform?.[idx]) || 0) - (Number(w.dimensions?.[1]) || 0) / 2;
    return Math.min(acc, base);
  }, walls.length > 0 ? Number.POSITIVE_INFINITY : 0);

  const createPlacement = (fr: WallFrame) => {
    const pt = add(`IFCCARTESIANPOINT((${fr.x.toFixed(4)},${fr.y.toFixed(4)},${fr.z.toFixed(4)}))`);
    const dir = add(`IFCDIRECTION((${fr.dx.toFixed(5)},${fr.dy.toFixed(5)},0.))`);
    const ax = add(`IFCAXIS2PLACEMENT3D(#${pt},#${zAxis},#${dir})`);
    return add(`IFCLOCALPLACEMENT(#${storeyPlace},#${ax})`);
  };

  const createBoxRep = (len: number, thick: number, ht: number) => {
    const p2d = add(`IFCCARTESIANPOINT((0.,0.))`);
    const ax2d = add(`IFCAXIS2PLACEMENT2D(#${p2d},$)`);
    const prof = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,#${ax2d},${len.toFixed(4)},${thick.toFixed(4)})`);
    const solid = add(`IFCEXTRUDEDAREASOLID(#${prof},#${worldAx},#${zAxis},${ht.toFixed(4)})`);
    const rep = add(`IFCSHAPEREPRESENTATION(#${bodyCtx},'Body','SweptSolid',(#${solid}))`);
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${rep}))`);
  };

  const wallMap = new Map<string, number>();
  const wallRecords: Array<{ entityId: number; frame: WallFrame }> = [];
  const containedProducts: number[] = [];

  walls.forEach((w, idx) => {
    const fr = extractWallFrame(w, convertZUp, minElev, alignFloorZero);
    const place = createPlacement(fr);
    const rep = createBoxRep(fr.len, wallThickness, fr.ht);
    const wallId = add(`IFCWALL('${makeIfcGuid()}',#${hist},'Wall_${idx + 1}',$,$,#${place},#${rep},$,.STANDARD.)`);
    containedProducts.push(wallId);
    if (w.identifier) wallMap.set(w.identifier, wallId);
    wallRecords.push({ entityId: wallId, frame: fr });
  });

  const addOpeningAndFill = (item: RoomPlanSurface, kind: 'Door' | 'Window' | 'Opening', idx: number) => {
    const fr = extractWallFrame(item, convertZUp, minElev, alignFloorZero);
    const opPlace = createPlacement(fr);
    const opRep = createBoxRep(fr.len, wallThickness + 0.06, fr.ht);
    const opId = add(
      `IFCOPENINGELEMENT('${makeIfcGuid()}',#${hist},'Opening_${kind}_${idx + 1}',$,$,#${opPlace},#${opRep},$,.OPENING.)`,
    );

    const hostWallId =
      (item.parentIdentifier ? wallMap.get(item.parentIdentifier) : undefined) ??
      findNearestWallId(fr, wallRecords);
    if (hostWallId !== null) {
      add(`IFCRELVOIDSELEMENT('${makeIfcGuid()}',#${hist},$,$,#${hostWallId},#${opId})`);
    }

    if (kind === 'Door' || kind === 'Window') {
      const fillPlace = createPlacement(fr);
      const fillRep = createBoxRep(fr.len, Math.max(0.04, wallThickness * 0.5), fr.ht);
      const cls = kind === 'Door' ? 'IFCDOOR' : 'IFCWINDOW';
      const elemId = add(
        `${cls}('${makeIfcGuid()}',#${hist},'${kind}_${idx + 1}',$,$,#${fillPlace},#${fillRep},$,${fr.ht.toFixed(4)},${fr.len.toFixed(4)},.NOTDEFINED.,$,$)`,
      );
      containedProducts.push(elemId);
      add(`IFCRELFILLSELEMENT('${makeIfcGuid()}',#${hist},$,$,#${opId},#${elemId})`);
    }
  };

  (roomPlan.doors ?? []).forEach((d, i) => addOpeningAndFill(d, 'Door', i));
  (roomPlan.windows ?? []).forEach((w, i) => addOpeningAndFill(w, 'Window', i));
  (roomPlan.openings ?? []).forEach((o, i) => addOpeningAndFill(o, 'Opening', i));

  if (containedProducts.length > 0) {
    const refs = containedProducts.map((id) => `#${id}`).join(',');
    add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${makeIfcGuid()}',#${hist},$,$,(${refs}),#${storey})`);
  }

  return [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0]'),'2;1');",
    `FILE_NAME('revit_roomplan_metre.ifc','${new Date().toISOString()}',('LiDAR User'),('LiDAR-to-Revit Hub'),'L2RH','Browser IFC4 Exporter','');`,
    "FILE_SCHEMA(('IFC4'));",
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
  ].join('\n');
}

export function generateCleanedPLY(
  pointCloud: PointCloudData,
  voxelSize: number,
  convertZUp: boolean,
  originAlignment: OriginAlignment,
): { content: string; processedCount: number } {
  const { positions, colors, count } = pointCloud;
  const voxelMap = new Map<
    string,
    { sx: number; sy: number; sz: number; sr: number; sg: number; sb: number; n: number }
  >();

  const vSize = Math.max(0.001, voxelSize);
  for (let i = 0; i < count; i++) {
    let x = positions[i * 3];
    let y = positions[i * 3 + 1];
    let z = positions[i * 3 + 2];

    if (convertZUp) {
      const ny = -z;
      const nz = y;
      y = ny;
      z = nz;
    }

    const r = colors ? Math.round(colors[i * 3] * 255) : 56;
    const g = colors ? Math.round(colors[i * 3 + 1] * 255) : 189;
    const b = colors ? Math.round(colors[i * 3 + 2] * 255) : 248;

    const key =
      voxelSize > 0
        ? `${Math.floor(x / vSize)},${Math.floor(y / vSize)},${Math.floor(z / vSize)}`
        : `${i}`;

    const cell = voxelMap.get(key);
    if (cell) {
      cell.sx += x;
      cell.sy += y;
      cell.sz += z;
      cell.sr += r;
      cell.sg += g;
      cell.sb += b;
      cell.n += 1;
    } else {
      voxelMap.set(key, { sx: x, sy: y, sz: z, sr: r, sg: g, sb: b, n: 1 });
    }
  }

  const pts: Array<[number, number, number, number, number, number]> = [];
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;

  voxelMap.forEach((c) => {
    const px = c.sx / c.n;
    const py = c.sy / c.n;
    const pz = c.sz / c.n;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    if (pz < minZ) minZ = pz;
    pts.push([
      px,
      py,
      pz,
      Math.round(c.sr / c.n),
      Math.round(c.sg / c.n),
      Math.round(c.sb / c.n),
    ]);
  });

  let ox = 0;
  let oy = 0;
  let oz = 0;
  if (originAlignment === 'floor_center' && pts.length > 0) {
    ox = (minX + maxX) / 2;
    oy = (minY + maxY) / 2;
    oz = minZ;
  } else if (originAlignment === 'room_corner' && pts.length > 0) {
    ox = minX;
    oy = minY;
    oz = minZ;
  }

  const header = [
    'ply',
    'format ascii 1.0',
    `element vertex ${pts.length}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'end_header',
  ].join('\n');

  const body = pts
    .map(
      (p) =>
        `${(p[0] - ox).toFixed(4)} ${(p[1] - oy).toFixed(4)} ${(p[2] - oz).toFixed(4)} ${p[3]} ${p[4]} ${p[5]}`,
    )
    .join('\n');

  return {
    content: `${header}\n${body}\n`,
    processedCount: pts.length,
  };
}
