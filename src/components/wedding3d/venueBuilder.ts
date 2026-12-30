import * as THREE from "three";
import type { DesignExit, DesignPlan, RoomWall, ThemeId } from "./types";
import { spaceCentroid } from "./roomOutline";
import {
  addBox,
  addCyl,
  addFlowerCluster,
  addMesh,
  addSphere,
  boxGeo,
  cylGeo,
  exitSignTexture,
  mergeTransformed,
  owned,
  planeGeo,
  rangoliTexture,
  skyTexture,
  sphereGeo,
  torusGeo,
  xform,
  type SceneMaterials,
} from "./sceneKit";

export interface VenueBuildResult {
  root: THREE.Group;
  lights: THREE.Group;
  background: THREE.Color;
  fog: THREE.Fog | null;
  exposure: number;
  envIntensity: number;
  bloom: number;
  chandelierPoints: Array<{ x: number; y: number; z: number }>;
}

const WALL_T = 0.3;
const DOOR_H = 2.5;

interface ThemeLighting {
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  pointColor: number;
  pointIntensity: number;
  spotA: number;
  spotB: number;
  exposure: number;
  fillIntensity: number;
  envIntensity: number;
  bloom: number;
  skyFog: number;
  bgIndoor: number;
}

const THEMES: Record<ThemeId, ThemeLighting> = {
  day: {
    hemiSky: 0xfff8ea,
    hemiGround: 0x9b8770,
    hemiIntensity: 0.55,
    sunColor: 0xfff1d6,
    sunIntensity: 1.25,
    sunPos: [0.55, 1.35, 0.95],
    pointColor: 0xffd8a0,
    pointIntensity: 4,
    spotA: 10,
    spotB: 5,
    exposure: 0.92,
    fillIntensity: 0.12,
    envIntensity: 0.22,
    bloom: 0.04,
    skyFog: 0xe8dcc8,
    bgIndoor: 0x191511,
  },
  reception: {
    hemiSky: 0xb9c6ff,
    hemiGround: 0x4a3830,
    hemiIntensity: 0.4,
    sunColor: 0xffb176,
    sunIntensity: 0.85,
    sunPos: [-0.65, 0.85, 0.85],
    pointColor: 0xffbd76,
    pointIntensity: 28,
    spotA: 60,
    spotB: 36,
    exposure: 0.96,
    fillIntensity: 0.16,
    envIntensity: 0.2,
    bloom: 0.16,
    skyFog: 0xcf8f78,
    bgIndoor: 0x0c0a09,
  },
  night: {
    hemiSky: 0x6b7cc9,
    hemiGround: 0x1d1a2c,
    hemiIntensity: 0.16,
    sunColor: 0x9cb1ff,
    sunIntensity: 0.22,
    sunPos: [-0.35, 1.4, 0.55],
    pointColor: 0xffb057,
    pointIntensity: 46,
    spotA: 110,
    spotB: 70,
    exposure: 1.0,
    fillIntensity: 0.06,
    envIntensity: 0.1,
    bloom: 0.26,
    skyFog: 0x1a1c3d,
    bgIndoor: 0x05050b,
  },
};

let floodBeamMaterial: THREE.MeshBasicMaterial | null = null;
function floodBeam(): THREE.MeshBasicMaterial {
  if (!floodBeamMaterial) {
    floodBeamMaterial = new THREE.MeshBasicMaterial({
      color: 0xfff1d0,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  return floodBeamMaterial;
}

let signFaceMaterial: THREE.MeshStandardMaterial | null = null;
function exitSignMaterial(): THREE.MeshStandardMaterial {
  if (!signFaceMaterial) {
    signFaceMaterial = new THREE.MeshStandardMaterial({
      map: exitSignTexture(),
      emissive: 0x5fffa0,
      emissiveMap: exitSignTexture(),
      emissiveIntensity: 0.9,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
  }
  return signFaceMaterial;
}

let rangoliMaterial: THREE.MeshStandardMaterial | null = null;
function rangoliMaterialCached(): THREE.MeshStandardMaterial {
  if (!rangoliMaterial) {
    rangoliMaterial = new THREE.MeshStandardMaterial({
      map: rangoliTexture(),
      transparent: true,
      roughness: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }
  return rangoliMaterial;
}

let fairyGlowMaterial: THREE.MeshBasicMaterial | null = null;
function fairyGlow(): THREE.MeshBasicMaterial {
  if (!fairyGlowMaterial) {
    fairyGlowMaterial = new THREE.MeshBasicMaterial({ color: 0xffdf9e });
  }
  return fairyGlowMaterial;
}

let crystalMaterial: THREE.MeshStandardMaterial | null = null;
function crystalMat(): THREE.MeshStandardMaterial {
  if (!crystalMaterial) {
    crystalMaterial = new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      roughness: 0.08,
      metalness: 0.25,
      emissive: 0xffe2a8,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.9,
    });
  }
  return crystalMaterial;
}

/* ------------------------------------------------------------------ */
/* Chandelier + fairy lights                                           */
/* ------------------------------------------------------------------ */

function addChandelier(
  root: THREE.Group,
  x: number,
  topY: number,
  z: number,
  scale: number,
  drop: number,
  m: SceneMaterials
): void {
  const g = new THREE.Group();
  g.position.set(x, topY, z);
  g.scale.setScalar(scale);
  const localDrop = drop / scale;
  // chain
  addCyl(g, 0.028, 0.028, localDrop, m.gold, 0, -localDrop / 2, 0, { seg: 8, castShadow: false });
  addCyl(g, 0.1, 0.14, 0.12, m.gold, 0, -localDrop - 0.06, 0, { seg: 14, castShadow: false });
  // central stem
  const stemTop = -localDrop - 0.1;
  addCyl(g, 0.055, 0.075, 1.25, m.gold, 0, stemTop - 0.62, 0, { seg: 14, castShadow: false });
  addSphere(g, 0.16, m.gold, 0, stemTop - 1.3, 0, { ws: 16, hs: 12, castShadow: false });
  addCyl(g, 0.0, 0.06, 0.26, m.goldBright, 0, stemTop - 1.48, 0, { seg: 12, castShadow: false });
  // rings
  const ringY = stemTop - 0.36;
  const lowerY = stemTop - 0.86;
  const outer = new THREE.Mesh(torusGeo(0.68, 0.045, 10, 44), m.gold);
  outer.position.set(0, ringY, 0);
  outer.rotation.x = Math.PI / 2;
  g.add(outer);
  const inner = new THREE.Mesh(torusGeo(0.42, 0.035, 10, 36), m.gold);
  inner.position.set(0, lowerY, 0);
  inner.rotation.x = Math.PI / 2;
  g.add(inner);
  // curved arms
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ax = Math.sin(a);
    const az = Math.cos(a);
    addCyl(g, 0.018, 0.018, 0.68, m.gold, ax * 0.34, ringY - 0.18, az * 0.34, {
      rz: Math.PI / 2,
      ry: -a,
      seg: 6,
      castShadow: false,
    });
    // candles
    addCyl(g, 0.032, 0.038, 0.2, m.ivory, ax * 0.68, ringY + 0.12, az * 0.68, { seg: 10, castShadow: false });
    addSphere(g, 0.045, m.candle, ax * 0.68, ringY + 0.28, az * 0.68, { ws: 8, hs: 6, castShadow: false });
    addCyl(g, 0.06, 0.085, 0.035, m.gold, ax * 0.68, ringY + 0.015, az * 0.68, { seg: 12, castShadow: false });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const ax = Math.sin(a);
    const az = Math.cos(a);
    addCyl(g, 0.028, 0.034, 0.17, m.ivory, ax * 0.42, lowerY + 0.1, az * 0.42, { seg: 8, castShadow: false });
    addSphere(g, 0.04, m.candle, ax * 0.42, lowerY + 0.24, az * 0.42, { ws: 8, hs: 6, castShadow: false });
  }
  // crystal drops (instanced)
  const dropCount = 28;
  const crystals = new THREE.InstancedMesh(sphereGeo(1, 6, 5), crystalMat(), dropCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < dropCount; i++) {
    const outerRing = i < 16;
    const count = outerRing ? 16 : 12;
    const idx = outerRing ? i : i - 16;
    const a = (idx / count) * Math.PI * 2 + (outerRing ? 0.2 : 0.45);
    const radius = outerRing ? 0.62 : 0.34;
    const y = outerRing ? ringY - 0.18 - (idx % 3) * 0.1 : lowerY - 0.13 - (idx % 2) * 0.08;
    dummy.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius);
    dummy.rotation.set(0.3, a, 0.2);
    dummy.scale.set(0.03, 0.085, 0.03);
    dummy.updateMatrix();
    crystals.setMatrixAt(i, dummy.matrix);
  }
  crystals.instanceMatrix.needsUpdate = true;
  crystals.frustumCulled = false;
  g.add(crystals);
  root.add(g);
}

function addFairyString(
  root: THREE.Group,
  a: THREE.Vector3,
  b: THREE.Vector3,
  sag: number,
  m: SceneMaterials,
  spacing = 0.48
): void {
  const points: THREE.Vector3[] = [];
  const segments = 16;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = a.clone().lerp(b, t);
    p.y -= 4 * sag * t * (1 - t);
    points.push(p);
  }
  // wire
  const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0x2c241d }));
  root.add(line);
  // bulbs merged into one mesh per string
  const unit = sphereGeo(1, 6, 5);
  const parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  for (let i = 0; i < segments; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const len = p0.distanceTo(p1);
    const n = Math.max(1, Math.round(len / spacing));
    for (let k = 0; k < n; k++) {
      const p = p0.clone().lerp(p1, k / n);
      p.y -= 0.06;
      parts.push({ geo: unit, matrix: xform([p.x, p.y, p.z], [0.038, 0.05, 0.038]) });
    }
  }
  const geo = mergeTransformed(parts);
  if (geo) {
    const mesh = owned(new THREE.Mesh(geo, fairyGlow()));
    mesh.castShadow = false;
    root.add(mesh);
  }
  void m;
}

/* ------------------------------------------------------------------ */
/* Floor, walls, exits, aisles                                         */
/* ------------------------------------------------------------------ */

function addExitFloorZones(root: THREE.Group, plan: DesignPlan): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x45d48a,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const borderMat = new THREE.MeshBasicMaterial({
    color: 0x6ff0ab,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const exit of plan.exits) {
    const z = exit.clearanceZone;
    const cx = z.x + z.width / 2 - W / 2;
    const cz = z.y + z.depth / 2 - L / 2;
    const plane = new THREE.Mesh(planeGeo(z.width, z.depth), fillMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(cx, 0.026, cz);
    plane.renderOrder = 2;
    root.add(plane);
    const t = 0.06;
    for (const [bw, bd, bx, bz] of [
      [z.width, t, cx, cz + z.depth / 2],
      [z.width, t, cx, cz - z.depth / 2],
      [t, z.depth, cx + z.width / 2, cz],
      [t, z.depth, cx - z.width / 2, cz],
    ] as Array<[number, number, number, number]>) {
      const edge = new THREE.Mesh(boxGeo(bw, 0.012, bd), borderMat);
      edge.position.set(bx, 0.032, bz);
      edge.renderOrder = 3;
      root.add(edge);
    }
  }
}

function addAisles(root: THREE.Group, plan: DesignPlan, m: SceneMaterials): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  for (const aisle of plan.aisles) {
    if (aisle.type === "center_aisle") {
      const width = Math.max(1.1, Math.min(aisle.widthM, 2.6));
      const cx = aisle.x + aisle.width / 2 - W / 2;
      const cz = aisle.y + aisle.depth / 2 - L / 2;
      addBox(root, width, 0.024, aisle.depth, m.redCarpet, cx, 0.012, cz, { castShadow: false, receiveShadow: true });
      for (const sx of [-1, 1]) {
        addBox(root, 0.07, 0.03, aisle.depth, m.gold, cx + sx * (width / 2 + 0.035), 0.016, cz, { castShadow: false });
      }
    } else if (aisle.type === "cross_aisle") {
      // fine stone strip marking the cross aisle in front of the stage
      const cx = aisle.x + aisle.width / 2 - W / 2;
      const cz = aisle.y + aisle.depth / 2 - L / 2;
      const stripMat = new THREE.MeshBasicMaterial({ color: 0xd8b46a, transparent: true, opacity: 0.12, depthWrite: false });
      const plane = new THREE.Mesh(planeGeo(aisle.width * 0.94, aisle.depth * 0.55), stripMat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(cx, 0.022, cz);
      plane.renderOrder = 1;
      root.add(plane);
    }
  }
}

function addExitSign(root: THREE.Group, x: number, y: number, z: number, ry: number): void {
  // Backing sits at (x, y, z); the glowing face is nudged 2.5cm along its normal so it never z-fights.
  const nx = Math.sin(ry);
  const nz = Math.cos(ry);
  const sign = new THREE.Mesh(planeGeo(1.05, 0.4), exitSignMaterial());
  sign.position.set(x + nx * 0.028, y, z + nz * 0.028);
  sign.rotation.y = ry;
  root.add(sign);
  addBox(root, 1.13, 0.48, 0.04, exitSignBacking(), x, y, z, { ry, castShadow: false });
}

let signBackingMaterial: THREE.MeshBasicMaterial | null = null;
function exitSignBacking(): THREE.MeshBasicMaterial {
  if (!signBackingMaterial) signBackingMaterial = new THREE.MeshBasicMaterial({ color: 0x0b3c24 });
  return signBackingMaterial;
}

function addExitPortals(root: THREE.Group, plan: DesignPlan, m: SceneMaterials): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  for (const exit of plan.exits) {
    if (exit.wall !== "south") continue;
    const cx = exit.positionM - W / 2;
    const z = L / 2 - 0.12;
    const halfW = exit.widthM / 2 + 0.12;
    for (const sx of [-1, 1]) {
      addBox(root, 0.2, 2.75, 0.24, m.gold, cx + sx * halfW, 1.375, z, { castShadow: true });
      addBox(root, 0.34, 0.16, 0.36, m.goldBright, cx + sx * halfW, 2.76, z);
      addBox(root, 0.34, 0.16, 0.36, m.goldBright, cx + sx * halfW, 0.08, z);
      addBox(root, 0.38, 0.12, 0.4, m.marble, cx + sx * halfW, 0.04, z);
    }
    addBox(root, exit.widthM + 0.65, 0.22, 0.28, m.gold, cx, 2.88, z, { castShadow: true });
    addBox(root, exit.widthM + 0.42, 0.08, 0.34, m.maroonFabric, cx, 2.72, z, { castShadow: false });
    // floral spray on the portal
    addFlowerCluster(root, [cx - halfW, 3.05, z], 0.36, m, 601, 1.2);
    addFlowerCluster(root, [cx + halfW, 3.05, z], 0.36, m, 602, 1.2);
    addFlowerCluster(root, [cx, 3.15, z], 0.3, m, 603, 1.0);
    // exit sign readable from both sides
    addExitSign(root, cx, 2.48, z - 0.03, Math.PI);
    addExitSign(root, cx, 2.48, z + 0.05, 0);
  }
}

interface WallOpening {
  start: number;
  end: number;
  exit: DesignExit;
}

function wallOpenings(exits: DesignExit[], wall: RoomWall, length: number): WallOpening[] {
  return exits
    .filter((e) => e.wall === wall)
    .map((e) => ({
      start: Math.max(0, e.positionM - e.widthM / 2),
      end: Math.min(length, e.positionM + e.widthM / 2),
      exit: e,
    }))
    .sort((a, b) => a.start - b.start);
}

function insideOpening(openings: WallOpening[], pos: number, pad = 0.3): boolean {
  return openings.some((o) => pos >= o.start - pad && pos <= o.end + pad);
}

function addBallroomWalls(root: THREE.Group, plan: DesignPlan, m: SceneMaterials, wallH: number): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;

  const walls: Array<{ wall: RoomWall; horizontal: boolean; length: number }> = [
    { wall: "north", horizontal: true, length: W },
    { wall: "east", horizontal: false, length: L },
    { wall: "west", horizontal: false, length: L },
  ];

  for (const { wall, horizontal, length } of walls) {
    const openings = wallOpenings(plan.exits, wall, length);
    const segments: Array<[number, number]> = [];
    let cursor = 0;
    for (const op of openings) {
      if (op.start > cursor + 0.05) segments.push([cursor, op.start]);
      cursor = Math.max(cursor, op.end);
    }
    if (cursor < length - 0.05) segments.push([cursor, length]);

    const place = (segStart: number, segEnd: number, y: number, height: number, thickness: number, mat: THREE.Material) => {
      const segLen = segEnd - segStart;
      const mid = (segStart + segEnd) / 2;
      if (horizontal) {
        const worldX = -W / 2 + mid;
        const worldZ = wall === "north" ? -L / 2 - thickness / 2 : L / 2 + thickness / 2;
        addBox(root, segLen, height, thickness, mat, worldX, y, worldZ, { castShadow: false, receiveShadow: false });
      } else {
        const worldZ = -L / 2 + mid;
        const worldX = wall === "east" ? W / 2 + thickness / 2 : -W / 2 - thickness / 2;
        addBox(root, thickness, height, segLen, mat, worldX, y, worldZ, { castShadow: false, receiveShadow: false });
      }
    };

    for (const [s, e] of segments) {
      place(s, e, wallH / 2, wallH, WALL_T, m.plaster);
      // baseboard + cornice on the inner face
      const innerOffset = WALL_T / 2 + 0.035;
      const mid = (s + e) / 2;
      const segLen = e - s;
      if (horizontal) {
        const zIn = wall === "north" ? -L / 2 + 0.05 : L / 2 - 0.05;
        addBox(root, segLen, 0.22, 0.07, m.plasterDark, -W / 2 + mid, 0.11, zIn, { castShadow: false });
        addBox(root, segLen, 0.035, 0.075, m.gold, -W / 2 + mid, 0.235, zIn + 0.005, { castShadow: false });
        addBox(root, segLen, 0.2, 0.16, m.plasterDark, -W / 2 + mid, wallH - 0.1, zIn + 0.02, { castShadow: false });
        addBox(root, segLen, 0.045, 0.17, m.gold, -W / 2 + mid, wallH - 0.22, zIn + 0.025, { castShadow: false });
        addBox(root, segLen, 0.06, 0.025, m.goldSoft, -W / 2 + mid, 1.05, zIn + 0.01, { castShadow: false });
      } else {
        const xIn = wall === "east" ? W / 2 - 0.05 : -W / 2 + 0.05;
        addBox(root, 0.07, 0.22, segLen, m.plasterDark, xIn, 0.11, -L / 2 + mid, { castShadow: false });
        addBox(root, 0.075, 0.035, segLen, m.gold, xIn - (wall === "east" ? 0.005 : -0.005), 0.235, -L / 2 + mid, { castShadow: false });
        addBox(root, 0.16, 0.2, segLen, m.plasterDark, xIn - (wall === "east" ? 0.02 : -0.02), wallH - 0.1, -L / 2 + mid, { castShadow: false });
        addBox(root, 0.17, 0.045, segLen, m.gold, xIn - (wall === "east" ? 0.025 : -0.025), wallH - 0.22, -L / 2 + mid, { castShadow: false });
        addBox(root, 0.025, 0.06, segLen, m.goldSoft, xIn - (wall === "east" ? 0.01 : -0.01), 1.05, -L / 2 + mid, { castShadow: false });
      }
      void innerOffset;
    }

    // Lintels + door frames
    for (const op of openings) {
      const lintelH = Math.max(0, wallH - DOOR_H);
      if (lintelH > 0.05) {
        place(op.start, op.end, DOOR_H + lintelH / 2, lintelH, WALL_T, m.plaster);
      }
      const cx = op.exit.positionM - (horizontal ? W / 2 : L / 2);
      const doorW = op.end - op.start;
      if (horizontal) {
        const z = -L / 2 + 0.02;
        for (const sx of [-1, 1]) {
          addBox(root, 0.14, DOOR_H, 0.24, m.gold, -W / 2 + op.start - 0.04 + (sx > 0 ? doorW + 0.08 : 0), DOOR_H / 2, z, { castShadow: false });
        }
        addBox(root, doorW + 0.36, 0.16, 0.26, m.gold, -W / 2 + (op.start + op.end) / 2, DOOR_H + 0.08, z, { castShadow: false });
        addExitSign(root, -W / 2 + (op.start + op.end) / 2, Math.min(wallH - 0.35, DOOR_H + 0.45), -L / 2 + 0.06, 0);
      } else {
        const x = wall === "east" ? W / 2 - 0.02 : -W / 2 + 0.02;
        const zMid = -L / 2 + (op.start + op.end) / 2;
        for (const sz of [-1, 1]) {
          addBox(root, 0.24, DOOR_H, 0.14, m.gold, x, DOOR_H / 2, zMid + sz * (doorW / 2 + 0.04), { castShadow: false });
        }
        addBox(root, 0.26, 0.16, doorW + 0.36, m.gold, x, DOOR_H + 0.08, zMid, { castShadow: false });
        const ry = wall === "east" ? -Math.PI / 2 : Math.PI / 2;
        addExitSign(root, x + (wall === "east" ? -0.06 : 0.06), Math.min(wallH - 0.35, DOOR_H + 0.45), zMid, ry);
      }
      void cx;
      void doorW;
    }
  }

  // Pilasters + wall sconces on north/east/west walls (avoiding openings)
  const sconceFixture = (x: number, y: number, z: number, face: "north" | "east" | "west") => {
    const dx = face === "east" ? -0.18 : face === "west" ? 0.18 : 0;
    const dz = face === "north" ? 0.18 : 0;
    addBox(root, face === "north" ? 0.1 : 0.14, 0.1, face === "north" ? 0.14 : 0.1, m.gold, x + dx, y, z + dz, { castShadow: false });
    addCyl(root, 0.07, 0.1, 0.2, m.candle, x + dx * 1.7, y + 0.08, z + dz * 1.7, { seg: 12, castShadow: false });
    addSphere(root, 0.075, m.candle, x + dx * 1.7, y + 0.23, z + dz * 1.7, { ws: 10, hs: 8, castShadow: false });
  };

  const northOpenings = wallOpenings(plan.exits, "north", W);
  const northCount = Math.max(2, Math.floor(W / 4.2));
  for (let i = 0; i < northCount; i++) {
    const pos = ((i + 0.5) / northCount) * W;
    if (insideOpening(northOpenings, pos, 0.6)) continue;
    // avoid pilaster directly behind mandap? still looks good.
    const x = -W / 2 + pos;
    addBox(root, 0.34, wallH, 0.18, m.plasterDark, x, wallH / 2, -L / 2 + 0.09, { castShadow: false });
    addBox(root, 0.44, 0.16, 0.26, m.gold, x, wallH - 0.35, -L / 2 + 0.13, { castShadow: false });
    addBox(root, 0.42, 0.2, 0.24, m.marble, x, 0.1, -L / 2 + 0.12, { castShadow: false });
    sconceFixture(x, 2.45, -L / 2, "north");
  }
  for (const wall of ["east", "west"] as const) {
    const openings = wallOpenings(plan.exits, wall, L);
    const count = Math.max(2, Math.floor(L / 4.2));
    for (let i = 0; i < count; i++) {
      const pos = ((i + 0.5) / count) * L;
      if (insideOpening(openings, pos, 0.6)) continue;
      const z = -L / 2 + pos;
      const x = wall === "east" ? W / 2 - 0.09 : -W / 2 + 0.09;
      addBox(root, 0.18, wallH, 0.34, m.plasterDark, x, wallH / 2, z, { castShadow: false });
      addBox(root, 0.26, 0.16, 0.44, m.gold, x + (wall === "east" ? -0.04 : 0.04), wallH - 0.35, z, { castShadow: false });
      addBox(root, 0.24, 0.2, 0.42, m.marble, x + (wall === "east" ? -0.03 : 0.03), 0.1, z, { castShadow: false });
      sconceFixture(x, 2.45, z, wall);
    }
  }

  // South corner piers (front cutaway)
  for (const sx of [-1, 1]) {
    addBox(root, 0.55, wallH, 0.55, m.plasterDark, sx * (W / 2 + 0.05), wallH / 2, L / 2 + 0.05, { castShadow: false });
    addBox(root, 0.68, 0.2, 0.68, m.gold, sx * (W / 2 + 0.05), wallH - 0.2, L / 2 + 0.05, { castShadow: false });
    addBox(root, 0.68, 0.22, 0.68, m.marble, sx * (W / 2 + 0.05), 0.11, L / 2 + 0.05, { castShadow: false });
  }
}

/* ------------------------------------------------------------------ */
/* Ballroom + garden                                                   */
/* ------------------------------------------------------------------ */

function buildBallroom(root: THREE.Group, plan: DesignPlan, theme: ThemeId, m: SceneMaterials, chandelierPoints: Array<{ x: number; y: number; z: number }>): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const wallH = Math.max(3.2, plan.room.ceilingHeightM ?? 4.5);

  // outer ground
  const outer = addBox(root, 180, 0.1, 180, new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 1 }), 0, -0.19, 0, { castShadow: false });
  outer.receiveShadow = false;

  // polished marble floor
  addBox(root, W, 0.16, L, m.marble, 0, -0.08, 0, { castShadow: false, receiveShadow: true });
  // gold inlay border
  const inset = 0.55;
  for (const [bw, bd, bx, bz] of [
    [W - inset * 2, 0.08, 0, -L / 2 + inset],
    [W - inset * 2, 0.08, 0, L / 2 - inset],
    [0.08, L - inset * 2, -W / 2 + inset, 0],
    [0.08, L - inset * 2, W / 2 - inset, 0],
  ] as Array<[number, number, number, number]>) {
    addBox(root, bw, 0.012, bd, m.goldSoft, bx, 0.006, bz, { castShadow: false });
  }
  // dark border rim around the floor slab
  addBox(root, W + 0.3, 0.12, 0.18, m.darkWood, 0, -0.05, L / 2 + 0.1, { castShadow: false });
  addBox(root, W + 0.3, 0.12, 0.18, m.darkWood, 0, -0.05, -L / 2 - 0.1, { castShadow: false });

  addBallroomWalls(root, plan, m, wallH);

  // Entrance rangoli motif
  const rangoli = new THREE.Mesh(planeGeo(2.6, 2.6), rangoliMaterialCached());
  rangoli.rotation.x = -Math.PI / 2;
  rangoli.rotation.z = 0.3;
  rangoli.position.set(0, 0.018, L / 2 - 1.85);
  rangoli.renderOrder = 2;
  root.add(rangoli);

  // Chandeliers
  const canHang = wallH >= 4.2;
  if (canHang) {
    const scale = Math.max(0.55, Math.min(1.15, (wallH - 1.3) / 5.4));
    const drop = Math.max(0.45, Math.min(2.4, wallH - 5.6));
    const chandelierPositions: Array<[number, number]> =
      W >= 11
        ? [
            [-W * 0.27, L * 0.02],
            [W * 0.27, L * 0.02],
          ]
        : [[0, L * 0.04]];
    for (const [cx, cz] of chandelierPositions) {
      addChandelier(root, cx, wallH - 0.02, cz, scale, drop, m);
      chandelierPoints.push({ x: cx, y: wallH - drop - 1.0 * scale, z: cz });
    }
  }

  // Floral urns at the back corners of the room (set dressing)
  const urnH = 1.15;
  for (const sx of [-1, 1]) {
    const ux = sx * (W / 2 - 0.75);
    const uz = -L / 2 + 0.78;
    addCyl(root, 0.25, 0.4, 0.14, m.gold, ux, 0.07, uz, { seg: 20, castShadow: true });
    addCyl(root, 0.18, 0.28, urnH - 0.3, m.gold, ux, 0.14 + (urnH - 0.3) / 2, uz, { seg: 20, castShadow: true });
    addCyl(root, 0.38, 0.24, 0.16, m.goldBright, ux, urnH, uz, { seg: 20 });
    addFlowerCluster(root, [ux, urnH + 0.5, uz], 0.52, m, sx > 0 ? 701 : 702, 1.6);
  }
  // full-length curtains on the east/west corners near stage
  for (const sx of [-1, 1]) {
    const count = 4;
    for (let i = 0; i < count; i++) {
      const drape = new THREE.Mesh(cylGeo(0.18, 0.21, Math.min(wallH * 0.8, 5.5), 10), i % 2 === 0 ? m.ivoryFabric : m.blushFabric);
      drape.position.set(sx * (W / 2 - 0.25), Math.min(wallH * 0.8, 5.5) / 2, -L / 2 + 0.5 + i * 0.35);
      drape.scale.z = 0.7;
      drape.castShadow = false;
      root.add(drape);
    }
  }
  void theme;
}

function buildFestivalGround(root: THREE.Group, plan: DesignPlan, theme: ThemeId, m: SceneMaterials, chandelierPoints: Array<{ x: number; y: number; z: number }>): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;

  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(theme), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 18), skyMat);
  sky.renderOrder = -10;
  root.add(sky);

  // Open field + turf floor
  addBox(root, 190, 0.1, 190, m.grass, 0, -0.13, 0, { castShadow: false, receiveShadow: true });
  addBox(root, W, 0.065, L, m.grass, 0, 0.033, 0, { castShadow: false, receiveShadow: true });

  // Stone entry path from south entrance toward the FOH / stage
  const pathW = Math.min(3.4, Math.max(2.2, W * 0.1));
  addBox(root, pathW, 0.02, Math.max(3, L * 0.32), m.stone, 0, 0.075, L / 2 - Math.max(3, L * 0.32) / 2, {
    castShadow: false,
    receiveShadow: true,
  });

  // Low metal perimeter fence on east/west edges, leaving exit gaps open
  for (const wall of ["east", "west"] as const) {
    const openings = wallOpenings(plan.exits, wall, L).map((o) => [o.start - 0.25, o.end + 0.25]);
    const segments: Array<[number, number]> = [];
    let cursor = 0;
    for (const [s, e] of openings.sort((a, b) => a[0] - b[0])) {
      if (s > cursor) segments.push([cursor, s]);
      cursor = Math.max(cursor, e);
    }
    if (cursor < L) segments.push([cursor, L]);
    for (const [s, e] of segments) {
      if (e - s < 0.4) continue;
      const x = wall === "east" ? W / 2 + 0.45 : -W / 2 - 0.45;
      const midZ = -L / 2 + (s + e) / 2;
      const len = e - s;
      addBox(root, 0.08, 0.11, len, m.metal, x, 1.02, midZ, { castShadow: false });
      addBox(root, 0.06, 0.09, len, m.metal, x, 0.56, midZ, { castShadow: false });
      addBox(root, 0.015, 0.78, len, m.black, x, 0.62, midZ, { castShadow: false });
      const posts = Math.max(2, Math.round(len / 3.2) + 1);
      for (let i = 0; i < posts; i++) {
        const pz = -L / 2 + s + (i / (posts - 1)) * len;
        addCyl(root, 0.045, 0.055, 1.12, m.metal, x, 0.56, pz, { seg: 8, castShadow: false });
      }
    }
  }

  // Floodlight towers at the four corners
  const corners: Array<[number, number, number]> = [
    [-1, -1, 1],
    [1, -1, 2],
    [-1, 1, 3],
    [1, 1, 4],
  ];
  for (const [sx, sz, idx] of corners) {
    const px = sx * (W / 2 + 1.25);
    const pz = sz * (L / 2 + 1.25);
    addCyl(root, 0.085, 0.12, 7.2, m.metal, px, 3.6, pz, { seg: 10, castShadow: false });
    addBox(root, 0.95, 0.36, 0.5, m.black, px, 7.25, pz, { castShadow: false });
    const lamp = new THREE.Mesh(planeGeo(0.78, 0.24), m.screenGlow);
    lamp.position.set(px - sx * 0.26, 7.25, pz - sz * 0.26);
    lamp.lookAt(0, 2, 0);
    root.add(lamp);
    // Soft floodlight wash across the field
    const lampPos = new THREE.Vector3(px - sx * 0.26, 7.25, pz - sz * 0.26);
    const target = new THREE.Vector3(-sx * W * 0.12, 0.8, -sz * L * 0.12);
    const dir = target.clone().sub(lampPos);
    const length = dir.length() * 0.72;
    dir.normalize();
    const beam = owned(new THREE.Mesh(new THREE.ConeGeometry(Math.max(2.4, length * 0.28), length, 18, 1, true), floodBeam()));
    beam.position.copy(lampPos).addScaledVector(dir, length / 2);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate());
    beam.castShadow = false;
    beam.receiveShadow = false;
    beam.renderOrder = 3;
    root.add(beam);
    if (idx <= 3) chandelierPoints.push({ x: px - sx * 1.2, y: 6.8, z: pz - sz * 1.2 });
  }

  // Low entry marker flags either side of the south path
  for (const sx of [-1, 1]) {
    const fx = sx * (pathW / 2 + 0.7);
    const fz = L / 2 - 1.2;
    addCyl(root, 0.035, 0.045, 3.2, m.metal, fx, 1.6, fz, { seg: 10, castShadow: false });
    addBox(root, 0.7, 0.9, 0.035, sx > 0 ? m.maroonFabric : m.goldSoft, fx, 2.75, fz, { castShadow: false });
  }
}

function buildGarden(root: THREE.Group, plan: DesignPlan, theme: ThemeId, m: SceneMaterials, chandelierPoints: Array<{ x: number; y: number; z: number }>): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;

  // Sky dome
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(theme), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 18), skyMat);
  sky.renderOrder = -10;
  root.add(sky);

  // Big lawn
  addBox(root, 180, 0.1, 180, m.grass, 0, -0.13, 0, { castShadow: false, receiveShadow: true });

  // Room floor: lawn inside, with a stone terrace and central path
  // perimeter stone edging
  for (const [bw, bd, bx, bz] of [
    [W + 0.5, 0.24, 0, -L / 2],
    [W + 0.5, 0.24, 0, L / 2],
    [0.24, L + 0.5, -W / 2, 0],
    [0.24, L + 0.5, W / 2, 0],
  ] as Array<[number, number, number, number]>) {
    addBox(root, bw, 0.08, bd, m.stone, bx, 0.02, bz, { castShadow: false });
  }
  // stone ceremony path from entrance to stage
  const stage = plan.objects.find((o) => o.type === "stage");
  const stageFront = stage ? stage.y + stage.depth / 2 - L / 2 : -L / 2 + 2.5;
  const pathStart = L / 2 - 0.8;
  const pathLen = Math.max(1, pathStart - stageFront);
  const pathW = Math.min(3.2, Math.max(2.2, W * 0.11));
  addBox(root, pathW, 0.06, pathLen, m.stone, 0, 0.035, stageFront + pathLen / 2, { castShadow: false, receiveShadow: true });
  for (const sx of [-1, 1]) {
    addBox(root, 0.12, 0.07, pathLen, m.goldSoft, sx * (pathW / 2 + 0.06), 0.04, stageFront + pathLen / 2, { castShadow: false });
  }
  // rangoli at path entrance
  const rangoli = new THREE.Mesh(planeGeo(2.4, 2.4), rangoliMaterialCached());
  rangoli.rotation.x = -Math.PI / 2;
  rangoli.position.set(0, 0.072, L / 2 - 1.55);
  rangoli.renderOrder = 2;
  root.add(rangoli);

  // Hedge boundary (with gaps at south exits and east secondary exit)
  const hedgeH = 0.95;
  const hedgeT = 0.7;
  // east/west hedges in segments avoiding exits
  for (const wall of ["east", "west"] as const) {
    const openings = wallOpenings(plan.exits, wall, L).map((o) => [o.start - 0.15, o.end + 0.15]);
    const segments: Array<[number, number]> = [];
    let cursor = 0;
    for (const [s, e] of openings.sort((a, b) => a[0] - b[0])) {
      if (s > cursor) segments.push([cursor, s]);
      cursor = Math.max(cursor, e);
    }
    if (cursor < L) segments.push([cursor, L]);
    for (const [s, e] of segments) {
      if (e - s < 0.4) continue;
      const x = wall === "east" ? W / 2 + hedgeT / 2 + 0.25 : -W / 2 - hedgeT / 2 - 0.25;
      addBox(root, hedgeT, hedgeH, e - s, m.hedge, x, hedgeH / 2, -L / 2 + (s + e) / 2, { castShadow: true, receiveShadow: true });
      // rounded top blobs
      const blobs = Math.max(1, Math.round((e - s) / 1.4));
      for (let i = 0; i < blobs; i++) {
        const bz = -L / 2 + s + ((i + 0.5) / blobs) * (e - s);
        const blob = addSphere(root, 0.5, m.hedge, x, hedgeH + 0.05, bz, { ws: 10, hs: 8, castShadow: false });
        blob.scale.set(0.75, 0.55, 1.25);
      }
    }
  }
  // north hedge behind stage
  addBox(root, W + hedgeT + 0.5, hedgeH, hedgeT, m.hedge, 0, hedgeH / 2, -L / 2 - hedgeT / 2 - 0.25, { castShadow: true, receiveShadow: true });

  // Ornamental trees outside corners
  const treeSpots: Array<[number, number, number]> = [
    [-W / 2 - 2.2, -L / 2 - 1.4, 1.15],
    [W / 2 + 2.2, -L / 2 - 1.4, 1.2],
    [-W / 2 - 2.4, L / 2 + 1.4, 1.05],
    [W / 2 + 2.4, L / 2 + 1.4, 1.1],
    [-W / 2 - 1.8, 0.5, 0.9],
    [W / 2 + 1.8, -0.5, 0.95],
  ];
  for (const [tx, tz, s] of treeSpots) {
    addCyl(root, 0.14 * s, 0.22 * s, 2.6 * s, m.trunk, tx, 1.3 * s, tz, { seg: 10, castShadow: true });
    const blobs: Array<[number, number, number, number]> = [
      [0, 3.1, 0, 1.35],
      [-0.7, 2.7, 0.3, 0.95],
      [0.65, 2.8, -0.25, 1.05],
      [0.1, 3.7, 0.2, 0.9],
    ];
    for (const [bx, by, bz, br] of blobs) {
      const blob = addSphere(root, br * s, m.hedge, tx + bx * s, by * s, tz + bz * s, { ws: 12, hs: 9, castShadow: true });
      blob.scale.y = 0.85;
    }
  }

  // Fairy-light strings across the lawn + poles
  const lightHeight = Math.min(4.6, Math.max(3.6, (plan.room.ceilingHeightM || 4.2)));
  const fractions = [-0.36, -0.18, 0, 0.18, 0.36];
  const poleMat = m.darkWood;
  for (const f of fractions) {
    const px = f * W;
    const zN = -L / 2 + 0.35;
    const zS = L / 2 - 0.35;
    for (const pz of [zN, zS]) {
      addCyl(root, 0.055, 0.075, lightHeight, poleMat, px, lightHeight / 2, pz, { seg: 8, castShadow: false });
      addSphere(root, 0.08, m.gold, px, lightHeight + 0.06, pz, { ws: 10, hs: 8, castShadow: false });
    }
    addFairyString(root, new THREE.Vector3(px, lightHeight, zN), new THREE.Vector3(px, lightHeight, zS), 0.55, m);
  }
  // cross string near the entrance for canopy depth
  addFairyString(
    root,
    new THREE.Vector3(-W * 0.36, lightHeight, L * 0.16),
    new THREE.Vector3(W * 0.36, lightHeight, L * 0.16),
    0.42,
    m
  );
  addFairyString(
    root,
    new THREE.Vector3(-W * 0.36, lightHeight, -L * 0.22),
    new THREE.Vector3(W * 0.36, lightHeight, -L * 0.22),
    0.42,
    m
  );

  // Fairy-light anchor points for warm point lights in the garden
  chandelierPoints.push({ x: -W * 0.22, y: 3.4, z: -L * 0.08 });
  chandelierPoints.push({ x: W * 0.22, y: 3.4, z: -L * 0.08 });

  // Pathway lanterns
  for (let i = 0; i < 3; i++) {
    const lz = stageFront + 2.2 + i * Math.min(3.6, pathLen / 3.4);
    for (const sx of [-1, 1]) {
      const lx = sx * (pathW / 2 + 0.55);
      addBox(root, 0.28, 0.08, 0.28, m.gold, lx, 0.06, lz, { castShadow: false });
      addBox(root, 0.22, 0.36, 0.22, m.candle, lx, 0.28, lz, { castShadow: false });
      addBox(root, 0.3, 0.06, 0.3, m.gold, lx, 0.5, lz, { castShadow: false });
    }
  }

  // Floral arrangements framing the stage (outside stage footprint)
  if (stage) {
    const sz = stage.y - L / 2;
    const sxOff = stage.width / 2 + 0.65;
    for (const sx of [-1, 1]) {
      addCyl(root, 0.18, 0.3, 0.72, m.gold, sx * sxOff, 0.36, sz + 0.2, { seg: 18, castShadow: true });
      addFlowerCluster(root, [sx * sxOff, 1.18, sz + 0.2], 0.5, m, sx > 0 ? 801 : 802, 1.5);
    }
  }

  // Potted palms around the path
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const pz = stageFront + 3.2 + i * Math.min(5.5, Math.max(2, pathLen / 2.6));
      const px = sx * (W / 2 - 1.2);
      addCyl(root, 0.32, 0.24, 0.55, m.gold, px, 0.27, pz, { seg: 18, castShadow: true });
      addCyl(root, 0.045, 0.07, 1.4, m.trunk, px, 1.2, pz, { seg: 8, castShadow: true });
      const parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + i;
        const len = 0.95;
        parts.push({
          geo: new THREE.SphereGeometry(1, 8, 6),
          matrix: xform([px + Math.sin(a) * len * 0.5, 2.0, pz + Math.cos(a) * len * 0.5], [len * 0.55, 0.05, 0.17], [0.25, a, -0.35]),
        });
      }
      const merged = mergeTransformed(parts);
      if (merged) {
        const leaves = owned(new THREE.Mesh(merged, m.foliage));
        leaves.castShadow = true;
        root.add(leaves);
      }
    }
  }
  void chandelierPoints;
}

/* ------------------------------------------------------------------ */
/* Lights                                                              */
/* ------------------------------------------------------------------ */

function addLights(
  lights: THREE.Group,
  plan: DesignPlan,
  theme: ThemeId,
  consts: ThemeLighting,
  chandelierPoints: Array<{ x: number; y: number; z: number }>,
  lowPower = false
): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const wallH = Math.max(3.2, plan.room.ceilingHeightM ?? 4.5);
  const span = Math.max(W, L);

  const hemi = new THREE.HemisphereLight(consts.hemiSky, consts.hemiGround, consts.hemiIntensity);
  lights.add(hemi);

  const sun = new THREE.DirectionalLight(consts.sunColor, consts.sunIntensity);
  const [sx, sy, sz] = consts.sunPos;
  sun.position.set(sx * span, Math.max(12, wallH + 8 + sy * 6), sz * span + L * 0.25);
  sun.target.position.set(0, 0, -L * 0.06);
  lights.add(sun);
  lights.add(sun.target);
  sun.castShadow = true;
  const shadowSize = lowPower ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const shadowSpan = span * 0.72;
  sun.shadow.camera.left = -shadowSpan;
  sun.shadow.camera.right = shadowSpan;
  sun.shadow.camera.top = shadowSpan;
  sun.shadow.camera.bottom = -shadowSpan;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.025;

  // Fill light from the camera side so the foreground never goes black.
  const fill = new THREE.DirectionalLight(
    plan.room.openSky ? 0xbcd4ff : 0xffe4c4,
    consts.fillIntensity
  );
  fill.position.set(-W * 0.3, 8, L * 0.8);
  fill.target.position.set(0, 0.8, 0);
  lights.add(fill);
  lights.add(fill.target);

  // Warm points (chandelier / garden string area)
  const points = chandelierPoints.slice(0, 3);
  for (const p of points) {
    const pl = new THREE.PointLight(consts.pointColor, consts.pointIntensity, Math.max(W, L) * 1.15, 1.8);
    pl.position.set(p.x, p.y, p.z);
    lights.add(pl);
  }

  // Stage key + fill spots
  const stage = plan.objects.find((o) => o.type === "stage");
  if (stage) {
    const stageX = stage.x - W / 2;
    const stageZ = stage.y - L / 2;
    const stageTopY = Math.max(1.2, (stage.heightM ?? 0.6) + 1.9);
    const target = new THREE.Object3D();
    target.position.set(stageX, stageTopY, stageZ - stage.depth * 0.08);
    lights.add(target);
    const isConcert = plan.eventType === "concert_festival";
    const isCampus = plan.eventType === "campus_event";
    const spotColors: [number, number] = isConcert
      ? [0x7dd3fc, 0xff6bb5]
      : isCampus
        ? [0xffe0a8, 0xe8c675]
        : [0xffd08a, 0xff9eb8];
    const spotPositions: Array<[number, number, number, number, number, number]> = [
      [stageX - stage.width * 0.85, (plan.room.ceilingHeightM ?? 4.5) + 0.8, stageZ + stage.depth * 1.6, spotColors[0], consts.spotA, 0.46],
      [stageX + stage.width * 0.85, (plan.room.ceilingHeightM ?? 4.5) + 0.8, stageZ + stage.depth * 1.6, spotColors[1], consts.spotB, 0.5],
    ];
    for (const [px, py, pz, color, intensity, angle] of spotPositions) {
      const spot = new THREE.SpotLight(color, intensity, 30, angle, 0.7, 1.3);
      spot.position.set(px, Math.max(py, 5.5), pz);
      spot.target = target;
      lights.add(spot);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Phase 5C: custom dot-to-dot polygon venues                          */
/* ------------------------------------------------------------------ */

let customOuterGroundMaterial: THREE.MeshStandardMaterial | null = null;
function customOuterGround(): THREE.MeshStandardMaterial {
  if (!customOuterGroundMaterial) {
    customOuterGroundMaterial = new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 1 });
  }
  return customOuterGroundMaterial;
}

function buildCustomVenue(
  root: THREE.Group,
  plan: DesignPlan,
  theme: ThemeId,
  m: SceneMaterials,
  chandelierPoints: Array<{ x: number; y: number; z: number }>
): void {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const spaces = plan.room.spaces || [];
  const anyOutdoor = plan.room.openSky || spaces.some((s) => s.kind === "outdoor");

  if (anyOutdoor) {
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTexture(theme),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 18), skyMat);
    sky.renderOrder = -10;
    root.add(sky);
  }
  // Ground outside the drawn spaces.
  addBox(root, 190, 0.1, 190, anyOutdoor ? m.grass : customOuterGround(), 0, -0.13, 0, {
    castShadow: false,
    receiveShadow: true,
  });

  spaces.forEach((space, spaceIndex) => {
    if (!Array.isArray(space.points) || space.points.length < 3) return;
    const isOutdoor = space.kind === "outdoor";
    const wallH = isOutdoor
      ? 0.55
      : Math.max(2.6, Math.min(14, space.ceilingHeightM ?? plan.room.ceilingHeightM ?? 4.5));

    const shape = new THREE.Shape();
    space.points.forEach((p, index) => {
      const sx = p.x - W / 2;
      const sy = -(p.y - L / 2);
      if (index === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    });
    shape.closePath();
    const floorGeo = new THREE.ShapeGeometry(shape);
    const floorMesh = owned(new THREE.Mesh(floorGeo, isOutdoor ? m.grass : m.marble));
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.032;
    floorMesh.receiveShadow = true;
    floorMesh.castShadow = false;
    root.add(floorMesh);

    for (let i = 0; i < space.points.length; i++) {
      const a = space.points[i];
      const b = space.points[(i + 1) % space.points.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const mx = (a.x + b.x) / 2 - W / 2;
      const mz = (a.y + b.y) / 2 - L / 2;
      const ry = -Math.atan2(dy, dx);
      if (isOutdoor) {
        addBox(root, len, wallH, 0.14, m.plasterDark, mx, wallH / 2, mz, {
          ry,
          castShadow: false,
          receiveShadow: true,
        });
        addBox(root, len, 0.06, 0.18, m.metal, mx, wallH + 0.03, mz, { ry, castShadow: false });
        addCyl(root, 0.07, 0.08, wallH + 0.35, m.metal, a.x - W / 2, (wallH + 0.35) / 2, a.y - L / 2, {
          seg: 8,
          castShadow: false,
        });
      } else {
        addBox(root, len, wallH, 0.18, m.plaster, mx, wallH / 2, mz, {
          ry,
          castShadow: false,
          receiveShadow: true,
        });
        addBox(root, len, 0.05, 0.22, m.gold, mx, wallH - 0.03, mz, { ry, castShadow: false });
        addBox(root, len, 0.16, 0.2, m.plasterDark, mx, 0.08, mz, { ry, castShadow: false });
      }
    }

    if (!isOutdoor) {
      const c = spaceCentroid(space.points);
      const cx = c.x - W / 2;
      const cz = c.y - L / 2;
      if (spaceIndex === 0 && wallH >= 4.2) {
        const scale = Math.max(0.5, Math.min(1.0, (wallH - 1.3) / 5.4));
        const drop = Math.max(0.45, Math.min(2.0, wallH - 5.2));
        addChandelier(root, cx, wallH - 0.03, cz, scale, drop, m);
      }
      if (chandelierPoints.length < 3) {
        chandelierPoints.push({ x: cx, y: Math.max(2.8, wallH - 1.2), z: cz });
      }
    }
  });
}

/* ------------------------------------------------------------------ */
/* Public builder                                                      */
/* ------------------------------------------------------------------ */

export function buildVenue(
  plan: DesignPlan,
  theme: ThemeId,
  m: SceneMaterials,
  quality: { lowPower?: boolean } = {}
): VenueBuildResult {
  const root = new THREE.Group();
  const lights = new THREE.Group();
  const consts = THEMES[theme];
  const chandelierPoints: Array<{ x: number; y: number; z: number }> = [];
  const W = plan.room.widthM;
  const L = plan.room.lengthM;

  const customSpaces =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  if (customSpaces.length > 0) {
    buildCustomVenue(root, plan, theme, m, chandelierPoints);
  } else if (plan.room.openSky) {
    if (plan.eventType === "concert_festival" || plan.eventType === "campus_event") {
      buildFestivalGround(root, plan, theme, m, chandelierPoints);
    } else {
      buildGarden(root, plan, theme, m, chandelierPoints);
    }
  } else {
    buildBallroom(root, plan, theme, m, chandelierPoints);
  }

  addAisles(root, plan, m);
  if (customSpaces.length === 0) {
    addExitFloorZones(root, plan);
    addExitPortals(root, plan, m);
  }

  // Exit signs for non-south walls are added inside the ballroom wall builder.
  // In the open garden, every exit is a garden gate portal.
  if (customSpaces.length === 0 && plan.room.openSky) {
    for (const exit of plan.exits) {
      if (exit.wall === "south") continue;
      const isHorizontal = exit.wall === "north";
      const depth = 0.35;
      if (isHorizontal) {
        const z = exit.wall === "north" ? -L / 2 - depth : L / 2 + depth;
        const cx = exit.positionM - W / 2;
        for (const sx of [-1, 1]) {
          addBox(root, 0.2, 2.6, 0.22, m.gold, cx + sx * (exit.widthM / 2 + 0.1), 1.3, z, { castShadow: true });
          addBox(root, 0.3, 0.16, 0.3, m.goldBright, cx + sx * (exit.widthM / 2 + 0.1), 2.62, z);
        }
        addBox(root, exit.widthM + 0.6, 0.2, 0.26, m.gold, cx, 2.75, z);
        addFlowerCluster(root, [cx, 2.95, z], 0.34, m, 611, 1.1);
        addExitSign(root, cx, 2.32, z + (exit.wall === "north" ? 0.14 : -0.14), exit.wall === "north" ? 0 : 0);
      } else {
        const x = exit.wall === "east" ? W / 2 + depth : -W / 2 - depth;
        const cz = exit.positionM - L / 2;
        for (const sz of [-1, 1]) {
          addBox(root, 0.22, 2.6, 0.2, m.gold, x, 1.3, cz + sz * (exit.widthM / 2 + 0.1), { castShadow: true });
          addBox(root, 0.3, 0.16, 0.3, m.goldBright, x, 2.62, cz + sz * (exit.widthM / 2 + 0.1));
        }
        addBox(root, 0.26, 0.2, exit.widthM + 0.6, m.gold, x, 2.75, cz);
        addFlowerCluster(root, [x, 2.95, cz], 0.34, m, 612, 1.1);
        addExitSign(root, x + (exit.wall === "east" ? -0.14 : 0.14), 2.32, cz, exit.wall === "east" ? -Math.PI / 2 : Math.PI / 2);
      }
    }
  }

  addLights(lights, plan, theme, consts, chandelierPoints, quality.lowPower === true);

  const background = plan.room.openSky ? new THREE.Color(consts.skyFog) : new THREE.Color(consts.bgIndoor);
  const fog = plan.room.openSky
    ? new THREE.Fog(consts.skyFog, Math.max(W, L) * 2.4, Math.max(W, L) * 7.5)
    : new THREE.Fog(consts.bgIndoor, Math.max(W, L) * 2.4, Math.max(W, L) * 7);

  return {
    root,
    lights,
    background,
    fog,
    exposure: consts.exposure,
    envIntensity: consts.envIntensity,
    bloom: consts.bloom,
    chandelierPoints,
  };
}
