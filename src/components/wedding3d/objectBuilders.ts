import * as THREE from "three";
import type { CatalogComponent, CustomComponent, DesignObject, ThemeId } from "./types";
import {
  addBox,
  addCyl,
  addFlowerCluster,
  addGarland,
  addMesh,
  addSphere,
  boxGeo,
  campusBannerTexture,
  cylGeo,
  eventScreenTexture,
  getMaterials,
  mergeTransformed,
  owned,
  planeGeo,
  seeded,
  sphereGeo,
  torusGeo,
  welcomeSignTexture,
  xform,
  type SceneMaterials,
} from "./sceneKit";

export interface BuilderEnv {
  materials: SceneMaterials;
  roomHeight: number;
  openSky: boolean;
  theme: ThemeId;
  eventType: string;
  customComponents?: Map<string, CustomComponent>;
  catalogComponents?: Map<string, CatalogComponent>;
}

export function makeBuilderEnv(
  theme: ThemeId,
  roomHeight: number,
  openSky: boolean,
  eventType = "wedding"
): BuilderEnv {
  return { materials: getMaterials(), roomHeight, openSky, theme, eventType };
}

interface SweepBeamOptions {
  up?: boolean;
  baseX?: number;
  baseZ?: number;
  phase?: number;
  speed?: number;
  swingX?: number;
  swingZ?: number;
  opacity?: number;
  segments?: number;
}

/** Additive cone beam with a pivot tagged for the engine's gentle sweep animation. */
function addSweepBeam(
  parent: THREE.Group,
  color: number,
  radius: number,
  length: number,
  x: number,
  y: number,
  z: number,
  opts: SweepBeamOptions = {}
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: opts.opacity ?? 0.08,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cone = owned(new THREE.Mesh(new THREE.ConeGeometry(radius, length, opts.segments ?? 16, 1, true), mat));
  cone.userData.ownedMaterial = true;
  if (opts.up) {
    cone.rotation.x = Math.PI;
    cone.position.set(0, length / 2, 0);
  } else {
    cone.position.set(0, -length / 2, 0);
  }
  cone.castShadow = false;
  cone.receiveShadow = false;
  cone.renderOrder = 4;
  pivot.add(cone);
  const baseX = opts.baseX ?? 0;
  const baseZ = opts.baseZ ?? 0;
  pivot.rotation.x = baseX;
  pivot.rotation.z = baseZ;
  pivot.userData.beamAnim = {
    baseX,
    baseZ,
    phase: opts.phase ?? 0,
    speed: opts.speed ?? 0.75,
    swingX: opts.swingX ?? 0,
    swingZ: opts.swingZ ?? 0,
  };
  parent.add(pivot);
  return pivot;
}

/* ------------------------------------------------------------------ */
/* Shared chair + garland helpers                                      */
/* ------------------------------------------------------------------ */

let chairGeometryCache: { frame: THREE.BufferGeometry; cushion: THREE.BufferGeometry } | null = null;

function chairGeometries() {
  if (chairGeometryCache) return chairGeometryCache;
  const leg = boxGeo(0.035, 0.46, 0.035);
  const bar = boxGeo(0.4, 0.035, 0.035);
  const slat = boxGeo(0.04, 0.44, 0.03);
  const goldParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  // four legs
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      goldParts.push({ geo: leg, matrix: xform([sx * 0.18, 0.23, sz * 0.18]) });
    }
  }
  // seat rails
  goldParts.push({ geo: bar, matrix: xform([0, 0.45, 0.18]) });
  goldParts.push({ geo: bar, matrix: xform([0, 0.45, -0.18]) });
  goldParts.push({ geo: boxGeo(0.035, 0.035, 0.36), matrix: xform([-0.18, 0.45, 0]) });
  goldParts.push({ geo: boxGeo(0.035, 0.035, 0.36), matrix: xform([0.18, 0.45, 0]) });
  // back posts + decorative back slats
  goldParts.push({ geo: slat, matrix: xform([-0.17, 0.7, 0.2], [0.9, 1.15, 1], [-0.08, 0, 0]) });
  goldParts.push({ geo: slat, matrix: xform([0.17, 0.7, 0.2], [0.9, 1.15, 1], [-0.08, 0, 0]) });
  goldParts.push({ geo: boxGeo(0.38, 0.05, 0.035), matrix: xform([0, 0.92, 0.235]) });
  goldParts.push({ geo: boxGeo(0.3, 0.04, 0.03), matrix: xform([0, 0.78, 0.225]) });
  // little finials
  for (const sx of [-1, 1]) {
    goldParts.push({ geo: sphereGeo(0.035, 8, 6), matrix: xform([sx * 0.17, 0.97, 0.235]) });
  }
  const frame = mergeTransformed(goldParts) as THREE.BufferGeometry;

  const cushionParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [
    { geo: boxGeo(0.39, 0.055, 0.37), matrix: xform([0, 0.485, -0.01]) },
    { geo: boxGeo(0.34, 0.12, 0.035), matrix: xform([0, 0.72, 0.215]) },
  ];
  const cushion = mergeTransformed(cushionParts) as THREE.BufferGeometry;
  chairGeometryCache = { frame, cushion };
  return chairGeometryCache;
}

function instancedChairs(
  parent: THREE.Object3D,
  specs: Array<{ x: number; z: number; ry: number; scale?: number }>,
  env: BuilderEnv
): void {
  if (specs.length === 0) return;
  const { frame, cushion } = chairGeometries();
  const frameMesh = new THREE.InstancedMesh(frame, env.materials.gold, specs.length);
  const cushionMesh = new THREE.InstancedMesh(cushion, env.materials.ivoryFabric, specs.length);
  const dummy = new THREE.Object3D();
  specs.forEach((spec, index) => {
    dummy.position.set(spec.x, 0, spec.z);
    dummy.rotation.set(0, spec.ry, 0);
    dummy.scale.setScalar(spec.scale ?? 1);
    dummy.updateMatrix();
    frameMesh.setMatrixAt(index, dummy.matrix);
    cushionMesh.setMatrixAt(index, dummy.matrix);
  });
  frameMesh.instanceMatrix.needsUpdate = true;
  cushionMesh.instanceMatrix.needsUpdate = true;
  frameMesh.castShadow = false;
  cushionMesh.castShadow = false;
  frameMesh.frustumCulled = false;
  cushionMesh.frustumCulled = false;
  parent.add(frameMesh, cushionMesh);
}

function catenaryPoints(a: THREE.Vector3, b: THREE.Vector3, sag: number, segments = 14): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = a.clone().lerp(b, t);
    p.y -= 4 * sag * t * (1 - t);
    points.push(p);
  }
  return points;
}

function addTorus(
  parent: THREE.Object3D,
  radius: number,
  tube: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: { rx?: number; ry?: number; rz?: number; arc?: number; radial?: number; tubular?: number; sx?: number; sy?: number; sz?: number; castShadow?: boolean } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(torusGeo(radius, tube, opts.radial ?? 8, opts.tubular ?? 36, opts.arc ?? Math.PI * 2), mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  if (opts.sx || opts.sy || opts.sz) mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  mesh.castShadow = opts.castShadow ?? false;
  parent.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------------ */
/* Mandap + stage                                                      */
/* ------------------------------------------------------------------ */

function buildMandapFrame(
  parent: THREE.Group,
  mw: number,
  md: number,
  baseY: number,
  totalH: number,
  env: BuilderEnv,
  seats: boolean
): void {
  const m = env.materials;
  const archRise = Math.min(0.9, Math.max(0.35, mw * 0.2));
  const domeH = Math.min(1.0, Math.max(0.45, mw * 0.18));
  const finialH = 0.36;
  const pillarH = Math.max(1.4, totalH - archRise - domeH - finialH);
  const pillarTop = baseY + pillarH;
  const halfW = mw / 2;
  const halfD = md / 2;

  // Pillars
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * halfW;
      const pz = sz * halfD;
      addBox(parent, 0.34, 0.18, 0.34, m.marble, px, baseY + 0.09, pz, { castShadow: true });
      addBox(parent, 0.28, 0.08, 0.28, m.gold, px, baseY + 0.22, pz);
      addCyl(parent, 0.085, 0.095, pillarH - 0.5, m.gold, px, baseY + 0.26 + (pillarH - 0.5) / 2, pz, {
        seg: 16,
        castShadow: true,
      });
      // carved rings along shaft
      const ringCount = Math.max(1, Math.floor((pillarH - 0.5) / 0.9));
      for (let r = 1; r <= ringCount; r++) {
        const ry = baseY + 0.26 + ((pillarH - 0.5) * r) / (ringCount + 1);
        addTorus(parent, 0.105, 0.022, m.goldBright, px, ry, pz, { rx: Math.PI / 2, tubular: 20 });
      }
      addBox(parent, 0.3, 0.1, 0.3, m.gold, px, pillarTop - 0.06, pz);
      addBox(parent, 0.38, 0.08, 0.38, m.goldBright, px, pillarTop, pz);
      // small bracket scroll under capital
      for (const dir of [-1, 1]) {
        addBox(parent, 0.12, 0.2, 0.06, m.gold, px + dir * 0.11, pillarTop - 0.18, sz * halfD, { rz: dir * 0.35 });
      }
    }
  }

  // Top beams
  const beamY = pillarTop + 0.06;
  addBox(parent, mw + 0.34, 0.14, 0.2, m.gold, 0, beamY, halfD, { castShadow: true });
  addBox(parent, mw + 0.34, 0.14, 0.2, m.gold, 0, beamY, -halfD, { castShadow: true });
  addBox(parent, 0.2, 0.14, md + 0.34, m.gold, halfW, beamY, 0, { castShadow: true });
  addBox(parent, 0.2, 0.14, md + 0.34, m.gold, -halfW, beamY, 0, { castShadow: true });

  // Scalloped arches spanning X (front/back) and Z (sides)
  const archGeoX = new THREE.TorusGeometry(1, 0.04, 8, 44, Math.PI);
  const archMat = m.goldBright;
  for (const z of [-halfD, halfD]) {
    const arch = new THREE.Mesh(archGeoX, archMat);
    arch.position.set(0, pillarTop + 0.07, z);
    arch.scale.set(halfW, archRise, 1.4);
    arch.userData.ownedGeometry = false;
    parent.add(arch);
  }
  const archGeoZ = new THREE.TorusGeometry(1, 0.04, 8, 44, Math.PI);
  for (const x of [-halfW, halfW]) {
    const arch = new THREE.Mesh(archGeoZ, archMat);
    arch.position.set(x, pillarTop + 0.07, 0);
    arch.rotation.y = Math.PI / 2;
    arch.scale.set(halfD, archRise, 1.4);
    parent.add(arch);
  }

  // Dome canopy
  const apex = pillarTop + 0.07 + archRise;
  const domeGeo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const dome = owned(new THREE.Mesh(domeGeo, m.gold));
  dome.position.set(0, apex - 0.02, 0);
  dome.scale.set(mw * 0.36, domeH, md * 0.42);
  dome.castShadow = true;
  parent.add(dome);
  // scalloped rim around dome
  addTorus(parent, 1, 0.035, m.goldBright, 0, apex, 0, { rx: Math.PI / 2, sx: mw * 0.36, sy: md * 0.42, sz: 1, tubular: 48 });
  // lotus-petal ribs on dome
  const ribCount = 8;
  for (let i = 0; i < ribCount; i++) {
    const angle = (i / ribCount) * Math.PI * 2;
    const rib = new THREE.Mesh(torusGeo(1, 0.022, 6, 24, Math.PI), m.goldBright);
    rib.position.set(0, apex, 0);
    rib.rotation.y = angle;
    rib.scale.set(mw * 0.36, domeH, 1);
    rib.rotation.z = 0;
    // rotate arc to be vertical in the X-Y plane then around Y
    rib.rotation.set(0, angle, 0);
    const holder = new THREE.Group();
    holder.rotation.y = angle;
    rib.position.set(0, apex, 0);
    rib.rotation.set(0, 0, 0);
    rib.scale.set(0, 0, 0);
    holder.add(rib);
    holder.visible = false;
    parent.add(holder);
  }
  // Finial
  const finialBase = apex + domeH - 0.08;
  addCyl(parent, 0.085, 0.12, 0.14, m.gold, 0, finialBase + 0.07, 0, { seg: 16 });
  addSphere(parent, 0.11, m.goldBright, 0, finialBase + 0.2, 0, { ws: 16, hs: 12 });
  addCyl(parent, 0.0, 0.055, 0.24, m.gold, 0, finialBase + 0.36, 0, { seg: 12 });

  // Marigold garlands: front, back and side swags + vertical strings
  const garlandY = pillarTop + 0.02;
  const sag = Math.min(0.55, archRise * 0.72);
  const frontA = new THREE.Vector3(-halfW, garlandY, halfD + 0.13);
  const frontB = new THREE.Vector3(halfW, garlandY, halfD + 0.13);
  addGarland(parent, catenaryPoints(frontA, frontB, sag, 12), m, 0.055, 0.14);
  const backA = new THREE.Vector3(-halfW, garlandY, -halfD - 0.13);
  const backB = new THREE.Vector3(halfW, garlandY, -halfD - 0.13);
  addGarland(parent, catenaryPoints(backA, backB, sag, 12), m, 0.055, 0.14);
  for (const sx of [-1, 1]) {
    const a = new THREE.Vector3(sx * (halfW + 0.13), garlandY, -halfD);
    const b = new THREE.Vector3(sx * (halfW + 0.13), garlandY, halfD);
    addGarland(parent, catenaryPoints(a, b, sag, 12), m, 0.05, 0.14);
    // hanging vertical marigold strings at the front pillars
    const top = new THREE.Vector3(sx * (halfW - 0.02), pillarTop - 0.06, halfD + 0.18);
    const bottom = new THREE.Vector3(sx * (halfW - 0.02), baseY + 0.55, halfD + 0.18);
    addGarland(parent, [top, bottom], m, 0.048, 0.16);
  }
  // centre hanging garland from front arch apex
  addGarland(
    parent,
    [
      new THREE.Vector3(0, apex + 0.02, halfD + 0.1),
      new THREE.Vector3(0, apex - Math.min(0.9, pillarH * 0.36), halfD + 0.1),
    ],
    m,
    0.05,
    0.15
  );
  // floral clusters on front pillar capitals
  addFlowerCluster(parent, [-halfW, pillarTop - 0.12, halfD + 0.05], 0.26, m, 11, 0.8);
  addFlowerCluster(parent, [halfW, pillarTop - 0.12, halfD + 0.05], 0.26, m, 12, 0.8);
  addFlowerCluster(parent, [-halfW, pillarTop - 0.12, -halfD], 0.22, m, 13, 0.6);
  addFlowerCluster(parent, [halfW, pillarTop - 0.12, -halfD], 0.22, m, 14, 0.6);

  // Royal seats under the mandap
  if (seats && mw >= 2.4) {
    const seatZ = md * 0.08;
    const seatOffset = Math.min(0.62, mw * 0.15);
    for (const sx of [-1, 1]) {
      const cx = sx * seatOffset;
      // throne frame
      addBox(parent, 0.82, 0.12, 0.64, m.gold, cx, baseY + 0.44, seatZ);
      addBox(parent, 0.74, 0.1, 0.56, m.ivoryFabric, cx, baseY + 0.53, seatZ);
      addBox(parent, 0.82, 0.95, 0.1, m.gold, cx, baseY + 0.88, seatZ - 0.29);
      addBox(parent, 0.68, 0.72, 0.07, m.blushFabric, cx, baseY + 0.9, seatZ - 0.23);
      // armrests
      for (const ax of [-0.44, 0.44]) {
        addBox(parent, 0.1, 0.5, 0.55, m.gold, cx + ax, baseY + 0.64, seatZ);
        addCyl(parent, 0.06, 0.06, 0.12, m.goldBright, cx + ax, baseY + 0.92, seatZ + 0.24, { seg: 12 });
      }
      // legs
      for (const lx of [-0.35, 0.35]) {
        for (const lz of [-0.25, 0.25]) {
          addBox(parent, 0.06, 0.38, 0.06, m.gold, cx + lx, baseY + 0.19, seatZ + lz);
        }
      }
      // crest on throne back
      addSphere(parent, 0.1, m.goldBright, cx, baseY + 1.39, seatZ - 0.29, { ws: 12, hs: 8 });
      addBox(parent, 0.42, 0.16, 0.12, m.blushFabric, cx, baseY + 0.72, seatZ - 0.15, { rx: -0.18 });
    }
    // small table + brass lamp between the seats
    addCyl(parent, 0.22, 0.22, 0.05, m.marble, 0, baseY + 0.62, seatZ + 0.05, { seg: 20 });
    addCyl(parent, 0.04, 0.07, 0.52, m.gold, 0, baseY + 0.31, seatZ + 0.05, { seg: 12 });
    addCyl(parent, 0.09, 0.06, 0.12, m.goldBright, 0, baseY + 0.7, seatZ + 0.05, { seg: 14 });
    addSphere(parent, 0.06, m.candle, 0, baseY + 0.8, seatZ + 0.05, { ws: 10, hs: 8 });
  }
}

function buildStage(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.25, Math.min(2.2, o.heightM ?? 0.6));
  const topLimit = env.openSky
    ? Math.min(7.0, 5.4 + h * 0.3)
    : Math.max(h + 2.5, Math.min(env.roomHeight - 0.15, h + 4.6));
  const drapeTop = Math.min(topLimit, env.roomHeight - 0.05);
  const drapeH = Math.max(0.6, drapeTop - h);
  const drapeSpan = w * 0.78;
  const drapeCount = Math.max(8, Math.floor(drapeSpan / 0.25));
  const drapeGeo = cylGeo(0.14, 0.16, drapeH, 10);
  const drapeZ = -d / 2 + 0.22;
  const mw = Math.min(w * 0.56, 5.6);
  const md = Math.min(d * 0.62, 3.6);
  const mandapTotalH = Math.max(2.2, topLimit - h - 0.12);
  return buildStageAssembled(o, env, {
    w, d, h, topLimit, drapeTop, drapeH, drapeSpan, drapeCount, drapeGeo, drapeZ, mw, md, mandapTotalH, group,
  });
}

interface StageAssembledArgs {
  w: number;
  d: number;
  h: number;
  topLimit: number;
  drapeTop: number;
  drapeH: number;
  drapeSpan: number;
  drapeCount: number;
  drapeGeo: THREE.CylinderGeometry;
  drapeZ: number;
  mw: number;
  md: number;
  mandapTotalH: number;
  group: THREE.Group;
}

function buildStageAssembled(o: DesignObject, env: BuilderEnv, a: StageAssembledArgs): THREE.Group {
  const group = a.group;
  const m = env.materials;
  const { w, d, h, topLimit, drapeTop, drapeH, drapeSpan, drapeCount, drapeGeo, drapeZ, mw, md, mandapTotalH } = a;
  group.clear();

  // Platform
  addBox(group, w, Math.max(0.08, h - 0.07), d, m.darkWood, 0, (h - 0.07) / 2, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.12, 0.07, d + 0.12, m.marble, 0, h - 0.035, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.16, 0.06, 0.08, m.goldBright, 0, h - 0.04, d / 2 + 0.05);
  addBox(group, w + 0.16, 0.06, 0.08, m.goldBright, 0, h - 0.04, -d / 2 - 0.05);
  addBox(group, 0.08, 0.06, d + 0.16, m.goldBright, w / 2 + 0.05, h - 0.04, 0);
  addBox(group, 0.08, 0.06, d + 0.16, m.goldBright, -w / 2 - 0.05, h - 0.04, 0);
  addBox(group, w * 0.94, h * 0.52, 0.04, m.maroonFabric, 0, h * 0.35, d / 2 + 0.015);
  addBox(group, w * 0.94, 0.045, 0.05, m.gold, 0, h * 0.62, d / 2 + 0.025);
  const runnerW = Math.min(1.8, w * 0.22);
  addBox(group, runnerW, 0.02, d - 0.24, m.redCarpet, 0, h + 0.012, 0.02, { receiveShadow: true });
  addBox(group, 0.055, 0.025, d - 0.24, m.gold, runnerW / 2 + 0.03, h + 0.014, 0.02, { castShadow: false });
  addBox(group, 0.055, 0.025, d - 0.24, m.gold, -runnerW / 2 - 0.03, h + 0.014, 0.02, { castShadow: false });

  // Steps
  const stepCount = 2;
  const stepH = (h - 0.06) / stepCount;
  const stepW = Math.min(2.8, w * 0.36);
  for (let i = 0; i < stepCount; i++) {
    const sh = stepH * (stepCount - i);
    const sd = 0.34;
    const sz = d / 2 + 0.08 + sd * i + sd / 2;
    addBox(group, stepW, Math.max(0.08, sh), sd, m.marble, 0, sh / 2, sz, { castShadow: true, receiveShadow: true });
    addBox(group, stepW * 0.62, 0.018, sd + 0.01, m.redCarpet, 0, sh + 0.012, sz, { castShadow: false });
    addBox(group, stepW, 0.04, 0.04, m.gold, 0, sh - 0.02, sz + sd / 2 + 0.01, { castShadow: false });
  }

  // Backdrop drapes
  for (let i = 0; i < drapeCount; i++) {
    const t = i / (drapeCount - 1);
    const x = -drapeSpan / 2 + t * drapeSpan;
    const drape = new THREE.Mesh(drapeGeo, i % 2 === 0 ? m.ivoryFabric : m.blushFabric);
    drape.position.set(x, h + drapeH / 2, drapeZ + (i % 2 === 0 ? 0.02 : -0.02));
    drape.scale.set(1, 1, 0.85);
    drape.castShadow = false;
    group.add(drape);
  }
  addBox(group, drapeSpan + 0.5, 0.26, 0.36, m.gold, 0, drapeTop - 0.12, drapeZ + 0.1, { castShadow: true });
  addBox(group, drapeSpan + 0.36, 0.2, 0.3, m.maroonFabric, 0, drapeTop - 0.34, drapeZ + 0.12);
  for (const sx of [-1, 1]) {
    addBox(group, 0.3, drapeH, 0.3, m.gold, sx * (drapeSpan / 2 + 0.25), h + drapeH / 2, drapeZ);
    addBox(group, 0.4, 0.18, 0.4, m.goldBright, sx * (drapeSpan / 2 + 0.25), h + drapeH - 0.1, drapeZ);
    addBox(group, 0.4, 0.18, 0.4, m.goldBright, sx * (drapeSpan / 2 + 0.25), h + 0.1, drapeZ);
  }
  // Hanging bead strings in front of the drapes
  for (let i = 0; i < 5; i++) {
    const x = -drapeSpan * 0.36 + (i / 4) * drapeSpan * 0.72;
    addGarland(
      group,
      [new THREE.Vector3(x, drapeTop - 0.35, drapeZ + 0.3), new THREE.Vector3(x, h + 0.75 + (i % 2) * 0.35, drapeZ + 0.3)],
      m,
      0.036,
      0.22
    );
  }

  // Mandap
  const mandap = new THREE.Group();
  mandap.position.set(0, 0, -d * 0.04);
  buildMandapFrame(mandap, mw, md, h, mandapTotalH, env, true);
  group.add(mandap);

  // Floral urns at the front corners of the stage
  const vaseH = 0.78;
  for (const sx of [-1, 1]) {
    const vx = sx * Math.min(w * 0.34, mw / 2 + 0.9);
    const vz = d * 0.28;
    addCyl(group, 0.16, 0.24, 0.16, m.gold, vx, h + 0.08, vz, { seg: 20 });
    addCyl(group, 0.12, 0.18, vaseH - 0.3, m.gold, vx, h + 0.16 + (vaseH - 0.3) / 2, vz, { seg: 20 });
    addCyl(group, 0.24, 0.16, 0.16, m.goldBright, vx, h + vaseH + 0.02, vz, { seg: 20 });
    addFlowerCluster(group, [vx, h + vaseH + 0.42, vz], 0.42, m, sx > 0 ? 31 : 32, 1.5);
    addFlowerCluster(group, [vx + 0.12, h + vaseH + 0.1, vz + 0.1], 0.3, m, sx > 0 ? 33 : 34, 1.0);
  }
  // Candle clusters along the stage front
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const cx = sx * (0.8 + i * 0.34);
      const ch = 0.16 + (i % 3) * 0.08;
      addCyl(group, 0.04, 0.045, ch, m.candle, cx, h + ch / 2 + 0.02, d / 2 - 0.22, { seg: 12, castShadow: false });
    }
  }
  // Petals / flowers along the stage edge
  addFlowerCluster(group, [-mw * 0.36, h + 0.18, d * 0.22], 0.24, m, 35, 0.8);
  addFlowerCluster(group, [mw * 0.36, h + 0.18, d * 0.22], 0.24, m, 36, 0.8);

  // Uplight glows at front corners (visual)
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffc978,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.ConeGeometry(0.55, 2.6, 18, 1, true);
  for (const sx of [-1, 1]) {
    const beam = owned(new THREE.Mesh(coneGeo, glowMat));
    beam.position.set(sx * (mw / 2 - 0.1), h + 1.5, d / 2 - 0.35);
    beam.rotation.z = sx * 0.18;
    beam.renderOrder = 5;
    group.add(beam);
  }

  // Suppress unused warning for topLimit in some builds
  void topLimit;
  return group;
}

function buildMandapStandalone(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 6.0 : Math.max(2.4, env.roomHeight - 0.2);
  const totalH = Math.min(maxH, o.heightM || 4.2);
  // low marble plinth
  addBox(group, w + 0.5, 0.14, d + 0.5, m.marble, 0, 0.07, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.58, 0.045, 0.06, m.goldBright, 0, 0.14, d / 2 + 0.27);
  addBox(group, w + 0.58, 0.045, 0.06, m.goldBright, 0, 0.14, -d / 2 - 0.27);
  // soft drapes at the back
  const drapeH = Math.max(0.8, totalH * 0.62);
  const drapeCount = Math.max(5, Math.floor(w / 0.32));
  for (let i = 0; i < drapeCount; i++) {
    const x = -w / 2 + (i / (drapeCount - 1)) * w;
    const drape = new THREE.Mesh(cylGeo(0.15, 0.17, drapeH, 10), i % 2 === 0 ? m.ivoryFabric : m.blushFabric);
    drape.position.set(x, 0.14 + drapeH / 2, -d / 2);
    drape.scale.z = 0.75;
    drape.castShadow = false;
    group.add(drape);
  }
  buildMandapFrame(group, w - 0.3, d - 0.2, 0.14, totalH - 0.14, env, true);
  // urns at corners
  for (const sx of [-1, 1]) {
    const vx = sx * (w / 2 + 0.05);
    const vz = d / 2 - 0.18;
    addCyl(group, 0.14, 0.2, 0.55, m.gold, vx, 0.42, vz, { seg: 16 });
    addFlowerCluster(group, [vx, 1.08, vz], 0.36, m, sx > 0 ? 41 : 42, 1.3);
  }
  return group;
}

/* ------------------------------------------------------------------ */
/* Tables + seating                                                    */
/* ------------------------------------------------------------------ */

function addPlaceSettings(
  group: THREE.Object3D,
  radius: number,
  topY: number,
  count: number,
  env: BuilderEnv
): void {
  const m = env.materials;
  const ringRadius = radius * 0.72;
  const dummy = new THREE.Object3D();
  // Gold charger plates
  const plateGeo = cylGeo(1, 1, 1, 24);
  const plates = new THREE.InstancedMesh(plateGeo, m.gold, count);
  // Napkins
  const napkinGeo = boxGeo(1, 1, 1);
  const napkins = new THREE.InstancedMesh(napkinGeo, m.roseFabric, count);
  // Glasses
  const glassGeo = cylGeo(1, 1, 1, 12);
  const glasses = new THREE.InstancedMesh(glassGeo, m.glass, count);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.35;
    const px = Math.sin(a) * ringRadius;
    const pz = Math.cos(a) * ringRadius;
    dummy.position.set(px, topY + 0.018, pz);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(radius * 0.2, 0.012, radius * 0.2);
    dummy.updateMatrix();
    plates.setMatrixAt(i, dummy.matrix);
    const nx = Math.sin(a) * ringRadius;
    const nz = Math.cos(a) * ringRadius;
    dummy.position.set(nx, topY + 0.055, nz);
    dummy.rotation.set(0, a + 0.2, 0);
    dummy.scale.set(0.1, 0.035, 0.17);
    dummy.updateMatrix();
    napkins.setMatrixAt(i, dummy.matrix);
    dummy.position.set(Math.sin(a + 0.18) * ringRadius * 0.9, topY + 0.1, Math.cos(a + 0.18) * ringRadius * 0.9);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.032, 0.1, 0.032);
    dummy.updateMatrix();
    glasses.setMatrixAt(i, dummy.matrix);
  }
  for (const inst of [plates, napkins, glasses]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false;
    inst.frustumCulled = false;
    group.add(inst);
  }
}

function buildRoundTable(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const kind = /cocktail/.test(o.type) ? "cocktail" : /cabaret/.test(o.type) ? "cabaret" : "round";
  const diameter = Math.min(o.width, o.depth);
  const radius = diameter / 2;
  const topY = kind === "cocktail" ? 1.05 : Math.max(0.68, Math.min(0.82, o.heightM ?? 0.75));
  const seats = Math.max(2, Math.min(12, Number(o.metadata?.seats) || (kind === "cabaret" ? 6 : kind === "cocktail" ? 4 : 8)));
  const clothMat = kind === "cocktail" ? m.ivoryFabric : m.ivoryFabric;

  // Floor length tablecloth
  addCyl(group, radius * 1.02, radius * (kind === "cocktail" ? 0.92 : 1.1), topY, clothMat, 0, topY / 2, 0, {
    seg: 36,
    castShadow: true,
  });
  // Table top
  addCyl(group, radius * 1.03, radius * 1.03, 0.04, m.marble, 0, topY + 0.01, 0, { seg: 36, castShadow: true, receiveShadow: true });
  addTorus(group, radius * 1.02, 0.018, m.goldBright, 0, topY + 0.03, 0, { rx: Math.PI / 2, tubular: 48 });
  if (kind === "cocktail") {
    addTorus(group, radius * 0.93, 0.03, m.gold, 0, topY * 0.72, 0, { rx: Math.PI / 2, tubular: 32 });
  } else {
    // Satin overlay
    addCyl(group, radius * 0.58, radius * 0.6, 0.025, m.maroonFabric, 0, topY + 0.025, 0, { seg: 28 });
    addTorus(group, radius * 0.58, 0.015, m.gold, 0, topY + 0.04, 0, { rx: Math.PI / 2, tubular: 40 });
    addPlaceSettings(group, radius, topY, seats, env);
  }

  // Centerpiece
  const cpY = topY + 0.03;
  addCyl(group, radius * 0.05, radius * 0.085, radius * 0.2, m.gold, 0, cpY + radius * 0.1, 0, { seg: 16 });
  addFlowerCluster(group, [0, cpY + radius * 0.2 + radius * 0.22, 0], Math.min(0.34, radius * 0.34), m, 100 + Math.round(diameter * 100), 1.15);
  // candles
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const cx = Math.sin(a) * radius * 0.3;
    const cz = Math.cos(a) * radius * 0.3;
    const ch = 0.18 + (i % 2) * 0.07;
    addCyl(group, 0.026, 0.03, ch, m.candle, cx, cpY + ch / 2, cz, { seg: 10, castShadow: false });
  }

  // Chairs
  if (kind !== "cocktail") {
    const chairRadius = radius + (seats > 8 ? 0.3 : 0.28);
    const specs: Array<{ x: number; z: number; ry: number }> = [];
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2;
      specs.push({ x: Math.sin(a) * chairRadius, z: Math.cos(a) * chairRadius, ry: a });
    }
    instancedChairs(group, specs, env);
  } else {
    // glasses on highboy
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      addCyl(group, 0.032, 0.026, 0.1, m.glass, Math.sin(a) * radius * 0.55, topY + 0.08, Math.cos(a) * radius * 0.55, {
        seg: 10,
        castShadow: false,
      });
    }
  }
  return group;
}

function buildClassroomTable(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const topY = Math.max(0.68, Math.min(0.82, o.heightM ?? 0.75));
  addBox(group, w * 0.98, topY - 0.04, d * 0.96, m.ivoryFabric, 0, (topY - 0.04) / 2, 0, { castShadow: true });
  addBox(group, w, 0.045, d, m.marble, 0, topY - 0.02, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w, 0.025, 0.04, m.gold, 0, topY - 0.055, d / 2 + 0.005, { castShadow: false });
  // centerpiece + 2 place settings
  addCyl(group, 0.05, 0.075, 0.16, m.gold, 0, topY + 0.08, 0, { seg: 14 });
  addFlowerCluster(group, [0, topY + 0.3, 0], 0.2, m, 71, 0.8);
  for (const sx of [-1, 1]) {
    addCyl(group, 0.14, 0.14, 0.014, m.gold, sx * w * 0.25, topY + 0.012, 0, { seg: 20, castShadow: false });
    addBox(group, 0.1, 0.035, 0.16, m.roseFabric, sx * w * 0.25, topY + 0.04, 0, { ry: sx * 0.15, castShadow: false });
    addCyl(group, 0.03, 0.03, 0.1, m.glass, sx * w * 0.25 + sx * 0.1, topY + 0.07, -0.08, { seg: 10, castShadow: false });
  }
  const chairSpecs = [-0.25, 0.25].map((frac) => ({ x: frac * w, z: d / 2 + 0.3, ry: 0, scale: 0.92 }));
  instancedChairs(group, chairSpecs, env);
  return group;
}

function buildChairRow(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const count = Math.max(1, Math.min(48, Math.round(Number(o.metadata?.seats) || Math.max(1, Math.round(o.width / 0.55)))));
  const spacing = o.width / count;
  const specs: Array<{ x: number; z: number; ry: number }> = [];
  for (let i = 0; i < count; i++) {
    specs.push({ x: -o.width / 2 + spacing * (i + 0.5), z: 0, ry: 0 });
  }
  instancedChairs(group, specs, env);
  return group;
}

/* ------------------------------------------------------------------ */
/* Production + catering + decor pieces                                */
/* ------------------------------------------------------------------ */

function buildFohDesk(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.85, Math.min(1.4, o.heightM ?? 1.0));
  // black draped desk
  addBox(group, w, h - 0.06, d, m.black, 0, (h - 0.06) / 2, 0, { castShadow: true });
  addBox(group, w * 1.02, 0.05, d * 1.02, m.black, 0, h - 0.03, 0, { castShadow: true });
  addBox(group, w * 1.01, 0.05, 0.04, m.gold, 0, h * 0.55, d / 2 + 0.015, { castShadow: false });
  // mixing console with faders
  const consoleW = Math.min(w * 0.62, 1.8);
  addBox(group, consoleW, 0.09, d * 0.42, m.black, -w * 0.12, h + 0.02, 0.02, { castShadow: false });
  const faderCount = 12;
  const faderGeo = boxGeo(0.035, 0.035, 0.04);
  const faders = new THREE.InstancedMesh(faderGeo, m.screenGlow, faderCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < faderCount; i++) {
    dummy.position.set(-w * 0.12 - consoleW / 2 + 0.12 + (i / (faderCount - 1)) * (consoleW - 0.24), h + 0.08, -0.02 + (i % 3) * 0.07);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1 + (i % 4) * 0.3, 1);
    dummy.updateMatrix();
    faders.setMatrixAt(i, dummy.matrix);
  }
  faders.instanceMatrix.needsUpdate = true;
  faders.frustumCulled = false;
  group.add(faders);
  // laptop
  addBox(group, 0.42, 0.022, 0.3, m.metal, w * 0.28, h + 0.02, 0.08, { castShadow: false });
  addBox(group, 0.42, 0.27, 0.02, m.black, w * 0.28, h + 0.16, 0.21, { rx: -0.2, castShadow: false });
  addBox(group, 0.38, 0.23, 0.012, m.screenGlow, w * 0.28, h + 0.16, 0.2, { rx: -0.2, castShadow: false });
  // monitor speakers
  for (const sx of [-1, 1]) {
    const mx = sx * (w / 2 - 0.25);
    addBox(group, 0.26, 0.36, 0.24, m.black, mx, h + 0.2, -d * 0.16, { castShadow: false });
    addCyl(group, 0.075, 0.075, 0.03, m.metal, mx, h + 0.25, -d * 0.16 + 0.13, { rx: Math.PI / 2, seg: 16, castShadow: false });
    addCyl(group, 0.04, 0.04, 0.03, m.gold, mx, h + 0.12, -d * 0.16 + 0.13, { rx: Math.PI / 2, seg: 14, castShadow: false });
  }
  // small work lamp
  addCyl(group, 0.02, 0.08, 0.32, m.metal, -w / 2 + 0.2, h + 0.16, -d * 0.12, { seg: 10, castShadow: false });
  addCyl(group, 0.11, 0.07, 0.08, m.gold, -w / 2 + 0.2, h + 0.36, -d * 0.12, { seg: 14, castShadow: false });
  return group;
}

function buildStageExtension(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.2, Math.min(1.6, o.heightM ?? 0.6));
  addBox(group, w, h - 0.06, d, m.darkWood, 0, (h - 0.06) / 2, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.08, 0.06, d + 0.08, m.marble, 0, h - 0.03, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w * 0.9, h * 0.55, 0.04, m.maroonFabric, 0, h * 0.34, d / 2 + 0.02);
  addBox(group, w * 0.92, 0.04, 0.05, m.gold, 0, h * 0.62, d / 2 + 0.03);
  addBox(group, w + 0.1, 0.05, 0.06, m.goldBright, 0, h - 0.02, d / 2 + 0.03);
  // steps
  if (h > 0.35) {
    const stepW = Math.min(1.6, w * 0.4);
    for (let i = 0; i < 2; i++) {
      const sh = (h / 2) * (2 - i);
      addBox(group, stepW, sh, 0.3, m.marble, 0, sh / 2, d / 2 + 0.15 + i * 0.3, { castShadow: true, receiveShadow: true });
    }
  }
  return group;
}

function buildDjBooth(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(1.0, o.heightM ?? 1.35);
  const baseTop = h - 0.14;
  addBox(group, w, baseTop, d, m.black, 0, baseTop / 2, 0, { castShadow: true });
  // LED front panels
  addBox(group, w * 0.86, 0.2, 0.025, m.screenGlow, 0, baseTop * 0.55, d / 2 + 0.014, { castShadow: false });
  addBox(group, w * 0.7, 0.05, 0.03, m.lineGlowPink ? m.screenGlow : m.screenGlow, 0, baseTop * 0.3, d / 2 + 0.016, { castShadow: false });
  addBox(group, w + 0.1, 0.06, d + 0.08, m.darkWood, 0, baseTop + 0.03, 0, { castShadow: true });
  addBox(group, w + 0.14, 0.04, 0.06, m.gold, 0, baseTop + 0.06, d / 2 + 0.02, { castShadow: false });
  // decks
  for (const sx of [-1, 1]) {
    addCyl(group, 0.25, 0.25, 0.055, m.black, sx * w * 0.23, baseTop + 0.09, 0.03, { seg: 28, castShadow: false });
    addCyl(group, 0.2, 0.2, 0.02, m.metal, sx * w * 0.23, baseTop + 0.12, 0.03, { seg: 28, castShadow: false });
    addCyl(group, 0.035, 0.035, 0.02, m.screenGlow, sx * w * 0.23, baseTop + 0.132, 0.03, { seg: 14, castShadow: false });
    addCyl(group, 0.06, 0.06, 0.03, m.gold, sx * w * 0.23 + 0.14, baseTop + 0.13, -0.06, { seg: 14, castShadow: false });
    // monitor speakers
    addBox(group, 0.3, 0.34, 0.26, m.black, sx * (w / 2 - 0.2), baseTop + 0.23, -d * 0.1, { castShadow: false });
    addCyl(group, 0.085, 0.085, 0.03, m.metal, sx * (w / 2 - 0.2), baseTop + 0.28, -d * 0.1 + 0.14, { rx: Math.PI / 2, seg: 16, castShadow: false });
  }
  // mixer
  addBox(group, w * 0.22, 0.06, d * 0.3, m.black, 0, baseTop + 0.09, 0.08, { castShadow: false });
  for (let i = 0; i < 4; i++) {
    addCyl(group, 0.02, 0.02, 0.035, m.gold, -w * 0.07 + i * (w * 0.045), baseTop + 0.14, 0.08, { seg: 10, castShadow: false });
  }
  // laptop at the back
  addBox(group, 0.4, 0.022, 0.28, m.metal, 0, baseTop + 0.09, -d * 0.18, { castShadow: false });
  addBox(group, 0.4, 0.26, 0.018, m.black, 0, baseTop + 0.23, -d * 0.18 - 0.13, { rx: 0.22, castShadow: false });
  addBox(group, 0.36, 0.22, 0.012, m.screenGlow, 0, baseTop + 0.23, -d * 0.18 - 0.12, { rx: 0.22, castShadow: false });
  return group;
}

function buildSpeakerStack(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(1.2, o.heightM ?? 2.2);
  const w = Math.min(o.width, 0.9);
  const cabW = w * 0.92;
  const cabH = Math.min(0.62, h * 0.28);
  // tripod base
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    addBox(group, 0.035, 0.9, 0.035, m.black, Math.sin(a) * 0.16, 0.4, Math.cos(a) * 0.16, {
      rx: Math.cos(a) * 0.22,
      rz: -Math.sin(a) * 0.22,
      castShadow: false,
    });
  }
  addCyl(group, 0.028, 0.028, h * 0.42, m.black, 0, h * 0.21, 0, { seg: 12, castShadow: false });
  // two speaker cabinets
  const y1 = h * 0.42 + cabH * 0.5;
  const y2 = y1 + cabH * 0.95;
  for (const [y, cw] of [
    [y1, cabW],
    [y2, cabW * 0.88],
  ] as Array<[number, number]>) {
    addBox(group, cw, cabH, cabW * 0.72, m.black, 0, y, 0, { castShadow: true });
    addCyl(group, cw * 0.3, cw * 0.3, 0.035, m.metal, 0, y - cabH * 0.02, cabW * 0.36, { rx: Math.PI / 2, seg: 20, castShadow: false });
    addCyl(group, cw * 0.11, cw * 0.11, 0.04, m.gold, 0, y + cabH * 0.25, cabW * 0.36, { rx: Math.PI / 2, seg: 16, castShadow: false });
    addBox(group, cw * 0.8, 0.03, 0.05, m.metal, 0, y + cabH / 2 - 0.02, cabW * 0.36, { castShadow: false });
  }
  return group;
}

function buildParLight(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(0.8, o.heightM ?? 1.25);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    addBox(group, 0.03, 0.55, 0.03, m.black, Math.sin(a) * 0.12, 0.26, Math.cos(a) * 0.12, {
      rx: Math.cos(a) * 0.22,
      rz: -Math.sin(a) * 0.22,
      castShadow: false,
    });
  }
  addCyl(group, 0.02, 0.02, h - 0.25, m.black, 0, (h - 0.25) / 2, 0, { seg: 10, castShadow: false });
  const headY = h - 0.16;
  const head = new THREE.Group();
  head.position.set(0, headY, 0);
  head.rotation.x = 0.55;
  addCyl(head, 0.15, 0.13, 0.25, m.black, 0, 0, 0, { seg: 20, rx: Math.PI / 2, castShadow: false });
  addCyl(head, 0.125, 0.125, 0.03, m.candle, 0, 0, 0.135, { seg: 20, rx: Math.PI / 2, castShadow: false });
  addBox(head, 0.34, 0.03, 0.03, m.metal, 0, 0.15, 0, { castShadow: false });
  group.add(head);
  // soft upward beam that sways slightly in the live 3D view
  addSweepBeam(
    group,
    0xffc27a,
    0.58,
    Math.min(2.4, Math.max(1.6, h * 1.6)),
    0,
    headY,
    0.1,
    {
      up: true,
      baseX: 0.42,
      swingX: 0.06,
      swingZ: 0.07,
      speed: 0.65,
      phase: 0.35,
      opacity: 0.075,
    }
  );
  return group;
}

function buildLightingTruss(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(2.0, o.heightM ?? 3.6);
  const w = Math.max(0.5, Math.min(1.0, o.width));
  const half = w / 2 - 0.04;
  // 4 vertical chords
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addCyl(group, 0.022, 0.022, h, m.metal, sx * half, h / 2, sz * half, { seg: 8, castShadow: false });
    }
  }
  // cross braces
  const braceCount = Math.max(2, Math.floor(h / 0.55));
  for (let i = 0; i < braceCount; i++) {
    const y = 0.25 + (i / braceCount) * (h - 0.5);
    const tilt = i % 2 === 0 ? 0.65 : -0.65;
    addBox(group, 0.025, 0.03, w - 0.1, m.metal, 0, y, half, { rz: 0, rx: 0, castShadow: false });
    addBox(group, 0.03, 0.03, w - 0.1, m.metal, 0, y + 0.25, half, { rx: 0, castShadow: false });
    const brace = addBox(group, 0.025, 0.03, w * 1.05, m.metal, 0, y + 0.12, half, { rx: tilt, castShadow: false });
    void brace;
    addBox(group, 0.025, 0.03, w * 1.05, m.metal, 0, y + 0.12, -half, { rx: -tilt, castShadow: false });
  }
  // top cross bars
  for (const sz of [-1, 1]) {
    addCyl(group, 0.024, 0.024, w + 0.1, m.metal, 0, h - 0.12, sz * half, { rz: Math.PI / 2, seg: 8, castShadow: false });
  }
  for (const sx of [-1, 1]) {
    addCyl(group, 0.024, 0.024, w + 0.1, m.metal, sx * half, h - 0.12, 0, { rx: Math.PI / 2, seg: 8, castShadow: false });
  }
  // stage lights clamped near the top
  const trussColors = [0xffd9a0, 0xff9fbe, 0xbcd4ff];
  const fixtures: Array<[number, number, number, number]> = [
    [0, h - 0.32, half, 0],
    [-half, h - 0.3, 0, Math.PI / 2],
    [half, h - 0.3, 0, -Math.PI / 2],
  ];
  fixtures.forEach(([lx, ly, lz, ry], index) => {
    addCyl(group, 0.12, 0.1, 0.2, m.black, lx, ly, lz, { rx: Math.PI / 2, ry, seg: 16, castShadow: false });
    addCyl(group, 0.1, 0.1, 0.025, m.candle, lx, ly - 0.02, lz + (ry === 0 ? 0.12 : 0), { rx: Math.PI / 2, ry, seg: 16, castShadow: false });
    const beamLen = Math.min(3.2, Math.max(1.8, h * 0.82));
    addSweepBeam(
      group,
      trussColors[index % trussColors.length],
      0.62,
      beamLen,
      lx,
      ly - 0.05,
      lz + (ry === 0 ? 0.12 : 0),
      {
        baseX: -0.22,
        baseZ: lx === 0 ? 0 : Math.sign(lx) * 0.12,
        swingX: 0.08,
        swingZ: 0.16,
        speed: 0.5 + index * 0.07,
        phase: index * 1.6,
        opacity: 0.07,
      }
    );
  });
  addBox(group, w + 0.2, 0.06, w + 0.2, m.black, 0, 0.03, 0, { castShadow: false });
  return group;
}

function buildLedWall(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = o.heightM ?? 2.8;
  addBox(group, w, h, d, m.black, 0, h / 2 + 0.08, 0, { castShadow: true });
  // screen face toward the audience (+Z)
  const screen = addMesh(group, planeGeo(w * 0.95, h * 0.9), m.ledScreen, 0, h / 2 + 0.08, d / 2 + 0.012, {
    castShadow: false,
  });
  screen.renderOrder = 1;
  addBox(group, w + 0.06, 0.045, d + 0.04, m.gold, 0, h + 0.1, 0, { castShadow: false });
  addBox(group, w + 0.06, 0.045, d + 0.04, m.gold, 0, 0.09, 0, { castShadow: false });
  // support feet
  for (const sx of [-1, 1]) {
    addBox(group, 0.12, 0.1, d + 0.5, m.black, sx * w * 0.38, 0.05, 0.08, { castShadow: false });
  }
  return group;
}

function buildDanceFloor(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  addBox(group, o.width, 0.06, o.depth, m.danceFloor, 0, 0.035, 0, { castShadow: false, receiveShadow: true });
  // glowing gold border strips
  addBox(group, o.width + 0.06, 0.035, 0.06, m.screenGlow, 0, 0.045, o.depth / 2 + 0.01, { castShadow: false });
  addBox(group, o.width + 0.06, 0.035, 0.06, m.screenGlow, 0, 0.045, -o.depth / 2 - 0.01, { castShadow: false });
  addBox(group, 0.06, 0.035, o.depth + 0.06, m.screenGlow, o.width / 2 + 0.01, 0.045, 0, { castShadow: false });
  addBox(group, 0.06, 0.035, o.depth + 0.06, m.screenGlow, -o.width / 2 - 0.01, 0.045, 0, { castShadow: false });
  return group;
}

function buildBuffetCounter(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.9, o.heightM ?? 1.1);
  const bodyH = h - 0.15;
  addBox(group, w, bodyH, d, m.wood, 0, bodyH / 2, 0, { castShadow: true });
  // panel details
  const panels = Math.max(2, Math.round(w / 0.8));
  for (let i = 0; i < panels; i++) {
    const px = -w / 2 + (i + 0.5) * (w / panels);
    addBox(group, w / panels - 0.12, bodyH * 0.62, 0.025, m.darkWood, px, bodyH * 0.5, d / 2 + 0.012, { castShadow: false });
    addBox(group, w / panels - 0.18, bodyH * 0.54, 0.015, m.goldSoft, px, bodyH * 0.5, d / 2 + 0.022, { castShadow: false });
  }
  addBox(group, w + 0.08, 0.06, d + 0.08, m.marble, 0, bodyH + 0.03, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w * 0.95, 0.015, d * 0.4, m.ivoryFabric, 0, bodyH + 0.07, 0.08, { castShadow: false });
  // chafing dishes
  const dishes = Math.min(3, Math.max(2, Math.round(w / 0.85)));
  for (let i = 0; i < dishes; i++) {
    const px = -w / 2 + (i + 0.5) * (w / dishes);
    addBox(group, 0.34, 0.03, 0.5, m.silver, px, bodyH + 0.085, 0.04, { castShadow: false });
    addCyl(group, 0.15, 0.15, 0.13, m.silver, px, bodyH + 0.16, 0.04, { seg: 20, castShadow: false });
    const dome = addSphere(group, 0.155, m.silver, px, bodyH + 0.22, 0.04, { ws: 20, hs: 10, castShadow: false });
    dome.scale.y = 0.55;
    addSphere(group, 0.03, m.gold, px, bodyH + 0.32, 0.04, { ws: 10, hs: 8, castShadow: false });
  }
  // stacked plates + floral swag
  const plateStack = addCyl(group, 0.14, 0.14, 0.16, m.ceramic, w / 2 - 0.25, bodyH + 0.15, -0.02, { seg: 20, castShadow: false });
  void plateStack;
  addFlowerCluster(group, [-w / 2 + 0.2, bodyH + 0.25, 0.18], 0.22, m, 201, 0.8);
  addFlowerCluster(group, [w / 2 - 0.65, bodyH + 0.22, 0.15], 0.16, m, 202, 0.6);
  // two buffet lamps
  for (const sx of [-1, 1]) {
    const lx = sx * (w / 2 - 0.45);
    addCyl(group, 0.025, 0.06, 0.32, m.gold, lx, bodyH + 0.23, -d * 0.2, { seg: 12, castShadow: false });
    addCyl(group, 0.09, 0.13, 0.12, m.candle, lx, bodyH + 0.45, -d * 0.2, { seg: 16, castShadow: false });
  }
  return group;
}

let bottleMats: { green: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; rose: THREE.MeshStandardMaterial } | null = null;
function bottleMaterials() {
  if (!bottleMats) {
    bottleMats = {
      green: new THREE.MeshStandardMaterial({ color: 0x2f5a3c, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }),
      amber: new THREE.MeshStandardMaterial({ color: 0xa46122, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 }),
      rose: new THREE.MeshStandardMaterial({ color: 0xc97a88, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.82 }),
    };
  }
  return bottleMats;
}

function buildBarCounter(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.95, o.heightM ?? 1.15);
  // front counter
  addBox(group, w, h, d, m.darkWood, 0, h / 2, 0, { castShadow: true });
  // glowing vertical slats on the front (+Z)
  const slats = Math.max(6, Math.round(w / 0.22));
  for (let i = 0; i < slats; i++) {
    const px = -w / 2 + 0.16 + (i / (slats - 1)) * (w - 0.32);
    addBox(group, 0.035, h * 0.68, 0.03, m.screenGlow, px, h * 0.55, d / 2 + 0.02, { castShadow: false });
  }
  addBox(group, w + 0.1, 0.06, d + 0.12, m.wood, 0, h + 0.03, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.14, 0.03, 0.05, m.goldBright, 0, h, d / 2 + 0.045, { castShadow: false });
  // back gantry with bottle shelves
  const gantryH = Math.min(2.0, h + 0.85);
  const gz = -d / 2 + 0.1;
  for (const sx of [-1, 1]) {
    addBox(group, 0.07, gantryH, 0.07, m.gold, sx * w * 0.44, gantryH / 2, gz, { castShadow: false });
  }
  for (const sy of [h + 0.35, h + 0.72]) {
    addBox(group, w * 0.9, 0.045, 0.22, m.wood, 0, sy, gz, { castShadow: false });
    addBox(group, w * 0.9, 0.025, 0.03, m.screenGlow, 0, sy - 0.03, gz + 0.12, { castShadow: false });
  }
  addBox(group, w * 0.94, 0.09, 0.24, m.gold, 0, gantryH, gz, { castShadow: false });
  const mats = bottleMaterials();
  const bottleGeo = cylGeo(0.038, 0.042, 0.24, 12);
  const neckGeo = cylGeo(0.014, 0.02, 0.1, 10);
  const matsArr = [mats.green, mats.amber, mats.rose];
  for (let row = 0; row < 2; row++) {
    const sy = h + 0.39 + row * 0.37;
    const count = Math.min(11, Math.floor((w * 0.84) / 0.14));
    for (let i = 0; i < count; i++) {
      if ((i + row) % 4 === 3) continue;
      const px = -w * 0.42 + (i + 0.5) * ((w * 0.84) / count);
      const mat = matsArr[(i + row) % 3];
      const bottle = new THREE.Mesh(bottleGeo, mat);
      bottle.position.set(px, sy + 0.13, gz + 0.02);
      bottle.castShadow = false;
      group.add(bottle);
      const neck = new THREE.Mesh(neckGeo, mat);
      neck.position.set(px, sy + 0.29, gz + 0.02);
      group.add(neck);
    }
  }
  // cocktail shaker + glasses on the counter
  addCyl(group, 0.065, 0.085, 0.26, m.silver, w * 0.28, h + 0.13, 0.05, { seg: 16, castShadow: false });
  addCyl(group, 0.03, 0.04, 0.08, m.silver, w * 0.28, h + 0.3, 0.05, { seg: 12, castShadow: false });
  for (let i = 0; i < 4; i++) {
    addCyl(group, 0.038, 0.03, 0.12, m.glass, -w * 0.2 + i * 0.14, h + 0.09, 0.12 + (i % 2) * 0.14, { seg: 10, castShadow: false });
  }
  addFlowerCluster(group, [-w * 0.34, h + 0.16, 0.1], 0.18, m, 211, 0.7);
  return group;
}

function buildCakeTable(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const tableH = 0.82;
  addBox(group, w, tableH - 0.05, d, m.ivoryFabric, 0, (tableH - 0.05) / 2, 0, { castShadow: true });
  addBox(group, w + 0.05, 0.05, d + 0.05, m.marble, 0, tableH - 0.025, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w, 0.04, 0.035, m.gold, 0, tableH - 0.06, d / 2 + 0.03, { castShadow: false });
  // table skirt swag
  addBox(group, w * 0.9, tableH * 0.45, 0.03, m.blushFabric, 0, tableH * 0.48, d / 2 + 0.018, { castShadow: false });
  addBox(group, w * 0.92, 0.035, 0.04, m.gold, 0, tableH * 0.72, d / 2 + 0.03, { castShadow: false });
  // tiered cake
  const cakeBase = tableH;
  addCyl(group, 0.26, 0.26, 0.025, m.gold, 0, cakeBase + 0.02, -0.05, { seg: 28, castShadow: false });
  const tiers: Array<[number, number, number]> = [
    [0.21, 0.22, 0.18],
    [0.16, 0.17, 0.16],
    [0.11, 0.12, 0.14],
  ];
  let cy = cakeBase + 0.04;
  for (const [rt, rb, th] of tiers) {
    addCyl(group, rt, rb, th, m.ceramic, 0, cy + th / 2, -0.05, { seg: 28, castShadow: true });
    addTorus(group, rb + 0.002, 0.018, m.goldBright, 0, cy + 0.025, -0.05, { rx: Math.PI / 2, tubular: 32 });
    cy += th;
  }
  addFlowerCluster(group, [0, cy + 0.1, -0.05], 0.14, m, 221, 0.9);
  // side plates + server
  for (let i = 0; i < 3; i++) {
    addCyl(group, 0.11, 0.11, 0.035, m.ceramic, -w * 0.3, tableH + 0.02 + i * 0.035, 0.05, { seg: 20, castShadow: false });
  }
  addBox(group, 0.05, 0.012, 0.28, m.silver, w * 0.28, tableH + 0.018, 0.02, { ry: 0.4, castShadow: false });
  addBox(group, 0.08, 0.02, 0.14, m.gold, w * 0.3, tableH + 0.025, 0.14, { ry: 0.4, castShadow: false });
  // florals on front corners
  addFlowerCluster(group, [-w * 0.36, tableH + 0.13, d * 0.22], 0.17, m, 222, 0.7);
  addFlowerCluster(group, [w * 0.36, tableH + 0.13, d * 0.22], 0.17, m, 223, 0.7);
  return group;
}

function buildGiftTable(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const tableH = 0.82;
  addBox(group, w, tableH - 0.05, d, m.ivoryFabric, 0, (tableH - 0.05) / 2, 0, { castShadow: true });
  addBox(group, w + 0.05, 0.05, d + 0.05, m.marble, 0, tableH - 0.025, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w * 0.92, tableH * 0.4, 0.03, m.blushFabric, 0, tableH * 0.46, d / 2 + 0.018, { castShadow: false });
  addBox(group, w, 0.035, 0.035, m.gold, 0, tableH - 0.065, d / 2 + 0.03, { castShadow: false });
  const boxes: Array<{ x: number; z: number; w: number; h: number; d: number; mat: THREE.Material; ry: number }> = [
    { x: -w * 0.22, z: 0.05, w: 0.42, h: 0.26, d: 0.34, mat: m.roseFabric, ry: 0.12 },
    { x: w * 0.12, z: -0.04, w: 0.34, h: 0.2, d: 0.3, mat: m.goldSoft, ry: -0.15 },
    { x: w * 0.25, z: 0.1, w: 0.24, h: 0.28, d: 0.22, mat: m.blushFabric, ry: 0.25 },
    { x: -w * 0.05, z: 0.12, w: 0.22, h: 0.14, d: 0.2, mat: m.ivoryFabric, ry: 0.3 },
  ];
  for (const b of boxes) {
    addBox(group, b.w, b.h, b.d, b.mat, b.x, tableH + b.h / 2, b.z, { ry: b.ry, castShadow: false });
    addBox(group, 0.045, b.h + 0.012, b.d + 0.012, m.goldBright, b.x, tableH + b.h / 2, b.z, { ry: b.ry, castShadow: false });
    addBox(group, b.w + 0.012, b.h + 0.012, 0.045, m.goldBright, b.x, tableH + b.h / 2, b.z, { ry: b.ry, castShadow: false });
    addBox(group, 0.09, 0.05, 0.09, m.goldBright, b.x, tableH + b.h + 0.02, b.z, { ry: b.ry + 0.4, castShadow: false });
  }
  addFlowerCluster(group, [w * 0.34, tableH + 0.14, -d * 0.15], 0.17, m, 231, 0.7);
  addFlowerCluster(group, [-w * 0.38, tableH + 0.12, d * 0.22], 0.14, m, 232, 0.6);
  return group;
}

function buildFloralArch(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 5.0 : Math.max(2.2, env.roomHeight - 0.2);
  const h = Math.min(maxH, o.heightM ?? 3.4);
  const halfSpan = w * 0.42;
  const archRise = Math.min(1.0, w * 0.24);
  const pillarH = Math.max(1.2, h - archRise - 0.15);
  for (const sx of [-1, 1]) {
    const px = sx * halfSpan;
    addBox(group, 0.44, 0.25, 0.44, m.gold, px, 0.125, 0);
    addBox(group, 0.36, 0.12, 0.36, m.goldBright, px, 0.29, 0);
    addCyl(group, 0.07, 0.08, pillarH - 0.25, m.gold, px, 0.25 + (pillarH - 0.25) / 2, 0, { seg: 16, castShadow: true });
    // floral clusters up the pillar
    const clusters = Math.max(3, Math.round(pillarH / 0.55));
    for (let i = 0; i < clusters; i++) {
      const cy = 0.55 + (i / Math.max(1, clusters - 1)) * (pillarH - 0.5);
      addFlowerCluster(group, [px + (i % 2 === 0 ? 0.1 : -0.1), cy, (i % 3 - 1) * 0.1], 0.3, m, 300 + i + (sx > 0 ? 20 : 0), 1.0);
    }
  }
  // arch
  const archGeo = new THREE.TorusGeometry(1, 0.035, 8, 44, Math.PI);
  const arch = new THREE.Mesh(archGeo, m.gold);
  arch.position.set(0, pillarH, 0);
  arch.scale.set(halfSpan, archRise, 1.3);
  group.add(arch);
  // flowers along the arch
  const flowerCount = Math.max(5, Math.round(w / 0.55));
  for (let i = 0; i <= flowerCount; i++) {
    const t = i / flowerCount;
    const angle = Math.PI * (1 - t);
    const fx = Math.cos(angle) * halfSpan;
    const fy = pillarH + Math.sin(angle) * archRise;
    addFlowerCluster(group, [fx, fy + 0.05, (i % 2 === 0 ? 0.1 : -0.1)], 0.28, m, 340 + i, 0.95);
  }
  // drapes tied at pillars
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const drape = new THREE.Mesh(cylGeo(0.11, 0.13, pillarH * 0.78, 8), k % 2 === 0 ? m.ivoryFabric : m.blushFabric);
      drape.position.set(sx * (halfSpan - 0.16 - k * 0.11), pillarH * 0.45, -d * 0.15);
      drape.castShadow = false;
      group.add(drape);
    }
  }
  return group;
}

function buildPhotoBooth(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 4.2 : Math.max(2.1, env.roomHeight - 0.2);
  const h = Math.min(maxH, o.heightM ?? 2.6);
  const frameW = w * 0.86;
  const topBarY = h - 0.22;
  for (const sx of [-1, 1]) {
    addBox(group, 0.18, topBarY, 0.18, m.gold, sx * frameW / 2, topBarY / 2, 0, { castShadow: true });
    addBox(group, 0.28, 0.12, 0.28, m.goldBright, sx * frameW / 2, topBarY, 0);
    addBox(group, 0.26, 0.1, 0.26, m.goldBright, sx * frameW / 2, 0.05, 0);
  }
  addBox(group, frameW + 0.28, 0.2, 0.2, m.gold, 0, topBarY + 0.08, 0, { castShadow: true });
  addBox(group, frameW + 0.46, 0.06, 0.26, m.goldBright, 0, topBarY + 0.2, 0);
  // backdrop curtain at back
  const drapeH = topBarY - 0.08;
  const drapeCount = Math.max(5, Math.floor(frameW / 0.28));
  for (let i = 0; i < drapeCount; i++) {
    const x = -frameW / 2 + 0.18 + (i / (drapeCount - 1)) * (frameW - 0.36);
    const drape = new THREE.Mesh(cylGeo(0.13, 0.15, drapeH, 8), i % 2 === 0 ? m.ivoryFabric : m.blushFabric);
    drape.position.set(x, 0.06 + drapeH / 2, -d * 0.32);
    drape.scale.z = 0.65;
    drape.castShadow = false;
    group.add(drape);
  }
  // ring light on tripod, facing +Z
  const ringX = 0;
  const ringY = 1.55;
  const ringZ = 0.1;
  addCyl(group, 0.022, 0.022, ringY - 0.3, m.black, ringX, (ringY - 0.3) / 2, ringZ - 0.15, { seg: 10, castShadow: false });
  addTorus(group, 0.32, 0.045, m.candle, ringX, ringY, ringZ, { tubular: 48, castShadow: false });
  addCyl(group, 0.05, 0.05, 0.18, m.black, ringX, ringY, ringZ - 0.05, { rx: Math.PI / 2, seg: 12, castShadow: false });
  // phone/camera mount
  addBox(group, 0.1, 0.16, 0.03, m.black, ringX, ringY, ringZ + 0.02, { castShadow: false });
  // flowers on top corners
  addFlowerCluster(group, [-frameW / 2, topBarY + 0.18, 0.08], 0.34, m, 401, 1.2);
  addFlowerCluster(group, [frameW / 2, topBarY + 0.18, 0.08], 0.34, m, 402, 1.2);
  addFlowerCluster(group, [0, topBarY + 0.32, 0], 0.26, m, 403, 0.9);
  return group;
}

let signMaterial: THREE.MeshStandardMaterial | null = null;
function welcomeBoardMaterial(): THREE.MeshStandardMaterial {
  if (!signMaterial) {
    signMaterial = new THREE.MeshStandardMaterial({
      map: welcomeSignTexture(),
      roughness: 0.65,
      metalness: 0.02,
    });
  }
  return signMaterial;
}

function buildWelcomeSign(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(1.2, o.heightM ?? 1.75);
  const boardW = Math.max(0.6, o.width * 0.82);
  const boardH = h * 0.56;
  const boardY = h * 0.58;
  // easel legs
  for (const sx of [-1, 1]) {
    addBox(group, 0.045, boardY + boardH * 0.5, 0.045, m.gold, sx * boardW * 0.33, (boardY + boardH * 0.5) / 2, 0.1, {
      rx: 0.1,
      castShadow: true,
    });
    addBox(group, 0.045, boardY, 0.045, m.gold, sx * boardW * 0.32, boardY / 2, -0.16, { rx: -0.22, castShadow: false });
  }
  addBox(group, boardW * 0.8, 0.045, 0.05, m.gold, 0, boardY - boardH * 0.5 - 0.03, 0.02, { castShadow: false });
  // board + frame
  const board = new THREE.Group();
  board.position.set(0, boardY, 0.06);
  board.rotation.x = -0.08;
  addBox(board, boardW + 0.08, boardH + 0.08, 0.04, m.gold, 0, 0, 0, { castShadow: true });
  addMesh(board, planeGeo(boardW, boardH), welcomeBoardMaterial(), 0, 0, 0.026, { castShadow: false });
  group.add(board);
  // floral spray at lower corner
  addFlowerCluster(group, [boardW * 0.36, boardY - boardH * 0.38, 0.12], 0.22, m, 411, 0.9);
  addFlowerCluster(group, [-boardW * 0.32, boardY + boardH * 0.38, 0.08], 0.18, m, 412, 0.7);
  return group;
}

function buildFlowerPillar(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(1.1, o.heightM ?? 1.8);
  const r = Math.min(o.width, o.depth) * 0.42;
  addCyl(group, r * 0.55, r * 0.7, 0.16, m.gold, 0, 0.08, 0, { seg: 20 });
  addCyl(group, r * 0.18, r * 0.22, h * 0.56, m.gold, 0, h * 0.28, 0, { seg: 16 });
  addTorus(group, r * 0.3, 0.025, m.goldBright, 0, h * 0.28, 0, { rx: Math.PI / 2 });
  addFlowerCluster(group, [0, h * 0.66, 0], Math.max(0.28, r * 0.9), m, 420, 1.3);
  addFlowerCluster(group, [0, h - Math.max(0.22, r * 0.55), 0], Math.max(0.3, r * 1.05), m, 421, 1.5);
  addFlowerCluster(group, [r * 0.25, h * 0.82, r * 0.12], r * 0.55, m, 422, 0.9);
  return group;
}

function buildPalmPlanter(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(1.2, o.heightM ?? 2.2);
  const potR = Math.min(o.width, o.depth) * 0.3;
  addCyl(group, potR, potR * 0.78, 0.46, m.gold, 0, 0.23, 0, { seg: 24, castShadow: true });
  addTorus(group, potR * 0.98, 0.035, m.goldBright, 0, 0.45, 0, { rx: Math.PI / 2, tubular: 32 });
  addCyl(group, potR * 0.9, potR * 0.9, 0.05, m.trunk, 0, 0.47, 0, { seg: 20, castShadow: false });
  addCyl(group, 0.055, 0.085, h * 0.42, m.trunk, 0, 0.45 + h * 0.21, 0, { seg: 10, castShadow: true });
  // palm fronds merged into one mesh
  const leafBase = sphereGeo(1, 8, 6);
  const parts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const fronds = 9;
  const crownY = 0.45 + h * 0.42;
  for (let i = 0; i < fronds; i++) {
    const angle = (i / fronds) * Math.PI * 2 + (i % 2) * 0.19;
    const len = h * (0.34 + (i % 3) * 0.05);
    const rise = 0.35 - (i % 3) * 0.12;
    const ex = Math.sin(angle) * len * 0.62;
    const ez = Math.cos(angle) * len * 0.62;
    parts.push({
      geo: leafBase,
      matrix: xform([ex * 0.55, crownY + rise * 0.55, ez * 0.55], [len * 0.52, 0.055, 0.2], [0.18, angle, -rise]),
    });
    parts.push({
      geo: leafBase,
      matrix: xform([ex, crownY + rise - 0.16, ez], [len * 0.42, 0.05, 0.17], [0.25, angle, -rise - 0.22]),
    });
  }
  const geo = mergeTransformed(parts);
  if (geo) {
    const leaves = owned(new THREE.Mesh(geo, m.foliage));
    leaves.castShadow = true;
    group.add(leaves);
  }
  // crown center
  addSphere(group, 0.13, m.foliageLight, 0, crownY, 0, { ws: 10, hs: 8 });
  return group;
}

function buildSofa(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const seatH = 0.44;
  // gold frame base + legs
  addBox(group, w, 0.14, d, m.gold, 0, 0.25, 0, { castShadow: true });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, 0.06, 0.18, 0.06, m.goldBright, sx * (w / 2 - 0.08), 0.09, sz * (d / 2 - 0.08));
    }
    // armrests
    addBox(group, 0.14, 0.62, d, m.gold, sx * (w / 2 - 0.07), 0.46, 0, { castShadow: true });
    addBox(group, 0.17, 0.08, d + 0.03, m.goldBright, sx * (w / 2 - 0.07), 0.8, 0);
  }
  // seat cushions
  const innerW = w - 0.28;
  for (const sx of [-1, 1]) {
    addBox(group, innerW / 2 - 0.025, 0.17, d - 0.16, m.ivoryFabric, sx * innerW * 0.25, 0.435, 0.02, { castShadow: true });
    // back cushions tilted
    addBox(group, innerW / 2 - 0.04, 0.5, 0.15, m.ivoryFabric, sx * innerW * 0.25, 0.72, -d / 2 + 0.14, { rx: -0.14, castShadow: true });
  }
  addBox(group, innerW, 0.5, 0.08, m.gold, 0, 0.64, -d / 2 + 0.01);
  // throw pillows
  addBox(group, 0.36, 0.36, 0.12, m.blushFabric, -innerW * 0.28, 0.66, -d * 0.16, { rx: -0.2, rz: 0.35, castShadow: false });
  addBox(group, 0.36, 0.36, 0.12, m.maroonFabric, innerW * 0.28, 0.66, -d * 0.16, { rx: -0.2, rz: -0.35, castShadow: false });
  return group;
}

function buildStandingArea(o: DesignObject): THREE.Group {
  const group = new THREE.Group();
  const w = o.width;
  const d = o.depth;
  const mat = new THREE.MeshBasicMaterial({ color: 0xd8b46a, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide });
  const plane = new THREE.Mesh(planeGeo(w, d), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.015;
  plane.renderOrder = 1;
  group.add(plane);
  const borderMat = new THREE.MeshBasicMaterial({ color: 0xe3c27c, transparent: true, opacity: 0.5, depthWrite: false });
  for (const [bw, bd, bx, bz] of [
    [w, 0.05, 0, d / 2],
    [w, 0.05, 0, -d / 2],
    [0.05, d, w / 2, 0],
    [0.05, d, -w / 2, 0],
  ] as Array<[number, number, number, number]>) {
    const edge = new THREE.Mesh(boxGeo(bw, 0.012, bd), borderMat);
    edge.position.set(bx, 0.022, bz);
    group.add(edge);
  }
  group.userData.nonInteractive = true;
  return group;
}

function buildGeneric(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.3, o.heightM ?? 1);
  const fabric =
    o.layer === "seating" ? m.ivoryFabric : o.layer === "stage" ? m.maroonFabric : o.layer === "catering" ? m.blushFabric : m.ivoryFabric;
  addBox(group, w * 0.96, h * 0.94, d * 0.96, fabric, 0, h * 0.47, 0, { castShadow: true });
  addBox(group, w, 0.055, d, m.marble, 0, h - 0.028, 0, { castShadow: true });
  addBox(group, w + 0.02, 0.04, 0.04, m.gold, 0, h - 0.07, d / 2 + 0.01, { castShadow: false });
  addBox(group, w + 0.02, 0.04, 0.04, m.gold, 0, h * 0.18, d / 2 + 0.01, { castShadow: false });
  addFlowerCluster(group, [0, h + 0.1, 0], Math.min(0.24, w * 0.28), m, 500 + Math.round(w * 10), 0.8);
  return group;
}

/* ------------------------------------------------------------------ */
/* Phase 3: celebration pieces + non-wedding stages                    */
/* ------------------------------------------------------------------ */

const BALLOON_COLORS = [0xff6f91, 0xffc857, 0x6edcd5, 0xb69cff, 0xfff1d6, 0xff9c6b];
const balloonMaterialCache = new Map<number, THREE.MeshStandardMaterial>();
function balloonMaterial(color: number): THREE.MeshStandardMaterial {
  let mat = balloonMaterialCache.get(color);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      metalness: 0.06,
      emissive: color,
      emissiveIntensity: 0.08,
    });
    balloonMaterialCache.set(color, mat);
  }
  return mat;
}

function addBalloonCluster(
  parent: THREE.Object3D,
  center: [number, number, number],
  radius: number,
  seed = 1,
  density = 1
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(center[0], center[1], center[2]);
  const rnd = seeded(seed * 53 + 7);
  const unit = sphereGeo(1, 10, 8);
  const buckets = new Map<number, Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }>>();
  const count = Math.max(6, Math.round(11 * density));
  for (let i = 0; i < count; i++) {
    const theta = rnd() * Math.PI * 2;
    const phi = Math.acos(2 * rnd() - 1);
    const rr = radius * (0.35 + rnd() * 0.65);
    const x = rr * Math.sin(phi) * Math.cos(theta);
    const y = rr * Math.cos(phi) * 0.85;
    const z = rr * Math.sin(phi) * Math.sin(theta);
    const size = radius * (0.24 + rnd() * 0.16);
    const color = BALLOON_COLORS[Math.floor(rnd() * BALLOON_COLORS.length)];
    const parts = buckets.get(color) || [];
    parts.push({ geo: unit, matrix: xform([x, y, z], [size, size * 1.14, size]) });
    buckets.set(color, parts);
  }
  for (const [color, parts] of buckets) {
    const geo = mergeTransformed(parts);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, balloonMaterial(color));
    mesh.castShadow = false;
    group.add(mesh);
  }
  parent.add(group);
  return group;
}

const eventScreenMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
function eventScreenMaterial(kind: "corporate" | "birthday"): THREE.MeshStandardMaterial {
  const existing = eventScreenMaterialCache.get(kind);
  if (existing) return existing;
  const tex = eventScreenTexture(kind);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.05,
    roughness: 0.35,
  });
  eventScreenMaterialCache.set(kind, mat);
  return mat;
}

let corporatePanelMaterial: THREE.MeshStandardMaterial | null = null;
function corporatePanel(): THREE.MeshStandardMaterial {
  if (!corporatePanelMaterial) {
    corporatePanelMaterial = new THREE.MeshStandardMaterial({ color: 0x14213d, roughness: 0.82, metalness: 0.12 });
  }
  return corporatePanelMaterial;
}

let campusBannerMaterial: THREE.MeshStandardMaterial | null = null;
function campusBanner(): THREE.MeshStandardMaterial {
  if (!campusBannerMaterial) {
    campusBannerMaterial = new THREE.MeshStandardMaterial({
      map: campusBannerTexture(),
      roughness: 0.82,
      emissive: 0x2a0c14,
      emissiveIntensity: 0.35,
    });
  }
  return campusBannerMaterial;
}

function buildStageBase(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  runner: THREE.Material,
  skirt: THREE.Material,
  env: BuilderEnv
): void {
  const m = env.materials;
  addBox(group, w, Math.max(0.08, h - 0.07), d, m.darkWood, 0, (h - 0.07) / 2, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.12, 0.07, d + 0.12, m.marble, 0, h - 0.035, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.16, 0.06, 0.08, m.goldBright, 0, h - 0.04, d / 2 + 0.05);
  addBox(group, w + 0.16, 0.06, 0.08, m.goldBright, 0, h - 0.04, -d / 2 - 0.05);
  addBox(group, 0.08, 0.06, d + 0.16, m.goldBright, w / 2 + 0.05, h - 0.04, 0);
  addBox(group, 0.08, 0.06, d + 0.16, m.goldBright, -w / 2 - 0.05, h - 0.04, 0);
  addBox(group, w * 0.94, h * 0.52, 0.04, skirt, 0, h * 0.35, d / 2 + 0.015);
  addBox(group, w * 0.94, 0.045, 0.05, m.gold, 0, h * 0.62, d / 2 + 0.025);
  const runnerW = Math.min(1.8, w * 0.22);
  addBox(group, runnerW, 0.02, d - 0.24, runner, 0, h + 0.012, 0.02, { receiveShadow: true });
  addBox(group, 0.055, 0.025, d - 0.24, m.gold, runnerW / 2 + 0.03, h + 0.014, 0.02, { castShadow: false });
  addBox(group, 0.055, 0.025, d - 0.24, m.gold, -runnerW / 2 - 0.03, h + 0.014, 0.02, { castShadow: false });
  const stepCount = 2;
  const stepH = (h - 0.06) / stepCount;
  const stepW = Math.min(2.8, w * 0.36);
  for (let i = 0; i < stepCount; i++) {
    const sh = stepH * (stepCount - i);
    const sd = 0.34;
    const sz = d / 2 + 0.08 + sd * i + sd / 2;
    addBox(group, stepW, Math.max(0.08, sh), sd, m.marble, 0, sh / 2, sz, { castShadow: true, receiveShadow: true });
    addBox(group, stepW * 0.62, 0.018, sd + 0.01, runner, 0, sh + 0.012, sz, { castShadow: false });
    addBox(group, stepW, 0.04, 0.04, m.gold, 0, sh - 0.02, sz + sd / 2 + 0.01, { castShadow: false });
  }
}

function buildEventStage(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.25, Math.min(2.2, o.heightM ?? 0.6));
  const topLimit = env.openSky
    ? Math.min(7.0, 5.4 + h * 0.3)
    : Math.max(h + 2.6, Math.min(env.roomHeight - 0.15, h + 4.6));
  const availableH = Math.max(1.8, topLimit - h - 0.3);
  const isBirthday = env.eventType === "birthday";
  buildStageBase(group, w, d, h, m.redCarpet, isBirthday ? m.blushFabric : corporatePanel(), env);

  // Back drapes behind both corporate and birthday screens.
  const drapeTop = Math.min(topLimit, env.roomHeight - 0.05);
  const drapeH = Math.max(0.8, drapeTop - h);
  const drapeSpan = w * 0.86;
  const drapeCount = Math.max(8, Math.floor(drapeSpan / 0.3));
  const drapeGeo = cylGeo(0.15, 0.17, drapeH, 10);
  for (let i = 0; i < drapeCount; i++) {
    const x = -drapeSpan / 2 + (i / (drapeCount - 1)) * drapeSpan;
    const mat = isBirthday
      ? i % 3 === 0
        ? m.roseFabric
        : i % 3 === 1
          ? m.blushFabric
          : m.ivoryFabric
      : i % 2 === 0
        ? m.ivoryFabric
        : m.blushFabric;
    const drape = new THREE.Mesh(drapeGeo, mat);
    drape.position.set(x, h + drapeH / 2, -d / 2 + 0.16 + (i % 2 === 0 ? 0.02 : -0.02));
    drape.scale.z = 0.8;
    drape.castShadow = false;
    group.add(drape);
  }

  if (!isBirthday) {
    const screenW = Math.min(w * 0.54, 6.4);
    const screenH = Math.min(availableH - 0.35, Math.max(1.8, screenW * 0.48));
    const baseY = h + 0.45 + Math.max(0, (availableH - 0.3 - screenH) * 0.28);
    addBox(group, screenW + 0.2, screenH + 0.2, 0.16, m.black, 0, baseY + screenH / 2, -d / 2 + 0.24, { castShadow: true });
    addMesh(group, planeGeo(screenW, screenH), eventScreenMaterial("corporate"), 0, baseY + screenH / 2, -d / 2 + 0.34, { castShadow: false });
    addBox(group, screenW + 0.34, 0.07, 0.12, m.goldBright, 0, baseY + screenH + 0.14, -d / 2 + 0.34);
    addBox(group, screenW + 0.34, 0.07, 0.12, m.goldBright, 0, baseY - 0.14, -d / 2 + 0.34);
    const panelW = Math.max(0.9, (drapeSpan - screenW) / 2 - 0.3);
    for (const sx of [-1, 1]) {
      const px = sx * (screenW / 2 + 0.35 + panelW / 2);
      addBox(group, panelW, availableH, 0.14, corporatePanel(), px, h + availableH / 2 + 0.15, -d / 2 + 0.26, { castShadow: true });
      addBox(group, 0.06, availableH, 0.18, m.gold, px - panelW / 2, h + availableH / 2 + 0.15, -d / 2 + 0.32);
      addBox(group, 0.06, availableH, 0.18, m.gold, px + panelW / 2, h + availableH / 2 + 0.15, -d / 2 + 0.32);
      addBox(group, panelW + 0.1, 0.07, 0.18, m.goldBright, px, h + availableH + 0.12, -d / 2 + 0.32);
    }
    // Overhead truss + stage wash lights
    const trussY = Math.min(topLimit - 0.15, h + availableH + 0.25);
    addCyl(group, 0.05, 0.05, Math.min(w * 0.92, 11), m.metal, 0, trussY, -d / 2 + 0.45, { rz: Math.PI / 2, seg: 8, castShadow: false });
    for (const sx of [-1, 1]) {
      addBox(group, 0.14, availableH * 0.75, 0.14, m.metal, sx * Math.min(w * 0.44, 5.2), h + availableH * 0.42, -d / 2 + 0.45, { castShadow: false });
    }
    for (const lx of [-screenW * 0.32, 0, screenW * 0.32]) {
      addCyl(group, 0.11, 0.09, 0.22, m.black, lx, trussY - 0.16, -d / 2 + 0.46, { seg: 14, castShadow: false });
      addCyl(group, 0.085, 0.085, 0.03, m.candle, lx, trussY - 0.29, -d / 2 + 0.46, { seg: 14, castShadow: false });
      addSweepBeam(
        group,
        isBirthday ? 0xffb0c8 : 0xffd6a0,
        0.55,
        Math.min(3.0, availableH * 0.65),
        lx,
        trussY - 0.32,
        -d / 2 + 0.5,
        {
          baseX: -0.18,
          baseZ: lx === 0 ? 0 : Math.sign(lx) * 0.1,
          swingX: 0.05,
          swingZ: 0.12,
          speed: 0.45,
          phase: lx * 0.35,
          opacity: 0.055,
        }
      );
    }
    // Two modern lounge chairs on the stage + floral urns at the corners
    for (const sx of [-1, 1]) {
      const cx = sx * Math.min(w * 0.27, 3.2);
      const cz = d * 0.16;
      addBox(group, 0.92, 0.12, 0.86, m.gold, cx, h + 0.45, cz, { castShadow: true });
      addBox(group, 0.82, 0.16, 0.76, m.ivoryFabric, cx, h + 0.57, cz, { castShadow: true });
      addBox(group, 0.92, 0.62, 0.12, m.gold, cx, h + 0.92, cz - d * 0.18, { castShadow: true });
      addBox(group, 0.78, 0.48, 0.08, m.ivoryFabric, cx, h + 0.92, cz - d * 0.18 + 0.06, { castShadow: false });
      for (const lx of [-0.36, 0.36]) {
        for (const lz of [-0.3, 0.3]) {
          addBox(group, 0.06, 0.39, 0.06, m.gold, cx + lx, h + 0.195, cz + lz, { castShadow: false });
        }
      }
    }
  } else {
    const screenW = Math.min(w * 0.4, 4.6);
    const screenH = Math.min(availableH * 0.68, 2.5);
    const baseY = h + 0.45 + Math.max(0, (availableH - 0.3 - screenH) * 0.25);
    addBox(group, screenW + 0.2, screenH + 0.2, 0.16, m.gold, 0, baseY + screenH / 2, -d / 2 + 0.24, { castShadow: true });
    addBox(group, screenW + 0.06, screenH + 0.06, 0.18, m.black, 0, baseY + screenH / 2, -d / 2 + 0.25, { castShadow: false });
    addMesh(group, planeGeo(screenW, screenH), eventScreenMaterial("birthday"), 0, baseY + screenH / 2, -d / 2 + 0.355, { castShadow: false });
    // Balloon garlands around the screen and corners
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const x = -screenW * 0.56 + t * screenW * 1.12;
      addBalloonCluster(group, [x, baseY + screenH + 0.18 - Math.sin(t * Math.PI) * 0.12, -d / 2 + 0.44], 0.48, 510 + i, 1.2);
    }
    for (const sx of [-1, 1]) {
      addBalloonCluster(group, [sx * (screenW / 2 + 0.45), baseY + screenH * 0.5, -d / 2 + 0.44], 0.7, sx > 0 ? 521 : 522, 1.8);
      addBalloonCluster(group, [sx * (screenW / 2 + 0.5), baseY + 0.25, -d / 2 + 0.44], 0.52, sx > 0 ? 523 : 524, 1.4);
      addBalloonCluster(group, [sx * Math.min(w * 0.36, 4.4), h + 0.42, d * 0.25], 0.56, sx > 0 ? 525 : 526, 1.5);
    }
    // Cake pedestal at the centre of the stage
    const cakeZ = d * 0.12;
    addCyl(group, 0.42, 0.42, 0.06, m.marble, 0, h + 0.03, cakeZ, { seg: 24 });
    addCyl(group, 0.07, 0.12, 0.62, m.gold, 0, h + 0.37, cakeZ, { seg: 16 });
    addCyl(group, 0.52, 0.52, 0.05, m.marble, 0, h + 0.7, cakeZ, { seg: 28 });
    addTorus(group, 0.5, 0.02, m.goldBright, 0, h + 0.735, cakeZ, { rx: Math.PI / 2, tubular: 36 });
    let cakeY = h + 0.73;
    for (const [rt, rb, th] of [
      [0.26, 0.27, 0.22],
      [0.19, 0.2, 0.19],
      [0.12, 0.13, 0.16],
    ] as Array<[number, number, number]>) {
      addCyl(group, rt, rb, th, m.ceramic, 0, cakeY + th / 2, cakeZ, { seg: 26, castShadow: true });
      addTorus(group, rb + 0.003, 0.02, m.goldBright, 0, cakeY + 0.028, cakeZ, { rx: Math.PI / 2, tubular: 30 });
      cakeY += th;
    }
    addBalloonCluster(group, [0, cakeY + 0.12, cakeZ], 0.16, 531, 0.8);
  }

  // Floral urns at the front corners of the stage
  const urnH = 0.7;
  for (const sx of [-1, 1]) {
    const vx = sx * Math.min(w * 0.38, 4.6);
    const vz = d * 0.33;
    addCyl(group, 0.14, 0.22, 0.14, m.gold, vx, h + 0.07, vz, { seg: 18 });
    addCyl(group, 0.11, 0.16, urnH - 0.28, m.gold, vx, h + 0.14 + (urnH - 0.28) / 2, vz, { seg: 18 });
    addCyl(group, 0.22, 0.15, 0.14, m.goldBright, vx, h + urnH + 0.01, vz, { seg: 18 });
    addFlowerCluster(group, [vx, h + urnH + 0.36, vz], 0.38, m, sx > 0 ? 541 : 542, 1.3);
  }
  return group;
}

function buildConcertStage(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.35, Math.min(2.2, o.heightM ?? 0.7));
  const topLimit = env.openSky
    ? Math.min(10.0, 6.8 + h * 0.35)
    : Math.max(h + 3.2, Math.min(env.roomHeight - 0.15, h + 5.2));
  const availableH = Math.max(2.2, topLimit - h - 0.3);
  buildStageBase(group, w, d, h, m.black, m.black, env);

  // Wide LED backdrop
  const screenW = Math.min(w * 0.72, 12.0);
  const screenH = Math.min(availableH * 0.82, screenW * 0.46);
  const baseY = h + 0.35 + Math.max(0, (availableH - 0.3 - screenH) * 0.2);
  addBox(group, screenW + 0.24, screenH + 0.24, 0.18, m.black, 0, baseY + screenH / 2, -d / 2 + 0.2, { castShadow: true });
  const screen = addMesh(group, planeGeo(screenW, screenH), m.ledScreen, 0, baseY + screenH / 2, -d / 2 + 0.305, { castShadow: false });
  screen.renderOrder = 1;
  addBox(group, screenW + 0.34, 0.07, 0.14, m.metal, 0, baseY + screenH + 0.14, -d / 2 + 0.3, { castShadow: false });
  addBox(group, screenW + 0.34, 0.07, 0.14, m.metal, 0, baseY - 0.14, -d / 2 + 0.3, { castShadow: false });

  // Side line-array hangs + sub stacks
  for (const sx of [-1, 1]) {
    const px = sx * Math.min(w * 0.47, 6.8);
    addBox(group, 0.95, 0.62, 0.75, m.black, px, h + 0.31, -d / 2 + 0.95, { castShadow: true });
    addBox(group, 0.1, availableH * 0.82, 0.1, m.metal, px, h + availableH * 0.42, -d / 2 + 0.62, { castShadow: false });
    for (let i = 0; i < 4; i++) {
      addBox(group, 0.86, 0.24, 0.48, m.black, px, h + availableH * 0.48 + i * 0.27, -d / 2 + 0.95, { castShadow: false });
      addBox(group, 0.7, 0.03, 0.02, m.metal, px, h + availableH * 0.48 + i * 0.27, -d / 2 + 1.2, { castShadow: false });
    }
  }

  // Overhead truss + moving-head beam lights
  const trussY = Math.min(topLimit - 0.15, h + availableH + 0.12);
  const trussSpan = Math.min(w * 0.94, 13.0);
  addBox(group, trussSpan, 0.12, 0.12, m.metal, 0, trussY, -d / 2 + 0.78, { castShadow: false });
  addBox(group, trussSpan, 0.12, 0.12, m.metal, 0, trussY, d / 2 - 0.5, { castShadow: false });
  for (const sx of [-1, 1]) {
    addBox(group, 0.12, availableH * 0.88, 0.12, m.metal, sx * (trussSpan / 2), h + availableH * 0.44, -d / 2 + 0.78, { castShadow: false });
    addBox(group, 0.12, availableH * 0.88, 0.12, m.metal, sx * (trussSpan / 2), h + availableH * 0.44, d / 2 - 0.5, { castShadow: false });
  }
  const fixtureCount = Math.max(5, Math.min(9, Math.floor(w / 1.6)));
  const beamLen = Math.min(5.5, availableH * 0.85);
  const beamColors = [0xff5ea8, 0x66d9ff, 0xffc56b, 0xb48cff];
  for (let i = 0; i < fixtureCount; i++) {
    const t = fixtureCount > 1 ? i / (fixtureCount - 1) : 0.5;
    const fx = (-0.5 + t) * trussSpan * 0.88;
    addCyl(group, 0.13, 0.11, 0.26, m.black, fx, trussY - 0.2, -d / 2 + 0.78, { seg: 12, castShadow: false });
    addSphere(group, 0.085, m.screenGlow, fx, trussY - 0.36, -d / 2 + 0.78, { ws: 10, hs: 8, castShadow: false });
    addSweepBeam(
      group,
      beamColors[i % beamColors.length],
      0.78,
      beamLen,
      fx,
      trussY - 0.34,
      -d / 2 + 0.78,
      {
        baseX: -0.3 + (t - 0.5) * 0.18,
        baseZ: (t - 0.5) * 0.5,
        swingX: 0.16,
        swingZ: 0.26,
        speed: 0.65 + (i % 3) * 0.12,
        phase: i * 1.55,
        opacity: 0.085,
        segments: 18,
      }
    );
  }
  return group;
}

function buildCampusStage(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = Math.max(0.3, Math.min(1.6, o.heightM ?? 0.6));
  const topLimit = env.openSky
    ? Math.min(7.2, 5.4 + h * 0.35)
    : Math.max(h + 2.6, Math.min(env.roomHeight - 0.15, h + 4.4));
  const availableH = Math.max(1.8, topLimit - h - 0.3);
  buildStageBase(group, w, d, h, m.ivory, m.maroonFabric, env);

  // Backdrop screen + white/maroon side drapes
  const screenW = Math.min(w * 0.58, 7.2);
  const screenH = Math.min(availableH * 0.62, 3.0);
  const baseY = h + 0.45 + Math.max(0, (availableH - 0.3 - screenH) * 0.25);
  addBox(group, screenW + 0.22, screenH + 0.22, 0.16, m.maroonFabric, 0, baseY + screenH / 2, -d / 2 + 0.22, { castShadow: true });
  addBox(group, screenW + 0.1, screenH + 0.1, 0.18, m.black, 0, baseY + screenH / 2, -d / 2 + 0.23, { castShadow: false });
  const screen = addMesh(group, planeGeo(screenW, screenH), m.ledScreen, 0, baseY + screenH / 2, -d / 2 + 0.33, { castShadow: false });
  screen.renderOrder = 1;
  addBox(group, screenW + 0.36, 0.07, 0.12, m.goldBright, 0, baseY + screenH + 0.14, -d / 2 + 0.32);
  addBox(group, screenW + 0.36, 0.07, 0.12, m.goldBright, 0, baseY - 0.14, -d / 2 + 0.32);
  // Campus welcome banner above the backdrop screen
  const bannerW = Math.min(w * 0.5, 6.2, availableH * 0.95);
  const bannerH = bannerW * 0.1875;
  const bannerY = Math.min(
    h + availableH + 0.05 - bannerH / 2,
    baseY + screenH + 0.14 + bannerH / 2
  );
  addMesh(group, planeGeo(bannerW, bannerH), campusBanner(), 0, bannerY, -d / 2 + 0.36, { castShadow: false });
  const panelW = Math.max(0.8, (w * 0.86 - screenW) / 2 - 0.25);
  for (const sx of [-1, 1]) {
    const px = sx * (screenW / 2 + 0.3 + panelW / 2);
    addBox(group, panelW, availableH, 0.12, corporatePanel(), px, h + availableH / 2 + 0.12, -d / 2 + 0.26, { castShadow: true });
    addBox(group, 0.06, availableH, 0.16, m.gold, px - panelW / 2, h + availableH / 2 + 0.12, -d / 2 + 0.32);
    addBox(group, 0.06, availableH, 0.16, m.gold, px + panelW / 2, h + availableH / 2 + 0.12, -d / 2 + 0.32);
  }
  // Ceremonial lectern and mic at centre stage
  const lecternZ = d * 0.12;
  addBox(group, 0.86, 0.08, 0.62, m.gold, 0, h + 0.04, lecternZ, { castShadow: false });
  addBox(group, 0.62, 0.8, 0.45, m.darkWood, 0, h + 0.48, lecternZ, { castShadow: true });
  addBox(group, 0.76, 0.055, 0.62, m.goldBright, 0, h + 0.92, lecternZ, { rx: -0.22, castShadow: true });
  addCyl(group, 0.015, 0.015, 0.28, m.black, 0.18, h + 1.08, lecternZ, { seg: 8, castShadow: false });
  addCyl(group, 0.035, 0.035, 0.1, m.black, 0.18, h + 1.24, lecternZ, { seg: 10, rz: 1.2, castShadow: false });
  // Campus flags on both sides
  for (const sx of [-1, 1]) {
    const fx = sx * Math.min(w * 0.41, 4.4);
    const fz = d * 0.24;
    addCyl(group, 0.03, 0.035, 2.4, m.metal, fx, h + 1.2, fz, { seg: 10, castShadow: false });
    addBox(group, 0.62, 0.72, 0.03, sx > 0 ? m.maroonFabric : m.goldSoft, fx + sx * 0.34, h + 2.02, fz, { castShadow: false });
  }
  return group;
}

function buildBaraatGate(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 5.2 : Math.max(2.5, env.roomHeight - 0.25);
  const h = Math.min(maxH, o.heightM ?? 3.8);
  const halfSpan = w * 0.41;
  const archRise = Math.min(1.15, w * 0.23);
  const pillarH = Math.max(1.4, h - archRise - 0.25);
  for (const sx of [-1, 1]) {
    const px = sx * halfSpan;
    addBox(group, 0.65, 0.35, 0.65, m.marble, px, 0.175, 0, { castShadow: true });
    addBox(group, 0.55, 0.12, 0.55, m.goldBright, px, 0.42, 0);
    addBox(group, 0.46, 0.2, 0.46, m.gold, px, 0.57, 0);
    addCyl(group, 0.12, 0.14, pillarH - 0.65, m.gold, px, 0.65 + (pillarH - 0.65) / 2, 0, { seg: 18, castShadow: true });
    const rings = Math.max(2, Math.floor(pillarH / 0.65));
    for (let r = 1; r <= rings; r++) {
      addTorus(group, 0.15, 0.03, m.goldBright, px, 0.65 + ((pillarH - 0.65) * r) / (rings + 1), 0, { rx: Math.PI / 2, tubular: 24 });
    }
    addBox(group, 0.48, 0.16, 0.48, m.goldBright, px, pillarH + 0.02, 0);
    addBox(group, 0.36, 0.22, 0.36, m.gold, px, pillarH + 0.2, 0);
    // Floral clusters running up the pillars
    for (let i = 0; i < 5; i++) {
      const fy = 0.95 + (i / 4) * (pillarH - 0.95);
      addFlowerCluster(group, [px + (i % 2 === 0 ? 0.14 : -0.14), fy, 0.08], 0.32, m, 610 + i + (sx > 0 ? 10 : 0), 1.05);
    }
    // Drapes tied behind each pillar + marigold pillar strings
    for (let k = 0; k < 3; k++) {
      const drape = new THREE.Mesh(cylGeo(0.13, 0.15, pillarH * 0.72, 8), k % 2 === 0 ? m.ivoryFabric : m.blushFabric);
      drape.position.set(px + sx * (0.18 + k * 0.1), 0.55 + pillarH * 0.36, -d * 0.2);
      drape.castShadow = false;
      group.add(drape);
    }
    addGarland(
      group,
      [new THREE.Vector3(px, pillarH - 0.1, 0.2), new THREE.Vector3(px, 0.75, 0.2)],
      m,
      0.055,
      0.14
    );
    addFlowerCluster(group, [px, 0.58, 0.26], 0.26, m, sx > 0 ? 631 : 632, 0.9);
    // Little flag / ribbon on top
    addCyl(group, 0.025, 0.025, 0.75, m.gold, px, pillarH + 0.58, 0, { seg: 8 });
    addBox(group, 0.36, 0.22, 0.025, m.roseFabric, px + 0.19, pillarH + 0.78, 0, { rz: -0.15, castShadow: false });
  }
  // Double arch beams
  for (const [tube, mat] of [
    [0.06, m.gold],
    [0.04, m.goldBright],
  ] as Array<[number, THREE.Material]>) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1, tube, 8, 48, Math.PI), mat);
    arch.position.set(0, pillarH, 0);
    arch.scale.set(halfSpan, archRise, 1.4);
    group.add(arch);
  }
  // Marigold garland across the arch + hanging strings
  const frontPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * (1 - i / 24);
    frontPts.push(new THREE.Vector3(Math.cos(a) * halfSpan, pillarH + Math.sin(a) * archRise + 0.15, 0.22));
  }
  addGarland(group, frontPts, m, 0.062, 0.15);
  addGarland(
    group,
    [new THREE.Vector3(-halfSpan, pillarH + 0.35, 0.24), new THREE.Vector3(halfSpan, pillarH + 0.35, 0.24)],
    m,
    0.06,
    0.16
  );
  addGarland(
    group,
    [new THREE.Vector3(0, pillarH + archRise + 0.15, 0.22), new THREE.Vector3(0, pillarH + 0.15, 0.22)],
    m,
    0.05,
    0.15
  );
  // Floral crowns on the arch
  addFlowerCluster(group, [0, pillarH + archRise + 0.26, 0.12], 0.42, m, 641, 1.5);
  addFlowerCluster(group, [-halfSpan * 0.55, pillarH + archRise * 0.85 + 0.14, 0.12], 0.32, m, 642, 1.15);
  addFlowerCluster(group, [halfSpan * 0.55, pillarH + archRise * 0.85 + 0.14, 0.12], 0.32, m, 643, 1.15);
  // Finial crown
  addSphere(group, 0.15, m.goldBright, 0, pillarH + archRise + 0.15, 0, { ws: 16, hs: 12 });
  addCyl(group, 0.0, 0.07, 0.32, m.gold, 0, pillarH + archRise + 0.42, 0, { seg: 12 });
  return group;
}

function buildMehendiSwing(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 4.4 : Math.max(2.2, env.roomHeight - 0.2);
  const h = Math.min(maxH, o.heightM ?? 2.8);
  // Low marble puja platform
  addBox(group, w, 0.12, d, m.marble, 0, 0.06, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.06, 0.035, 0.05, m.goldBright, 0, 0.12, d / 2 + 0.005, { castShadow: false });
  addBox(group, w + 0.06, 0.035, 0.05, m.goldBright, 0, 0.12, -d / 2 - 0.005, { castShadow: false });
  // Backdrop drapes
  const drapeH = h - 0.25;
  const drapeCount = Math.max(7, Math.floor((w * 0.84) / 0.24));
  for (let i = 0; i < drapeCount; i++) {
    const x = -w * 0.42 + (i / (drapeCount - 1)) * w * 0.84;
    const drape = new THREE.Mesh(cylGeo(0.12, 0.14, drapeH, 8), i % 2 === 0 ? m.ivoryFabric : m.blushFabric);
    drape.position.set(x, 0.12 + drapeH / 2, -d * 0.38);
    drape.scale.z = 0.75;
    drape.castShadow = false;
    group.add(drape);
  }
  // Swing frame: four posts + cross beams + fabric canopy
  const postX = w * 0.36;
  const postZ = d * 0.28;
  const postH = h - 0.18;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, 0.13, postH, 0.13, m.gold, sx * postX, 0.12 + postH / 2, sz * postZ, { castShadow: true });
      addBox(group, 0.2, 0.12, 0.2, m.goldBright, sx * postX, 0.18, sz * postZ);
      addTorus(group, 0.10, 0.028, m.goldBright, sx * postX, postH * 0.62, sz * postZ, { rx: Math.PI / 2, tubular: 20 });
    }
    addBox(group, 0.14, 0.14, d * 0.64, m.gold, sx * postX, 0.12 + postH, 0);
    addBox(group, 0.2, 0.1, 0.2, m.goldBright, sx * postX, 0.2 + postH, 0);
  }
  for (const sz of [-1, 1]) {
    addBox(group, w * 0.8, 0.14, 0.14, m.gold, 0, 0.12 + postH, sz * postZ);
  }
  // Canopy roof with pleated fabric
  addBox(group, w * 0.82, 0.1, d * 0.68, m.haldiYellow, 0, 0.26 + postH, 0, { castShadow: true });
  addBox(group, w * 0.84, 0.06, 0.08, m.goldBright, 0, 0.32 + postH, d * 0.35);
  addBox(group, w * 0.84, 0.06, 0.08, m.goldBright, 0, 0.32 + postH, -d * 0.35);
  // Swags along the front beam
  for (let i = 0; i < 4; i++) {
    const x1 = -w * 0.36 + (i / 4) * w * 0.72;
    const x2 = -w * 0.36 + ((i + 1) / 4) * w * 0.72;
    const mid = (x1 + x2) / 2;
    addBox(group, x2 - x1 - 0.08, 0.24, 0.04, i % 2 === 0 ? m.blushFabric : m.ivoryFabric, mid, 0.16 + postH, d * 0.28 + 0.1, {
      rz: 0,
      rx: 0,
      castShadow: false,
    });
    addFlowerCluster(group, [mid, 0.06 + postH, d * 0.28 + 0.1], 0.18, m, 651 + i, 0.85);
  }
  addGarland(
    group,
    [new THREE.Vector3(-postX, postH + 0.05, d * 0.28 + 0.1), new THREE.Vector3(postX, postH + 0.05, d * 0.28 + 0.1)],
    m,
    0.05,
    0.15
  );
  // Hanging jhula seat
  const seatY = 0.72;
  const seatW = Math.min(w * 0.46, 1.4);
  const seatD = Math.min(d * 0.46, 0.66);
  const seatZ = 0.02;
  addBox(group, seatW, 0.1, seatD, m.gold, 0, seatY, seatZ, { castShadow: true });
  addBox(group, seatW - 0.1, 0.12, seatD - 0.08, m.ivoryFabric, 0, seatY + 0.11, seatZ, { castShadow: true });
  addBox(group, seatW, 0.72, 0.09, m.gold, 0, seatY + 0.48, seatZ - seatD / 2, { castShadow: true });
  addBox(group, seatW - 0.14, 0.56, 0.06, m.blushFabric, 0, seatY + 0.48, seatZ - seatD / 2 + 0.06, { castShadow: false });
  for (const sx of [-1, 1]) {
    // armrests
    addBox(group, 0.08, 0.36, seatD, m.gold, sx * (seatW / 2 - 0.02), seatY + 0.25, seatZ, { castShadow: true });
    addBox(group, 0.13, 0.07, seatD + 0.06, m.goldBright, sx * (seatW / 2 - 0.02), seatY + 0.45, seatZ);
    // hanging chains (front/back)
    for (const sz of [-1, 1]) {
      const chain = new THREE.Mesh(cylGeo(0.022, 0.022, postH - 0.1 - (seatY + 0.46) + 0.15, 6), m.goldBright);
      chain.position.set(sx * (seatW / 2 - 0.02), (postH + 0.12 + seatY + 0.46) / 2, seatZ + sz * (seatD / 2 - 0.02));
      chain.castShadow = false;
      group.add(chain);
    }
    // cushions
    addBox(group, 0.32, 0.3, 0.12, m.roseFabric, sx * (seatW * 0.26), seatY + 0.38, seatZ - seatD / 2 + 0.17, {
      rx: -0.18,
      rz: sx * 0.25,
      castShadow: false,
    });
  }
  // Bolster cushions + marigold strings on sides
  addCyl(group, 0.12, 0.12, seatW * 0.62, m.haldiYellow, 0, seatY + 0.24, seatZ + seatD / 2 - 0.16, {
    rz: Math.PI / 2,
    seg: 16,
    castShadow: false,
  });
  for (const sx of [-1, 1]) {
    addFlowerCluster(group, [sx * postX, postH + 0.16, postZ + 0.02], 0.32, m, sx > 0 ? 661 : 662, 1.1);
    addGarland(
      group,
      [new THREE.Vector3(sx * (postX - 0.12), postH - 0.05, postZ + 0.12), new THREE.Vector3(sx * (postX - 0.12), 0.7, postZ + 0.12)],
      m,
      0.045,
      0.16
    );
  }
  addFlowerCluster(group, [-postX * 0.45, postH + 0.28, 0], 0.26, m, 663, 0.9);
  addFlowerCluster(group, [postX * 0.45, postH + 0.28, 0], 0.26, m, 664, 0.9);
  return group;
}

function buildHaldiBackdrop(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 4.6 : Math.max(2.2, env.roomHeight - 0.2);
  const h = Math.min(maxH, o.heightM ?? 2.8);
  // Low sunny platform
  addBox(group, w, 0.12, d, m.haldiYellow, 0, 0.06, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.06, 0.035, 0.05, m.goldBright, 0, 0.12, d / 2 + 0.005, { castShadow: false });
  addBox(group, w + 0.06, 0.035, 0.05, m.goldBright, 0, 0.12, -d / 2 - 0.005, { castShadow: false });
  // Backdrop drapes (yellow/orange)
  const drapeH = h - 0.18;
  const drapeCount = Math.max(8, Math.floor((w * 0.86) / 0.22));
  for (let i = 0; i < drapeCount; i++) {
    const x = -w * 0.43 + (i / (drapeCount - 1)) * w * 0.86;
    const mat = i % 3 === 0 ? m.ivoryFabric : i % 3 === 1 ? m.haldiYellow : m.haldiOrange;
    const drape = new THREE.Mesh(cylGeo(0.13, 0.15, drapeH, 8), mat);
    drape.position.set(x, 0.12 + drapeH / 2, -d * 0.32);
    drape.scale.z = 0.75;
    drape.castShadow = false;
    group.add(drape);
  }
  // Gold frame around backdrop
  addBox(group, w * 0.9, 0.12, 0.16, m.gold, 0, 0.12 + drapeH + 0.04, -d * 0.32);
  for (const sx of [-1, 1]) {
    addBox(group, 0.14, drapeH, 0.16, m.gold, sx * w * 0.44, 0.12 + drapeH / 2, -d * 0.32);
  }
  // Marigold curtain strings across the backdrop
  for (let i = 0; i < 11; i++) {
    const x = -w * 0.38 + (i / 10) * w * 0.76;
    addGarland(
      group,
      [
        new THREE.Vector3(x, 0.12 + drapeH - 0.02, -d * 0.05),
        new THREE.Vector3(x, 0.55 + (i % 3) * 0.22, -d * 0.05),
      ],
      m,
      0.046,
      0.15
    );
  }
  // Full marigold garland swags along the top
  for (let i = 0; i < 3; i++) {
    const x1 = -w * 0.4 + (i / 3) * w * 0.8;
    const x2 = -w * 0.4 + ((i + 1) / 3) * w * 0.8;
    addGarland(
      group,
      [new THREE.Vector3(x1, 0.12 + drapeH - 0.02, -d * 0.02), new THREE.Vector3(x2, 0.12 + drapeH - 0.02, -d * 0.02)],
      m,
      0.06,
      0.15
    );
  }
  // Brass pots (matkas) with mango leaves + marigold
  for (const sx of [-1, 1]) {
    const px = sx * w * 0.31;
    const pz = d * 0.1;
    addCyl(group, 0.17, 0.2, 0.38, m.goldBright, px, 0.33, pz, { seg: 20, castShadow: true });
    addTorus(group, 0.19, 0.025, m.gold, px, 0.46, pz, { rx: Math.PI / 2, tubular: 26 });
    addCyl(group, 0.14, 0.2, 0.14, m.gold, px, 0.58, pz, { seg: 20 });
    addFlowerCluster(group, [px, 0.86, pz], 0.28, m, sx > 0 ? 671 : 672, 1.0);
    // mango leaves fan using small spheres
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const leaf = addSphere(group, 0.11, m.foliage, px + Math.sin(a) * 0.16, 0.76 + (i % 2) * 0.05, pz + Math.cos(a) * 0.12, { ws: 8, hs: 6, castShadow: false });
      leaf.scale.set(0.42, 1.3, 0.2);
      leaf.rotation.set(0.25, a, -0.35);
    }
  }
  // Low round seat / patla in the middle
  addCyl(group, 0.36, 0.38, 0.12, m.gold, 0, 0.18, d * 0.16, { seg: 24 });
  addCyl(group, 0.36, 0.36, 0.12, m.ivoryFabric, 0, 0.3, d * 0.16, { seg: 24 });
  addTorus(group, 0.37, 0.025, m.goldBright, 0, 0.36, d * 0.16, { rx: Math.PI / 2, tubular: 26 });
  addFlowerCluster(group, [-w * 0.1, 0.2, d * 0.2], 0.16, m, 673, 0.7);
  addFlowerCluster(group, [w * 0.12, 0.2, d * 0.2], 0.16, m, 674, 0.7);
  return group;
}

function buildLiveCounter(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 3.2 : Math.max(1.1, env.roomHeight - 0.25);
  const h = Math.max(0.95, Math.min(1.6, o.heightM ?? 1.15));
  const bodyH = h - 0.12;
  addBox(group, w, bodyH, d, m.darkWood, 0, bodyH / 2, 0, { castShadow: true });
  // Warm back-lit front panels
  const panels = Math.max(2, Math.round(w / 0.8));
  for (let i = 0; i < panels; i++) {
    const px = -w / 2 + (i + 0.5) * (w / panels);
    addBox(group, w / panels - 0.16, bodyH * 0.62, 0.02, m.screenGlow, px, bodyH * 0.52, d / 2 + 0.018, { castShadow: false });
    addBox(group, w / panels - 0.06, 0.04, 0.03, m.gold, px, bodyH * 0.86, d / 2 + 0.03, { castShadow: false });
    addBox(group, w / panels - 0.06, 0.05, 0.035, m.gold, px, bodyH * 0.14, d / 2 + 0.03, { castShadow: false });
  }
  addBox(group, w + 0.08, 0.06, d + 0.08, m.marble, 0, bodyH + 0.03, 0, { castShadow: true, receiveShadow: true });
  addBox(group, w + 0.12, 0.03, 0.05, m.goldBright, 0, bodyH + 0.06, d / 2 + 0.045, { castShadow: false });
  // Pans with colourful live food + brass pots
  const pans = Math.min(3, Math.max(2, Math.round(w / 0.85)));
  const foodMats = [m.marigoldYellow, m.roseFabric, m.foliageLight];
  for (let i = 0; i < pans; i++) {
    const px = -w / 2 + (i + 0.5) * (w / pans);
    addCyl(group, 0.17, 0.17, 0.1, m.silver, px, bodyH + 0.1, 0.06, { seg: 22, castShadow: false });
    addCyl(group, 0.15, 0.15, 0.035, foodMats[i % foodMats.length], px, bodyH + 0.16, 0.06, { seg: 22, castShadow: false });
    addSphere(group, 0.04, m.marigold, px + 0.05, bodyH + 0.19, 0.06, { ws: 8, hs: 6, castShadow: false });
  }
  // Glass sneeze guard
  addBox(group, w * 0.78, 0.02, d * 0.42, m.glass, 0, bodyH + 0.42, -0.02, { castShadow: false });
  for (const sx of [-1, 1]) {
    addCyl(group, 0.018, 0.018, 0.36, m.gold, sx * w * 0.37, bodyH + 0.24, 0.14, { seg: 8, castShadow: false });
  }
  addBox(group, w * 0.78, 0.28, 0.02, m.glass, 0, bodyH + 0.27, d * 0.2, { castShadow: false, rx: 0.22 });
  // Hanging live-counter sign on posts
  const postH = Math.min(maxH - 0.1, h + 0.78);
  if (postH > h + 0.35) {
    for (const sx of [-1, 1]) {
      addCyl(group, 0.028, 0.028, postH - bodyH, m.gold, sx * w * 0.42, bodyH + (postH - bodyH) / 2, -d * 0.32, { seg: 10, castShadow: false });
    }
    addBox(group, w * 0.84, 0.08, 0.08, m.gold, 0, postH, -d * 0.32, { castShadow: true });
    addBox(group, w * 0.56, 0.26, 0.05, m.black, 0, postH - 0.16, -d * 0.32 + 0.05, { castShadow: false });
    addBox(group, w * 0.55, 0.22, 0.055, m.screenGlow, 0, postH - 0.16, -d * 0.32 + 0.08, { castShadow: false });
    addBox(group, w * 0.58, 0.03, 0.09, m.goldBright, 0, postH - 0.02, -d * 0.32 + 0.05, { castShadow: false });
  }
  // Plates, bottles, garland and warm lamp
  for (let i = 0; i < 4; i++) {
    addCyl(group, 0.11, 0.11, 0.025, m.ceramic, w * 0.36, bodyH + 0.07 + i * 0.026, 0.12, { seg: 18, castShadow: false });
  }
  for (let i = 0; i < 3; i++) {
    addCyl(group, 0.036, 0.042, 0.22, i === 1 ? m.glassDark : m.goldSoft, -w * 0.36 + i * 0.12, bodyH + 0.17, -0.08, { seg: 10, castShadow: false });
  }
  addFlowerCluster(group, [-w * 0.14, bodyH + 0.14, -d * 0.1], 0.18, m, 681, 0.75);
  addFlowerCluster(group, [w * 0.2, bodyH + 0.14, -d * 0.12], 0.16, m, 682, 0.65);
  addGarland(
    group,
    [new THREE.Vector3(-w * 0.4, bodyH + 0.1, d / 2 + 0.05), new THREE.Vector3(w * 0.4, bodyH + 0.1, d / 2 + 0.05)],
    m,
    0.05,
    0.16
  );
  return group;
}

function buildPodium(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 1.8 : Math.max(1.05, env.roomHeight - 0.25);
  const h = Math.max(0.95, Math.min(1.5, o.heightM ?? 1.15));
  addBox(group, w * 0.86, 0.08, d * 0.82, m.gold, 0, 0.04, 0, { castShadow: true });
  addBox(group, w * 0.62, h * 0.74, d * 0.56, m.darkWood, 0, 0.08 + (h * 0.74) / 2, 0, { castShadow: true });
  addBox(group, w * 0.64, 0.06, d * 0.58, m.goldBright, 0, 0.08 + h * 0.74 + 0.03, 0);
  // front gold emblem and strips
  addCyl(group, 0.15, 0.15, 0.025, m.goldBright, 0, 0.08 + h * 0.46, d * 0.285, { rx: Math.PI / 2, seg: 24, castShadow: false });
  addTorus(group, 0.15, 0.022, m.goldBright, 0, 0.08 + h * 0.46, d * 0.295, { tubular: 28, castShadow: false });
  for (const sx of [-1, 1]) {
    addBox(group, 0.045, h * 0.68, 0.045, m.gold, sx * (w * 0.3), 0.08 + h * 0.37, d * 0.27, { castShadow: false });
  }
  // Angled reading top
  const topY = 0.08 + h * 0.78;
  addBox(group, w * 0.76, 0.055, d * 0.72, m.darkWood, 0, topY + 0.08, 0.0, { rx: -0.36, castShadow: true });
  addBox(group, w * 0.7, 0.03, d * 0.5, m.black, 0, topY + 0.13, 0.0, { rx: -0.36, castShadow: false });
  // Laptop / confidence monitor
  addBox(group, 0.44, 0.015, 0.27, m.metal, w * 0.12, topY + 0.16, -d * 0.04, { rx: -0.36, castShadow: false });
  addBox(group, 0.42, 0.24, 0.015, m.black, w * 0.12, topY + 0.28, -d * 0.16, { rx: 0.26, castShadow: false });
  addBox(group, 0.38, 0.2, 0.01, m.screenGlow, w * 0.12, topY + 0.28, -d * 0.15, { rx: 0.26, castShadow: false });
  // Gooseneck microphone + base
  const micX = -w * 0.17;
  const micZ = d * 0.08;
  addCyl(group, 0.055, 0.07, 0.035, m.gold, micX, topY + 0.14, micZ, { seg: 16, castShadow: false });
  addCyl(group, 0.015, 0.015, 0.26, m.black, micX, topY + 0.26, micZ, { rz: 0.22, seg: 8, castShadow: false });
  addCyl(group, 0.015, 0.015, 0.2, m.black, micX + 0.06, topY + 0.4, micZ + 0.02, { rz: 1.05, seg: 8, castShadow: false });
  addCyl(group, 0.032, 0.032, 0.11, m.black, micX + 0.16, topY + 0.42, micZ + 0.02, { rz: 1.4, seg: 12, castShadow: false });
  addSphere(group, 0.04, m.metal, micX + 0.21, topY + 0.42, micZ + 0.02, { ws: 10, hs: 8, castShadow: false });
  return group;
}

function buildBalloonArch(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const maxH = env.openSky ? 5.0 : Math.max(2.2, env.roomHeight - 0.2);
  const h = Math.min(maxH, o.heightM ?? 3.2);
  const halfSpan = w * 0.4;
  const archRise = Math.min(1.0, w * 0.23);
  const pillarH = Math.max(1.2, h - archRise - 0.25);
  for (const sx of [-1, 1]) {
    const px = sx * halfSpan;
    addBox(group, 0.48, 0.26, 0.48, m.gold, px, 0.13, 0);
    addCyl(group, 0.055, 0.065, pillarH - 0.2, m.goldBright, px, 0.26 + (pillarH - 0.26) / 2, 0, { seg: 14, castShadow: false });
    for (let i = 0; i < 5; i++) {
      const cy = 0.55 + (i / 4) * (pillarH - 0.55);
      addBalloonCluster(group, [px + (i % 2 === 0 ? 0.12 : -0.12), cy, (i % 3 - 1) * 0.08], 0.36, 700 + i + (sx > 0 ? 10 : 0), 1.2);
    }
    addBalloonCluster(group, [px, 0.55, 0.12], 0.44, sx > 0 ? 721 : 722, 1.3);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 44, Math.PI), m.goldBright);
  arch.position.set(0, pillarH, 0);
  arch.scale.set(halfSpan, archRise, 1.3);
  group.add(arch);
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (1 - i / 12);
    const fx = Math.cos(a) * halfSpan;
    const fy = pillarH + Math.sin(a) * archRise;
    addBalloonCluster(group, [fx, fy + 0.1, (i % 2 === 0 ? 0.12 : -0.1)], 0.4, 730 + i, 1.15);
  }
  return group;
}

function buildExhibitionBooth(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = o.width;
  const d = o.depth;
  const h = env.openSky ? Math.min(3.2, o.heightM ?? 2.5) : Math.max(2.1, Math.min(env.roomHeight - 0.15, o.heightM ?? 2.5));
  const backZ = -d / 2 + 0.1;
  // Back wall panel + side walls
  addBox(group, w * 0.94, h * 0.86, 0.1, m.ivoryFabric, 0, h * 0.43, backZ, { castShadow: true });
  addBox(group, w * 0.94, 0.52, 0.14, corporatePanel(), 0, h * 0.8, backZ + 0.02, { castShadow: false });
  addBox(group, w * 0.9, 0.07, 0.16, m.goldBright, 0, h * 0.8, backZ + 0.04);
  addBox(group, w * 0.42, 0.3, 0.03, m.screenGlow, 0, h * 0.48, backZ + 0.07, { castShadow: false });
  for (const sx of [-1, 1]) {
    addBox(group, 0.1, h * 0.74, d * 0.55, corporatePanel(), sx * w * 0.44, h * 0.37, -d * 0.18, { castShadow: true });
    addBox(group, 0.05, h * 0.74, 0.08, m.gold, sx * w * 0.44, h * 0.37, d * 0.1);
    // potted plant inside
    addCyl(group, 0.13, 0.16, 0.3, m.gold, sx * (w * 0.34), 0.15, d * 0.18, { seg: 16, castShadow: false });
    addFlowerCluster(group, [sx * (w * 0.34), 0.62, d * 0.18], 0.25, m, sx > 0 ? 741 : 742, 0.9);
  }
  // Reception counter
  addBox(group, w * 0.5, 0.94, 0.5, m.marble, 0, 0.47, d * 0.2, { castShadow: true });
  addBox(group, w * 0.5, 0.96, 0.04, m.goldSoft, 0, 0.48, d * 0.2 + 0.26, { castShadow: false });
  addBox(group, 0.42, 0.015, 0.28, m.metal, -w * 0.12, 0.95, d * 0.2, { castShadow: false });
  addBox(group, 0.38, 0.22, 0.015, m.black, -w * 0.12, 1.06, d * 0.2 - 0.12, { rx: 0.2, castShadow: false });
  addBox(group, 0.34, 0.18, 0.01, m.screenGlow, -w * 0.12, 1.06, d * 0.2 - 0.11, { rx: 0.2, castShadow: false });
  for (let i = 0; i < 3; i++) {
    addCyl(group, 0.09, 0.09, 0.025, m.ceramic, w * 0.12, 0.955 + i * 0.028, d * 0.2, { seg: 16, castShadow: false });
  }
  return group;
}

function buildLineArraySpeaker(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(2.4, Math.min(5.2, o.heightM ?? 4.2));
  const baseW = Math.max(0.7, Math.min(o.width, 1.25));
  addBox(group, baseW * 0.95, 0.55, baseW * 0.8, m.black, 0, 0.28, 0, { castShadow: true });
  addBox(group, baseW * 0.78, 0.8, baseW * 0.62, m.black, 0, 0.96, 0, { castShadow: true });
  addBox(group, 0.08, h - 1.2, 0.08, m.metal, 0, 1.2 + (h - 1.2) / 2, 0, { castShadow: false });
  for (let i = 0; i < 5; i++) {
    const yy = h - 0.32 - i * 0.27;
    addBox(group, baseW * 0.95, 0.22, baseW * 0.54, m.black, 0, yy, 0.12 + i * 0.04, {
      rx: 0.07 + i * 0.03,
      castShadow: false,
    });
    addBox(group, baseW * 0.8, 0.03, 0.02, m.metal, 0, yy, 0.43 + i * 0.04, { castShadow: false });
    addCyl(group, 0.055, 0.055, 0.006, m.gold, baseW * 0.28, yy, 0.44 + i * 0.04, {
      rx: Math.PI / 2,
      seg: 10,
      castShadow: false,
    });
  }
  return group;
}

function buildBarricade(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(1.0, o.width);
  const d = Math.min(0.6, Math.max(0.18, o.depth));
  const h = Math.max(0.9, Math.min(1.4, o.heightM ?? 1.15));
  for (const sx of [-1, 1]) {
    const px = sx * (w / 2 - 0.08);
    addBox(group, 0.06, h * 0.95, 0.06, m.metal, px, h * 0.475, 0, { castShadow: false });
    addBox(group, 0.16, 0.05, d * 1.7, m.metal, px, 0.025, 0, { castShadow: true });
  }
  addBox(group, w, 0.065, 0.065, m.metal, 0, h, 0, { castShadow: false });
  addBox(group, w, 0.065, 0.065, m.metal, 0, h * 0.58, 0, { castShadow: false });
  addBox(group, w, 0.065, 0.065, m.metal, 0, 0.22, 0, { castShadow: false });
  addBox(group, w * 0.94, h * 0.56, 0.035, m.black, 0, h * 0.54, -0.03, { castShadow: false });
  addBox(group, w * 0.94, 0.07, 0.04, m.goldSoft, 0, h * 0.82, 0.03, { castShadow: false });
  for (let i = 0; i < Math.max(3, Math.round(w / 0.5)); i++) {
    const bx = -w * 0.42 + (i / Math.max(1, Math.max(3, Math.round(w / 0.5)) - 1)) * w * 0.84;
    addBox(group, 0.045, h * 0.5, 0.045, m.metal, bx, h * 0.54, 0.015, { castShadow: false });
  }
  return group;
}

function buildFoodStall(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(1.6, o.width);
  const d = Math.max(0.9, o.depth);
  const h = env.openSky ? Math.min(3.2, Math.max(2.0, o.heightM ?? 2.3)) : Math.max(1.9, Math.min(env.roomHeight - 0.15, o.heightM ?? 2.3));
  // counter + front panel
  addBox(group, w * 0.86, h * 0.44, d * 0.5, m.darkWood, 0, h * 0.22, d * 0.15, { castShadow: true });
  addBox(group, w * 0.88, h * 0.46, 0.06, m.haldiOrange, 0, h * 0.23, d * 0.4, { castShadow: false });
  addBox(group, w * 0.9, 0.06, d * 0.56, m.marble, 0, h * 0.45, d * 0.15, { castShadow: true });
  // posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addCyl(group, 0.035, 0.035, h * 0.9, m.metal, sx * w * 0.39, (h * 0.9) / 2, d * 0.15 + sz * d * 0.32, { seg: 10, castShadow: false });
    }
  }
  // striped canopy
  const stripes = Math.max(4, Math.round(w / 0.35));
  for (let i = 0; i < stripes; i++) {
    const sw = (w * 0.94) / stripes;
    const cx = -w * 0.47 + sw * (i + 0.5);
    addBox(group, sw * 0.96, 0.07, d * 0.9, i % 2 === 0 ? m.maroonFabric : m.ivoryFabric, cx, h * 0.94, d * 0.15, {
      rz: 0.08 * (cx < 0 ? 1 : -1),
      castShadow: true,
    });
  }
  addBox(group, w * 0.95, 0.08, 0.09, m.goldBright, 0, h * 0.9, d * 0.58, { castShadow: false });
  // menu board + counter warmers
  addBox(group, w * 0.36, h * 0.25, 0.05, m.black, 0, h * 0.68, -d * 0.05, { castShadow: false });
  addBox(group, w * 0.31, h * 0.19, 0.02, m.screenGlow, 0, h * 0.68, -d * 0.02, { castShadow: false });
  for (let i = 0; i < 3; i++) {
    addCyl(group, 0.13, 0.15, 0.17, m.metal, -w * 0.24 + i * w * 0.24, h * 0.53, d * 0.12, { seg: 16, castShadow: false });
  }
  return group;
}

function buildRegistrationDesk(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(1.4, o.width);
  const d = Math.max(0.6, o.depth);
  const h = Math.max(0.9, Math.min(1.35, o.heightM ?? 1.0));
  // counter body
  addBox(group, w * 0.9, h * 0.84, d * 0.72, m.darkWood, 0, h * 0.42, 0, { castShadow: true });
  addBox(group, w * 0.92, h * 0.86, 0.05, corporatePanel(), 0, h * 0.43, d * 0.37, { castShadow: false });
  addBox(group, w * 0.94, 0.06, d * 0.8, m.marble, 0, h * 0.86, 0, { castShadow: true });
  addBox(group, w * 0.96, 0.045, d * 0.84, m.goldBright, 0, h * 0.93, 0, { castShadow: false });
  // laptop + visitor screen
  addBox(group, 0.42, 0.015, 0.28, m.metal, -w * 0.14, h * 0.9, 0, { rx: -0.25, castShadow: false });
  addBox(group, 0.38, 0.24, 0.015, m.black, -w * 0.14, h * 1.02, -d * 0.1, { rx: 0.25, castShadow: false });
  addBox(group, 0.34, 0.2, 0.01, m.screenGlow, -w * 0.14, h * 1.02, -d * 0.09, { rx: 0.25, castShadow: false });
  // sign panel + gold poles behind desk
  for (const sx of [-1, 1]) {
    addCyl(group, 0.025, 0.025, h * 1.85, m.gold, sx * w * 0.32, h * 0.92, -d * 0.32, { seg: 10, castShadow: false });
  }
  addBox(group, w * 0.74, h * 0.42, 0.05, m.maroonFabric, 0, h * 1.62, -d * 0.32, { castShadow: false });
  addBox(group, w * 0.68, h * 0.08, 0.02, m.goldBright, 0, h * 1.68, -d * 0.28, { castShadow: false });
  return group;
}

function buildFestivalBanner(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const h = Math.max(1.7, Math.min(4.2, o.heightM ?? 2.8));
  const bw = Math.max(0.55, Math.min(1.3, o.width)) * 0.78;
  addBox(group, 0.55, 0.08, 0.42, m.black, 0, 0.04, 0, { castShadow: false });
  addCyl(group, 0.035, 0.045, h, m.metal, 0, h / 2, 0, { seg: 12, castShadow: false });
  addBox(group, 0.06, 0.06, 0.24, m.goldBright, 0, h - 0.03, 0, { castShadow: false });
  const panelH = h * 0.62;
  const panelY = h * 0.62;
  addBox(group, bw, panelH, 0.035, m.maroonFabric, bw * 0.5 + 0.04, panelY, 0, { castShadow: true });
  addBox(group, bw + 0.05, 0.055, 0.055, m.goldBright, bw * 0.5 + 0.04, panelY + panelH / 2 + 0.03, 0, { castShadow: false });
  addBox(group, bw + 0.05, 0.055, 0.055, m.goldBright, bw * 0.5 + 0.04, panelY - panelH / 2 - 0.03, 0, { castShadow: false });
  addCyl(group, 0.18, 0.18, 0.02, m.goldSoft, bw * 0.5 + 0.04, panelY + panelH * 0.18, 0.03, {
    rx: Math.PI / 2,
    seg: 20,
    castShadow: false,
  });
  addBox(group, bw * 0.62, 0.045, 0.02, m.ivoryFabric, bw * 0.5 + 0.04, panelY - panelH * 0.2, 0.032, { castShadow: false });
  return group;
}

function buildCustomComponent(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const componentId = String(o.metadata?.customComponentId || "");
  const component = componentId ? env.customComponents?.get(componentId) : undefined;
  const parts = component?.spec?.parts || [];
  const W = Math.max(0.05, o.width);
  const D = Math.max(0.05, o.depth);
  const H = Math.max(0.05, o.heightM ?? component?.heightM ?? 1);
  if (!component || parts.length === 0) {
    // Fallback placeholder if a saved plan references a component that was deleted.
    const geo = new THREE.BoxGeometry(W * 0.9, H, D * 0.9);
    const mat = new THREE.MeshStandardMaterial({ color: 0xb08d57, roughness: 0.7, metalness: 0.1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, H / 2, 0);
    mesh.castShadow = true;
    mesh.userData.ownedGeometry = true;
    mesh.userData.ownedMaterial = true;
    group.add(mesh);
    return group;
  }
  const baseW = Math.max(0.05, component.widthM);
  const baseD = Math.max(0.05, component.depthM);
  const baseH = Math.max(0.05, component.heightM);
  const sx = W / baseW;
  const sz = D / baseD;
  const sy = H / baseH;
  for (const part of parts) {
    const sw = Math.max(0.01, Number(part.width) * sx);
    const sh = Math.max(0.01, Number(part.height) * sy);
    const sd = Math.max(0.01, Number(part.depth) * sz);
    const radius = sw / 2;
    let geo: THREE.BufferGeometry;
    if (part.shape === "cylinder") geo = new THREE.CylinderGeometry(radius, radius, sh, 20);
    else if (part.shape === "sphere") {
      geo = new THREE.SphereGeometry(radius, 16, 12);
    } else if (part.shape === "cone") geo = new THREE.ConeGeometry(radius, sh, 20);
    else if (part.shape === "torus") {
      const tube = Math.max(0.012, Math.min(sw, sh, sd) * 0.12);
      geo = new THREE.TorusGeometry(Math.max(tube, radius - tube), tube, 10, 24);
    } else {
      geo = new THREE.BoxGeometry(sw, sh, sd);
    }
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(part.color || "#d6b25e"),
      roughness: Math.max(0.05, Math.min(1, Number(part.roughness ?? 0.65))),
      metalness: Math.max(0, Math.min(1, Number(part.metalness ?? 0))),
      transparent: Number(part.opacity ?? 1) < 0.99,
      opacity: Math.max(0.25, Math.min(1, Number(part.opacity ?? 1))),
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(Number(part.x) * sx, Math.max(0, Number(part.y) * sy), Number(part.z) * sz);
    const rot = part.rotation || [0, 0, 0];
    mesh.rotation.set(
      THREE.MathUtils.degToRad(rot[0] || 0),
      THREE.MathUtils.degToRad(rot[1] || 0),
      THREE.MathUtils.degToRad(rot[2] || 0)
    );
    if (part.shape === "sphere") {
      mesh.scale.set(1, Math.max(0.05, sh / Math.max(0.01, sw)), Math.max(0.05, sd / Math.max(0.01, sw)));
    } else if (part.shape === "torus") {
      mesh.rotation.x += Math.PI / 2;
    } else if (part.shape === "cylinder" && Math.abs(sd - sw) > 0.02) {
      mesh.scale.set(1, 1, sd / Math.max(0.01, sw));
    } else if (part.shape === "cone" && Math.abs(sd - sw) > 0.02) {
      mesh.scale.set(1, 1, sd / Math.max(0.01, sw));
    }
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.userData.ownedGeometry = true;
    mesh.userData.ownedMaterial = true;
    group.add(mesh);
  }
  return group;
}

/* ------------------------------------------------------------------ */
/* Phase 5D: curated CC0 public-domain planning assets                 */
/* ------------------------------------------------------------------ */

function buildCc0ChiavariChair(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.35, o.width);
  const d = Math.max(0.35, o.depth);
  const h = Math.max(0.7, o.heightM ?? 0.95);
  const seatH = h * 0.48;
  const backH = h - seatH;
  const leg = Math.max(0.028, Math.min(w, d) * 0.065);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, leg, seatH, leg, m.gold, sx * w * 0.38, seatH / 2, sz * d * 0.36, { castShadow: true });
    }
  }
  addBox(group, w * 0.86, leg * 1.2, leg * 1.2, m.gold, 0, seatH, d * 0.36);
  addBox(group, w * 0.86, leg * 1.2, leg * 1.2, m.gold, 0, seatH, -d * 0.36);
  addBox(group, leg * 1.2, leg * 1.2, d * 0.72, m.gold, w * 0.38, seatH, 0);
  addBox(group, leg * 1.2, leg * 1.2, d * 0.72, m.gold, -w * 0.38, seatH, 0);
  addBox(group, w * 0.76, h * 0.045, d * 0.68, m.ivoryFabric, 0, seatH + h * 0.03, 0, { castShadow: true });
  for (const sx of [-1, 1]) {
    addBox(group, leg, backH, leg, m.gold, sx * w * 0.38, seatH + backH / 2, d * 0.36, { castShadow: true });
    addSphere(group, leg * 0.75, m.gold, sx * w * 0.38, seatH + backH, d * 0.36);
  }
  addBox(group, w * 0.8, leg * 1.15, leg * 1.15, m.gold, 0, h - leg * 0.6, d * 0.36);
  addBox(group, w * 0.76, leg * 1.1, leg * 1.1, m.gold, 0, seatH + backH * 0.62, d * 0.36);
  for (const t of [-0.24, 0, 0.24]) {
    addBox(group, leg, backH * 0.58, leg, m.gold, t * w, seatH + backH * 0.79, d * 0.36);
  }
  addBox(group, w * 0.58, backH * 0.3, h * 0.03, m.ivoryFabric, 0, seatH + backH * 0.66, d * 0.36 - h * 0.035, {
    castShadow: false,
  });
  return group;
}

function buildCc0LoungeOttoman(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.45, o.width);
  const d = Math.max(0.45, o.depth);
  const h = Math.max(0.35, o.heightM ?? 0.45);
  const r = Math.min(w, d) * 0.46;
  const baseH = Math.max(0.06, h * 0.16);
  const cushionH = Math.max(0.2, h - baseH);
  addCyl(group, r * 0.88, r * 0.92, baseH, m.gold, 0, baseH / 2, 0, { seg: 28, castShadow: true });
  addTorus(group, r * 0.9, Math.max(0.02, baseH * 0.24), m.goldBright, 0, baseH, 0, {
    rx: Math.PI / 2,
    castShadow: false,
  });
  addCyl(group, r, r * 0.98, cushionH * 0.62, m.blushFabric, 0, baseH + cushionH * 0.31, 0, {
    seg: 32,
    castShadow: true,
  });
  addCyl(group, r * 0.95, r, cushionH * 0.38, m.blushFabric, 0, baseH + cushionH * 0.81, 0, {
    seg: 32,
    castShadow: true,
  });
  addTorus(group, r * 0.97, 0.018, m.goldBright, 0, baseH + cushionH * 0.56, 0, {
    rx: Math.PI / 2,
    tubular: 36,
  });
  addSphere(group, r * 0.075, m.goldBright, 0, h - r * 0.02, 0);
  return group;
}

function buildCc0PlanterBox(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.6, o.width);
  const d = Math.max(0.3, o.depth);
  const h = Math.max(0.5, o.heightM ?? 0.95);
  const boxH = h * 0.52;
  addBox(group, w, boxH, d, m.darkWood, 0, boxH / 2, 0, { castShadow: true });
  addBox(group, w + 0.03, 0.045, d + 0.03, m.gold, 0, boxH - 0.022, 0);
  addBox(group, w + 0.02, 0.04, d + 0.02, m.gold, 0, boxH * 0.18, 0);
  addBox(group, w * 0.72, boxH * 0.36, 0.015, m.goldSoft, 0, boxH * 0.55, d / 2 + 0.01, { castShadow: false });
  addBox(group, w * 0.9, 0.04, d * 0.86, m.darkWood, 0, boxH + 0.01, 0, { castShadow: false });
  const rnd = seeded(301);
  const hedgeH = h - boxH;
  const rad = Math.min(d * 0.4, hedgeH * 0.5);
  const count = Math.max(4, Math.round(w / Math.max(0.24, rad * 1.35)));
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = -w * 0.38 + t * w * 0.76;
    const jitter = (rnd() - 0.5) * d * 0.16;
    addSphere(group, rad * (0.9 + rnd() * 0.14), i % 3 === 0 ? m.leafDeep : m.hedge, x, boxH + hedgeH * 0.55, jitter, {
      ws: 12,
      hs: 10,
    });
  }
  addFlowerCluster(group, [-w * 0.28, boxH + hedgeH * 0.86, 0], Math.min(0.2, d * 0.3), m, 302, 0.65);
  addFlowerCluster(group, [w * 0.3, boxH + hedgeH * 0.82, 0], Math.min(0.18, d * 0.28), m, 303, 0.55);
  return group;
}

function buildCc0Pergola(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(2, o.width);
  const d = Math.max(2, o.depth);
  const h = Math.max(2.2, o.heightM ?? 3.2);
  const post = Math.max(0.1, Math.min(w, d) * 0.045);
  const beam = post * 0.8;
  const px = w / 2 - post;
  const pz = d / 2 - post;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, post, h, post, m.wood, sx * px, h / 2, sz * pz, { castShadow: true });
      addBox(group, post * 1.35, 0.08, post * 1.35, m.stone, sx * px, 0.04, sz * pz, { castShadow: false });
    }
  }
  for (const sz of [-1, 1]) {
    addBox(group, w, beam, beam, m.darkWood, 0, h - beam / 2, sz * pz, { castShadow: true });
  }
  for (const sx of [-1, 1]) {
    addBox(group, beam, beam, d, m.darkWood, sx * px, h - beam / 2, 0, { castShadow: true });
  }
  const slatCount = Math.max(5, Math.round(w / 0.42));
  for (let i = 0; i < slatCount; i++) {
    const x = -w / 2 + (i + 0.5) * (w / slatCount);
    addBox(group, 0.045, 0.05, d, m.wood, x, h - beam - 0.03, 0, { castShadow: false });
  }
  addBox(group, w * 0.86, 0.03, d * 0.86, m.ivoryFabric, 0, h - beam - 0.09, 0, { castShadow: false });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * w * 0.26;
      const lz = sz * d * 0.26;
      addCyl(group, 0.012, 0.012, 0.25, m.gold, lx, h - beam - 0.25, lz, { seg: 8, castShadow: false });
      addSphere(group, 0.075, m.candle, lx, h - beam - 0.46, lz, { ws: 12, hs: 10, castShadow: false });
      addCyl(group, 0.035, 0.045, 0.03, m.goldBright, lx, h - beam - 0.38, lz, { seg: 12, castShadow: false });
    }
  }
  return group;
}

function buildCc0TotemLamp(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.25, o.width);
  const d = Math.max(0.25, o.depth);
  const h = Math.max(1.1, o.heightM ?? 1.8);
  const r = Math.min(w, d) * 0.44;
  const baseH = Math.max(0.08, h * 0.08);
  addCyl(group, r * 1.02, r * 1.08, baseH, m.metal, 0, baseH / 2, 0, { seg: 24, castShadow: true });
  const glowH = Math.max(0.3, h - baseH * 2);
  addCyl(group, r * 0.86, r * 0.9, glowH, m.lineGlowWarm, 0, baseH + glowH / 2, 0, {
    seg: 24,
    castShadow: false,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addBox(group, 0.022, glowH - 0.04, 0.022, m.gold, Math.cos(a) * r * 0.9, baseH + glowH / 2, Math.sin(a) * r * 0.9, {
      castShadow: false,
    });
  }
  addTorus(group, r * 0.92, 0.022, m.goldBright, 0, baseH, 0, { rx: Math.PI / 2, tubular: 30 });
  addTorus(group, r * 0.92, 0.022, m.goldBright, 0, baseH + glowH, 0, { rx: Math.PI / 2, tubular: 30 });
  addCyl(group, r * 0.98, r * 0.9, baseH * 0.75, m.metal, 0, h - baseH * 0.375, 0, { seg: 24, castShadow: true });
  addCyl(group, r * 1.04, r * 1.04, baseH * 0.35, m.gold, 0, h - baseH * 0.17, 0, { seg: 26, castShadow: false });
  return group;
}

function buildCc0DessertCart(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(1, o.width);
  const d = Math.max(0.5, o.depth);
  const h = Math.max(1.3, o.heightM ?? 1.8);
  const wheelR = Math.min(d * 0.24, h * 0.16);
  const bodyBottom = wheelR * 1.9;
  const bodyH = Math.max(0.35, Math.min(h * 0.42, h - bodyBottom - 0.5));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wx = sx * w * 0.32;
      const wz = sz * (d * 0.5 - 0.05);
      addTorus(group, wheelR, Math.max(0.02, wheelR * 0.24), m.gold, wx, wheelR, wz, { tubular: 28, castShadow: true });
      addCyl(group, wheelR * 0.26, wheelR * 0.26, 0.06, m.goldBright, wx, wheelR, wz, {
        rx: Math.PI / 2,
        seg: 16,
        castShadow: false,
      });
      addBox(group, wheelR * 1.6, 0.018, 0.018, m.gold, wx, wheelR, wz + sz * 0.015, { castShadow: false });
    }
  }
  addBox(group, w, bodyH, d, m.ivoryFabric, 0, bodyBottom + bodyH / 2, 0, { castShadow: true });
  addBox(group, w + 0.06, 0.06, d + 0.06, m.marble, 0, bodyBottom + bodyH + 0.03, 0, {
    castShadow: true,
    receiveShadow: true,
  });
  addBox(group, w * 0.82, bodyH * 0.6, 0.025, m.goldSoft, 0, bodyBottom + bodyH * 0.52, d / 2 + 0.015, {
    castShadow: false,
  });
  for (const frac of [0.2, 0.85]) {
    addBox(group, w * 0.86, 0.04, 0.04, m.gold, 0, bodyBottom + bodyH * frac, d / 2 + 0.02, { castShadow: false });
  }
  const deckY = bodyBottom + bodyH + 0.06;
  const postH = Math.max(0.35, h - deckY - 0.07);
  const canopyY = deckY + postH;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox(group, 0.035, postH, 0.035, m.gold, sx * w * 0.42, deckY + postH / 2, sz * d * 0.38, {
        castShadow: false,
      });
    }
  }
  addBox(group, w * 0.92, 0.06, d * 0.86, m.wood, 0, canopyY - 0.03, 0, { castShadow: true });
  addBox(group, w * 0.96, 0.035, d * 0.9, m.gold, 0, canopyY, 0, { castShadow: false });
  addBox(group, w * 0.8, 0.04, d * 0.8, m.ivoryFabric, 0, canopyY - 0.082, 0, { castShadow: false });
  for (const tx of [-w * 0.22, w * 0.22]) {
    addCyl(group, d * 0.26, d * 0.26, 0.025, m.marble, tx, deckY + 0.012, 0, { seg: 24, castShadow: false });
    for (let k = 0; k < 3; k++) {
      addSphere(group, 0.045, k % 2 ? m.flowerBlush : m.ceramic, tx + (k - 1) * d * 0.16, deckY + 0.06, k % 2 ? 0.05 : -0.04, {
        ws: 10,
        hs: 8,
        castShadow: false,
      });
    }
  }
  return group;
}

function buildCc0BarrelBar(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.5, o.width);
  const d = Math.max(0.5, o.depth);
  const h = Math.max(0.85, o.heightM ?? 1.05);
  const r = Math.min(w, d) * 0.45;
  const bodyH = h * 0.72;
  addCyl(group, r * 0.82, r, bodyH * 0.5, m.wood, 0, bodyH * 0.25, 0, { seg: 28, castShadow: true });
  addCyl(group, r, r * 0.82, bodyH * 0.5, m.wood, 0, bodyH * 0.75, 0, { seg: 28, castShadow: true });
  for (const [frac, hr] of [
    [0.14, 0.9],
    [0.5, 1.0],
    [0.86, 0.9],
  ] as Array<[number, number]>) {
    addTorus(group, r * hr + 0.012, 0.022, m.metal, 0, bodyH * frac, 0, { rx: Math.PI / 2, tubular: 32 });
  }
  addCyl(group, r * 0.94, r * 0.94, 0.055, m.marble, 0, bodyH + 0.0275, 0, { seg: 32, castShadow: true });
  addTorus(group, r * 0.9, 0.018, m.gold, 0, bodyH + 0.062, 0, { rx: Math.PI / 2, tubular: 32 });
  const topY = bodyH + 0.055;
  const bottleH = h - topY;
  if (bottleH > 0.12) {
    addCyl(group, 0.035, 0.04, bottleH * 0.72, m.glass, -r * 0.28, topY + bottleH * 0.36, 0.05, { seg: 12, castShadow: false });
    addCyl(group, 0.014, 0.02, bottleH * 0.28, m.glass, -r * 0.28, topY + bottleH * 0.86, 0.05, { seg: 10, castShadow: false });
    addCyl(group, 0.032, 0.038, bottleH * 0.62, m.glassDark, r * 0.12, topY + bottleH * 0.31, -r * 0.18, { seg: 12, castShadow: false });
    addCyl(group, 0.013, 0.018, bottleH * 0.26, m.glassDark, r * 0.12, topY + bottleH * 0.75, -r * 0.18, { seg: 10, castShadow: false });
    addCyl(group, 0.05, 0.045, bottleH * 0.28, m.glass, r * 0.34, topY + bottleH * 0.14, r * 0.22, { seg: 14, castShadow: false });
  }
  return group;
}

function buildCc0ArchBackdrop(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(1.8, o.width);
  const d = Math.max(0.3, o.depth);
  const h = Math.max(2, o.heightM ?? 2.8);
  const radius = w * 0.34;
  const colW = Math.max(0.07, w * 0.06);
  const archBaseY = Math.max(h * 0.45, h - radius - 0.04);
  const panelD = Math.max(0.05, d * 0.3);
  addBox(group, radius * 2, archBaseY, panelD, m.ivory, 0, archBaseY / 2, 0, { castShadow: true });
  for (const t of [-0.25, 0, 0.25]) {
    addBox(group, 0.025, archBaseY * 0.86, 0.02, m.goldSoft, t * radius * 2, archBaseY * 0.5, panelD / 2 + 0.01, {
      castShadow: false,
    });
  }
  for (const sx of [-1, 1]) {
    addBox(group, colW, archBaseY, colW, m.gold, sx * radius, archBaseY / 2, 0, { castShadow: true });
    addBox(group, colW * 1.6, h * 0.045, colW * 1.6, m.marble, sx * radius, h * 0.0225, 0);
    addBox(group, colW * 1.35, h * 0.03, colW * 1.35, m.goldBright, sx * radius, h * 0.06, 0);
    addBox(group, colW * 1.35, h * 0.025, colW * 1.35, m.goldBright, sx * radius, archBaseY - h * 0.012, 0);
  }
  addTorus(group, radius, colW * 0.55, m.gold, 0, archBaseY, 0, {
    arc: Math.PI,
    radial: 10,
    tubular: 40,
    castShadow: true,
  });
  addTorus(group, radius * 0.82, colW * 0.28, m.goldSoft, 0, archBaseY, 0, { arc: Math.PI, radial: 8, tubular: 36 });
  addSphere(group, colW * 0.5, m.goldBright, 0, archBaseY + radius + colW * 0.2, 0);
  addFlowerCluster(group, [-radius * 0.92, archBaseY - 0.02, panelD / 2 + 0.1], Math.min(0.22, w * 0.07), m, 321, 0.9);
  addFlowerCluster(group, [radius * 0.92, archBaseY - 0.02, panelD / 2 + 0.1], Math.min(0.22, w * 0.07), m, 322, 0.9);
  return group;
}

/* ------------------------------------------------------------------ */
/* Staging & rigging (original parametric pieces, planning only)       */
/* Reference: docs/STUDIO_3D_TRUSS_REFERENCE.md                        */
/* ------------------------------------------------------------------ */

const TRUSS_290 = 0.29;
const STAGING_BASE_TOP = 0.1;

function unitRod(radius: number, length: number, a: THREE.Vector3, b: THREE.Vector3): THREE.Matrix4 {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length() || length);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = a.clone().addScaledVector(dir, 0.5);
  const m = new THREE.Matrix4();
  m.compose(mid, q, new THREE.Vector3(radius, len, radius));
  return m;
}

/**
 * Merged box-truss geometry: 4 chords + zig-zag lacing on all four faces.
 * Local X is the span, cross-section is centred on the local origin.
 */
function buildBoxTrussGeometry(
  length: number,
  cross: { y: number; z: number },
  opts: { bay?: number; chordRadius?: number; braceRadius?: number } = {}
): { chords: THREE.BufferGeometry; braces: THREE.BufferGeometry; connectors: THREE.BufferGeometry | null } {
  const L = Math.max(0.2, length);
  const sy = Math.max(0.08, cross.y);
  const sz = Math.max(0.08, cross.z);
  const chordR = opts.chordRadius ?? Math.max(0.008, Math.min(sy, sz) * 0.087);
  const braceR = opts.braceRadius ?? Math.max(0.004, Math.min(sy, sz) * 0.042);
  const hy = sy / 2 - chordR;
  const hz = sz / 2 - chordR;
  const unitCyl = cylGeo(1, 1, 1, 8);
  const unitBox = boxGeo(1, 1, 1);
  const chordParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const braceParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const connectorParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const corners: Array<[number, number]> = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  for (const [sySign, szSign] of corners) {
    const y = sySign * hy;
    const z = szSign * hz;
    chordParts.push({
      geo: unitCyl,
      matrix: unitRod(chordR, L, new THREE.Vector3(-L / 2, y, z), new THREE.Vector3(L / 2, y, z)),
    });
  }
  const bays = Math.max(1, Math.round(L / (opts.bay ?? Math.max(0.3, Math.min(sy, sz) * 1.7))));
  const bayLen = L / bays;
  const faces: Array<(x: number, side: number) => THREE.Vector3> = [
    (x, s) => new THREE.Vector3(x, hy, s * hz), // top face (varies z)
    (x, s) => new THREE.Vector3(x, -hy, s * hz), // bottom face (varies z)
    (x, s) => new THREE.Vector3(x, s * hy, hz), // front face (varies y)
    (x, s) => new THREE.Vector3(x, s * hy, -hz), // back face (varies y)
  ];
  for (const face of faces) {
    for (let i = 0; i < bays; i++) {
      const x0 = -L / 2 + i * bayLen;
      const x1 = x0 + bayLen;
      const flip = i % 2 === 0;
      const a = face(x0, flip ? -1 : 1);
      const b = face(x1, flip ? 1 : -1);
      braceParts.push({ geo: unitCyl, matrix: unitRod(braceR, 0, a, b) });
    }
  }
  for (const end of [-1, 1]) {
    // Connector tabs sit just inside the chord ends so the span stays within its planned length.
    const x = end * (L / 2 - 0.03);
    for (const [sySign, szSign] of corners) {
      const block = Math.max(0.035, chordR * 2.1);
      connectorParts.push({
        geo: unitBox,
        matrix: xform([x, sySign * hy, szSign * hz], [0.06, block, block]),
      });
    }
  }
  const chords = mergeTransformed(chordParts) as THREE.BufferGeometry;
  const braces = mergeTransformed(braceParts) as THREE.BufferGeometry;
  const connectors = mergeTransformed(connectorParts);
  return { chords, braces, connectors };
}

function createBoxTrussSpan(
  length: number,
  cross: { y: number; z: number },
  env: BuilderEnv,
  mats: { chord?: THREE.Material; brace?: THREE.Material; connector?: THREE.Material; castShadow?: boolean } = {}
): THREE.Group {
  const group = new THREE.Group();
  const geo = buildBoxTrussGeometry(length, cross);
  const chordMesh = owned(new THREE.Mesh(geo.chords, mats.chord ?? env.materials.silver));
  chordMesh.castShadow = mats.castShadow ?? true;
  group.add(chordMesh);
  const braceMesh = owned(new THREE.Mesh(geo.braces, mats.brace ?? env.materials.metal));
  braceMesh.castShadow = false;
  group.add(braceMesh);
  if (geo.connectors) {
    const connectorMesh = owned(new THREE.Mesh(geo.connectors, mats.connector ?? env.materials.metal));
    connectorMesh.castShadow = false;
    group.add(connectorMesh);
  }
  return group;
}

function placeBoxTrussSpan(
  parent: THREE.Object3D,
  length: number,
  cross: { y: number; z: number },
  axis: "x" | "y" | "z",
  center: [number, number, number],
  env: BuilderEnv,
  mats?: { chord?: THREE.Material; brace?: THREE.Material; connector?: THREE.Material; castShadow?: boolean }
): THREE.Group {
  const span = createBoxTrussSpan(length, cross, env, mats);
  if (axis === "y") span.rotation.z = Math.PI / 2;
  else if (axis === "z") span.rotation.y = Math.PI / 2;
  span.position.set(center[0], center[1], center[2]);
  parent.add(span);
  return span;
}

/** Steel base plate, collar and outrigger pads for ground-support truss legs/towers. */
function addTrussBasePlate(
  parent: THREE.Object3D,
  x: number,
  z: number,
  footX: number,
  footZ: number,
  env: BuilderEnv
): void {
  const m = env.materials;
  addBox(parent, 0.44, 0.04, 0.44, m.black, x, 0.02, z, { castShadow: true, receiveShadow: true });
  addBox(parent, 0.5, 0.02, 0.5, m.metal, x, 0.05, z, { castShadow: true });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addCyl(parent, 0.018, 0.018, 0.022, m.silver, x + sx * 0.17, 0.07, z + sz * 0.17, { seg: 8, castShadow: false });
    }
  }
  // base collar that the truss leg slots into
  addBox(parent, 0.33, 0.055, 0.33, m.metal, x, 0.085, z, { castShadow: false });

  const armLenZ = footZ / 2 - 0.27;
  if (armLenZ > 0.02) {
    for (const sz of [-1, 1]) {
      addCyl(parent, 0.022, 0.022, armLenZ, m.metal, x, 0.055, z + sz * (0.25 + armLenZ / 2), {
        rx: Math.PI / 2,
        seg: 8,
        castShadow: false,
      });
      addBox(parent, 0.16, 0.035, 0.16, m.black, x, 0.0175, z + sz * (footZ / 2 - 0.08), {
        castShadow: false,
        receiveShadow: true,
      });
    }
  }
  const armLenX = footX / 2 - 0.27;
  if (armLenX > 0.02) {
    for (const sx of [-1, 1]) {
      addCyl(parent, 0.022, 0.022, armLenX, m.metal, x + sx * (0.25 + armLenX / 2), 0.055, z, {
        rz: Math.PI / 2,
        seg: 8,
        castShadow: false,
      });
      addBox(parent, 0.16, 0.035, 0.16, m.black, x + sx * (footX / 2 - 0.08), 0.0175, z, {
        castShadow: false,
        receiveShadow: true,
      });
    }
  }
}

function buildStagingBoxTruss(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const length = Math.max(0.4, Math.min(8, o.width || 2));
  const crossY = Math.max(0.12, Math.min(1.2, o.heightM ?? TRUSS_290));
  const crossZ = Math.max(0.12, Math.min(1.2, o.depth || TRUSS_290));
  const span = createBoxTrussSpan(length, { y: crossY, z: crossZ }, env, {
    chord: env.materials.silver,
    brace: env.materials.metal,
    connector: env.materials.metal,
  });
  span.position.set(0, crossY / 2, 0);
  group.add(span);
  return group;
}

function buildStagingTrussGoalpost(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(2.0, Math.min(12, o.width || 6));
  const h = Math.max(2.2, Math.min(9, o.heightM ?? 4.2));
  const d = Math.max(0.5, Math.min(2.4, o.depth || 0.8));
  const size = TRUSS_290;
  // Inset legs so the 0.5m base plates stay inside the planned footprint width.
  const legX = w / 2 - 0.25;
  const beamBottom = h - size;
  const legLen = Math.max(0.6, beamBottom - STAGING_BASE_TOP);
  for (const sx of [-1, 1]) {
    addTrussBasePlate(group, sx * legX, 0, 0, d, env);
    placeBoxTrussSpan(group, legLen, { y: size, z: size }, "y", [sx * legX, STAGING_BASE_TOP + legLen / 2, 0], env);
  }
  placeBoxTrussSpan(group, w, { y: size, z: size }, "x", [0, beamBottom + size / 2, 0], env);
  for (const sx of [-1, 1]) {
    addBox(group, size + 0.02, size + 0.02, size + 0.02, m.metal, sx * legX, beamBottom + size / 2 - 0.01, 0, {
      castShadow: true,
    });
  }
  return group;
}

function buildStagingTrussTowerPar(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(1.0, Math.min(8, o.width || 2.4));
  const h = Math.max(2.4, Math.min(9, o.heightM ?? 4.5));
  const d = Math.max(0.6, Math.min(3.0, o.depth || 1.2));
  const size = TRUSS_290;
  const barBottom = h - size;
  const towerLen = Math.max(1.2, barBottom - STAGING_BASE_TOP);
  addTrussBasePlate(group, 0, 0, Math.min(w, d), d, env);
  placeBoxTrussSpan(group, towerLen, { y: size, z: size }, "y", [0, STAGING_BASE_TOP + towerLen / 2, 0], env);
  placeBoxTrussSpan(group, w, { y: size, z: size }, "x", [0, barBottom + size / 2, 0], env);
  addBox(group, size + 0.04, size + 0.04, size + 0.04, m.metal, 0, h - (size + 0.04) / 2, 0, {
    castShadow: true,
  });

  // Par cans clamped along the top light bar, aimed down/forward at the audience.
  const count = Math.max(1, Math.min(6, Math.floor(w / 0.55)));
  const spread = Math.max(0, w - 0.55);
  const beamColors = [0xffd29a, 0xff9fbe, 0xbcd4ff, 0xffe2b0];
  for (let i = 0; i < count; i++) {
    const fx = count === 1 ? 0 : -spread / 2 + (i / (count - 1)) * spread;
    const fy = barBottom - 0.12;
    // clamp + yoke
    addBox(group, 0.05, 0.12, 0.06, m.black, fx, barBottom - 0.035, 0.12, { castShadow: false });
    addBox(group, 0.34, 0.03, 0.04, m.metal, fx, fy - 0.02, 0.03, { castShadow: false });
    for (const sx of [-1, 1]) {
      addBox(group, 0.025, 0.17, 0.04, m.metal, fx + sx * 0.16, fy - 0.085, 0.03, { castShadow: false });
    }
    const can = new THREE.Group();
    can.position.set(fx, fy - 0.13, 0.08);
    can.rotation.x = 0.5;
    addCyl(can, 0.105, 0.09, 0.22, m.black, 0, 0, 0, { rx: Math.PI / 2, seg: 16, castShadow: false });
    addCyl(can, 0.09, 0.09, 0.02, m.candle, 0, 0, 0.115, { rx: Math.PI / 2, seg: 16, castShadow: false });
    addCyl(can, 0.06, 0.06, 0.05, m.metal, 0, 0, -0.12, { rx: Math.PI / 2, seg: 12, castShadow: false });
    group.add(can);
    addSweepBeam(group, beamColors[i % beamColors.length], 0.5, 2.6, fx, fy - 0.14, 0.2, {
      baseX: -0.38,
      baseZ: 0,
      swingX: 0.06,
      swingZ: 0.1,
      speed: 0.45 + i * 0.05,
      phase: i * 1.4,
      opacity: 0.055,
    });
  }
  // power drop cable hint down the tower
  addBox(group, 0.03, Math.max(0.4, towerLen * 0.45), 0.03, m.black, size / 2 + 0.035, STAGING_BASE_TOP + towerLen * 0.32, 0.06, {
    castShadow: false,
  });
  return group;
}

function buildStagingStageDeck(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.6, Math.min(8, o.width || 2));
  const d = Math.max(0.6, Math.min(8, o.depth || 1));
  const h = Math.max(0.12, Math.min(2.4, o.heightM ?? 0.4));
  const deckT = 0.055;
  const frameT = 0.085;
  const topY = h;
  const edge = 0.045;
  // black anti-slip deck top
  addBox(group, w, deckT, d, m.black, 0, topY - deckT / 2, 0, { castShadow: true, receiveShadow: true });
  // aluminium perimeter edge extrusion (sits just under the deck top)
  addBox(group, w, 0.08, edge, m.metal, 0, topY - 0.045, d / 2 - edge / 2, { castShadow: false });
  addBox(group, w, 0.08, edge, m.metal, 0, topY - 0.045, -d / 2 + edge / 2, { castShadow: false });
  addBox(group, edge, 0.08, d - edge * 2, m.metal, w / 2 - edge / 2, topY - 0.045, 0, { castShadow: false });
  addBox(group, edge, 0.08, d - edge * 2, m.metal, -w / 2 + edge / 2, topY - 0.045, 0, { castShadow: false });
  // subtle raised anti-slip grooves merged into one mesh
  const stripCount = Math.max(2, Math.min(18, Math.round(w / 0.14)));
  const stripParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  for (let i = 1; i < stripCount; i++) {
    const x = -w / 2 + (i / stripCount) * w;
    stripParts.push({
      geo: boxGeo(1, 1, 1),
      matrix: xform([x, topY + 0.0015, 0], [0.014, 0.003, Math.max(0.1, d - edge * 2 - 0.08)]),
    });
  }
  const strips = mergeTransformed(stripParts);
  if (strips) {
    const stripMesh = owned(new THREE.Mesh(strips, m.glassDark));
    stripMesh.castShadow = false;
    group.add(stripMesh);
  }
  // sub-frame
  const frameY = topY - deckT - frameT / 2;
  const frameInset = 0.06;
  addBox(group, w - frameInset * 2, frameT, 0.06, m.metal, 0, frameY, d / 2 - frameInset, { castShadow: false });
  addBox(group, w - frameInset * 2, frameT, 0.06, m.metal, 0, frameY, -d / 2 + frameInset, { castShadow: false });
  addBox(group, 0.06, frameT, d - frameInset * 2, m.metal, w / 2 - frameInset, frameY, 0, { castShadow: false });
  addBox(group, 0.06, frameT, d - frameInset * 2, m.metal, -w / 2 + frameInset, frameY, 0, { castShadow: false });
  const crossCount = Math.max(1, Math.round(w / 1.0));
  for (let i = 1; i < crossCount; i++) {
    const x = -w / 2 + (i / crossCount) * w;
    addBox(group, 0.05, frameT * 0.75, d - frameInset * 2, m.metal, x, frameY + 0.005, 0, { castShadow: false });
  }
  // telescopic legs (more legs on larger decks)
  const legH = Math.max(0.06, topY - deckT - frameT);
  const legXs = w > 2.4 ? [-w / 2 + 0.12, 0, w / 2 - 0.12] : [-w / 2 + 0.12, w / 2 - 0.12];
  const legZs = d > 1.6 ? [-d / 2 + 0.12, 0, d / 2 - 0.12] : [-d / 2 + 0.12, d / 2 - 0.12];
  for (const lx of legXs) {
    for (const lz of legZs) {
      addBox(group, 0.13, 0.018, 0.13, m.black, lx, 0.009, lz, { castShadow: false, receiveShadow: true });
      const lowerH = legH * 0.48;
      addBox(group, 0.04, lowerH, 0.04, m.silver, lx, 0.018 + lowerH / 2, lz, { castShadow: false });
      const upperH = legH * 0.56;
      addBox(group, 0.058, upperH, 0.058, m.metal, lx, topY - deckT - frameT - upperH / 2 + 0.01, lz, {
        castShadow: false,
      });
      addBox(group, 0.078, 0.04, 0.078, m.silver, lx, 0.018 + lowerH - 0.02, lz, { castShadow: false });
    }
  }
  return group;
}

function buildStagingStageSteps(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.6, Math.min(4, o.width || 1.2));
  const d = Math.max(0.5, Math.min(3, o.depth || 0.9));
  const h = Math.max(0.2, Math.min(2.4, o.heightM ?? 0.6));
  const steps = Math.max(1, Math.min(10, Math.round(h / 0.18)));
  const riser = h / steps;
  const tread = d / steps;
  // aluminium side stringers rising toward -Z (stage side), kept inside the planned box
  const slope = Math.atan2(h, d);
  const stringerT = 0.08;
  const stringerLen = Math.max(0.2, (h - stringerT * Math.cos(slope)) / Math.max(0.05, Math.sin(slope)));
  for (const sx of [-1, 1]) {
    addBox(group, 0.04, stringerT, stringerLen, m.metal, sx * (w / 2 - 0.025), h / 2, 0, {
      rx: slope,
      castShadow: true,
    });
  }
  for (let i = 0; i < steps; i++) {
    const top = riser * (i + 1);
    const prev = riser * i;
    const zFront = d / 2 - tread * i;
    const zc = zFront - tread / 2;
    // anti-slip tread
    addBox(group, w - 0.07, 0.045, tread, m.black, 0, top - 0.0225, zc, { castShadow: true, receiveShadow: true });
    // aluminium nosing strip flush with the front edge of the tread
    addBox(group, w - 0.07, 0.05, 0.03, m.silver, 0, top - 0.025, zFront - 0.015, { castShadow: false });
    // closed riser panel between steps
    const riserH = Math.max(0.03, riser - 0.045);
    addBox(group, w - 0.09, riserH, 0.025, m.black, 0, prev + riserH / 2, zFront - 0.02, { castShadow: false });
    // support bracket under tread
    addBox(group, w - 0.09, 0.03, 0.04, m.metal, 0, top - 0.065, zc, { castShadow: false });
  }
  // base feet under both stringers
  for (const sx of [-1, 1]) {
    addBox(group, 0.07, 0.025, 0.14, m.black, sx * (w / 2 - 0.04), 0.0125, d / 2 - 0.07, {
      castShadow: false,
      receiveShadow: true,
    });
    addBox(group, 0.07, 0.025, 0.14, m.black, sx * (w / 2 - 0.04), 0.0125, -d / 2 + 0.07, {
      castShadow: false,
      receiveShadow: true,
    });
  }
  return group;
}

function buildStagingTrussLedWall(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(2.0, Math.min(12, o.width || 4));
  const h = Math.max(2.0, Math.min(8, o.heightM ?? 2.8));
  const d = Math.max(0.5, Math.min(2.4, o.depth || 0.7));
  const size = TRUSS_290;
  const beamBottom = h - size;
  // Legs inset so base plates stay inside the footprint width.
  const legX = w / 2 - 0.25;
  const legLen = Math.max(0.8, beamBottom - STAGING_BASE_TOP);
  for (const sx of [-1, 1]) {
    addTrussBasePlate(group, sx * legX, 0, 0, d, env);
    placeBoxTrussSpan(group, legLen, { y: size, z: size }, "y", [sx * legX, STAGING_BASE_TOP + legLen / 2, 0], env);
  }
  placeBoxTrussSpan(group, w, { y: size, z: size }, "x", [0, beamBottom + size / 2, 0], env);
  for (const sx of [-1, 1]) {
    addBox(group, size + 0.02, size + 0.02, size + 0.02, m.metal, sx * legX, beamBottom + size / 2 - 0.01, 0, {
      castShadow: true,
    });
  }

  // LED cabinet wall between the legs, under the top beam
  const innerW = Math.max(0.8, w - 0.9);
  const bottomY = Math.max(0.22, Math.min(0.55, h * 0.12));
  const topY = beamBottom - 0.08;
  const screenH = Math.max(0.5, topY - bottomY);
  const screenCY = (topY + bottomY) / 2;
  const cabinetD = 0.085;
  const zFront = 0.02 + cabinetD / 2;
  addBox(group, innerW, screenH, cabinetD, m.black, 0, screenCY, 0.02, { castShadow: true });
  const screen = addMesh(group, planeGeo(innerW, screenH), m.ledScreen, 0, screenCY, zFront + 0.003, {
    castShadow: false,
  });
  screen.renderOrder = 1;
  // slim aluminium frame around the screen
  addBox(group, innerW + 0.05, 0.035, 0.035, m.metal, 0, topY + 0.02, zFront - 0.01, { castShadow: false });
  addBox(group, innerW + 0.05, 0.035, 0.035, m.metal, 0, bottomY - 0.02, zFront - 0.01, { castShadow: false });
  addBox(group, 0.035, screenH + 0.07, 0.035, m.metal, innerW / 2 + 0.02, screenCY, zFront - 0.01, { castShadow: false });
  addBox(group, 0.035, screenH + 0.07, 0.035, m.metal, -innerW / 2 - 0.02, screenCY, zFront - 0.01, { castShadow: false });
  // LED cabinet seams merged into one mesh
  const cols = Math.max(2, Math.min(20, Math.round(innerW / 0.5)));
  const rows = Math.max(1, Math.min(12, Math.round(screenH / 0.5)));
  const seamParts: Array<{ geo: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
  const unitBox = boxGeo(1, 1, 1);
  for (let i = 1; i < cols; i++) {
    const x = -innerW / 2 + (i / cols) * innerW;
    seamParts.push({ geo: unitBox, matrix: xform([x, screenCY, zFront + 0.008], [0.012, screenH, 0.008]) });
  }
  for (let j = 1; j < rows; j++) {
    const y = bottomY + (j / rows) * screenH;
    seamParts.push({ geo: unitBox, matrix: xform([0, y, zFront + 0.008], [innerW, 0.012, 0.008]) });
  }
  const seams = mergeTransformed(seamParts);
  if (seams) {
    const seamMesh = owned(new THREE.Mesh(seams, m.black));
    seamMesh.castShadow = false;
    group.add(seamMesh);
  }
  // mounting rails behind the screen + cable drop
  for (const fy of [bottomY + screenH * 0.25, bottomY + screenH * 0.75]) {
    addBox(group, Math.max(0.4, innerW + 0.12), 0.05, 0.05, m.metal, 0, fy, -cabinetD / 2 + 0.03, {
      castShadow: false,
    });
  }
  addBox(group, 0.035, Math.max(0.2, bottomY), 0.035, m.black, innerW / 2 - 0.15, bottomY / 2, -0.02, {
    castShadow: false,
  });
  return group;
}

function buildStagingAsset(type: string, o: DesignObject, env: BuilderEnv): THREE.Group {
  switch (type) {
    case "staging_box_truss":
      return buildStagingBoxTruss(o, env);
    case "staging_truss_goalpost":
      return buildStagingTrussGoalpost(o, env);
    case "staging_truss_tower_par":
      return buildStagingTrussTowerPar(o, env);
    case "staging_stage_deck":
      return buildStagingStageDeck(o, env);
    case "staging_stage_steps":
      return buildStagingStageSteps(o, env);
    case "staging_truss_led_wall":
      return buildStagingTrussLedWall(o, env);
    default:
      return buildGeneric(o, env);
  }
}

function buildCc0Asset(type: string, o: DesignObject, env: BuilderEnv): THREE.Group {
  switch (type) {
    case "cc0_chiavari_chair":
      return buildCc0ChiavariChair(o, env);
    case "cc0_lounge_ottoman":
      return buildCc0LoungeOttoman(o, env);
    case "cc0_planter_box":
      return buildCc0PlanterBox(o, env);
    case "cc0_pergola":
      return buildCc0Pergola(o, env);
    case "cc0_totem_lamp":
      return buildCc0TotemLamp(o, env);
    case "cc0_dessert_cart":
      return buildCc0DessertCart(o, env);
    case "cc0_barrel_bar":
      return buildCc0BarrelBar(o, env);
    case "cc0_arch_backdrop":
      return buildCc0ArchBackdrop(o, env);
    default:
      return buildGeneric(o, env);
  }
}

/* ------------------------------------------------------------------ */
/* Site, tent, power & production assets (VL-01 planning library)      */
/* ------------------------------------------------------------------ */

const SITE_ASSET_TYPES = new Set([
  "german_tent",
  "pagoda_tent",
  "shamiana_tent",
  "entrance_gate",
  "flooring_deck",
  "portable_toilet",
  "ada_toilet",
  "portable_cooler",
  "green_room",
  "security_post",
  "generator",
  "distro_box",
  "stage_ramp",
  "box_truss",
  "moving_head",
  "follow_spot",
  "chandelier",
  "microphone",
  "banquet_straight_table",
  "chiavari_row",
  "banquet_chair_row",
  "stage_backdrop",
  "walkway_carpet",
  "sfx_zone",
]);

function buildTentFrame(
  group: THREE.Group,
  w: number,
  d: number,
  h: number,
  env: BuilderEnv,
  mat: THREE.Material
) {
  const m = env.materials;
  const legPositions: Array<[number, number]> = [
    [-w / 2 + 0.18, -d / 2 + 0.18],
    [w / 2 - 0.18, -d / 2 + 0.18],
    [-w / 2 + 0.18, d / 2 - 0.18],
    [w / 2 - 0.18, d / 2 - 0.18],
  ];
  if (w > 8) {
    legPositions.push([-0.1, -d / 2 + 0.18], [-0.1, d / 2 - 0.18]);
  }
  for (const [lx, lz] of legPositions) {
    addCyl(group, 0.07, 0.09, h, m.metal, lx, h / 2, lz, { seg: 10 });
  }
  // Perimeter beams
  addBox(group, w, 0.16, 0.12, mat, 0, h, -d / 2 + 0.18, { castShadow: true });
  addBox(group, w, 0.16, 0.12, mat, 0, h, d / 2 - 0.18, { castShadow: true });
  addBox(group, 0.12, 0.16, d, mat, -w / 2 + 0.18, h, 0, { castShadow: true });
  addBox(group, 0.12, 0.16, d, mat, w / 2 - 0.18, h, 0, { castShadow: true });
}

function buildSiteAsset(type: string, o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const m = env.materials;
  const w = Math.max(0.3, o.width);
  const d = Math.max(0.3, o.depth);
  const h = Math.max(0.15, o.heightM ?? 2);

  switch (type) {
    case "german_tent": {
      buildTentFrame(group, w, d, h, env, m.metal);
      // Pitched roof panels meeting at a ridge along the longer axis
      const alongX = w >= d;
      const span = alongX ? d : w;
      const length = alongX ? w : d;
      const roofMat = m.ivoryFabric;
      const slope = Math.atan2(1.1, span / 2);
      for (const side of [-1, 1]) {
        const panel = addBox(
          group,
          alongX ? length : span * 1.04,
          0.09,
          alongX ? span * 1.04 : length,
          roofMat,
          0,
          h + 0.62,
          side * (span / 4),
          { castShadow: true }
        );
        if (alongX) panel.rotation.x = -side * slope;
        else panel.rotation.z = side * slope;
      }
      addBox(group, alongX ? length : 0.14, 0.1, alongX ? 0.14 : length, m.metal, 0, h + 1.12, 0);
      // Back wall drape hint
      addBox(group, w * 0.96, h * 0.82, 0.06, m.ivoryFabric, 0, h * 0.48, -d / 2 + 0.2, {
        castShadow: false,
      });
      break;
    }
    case "pagoda_tent": {
      const legs: Array<[number, number]> = [
        [-w / 2 + 0.15, -d / 2 + 0.15],
        [w / 2 - 0.15, -d / 2 + 0.15],
        [-w / 2 + 0.15, d / 2 - 0.15],
        [w / 2 - 0.15, d / 2 - 0.15],
      ];
      for (const [lx, lz] of legs) addCyl(group, 0.05, 0.06, h * 0.78, m.metal, lx, h * 0.39, lz, { seg: 8 });
      addCyl(group, 0.08, Math.max(w, d) * 0.78, h * 0.24, m.ivoryFabric, 0, h * 0.9, 0, {
        seg: 4,
        ry: Math.PI / 4,
        castShadow: true,
      });
      addBox(group, w, 0.14, d, m.goldSoft, 0, h * 0.77, 0, { castShadow: false });
      break;
    }
    case "shamiana_tent": {
      for (const [lx, lz] of [
        [-w / 2 + 0.12, -d / 2 + 0.12],
        [w / 2 - 0.12, -d / 2 + 0.12],
        [-w / 2 + 0.12, d / 2 - 0.12],
        [w / 2 - 0.12, d / 2 - 0.12],
      ] as Array<[number, number]>) {
        addCyl(group, 0.05, 0.06, h * 0.9, m.wood, lx, h * 0.45, lz, { seg: 8 });
      }
      addBox(group, w, 0.12, d, m.ivoryFabric, 0, h * 0.92, 0, { castShadow: true });
      // Scalloped valance (alternating panels around edge)
      const panels = 6;
      for (let i = 0; i < panels; i += 1) {
        const t = (i + 0.5) / panels;
        addBox(group, w / panels * 0.86, 0.34, 0.05, i % 2 === 0 ? m.maroonFabric : m.goldSoft, -w / 2 + t * w, h * 0.82, d / 2, { castShadow: false });
        addBox(group, w / panels * 0.86, 0.34, 0.05, i % 2 === 0 ? m.maroonFabric : m.goldSoft, -w / 2 + t * w, h * 0.82, -d / 2, { castShadow: false });
      }
      break;
    }
    case "entrance_gate": {
      const pillarW = Math.min(0.55, w * 0.14);
      addBox(group, pillarW, h, Math.min(0.5, d), m.darkWood, -w / 2 + pillarW / 2, h / 2, 0, { castShadow: true });
      addBox(group, pillarW, h, Math.min(0.5, d), m.darkWood, w / 2 - pillarW / 2, h / 2, 0, { castShadow: true });
      addBox(group, w, Math.min(0.7, h * 0.18), Math.min(0.45, d), m.gold, 0, h - 0.25, 0, { castShadow: true });
      addBox(group, w * 0.62, Math.min(1.0, h * 0.3), 0.08, m.maroonFabric, 0, h * 0.62, 0, { castShadow: false });
      addBox(group, w * 0.5, 0.08, 0.1, m.goldBright, 0, h * 0.62 + 0.42, 0.02, { castShadow: false });
      break;
    }
    case "flooring_deck": {
      addBox(group, w, Math.max(0.06, h), d, m.wood, 0, Math.max(0.06, h) / 2, 0, {
        castShadow: false,
        receiveShadow: true,
      });
      for (let i = 1; i < Math.max(2, Math.round(w / 1.2)); i += 1) {
        addBox(group, 0.03, 0.012, d * 0.98, m.darkWood, -w / 2 + (i / Math.round(w / 1.2)) * w, Math.max(0.06, h) + 0.006, 0, { castShadow: false });
      }
      addBox(group, w, 0.04, 0.05, m.goldSoft, 0, Math.max(0.06, h) + 0.02, d / 2, { castShadow: false });
      break;
    }
    case "portable_toilet":
    case "ada_toilet": {
      const body = type === "ada_toilet" ? m.matteWhite : m.ivory;
      addBox(group, w * 0.95, h * 0.92, d * 0.95, body, 0, h * 0.46, 0, { castShadow: true });
      addBox(group, w, 0.08, d, m.black, 0, h * 0.95, 0, { castShadow: false });
      addBox(group, w * 0.7, h * 0.74, 0.04, m.glassDark, 0, h * 0.46, d / 2, { castShadow: false });
      addBox(group, 0.12, 0.06, 0.05, m.silver, w * 0.22, h * 0.46, d / 2 + 0.03, { castShadow: false });
      if (type === "ada_toilet") {
        addBox(group, w * 0.55, 0.14, 0.7, m.stone, 0, 0.07, d / 2 + 0.34, { castShadow: false });
      }
      break;
    }
    case "portable_cooler": {
      addBox(group, w * 0.86, h * 0.9, d * 0.86, m.matteWhite, 0, h * 0.45, 0, { castShadow: true });
      for (let i = 0; i < 4; i += 1) {
        addBox(group, w * 0.64, 0.05, 0.03, m.black, 0, h * 0.3 + i * 0.14, d * 0.43 + 0.02, { castShadow: false });
      }
      addCyl(group, w * 0.3, w * 0.3, 0.1, m.metal, 0, h * 0.95, 0, { seg: 14 });
      break;
    }
    case "green_room": {
      addBox(group, w, h, 0.08, m.ivoryFabric, 0, h / 2, -d / 2, { castShadow: true });
      addBox(group, 0.08, h, d, m.ivoryFabric, -w / 2, h / 2, 0, { castShadow: true });
      addBox(group, 0.08, h, d, m.ivoryFabric, w / 2, h / 2, 0, { castShadow: true });
      // Door-side wall split around a central doorway
      const door = Math.min(1.2, w * 0.34);
      const side = (w - door) / 2;
      addBox(group, side, h, 0.08, m.ivoryFabric, -w / 2 + side / 2, h / 2, d / 2, { castShadow: true });
      addBox(group, side, h, 0.08, m.ivoryFabric, w / 2 - side / 2, h / 2, d / 2, { castShadow: true });
      addBox(group, w + 0.1, 0.1, d + 0.1, m.goldSoft, 0, h + 0.05, 0, { castShadow: true });
      addBox(group, w * 0.7, 0.32, 0.06, m.maroonFabric, 0, h - 0.15, d / 2 + 0.06, { castShadow: false });
      break;
    }
    case "security_post": {
      addCyl(group, 0.05, 0.05, h, m.metal, 0, h / 2, 0, { seg: 8 });
      addCyl(group, 0.08, w * 0.62, 0.36, m.maroonFabric, 0, h + 0.08, 0, { seg: 12 });
      addBox(group, w * 0.72, 0.78, 0.5, m.wood, 0, 0.39, 0, { castShadow: true });
      addBox(group, w * 0.76, 0.06, 0.56, m.goldSoft, 0, 0.82, 0, { castShadow: false });
      break;
    }
    case "generator": {
      addBox(group, w, 0.16, d * 0.9, m.black, 0, 0.08, 0, { castShadow: true });
      addBox(group, w * 0.9, h * 0.74, d * 0.82, m.metal, 0, 0.16 + h * 0.37, 0, { castShadow: true });
      addBox(group, w * 0.3, h * 0.34, 0.04, m.glassDark, -w * 0.18, h * 0.56, d * 0.41 + 0.02, { castShadow: false });
      addBox(group, w * 0.22, h * 0.24, 0.04, m.black, w * 0.22, h * 0.52, d * 0.41 + 0.02, { castShadow: false });
      addCyl(group, 0.08, 0.08, 0.5, m.black, w * 0.3, h * 0.82, -d * 0.2, { seg: 12 });
      break;
    }
    case "distro_box": {
      addBox(group, w * 0.8, h * 0.92, d * 0.66, m.metal, 0, h * 0.46, 0, { castShadow: true });
      addBox(group, w * 0.52, h * 0.42, 0.04, m.black, 0, h * 0.58, d * 0.33 + 0.02, { castShadow: false });
      addBox(group, w * 0.22, 0.1, 0.04, m.goldBright, -w * 0.12, h * 0.48, d * 0.33 + 0.03, { castShadow: false });
      addBox(group, w * 0.22, 0.1, 0.04, m.black, w * 0.12, h * 0.48, d * 0.33 + 0.03, { castShadow: false });
      break;
    }
    case "stage_ramp": {
      const steps = 3;
      for (let i = 0; i < steps; i += 1) {
        const stepH = h * ((steps - i) / steps);
        const stepD = d / steps;
        addBox(group, w, stepH, stepD, i % 2 === 0 ? m.wood : m.darkWood, 0, stepH / 2, -d / 2 + stepD * (i + 0.5), { castShadow: true });
        addBox(group, w, 0.04, 0.06, m.gold, 0, stepH + 0.005, -d / 2 + stepD * (i + 1) - 0.02, { castShadow: false });
      }
      break;
    }
    case "box_truss": {
      const size = Math.max(0.24, Math.min(0.45, h));
      const half = size / 2;
      for (const [dy, dz] of [
        [half, half],
        [half, -half],
        [-half, half],
        [-half, -half],
      ] as Array<[number, number]>) {
        addCyl(group, 0.025, 0.025, w, m.silver, 0, 0.25 + dy, dz, { rz: Math.PI / 2, seg: 6 });
      }
      const segments = Math.max(2, Math.round(w / 0.5));
      for (let i = 0; i < segments; i += 1) {
        const seg = w / segments;
        const cx = -w / 2 + seg * (i + 0.5);
        const dir = i % 2 === 0 ? 1 : -1;
        const brace = Math.hypot(seg, size);
        const angle = Math.atan2(size, seg) * dir;
        for (const dz of [half, -half]) {
          addCyl(group, 0.014, 0.014, brace, m.metal, cx, 0.25, dz, { rz: Math.PI / 2 + angle, seg: 5 });
        }
        addCyl(group, 0.014, 0.014, brace, m.metal, cx, 0.25, 0, { rz: Math.PI / 2 + angle, seg: 5 });
      }
      break;
    }
    case "moving_head": {
      addCyl(group, w * 0.28, w * 0.34, 0.12, m.black, 0, 0.06, 0, { seg: 14 });
      addBox(group, w * 0.36, h * 0.42, d * 0.36, m.black, 0, 0.16 + h * 0.24, 0, { castShadow: true });
      const head = addCyl(group, w * 0.2, w * 0.24, h * 0.48, m.black, 0, 0.22 + h * 0.66, 0, { seg: 14 });
      head.rotation.x = 0.5;
      addCyl(group, w * 0.16, w * 0.16, 0.03, m.glass, 0, 0.28, 0.2, { rx: 0.9, seg: 12 });
      break;
    }
    case "follow_spot": {
      for (let i = 0; i < 3; i += 1) {
        addCyl(group, 0.02, 0.02, 1.1, m.metal, Math.cos((i / 3) * Math.PI * 2) * 0.24, 0.48, Math.sin((i / 3) * Math.PI * 2) * 0.24, { seg: 6 });
      }
      addCyl(group, 0.04, 0.04, 0.5, m.metal, 0, 1.15, 0, { seg: 8 });
      const body = addCyl(group, w * 0.24, w * 0.3, h * 0.46, m.black, 0, 1.5, 0, { seg: 14 });
      body.rotation.x = 1.1;
      addCyl(group, w * 0.2, w * 0.2, 0.04, m.goldBright, 0, 1.5 + Math.cos(1.1) * -h * 0.24, Math.sin(1.1) * h * 0.24, { rx: 1.1, seg: 12 });
      break;
    }
    case "chandelier": {
      addCyl(group, 0.04, 0.04, h, m.gold, 0, h / 2, 0, { seg: 8 });
      const tiers = [
        { y: h * 0.42, r: w * 0.42 },
        { y: h * 0.62, r: w * 0.32 },
        { y: h * 0.8, r: w * 0.2 },
      ];
      for (const tier of tiers) {
        const ring = addCyl(group, tier.r, tier.r, 0.05, m.goldBright, 0, tier.y, 0, { seg: 18 });
        ring.castShadow = false;
        const drops = 10;
        for (let i = 0; i < drops; i += 1) {
          const a = (i / drops) * Math.PI * 2;
          addSphere(group, 0.06, m.glass, Math.cos(a) * tier.r, tier.y - 0.16, Math.sin(a) * tier.r, { ws: 6, hs: 5 }).castShadow = false;
        }
      }
      addCyl(group, 0.03, 0.12, 0.3, m.gold, 0, h * 0.25, 0, { seg: 10 });
      break;
    }
    case "microphone": {
      addCyl(group, w * 0.3, w * 0.34, 0.05, m.black, 0, 0.03, 0, { seg: 12 });
      addCyl(group, 0.02, 0.02, h * 0.92, m.silver, 0, h * 0.48, 0, { seg: 8 });
      addCyl(group, 0.035, 0.045, 0.16, m.black, 0, h * 1.0, 0, { seg: 10 });
      addSphere(group, 0.05, m.metal, 0, h * 1.06, 0, { ws: 8, hs: 6 });
      break;
    }
    case "banquet_straight_table": {
      addBox(group, w, 0.07, d, m.ivory, 0, 0.74, 0, { castShadow: true });
      addBox(group, w * 0.97, 0.68, d * 0.94, m.ivoryFabric, 0, 0.37, 0, { castShadow: true });
      const seats = Math.max(2, Math.floor(w / 0.6));
      for (let i = 0; i < seats; i += 1) {
        const px = -w / 2 + ((i + 0.5) / seats) * w;
        addCyl(group, 0.11, 0.11, 0.015, m.ceramic, px, 0.785, d * 0.26, { seg: 12 }).castShadow = false;
        addCyl(group, 0.11, 0.11, 0.015, m.ceramic, px, 0.785, -d * 0.26, { seg: 12 }).castShadow = false;
      }
      addBox(group, w * 0.24, 0.1, 0.16, m.goldSoft, 0, 0.84, 0, { castShadow: false });
      break;
    }
    case "chiavari_row":
    case "banquet_chair_row": {
      const count = 4;
      const stepX = w / count;
      const isChiavari = type === "chiavari_row";
      const frameMat = isChiavari ? m.gold : m.darkWood;
      const padMat = isChiavari ? m.ivoryFabric : m.ivoryFabric;
      for (let i = 0; i < count; i += 1) {
        const cx = -w / 2 + stepX * (i + 0.5);
        addBox(group, stepX * 0.68, 0.07, d * 0.72, padMat, cx, 0.46, 0, { castShadow: true });
        addBox(group, stepX * 0.68, h * 0.52, 0.05, isChiavari ? m.goldSoft : padMat, cx, 0.46 + h * 0.28, -d * 0.3, { castShadow: true });
        for (const [lx, lz] of [
          [-stepX * 0.28, -d * 0.28],
          [stepX * 0.28, -d * 0.28],
          [-stepX * 0.28, d * 0.28],
          [stepX * 0.28, d * 0.28],
        ] as Array<[number, number]>) {
          addCyl(group, 0.018, 0.022, 0.46, frameMat, cx + lx, 0.23, lz, { seg: 6 });
        }
      }
      break;
    }
    case "stage_backdrop": {
      const panelD = Math.max(0.1, d);
      addBox(group, w, h, panelD * 0.7, m.ivoryFabric, 0, h / 2, 0, { castShadow: true });
      addBox(group, w + 0.08, 0.1, panelD * 0.9, m.gold, 0, h + 0.02, 0, { castShadow: false });
      addBox(group, 0.1, h, panelD * 0.9, m.gold, -w / 2, h / 2, 0, { castShadow: false });
      addBox(group, 0.1, h, panelD * 0.9, m.gold, w / 2, h / 2, 0, { castShadow: false });
      for (let i = 0; i < 3; i += 1) {
        addBox(group, 0.05, h * 0.86, panelD + 0.02, m.goldSoft, -w / 3 + (i * w) / 3, h / 2, 0.02, { castShadow: false });
      }
      break;
    }
    case "walkway_carpet": {
      addBox(group, w, Math.max(0.025, h), d, m.redCarpet, 0, Math.max(0.025, h) / 2, 0, {
        castShadow: false,
        receiveShadow: true,
      });
      for (const side of [-1, 1]) {
        addBox(group, 0.07, 0.03, d, m.goldSoft, side * (w / 2 - 0.06), 0.04, 0, { castShadow: false });
      }
      break;
    }
    case "sfx_zone": {
      addBox(group, w * 0.9, 0.05, d * 0.9, m.black, 0, 0.03, 0, { castShadow: false });
      for (const [fx, fz] of [
        [-w * 0.24, d * 0.16],
        [w * 0.24, d * 0.16],
        [-w * 0.24, -d * 0.2],
        [w * 0.24, -d * 0.2],
      ] as Array<[number, number]>) {
        addCyl(group, 0.09, 0.12, 0.34, m.black, fx, 0.2, fz, { seg: 12 });
        addCyl(group, 0.05, 0.05, 0.12, m.gold, fx, 0.42, fz, { seg: 10 });
      }
      addBox(group, w * 0.72, 0.02, d * 0.72, m.goldSoft, 0, 0.065, 0, { castShadow: false });
      break;
    }
    default:
      break;
  }

  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) {
    return buildGeneric(o, env);
  }
  return group;
}

/* ------------------------------------------------------------------ */
/* Backend 3D catalog components (parametric builders)                 */
/* ------------------------------------------------------------------ */

function catalogNum(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function catalogClamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function buildCatalogComponent(o: DesignObject, env: BuilderEnv): THREE.Group {
  const group = new THREE.Group();
  const meta = o.metadata || {};
  const componentId = String(meta.catalogComponentId || "");
  const component = componentId ? env.catalogComponents?.get(componentId) : undefined;
  const geometry = component?.geometry || meta.geometry;
  const kindRaw = String(
    geometry?.kind ||
      meta.catalogKind ||
      String(o.type || "").replace(/^catalog_/, "") ||
      "box"
  ).toLowerCase();
  const params: Record<string, any> =
    geometry?.params && typeof geometry.params === "object" ? geometry.params : {};
  const matInfo: Record<string, any> = (component?.material || meta.material || {}) as Record<string, any>;
  const W = Math.max(0.05, Number(o.width) || component?.widthM || 1);
  const D = Math.max(0.05, Number(o.depth) || component?.depthM || 1);
  const H = Math.max(0.05, Number(o.heightM) || component?.heightM || 1);
  const opacity = catalogClamp(catalogNum(matInfo.opacity, 1), 0.05, 1);
  const metalness = catalogClamp(catalogNum(matInfo.metalness, 0), 0, 1);
  const roughness = catalogClamp(catalogNum(matInfo.roughness, 0.7), 0.02, 1);
  let baseColor = new THREE.Color(0xc9c2b6);
  try {
    baseColor = new THREE.Color(typeof matInfo.color === "string" && matInfo.color.trim() ? matInfo.color : "#c9c2b6");
  } catch {
    baseColor = new THREE.Color(0xc9c2b6);
  }
  const transparent = opacity < 0.99;
  const primary = new THREE.MeshStandardMaterial({
    color: baseColor,
    metalness,
    roughness,
    transparent,
    opacity,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: baseColor.clone().multiplyScalar(0.7),
    metalness: Math.max(metalness, 0.1),
    roughness: Math.min(1, roughness + 0.08),
    transparent,
    opacity,
  });
  const glowColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.5);
  const glow = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.55,
    metalness: 0.05,
    roughness: 0.35,
    transparent,
    opacity,
  });
  const own = <T extends THREE.Mesh>(mesh: T): T => {
    mesh.userData.ownedMaterial = true;
    return mesh;
  };
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material = primary,
    ry = 0
  ): THREE.Mesh =>
    own(addBox(group, Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d), mat, x, y, z, { ry, castShadow: true }));
  const cyl = (
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material = primary,
    opts: { rx?: number; ry?: number; rz?: number; seg?: number } = {}
  ): THREE.Mesh =>
    own(
      addCyl(group, Math.max(0.005, rt), Math.max(0.005, rb), Math.max(0.01, h), mat, x, y, z, {
        seg: opts.seg ?? 18,
        rx: opts.rx,
        ry: opts.ry,
        rz: opts.rz,
        castShadow: true,
      })
    );
  const sph = (r: number, x: number, y: number, z: number, mat: THREE.Material = primary): THREE.Mesh =>
    own(addSphere(group, Math.max(0.02, r), mat, x, y, z, { ws: 14, hs: 10, castShadow: true }));
  const kind = kindRaw.replace(/[\s-]+/g, "_");
  const t = Math.min(W, D);
  const r = t / 2;

  if (kind === "box" || kind === "wall") {
    box(W, H, D, 0, H / 2, 0);
    if (kind === "wall") box(W * 1.02, H * 0.06, D * 1.04, 0, H - H * 0.03, 0, accent);
  } else if (kind === "cylinder" || kind === "cylinders" || kind === "cyl" || kind === "drum") {
    const mesh = cyl(W / 2, W / 2, H, 0, H / 2, 0);
    if (Math.abs(D - W) > 0.001) mesh.scale.z = D / Math.max(0.01, W);
  } else if (kind === "round_table" || kind === "banquet_table") {
    const topT = catalogClamp(catalogNum(params.topThicknessM, 0.04), 0.02, 0.15);
    const standing = params.standing === true;
    if (standing) {
      cyl(r, r, topT, 0, H - topT / 2, 0);
      cyl(r * 0.1, r * 0.12, Math.max(0.05, H - topT), 0, (H - topT) / 2, 0, accent);
      cyl(r * 0.55, r * 0.55, 0.04, 0, 0.02, 0, accent);
    } else {
      const clothH = Math.max(0.15, H - topT);
      cyl(r * 0.98, r * 1.02, clothH, 0, clothH / 2, 0);
      cyl(r * 1.01, r * 1.01, topT, 0, H - topT / 2, 0);
      cyl(r * 0.58, r * 0.6, 0.025, 0, H + 0.012, 0, accent);
    }
  } else if (kind === "rect_table" || kind === "table") {
    const topT = catalogClamp(catalogNum(params.topThicknessM, 0.04), 0.02, 0.15);
    box(W, topT, D, 0, H - topT / 2, 0);
    const legH = Math.max(0.05, H - topT);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(0.06, legH, 0.06, sx * (W / 2 - 0.08), legH / 2, sz * (D / 2 - 0.08), accent);
      }
    }
  } else if (kind === "chair" || kind === "seat") {
    const seatH = catalogClamp(catalogNum(params.seatHeightM, H * 0.48), 0.25, H * 0.8);
    box(W * 0.84, 0.06, D * 0.82, 0, seatH, -D * 0.02);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(W * 0.08, seatH, D * 0.08, sx * W * 0.34, seatH / 2, sz * D * 0.32, accent);
      }
    }
    const backH = Math.max(0.12, H - seatH);
    box(W * 0.84, backH, 0.05, 0, seatH + backH / 2, D * 0.37, accent);
  } else if (kind === "stool") {
    const sr = r * 0.82;
    cyl(sr, sr, 0.06, 0, H - 0.03, 0);
    cyl(sr * 0.14, sr * 0.16, Math.max(0.05, H - 0.06), 0, (H - 0.06) / 2, 0, accent);
    cyl(sr * 0.62, sr * 0.62, 0.03, 0, 0.015, 0, accent);
  } else if (kind === "sofa" || kind === "lounge") {
    const armW = Math.min(W * 0.1, 0.22);
    const backD = Math.min(D * 0.32, 0.34);
    const seatH = H * 0.48;
    box(W - armW * 2, seatH, Math.max(0.1, D - backD), 0, seatH / 2, D * 0.12);
    box(W, H * 0.92, backD, 0, H * 0.46, -D / 2 + backD / 2);
    for (const sx of [-1, 1]) {
      box(armW, H * 0.64, D, sx * (W / 2 - armW / 2), H * 0.32, 0, accent);
    }
  } else if (
    kind === "stage" ||
    kind === "riser" ||
    kind === "runway" ||
    kind === "dance_floor" ||
    kind === "platform"
  ) {
    box(W, H, D, 0, H / 2, 0);
    if (kind !== "dance_floor") {
      box(W * 0.96, Math.min(0.06, H * 0.25), 0.05, 0, H - Math.min(0.06, H * 0.25) / 2, D / 2 + 0.02, accent);
      if (H >= 0.25) {
        const stepH = H * 0.5;
        box(Math.min(2.4, W * 0.34), stepH, 0.32, 0, stepH / 2, D / 2 + 0.18, accent);
      }
    }
  } else if (kind === "steps" || kind === "ramp") {
    const n = kind === "steps" ? catalogClamp(Math.round(catalogNum(params.steps, 3)), 2, 8) : 6;
    const sliceD = D / n;
    for (let i = 0; i < n; i += 1) {
      const h = kind === "steps" ? (H * (i + 1)) / n : H * (1 - i / (n + 1));
      box(W, Math.max(0.02, h), sliceD, 0, Math.max(0.02, h) / 2, D / 2 - sliceD * (i + 0.5));
    }
  } else if (kind === "podium") {
    box(W * 0.82, H * 0.92, D * 0.82, 0, H * 0.46, 0);
    box(W, 0.06, D, 0, H - 0.03, 0);
    box(W * 0.9, 0.08, D * 0.9, 0, 0.04, 0, accent);
    box(W * 0.5, H * 0.35, 0.025, 0, H * 0.55, D * 0.42, accent);
  } else if (kind === "truss_bar" || kind === "lighting_bar" || kind === "truss" || kind === "truss_segment") {
    const section = catalogClamp(catalogNum(params.sectionM, Math.min(H, D)), 0.08, 2);
    const ct = Math.max(0.025, section * 0.1);
    const half = section * 0.35;
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(W, ct, ct, 0, H / 2 + sy * half, sz * Math.min(half, D * 0.42));
      }
    }
    const braces = catalogClamp(Math.floor(W / 0.5), 2, 16);
    for (let i = 0; i < braces; i += 1) {
      const x = -W / 2 + (i / (braces - 1 || 1)) * W;
      box(ct * 0.8, section * 0.72, ct * 0.8, x, H / 2, half, accent);
    }
  } else if (kind === "truss_tower") {
    const section = catalogClamp(catalogNum(params.baseM, Math.min(W, D) * 0.8), 0.12, 2) * 0.7;
    const half = section / 2;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(0.04, H, 0.04, sx * half, H / 2, sz * half);
      }
    }
    const levels = catalogClamp(Math.floor(H / 0.55), 2, 20);
    for (let i = 1; i <= levels; i += 1) {
      const y = (i / (levels + 1)) * H;
      box(section, 0.025, 0.025, 0, y, half, accent);
      box(section, 0.025, 0.025, 0, y, -half, accent);
    }
    box(W, 0.06, D, 0, 0.03, 0, accent);
  } else if (kind === "truss_arch" || kind === "goalpost") {
    const sec = catalogClamp(catalogNum(params.sectionM, Math.min(W, D) * 0.35), 0.1, 1);
    const legX = W / 2 - sec / 2;
    for (const sx of [-1, 1]) {
      box(sec, Math.max(0.1, H - sec * 0.6), sec, sx * legX, (H - sec * 0.6) / 2, 0);
      box(sec * 1.8, 0.06, Math.max(sec * 1.8, D), sx * legX, 0.03, 0, accent);
    }
    box(W, sec * 0.8, sec, 0, H - sec * 0.4, 0);
    if (kind === "truss_arch") {
      const corners = catalogClamp(Math.round(catalogNum(params.legs, 2)), 2, 4);
      for (let i = 1; i < corners; i += 1) {
        const x = -W / 2 + (i / corners) * W;
        box(sec * 0.45, sec * 0.45, sec * 0.45, x, H * 0.45, 0, accent);
      }
    }
  } else if (kind === "roof") {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(0.14, H * 0.82, 0.14, sx * (W / 2 - 0.25), H * 0.41, sz * (D / 2 - 0.25), accent);
      }
    }
    box(W, Math.max(0.08, H * 0.12), D, 0, H - Math.max(0.08, H * 0.12) / 2, 0);
  } else if (kind === "tent" || kind === "shamiana") {
    const roofH = Math.min(0.35, H * 0.25);
    const postTop = H - roofH;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(0.055, 0.06, postTop, sx * (W / 2 - 0.12), postTop / 2, sz * (D / 2 - 0.12), primary, { seg: 10 });
      }
    }
    box(W, Math.max(0.06, roofH), D, 0, H - roofH / 2, 0, accent);
    box(W + 0.02, 0.22, 0.04, 0, H - roofH - 0.11, D / 2 + 0.01, primary);
    box(W + 0.02, 0.22, 0.04, 0, H - roofH - 0.11, -D / 2 - 0.01, primary);
    box(0.04, 0.22, D, W / 2 + 0.01, H - roofH - 0.11, 0, primary);
    box(0.04, 0.22, D, -W / 2 - 0.01, H - roofH - 0.11, 0, primary);
  } else if (kind === "pagoda") {
    const roofH = Math.min(H * 0.42, H * 0.55);
    const postTop = H - roofH;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(0.055, 0.06, postTop, sx * (W / 2 - 0.15), postTop / 2, sz * (D / 2 - 0.15), primary, { seg: 10 });
      }
    }
    const roofMesh = own(
      new THREE.Mesh(cylGeo(0.02, 1, 1, 4), accent)
    );
    roofMesh.scale.set(W * 0.74, roofH, D * 0.74);
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.position.set(0, postTop + roofH / 2, 0);
    roofMesh.castShadow = true;
    group.add(roofMesh);
  } else if (kind === "mandap") {
    const pillarH = Math.max(1.6, H * 0.8);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cyl(0.09, 0.11, pillarH, sx * W * 0.38, pillarH / 2, sz * D * 0.38, primary, { seg: 14 });
        box(0.24, 0.08, 0.24, sx * W * 0.38, 0.04, sz * D * 0.38, accent);
      }
    }
    box(W * 1.04, Math.max(0.1, H * 0.09), D * 1.04, 0, pillarH + Math.max(0.05, H * 0.05), 0);
    box(W * 0.66, pillarH * 0.3, 0.04, 0, pillarH * 0.76, -D * 0.42, accent);
    box(W * 0.9, 0.06, Math.max(0.06, D * 0.9), 0, 0.03, 0, accent);
  } else if (kind === "arch" || kind === "entry_gate" || kind === "security_gate") {
    const headerH = kind === "arch" ? Math.max(0.12, H * 0.12) : Math.max(0.18, H * 0.18);
    const pillarW = kind === "arch" ? Math.max(0.12, W * 0.1) : Math.max(0.16, W * 0.12);
    const pillarH = Math.max(0.2, H - headerH);
    for (const sx of [-1, 1]) {
      box(pillarW, pillarH, D, sx * (W / 2 - pillarW / 2), pillarH / 2, 0, primary);
      box(pillarW * 1.25, 0.06, D * 1.25, sx * (W / 2 - pillarW / 2), 0.03, 0, accent);
    }
    box(W, headerH, D, 0, H - headerH / 2, 0, primary);
    box(W * 0.5, headerH * 0.55, Math.max(0.02, D * 0.15), 0, H - headerH / 2, D / 2 + 0.012, accent);
  } else if (
    kind === "panel" ||
    kind === "backdrop" ||
    kind === "signage" ||
    kind === "wall_panel"
  ) {
    if (kind === "panel") {
      box(W, H, Math.max(0.03, D), 0, H / 2, 0);
    } else {
      box(W, H, Math.max(0.04, Math.min(D, 0.25)), 0, H / 2, -D / 2 + Math.min(D, 0.25) / 2);
      box(W * 0.94, 0.06, D, 0, 0.03, 0, accent);
      if (kind === "backdrop") {
        box(W * 0.98, 0.05, 0.06, 0, H * 0.96, 0, accent);
      } else {
        box(W * 0.9, 0.05, 0.06, 0, H * 0.94, 0, accent);
        box(0.06, H * 0.4, 0.06, -W * 0.3, H * 0.2, 0, accent);
        box(0.06, H * 0.4, 0.06, W * 0.3, H * 0.2, 0, accent);
      }
    }
  } else if (kind === "screen" || kind === "led_wall") {
    box(W, H, Math.max(0.06, D), 0, H / 2, 0);
    box(W * 0.94, H * 0.86, 0.02, 0, H / 2, D / 2 + 0.015, glow);
    box(W * 0.96, 0.05, 0.04, 0, H - 0.025, D / 2 + 0.015, accent);
    box(W * 0.96, 0.05, 0.04, 0, 0.025, D / 2 + 0.015, accent);
    for (const sx of [-1, 1]) {
      box(Math.min(0.16, W * 0.08), 0.06, D + 0.35, sx * W * 0.36, 0.03, 0, accent);
    }
  } else if (
    kind === "counter" ||
    kind === "bar" ||
    kind === "buffet" ||
    kind === "registration_desk"
  ) {
    const bodyH = H * 0.9;
    box(W, bodyH, D, 0, bodyH / 2, 0);
    box(W * 1.04, Math.max(0.04, H * 0.1), D * 1.06, 0, H * 0.95, 0, accent);
    box(W * 0.9, bodyH * 0.55, 0.025, 0, bodyH * 0.52, D / 2 + 0.013, accent);
  } else if (
    kind === "green_room" ||
    kind === "security_post" ||
    kind === "first_aid" ||
    kind === "handwash"
  ) {
    box(W, H * 0.94, D, 0, H * 0.47, 0);
    box(W * 1.04, Math.max(0.05, H * 0.06), D * 1.04, 0, H * 0.97, 0, accent);
    box(W * 0.3, H * 0.56, 0.02, 0, H * 0.28, D / 2 + 0.012, accent);
    if (kind === "handwash") cyl(W * 0.16, W * 0.16, 0.08, 0, H * 0.9, 0, accent, { seg: 14 });
  } else if (kind === "food_stall") {
    const bodyH = H * 0.72;
    box(W, bodyH, D, 0, bodyH / 2, 0);
    const roofH = Math.max(0.06, H * 0.1);
    box(W * 1.06, roofH, D * 1.06, 0, H - roofH / 2, 0, accent);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        box(0.05, H - bodyH, 0.05, sx * (W / 2 - 0.06), bodyH + (H - bodyH) / 2, sz * (D / 2 - 0.06), accent);
      }
    }
    box(W * 1.02, 0.06, D * 0.5, 0, bodyH + 0.03, D * 0.2, accent);
  } else if (kind === "photo_booth") {
    for (const sx of [-1, 1]) {
      box(Math.max(0.08, W * 0.1), H, D, sx * (W / 2 - Math.max(0.08, W * 0.1) / 2), H / 2, 0);
    }
    box(W, Math.max(0.12, H * 0.16), D, 0, H - Math.max(0.12, H * 0.16) / 2, 0);
    box(W * 0.82, H * 0.86, 0.04, 0, H * 0.48, -D / 2 + 0.06, accent);
  } else if (kind === "generator") {
    const bodyH = H * 0.78;
    box(W * 0.92, bodyH, D * 0.88, 0, bodyH / 2 + H * 0.08, 0);
    box(W, Math.max(0.06, H * 0.1), D, 0, Math.max(0.03, H * 0.05), 0, accent);
    cyl(Math.max(0.025, W * 0.03), Math.max(0.025, W * 0.03), H * 0.32, W * 0.26, H * 0.92, -D * 0.24, accent, { seg: 10 });
    box(W * 0.2, H * 0.22, 0.025, -W * 0.22, bodyH * 0.62 + H * 0.08, D * 0.44 + 0.014, accent);
  } else if (kind === "distro" || kind === "fuel_bund" || kind === "cable_ramp" || kind === "cooler" || kind === "heater" || kind === "fan") {
    if (kind === "cable_ramp") {
      box(W, H, D, 0, H / 2, 0);
      box(W * 0.9, 0.015, 0.06, 0, H + 0.008, 0, accent);
    } else if (kind === "cooler" || kind === "heater") {
      box(W * 0.9, H * 0.85, D * 0.9, 0, H * 0.425, 0);
      box(W * 0.8, H * 0.08, D * 0.8, 0, H * 0.9, 0, accent);
      box(W * 0.65, H * 0.3, 0.02, 0, H * 0.5, D * 0.45 + 0.012, accent);
    } else if (kind === "fan") {
      cyl(Math.min(W, D) * 0.45, Math.min(W, D) * 0.45, 0.05, 0, H * 0.78, 0, accent, { rx: Math.PI / 2 });
      cyl(Math.min(W, D) * 0.12, Math.min(W, D) * 0.16, H * 0.75, 0, H * 0.375, 0, primary, { seg: 12 });
      cyl(Math.min(W, D) * 0.42, Math.min(W, D) * 0.42, 0.05, 0, 0.025, 0, accent);
    } else {
      box(W, H * 0.88, D, 0, H * 0.44, 0);
      box(W * 0.92, Math.max(0.04, H * 0.1), D * 0.94, 0, H * 0.94, 0, accent);
      if (kind === "distro") box(W * 0.5, H * 0.28, 0.02, 0, H * 0.55, D / 2 + 0.012, accent);
    }
  } else if (kind === "toilet" || kind === "toilet_trailer") {
    box(W * 0.96, H * 0.94, D * 0.96, 0, H * 0.47, 0);
    box(W, Math.max(0.06, H * 0.06), D, 0, H * 0.97, 0, accent);
    box(W * 0.22, H * 0.62, 0.02, 0, H * 0.34, D / 2 + 0.012, accent);
    box(W * 0.18, H * 0.1, 0.03, W * 0.26, H * 0.72, D / 2 + 0.014, glow);
    if (kind === "toilet_trailer") {
      for (const sx of [-1, 1]) {
        cyl(H * 0.14, H * 0.14, 0.1, sx * W * 0.34, H * 0.12, -D * 0.3, accent, { rz: Math.PI / 2, seg: 14 });
      }
    }
  } else if (kind === "light" || kind === "par" || kind === "uplight") {
    const br = Math.min(W, D) * 0.32;
    cyl(br, br, 0.05, 0, 0.025, 0, accent);
    cyl(Math.max(0.015, br * 0.16), Math.max(0.015, br * 0.2), H * 0.62, 0, H * 0.33, 0, primary, { seg: 10 });
    cyl(br * 0.62, br * 0.5, Math.max(0.1, H * 0.2), 0, H * 0.76, 0, primary, { seg: 16 });
    sph(br * 0.42, 0, H * 0.88, 0, glow);
  } else if (kind === "moving_head") {
    box(W * 0.68, H * 0.16, D * 0.68, 0, H * 0.08, 0, accent);
    box(W * 0.5, H * 0.35, D * 0.5, 0, H * 0.36, 0, primary);
    box(W * 0.16, H * 0.22, D * 0.3, -W * 0.28, H * 0.56, 0, accent);
    box(W * 0.16, H * 0.22, D * 0.3, W * 0.28, H * 0.56, 0, accent);
    cyl(t * 0.24, t * 0.2, t * 0.32, 0, H * 0.74, 0, glow, { rx: 0.5, seg: 14 });
  } else if (kind === "blinder") {
    box(W * 0.9, H * 0.18, D * 0.5, 0, H * 0.65, 0);
    const lamps = catalogClamp(Math.round(catalogNum(params.lamps, 4)), 2, 8);
    for (let i = 0; i < lamps; i += 1) {
      const x = -W * 0.36 + (i / (lamps - 1 || 1)) * W * 0.72;
      cyl(H * 0.1, H * 0.1, 0.04, x, H * 0.65, D * 0.28, glow, { rx: Math.PI / 2, seg: 12 });
    }
    cyl(0.025, 0.03, H * 0.5, 0, H * 0.3, 0, accent, { seg: 8 });
  } else if (kind === "followspot") {
    const br = Math.min(W, D) * 0.36;
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      box(0.035, H * 0.42, 0.035, Math.sin(a) * br * 0.8, H * 0.2, Math.cos(a) * br * 0.8, accent);
    }
    cyl(0.025, 0.03, H * 0.5, 0, H * 0.42, 0, primary, { seg: 8 });
    cyl(t * 0.2, t * 0.24, H * 0.42, 0, H * 0.78, 0, primary, { rx: Math.PI / 2.4, seg: 14 });
    cyl(t * 0.16, t * 0.16, 0.025, 0, H * 0.811, Math.sin(Math.PI / 2.4) * H * 0.215, glow, { rx: Math.PI / 2.4, seg: 14 });
  } else if (kind === "chandelier") {
    cyl(Math.max(0.012, t * 0.02), Math.max(0.012, t * 0.02), H * 0.55, 0, H * 0.72, 0, accent, { seg: 8 });
    cyl(t * 0.16, t * 0.22, H * 0.1, 0, H * 0.45, 0, primary, { seg: 18 });
    cyl(t * 0.38, t * 0.42, H * 0.05, 0, H * 0.34, 0, accent, { seg: 24 });
    const bulbs = catalogClamp(Math.round(catalogNum(params.bulbs, 12)), 4, 20);
    for (let i = 0; i < bulbs; i += 1) {
      const a = (i / bulbs) * Math.PI * 2;
      sph(Math.max(0.03, t * 0.05), Math.cos(a) * t * 0.34, H * 0.28, Math.sin(a) * t * 0.34, glow);
    }
    sph(t * 0.08, 0, H * 0.4, 0, glow);
  } else if (kind === "speaker" || kind === "subwoofer" || kind === "monitor") {
    const bodyH = kind === "subwoofer" ? H * 0.9 : H;
    box(W * 0.86, bodyH, D * 0.86, 0, bodyH / 2, 0);
    const cones = kind === "subwoofer" ? 1 : 2;
    for (let i = 0; i < cones; i += 1) {
      const y = cones === 1 ? H * 0.5 : H * (i === 0 ? 0.66 : 0.32);
      cyl(Math.min(W, D) * 0.24, Math.min(W, D) * 0.2, 0.035, 0, y, D * 0.43 + 0.015, accent, { rx: Math.PI / 2, seg: 16 });
    }
  } else if (kind === "line_array") {
    const boxes = catalogClamp(Math.round(catalogNum(params.boxes, 6)), 2, 14);
    const elemH = H / boxes;
    for (let i = 0; i < boxes; i += 1) {
      const y = elemH * (i + 0.5);
      const z = -i * 0.03;
      box(W * 0.9, elemH * 0.9, D * 0.9, 0, y, z, primary, 0);
      box(W * 0.36, elemH * 0.45, 0.02, 0, y, z + D * 0.45 + 0.012, accent);
    }
  } else if (kind === "microphone") {
    const br = Math.min(W, D) * 0.3;
    cyl(br, br, 0.03, 0, 0.015, 0, accent, { seg: 14 });
    cyl(0.02, 0.025, H * 0.8, 0, H * 0.4, 0, primary, { seg: 8 });
    sph(Math.max(0.03, br * 0.45), 0, H * 0.86, 0, accent);
  } else if (kind === "mixer") {
    box(W, H * 0.5, D, 0, H * 0.25, 0);
    box(W * 0.94, H * 0.42, D * 0.5, 0, H * 0.66, -D * 0.16, accent);
    for (let i = 0; i < 6; i += 1) {
      box(0.03, 0.025, 0.06, -W * 0.36 + (i / 5) * W * 0.72, H * 0.88, -D * 0.16, glow);
    }
  } else if (kind === "dj_console") {
    const bodyH = H * 0.72;
    box(W, bodyH, D, 0, bodyH / 2, 0);
    box(W * 1.02, Math.max(0.05, H * 0.08), D * 1.02, 0, bodyH + H * 0.04, 0, accent);
    box(W * 0.82, H * 0.14, 0.025, 0, bodyH * 0.58, D / 2 + 0.015, glow);
    for (const sx of [-1, 1]) {
      cyl(Math.min(W, D) * 0.22, Math.min(W, D) * 0.22, 0.04, sx * W * 0.24, bodyH + 0.1, 0, accent, { seg: 18 });
    }
    box(W * 0.22, 0.05, D * 0.28, 0, bodyH + 0.1, 0.02, primary);
  } else if (kind === "projector") {
    cyl(0.025, 0.03, H * 0.45, 0, H * 0.225, 0, accent, { seg: 8 });
    box(W * 0.72, H * 0.32, D * 0.82, 0, H * 0.72, 0);
    cyl(Math.min(W, D) * 0.16, Math.min(W, D) * 0.16, 0.03, 0, H * 0.72, D * 0.42, glow, { rx: Math.PI / 2, seg: 14 });
  } else if (kind === "sfx") {
    box(W * 0.8, H * 0.45, D * 0.8, 0, H * 0.225, 0, accent);
    for (const sx of [-1, 1]) {
      cyl(Math.min(W, D) * 0.14, Math.min(W, D) * 0.16, H * 0.62, sx * W * 0.2, H * 0.62, 0, primary, { rx: -0.5, seg: 14 });
    }
  } else if (kind === "barricade") {
    for (const sx of [-1, 1]) {
      box(0.05, H, Math.max(0.08, D), sx * (W / 2 - 0.06), H / 2, 0, primary);
      box(0.12, 0.05, Math.max(0.25, D * 1.4), sx * (W / 2 - 0.06), 0.025, 0, accent);
    }
    box(W, Math.max(0.04, H * 0.1), Math.max(0.04, D * 0.4), 0, H * 0.82, 0, primary);
    box(W, Math.max(0.04, H * 0.1), Math.max(0.04, D * 0.4), 0, H * 0.42, 0, accent);
  } else if (kind === "floral" || kind === "centerpiece" || kind === "planter") {
    const potH = H * (kind === "planter" ? 0.42 : 0.24);
    cyl(W * 0.32, W * 0.22, potH, 0, potH / 2, 0, accent, { seg: 16 });
    const clusterY = kind === "planter" ? H * 0.72 : H * 0.68;
    const cr = Math.min(W, D) * 0.34;
    sph(cr, 0, clusterY, 0, primary);
    sph(cr * 0.72, cr * 0.65, clusterY + cr * 0.25, cr * 0.2, accent);
    sph(cr * 0.68, -cr * 0.62, clusterY + cr * 0.18, -cr * 0.15, primary);
    sph(cr * 0.58, 0, clusterY + cr * 0.55, 0, accent);
  } else {
    // Unknown geometry kind: fall back to a circle base for round kinds or a box.
    const rounded =
      kind.includes("cyl") ||
      kind.includes("round") ||
      kind.includes("barrel") ||
      (o.shape === "circle" && Math.abs(W - D) < 0.05);
    if (rounded) {
      const mesh = cyl(W / 2, W / 2, H, 0, H / 2, 0);
      if (Math.abs(D - W) > 0.001) mesh.scale.z = D / Math.max(0.01, W);
    } else {
      box(W, H, D, 0, H / 2, 0);
      box(W * 1.02, Math.max(0.03, H * 0.05), D * 1.02, 0, H - Math.max(0.03, H * 0.05) / 2, 0, accent);
    }
  }

  void opacity;
  return group;
}

/* ------------------------------------------------------------------ */
/* Dispatcher                                                          */
/* ------------------------------------------------------------------ */

export function buildObjectGroup(o: DesignObject, env: BuilderEnv): THREE.Group {
  const type = String(o.type || "").toLowerCase();
  const hay = `${type} ${String(o.label || "").toLowerCase()}`;
  let group: THREE.Group;

  if (o.metadata?.catalogComponentId || type.startsWith("catalog_")) {
    group = buildCatalogComponent(o, env);
  } else if (type.includes("custom_component") || o.metadata?.customComponentId) {
    group = buildCustomComponent(o, env);
  } else if (SITE_ASSET_TYPES.has(type)) {
    group = buildSiteAsset(type, o, env);
  } else if (type.startsWith("cc0_")) {
    group = buildCc0Asset(type, o, env);
  } else if (type.startsWith("staging_")) {
    group = buildStagingAsset(type, o, env);
  } else if (type === "stage" || (o.layer === "stage" && hay.includes("stage") && !hay.includes("extension"))) {
    if (env.eventType === "wedding") {
      group = buildStage(o, env);
    } else if (env.eventType === "concert_festival") {
      group = buildConcertStage(o, env);
    } else if (env.eventType === "campus_event") {
      group = buildCampusStage(o, env);
    } else {
      group = buildEventStage(o, env);
    }
  } else if (type.includes("line_array_speaker") || hay.includes("line array")) {
    group = buildLineArraySpeaker(o, env);
  } else if (type.includes("barricade") || hay.includes("barricade") || hay.includes("crowd barrier")) {
    group = buildBarricade(o, env);
  } else if (type.includes("food_stall") || hay.includes("food stall")) {
    group = buildFoodStall(o, env);
  } else if (type.includes("registration_desk") || hay.includes("registration desk")) {
    group = buildRegistrationDesk(o, env);
  } else if (type.includes("festival_banner") || hay.includes("festival banner")) {
    group = buildFestivalBanner(o, env);
  } else if (type.includes("baraat") || hay.includes("baraat gate")) {
    group = buildBaraatGate(o, env);
  } else if (type.includes("mehendi") || hay.includes("mehendi swing") || type.includes("swing")) {
    group = buildMehendiSwing(o, env);
  } else if (type.includes("haldi") || hay.includes("haldi backdrop")) {
    group = buildHaldiBackdrop(o, env);
  } else if (type.includes("live_counter") || hay.includes("live counter")) {
    group = buildLiveCounter(o, env);
  } else if (type.includes("podium")) {
    group = buildPodium(o, env);
  } else if (type.includes("balloon") || hay.includes("balloon arch")) {
    group = buildBalloonArch(o, env);
  } else if (type.includes("exhibition_booth")) {
    group = buildExhibitionBooth(o, env);
  } else if (hay.includes("mandap")) {
    group = buildMandapStandalone(o, env);
  } else if (type === "standing_area") {
    group = buildStandingArea(o);
  } else if (type.includes("cocktail_table")) {
    group = buildRoundTable(o, env);
  } else if (type.includes("cabaret_table")) {
    group = buildRoundTable(o, env);
  } else if (type.includes("round_table") || type.includes("banquet_table")) {
    group = buildRoundTable(o, env);
  } else if (type.includes("classroom_table")) {
    group = buildClassroomTable(o, env);
  } else if (type.includes("chair_row") || type.includes("chair")) {
    group = buildChairRow(o, env);
  } else if (type.includes("foh") || hay.includes("foh")) {
    group = buildFohDesk(o, env);
  } else if (type.includes("stage_extension")) {
    group = buildStageExtension(o, env);
  } else if (type.includes("floral_arch") || hay.includes("floral arch")) {
    group = buildFloralArch(o, env);
  } else if (type.includes("led_wall") || hay.includes("led wall")) {
    group = buildLedWall(o, env);
  } else if (type.includes("dance_floor") || hay.includes("dance floor")) {
    group = buildDanceFloor(o, env);
  } else if (type.includes("sofa")) {
    group = buildSofa(o, env);
  } else if (type.includes("buffet")) {
    group = buildBuffetCounter(o, env);
  } else if (type.includes("bar_counter") || hay.includes("bar counter")) {
    group = buildBarCounter(o, env);
  } else if (type.includes("cake_table") || hay.includes("cake table")) {
    group = buildCakeTable(o, env);
  } else if (type.includes("gift_table") || hay.includes("gift table")) {
    group = buildGiftTable(o, env);
  } else if (type.includes("dj")) {
    group = buildDjBooth(o, env);
  } else if (type.includes("speaker")) {
    group = buildSpeakerStack(o, env);
  } else if (type.includes("par_light") || hay.includes("par light") || hay.includes("uplight")) {
    group = buildParLight(o, env);
  } else if (type.includes("truss")) {
    group = buildLightingTruss(o, env);
  } else if (type.includes("photo_booth") || hay.includes("photo booth")) {
    group = buildPhotoBooth(o, env);
  } else if (type.includes("welcome_sign") || hay.includes("welcome sign")) {
    group = buildWelcomeSign(o, env);
  } else if (type.includes("flower_pillar") || hay.includes("flower pillar")) {
    group = buildFlowerPillar(o, env);
  } else if (type.includes("palm_planter") || hay.includes("palm planter")) {
    group = buildPalmPlanter(o, env);
  } else {
    group = buildGeneric(o, env);
  }

  group.userData.objectId = o.id;
  group.traverse((child) => {
    child.userData.objectId = o.id;
    if (group.userData.nonInteractive) child.userData.nonInteractive = true;
  });
  return group;
}

export function buildSelectionBox(o: DesignObject): THREE.LineSegments {
  const geo = new THREE.EdgesGeometry(boxGeo(1, 1, 1));
  const mat = new THREE.LineBasicMaterial({ color: 0xffd36e, transparent: true, opacity: 0.95, depthTest: false });
  const box = new THREE.LineSegments(geo, mat);
  box.renderOrder = 999;
  box.userData.ownedGeometry = false;
  box.scale.set(o.width, Math.max(0.35, o.heightM ?? 1), o.depth);
  box.position.set(o.x, Math.max(0.35, o.heightM ?? 1) / 2, o.y);
  return box;
}
