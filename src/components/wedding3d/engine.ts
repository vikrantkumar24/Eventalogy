import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { buildObjectGroup, makeBuilderEnv } from "./objectBuilders";
import { applyScenePalette, boxGeo, disposeUnownedGroup, getMaterials } from "./sceneKit";
import { DEFAULT_PALETTE_ID, isPaletteId } from "./palettes";
import {
  buildGuestFlowPaths,
  buildZoneRects,
  computeSoundCoverage,
  coverageToCanvas,
  findSpeakers,
  speakerDirection,
  ZONE_META,
  type FlowPath,
  type ZoneKind,
  type ZoneRect,
} from "./insights";
import type { SoundSpatial } from "./soundPreview";
import type {
  CatalogComponent,
  CustomComponent,
  DesignObject,
  DesignPlan,
  LibraryItem,
  ThemeId,
} from "./types";
import { buildVenue } from "./venueBuilder";
import {
  footprintOfObject,
  GRID_SNAP_M,
  libraryTemplate,
  snapToGrid,
  validatePlacement,
} from "./validation";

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
  onWalkModeChange?: (active: boolean) => void;
}

export type WalkButton = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight";

interface FlowAnimation {
  points: Array<{ x: number; z: number; cum: number }>;
  total: number;
  markers: Array<{ mesh: THREE.Mesh; offset: number }>;
  speed: number;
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
const EYE_HEIGHT = 1.65;
const WALK_RADIUS = 0.32;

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
  private paletteId: string = DEFAULT_PALETTE_ID;
  private selectedId: string | null = null;
  private readOnly = false;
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

  // Insights overlays (zones / guest flow / sound coverage)
  private zonesGroup = new THREE.Group();
  private flowGroup = new THREE.Group();
  private soundGroup = new THREE.Group();
  private zonesVisible = false;
  private flowVisible = false;
  private soundVisible = false;
  private soundTexture: THREE.CanvasTexture | null = null;
  private unitPlane = new THREE.PlaneGeometry(1, 1);
  private flowArrowGeo: THREE.ConeGeometry | null = null;
  private zoneFillMaterials = new Map<ZoneKind, THREE.MeshBasicMaterial>();
  private zoneLineMaterials = new Map<ZoneKind, THREE.LineBasicMaterial>();
  private flowRibbonPrimary: THREE.MeshBasicMaterial | null = null;
  private flowRibbonSecondary: THREE.MeshBasicMaterial | null = null;
  private flowArrowPrimary: THREE.MeshBasicMaterial | null = null;
  private flowArrowSecondary: THREE.MeshBasicMaterial | null = null;
  private soundOverlayMat: THREE.MeshBasicMaterial | null = null;
  private soundWedgeMat: THREE.LineBasicMaterial | null = null;
  private flowAnimations: FlowAnimation[] = [];
  private flowClock = 0;

  // First-person walkthrough
  private walkMode = false;
  private walkPos = new THREE.Vector3();
  private walkYaw = 0;
  private walkPitch = 0;
  private walkBob = 0;
  private savedOrbit: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private walkKeys = new Set<string>();
  private walkButtons: Record<WalkButton, boolean> = {
    forward: false,
    back: false,
    left: false,
    right: false,
    turnLeft: false,
    turnRight: false,
  };
  private walkLookPointerId: number | null = null;
  private walkLookLastX = 0;
  private walkLookLastY = 0;
  private walkColliders: Array<{ x: number; y: number; width: number; depth: number }> = [];
  private lastRenderTime = 0;

  // Quality guardrails + animated concert lighting
  private lowPower = false;
  private reducedMotion = false;
  private maxPixelRatio = 1.75;
  private useComposer = true;
  private perfTuned = false;
  private perfFrames = 0;
  private perfTime = 0;
  private animatedBeams: THREE.Object3D[] = [];
  private customComponents = new Map<string, CustomComponent>();
  private catalogComponents = new Map<string, CatalogComponent>();

  constructor(container: HTMLElement, callbacks: EngineCallbacks, theme: ThemeId) {
    this.container = container;
    this.callbacks = callbacks;
    this.theme = theme;
    const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    const cores =
      typeof navigator !== "undefined" && typeof navigator.hardwareConcurrency === "number"
        ? navigator.hardwareConcurrency
        : 8;
    this.lowPower = coarse || cores <= 4;
    this.reducedMotion =
      typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.maxPixelRatio = this.lowPower ? 1.2 : 1.75;
    applyScenePalette(this.paletteId);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    // three r188 removed PCFSoftShadowMap; PCFShadowMap is the supported soft-ish shadow type.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = this.renderer.domElement;
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.outline = "none";
    canvas.style.touchAction = "none";
    canvas.setAttribute("aria-label", "Interactive 3D event venue");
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
    this.zonesGroup.visible = false;
    this.flowGroup.visible = false;
    this.soundGroup.visible = false;
    this.overlayGroup.add(this.zonesGroup, this.flowGroup, this.soundGroup);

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

    // Post-processing (bloom gives chandeliers, candles and fairy lights a glow).
    // Skipped on low-power/mobile devices to keep interactions smooth.
    try {
      if (this.lowPower) throw new Error("Skip bloom on low-power devices");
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
    window.addEventListener("keydown", this.onWalkKeyDown);
    window.addEventListener("keyup", this.onWalkKeyUp);
    window.addEventListener("blur", this.onWalkWindowBlur);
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

    this.lastRenderTime = performance.now() / 1000;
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
    if (this.walkMode) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      this.transition = null;
      this.walkLookPointerId = event.pointerId;
      this.walkLookLastX = event.clientX;
      this.walkLookLastY = event.clientY;
      try {
        this.renderer.domElement.setPointerCapture(event.pointerId);
      } catch {
        // ignore capture errors
      }
      this.renderer.domElement.style.cursor = "grabbing";
      return;
    }
    if (!this.plan) return;
    const objectId = this.pickObjectAt(event.clientX, event.clientY);
    if (!objectId) return;
    const obj = this.plan.objects.find((o) => o.id === objectId);
    if (!obj) return;
    this.selectObject(objectId, true);
    if (this.readOnly || obj.locked) {
      // Read-only 3D view or locked item: let OrbitControls handle the drag.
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
    if (this.walkMode) {
      if (this.walkLookPointerId !== null && event.pointerId === this.walkLookPointerId) {
        event.preventDefault();
        const dx = event.clientX - this.walkLookLastX;
        const dy = event.clientY - this.walkLookLastY;
        this.walkLookLastX = event.clientX;
        this.walkLookLastY = event.clientY;
        this.walkYaw -= dx * 0.0032;
        this.walkPitch = Math.max(-0.78, Math.min(0.82, this.walkPitch - dy * 0.0028));
        this.applyWalkCamera();
      }
      return;
    }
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
      this.renderer.domElement.style.cursor = !this.readOnly && hit ? "grab" : "default";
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
    if (this.walkMode) {
      if (this.walkLookPointerId === event.pointerId) {
        this.walkLookPointerId = null;
        try {
          this.renderer.domElement.releasePointerCapture(event.pointerId);
        } catch {
          // ignore
        }
        this.renderer.domElement.style.cursor = "default";
      }
      return;
    }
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
    if (planChanged && this.walkMode) this.exitWalkthrough();
    this.plan = plan;
    const nextPalette = isPaletteId(plan.style?.paletteId) ? plan.style!.paletteId : DEFAULT_PALETTE_ID;
    if (nextPalette !== this.paletteId) {
      this.paletteId = nextPalette;
      applyScenePalette(nextPalette);
    }
    this.rebuildVenue();
    const keepId = options.keepSelection !== undefined ? options.keepSelection : this.selectedId;
    this.rebuildObjects(keepId && plan.objects.some((o) => o.id === keepId) ? keepId : null);
    this.walkColliders = this.collectWalkColliders(plan);
    this.refreshInsightsOverlays();
    const shouldFit = options.fitCamera ?? (planChanged || !this.firstFitDone);
    if (shouldFit && !this.walkMode) {
      this.firstFitDone = true;
      this.setCameraPreset("overview", false);
    }
  }

  /** View-only mode: orbit/walkthrough still work, but objects cannot be dragged. */
  setReadOnly(value: boolean): void {
    this.readOnly = value;
    if (value && this.drag) {
      const drag = this.drag;
      this.drag = null;
      this.controls.enabled = true;
      const W = this.plan?.room.widthM ?? 0;
      const L = this.plan?.room.lengthM ?? 0;
      const group = this.groupsById.get(drag.objectId);
      if (group) group.position.set(drag.originalX - W / 2, 0, drag.originalY - L / 2);
      this.updateSelectionBox();
      this.callbacks.onDragPreview(null);
    }
    if (value) this.renderer.domElement.style.cursor = "default";
  }

  setTheme(theme: ThemeId): void {
    if (this.theme === theme) return;
    this.theme = theme;
    if (this.plan) this.rebuildVenue();
  }

  /** Provides parametric custom component specs used to render custom_component objects. */
  setCustomComponents(components: CustomComponent[]): void {
    const next = new Map<string, CustomComponent>();
    for (const component of components || []) {
      if (component?.componentId) next.set(component.componentId, component);
    }
    this.customComponents = next;
    if (
      this.plan &&
      this.plan.objects.some((o) => o.type === "custom_component" || o.metadata?.customComponentId)
    ) {
      this.rebuildObjects(this.selectedId);
    }
  }

  /** Provides public backend catalog components (geometry + material) for catalog objects. */
  setCatalogComponents(components: CatalogComponent[]): void {
    const next = new Map<string, CatalogComponent>();
    for (const component of components || []) {
      if (component?.componentId) next.set(component.componentId, component);
    }
    this.catalogComponents = next;
    if (
      this.plan &&
      this.plan.objects.some(
        (o) => o.metadata?.catalogComponentId || String(o.type || "").startsWith("catalog_")
      )
    ) {
      this.rebuildObjects(this.selectedId);
    }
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
    const result = buildVenue(this.plan, this.theme, this.materials, { lowPower: this.lowPower });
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
    this.animatedBeams = [];
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const env = makeBuilderEnv(
      this.theme,
      this.plan.room.openSky ? 6 : this.plan.room.ceilingHeightM ?? 4.5,
      this.plan.room.openSky,
      this.plan.eventType || "wedding"
    );
    env.customComponents = this.customComponents;
    env.catalogComponents = this.catalogComponents;
    for (const obj of this.plan.objects) {
      const group = buildObjectGroup(obj, env);
      if (obj.rotation) group.rotation.y = -THREE.MathUtils.degToRad(obj.rotation);
      group.position.set(obj.x - W / 2, 0, obj.y - L / 2);
      group.traverse((child) => {
        if (child.userData?.beamAnim) this.animatedBeams.push(child);
      });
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
    if (this.walkMode) return;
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
    if (this.walkMode) return;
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

  /* ----------------------------- Walkthrough ----------------------------- */

  private collectWalkColliders(plan: DesignPlan): Array<{ x: number; y: number; width: number; depth: number }> {
    return plan.objects
      .filter((o) => {
        if (o.type === "standing_area" || o.type === "dance_floor") return false;
        if (o.layer === "circulation") return false;
        if ((o.heightM ?? 1) <= 0.12) return false;
        return true;
      })
      .map((o) => footprintOfObject(o));
  }

  private walkCanStand(px: number, py: number): boolean {
    if (!this.plan) return false;
    const { widthM: W, lengthM: L } = this.plan.room;
    if (px < WALK_RADIUS || px > W - WALK_RADIUS || py < WALK_RADIUS || py > L - WALK_RADIUS) return false;
    const notch = this.plan.room.shape === "l_shape" ? this.plan.room.notch : undefined;
    if (notch && notch.widthM > 0 && notch.depthM > 0) {
      const nx = W - notch.widthM;
      const ny = notch.depthM;
      if (px > nx - WALK_RADIUS && py < ny + WALK_RADIUS) return false;
    }
    for (const c of this.walkColliders) {
      if (
        px > c.x - WALK_RADIUS &&
        px < c.x + c.width + WALK_RADIUS &&
        py > c.y - WALK_RADIUS &&
        py < c.y + c.depth + WALK_RADIUS
      ) {
        return false;
      }
    }
    return true;
  }

  enterWalkthrough(): void {
    if (!this.plan || this.walkMode) return;
    this.walkColliders = this.collectWalkColliders(this.plan);
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const stage = this.plan.objects.find((o) => o.type === "stage");
    const candidates: Array<[number, number]> = [
      [W / 2, L - 2.2],
      [W / 2 - W * 0.14, L - 2.5],
      [W / 2 + W * 0.14, L - 2.5],
      [W * 0.28, L - 2.6],
      [W * 0.72, L - 2.6],
      [W / 2, L * 0.78],
      [W * 0.24, L * 0.62],
      [W * 0.76, L * 0.62],
    ];
    let spawn = candidates.find(([x, y]) => this.walkCanStand(x, y));
    if (!spawn) {
      outer: for (let y = L - 1.2; y >= 0.8; y -= 0.5) {
        for (let x = W / 2; x <= W - 0.5; x += 0.5) {
          if (this.walkCanStand(x, y)) {
            spawn = [x, y];
            break outer;
          }
          if (this.walkCanStand(W - x, y)) {
            spawn = [W - x, y];
            break outer;
          }
        }
      }
    }
    if (!spawn) spawn = [W / 2, L - 1];
    const [spawnX, spawnY] = spawn;
    this.savedOrbit = {
      position: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };
    this.walkMode = true;
    this.walkKeys.clear();
    this.walkButtons = { forward: false, back: false, left: false, right: false, turnLeft: false, turnRight: false };
    this.walkLookPointerId = null;
    this.walkPos.set(spawnX - W / 2, EYE_HEIGHT, spawnY - L / 2);
    const targetX = stage ? stage.x : W / 2;
    const targetY = stage ? Math.max(1.2, stage.y) : Math.max(1.2, L * 0.25);
    this.walkYaw = Math.atan2(-(targetX - spawnX), -(targetY - spawnY));
    this.walkPitch = 0.015;
    this.walkBob = 0;
    this.transition = null;
    this.controls.enabled = false;
    this.clearDropPreview();
    this.drag = null;
    if (this.selectedId) this.selectObject(null, true);
    this.camera.fov = 68;
    this.camera.near = 0.05;
    this.camera.updateProjectionMatrix();
    this.camera.rotation.order = "YXZ";
    this.lastRenderTime = performance.now() / 1000;
    this.zonesGroup.visible = false;
    this.flowGroup.visible = false;
    this.soundGroup.visible = false;
    this.applyWalkCamera();
    this.renderer.domElement.style.cursor = "grab";
    this.callbacks.onWalkModeChange?.(true);
  }

  exitWalkthrough(): void {
    if (!this.walkMode) return;
    this.walkMode = false;
    this.walkKeys.clear();
    this.walkButtons = { forward: false, back: false, left: false, right: false, turnLeft: false, turnRight: false };
    this.walkLookPointerId = null;
    this.renderer.domElement.style.cursor = "default";
    this.controls.enabled = true;
    this.camera.fov = 44;
    this.camera.near = 0.1;
    this.camera.updateProjectionMatrix();
    if (this.savedOrbit) {
      this.camera.position.copy(this.savedOrbit.position);
      this.controls.target.copy(this.savedOrbit.target);
      this.savedOrbit = null;
      this.controls.update();
    }
    this.transition = null;
    this.zonesGroup.visible = this.zonesVisible;
    this.flowGroup.visible = this.flowVisible && this.flowAnimations.length > 0;
    this.soundGroup.visible = this.soundVisible;
    this.callbacks.onWalkModeChange?.(false);
  }

  toggleWalkthrough(): void {
    if (this.walkMode) this.exitWalkthrough();
    else this.enterWalkthrough();
  }

  isWalkthroughActive(): boolean {
    return this.walkMode;
  }

  setWalkButton(button: WalkButton, pressed: boolean): void {
    if (!this.walkMode) return;
    this.walkButtons[button] = pressed;
  }

  private applyWalkCamera(): void {
    const bob = Math.abs(Math.sin(this.walkBob)) * 0.022;
    this.camera.position.set(this.walkPos.x, EYE_HEIGHT + bob, this.walkPos.z);
    this.camera.rotation.order = "YXZ";
    this.camera.rotation.set(this.walkPitch, this.walkYaw, 0);
  }

  private updateWalk(dt: number): void {
    if (!this.plan) return;
    const keys = this.walkKeys;
    const b = this.walkButtons;
    const turn =
      (keys.has("ArrowLeft") || keys.has("KeyQ") ? 1 : 0) -
      (keys.has("ArrowRight") || keys.has("KeyE") ? 1 : 0) +
      (b.turnLeft ? 1 : 0) -
      (b.turnRight ? 1 : 0);
    this.walkYaw += turn * 1.6 * dt;

    let forward =
      (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
      (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) +
      (b.forward ? 1 : 0) -
      (b.back ? 1 : 0);
    let strafe =
      (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0) + (b.right ? 1 : 0) - (b.left ? 1 : 0);

    if (forward !== 0 || strafe !== 0) {
      const len = Math.hypot(forward, strafe);
      forward /= len;
      strafe /= len;
      const speed = 3.1;
      const fx = -Math.sin(this.walkYaw);
      const fz = -Math.cos(this.walkYaw);
      const rx = Math.cos(this.walkYaw);
      const rz = -Math.sin(this.walkYaw);
      const dx = (fx * forward + rx * strafe) * speed * dt;
      const dz = (fz * forward + rz * strafe) * speed * dt;
      const W = this.plan.room.widthM;
      const L = this.plan.room.lengthM;
      const px = this.walkPos.x + W / 2;
      const py = this.walkPos.z + L / 2;
      let nx = px;
      let ny = py;
      let moved = false;
      if (this.walkCanStand(px + dx, py + dz)) {
        nx = px + dx;
        ny = py + dz;
        moved = true;
      } else if (this.walkCanStand(px + dx, py)) {
        nx = px + dx;
        moved = true;
      } else if (this.walkCanStand(px, py + dz)) {
        ny = py + dz;
        moved = true;
      }
      if (moved) {
        this.walkPos.x = nx - W / 2;
        this.walkPos.z = ny - L / 2;
        this.walkBob += dt * 8.4;
      }
    }
    this.applyWalkCamera();
  }

  private onWalkKeyDown = (event: KeyboardEvent) => {
    if (!this.walkMode) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }
    const codes = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    if (!codes.includes(event.code)) return;
    event.preventDefault();
    this.walkKeys.add(event.code);
  };

  private onWalkKeyUp = (event: KeyboardEvent) => {
    if (!this.walkMode) return;
    this.walkKeys.delete(event.code);
  };

  private onWalkWindowBlur = () => {
    this.walkKeys.clear();
    this.walkButtons = { forward: false, back: false, left: false, right: false, turnLeft: false, turnRight: false };
    this.walkLookPointerId = null;
  };

  /** Spatial pose of the current camera relative to the nearest speaker / stage for sound preview. */
  getAudioSpatial(): SoundSpatial {
    const plan = this.plan;
    if (!plan) return { pan: 0, proximity: 0.5 };
    const W = plan.room.widthM;
    const L = plan.room.lengthM;
    this.camera.updateMatrixWorld();
    const camPos = new THREE.Vector3().setFromMatrixPosition(this.camera.matrixWorld);
    const speakers = findSpeakers(plan);
    let srcX = 0;
    let srcZ = -L / 2 + 1.5;
    if (speakers.length > 0) {
      let best = speakers[0];
      let bestD = Infinity;
      for (const s of speakers) {
        const sx = s.x - W / 2;
        const sz = s.y - L / 2;
        const d = Math.hypot(sx - camPos.x, sz - camPos.z);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      srcX = best.x - W / 2;
      srcZ = best.y - L / 2;
    } else {
      const stage = plan.objects.find((o) => o.type === "stage");
      if (stage) {
        srcX = stage.x - W / 2;
        srcZ = stage.y - L / 2;
      }
    }
    const dx = srcX - camPos.x;
    const dz = srcZ - camPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) return { pan: 0, proximity: 1 };
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    right.y = 0;
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const pan = Math.max(-1, Math.min(1, (dx * right.x + dz * right.z) / dist));
    const span = Math.max(W, L);
    const proximity = Math.max(0, Math.min(1, 1 - dist / (span * 0.65)));
    return { pan, proximity };
  }

  /* ----------------------------- Exports ----------------------------- */

  /**
   * Captures the current 3D canvas (current camera, no UI chrome) as a PNG data URL.
   * Selection/ghost helpers are always hidden; overlay heatmaps only show when requested.
   */
  captureScreenshot(options: { includeOverlays?: boolean } = {}): string | null {
    if (this.disposed) return null;
    const canvas = this.renderer.domElement;
    if (!canvas) return null;
    const includeOverlays = options.includeOverlays === true;
    const prev = {
      selection: this.selectionBox.visible,
      ghost: this.ghostMesh.visible,
      ghostEdges: this.ghostEdges.visible,
      zones: this.zonesGroup.visible,
      flow: this.flowGroup.visible,
      sound: this.soundGroup.visible,
    };
    this.selectionBox.visible = false;
    this.ghostMesh.visible = false;
    this.ghostEdges.visible = false;
    if (!includeOverlays) {
      this.zonesGroup.visible = false;
      this.flowGroup.visible = false;
      this.soundGroup.visible = false;
    }
    let dataUrl: string | null = null;
    try {
      // Render immediately before reading pixels so the WebGL buffer is still valid.
      if (this.composer && this.useComposer) {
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
      dataUrl = canvas.toDataURL("image/png");
    } catch {
      dataUrl = null;
    } finally {
      this.selectionBox.visible = prev.selection;
      this.ghostMesh.visible = prev.ghost;
      this.ghostEdges.visible = prev.ghostEdges;
      this.zonesGroup.visible = prev.zones;
      this.flowGroup.visible = prev.flow;
      this.soundGroup.visible = prev.sound;
    }
    return dataUrl;
  }

  /**
   * Browser-side styled GLB export from the current Three.js scene (materials/geometry).
   * Excludes overlays, lights, helpers, sky domes, outer ground and additive beams.
   */
  async exportStyledGlb(): Promise<ArrayBuffer | null> {
    if (this.disposed || !this.plan) return null;
    const exportRoot = new THREE.Group();
    exportRoot.name = "EventalogyStyledPlan";
    const cloneForExport = (source: THREE.Object3D | null): THREE.Object3D | null => {
      if (!source) return null;
      const clone = source.clone(true);
      const remove: THREE.Object3D[] = [];
      clone.traverse((obj: any) => {
        if (obj.isLight || obj.isCamera || obj.isLine || obj.isPoints || obj.isSprite) {
          remove.push(obj);
          return;
        }
        if (!obj.isMesh) return;
        const mat = obj.material as THREE.Material | THREE.Material[] | undefined;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
        if (
          mats.some(
            (m: any) => m?.transparent && (m.blending === THREE.AdditiveBlending || m.blending === THREE.CustomBlending)
          )
        ) {
          remove.push(obj);
          return;
        }
        const geo = obj.geometry as THREE.BufferGeometry | undefined;
        if (geo) {
          if (!geo.boundingSphere) geo.computeBoundingSphere();
          if ((geo.boundingSphere?.radius ?? 0) > 80) {
            remove.push(obj); // large sky dome / outer ground planes
          }
        }
      });
      for (const obj of remove) obj.parent?.remove(obj);
      return clone;
    };
    const venueClone = cloneForExport(this.venueRoot);
    const objectsClone = cloneForExport(this.objectsGroup);
    if (venueClone) exportRoot.add(venueClone);
    if (objectsClone) exportRoot.add(objectsClone);
    if (exportRoot.children.length === 0) return null;
    try {
      const exporter = new GLTFExporter();
      const result = await exporter.parseAsync(exportRoot, {
        binary: true,
        onlyVisible: true,
        maxTextureSize: 1024,
      });
      return result instanceof ArrayBuffer ? result : null;
    } catch {
      return null;
    }
  }

  /* ----------------------------- Insight overlays ----------------------------- */

  setZonesVisible(visible: boolean): void {
    this.zonesVisible = visible;
    if (visible) this.rebuildZonesOverlay();
    else {
      this.clearGroup(this.zonesGroup);
      this.zonesGroup.visible = false;
    }
  }

  setFlowVisible(visible: boolean): void {
    this.flowVisible = visible;
    if (visible) this.rebuildFlowOverlay();
    else {
      this.clearGroup(this.flowGroup);
      this.flowAnimations = [];
      this.flowGroup.visible = false;
    }
  }

  setSoundVisible(visible: boolean): void {
    this.soundVisible = visible;
    if (visible) this.rebuildSoundOverlay();
    else {
      this.clearGroup(this.soundGroup);
      this.soundGroup.visible = false;
      this.disposeSoundTexture();
    }
  }

  private refreshInsightsOverlays(): void {
    if (this.zonesVisible) this.rebuildZonesOverlay();
    else {
      this.clearGroup(this.zonesGroup);
      this.zonesGroup.visible = false;
    }
    if (this.flowVisible) this.rebuildFlowOverlay();
    else {
      this.clearGroup(this.flowGroup);
      this.flowAnimations = [];
      this.flowGroup.visible = false;
    }
    if (this.soundVisible) this.rebuildSoundOverlay();
    else {
      this.clearGroup(this.soundGroup);
      this.soundGroup.visible = false;
      this.disposeSoundTexture();
    }
  }

  private clearGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      disposeUnownedGroup(child);
    }
  }

  private zoneFillMaterial(kind: ZoneKind): THREE.MeshBasicMaterial {
    let material = this.zoneFillMaterials.get(kind);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        color: ZONE_META[kind].hex,
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.zoneFillMaterials.set(kind, material);
    }
    return material;
  }

  private zoneLineMaterial(kind: ZoneKind): THREE.LineBasicMaterial {
    let material = this.zoneLineMaterials.get(kind);
    if (!material) {
      material = new THREE.LineBasicMaterial({
        color: ZONE_META[kind].hex,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      this.zoneLineMaterials.set(kind, material);
    }
    return material;
  }

  private rebuildZonesOverlay(): void {
    if (!this.plan) return;
    this.clearGroup(this.zonesGroup);
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const rects = buildZoneRects(this.plan);
    const byKind = new Map<ZoneKind, ZoneRect[]>();
    for (const rect of rects) {
      const list = byKind.get(rect.kind) || [];
      list.push(rect);
      byKind.set(rect.kind, list);
      const mesh = new THREE.Mesh(this.unitPlane, this.zoneFillMaterial(rect.kind));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(rect.x + rect.width / 2 - W / 2, 0.036, rect.y + rect.depth / 2 - L / 2);
      mesh.scale.set(rect.width, rect.depth, 1);
      mesh.renderOrder = 2;
      this.zonesGroup.add(mesh);
    }
    for (const [kind, list] of byKind) {
      const positions: number[] = [];
      const y = 0.078;
      for (const rect of list) {
        const x1 = rect.x - W / 2;
        const x2 = x1 + rect.width;
        const z1 = rect.y - L / 2;
        const z2 = z1 + rect.depth;
        positions.push(x1, y, z1, x2, y, z1, x2, y, z1, x2, y, z2, x2, y, z2, x1, y, z2, x1, y, z2, x1, y, z1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const lines = new THREE.LineSegments(geo, this.zoneLineMaterial(kind));
      lines.userData.ownedGeometry = true;
      lines.renderOrder = 3;
      this.zonesGroup.add(lines);
    }
    this.zonesGroup.visible = !this.walkMode;
  }

  private ensureFlowMaterials(): void {
    if (!this.flowRibbonPrimary) {
      this.flowRibbonPrimary = new THREE.MeshBasicMaterial({
        color: 0xffc857,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.flowRibbonSecondary = new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.flowArrowPrimary = new THREE.MeshBasicMaterial({ color: 0xffe29a });
      this.flowArrowSecondary = new THREE.MeshBasicMaterial({ color: 0xa5f3fc });
      this.soundOverlayMat = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        opacity: 0.9,
      });
      this.soundWedgeMat = new THREE.LineBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
    }
    if (!this.flowArrowGeo) {
      this.flowArrowGeo = new THREE.ConeGeometry(0.24, 0.62, 3);
    }
  }

  private rebuildFlowOverlay(): void {
    if (!this.plan) return;
    this.ensureFlowMaterials();
    this.clearGroup(this.flowGroup);
    this.flowAnimations = [];
    this.flowClock = 0;
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const paths: FlowPath[] = buildGuestFlowPaths(this.plan);
    if (paths.length === 0) {
      this.flowGroup.visible = false;
      return;
    }
    for (const path of paths) {
      const worldPoints = path.points.map((p) => ({ x: p.x - W / 2, z: p.y - L / 2 }));
      const sampled: Array<{ x: number; z: number; cum: number }> = [];
      let total = 0;
      sampled.push({ ...worldPoints[0], cum: 0 });
      for (let i = 1; i < worldPoints.length; i++) {
        const prev = sampled[i - 1];
        const point = worldPoints[i];
        const dx = point.x - prev.x;
        const dz = point.z - prev.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.05) continue;
        total += len;
        const segment = new THREE.Mesh(
          boxGeo(0.18, 0.014, len + 0.06),
          path.primary ? this.flowRibbonPrimary! : this.flowRibbonSecondary!
        );
        segment.position.set((prev.x + point.x) / 2, 0.07, (prev.z + point.z) / 2);
        segment.rotation.y = Math.atan2(dx, dz);
        segment.renderOrder = 3;
        this.flowGroup.add(segment);
        sampled.push({ x: point.x, z: point.z, cum: total });
      }
      if (total < 0.2) continue;
      const markerCount = path.primary ? 3 : 2;
      const markers: Array<{ mesh: THREE.Mesh; offset: number }> = [];
      for (let i = 0; i < markerCount; i++) {
        const marker = new THREE.Mesh(
          this.flowArrowGeo!,
          path.primary ? this.flowArrowPrimary! : this.flowArrowSecondary!
        );
        marker.rotation.order = "YXZ";
        marker.renderOrder = 9;
        this.flowGroup.add(marker);
        markers.push({ mesh: marker, offset: i / markerCount });
      }
      this.flowAnimations.push({
        points: sampled,
        total,
        markers,
        speed: path.primary ? 1.55 : 1.05,
      });
    }
    this.flowGroup.visible = this.flowAnimations.length > 0 && !this.walkMode;
    this.updateFlowAnimation(0);
  }

  private sampleFlow(anim: FlowAnimation, distance: number): { x: number; z: number; yaw: number } {
    const total = Math.max(0.0001, anim.total);
    const target = ((distance % total) + total) % total;
    let index = 1;
    while (index < anim.points.length - 1 && anim.points[index].cum < target) index++;
    const a = anim.points[index - 1];
    const b = anim.points[index];
    const span = Math.max(0.0001, b.cum - a.cum);
    const t = Math.max(0, Math.min(1, (target - a.cum) / span));
    return {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
    };
  }

  private updateFlowAnimation(dt: number): void {
    if (!this.flowVisible) return;
    this.flowClock += dt;
    for (const anim of this.flowAnimations) {
      for (const marker of anim.markers) {
        const dist = this.flowClock * anim.speed + marker.offset * anim.total;
        const sample = this.sampleFlow(anim, dist);
        marker.mesh.position.set(sample.x, 0.132, sample.z);
        marker.mesh.rotation.set(Math.PI / 2, sample.yaw, 0);
      }
    }
  }

  private disposeSoundTexture(): void {
    if (this.soundTexture) {
      this.soundTexture.dispose();
      this.soundTexture = null;
    }
    if (this.soundOverlayMat) {
      this.soundOverlayMat.map = null;
      this.soundOverlayMat.needsUpdate = true;
    }
  }

  private rebuildSoundOverlay(): void {
    if (!this.plan) return;
    this.ensureFlowMaterials();
    this.clearGroup(this.soundGroup);
    this.disposeSoundTexture();
    const W = this.plan.room.widthM;
    const L = this.plan.room.lengthM;
    const coverage = computeSoundCoverage(this.plan);
    const canvas = coverageToCanvas(coverage);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    this.soundTexture = texture;
    this.soundOverlayMat!.map = texture;
    this.soundOverlayMat!.needsUpdate = true;

    const heat = new THREE.Mesh(this.unitPlane, this.soundOverlayMat!);
    heat.rotation.x = -Math.PI / 2;
    heat.position.set(0, 0.052, 0);
    heat.scale.set(W, L, 1);
    heat.renderOrder = 6;
    this.soundGroup.add(heat);

    const positions: number[] = [];
    const originY = 0.082;
    const length = Math.min(11, Math.max(5, Math.max(W, L) * 0.32));
    const halfAngle = 0.6;
    for (const speaker of coverage.speakers) {
      const ox = speaker.x - W / 2;
      const oz = speaker.y - L / 2;
      const dir = speakerDirection(speaker.rotationDeg);
      const rotated = (angle: number) => ({
        x: dir.x * Math.cos(angle) - dir.y * Math.sin(angle),
        y: dir.x * Math.sin(angle) + dir.y * Math.cos(angle),
      });
      const a = rotated(halfAngle);
      const b = rotated(-halfAngle);
      positions.push(ox, originY, oz, ox + a.x * length, originY, oz + a.y * length);
      positions.push(ox, originY, oz, ox + b.x * length, originY, oz + b.y * length);
      positions.push(ox, originY, oz, ox + dir.x * length, originY, oz + dir.y * length);
    }
    if (positions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const wedges = new THREE.LineSegments(geo, this.soundWedgeMat!);
      wedges.userData.ownedGeometry = true;
      wedges.renderOrder = 7;
      this.soundGroup.add(wedges);
    }
    this.soundGroup.visible = !this.walkMode;
  }

  /* ----------------------------- Render loop ----------------------------- */

  private renderLoop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.renderLoop);
    const now = performance.now() / 1000;
    const dt = Math.max(0.001, Math.min(0.05, now - this.lastRenderTime));
    this.lastRenderTime = now;
    if (this.animatedBeams.length > 0 && !this.reducedMotion) this.updateBeams(now);
    if (this.walkMode) {
      this.updateWalk(dt);
      this.updateFlowAnimation(dt);
    } else {
      this.updateTransition(now);
      this.controls.update();
      this.updateFlowAnimation(dt);
    }
    this.updateSelectionBox();
    this.monitorPerformance(dt);
    if (this.composer && this.useComposer) {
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

  /** Gently sweeps tagged stage/truss beam pivots (live 3D view only, never in drawings). */
  private updateBeams(now: number): void {
    for (const pivot of this.animatedBeams) {
      const a = pivot.userData.beamAnim as
        | { baseX: number; baseZ: number; phase: number; speed: number; swingX: number; swingZ: number }
        | undefined;
      if (!a) continue;
      pivot.rotation.x = a.baseX + Math.sin(now * a.speed + a.phase) * a.swingX;
      pivot.rotation.z = a.baseZ + Math.cos(now * a.speed * 0.83 + a.phase * 1.4) * a.swingZ;
    }
  }

  /** If the first few seconds run slowly, drop bloom and pixel ratio once. */
  private monitorPerformance(dt: number): void {
    if (this.perfTuned || this.lowPower) return;
    this.perfTime += dt;
    this.perfFrames += 1;
    if (this.perfTime < 2.8) return;
    const fps = this.perfFrames / this.perfTime;
    this.perfTuned = true;
    if (fps < 24) {
      this.useComposer = false;
      this.maxPixelRatio = 1;
      this.resize();
    }
  }

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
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
    window.removeEventListener("keydown", this.onWalkKeyDown);
    window.removeEventListener("keyup", this.onWalkKeyUp);
    window.removeEventListener("blur", this.onWalkWindowBlur);
    canvas.removeEventListener("contextmenu", this.boundContextMenu);
    this.controls.removeEventListener("start", this.boundControlsStart);
    this.controls.dispose();
    if (this.venueRoot) disposeUnownedGroup(this.venueRoot);
    for (const child of this.objectsGroup.children) disposeUnownedGroup(child);
    this.clearGroup(this.zonesGroup);
    this.clearGroup(this.flowGroup);
    this.clearGroup(this.soundGroup);
    this.disposeSoundTexture();
    for (const material of this.zoneFillMaterials.values()) material.dispose();
    for (const material of this.zoneLineMaterials.values()) material.dispose();
    this.flowRibbonPrimary?.dispose();
    this.flowRibbonSecondary?.dispose();
    this.flowArrowPrimary?.dispose();
    this.flowArrowSecondary?.dispose();
    this.soundOverlayMat?.dispose();
    this.soundWedgeMat?.dispose();
    this.flowArrowGeo?.dispose();
    this.unitPlane.dispose();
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
