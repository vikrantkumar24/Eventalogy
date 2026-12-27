import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { buildObjectGroup, makeBuilderEnv } from "./objectBuilders";
import { disposeUnownedGroup, getMaterials } from "./sceneKit";
import type { DesignObject, DesignPlan, LibraryItem, ThemeId } from "./types";
import { buildVenue } from "./venueBuilder";
import { GRID_SNAP_M, libraryTemplate, snapToGrid, validatePlacement } from "./validation";

export type CameraPreset = "overview" | "stage" | "audience" | "top" | "entrance";

export interface DragPreviewInfo {
  objectId: string;
  x: number;
  y: number;
  valid: boolean;
  message: string;
}

export interface EngineCallbacks {
  onSelect: (objectId: string | null) => void;
  onDragPreview: (info: DragPreviewInfo | null) => void;
  onCommitMove: (objectId: string, x: number, y: number) => void;
  onBlocked: (message: string) => void;
  onError: (message: string) => void;
}

export interface DropPreviewState {
  item: LibraryItem;
  x: number;
  y: number;
  valid: boolean;
  message: string;
}

interface DragState {
  objectId: string;
  pointerId: number;
  offsetX: number;
  offsetY: number;
  originalX: number;
  originalY: number;
  currentX: number;
  currentY: number;
  valid: boolean;
  message: string;
  moved: boolean;
}

interface CameraTransition {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  startTime: number;
  duration: number;
}

const GOLD = 0xffd36e;
const RED = 0xff6b6b;
const GREEN = 0x86e6ae;

export class Wedding3DEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envTexture: THREE.Texture | null = null;
  private materials = getMaterials();

  private venueRoot: THREE.Group | null = null;
  private lightsGroup: THREE.Group | null = null;
  private objectsGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private groupsById = new Map<string, THREE.Group>();
  private selectionBox: THREE.LineSegments;
  private selectionMaterial: THREE.LineBasicMaterial;
  private ghostMesh: THREE.Mesh;
  private ghostEdges: THREE.LineSegments;
  private ghostMaterial: THREE.MeshBasicMaterial;
  private ghostEdgeMaterial: THREE.LineBasicMaterial;

  private plan: DesignPlan | null = null;
  private theme: ThemeId;
  private selectedId: string | null = null;
  private drag: DragState | null = null;
  private dropPreview: DropPreviewState | null = null;
  private transition: CameraTransition | null = null;
  private resizeObserver: ResizeObserver;
  private raf = 0;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private lastHoverCheck = 0;
  private disposed = false;
  private firstFitDone = false;

  private boundPointerDown: (event: PointerEvent) => void;
  private boundPointerMove: (event: PointerEvent) => void;
  private boundPointerUp: (event: PointerEvent) => void;
  private boundPointerCancel: (event: PointerEvent) => void;
  private boundContextMenu: (event: Event) => void;
  private boundControlsStart: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, theme: ThemeId) {
    this.container = container;
    this.callbacks = callbacks;
    this.theme = theme;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = this.renderer.domElement;
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.outline = "none";
    canvas.style.touchAction = "none";
    canvas.setAttribute("aria-label", "Interactive 3D wedding venue");
    container.appendChild(canvas);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 600);
    this.camera.position.set(16, 16, 26);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.rotateSpeed = 0.65;
    this.controls.zoomSpeed = 0.85;
    this.controls.panSpeed = 0.8;
    this.controls.minDistance = 1.4;
    this.controls.maxDistance = 140;
    this.controls.minPolarAngle = 0.03;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.025;
    this.controls.screenSpacePanning = false;
    this.controls.target.set(0, 1, 0);

    this.boundControlsStart = () => {
      this.transition = null;
    };
    this.controls.addEventListener("start", this.boundControlsStart);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnvironment = new RoomEnvironment();
      this.envTexture = pmrem.fromScene(roomEnvironment, 0.04).texture;
      this.scene.environment = this.envTexture;
      this.scene.environmentIntensity = 0.45;
      roomEnvironment.dispose();
      pmrem.dispose();
    } catch {
      // Environment reflections are optional; direct lights still work.
    }

    this.scene.add(this.objectsGroup);
    this.scene.add(this.overlayGroup);

    // Selection outline
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    this.selectionMaterial = new THREE.LineBasicMaterial({ color: GOLD, depthTest: false, transparent: true, opacity: 0.95 });
    this.selectionBox = new THREE.LineSegments(new THREE.EdgesGeometry(unitBox), this.selectionMaterial);
    this.selectionBox.visible = false;
    this.selectionBox.renderOrder = 999;
    this.overlayGroup.add(this.selectionBox);

    // Drag/drop ghost
    this.ghostMaterial = new THREE.MeshBasicMaterial({
      color: GREEN,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.ghostEdgeMaterial = new THREE.LineBasicMaterial({ color: GREEN, transparent: true, opacity: 0.95, depthTest: false });
    this.ghostMesh = new THREE.Mesh(unitBox, this.ghostMaterial);
    this.ghostMesh.visible = false;
    this.ghostMesh.renderOrder = 900;
    this.ghostEdges = new THREE.LineSegments(new THREE.EdgesGeometry(unitBox), this.ghostEdgeMaterial);
    this.ghostEdges.visible = false;
    this.ghostEdges.renderOrder = 901;
    this.overlayGroup.add(this.ghostMesh, this.ghostEdges);
    unitBox.dispose();

    // Post-processing (bloom gives chandeliers, candles and fairy lights a glow)
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.14, 0.5, 0.9);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.composer.setSize(width, height);
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    // Listen on the container in the capture phase so object dragging runs
    // before OrbitControls sees the same pointerdown on the canvas.
    container.addEventListener("pointerdown", this.onPointerDownCapture, { capture: true });
    container.addEventListener("pointermove", this.onPointerMoveAny, { capture: true });
    window.addEventListener("pointerup", this.onPointerUpAny);
    window.addEventListener("pointercancel", this.onPointerCancelAny);
    canvas.addEventListener("contextmenu", this.onContextMenu);
    this.boundPointerDown = this.onPointerDownCapture;
    this.boundPointerMove = this.onPointerMoveAny;
    this.boundPointerUp = this.onPointerUpAny;
    this.boundPointerCancel = this.onPointerCancelAny;
    this.boundContextMenu = this.onContextMenu;

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.callbacks.onError("The 3D view lost its graphics context. Reload the page to continue.");
    });

    this.renderLoop();
  }

  /* ----------------------------- Events ----------------------------- */

  private onContextMenu = (event: Event) => {
    event.preventDefault();
  };

  private setPointerFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private groundPointAt(clientX: number, clientY: number): THREE.Vector3 | null {
    this.setPointerFromClient(clientX, clientY);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, out) ? out : null;
  }

  private pickObjectAt(clientX: number, clientY: number): string | null {
    if (!this.plan) return null;
    this.setPointerFromClient(clientX, clientY);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.objectsGroup.children, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      let objectId: string | null = null;
      let blocked = false;
      while (node) {
        if (node.userData?.nonInteractive === true) {
          blocked = true;
          break;
        }
        const id = node.userData?.objectId;
        if (typeof id === "string") {
          objectId = id;
          break;
        }
        node = node.parent;
      }
      if (!blocked && objectId) return objectId;
    }
    return null;
  }

  private onPointerDownCapture = (event: PointerEvent) => {
    if (event.button !== 0) return;
    if (!this.plan) return;
    const objectId = this.pickObjectAt(event.clientX, event.clientY);
    if (!objectId) return;
    const obj = this.plan.objects.find((o) => o.id === objectId);
    if (!obj) return;
    this.selectObject(objectId, true);
    if (obj.locked) {
      // Let OrbitControls handle the drag when the selected item is locked.
      return;
    }
    const point = this.groundPointAt(event.clientX, event.clientY);
    if (!point) return;
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.transition = null;
    this.controls.enabled = false;
    try {
      this.renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // ignore capture errors
    }
    this.renderer.domElement.style.cursor = "grabbing";
    this.drag = {
      objectId,
      pointerId: event.pointerId,
      offsetX: obj.x - (point.x + W / 2),
      offsetY: obj.y - (point.z + L / 2),
      originalX: obj.x,
      originalY: obj.y,
      currentX: obj.x,
      currentY: obj.y,
      valid: true,
      message: "",
      moved: false,
    };
  };

  private onPointerMoveAny = (event: PointerEvent) => {
    if (this.drag) {
      if (event.pointerId !== this.drag.pointerId) return;
      this.handleDragMove(event);
      return;
    }
    // hover cursor (throttled, only when not holding another mouse button)
    if (event.pointerType === "mouse" && event.buttons === 0 && this.plan && !this.dropPreview) {
      const now = performance.now();
      if (now - this.lastHoverCheck < 70) return;
      this.lastHoverCheck = now;
      const hit = this.pickObjectAt(event.clientX, event.clientY);
      this.renderer.domElement.style.cursor = hit ? "grab" : "default";
    }
  };

  private handleDragMove(event: PointerEvent): void {
    if (!this.drag || !this.plan) return;
    event.preventDefault();
    const point = this.groundPointAt(event.clientX, event.clientY);
    if (!point) return;
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const obj = this.plan.objects.find((o) => o.id === this.drag!.objectId);
    const group = this.groupsById.get(this.drag.objectId);
    if (!obj || !group) return;
    let nextX = point.x + W / 2 + this.drag.offsetX;
    let nextY = point.z + L / 2 + this.drag.offsetY;
    // Keep the preview near the venue, then snap to the 0.25m editing grid.
    nextX = snapToGrid(Math.max(-1, Math.min(W + 1, nextX)), GRID_SNAP_M);
    nextY = snapToGrid(Math.max(-1, Math.min(L + 1, nextY)), GRID_SNAP_M);
    const candidate: DesignObject = { ...obj, x: nextX, y: nextY };
    const check = validatePlacement(this.plan, candidate, { ignoreId: obj.id });
    group.position.set(nextX - W / 2, 0, nextY - L / 2);
    this.drag.currentX = nextX;
    this.drag.currentY = nextY;
    this.drag.valid = check.ok;
    this.drag.message = check.message;
    if (Math.hypot(nextX - this.drag.originalX, nextY - this.drag.originalY) > 0.04) {
      this.drag.moved = true;
    }
    this.updateSelectionBox();
    this.callbacks.onDragPreview({
      objectId: obj.id,
      x: nextX,
      y: nextY,
      valid: check.ok,
      message: check.message,
    });
  }

  private finishPointer(event: PointerEvent, cancelled: boolean): void {
    if (!this.drag) return;
    if (event.pointerId !== this.drag.pointerId) return;
    const drag = this.drag;
    this.drag = null;
    this.controls.enabled = true;
    try {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    this.renderer.domElement.style.cursor = "grab";
    const obj = this.plan?.objects.find((o) => o.id === drag.objectId);
    const group = this.groupsById.get(drag.objectId);
    const W = this.plan?.room.widthM ?? 0;
    const L = this.plan?.room.lengthM ?? 0;

    if (!drag.moved) {
      if (obj && group) group.position.set(drag.originalX - W / 2, 0, drag.originalY - L / 2);
      this.updateSelectionBox();
      this.callbacks.onDragPreview(null);
      return;
    }

    if (cancelled || !drag.valid) {
      if (group) group.position.set(drag.originalX - W / 2, 0, drag.originalY - L / 2);
      this.updateSelectionBox();
      this.callbacks.onDragPreview(null);
      this.callbacks.onBlocked(cancelled ? "Move cancelled." : drag.message || "That position is blocked.");
      return;
    }

    this.callbacks.onDragPreview(null);
    this.callbacks.onCommitMove(drag.objectId, drag.currentX, drag.currentY);
  }

  private onPointerUpAny = (event: PointerEvent) => {
    this.finishPointer(event, false);
  };

  private onPointerCancelAny = (event: PointerEvent) => {
    this.finishPointer(event, true);
  };

  /* ----------------------------- Scene updates ----------------------------- */

  setPlan(plan: DesignPlan, options: { fitCamera?: boolean; keepSelection?: string | null } = {}): void {
    const previousId = this.plan?.designId;
    const planChanged = previousId !== plan.designId;
    this.plan = plan;
    this.rebuildVenue();
    const keepId = options.keepSelection !== undefined ? options.keepSelection : this.selectedId;
    this.rebuildObjects(keepId && plan.objects.some((o) => o.id === keepId) ? keepId : null);
    const shouldFit = options.fitCamera ?? (planChanged || !this.firstFitDone);
    if (shouldFit) {
      this.firstFitDone = true;
      this.setCameraPreset("overview", false);
    }
  }

  setTheme(theme: ThemeId): void {
    if (this.theme === theme) return;
    this.theme = theme;
    if (this.plan) this.rebuildVenue();
  }

  private rebuildVenue(): void {
    if (!this.plan) return;
    if (this.venueRoot) {
      this.scene.remove(this.venueRoot);
      disposeUnownedGroup(this.venueRoot);
      this.venueRoot = null;
    }
    if (this.lightsGroup) {
      this.scene.remove(this.lightsGroup);
      this.lightsGroup.traverse((obj: any) => {
        if (obj.isLight && obj.shadow?.map) obj.shadow.map.dispose?.();
      });
      this.lightsGroup = null;
    }
    const result = buildVenue(this.plan, this.theme, this.materials);
    this.venueRoot = result.root;
    this.lightsGroup = result.lights;
    this.scene.add(result.root);
    this.scene.add(result.lights);
    this.scene.background = result.background;
    this.scene.fog = result.fog;
    this.renderer.toneMappingExposure = result.exposure;
    this.scene.environmentIntensity = result.envIntensity;
    if (this.bloomPass) {
      this.bloomPass.strength = result.bloom;
      this.bloomPass.threshold = 0.9;
      this.bloomPass.radius = 0.5;
    }
  }

  private rebuildObjects(selectedId: string | null): void {
    if (!this.plan) return;
    for (const child of [...this.objectsGroup.children]) {
      this.objectsGroup.remove(child);
      disposeUnownedGroup(child);
    }
    this.groupsById.clear();
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const env = makeBuilderEnv(
      this.theme,
      this.plan.room.openSky ? 6 : this.plan.room.ceilingHeightM ?? 4.5,
      this.plan.room.openSky
    );
    for (const obj of this.plan.objects) {
      const group = buildObjectGroup(obj, env);
      if (obj.rotation) group.rotation.y = -THREE.MathUtils.degToRad(obj.rotation);
      group.position.set(obj.x - W / 2, 0, obj.y - L / 2);
      this.objectsGroup.add(group);
      this.groupsById.set(obj.id, group);
    }
    this.selectedId = selectedId;
    this.selectionBox.visible = false;
    if (selectedId) {
      this.selectedId = selectedId;
      this.updateSelectionBox();
    }
    if (this.dropPreview) {
      // a rebuilt scene invalidates any in-flight drag/drop preview
      this.clearDropPreview();
    }
  }

  selectObject(objectId: string | null, emit = true): void {
    this.selectedId = objectId;
    this.updateSelectionBox();
    if (emit) this.callbacks.onSelect(objectId);
  }

  getSelectedId(): string | null {
    return this.selectedId;
  }

  private updateSelectionBox(): void {
    if (!this.plan || !this.selectedId) {
      this.selectionBox.visible = false;
      return;
    }
    const obj = this.plan.objects.find((o) => o.id === this.selectedId);
    const group = this.groupsById.get(this.selectedId);
    if (!obj || !group) {
      this.selectionBox.visible = false;
      return;
    }
    const h = Math.max(0.22, obj.heightM ?? 1);
    this.selectionBox.visible = true;
    this.selectionBox.position.set(group.position.x, h / 2 + 0.02, group.position.z);
    this.selectionBox.rotation.set(0, group.rotation.y, 0);
    this.selectionBox.scale.set(obj.width + 0.08, h + 0.04, obj.depth + 0.08);
    let color = GOLD;
    if (this.drag && this.drag.objectId === this.selectedId && !this.drag.valid) color = RED;
    this.selectionMaterial.color.setHex(color);
  }

  /* ----------------------------- Camera ----------------------------- */

  private presetVectors(preset: CameraPreset): { position: THREE.Vector3; target: THREE.Vector3 } {
    const W = this.plan?.room.widthM ?? 24;
    const L = this.plan?.room.lengthM ?? 18;
    const stage = this.plan?.objects.find((o) => o.type === "stage");
    const stageZ = stage ? stage.y - L / 2 : -L / 2 + 3;
    const stageFront = stage ? stage.y + stage.depth / 2 - L / 2 : -L / 2 + 3;
    switch (preset) {
      case "stage":
        return {
          position: new THREE.Vector3(W * 0.06, 3.15, L * 0.34),
          target: new THREE.Vector3(0, Math.min(2.1, (this.plan?.room.ceilingHeightM ?? 4.5) * 0.4), stageZ + 0.8),
        };
      case "audience":
        return {
          position: new THREE.Vector3(W * 0.04, 2.55, stageFront + 0.5),
          target: new THREE.Vector3(0, 0.85, L * 0.08),
        };
      case "top":
        return {
          position: new THREE.Vector3(0.001, Math.max(W, L) * 1.4, L * 0.04),
          target: new THREE.Vector3(0, 0, -L * 0.02),
        };
      case "entrance":
        return {
          position: new THREE.Vector3(W * 0.14, 2.55, L * 0.43),
          target: new THREE.Vector3(0, 1.45, -L * 0.18),
        };
      case "overview":
      default:
        return {
          position: new THREE.Vector3(W * 0.32, Math.max(12.2, L * 0.7, W * 0.4), L * 0.95 + Math.max(5.5, W * 0.2)),
          target: new THREE.Vector3(0, 0.85, -L * 0.04),
        };
    }
  }

  private startTransition(toPos: THREE.Vector3, toTarget: THREE.Vector3, duration = 750): void {
    this.transition = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      startTime: performance.now() / 1000,
      duration: duration / 1000,
    };
  }

  setCameraPreset(preset: CameraPreset, animate = true): void {
    const { position, target } = this.presetVectors(preset);
    if (!animate) {
      this.transition = null;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }
    this.startTransition(position, target, 850);
  }

  focusObject(objectId: string): void {
    const group = this.groupsById.get(objectId);
    const obj = this.plan?.objects.find((o) => o.id === objectId);
    if (!group || !obj || !this.plan) return;
    const center = new THREE.Vector3(group.position.x, Math.max(0.8, Math.min(2.4, (obj.heightM ?? 1) * 0.65)), group.position.z);
    const radius = Math.max(obj.width, obj.depth, obj.heightM ?? 1);
    const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
    if (dir.y < 0.35) dir.set(0.25, 0.75, 0.6).normalize();
    const dist = Math.max(3.6, radius * 2.7);
    const pos = center.clone().add(dir.multiplyScalar(dist));
    this.startTransition(pos, center, 620);
  }

  private updateTransition(nowSeconds: number): void {
    if (!this.transition) return;
    const tr = this.transition;
    const t = Math.min(1, Math.max(0, (nowSeconds - tr.startTime) / tr.duration));
    const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    this.camera.position.lerpVectors(tr.fromPos, tr.toPos, eased);
    this.controls.target.lerpVectors(tr.fromTarget, tr.toTarget, eased);
    if (t >= 1) this.transition = null;
  }

  /* ----------------------------- Drag/drop from library ----------------------------- */

  previewDrop(item: LibraryItem, clientX: number, clientY: number): DropPreviewState | null {
    if (!this.plan) return null;
    const point = this.groundPointAt(clientX, clientY);
    if (!point) return null;
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const x = snapToGrid(Math.max(0, Math.min(W, point.x + W / 2)));
    const y = snapToGrid(Math.max(0, Math.min(L, point.z + L / 2)));
    const template = libraryTemplate(item);
    const candidate: DesignObject = { ...template, x, y };
    const check = validatePlacement(this.plan, candidate);
    const h = Math.max(0.3, item.height);
    const wx = x - W / 2;
    const wz = y - L / 2;
    this.ghostMesh.visible = true;
    this.ghostEdges.visible = true;
    this.ghostMesh.position.set(wx, h / 2 + 0.03, wz);
    this.ghostMesh.scale.set(item.width, h, item.depth);
    this.ghostEdges.position.copy(this.ghostMesh.position);
    this.ghostEdges.scale.copy(this.ghostMesh.scale);
    const color = check.ok ? GREEN : RED;
    this.ghostMaterial.color.setHex(color);
    this.ghostEdgeMaterial.color.setHex(color);
    this.dropPreview = { item, x, y, valid: check.ok, message: check.message };
    return this.dropPreview;
  }

  getDropPreview(): DropPreviewState | null {
    return this.dropPreview;
  }

  clearDropPreview(): void {
    this.dropPreview = null;
    this.ghostMesh.visible = false;
    this.ghostEdges.visible = false;
  }

  /* ----------------------------- Render loop ----------------------------- */

  private renderLoop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.renderLoop);
    this.updateTransition(performance.now() / 1000);
    this.controls.update();
    this.updateSelectionBox();
    if (this.composer) {
      try {
        this.composer.render();
      } catch {
        this.composer = null;
        this.bloomPass = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setSize(width, height);
    }
  }

  /* ----------------------------- Cleanup ----------------------------- */

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    this.container.removeEventListener("pointerdown", this.boundPointerDown, { capture: true } as any);
    this.container.removeEventListener("pointermove", this.boundPointerMove, { capture: true } as any);
    window.removeEventListener("pointerup", this.boundPointerUp);
    window.removeEventListener("pointercancel", this.boundPointerCancel);
    canvas.removeEventListener("contextmenu", this.boundContextMenu);
    this.controls.removeEventListener("start", this.boundControlsStart);
    this.controls.dispose();
    if (this.venueRoot) disposeUnownedGroup(this.venueRoot);
    for (const child of this.objectsGroup.children) disposeUnownedGroup(child);
    if (this.lightsGroup) {
      this.lightsGroup.traverse((obj: any) => {
        if (obj.isLight && obj.shadow?.map) obj.shadow.map.dispose?.();
      });
    }
    if (this.bloomPass) {
      try {
        this.bloomPass.dispose();
      } catch {
        // ignore
      }
    }
    if (this.composer) {
      try {
        (this.composer as any).dispose?.();
      } catch {
        // ignore
      }
    }
    if (this.envTexture) this.envTexture.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
