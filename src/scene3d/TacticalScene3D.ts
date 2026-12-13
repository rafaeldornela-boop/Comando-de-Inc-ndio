import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getValidTargetsForMode } from '../game/actions';
import { computeReachableTiles, posKey } from '../game/map';
import { ActionMode, Edge, GridPos, TacticalGameState, TurnEvent } from '../game/types';
import { computeHosePath, WATER_CONFIG } from '../game/water';
import {
  buildHoseLine3DGroup,
  buildTruckSupplyLine3DGroup,
  createHydrant3DModel,
  disposeObject3DTree,
  Hydrant3DVisual,
  updateHydrant3DVisual,
} from './hydrantsAndHoses';
import {
  createFirefighterModel,
  createFireTruckModel,
  createPoi3DModel,
  createRubbleModel,
} from './models';
import { buildScenarioEnvironment, getScenarioVisualConfig } from './environments';
import { buildTilePropComposition } from './props';
import { createLabelSprite, createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  computeEffectivePixelRatio,
  DeviceGraphicsCapabilities,
  GraphicsQualityConfig,
  GraphicsQualityPreference,
  GraphicsQualityTier,
  probeDeviceGraphicsCapabilities,
  resolveGraphicsConfig,
  stepDownQualityTier,
} from './graphicsQuality';
import { DEFAULT_GESTURE_OPTIONS, TacticalGestureTracker } from './touchGestures';
import {
  animateArticulatedVictim,
  ArticulatedVictimVisual,
  createCarriedVictimModel,
  updateVictimConditionVisuals,
} from './victims';
import {
  buildSecondFloorArchitecture,
  SECOND_FLOOR_Y,
  SecondFloorRenderParts,
} from './secondFloor';
import {
  computeFirefighterLimbPose,
  DEFAULT_SCENE_VISUAL_OPTIONS,
  evaluateTileThreat,
  FirefighterActionAnimKind,
  FloorViewFilter,
  getTacticalPalette,
  pickCriticalFocusEvent,
  SceneVisualOptions,
} from './visualOptions';

export type { FloorViewFilter, SceneVisualOptions } from './visualOptions';

export interface SceneActionFx {
  id: string;
  kind: 'water' | 'thermal' | 'breach' | 'aid' | 'support' | 'alert';
  from: GridPos;
  to: GridPos;
  startedAt: number;
  durationMs: number;
}

export type CameraViewMode = 'isometric' | 'top';

// Reusable scratch math objects (zero per-frame GC)
const _v2 = new THREE.Vector2();
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3Delta = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _secondFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SECOND_FLOOR_Y);

function getModeColorHex(mode: ActionMode): number {
  switch (mode) {
    case 'move':
      return 0x38bdf8;
    case 'hose':
    case 'extinguisher':
      return 0x0ea5e9;
    case 'protect':
      return 0x0284c7;
    case 'isolate':
      return 0xfacc15;
    case 'door':
      return 0xf59e0b;
    case 'breach':
      return 0xf97316;
    case 'inspect':
      return 0xfbbf24;
    case 'thermal':
      return 0x22d3ee;
    case 'first_aid':
      return 0x22c55e;
    case 'carry':
      return 0xeab308;
    case 'trade':
    case 'support':
      return 0xa78bfa;
    case 'hose_line':
      return 0x06b6d4;
    case 'foam':
      return 0x2dd4bf;
    case 'ladder':
      return 0xfbbf24;
    case 'truck_pos':
      return 0xf59e0b;
  }
}

interface TileVisual {
  x: number;
  y: number;
  floor: 1 | 2;
  tileRoot: THREE.Group;
  floorMesh: THREE.Mesh;
  scorchMesh: THREE.Mesh;
  highlightMesh: THREE.Mesh;
  threatMesh: THREE.Mesh;
  protectMesh: THREE.Mesh;
  electricMesh: THREE.Mesh;
  gasSprite: THREE.Sprite;
  fogMesh: THREE.Mesh;
  fireGroup: THREE.Group;
  flameCones: THREE.Mesh[];
  emberMesh: THREE.Mesh;
  smokeSprites: THREE.Sprite[];
  rubbleGroup: THREE.Group;
  propGroup: THREE.Group | null;
}

interface EdgeVisual {
  key: string;
  edge: Edge;
  floor: 1 | 2;
  group: THREE.Group;
  wallMesh?: THREE.Mesh;
  crackMesh?: THREE.Mesh;
  doorPivot?: THREE.Group;
  doorLeaf?: THREE.Mesh;
  lockBar?: THREE.Mesh;
  windowGlass?: THREE.Mesh;
}

interface FirefighterVisual {
  id: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  carriedVictimMount: THREE.Group;
  carriedVictimId: string | null;
  selectionRing: THREE.Mesh;
  carryIndicator: THREE.Mesh;
  badge: THREE.Sprite;
  worldX: number;
  worldY: number;
  worldZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  facingYaw: number;
  walkPhase: number;
  actionAnimKind: FirefighterActionAnimKind;
  actionAnimStartMs: number;
  actionAnimDurationMs: number;
}

interface PoiVisual {
  id: string;
  root: THREE.Group;
  unknownBeacon: THREE.Group;
  thermalBeacon: THREE.Group;
  victimGroup: THREE.Group;
  articulatedVictim: ArticulatedVictimVisual;
  statusRing: THREE.Mesh;
  worldX: number;
  worldY: number;
  worldZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

interface FxVisual {
  id: string;
  mesh: THREE.Object3D;
  kind: SceneActionFx['kind'];
  from: THREE.Vector3;
  to: THREE.Vector3;
  startedAt: number;
  durationMs: number;
  thermalWaveGroup?: THREE.Group;
  thermalSignatureRings?: THREE.Mesh[];
}

export class TacticalScene3D {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private deviceCaps: DeviceGraphicsCapabilities;
  private qualityPreference: GraphicsQualityPreference;
  private qualityConfig: GraphicsQualityConfig;
  private onQualityChange?: (tier: GraphicsQualityTier) => void;
  private slowFrameDurationMs = 0;
  private lastRenderMs = 0;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextureSet;
  private envRT: THREE.WebGLRenderTarget;
  private raycaster = new THREE.Raycaster();

  private gridW = 12;
  private gridH = 9;
  private currentMissionId = '';
  private missionGroup = new THREE.Group();
  private secondFloorParts: SecondFloorRenderParts | null = null;
  private roomLabels: Array<{ sprite: THREE.Sprite; floor: 1 | 2 }> = [];
  private floorView: FloorViewFilter = 'all';
  private visualOptions: SceneVisualOptions = { ...DEFAULT_SCENE_VISUAL_OPTIONS };

  private tileVisuals: TileVisual[][] = [];
  private edgeVisuals = new Map<string, EdgeVisual>();
  private ffVisuals = new Map<string, FirefighterVisual>();
  private poiVisuals = new Map<string, PoiVisual>();
  private waterVisualGroup = new THREE.Group();
  private hydrantVisuals = new Map<string, Hydrant3DVisual>();
  private hoseLineVisuals = new Map<string, { sig: string; group: THREE.Group }>();
  private supplyLineVisuals = new Map<string, { sig: string; group: THREE.Group }>();
  private fireTruck: { group: THREE.Group; beaconRed: THREE.Mesh; beaconBlue: THREE.Mesh } | null = null;
  private truckTargetZ = 0;
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private fireLights: THREE.PointLight[] = [];

  private hoverMesh: THREE.Mesh;
  private inspectMesh: THREE.Mesh;
  private pathLine: THREE.Line;
  private fxGroup = new THREE.Group();
  private activeFxVisuals: FxVisual[] = [];
  private turnEventGroup = new THREE.Group();
  private turnEventSprites: Array<{ sprite: THREE.Sprite; ring: THREE.Mesh; baseY: number }> = [];
  private turnAnimStartMs = 0;
  private turnAnimDurationMs = 1250;

  private state: TacticalGameState;
  private isTitleShowcase = true;
  private hoveredTile: GridPos | null = null;
  private reachableTiles = new Map<string, { pos: GridPos; cost: number; path: GridPos[] }>();
  private validTargets: GridPos[] = [];

  // Smooth camera transition targets, trauma shake & brief critical-event focus
  private cameraPresetMode: CameraViewMode = 'isometric';
  private cameraAzimuthIdx = 0; // 0, 1, 2, 3 (90° increments)
  private desiredCamPos = new THREE.Vector3(0, 11.8, 10.6);
  private desiredTarget = new THREE.Vector3(0, 0, 0.2);
  private transitioningCamera = false;
  private cameraTrauma = 0;
  private shakeOffset = new THREE.Vector3();
  private criticalFocus: {
    target: THREE.Vector3;
    returnTarget: THREE.Vector3;
    holdUntilMs: number;
    returning: boolean;
  } | null = null;

  // Input tracking (distinguish tap vs pan vs pinch vs long-press)
  private gestureTracker = new TacticalGestureTracker();
  private longPressTimerId: number | null = null;
  private keysHeld = new Set<string>();

  private onTileClick: (pos: GridPos) => void;
  private onTileRightClick: (pos: GridPos) => void;

  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private lastTickMs = performance.now();
  private elapsedSec = 0;

  constructor(
    container: HTMLElement,
    initialState: TacticalGameState,
    isTitleShowcase: boolean,
    callbacks: {
      onTileClick: (pos: GridPos) => void;
      onTileRightClick: (pos: GridPos) => void;
      onQualityChange?: (tier: GraphicsQualityTier) => void;
    },
    initialQualityPreference: GraphicsQualityPreference = 'auto',
  ) {
    this.container = container;
    this.state = initialState;
    this.gridW = initialState.width;
    this.gridH = initialState.height;
    this.isTitleShowcase = isTitleShowcase;
    this.onTileClick = callbacks.onTileClick;
    this.onTileRightClick = callbacks.onTileRightClick;
    this.onQualityChange = callbacks.onQualityChange;

    this.deviceCaps = probeDeviceGraphicsCapabilities();
    this.isSoftwareGl = this.deviceCaps.isSoftwareGl;
    this.qualityPreference = initialQualityPreference;
    this.qualityConfig = resolveGraphicsConfig(this.deviceCaps, this.qualityPreference);

    // 1. Renderer setup with Adaptive Quality Tier, Software-WebGL guard & ACESFilmic pipeline
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.qualityConfig.antialias,
      powerPreference: this.qualityConfig.tier === 'low' ? 'default' : 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(
      computeEffectivePixelRatio(window.devicePixelRatio || 1, this.qualityConfig),
    );
    this.renderer.shadowMap.enabled = this.qualityConfig.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'tactical-map-canvas');
    this.renderer.domElement.setAttribute('aria-label', 'Cenário tático 3D da ocorrência de incêndio');
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon Fog & Studio PBR Environment Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c121b);
    this.scene.fog = new THREE.FogExp2(0x0c121b, 0.022);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const anisotropy = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.qualityConfig.maxAnisotropyCap,
    );
    this.textures = createProceduralTextures(anisotropy);

    // 3. Camera & Touch-Optimized OrbitControls
    const w = Math.max(280, container.clientWidth);
    const h = Math.max(220, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.2, 120);
    this.camera.position.set(1.8, 10.6, 10.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.085;
    this.controls.screenSpacePanning = false;
    this.controls.panSpeed = 1.0;
    this.controls.zoomSpeed = 1.1;
    this.controls.rotateSpeed = 0.65;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = 1.16;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 38;
    this.controls.target.set(0, 0, 0.1);
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE, // Reserve left-click cleanly for tactical tile actions!
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.addEventListener('start', () => {
      this.transitioningCamera = false;
      this.criticalFocus = null;
    });
    this.controls.addEventListener('change', () => {
      this.clampCameraTarget();
    });

    // 4. Balanced 3-Point Nocturnal + Firelight Rig
    this.setupLighting();

    // 5. Build Scenario-Specific Surroundings, Cutaway Building, Props, Units, POIs
    this.scene.add(this.missionGroup);
    this.rebuildMissionScene(initialState);

    // 6. Interactive Hover / Inspect / Path Preview Meshes
    const padGeo = new THREE.RingGeometry(0.36, 0.46, 4);
    padGeo.rotateZ(Math.PI / 4);
    padGeo.rotateX(-Math.PI / 2);

    this.hoverMesh = new THREE.Mesh(
      padGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.hoverMesh.position.y = 0.048;
    this.hoverMesh.visible = false;
    this.scene.add(this.hoverMesh);

    this.inspectMesh = new THREE.Mesh(
      padGeo.clone(),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.inspectMesh.position.y = 0.052;
    this.inspectMesh.visible = false;
    this.scene.add(this.inspectMesh);

    this.pathLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 }),
    );
    this.pathLine.position.y = 0.12;
    this.pathLine.visible = false;
    this.scene.add(this.pathLine);

    this.scene.add(this.fxGroup);
    this.scene.add(this.turnEventGroup);

    // Sync initial state visuals & camera framing
    this.syncState(initialState, isTitleShowcase);
    this.applyCameraPreset(isTitleShowcase ? 'isometric' : this.cameraPresetMode, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 7. Event Listeners & ResizeObserver
    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.bindEvents();

    // 8. Start Game Loop (afterDraw paced on Software WebGL, rAF on GPU)
    this.lastTickMs = performance.now();
    this.tick();
  }

  private gridToWorldX(gx: number): number {
    return gx - this.gridW / 2 + 0.5;
  }

  private gridToWorldZ(gy: number): number {
    return gy - this.gridH / 2 + 0.5;
  }

  private worldToGrid(wx: number, wz: number): GridPos | null {
    const gx = Math.floor(wx + this.gridW / 2);
    const gy = Math.floor(wz + this.gridH / 2);
    if (gx < 0 || gy < 0 || gx >= this.gridW || gy >= this.gridH) return null;
    return { x: gx, y: gy };
  }

  private setupLighting(): void {
    // Cool nocturnal sky vs warm ground bounce (updated dynamically per scenario)
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x292524, 0.88);
    this.scene.add(this.hemiLight);

    // Warm angled key light (moon/emergency scene floodlight)
    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.48);
    this.keyLight.position.set(-8, 15, 9);
    this.keyLight.castShadow = this.qualityConfig.shadowsEnabled;
    this.keyLight.shadow.mapSize.set(
      this.qualityConfig.shadowMapSize,
      this.qualityConfig.shadowMapSize,
    );
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 36;
    const d = 10;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    // Subtle cool rim backlight to separate walls & silhouettes
    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    this.rimLight.position.set(10, 9, -11);
    this.scene.add(this.rimLight);

    // Up to 4 dynamic unshadowed firelight PointLights positioned dynamically on strongest flames
    for (let i = 0; i < 4; i++) {
      const fl = new THREE.PointLight(0xff6b2b, 0, 5.2, 1.8);
      fl.position.set(0, 0.9, 0);
      this.scene.add(fl);
      this.fireLights.push(fl);
    }
  }

  private applyScenarioLighting(state: TacticalGameState): void {
    const cfg = getScenarioVisualConfig(state.mission.scenarioType);
    this.scene.background = new THREE.Color(cfg.backgroundHex);
    this.scene.fog = new THREE.FogExp2(cfg.fogHex, cfg.fogDensity);
    this.hemiLight.color.setHex(cfg.hemiSkyHex);
    this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.keyLight.color.setHex(cfg.keyColorHex);
    this.keyLight.intensity = cfg.keyIntensity;
    this.rimLight.color.setHex(cfg.rimColorHex);
    this.rimLight.intensity = cfg.rimIntensity;
  }

  private buildGridAndHouse(state: TacticalGameState): void {
    const scenarioCfg = getScenarioVisualConfig(state.mission.scenarioType);
    const tileGeo = new THREE.BoxGeometry(0.988, 0.04, 0.988);
    const scorchGeo = new THREE.PlaneGeometry(0.94, 0.94);
    scorchGeo.rotateX(-Math.PI / 2);
    const highlightGeo = new THREE.PlaneGeometry(0.86, 0.86);
    highlightGeo.rotateX(-Math.PI / 2);
    const fogGeo = new THREE.BoxGeometry(0.91, 1.02, 0.91);

    const floorMats = {
      exterior: new THREE.MeshStandardMaterial({ color: scenarioCfg.exteriorFloorHex, roughness: 0.92, metalness: 0.04 }),
      safe_zone: new THREE.MeshStandardMaterial({
        map: this.textures.safeZone,
        color: 0xffffff,
        roughness: 0.85,
        metalness: 0.06,
      }),
      living_room: new THREE.MeshStandardMaterial({
        map: this.textures.woodFloor,
        bumpMap: this.qualityConfig.useBumpMaps ? this.textures.bumpNoise : null,
        bumpScale: this.qualityConfig.useBumpMaps ? 0.015 : 0,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.05,
      }),
      bedroom: new THREE.MeshStandardMaterial({
        map: this.textures.woodFloor,
        bumpMap: this.qualityConfig.useBumpMaps ? this.textures.bumpNoise : null,
        bumpScale: this.qualityConfig.useBumpMaps ? 0.015 : 0,
        color: 0xe7d8c9,
        roughness: 0.76,
        metalness: 0.04,
      }),
      kitchen: new THREE.MeshStandardMaterial({
        map: this.textures.tileFloor,
        color: 0xffffff,
        roughness: 0.42,
        metalness: 0.12,
      }),
      bathroom: new THREE.MeshStandardMaterial({
        map: this.textures.tileFloor,
        color: 0xdbeafe,
        roughness: 0.36,
        metalness: 0.14,
      }),
      hallway: new THREE.MeshStandardMaterial({
        map: this.textures.concreteFloor,
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.06,
      }),
      porch: new THREE.MeshStandardMaterial({
        map: this.textures.concreteFloor,
        color: 0xd6d3d1,
        roughness: 0.84,
        metalness: 0.05,
      }),
      utility: new THREE.MeshStandardMaterial({
        map: this.textures.concreteFloor,
        color: 0x9ca3af,
        roughness: 0.86,
        metalness: 0.08,
      }),
      shop: new THREE.MeshStandardMaterial({
        map: this.textures.tileFloor,
        color: 0xfef3c7,
        roughness: 0.45,
        metalness: 0.1,
      }),
      warehouse: new THREE.MeshStandardMaterial({
        map: this.textures.concreteFloor,
        color: 0x64748b,
        roughness: 0.88,
        metalness: 0.08,
      }),
      office: new THREE.MeshStandardMaterial({
        map: this.textures.woodFloor,
        color: 0xd6d3d1,
        roughness: 0.72,
        metalness: 0.05,
      }),
      loading_bay: new THREE.MeshStandardMaterial({
        map: this.textures.concreteFloor,
        color: 0x475569,
        roughness: 0.9,
        metalness: 0.06,
      }),
      lobby: new THREE.MeshStandardMaterial({
        map: this.textures.tileFloor,
        color: 0xe2e8f0,
        roughness: 0.34,
        metalness: 0.14,
      }),
      forecourt: new THREE.MeshStandardMaterial({
        map: this.textures.forecourtTile,
        color: 0xcbd5e1,
        roughness: 0.8,
        metalness: 0.08,
      }),
      oil_bay: new THREE.MeshStandardMaterial({
        map: this.textures.concreteFloor,
        color: 0x525b66,
        roughness: 0.84,
        metalness: 0.12,
      }),
      vegetation: new THREE.MeshStandardMaterial({
        map: this.textures.grassDry,
        color: 0xe7dfaf,
        roughness: 0.95,
        metalness: 0.02,
      }),
      barn: new THREE.MeshStandardMaterial({
        map: this.textures.dirtRoad,
        color: 0xc8b294,
        roughness: 0.92,
        metalness: 0.03,
      }),
      rural_house: new THREE.MeshStandardMaterial({
        map: this.textures.woodFloor,
        bumpMap: this.qualityConfig.useBumpMaps ? this.textures.bumpNoise : null,
        bumpScale: this.qualityConfig.useBumpMaps ? 0.015 : 0,
        color: 0xdcc7ae,
        roughness: 0.78,
        metalness: 0.04,
      }),
    };

    const flameOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff5a12,
      toneMapped: false,
      fog: false,
      transparent: true,
      opacity: 0.92,
    });
    const flameMidMat = new THREE.MeshBasicMaterial({
      color: 0xffa617,
      toneMapped: false,
      fog: false,
      transparent: true,
      opacity: 0.94,
    });
    const flameCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff3a8,
      toneMapped: false,
      fog: false,
    });
    const flameGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      toneMapped: false,
      fog: false,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const emberMat = new THREE.MeshBasicMaterial({
      color: 0xff6b1a,
      toneMapped: false,
      fog: false,
    });

    const flameGeo = new THREE.ConeGeometry(0.22, 0.82, 7);
    const flameGlowGeo = new THREE.CircleGeometry(0.42, 16);
    flameGlowGeo.rotateX(-Math.PI / 2);

    const protectGeo = new THREE.RingGeometry(0.32, 0.44, 20);
    protectGeo.rotateX(-Math.PI / 2);
    const electricGeo = new THREE.RingGeometry(0.24, 0.34, 6);
    electricGeo.rotateX(-Math.PI / 2);

    // 1. Build Tile Visuals inside missionGroup (each tile wrapped in tileRoot elevated by floor)
    const threatGeo = new THREE.RingGeometry(0.28, 0.44, 4);
    threatGeo.rotateZ(Math.PI / 4);
    threatGeo.rotateX(-Math.PI / 2);

    this.tileVisuals = [];
    for (let y = 0; y < state.height; y++) {
      const row: TileVisual[] = [];
      for (let x = 0; x < state.width; x++) {
        const tile = state.tiles[y][x];
        const floorNum: 1 | 2 = tile.floor === 2 ? 2 : 1;
        const elevY = floorNum === 2 ? SECOND_FLOOR_Y : 0;
        const wx = this.gridToWorldX(x);
        const wz = this.gridToWorldZ(y);

        const tileRoot = new THREE.Group();
        tileRoot.position.set(0, elevY, 0);
        this.missionGroup.add(tileRoot);

        const baseFloorMat = floorMats[tile.roomType] ?? floorMats.exterior;
        const floorMat = state.mission.hasSecondFloor ? baseFloorMat.clone() : baseFloorMat;
        const floorMesh = new THREE.Mesh(tileGeo, floorMat);
        floorMesh.position.set(wx, -0.02, wz);
        floorMesh.receiveShadow = true;
        tileRoot.add(floorMesh);

        const scorchMesh = new THREE.Mesh(
          scorchGeo,
          new THREE.MeshBasicMaterial({
            color: 0x0b0908,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          }),
        );
        scorchMesh.position.set(wx, 0.008, wz);
        tileRoot.add(scorchMesh);

        const highlightMesh = new THREE.Mesh(
          highlightGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.25,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        );
        highlightMesh.position.set(wx, 0.016, wz);
        highlightMesh.visible = false;
        tileRoot.add(highlightMesh);

        // Tactical Threat Overlay diamond pad (toggled via setVisualOptions.showThreatOverlay)
        const threatMesh = new THREE.Mesh(
          threatGeo,
          new THREE.MeshBasicMaterial({
            color: 0xef4444,
            toneMapped: false,
            transparent: true,
            opacity: 0.72,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        threatMesh.position.set(wx, 0.022, wz);
        threatMesh.visible = false;
        tileRoot.add(threatMesh);

        // Wet Containment Line ring (Proteger)
        const protectMesh = new THREE.Mesh(
          protectGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            toneMapped: false,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        protectMesh.position.set(wx, 0.025, wz);
        protectMesh.visible = false;
        tileRoot.add(protectMesh);

        // Electrified live floor hazard ring
        const electricMesh = new THREE.Mesh(
          electricGeo,
          new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            toneMapped: false,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        electricMesh.position.set(wx, 0.028, wz);
        electricMesh.visible = false;
        tileRoot.add(electricMesh);

        // Volumetric toxic/explosive Gas or Fuel Vapor Cloud sprite
        const gasSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.textures.smokePuff,
            color: tile.gasSourceKind === 'fuel' ? 0xeab308 : 0x4ade80,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
          }),
        );
        gasSprite.position.set(wx, 0.56, wz);
        gasSprite.scale.set(0.95, 0.95, 1);
        gasSprite.visible = false;
        tileRoot.add(gasSprite);

        // 3D Fog of War architectural shroud volume cleanly inset inside room walls
        const fogMesh = new THREE.Mesh(
          fogGeo,
          new THREE.MeshStandardMaterial({
            color: 0x0d141f,
            roughness: 0.95,
            metalness: 0.04,
            transparent: true,
            opacity: 0.86,
          }),
        );
        fogMesh.position.set(wx, 0.52, wz);
        fogMesh.visible = false;
        tileRoot.add(fogMesh);

        // 3D Volumetric Multi-Tongue Incandescent Fire Group
        const fireGroup = new THREE.Group();
        fireGroup.position.set(wx, 0.02, wz);
        const glowDisc = new THREE.Mesh(flameGlowGeo, flameGlowMat);
        glowDisc.position.y = 0.01;
        fireGroup.add(glowDisc);

        const flameCones: THREE.Mesh[] = [];
        const offsets: Array<[number, number, number]> = [
          [0, 0, 1.0],
          [-0.22, 0.16, 0.78],
          [0.21, -0.15, 0.82],
        ];
        offsets.forEach(([ox, oz, sc], idx) => {
          const mat = idx === 0 ? flameCoreMat : idx === 1 ? flameMidMat : flameOuterMat;
          const cone = new THREE.Mesh(flameGeo, mat);
          cone.position.set(ox, 0.4 * sc, oz);
          cone.scale.set(sc, sc, sc);
          fireGroup.add(cone);
          flameCones.push(cone);
        });
        fireGroup.visible = false;
        tileRoot.add(fireGroup);

        // Glowing ember bed (reignition risk)
        const emberMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.06, 10), emberMat);
        emberMesh.position.set(wx, 0.03, wz);
        emberMesh.visible = false;
        tileRoot.add(emberMesh);

        // 3D Volumetric Rising Smoke Puffs (billowing ABOVE the flames so fire stays vivid)
        const smokeSprites: THREE.Sprite[] = [];
        for (let s = 0; s < 3; s++) {
          const smMat = new THREE.SpriteMaterial({
            map: this.textures.smokePuff,
            color: s === 2 ? 0x334155 : 0x64748b,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
          });
          const sp = new THREE.Sprite(smMat);
          sp.position.set(
            wx + (s - 1) * 0.16,
            0.94 + s * 0.34,
            wz + ((s % 2) - 0.5) * 0.18,
          );
          sp.scale.set(0.9, 0.9, 1);
          sp.visible = false;
          tileRoot.add(sp);
          smokeSprites.push(sp);
        }

        // Composite Rubble obstacle
        const rubbleGroup = createRubbleModel();
        rubbleGroup.position.set(wx, 0, wz);
        rubbleGroup.visible = tile.rubble;
        tileRoot.add(rubbleGroup);

        // Multi-Object Prop Composition (primary prop + independent decorProps)
        const propGroup = buildTilePropComposition(tile);
        if (propGroup) {
          propGroup.position.set(wx, 0, wz);
          tileRoot.add(propGroup);
        }

        // Subtle warning border strip on Neighbor Building exposure tiles
        if (tile.neighborRisk) {
          const strip = new THREE.Mesh(
            new THREE.PlaneGeometry(0.12, 0.92),
            new THREE.MeshBasicMaterial({
              color: 0xf97316,
              transparent: true,
              opacity: 0.65,
              depthWrite: false,
            }),
          );
          strip.rotation.x = -Math.PI / 2;
          strip.position.set(wx + 0.42, 0.018, wz);
          tileRoot.add(strip);
        }

        row.push({
          x,
          y,
          floor: floorNum,
          tileRoot,
          floorMesh,
          scorchMesh,
          highlightMesh,
          threatMesh,
          protectMesh,
          electricMesh,
          gasSprite,
          fogMesh,
          fireGroup,
          flameCones,
          emberMesh,
          smokeSprites,
          rubbleGroup,
          propGroup,
        });
      }
      this.tileVisuals.push(row);
    }

    // 1B. Multi-Story Architecture (Elevated 2nd Floor Slab, Structural Pillars, Internal Staircase & Extended ABT Ladder)
    this.secondFloorParts = null;
    if (state.mission.hasSecondFloor && state.mission.secondFloorBounds) {
      this.secondFloorParts = buildSecondFloorArchitecture({
        bounds: state.mission.secondFloorBounds,
        staircaseTiles: state.mission.staircaseTiles,
        truckPos: state.waterSystem.truckPos,
        ladderAccessPos: state.mission.ladderAccessPos,
        gridToWorldX: (gx) => this.gridToWorldX(gx),
        gridToWorldZ: (gy) => this.gridToWorldZ(gy),
      });
      this.missionGroup.add(this.secondFloorParts.root);
    }

    // 2. Hero ABT-04 Fire Engine in Safe Zone positioned from waterSystem.truckPos
    this.fireTruck = createFireTruckModel(this.textures.contactShadow);
    const tp = state.waterSystem.truckPos;
    this.truckTargetZ = this.gridToWorldZ(tp.y);
    this.fireTruck.group.position.set(this.gridToWorldX(tp.x), 0, this.truckTargetZ);
    this.missionGroup.add(this.fireTruck.group);

    // 2B. Identifiable 3D Ponto de Triagem / Encontro (Medical Staging Tarp in Safe Zone)
    const triageTile =
      state.mission.safeZoneTiles.find((t) => t.x === 1 && t.y <= 3) ??
      state.mission.safeZoneTiles[0];
    if (triageTile) {
      const triageGroup = new THREE.Group();
      const tx = this.gridToWorldX(triageTile.x);
      const tz = this.gridToWorldZ(triageTile.y);
      triageGroup.position.set(tx, 0.015, tz);

      const tarpMat = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.78,
        metalness: 0.05,
      });
      const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.018, 0.76), tarpMat);
      tarp.receiveShadow = true;
      triageGroup.add(tarp);

      // Subtle emerald-white medical cross emblem on tarp
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xecfdf5 });
      const barH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.008, 0.09), crossMat);
      barH.position.y = 0.012;
      triageGroup.add(barH);
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.008, 0.32), crossMat);
      barV.position.y = 0.012;
      triageGroup.add(barV);

      // Compact APH staging signpost at edge of mat
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), postMat);
      post.position.set(-0.34, 0.22, -0.34);
      triageGroup.add(post);

      const triageLabel = createLabelSprite('TRIAGEM APH', {
        bg: 'rgba(6, 78, 59, 0.88)',
        border: '#34D399',
        color: '#ECFDF5',
        fontSize: 22,
        width: 196,
        height: 40,
        scaleX: 0.76,
        scaleY: 0.16,
      });
      triageLabel.position.set(-0.28, 0.52, -0.34);
      triageLabel.renderOrder = 5;
      triageGroup.add(triageLabel);

      this.missionGroup.add(triageGroup);
    }

    // 3. Build 3D Cutaway Walls, Doors & Windows along Edges with scenario-matched materials
    const extWallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPlaster,
      bumpMap: this.textures.bumpNoise,
      bumpScale: 0.02,
      color: scenarioCfg.extWallHex,
      roughness: state.mission.scenarioType === 'industrial' ? 0.56 : 0.82,
      metalness: state.mission.scenarioType === 'industrial' ? 0.34 : 0.05,
    });
    const intWallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallPlaster,
      color: scenarioCfg.intWallHex,
      roughness: state.mission.scenarioType === 'industrial' ? 0.64 : 0.84,
      metalness: state.mission.scenarioType === 'industrial' ? 0.22 : 0.04,
    });
    const wallCapMat = new THREE.MeshStandardMaterial({
      color: scenarioCfg.wallCapHex,
      roughness: 0.72,
      metalness: 0.14,
    });
    const doorWoodMat = new THREE.MeshStandardMaterial({
      color: scenarioCfg.doorHex,
      roughness: state.mission.scenarioType === 'industrial' ? 0.48 : 0.62,
      metalness: state.mission.scenarioType === 'industrial' ? 0.45 : 0.08,
    });
    const lockMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.6,
      roughness: 0.35,
      metalness: 0.5,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.3,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.58,
    });
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    for (const edge of Object.values(state.edges)) {
      const tileA = state.tiles[edge.a.y]?.[edge.a.x];
      const tileB = state.tiles[edge.b.y]?.[edge.b.x];
      const floorA: 1 | 2 = tileA?.floor === 2 ? 2 : 1;
      const floorB: 1 | 2 = tileB?.floor === 2 ? 2 : 1;

      // Skip physical door jambs across the open internal staircase & ABT ladder balcony landing so stairs & ladder stay unobstructed
      if (
        state.mission.hasSecondFloor &&
        floorA !== floorB &&
        edge.kind === 'door' &&
        edge.doorState === 'open'
      ) {
        continue;
      }

      const bothFloor2 = floorA === 2 && floorB === 2;
      const exteriorOfFloor2 =
        floorA !== floorB &&
        ((floorA === 2 && tileB?.roomType === 'exterior') ||
          (floorB === 2 && tileA?.roomType === 'exterior'));
      const edgeFloor: 1 | 2 = bothFloor2 || exteriorOfFloor2 ? 2 : 1;
      const edgeY = edgeFloor === 2 ? SECOND_FLOOR_Y : 0;

      const isVertical = edge.a.y === edge.b.y;
      const mx = (this.gridToWorldX(edge.a.x) + this.gridToWorldX(edge.b.x)) / 2;
      const mz = (this.gridToWorldZ(edge.a.y) + this.gridToWorldZ(edge.b.y)) / 2;
      const wallH = edge.isExterior ? 1.32 : 1.12;
      const wallThick = edge.isExterior ? 0.15 : 0.11;

      const group = new THREE.Group();
      group.position.set(mx, edgeY, mz);
      if (isVertical) group.rotation.y = Math.PI / 2;

      const ev: EdgeVisual = { key: edge.key, edge, floor: edgeFloor, group };

      if (edge.kind === 'wall') {
        const wallMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.04, wallH - 0.05, wallThick),
          edge.isExterior ? extWallMat : intWallMat,
        );
        wallMesh.position.y = (wallH - 0.05) / 2;
        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.055, wallThick + 0.01), wallCapMat);
        cap.position.y = (wallH - 0.05) / 2 + 0.025;
        wallMesh.add(cap);
        group.add(wallMesh);
        ev.wallMesh = wallMesh;

        const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, wallThick + 0.02), crackMat);
        crackMesh.position.set(0, wallH * 0.65, 0);
        crackMesh.rotation.z = 0.38;
        crackMesh.visible = false;
        group.add(crackMesh);
        ev.crackMesh = crackMesh;
      } else if (edge.kind === 'door') {
        // Solid wall jambs on left & right of doorway (grounded, never freestanding!)
        const jambMat = edge.isExterior ? extWallMat : intWallMat;
        const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, wallThick), jambMat);
        leftJamb.position.set(-0.42, wallH / 2, 0);
        leftJamb.castShadow = true;
        leftJamb.receiveShadow = true;
        group.add(leftJamb);

        const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, wallThick), jambMat);
        rightJamb.position.set(0.42, wallH / 2, 0);
        rightJamb.castShadow = true;
        rightJamb.receiveShadow = true;
        group.add(rightJamb);

        // Pivoting 3D Door Leaf
        const doorPivot = new THREE.Group();
        doorPivot.position.set(-0.33, 0, 0);
        const doorLeaf = new THREE.Mesh(
          new THREE.BoxGeometry(0.66, wallH - 0.08, 0.07),
          doorWoodMat.clone(),
        );
        doorLeaf.position.set(0.33, (wallH - 0.08) / 2, 0);
        doorLeaf.castShadow = true;
        doorPivot.add(doorLeaf);
        group.add(doorPivot);

        // Red crossbar for locked/jammed doors
        const lockBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.14), lockMat);
        lockBar.position.set(0, wallH * 0.52, 0);
        lockBar.visible = false;
        group.add(lockBar);

        ev.doorPivot = doorPivot;
        ev.doorLeaf = doorLeaf;
        ev.lockBar = lockBar;
      } else if (edge.kind === 'window') {
        const jambMat = extWallMat;
        // Lower sill wall
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.42, wallThick), jambMat);
        sill.position.y = 0.21;
        sill.castShadow = true;
        sill.receiveShadow = true;
        group.add(sill);

        // Left & right frame mullions
        for (const sx of [-0.43, 0.43]) {
          const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH - 0.42, wallThick), jambMat);
          mullion.position.set(sx, 0.42 + (wallH - 0.42) / 2, 0);
          mullion.castShadow = true;
          group.add(mullion);
        }

        // Translucent 3D window pane
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.7, wallH - 0.5, 0.05), glassMat.clone());
        glass.position.set(0, 0.42 + (wallH - 0.5) / 2, 0);
        group.add(glass);
        ev.windowGlass = glass;
      }

      this.missionGroup.add(group);
      this.edgeVisuals.set(edge.key, ev);
    }

    // 4. Subtle Architectural Room Tags (kept low so floating firefighter badges never collide)
    this.roomLabels = [];
    for (const room of state.mission.rooms) {
      if (room.type === 'exterior') continue;
      const roomFloor: 1 | 2 = room.floor === 2 ? 2 : 1;
      const roomElev = roomFloor === 2 ? SECOND_FLOOR_Y : 0;
      const sprite = createLabelSprite(room.shortName, {
        bg: 'rgba(13, 18, 26, 0.72)',
        color: room.type === 'safe_zone' ? '#4ADE80' : roomFloor === 2 ? '#7DD3FC' : '#94A3B8',
        fontSize: 24,
        width: 220,
        height: 44,
        scaleX: 0.88,
        scaleY: 0.18,
      });
      sprite.position.set(
        this.gridToWorldX(room.labelPos.x) + 0.15,
        roomElev + (room.type === 'safe_zone' ? 0.18 : 0.24),
        this.gridToWorldZ(room.labelPos.y) - 0.22,
      );
      sprite.renderOrder = 4;
      this.missionGroup.add(sprite);
      this.roomLabels.push({ sprite, floor: roomFloor });
    }
  }

  private getTileFloor(x: number, y: number): 1 | 2 {
    const tile = this.state.tiles[y]?.[x];
    return tile?.floor === 2 ? 2 : 1;
  }

  private getTileElevation(x: number, y: number): number {
    return this.getTileFloor(x, y) === 2 ? SECOND_FLOOR_Y : 0;
  }

  private addFirefighterVisual(ff: TacticalGameState['firefighters'][number]): FirefighterVisual {
    const model = createFirefighterModel(ff, this.textures.contactShadow);
    const wx = this.gridToWorldX(ff.pos.x);
    const wy = this.getTileElevation(ff.pos.x, ff.pos.y);
    const wz = this.gridToWorldZ(ff.pos.y);
    model.root.position.set(wx, wy, wz);
    this.missionGroup.add(model.root);
    const fv: FirefighterVisual = {
      id: ff.id,
      ...model,
      carriedVictimId: null,
      worldX: wx,
      worldY: wy,
      worldZ: wz,
      targetX: wx,
      targetY: wy,
      targetZ: wz,
      facingYaw: Math.PI / 2,
      walkPhase: 0,
      actionAnimKind: 'none',
      actionAnimStartMs: 0,
      actionAnimDurationMs: 650,
    };
    this.ffVisuals.set(ff.id, fv);
    return fv;
  }

  private buildFirefightersAndPois(state: TacticalGameState): void {
    for (const ff of state.firefighters) {
      this.addFirefighterVisual(ff);
    }

    for (const poi of state.pois) {
      const model = createPoi3DModel(poi);
      const wx = this.gridToWorldX(poi.pos.x);
      const wy = this.getTileElevation(poi.pos.x, poi.pos.y);
      const wz = this.gridToWorldZ(poi.pos.y);
      model.root.position.set(wx, wy, wz);
      this.missionGroup.add(model.root);
      this.poiVisuals.set(poi.id, {
        id: poi.id,
        ...model,
        worldX: wx,
        worldY: wy,
        worldZ: wz,
        targetX: wx,
        targetY: wy,
        targetZ: wz,
      });
    }
  }

  private buildHydrants(state: TacticalGameState): void {
    for (const h of state.waterSystem.hydrants) {
      const hv = createHydrant3DModel(h, this.textures.contactShadow);
      hv.root.position.set(this.gridToWorldX(h.pos.x), 0, this.gridToWorldZ(h.pos.y));
      this.waterVisualGroup.add(hv.root);
      this.hydrantVisuals.set(h.id, hv);
    }
  }

  private syncWaterVisuals(state: TacticalGameState): void {
    // 1. Update hydrant rings & valve glow incrementally
    for (const h of state.waterSystem.hydrants) {
      const hv = this.hydrantVisuals.get(h.id);
      if (hv) {
        updateHydrant3DVisual(hv, h);
      }
    }

    // 2. Incrementally sync physical attack hose lines (rebuild ONLY changed signatures)
    const activeLineIds = new Set(state.waterSystem.hoseLines.map((l) => l.id));
    for (const [id, entry] of this.hoseLineVisuals.entries()) {
      if (!activeLineIds.has(id)) {
        this.waterVisualGroup.remove(entry.group);
        disposeObject3DTree(entry.group);
        this.hoseLineVisuals.delete(id);
      }
    }

    state.waterSystem.hoseLines.forEach((line, idx) => {
      const pathSig = line.path.map((p) => `${p.x},${p.y}`).join(';');
      const sig = `${line.sourceKind}|${line.sourceId}|${line.status}|${idx}|${pathSig}`;
      const existing = this.hoseLineVisuals.get(line.id);
      if (existing && existing.sig === sig) return;

      if (existing) {
        this.waterVisualGroup.remove(existing.group);
        disposeObject3DTree(existing.group);
      }
      const group = buildHoseLine3DGroup(
        line,
        (gx) => this.gridToWorldX(gx),
        (gy) => this.gridToWorldZ(gy),
        idx,
        (gx, gy) => this.getTileElevation(gx, gy),
      );
      this.waterVisualGroup.add(group);
      this.hoseLineVisuals.set(line.id, { sig, group });
    });

    // 3. Incrementally sync thick blue supply lines (hydrant -> ABT truck)
    const activeSupplyIds = new Set<string>();
    for (const h of state.waterSystem.hydrants) {
      if (!h.connected || !h.supplyingTruck || !h.operational) continue;
      const path = computeHosePath(
        state,
        h.pos,
        state.waterSystem.truckPos,
        WATER_CONFIG.supplyLineMaxLengthCells,
      );
      if (!path) continue;
      activeSupplyIds.add(h.id);
      const sig = path.map((p) => `${p.x},${p.y}`).join(';');
      const existing = this.supplyLineVisuals.get(h.id);
      if (existing && existing.sig === sig) continue;

      if (existing) {
        this.waterVisualGroup.remove(existing.group);
        disposeObject3DTree(existing.group);
      }
      const group = buildTruckSupplyLine3DGroup(
        path,
        (gx) => this.gridToWorldX(gx),
        (gy) => this.gridToWorldZ(gy),
      );
      this.waterVisualGroup.add(group);
      this.supplyLineVisuals.set(h.id, { sig, group });
    }

    for (const [id, entry] of this.supplyLineVisuals.entries()) {
      if (!activeSupplyIds.has(id)) {
        this.waterVisualGroup.remove(entry.group);
        disposeObject3DTree(entry.group);
        this.supplyLineVisuals.delete(id);
      }
    }
  }

  private rebuildMissionScene(state: TacticalGameState): void {
    // Dispose dynamic hose geometries before clearing missionGroup
    for (const entry of this.hoseLineVisuals.values()) {
      disposeObject3DTree(entry.group);
    }
    for (const entry of this.supplyLineVisuals.values()) {
      disposeObject3DTree(entry.group);
    }
    this.hoseLineVisuals.clear();
    this.supplyLineVisuals.clear();
    this.hydrantVisuals.clear();

    // Cleanly remove previous mission children from missionGroup
    while (this.missionGroup.children.length > 0) {
      const child = this.missionGroup.children.pop()!;
      this.missionGroup.remove(child);
    }
    this.waterVisualGroup = new THREE.Group();
    this.tileVisuals = [];
    this.edgeVisuals.clear();
    this.ffVisuals.clear();
    this.poiVisuals.clear();
    this.fireTruck = null;
    this.currentMissionId = state.mission.id;
    this.gridW = state.width;
    this.gridH = state.height;
    this.applyScenarioLighting(state);
    this.missionGroup.add(buildScenarioEnvironment(state, this.textures));
    this.buildGridAndHouse(state);
    this.missionGroup.add(this.waterVisualGroup);
    this.buildHydrants(state);
    this.buildFirefightersAndPois(state);
  }

  public syncState(nextState: TacticalGameState, isTitleShowcase: boolean): void {
    const modeChanged = this.isTitleShowcase !== isTitleShowcase;
    const missionChanged = nextState.mission.id !== this.currentMissionId;
    this.state = nextState;
    this.isTitleShowcase = isTitleShowcase;

    // Rebuild 3D architectural diorama if player switched to a different occurrence!
    if (missionChanged) {
      this.rebuildMissionScene(nextState);
    }

    // Update ABT truck smooth target Z & incremental water/hydrant/hose visuals
    if (this.fireTruck) {
      this.truckTargetZ = this.gridToWorldZ(nextState.waterSystem.truckPos.y);
      this.fireTruck.group.position.x = this.gridToWorldX(nextState.waterSystem.truckPos.x);
    }
    this.syncWaterVisuals(nextState);

    // Precompute reachable tiles / valid targets ONLY on logical state update
    this.reachableTiles.clear();
    this.validTargets = [];
    const selectedFf = nextState.firefighters.find((f) => f.id === nextState.selectedFirefighterId);
    if (!isTitleShowcase && nextState.phase === 'playing') {
      if (nextState.activeMode === 'truck_pos') {
        const refFf = selectedFf ?? nextState.firefighters[0];
        if (refFf) {
          this.validTargets = getValidTargetsForMode(nextState, refFf, 'truck_pos');
        }
      } else if (selectedFf && selectedFf.status !== 'incapacitated') {
        if (nextState.activeMode === 'move') {
          this.reachableTiles = computeReachableTiles(nextState, selectedFf);
        } else {
          this.validTargets = getValidTargetsForMode(nextState, selectedFf, nextState.activeMode);
        }
      }
    }

    const palette = getTacticalPalette(this.visualOptions.colorblindMode);
    const modeColor = this.visualOptions.colorblindMode
      ? nextState.activeMode === 'move'
        ? palette.moveHighlight
        : palette.actionHighlight
      : getModeColorHex(nextState.activeMode);
    const strongFires: Array<{ x: number; y: number; z: number; intensity: number }> = [];

    // Update Tiles (fire, smoke, embers, rubble, fog-of-war, highlights, threat overlay)
    for (let y = 0; y < nextState.height; y++) {
      for (let x = 0; x < nextState.width; x++) {
        const tile = nextState.tiles[y][x];
        const tv = this.tileVisuals[y]?.[x];
        if (!tv) continue;

        const hideFloor2 = this.state.mission.hasSecondFloor && this.floorView === 1 && tv.floor === 2;
        const hideFloor1Interior =
          this.state.mission.hasSecondFloor &&
          this.floorView === 2 &&
          tv.floor === 1 &&
          tile.roomType !== 'safe_zone' &&
          !tile.isStaircase;
        tv.tileRoot.visible = !hideFloor2 && !hideFloor1Interior;

        // Subtle dimming of remaining 1st-floor ground tiles when isolating 2nd floor
        if (this.state.mission.hasSecondFloor) {
          const fm = tv.floorMesh.material as THREE.MeshStandardMaterial;
          const dimFloor1 = this.floorView === 2 && tv.floor === 1;
          fm.color.setHex(dimFloor1 ? 0x64748b : 0xffffff);
        }

        const canSeeHazard = tile.explored || tile.thermalRevealed || isTitleShowcase;

        // Scorch marks from structural damage
        const scorchMat = tv.scorchMesh.material as THREE.MeshBasicMaterial;
        scorchMat.opacity = canSeeHazard ? tile.structuralDamage * 0.24 : 0;

        // 3D Fog of War architectural shroud volume
        const showFog = !tile.explored && !isTitleShowcase;
        tv.fogMesh.visible = showFog;
        if (showFog) {
          const fm = tv.fogMesh.material as THREE.MeshStandardMaterial;
          fm.opacity = tile.thermalRevealed ? 0.38 : 0.86;
          fm.color.setHex(tile.thermalRevealed ? 0x0b2538 : 0x0d141f);
        }

        // Active Fire & Embers
        const hasFire = canSeeHazard && tile.fire > 0;
        tv.fireGroup.visible = hasFire;
        if (hasFire) {
          const scale = tile.fire === 1 ? 0.65 : tile.fire === 2 ? 0.95 : 1.28;
          tv.fireGroup.scale.set(scale, scale, scale);
          strongFires.push({
            x: this.gridToWorldX(x),
            y: this.getTileElevation(x, y) + 0.95,
            z: this.gridToWorldZ(y),
            intensity: tile.fire,
          });
        }
        tv.emberMesh.visible = canSeeHazard && tile.ember && tile.fire === 0;

        // Volumetric Smoke Plumes (layer count scales with device graphics tier)
        const showSmoke = canSeeHazard && tile.smoke > 0;
        const maxLayers = this.qualityConfig.maxSmokeLayersPerTile;
        const visibleLayerCount = Math.min(tile.smoke, maxLayers);
        tv.smokeSprites.forEach((sp, idx) => {
          sp.visible = showSmoke && idx < visibleLayerCount;
          if (sp.visible) {
            const sm = sp.material as THREE.SpriteMaterial;
            const singleLayerBoost = maxLayers === 1 && tile.smoke >= 2 ? 0.14 : 0;
            sm.opacity = Math.min(
              0.84,
              (tile.smoke === 1 ? 0.25 : tile.smoke === 2 ? 0.48 : 0.72) + singleLayerBoost,
            );
            sm.color.setHex(tile.smoke >= 3 ? 0x1e293b : tile.smoke === 2 ? 0x475569 : 0x94a3b8);
          }
        });

        // Tactical Threat Overlay (activated via setVisualOptions.showThreatOverlay)
        if (this.visualOptions.showThreatOverlay && canSeeHazard && !hideFloor2) {
          const threat = evaluateTileThreat(nextState, tile);
          tv.threatMesh.visible = threat.kind !== 'none';
          if (threat.kind !== 'none') {
            const tm = tv.threatMesh.material as THREE.MeshBasicMaterial;
            const threatHex =
              threat.kind === 'fire'
                ? palette.threatFire
                : threat.kind === 'radiant'
                  ? palette.threatRadiant
                  : threat.kind === 'gas'
                    ? palette.threatGas
                    : threat.kind === 'electric'
                      ? palette.threatElectric
                      : palette.threatStructure;
            tm.color.setHex(threatHex);
            tm.opacity = 0.42 + threat.intensity * 0.48;
          }
        } else {
          tv.threatMesh.visible = false;
        }

        // Wet Containment Shield, Foam LGE Blanket, Cooled/Stabilized Area, Electrified Floor & Gas Cloud visuals
        const isFoamBlanket = (tile.foamBlanketTurns ?? 0) > 0;
        const isProtected = (tile.protectedTurns ?? 0) > 0;
        const isCooled = (tile.cooledTurns ?? 0) > 0 && tile.fire === 0;
        tv.protectMesh.visible = canSeeHazard && (isFoamBlanket || isProtected || isCooled);
        if (tv.protectMesh.visible) {
          const pm = tv.protectMesh.material as THREE.MeshBasicMaterial;
          if (isFoamBlanket) {
            pm.color.setHex(0x99f6e4);
            pm.opacity = 0.52;
          } else {
            pm.color.setHex(palette.moveHighlight);
            pm.opacity = isProtected ? 0.45 : 0.22;
          }
        }
        tv.electricMesh.visible = canSeeHazard && Boolean(tile.electrified);
        if (tv.electricMesh.visible) {
          (tv.electricMesh.material as THREE.MeshBasicMaterial).color.setHex(palette.threatElectric);
        }
        const gasLevel = tile.gas ?? 0;
        tv.gasSprite.visible = canSeeHazard && gasLevel > 0;
        if (tv.gasSprite.visible) {
          const gm = tv.gasSprite.material as THREE.SpriteMaterial;
          gm.color.setHex(
            this.visualOptions.colorblindMode
              ? palette.threatGas
              : tile.gasSourceKind === 'fuel'
                ? 0xeab308
                : 0x4ade80,
          );
          gm.opacity = gasLevel >= 2 ? 0.62 : 0.36;
          tv.gasSprite.scale.set(gasLevel >= 2 ? 1.05 : 0.78, gasLevel >= 2 ? 1.05 : 0.78, 1);
        }

        // Rubble & Hazardous Barrel / Tank visibility
        tv.rubbleGroup.visible = tile.rubble && (tile.explored || isTitleShowcase);
        if (tv.propGroup && (tile.prop === 'barrel' || tile.prop === 'chemical_tank')) {
          tv.propGroup.visible = (tile.explored || isTitleShowcase) && (tile.hazardFuel || tile.prop === 'chemical_tank');
        } else if (tv.propGroup) {
          tv.propGroup.visible = tile.explored || tile.roomType === 'safe_zone' || tile.roomType === 'exterior' || isTitleShowcase;
        }

        // Reachable / Action Target Highlight Pad
        const key = posKey({ x, y });
        const hlMat = tv.highlightMesh.material as THREE.MeshBasicMaterial;
        if (!isTitleShowcase && nextState.phase === 'playing' && nextState.activeMode === 'move') {
          const node = this.reachableTiles.get(key);
          tv.highlightMesh.visible = Boolean(node);
          if (node) {
            hlMat.color.setHex(palette.moveHighlight);
            hlMat.opacity = node.cost <= 1 ? 0.38 : 0.22;
          }
        } else if (!isTitleShowcase && nextState.phase === 'playing') {
          const isTarget = this.validTargets.some((t) => t.x === x && t.y === y);
          tv.highlightMesh.visible = isTarget;
          if (isTarget) {
            hlMat.color.setHex(modeColor);
            hlMat.opacity = 0.45;
          }
        } else {
          tv.highlightMesh.visible = false;
        }
      }
    }

    // Apply multi-story architecture visibility according to floorView
    if (this.secondFloorParts) {
      const showFloor2Arch = this.floorView !== 1;
      this.secondFloorParts.slabGroup.visible = showFloor2Arch;
      this.secondFloorParts.pillarsGroup.visible = showFloor2Arch;
      this.secondFloorParts.staircaseGroup.visible = true;
      this.secondFloorParts.ladderGroup.visible = showFloor2Arch;
    }
    for (const rl of this.roomLabels) {
      const hideLabel =
        this.state.mission.hasSecondFloor &&
        ((this.floorView === 1 && rl.floor === 2) || (this.floorView === 2 && rl.floor === 1));
      rl.sprite.visible = !hideLabel;
    }

    // Reposition dynamic fire PointLights onto the top N strongest fires (bounded by quality tier)
    strongFires.sort((a, b) => b.intensity - a.intensity);
    const maxActiveFireLights = this.qualityConfig.maxFireLights;
    for (let i = 0; i < this.fireLights.length; i++) {
      const f = i < maxActiveFireLights ? strongFires[i] : undefined;
      const light = this.fireLights[i];
      if (f) {
        light.position.set(f.x, f.y, f.z);
        light.intensity = f.intensity === 3 ? 3.8 : f.intensity === 2 ? 2.5 : 1.4;
      } else {
        light.intensity = 0;
      }
    }

    // Update Walls, Doors & Windows (respecting floorView & colorblind palette)
    for (const [key, ev] of this.edgeVisuals.entries()) {
      const edge = nextState.edges[key];
      if (!edge) continue;
      ev.edge = edge;
      const hideEdge =
        this.state.mission.hasSecondFloor &&
        ((this.floorView === 1 && ev.floor === 2) || (this.floorView === 2 && ev.floor === 1));
      ev.group.visible = !hideEdge;

      if (edge.kind === 'wall' && ev.wallMesh) {
        ev.wallMesh.visible = edge.wallDamage < 2;
        if (ev.crackMesh) ev.crackMesh.visible = edge.wallDamage === 1;
      } else if (edge.kind === 'door' && ev.doorPivot && ev.doorLeaf && ev.lockBar) {
        const isBreached = edge.doorState === 'breached';
        const isOpen = edge.doorState === 'open';
        const isLocked = edge.doorState === 'locked';
        ev.doorLeaf.visible = !isBreached;
        ev.lockBar.visible = isLocked;
        ev.doorPivot.rotation.y = isOpen ? Math.PI * 0.46 : 0;
        const dMat = ev.doorLeaf.material as THREE.MeshStandardMaterial;
        dMat.color.setHex(
          isLocked ? palette.doorLocked : isOpen ? palette.doorOpen : palette.doorClosed,
        );
      } else if (edge.kind === 'window' && ev.windowGlass) {
        ev.windowGlass.visible = edge.windowState === 'closed';
      }
    }

    // Update Firefighters (dynamically spawn reinforcements such as ff_5 when dispatched!)
    const activeIds = new Set(nextState.firefighters.map((f) => f.id));
    for (const [id, fv] of this.ffVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.missionGroup.remove(fv.root);
        this.ffVisuals.delete(id);
      }
    }
    for (const ff of nextState.firefighters) {
      let fv = this.ffVisuals.get(ff.id);
      if (!fv) {
        fv = this.addFirefighterVisual(ff);
      }
      const nx = this.gridToWorldX(ff.pos.x);
      const ny = this.getTileElevation(ff.pos.x, ff.pos.y);
      const nz = this.gridToWorldZ(ff.pos.y);
      const dx = nx - fv.targetX;
      const dz = nz - fv.targetZ;
      if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01) {
        fv.facingYaw = Math.atan2(dx, dz);
      }
      fv.targetX = nx;
      fv.targetY = ny;
      fv.targetZ = nz;
      const ffFloor = this.getTileFloor(ff.pos.x, ff.pos.y);
      fv.root.visible = !(this.state.mission.hasSecondFloor && this.floorView === 1 && ffFloor === 2);

      fv.selectionRing.visible = !isTitleShowcase && ff.id === nextState.selectedFirefighterId;
      if (this.visualOptions.colorblindMode) {
        (fv.selectionRing.material as THREE.MeshBasicMaterial).color.setHex(palette.selectedUnitRing);
      } else {
        (fv.selectionRing.material as THREE.MeshBasicMaterial).color.set(ff.accentColor);
      }
      fv.carryIndicator.visible = ff.carryingId !== null || Boolean(ff.escortingVictimId);

      // Sync physical 3D carried victim model mounted on firefighter's shoulders
      const desiredCarriedId = ff.carryingKind === 'victim' ? ff.carryingId : null;
      if (fv.carriedVictimId !== desiredCarriedId) {
        while (fv.carriedVictimMount.children.length > 0) {
          fv.carriedVictimMount.remove(fv.carriedVictimMount.children[0]);
        }
        fv.carriedVictimId = desiredCarriedId;
        if (desiredCarriedId) {
          const carriedPoi = nextState.pois.find((p) => p.id === desiredCarriedId);
          fv.carriedVictimMount.add(createCarriedVictimModel(carriedPoi?.victimProfile));
        }
      }

      // Tip firefighter sideways if incapacitated!
      fv.bodyGroup.rotation.z = ff.status === 'incapacitated' ? Math.PI / 2 : 0;
      if (ff.status === 'incapacitated') {
        fv.bodyGroup.position.y = 0.16;
      }
    }

    // Update POIs / Articulated Victims (pose, smooth position target & triage/behavior ring)
    for (const poi of nextState.pois) {
      const pv = this.poiVisuals.get(poi.id);
      if (!pv) continue;
      const poiFloor = this.getTileFloor(poi.pos.x, poi.pos.y);
      const hiddenByFloor =
        this.state.mission.hasSecondFloor &&
        ((this.floorView === 1 && poiFloor === 2) || (this.floorView === 2 && poiFloor === 1));
      const visible = !poi.rescued && !poi.lost && !poi.carriedBy && !hiddenByFloor;
      pv.root.visible = visible;
      if (!visible) continue;

      pv.targetX = this.gridToWorldX(poi.pos.x);
      pv.targetY = this.getTileElevation(poi.pos.x, poi.pos.y);
      pv.targetZ = this.gridToWorldZ(poi.pos.y);

      if (poi.revealed) {
        pv.unknownBeacon.visible = false;
        pv.thermalBeacon.visible = false;
        pv.victimGroup.visible = poi.kind === 'victim';
        pv.statusRing.visible = poi.kind === 'victim';
        if (poi.kind === 'victim') {
          updateVictimConditionVisuals(pv.articulatedVictim, poi);
          const rMat = pv.statusRing.material as THREE.MeshBasicMaterial;
          if (poi.escortedBy) {
            rMat.color.setHex(palette.victimStabilized);
          } else if (poi.triageEvaluated && poi.triagePriority) {
            rMat.color.setHex(
              poi.triagePriority === 'imediata'
                ? palette.victimCritical
                : poi.triagePriority === 'urgente'
                  ? palette.actionHighlight
                  : palette.victimHealthy,
            );
          } else {
            rMat.color.setHex(poi.stabilized ? palette.victimHealthy : palette.actionHighlight);
          }
        }
      } else if (poi.thermalIdentified) {
        pv.unknownBeacon.visible = false;
        pv.thermalBeacon.visible = true;
        pv.victimGroup.visible = false;
        pv.statusRing.visible = false;
      } else {
        pv.unknownBeacon.visible = true;
        pv.thermalBeacon.visible = false;
        pv.victimGroup.visible = false;
        pv.statusRing.visible = false;
      }
    }

    // Inspected tile ring
    if (!isTitleShowcase && nextState.inspectedTile) {
      const iy = this.getTileElevation(nextState.inspectedTile.x, nextState.inspectedTile.y);
      this.inspectMesh.visible = true;
      this.inspectMesh.position.set(
        this.gridToWorldX(nextState.inspectedTile.x),
        iy + 0.052,
        this.gridToWorldZ(nextState.inspectedTile.y),
      );
    } else {
      this.inspectMesh.visible = false;
    }

    if (modeChanged || missionChanged) {
      this.applyCameraPreset('isometric', missionChanged);
      this.renderer.render(this.scene, this.camera);
    }
  }

  public setFloorView(filter: FloorViewFilter): void {
    this.floorView = filter;
    if (this.state.mission.hasSecondFloor && !this.isTitleShowcase) {
      this.desiredTarget.copy(this.controls.target);
      this.desiredTarget.y = filter === 2 ? SECOND_FLOOR_Y * 0.45 : 0;
      const offset = _v3A.copy(this.camera.position).sub(this.controls.target);
      this.desiredCamPos.copy(this.desiredTarget).add(offset);
      this.transitioningCamera = true;
    }
    this.syncState(this.state, this.isTitleShowcase);
    this.renderer.render(this.scene, this.camera);
  }

  public getFloorView(): FloorViewFilter {
    return this.floorView;
  }

  public setVisualOptions(opts: Partial<SceneVisualOptions>): void {
    this.visualOptions = {
      ...this.visualOptions,
      ...opts,
    };
    this.syncState(this.state, this.isTitleShowcase);
    this.renderer.render(this.scene, this.camera);
  }

  public getVisualOptions(): SceneVisualOptions {
    return { ...this.visualOptions };
  }

  public triggerCameraShake(trauma: number): void {
    this.cameraTrauma = Math.min(1, Math.max(this.cameraTrauma, trauma));
  }

  public spawnActionFx(fx: SceneActionFx): void {
    const fromElev = this.getTileElevation(fx.from.x, fx.from.y);
    const toElev = this.getTileElevation(fx.to.x, fx.to.y);
    const from = new THREE.Vector3(
      this.gridToWorldX(fx.from.x),
      fromElev + 0.55,
      this.gridToWorldZ(fx.from.y),
    );
    const to = new THREE.Vector3(
      this.gridToWorldX(fx.to.x),
      toElev + 0.35,
      this.gridToWorldZ(fx.to.y),
    );

    // Trigger articulated arm animation on the acting firefighter!
    const actor =
      this.state.firefighters.find((f) => f.pos.x === fx.from.x && f.pos.y === fx.from.y) ??
      this.state.firefighters.find((f) => f.id === this.state.selectedFirefighterId);
    if (actor) {
      const fv = this.ffVisuals.get(actor.id);
      if (fv) {
        const dx = to.x - from.x;
        const dz = to.z - from.z;
        if (Math.abs(dx) > 0.05 || Math.abs(dz) > 0.05) {
          fv.facingYaw = Math.atan2(dx, dz);
        }
        fv.actionAnimKind =
          fx.kind === 'water'
            ? 'water'
            : fx.kind === 'breach'
              ? 'breach'
              : fx.kind === 'thermal'
                ? 'thermal'
                : 'aid';
        fv.actionAnimStartMs = performance.now();
        fv.actionAnimDurationMs = Math.max(650, fx.durationMs);
      }
    }

    const palette = getTacticalPalette(this.visualOptions.colorblindMode);
    let mesh: THREE.Object3D;
    let thermalWaveGroup: THREE.Group | undefined;
    let thermalSignatureRings: THREE.Mesh[] | undefined;

    if (fx.kind === 'water') {
      // Pressurized 3D Water Jet Stream with bright white core + impact mist cone!
      const jetGroup = new THREE.Group();
      const dist = Math.max(0.35, from.distanceTo(to));
      const outerGeo = new THREE.CylinderGeometry(0.045, 0.13, dist, 10);
      outerGeo.rotateX(Math.PI / 2);
      const outerMesh = new THREE.Mesh(
        outerGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }),
      );
      jetGroup.add(outerMesh);

      const coreGeo = new THREE.CylinderGeometry(0.022, 0.055, dist * 0.96, 8);
      coreGeo.rotateX(Math.PI / 2);
      const coreMesh = new THREE.Mesh(
        coreGeo,
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.92 }),
      );
      jetGroup.add(coreMesh);

      const mistGeo = new THREE.SphereGeometry(0.28, 10, 8);
      const mistMesh = new THREE.Mesh(
        mistGeo,
        new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        }),
      );
      mistMesh.position.set(0, 0, dist * 0.48);
      jetGroup.add(mistMesh);

      jetGroup.position.copy(from).lerp(to, 0.5);
      jetGroup.lookAt(to);
      mesh = jetGroup;
    } else if (fx.kind === 'thermal') {
      // Rich FLIR Thermal Pulse: expanding scan wave rings + translucent hemisphere dome + heat signature highlights!
      const rootFx = new THREE.Group();
      const waveGroup = new THREE.Group();
      waveGroup.position.set(to.x, toElev + 0.09, to.z);
      rootFx.add(waveGroup);

      const outerRingGeo = new THREE.RingGeometry(0.28, 0.48, 36);
      outerRingGeo.rotateX(-Math.PI / 2);
      const outerRing = new THREE.Mesh(
        outerRingGeo,
        new THREE.MeshBasicMaterial({
          color: palette.flirWave,
          toneMapped: false,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      waveGroup.add(outerRing);

      const innerRingGeo = new THREE.RingGeometry(0.14, 0.24, 32);
      innerRingGeo.rotateX(-Math.PI / 2);
      const innerRing = new THREE.Mesh(
        innerRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe0f2fe,
          toneMapped: false,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      innerRing.position.y = 0.02;
      waveGroup.add(innerRing);

      const domeGeo = new THREE.SphereGeometry(0.48, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const dome = new THREE.Mesh(
        domeGeo,
        new THREE.MeshBasicMaterial({
          color: palette.flirWave,
          toneMapped: false,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      waveGroup.add(dome);

      // Highlight thermal signatures (fires, embers, victims/POIs) within FLIR sweep radius <= 4
      const sigRings: THREE.Mesh[] = [];
      const sigGeo = new THREE.RingGeometry(0.24, 0.4, 24);
      sigGeo.rotateX(-Math.PI / 2);
      for (let gy = 0; gy < this.state.height; gy++) {
        for (let gx = 0; gx < this.state.width; gx++) {
          const dist = Math.abs(gx - fx.to.x) + Math.abs(gy - fx.to.y);
          if (dist > 4) continue;
          const t = this.state.tiles[gy][gx];
          const hasPoi = this.state.pois.some(
            (p) => !p.rescued && !p.lost && !p.carriedBy && p.pos.x === gx && p.pos.y === gy,
          );
          if (t.fire > 0 || t.ember || hasPoi) {
            const sigMesh = new THREE.Mesh(
              sigGeo,
              new THREE.MeshBasicMaterial({
                color: hasPoi ? 0xfacc15 : palette.flirSignature,
                toneMapped: false,
                transparent: true,
                opacity: 0.88,
                side: THREE.DoubleSide,
                depthWrite: false,
              }),
            );
            sigMesh.position.set(
              this.gridToWorldX(gx),
              this.getTileElevation(gx, gy) + 0.14,
              this.gridToWorldZ(gy),
            );
            rootFx.add(sigMesh);
            sigRings.push(sigMesh);
          }
        }
      }

      thermalWaveGroup = waveGroup;
      thermalSignatureRings = sigRings;
      mesh = rootFx;
    } else {
      const color =
        fx.kind === 'breach'
          ? palette.actionHighlight
          : fx.kind === 'aid'
            ? palette.victimHealthy
            : 0xa78bfa;
      const geo = new THREE.RingGeometry(0.22, 0.36, 24);
      geo.rotateX(-Math.PI / 2);
      mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      );
      mesh.position.set(to.x, toElev + 0.15, to.z);
    }

    this.fxGroup.add(mesh);
    this.activeFxVisuals.push({
      id: fx.id,
      mesh,
      kind: fx.kind,
      from,
      to,
      startedAt: fx.startedAt,
      durationMs: Math.max(fx.durationMs, fx.kind === 'thermal' ? 1150 : fx.durationMs),
      thermalWaveGroup,
      thermalSignatureRings,
    });
  }

  public triggerTurnEvents(events: TurnEvent[], durationMs: number): void {
    // Clear previous turn event callouts
    while (this.turnEventGroup.children.length > 0) {
      const c = this.turnEventGroup.children.pop()!;
      this.turnEventGroup.remove(c);
    }
    this.turnEventSprites = [];
    this.turnAnimStartMs = performance.now();
    this.turnAnimDurationMs = durationMs;

    // Trigger trauma camera shake + brief automatic camera focus on highest-priority critical event!
    const criticalFocus = pickCriticalFocusEvent(events);
    if (criticalFocus && !this.isTitleShowcase) {
      this.triggerCameraShake(criticalFocus.shakeTrauma);
      const focusElev = this.getTileElevation(criticalFocus.pos.x, criticalFocus.pos.y);
      this.transitioningCamera = false;
      this.criticalFocus = {
        target: new THREE.Vector3(
          this.gridToWorldX(criticalFocus.pos.x),
          focusElev * 0.45,
          this.gridToWorldZ(criticalFocus.pos.y),
        ),
        returnTarget: this.controls.target.clone(),
        holdUntilMs: performance.now() + criticalFocus.holdDurationMs,
        returning: false,
      };
    }

    const severityRank = { critical: 3, warning: 2, info: 1 } as const;
    const prioritizedEvents = [...events].sort(
      (a, b) => severityRank[b.severity] - severityRank[a.severity],
    );
    const seen = new Set<string>();
    for (const ev of prioritizedEvents) {
      const k = posKey(ev.pos);
      if (seen.has(k)) continue;
      seen.add(k);

      const wx = this.gridToWorldX(ev.pos.x);
      const wy = this.getTileElevation(ev.pos.x, ev.pos.y);
      const wz = this.gridToWorldZ(ev.pos.y);
      const border =
        ev.severity === 'critical' ? '#EF4444' : ev.severity === 'warning' ? '#F59E0B' : '#38BDF8';
      const hex =
        ev.severity === 'critical' ? 0xef4444 : ev.severity === 'warning' ? 0xf59e0b : 0x38bdf8;

      const sprite = createLabelSprite(ev.label, {
        bg: 'rgba(13, 18, 24, 0.92)',
        border,
        color: '#F8FAFC',
        fontSize: 28,
        width: 240,
        height: 52,
        scaleX: 1.35,
        scaleY: 0.3,
      });
      sprite.position.set(wx, wy + 1.35, wz);
      this.turnEventGroup.add(sprite);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.36, 24),
        new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wx, wy + 0.08, wz);
      this.turnEventGroup.add(ring);

      this.turnEventSprites.push({ sprite, ring, baseY: wy + 1.35 });
    }
  }

  public getQualityTier(): GraphicsQualityTier {
    return this.qualityConfig.tier;
  }

  public isSoftwareWebGL(): boolean {
    return this.isSoftwareGl;
  }

  public setQualityPreference(pref: GraphicsQualityPreference): GraphicsQualityTier {
    this.qualityPreference = pref;
    const nextConfig = resolveGraphicsConfig(this.deviceCaps, pref);
    this.applyQualityConfig(nextConfig);
    return this.qualityConfig.tier;
  }

  private applyQualityConfig(nextConfig: GraphicsQualityConfig): void {
    const tierChanged = nextConfig.tier !== this.qualityConfig.tier;
    this.qualityConfig = nextConfig;
    this.slowFrameDurationMs = 0;

    this.renderer.setPixelRatio(
      computeEffectivePixelRatio(window.devicePixelRatio || 1, this.qualityConfig),
    );
    this.renderer.shadowMap.enabled = this.qualityConfig.shadowsEnabled;
    if (this.keyLight) {
      this.keyLight.castShadow = this.qualityConfig.shadowsEnabled;
      if (
        this.qualityConfig.shadowsEnabled &&
        this.keyLight.shadow.mapSize.x !== this.qualityConfig.shadowMapSize
      ) {
        this.keyLight.shadow.mapSize.set(
          this.qualityConfig.shadowMapSize,
          this.qualityConfig.shadowMapSize,
        );
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.handleResize();
    this.syncState(this.state, this.isTitleShowcase);

    if (tierChanged) {
      this.onQualityChange?.(this.qualityConfig.tier);
    }
  }

  public setCameraViewMode(mode: CameraViewMode): void {
    this.criticalFocus = null;
    this.cameraPresetMode = mode;
    this.applyCameraPreset(mode, false);
  }

  public rotateCamera90(): void {
    this.criticalFocus = null;
    this.cameraAzimuthIdx = (this.cameraAzimuthIdx + 1) % 4;
    this.applyCameraPreset(this.cameraPresetMode, false);
  }

  public resetCamera(): void {
    this.criticalFocus = null;
    this.cameraAzimuthIdx = 0;
    this.cameraPresetMode = 'isometric';
    this.applyCameraPreset('isometric', false);
  }

  public zoomBy(factor: number): void {
    this.criticalFocus = null;
    this.transitioningCamera = false;
    _v3A.copy(this.camera.position).sub(this.controls.target);
    const currentDist = _v3A.length();
    const nextDist = THREE.MathUtils.clamp(
      currentDist * factor,
      this.controls.minDistance,
      this.controls.maxDistance,
    );
    if (currentDist > 0.001) {
      _v3A.multiplyScalar(nextDist / currentDist);
      this.desiredTarget.copy(this.controls.target);
      this.desiredCamPos.copy(this.controls.target).add(_v3A);
      this.transitioningCamera = true;
    }
  }

  private clampCameraTarget(): void {
    if (this.isTitleShowcase) return;
    const maxX = Math.max(4.5, this.gridW * 0.48);
    const maxZ = Math.max(3.8, this.gridH * 0.48);
    const prevX = this.controls.target.x;
    const prevY = this.controls.target.y;
    const prevZ = this.controls.target.z;

    const clampedX = THREE.MathUtils.clamp(prevX, -maxX, maxX);
    const maxY = this.state.mission.hasSecondFloor ? SECOND_FLOOR_Y * 0.75 : 0;
    const clampedY = THREE.MathUtils.clamp(prevY, 0, maxY);
    const clampedZ = THREE.MathUtils.clamp(prevZ, -maxZ, maxZ);

    const dx = clampedX - prevX;
    const dy = clampedY - prevY;
    const dz = clampedZ - prevZ;
    if (dx !== 0 || dy !== 0 || dz !== 0) {
      this.controls.target.set(clampedX, clampedY, clampedZ);
      this.camera.position.x += dx;
      this.camera.position.y += dy;
      this.camera.position.z += dz;
    }
  }

  private applyCameraPreset(mode: CameraViewMode, instant: boolean): void {
    const aspect = this.camera.aspect || 1.6;
    const distScale =
      aspect < 1.15
        ? THREE.MathUtils.clamp(1.18 / Math.max(0.45, aspect), 1.0, 2.05)
        : 1.0;

    // Slight right shift on desktop Title screen so house shines beside left-third Title lockup
    const titleShiftX = this.isTitleShowcase && aspect >= 1.1 ? -2.0 : 0;
    this.desiredTarget.set(titleShiftX, 0, 0.15);

    if (mode === 'top') {
      this.desiredCamPos.set(titleShiftX, 16.5 * distScale, 1.8 * distScale);
    } else {
      const angles = [0.16, Math.PI / 2 + 0.16, Math.PI + 0.16, (Math.PI * 3) / 2 + 0.16];
      const theta = angles[this.cameraAzimuthIdx] ?? 0.16;
      const radius = 10.4 * distScale;
      const height = 10.6 * distScale;
      this.desiredCamPos.set(
        titleShiftX + Math.sin(theta) * radius,
        height,
        Math.cos(theta) * radius,
      );
    }

    if (instant) {
      this.camera.position.copy(this.desiredCamPos);
      this.controls.target.copy(this.desiredTarget);
      this.controls.update();
      this.transitioningCamera = false;
    } else {
      this.transitioningCamera = true;
    }
  }

  private raycastGrid(clientX: number, clientY: number): GridPos | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _v2.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _v2.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_v2, this.camera);

    const activeMode = this.state.activeMode;

    // 1. Prioritize direct 3D hits on firefighters (improves touch & angled-camera firefighter selection/targeting!)
    if (
      activeMode === 'move' ||
      activeMode === 'hose_line' ||
      activeMode === 'trade' ||
      activeMode === 'support' ||
      activeMode === 'first_aid'
    ) {
      let bestFfPos: GridPos | null = null;
      let bestFfDist = Infinity;
      for (const ff of this.state.firefighters) {
        const ffVis = this.ffVisuals.get(ff.id);
        if (!ffVis || !ffVis.root.visible) continue;
        if (activeMode === 'hose_line' && ff.id !== this.state.selectedFirefighterId) continue;
        const hits = this.raycaster.intersectObject(ffVis.root, true);
        if (hits.length > 0 && hits[0].distance < bestFfDist) {
          bestFfDist = hits[0].distance;
          bestFfPos = { ...ff.pos };
        }
      }
      if (bestFfPos) {
        return bestFfPos;
      }
    }

    // 2. Prioritize direct 3D hits on visible victims / POIs for accurate touch inspection & rescue targeting
    if (
      activeMode === 'move' ||
      activeMode === 'inspect' ||
      activeMode === 'first_aid' ||
      activeMode === 'carry' ||
      activeMode === 'breach'
    ) {
      let bestPoiPos: GridPos | null = null;
      let bestPoiDist = Infinity;
      for (const poi of this.state.pois) {
        if (poi.rescued || poi.lost || poi.carriedBy) continue;
        const pv = this.poiVisuals.get(poi.id);
        if (!pv || !pv.root.visible) continue;
        const hits = this.raycaster.intersectObject(pv.root, true);
        if (hits.length > 0 && hits[0].distance < bestPoiDist) {
          bestPoiDist = hits[0].distance;
          bestPoiPos = { ...poi.pos };
        }
      }
      if (bestPoiPos) {
        return bestPoiPos;
      }
    }

    // 3. Prioritize direct 3D hits on hydrants so angled taps on tall hydrant cylinders always hit their exact tile
    for (const h of this.state.waterSystem.hydrants) {
      const hv = this.hydrantVisuals.get(h.id);
      if (hv && this.raycaster.intersectObject(hv.root, true).length > 0) {
        return { ...h.pos };
      }
    }

    // 4. Prioritize direct 3D hits on the ABT fire truck (tall cab/body at x=0 otherwise projects onto x=-1 out-of-bounds!)
    if (this.fireTruck && activeMode !== 'truck_pos') {
      if (this.raycaster.intersectObject(this.fireTruck.group, true).length > 0) {
        return { ...this.state.waterSystem.truckPos };
      }
    }

    // 5. Intersect elevated 2nd-floor plane first when 2nd floor is visible
    if (this.state.mission.hasSecondFloor && this.floorView !== 1) {
      const hit2 = this.raycaster.ray.intersectPlane(_secondFloorPlane, _v3A);
      if (hit2) {
        const g2 = this.worldToGrid(hit2.x, hit2.z);
        if (g2 && this.getTileFloor(g2.x, g2.y) === 2) {
          return g2;
        }
      }
    }

    const hit = this.raycaster.ray.intersectPlane(_groundPlane, _v3A);
    if (!hit) return null;
    return this.worldToGrid(hit.x, hit.z);
  }

  private clearLongPressTimer(): void {
    if (this.longPressTimerId !== null) {
      window.clearTimeout(this.longPressTimerId);
      this.longPressTimerId = null;
    }
  }

  private updateHoverPath(): void {
    if (
      this.isTitleShowcase ||
      this.state.phase !== 'playing' ||
      !this.hoveredTile ||
      this.state.activeMode !== 'move'
    ) {
      this.pathLine.visible = false;
      return;
    }

    const node = this.reachableTiles.get(posKey(this.hoveredTile));
    const ff = this.state.firefighters.find((f) => f.id === this.state.selectedFirefighterId);
    if (!node || !ff) {
      this.pathLine.visible = false;
      return;
    }

    const pts: THREE.Vector3[] = [
      new THREE.Vector3(
        this.gridToWorldX(ff.pos.x),
        this.getTileElevation(ff.pos.x, ff.pos.y) + 0.12,
        this.gridToWorldZ(ff.pos.y),
      ),
      ...node.path.map(
        (p) =>
          new THREE.Vector3(
            this.gridToWorldX(p.x),
            this.getTileElevation(p.x, p.y) + 0.12,
            this.gridToWorldZ(p.y),
          ),
      ),
    ];
    this.pathLine.geometry.dispose();
    this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.pathLine.visible = true;
  }

  private onPointerDown = (e: PointerEvent) => {
    if (this.isTitleShowcase) return;
    this.clearLongPressTimer();
    const now = performance.now();
    const res = this.gestureTracker.onPointerDown(
      e.pointerId,
      e.pointerType,
      e.button,
      e.clientX,
      e.clientY,
      now,
    );
    if (res.startLongPressCandidate) {
      const pid = e.pointerId;
      this.longPressTimerId = window.setTimeout(() => {
        this.longPressTimerId = null;
        const triggered = this.gestureTracker.tryTriggerLongPress(pid, performance.now());
        if (triggered.triggered) {
          const tile = this.raycastGrid(triggered.clientX, triggered.clientY);
          if (tile) {
            this.onTileRightClick(tile);
          }
        }
      }, DEFAULT_GESTURE_OPTIONS.longPressMs);
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.isTitleShowcase) return;
    const moveRes = this.gestureTracker.onPointerMove(e.pointerId, e.clientX, e.clientY);
    if (moveRes.movedBeyondSlop || this.gestureTracker.isMultiTouchActive()) {
      this.clearLongPressTimer();
    }

    // Avoid costly per-move hover raycasting on touch screens during camera pan/pinch
    if (e.pointerType === 'touch') {
      if (this.hoverMesh.visible) {
        this.hoverMesh.visible = false;
        this.pathLine.visible = false;
      }
      return;
    }

    const tile = this.raycastGrid(e.clientX, e.clientY);
    this.hoveredTile = tile;
    if (tile) {
      const hy = this.getTileElevation(tile.x, tile.y);
      this.hoverMesh.visible = true;
      this.hoverMesh.position.set(this.gridToWorldX(tile.x), hy + 0.048, this.gridToWorldZ(tile.y));
    } else {
      this.hoverMesh.visible = false;
    }
    this.updateHoverPath();
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.isTitleShowcase) return;
    this.clearLongPressTimer();
    const result = this.gestureTracker.onPointerUp(
      e.pointerId,
      e.clientX,
      e.clientY,
      performance.now(),
    );
    if (result.kind !== 'tap') return;

    const tile = this.raycastGrid(result.clientX, result.clientY);
    if (!tile) return;

    if (result.button === 0) {
      this.onTileClick(tile);
    } else if (result.button === 2) {
      this.onTileRightClick(tile);
    }
  };

  private onPointerCancel = (e: PointerEvent) => {
    this.clearLongPressTimer();
    this.gestureTracker.onPointerCancel(e.pointerId);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      this.keysHeld.add(e.key);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.key);
  };

  private onBlur = () => {
    this.keysHeld.clear();
    this.clearLongPressTimer();
    this.gestureTracker.reset();
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerCancel);
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect.width));
    const h = Math.max(220, Math.floor(rect.height));
    const prevAspect = this.camera.aspect || 1.6;
    const nextAspect = w / h;
    this.camera.aspect = nextAspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (
      this.isTitleShowcase ||
      Math.abs(prevAspect - nextAspect) > 0.25 ||
      (prevAspect < 1.0) !== (nextAspect < 1.0)
    ) {
      this.applyCameraPreset(this.isTitleShowcase ? 'isometric' : this.cameraPresetMode, true);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();

    // Respect frame pacing cap on low-end mobile GPUs (non-software WebGL) to reduce heat & battery drain
    if (
      !this.isSoftwareGl &&
      this.qualityConfig.targetFrameIntervalMs > 0 &&
      now - this.lastRenderMs < this.qualityConfig.targetFrameIntervalMs
    ) {
      this.frameId = window.requestAnimationFrame(this.tick);
      return;
    }

    const rawFrameMs = now - this.lastTickMs;
    const dt = Math.min(0.05, rawFrameMs / 1000);
    this.lastTickMs = now;
    this.lastRenderMs = now;
    this.elapsedSec += dt;
    const t = this.elapsedSec;

    // Adaptive FPS watchdog: smoothly step down one tier if sustained frame times exceed 46ms in 'auto' mode
    if (
      !this.isSoftwareGl &&
      !this.isTitleShowcase &&
      this.qualityPreference === 'auto' &&
      this.qualityConfig.tier !== 'low'
    ) {
      if (rawFrameMs > 46 && rawFrameMs < 400) {
        this.slowFrameDurationMs += rawFrameMs;
        if (this.slowFrameDurationMs >= 2600) {
          const nextTier = stepDownQualityTier(this.qualityConfig.tier);
          this.applyQualityConfig(resolveGraphicsConfig(this.deviceCaps, nextTier));
        }
      } else {
        this.slowFrameDurationMs = Math.max(0, this.slowFrameDurationMs - rawFrameMs * 0.5);
      }
    }

    // 1. Title screen gentle live showcase orbit; Gameplay smooth camera damping & Arrow pan
    if (this.isTitleShowcase) {
      const orbitAngle = 0.25 + Math.sin(t * 0.22) * 0.26;
      const dist = this.camera.aspect < 0.85 ? 16.2 : 11.4;
      const shiftX = this.camera.aspect >= 1.1 ? -1.9 : 0;
      this.camera.position.set(
        shiftX + Math.sin(orbitAngle) * dist,
        10.2 + Math.sin(t * 0.35) * 0.4,
        Math.cos(orbitAngle) * dist,
      );
      this.camera.lookAt(shiftX, 0.2, 0.1);
    } else {
      if (this.transitioningCamera) {
        const alpha = 1 - Math.exp(-8 * dt);
        this.camera.position.lerp(this.desiredCamPos, alpha);
        this.controls.target.lerp(this.desiredTarget, alpha);
        if (
          this.camera.position.distanceTo(this.desiredCamPos) < 0.05 &&
          this.controls.target.distanceTo(this.desiredTarget) < 0.05
        ) {
          this.transitioningCamera = false;
        }
      }

      // Brief automatic camera focus on critical turn events (cancelled immediately on player input)
      if (this.criticalFocus) {
        const cf = this.criticalFocus;
        const goal = cf.returning ? cf.returnTarget : cf.target;
        const focusAlpha = 1 - Math.exp(-6.5 * dt);
        _v3Delta.copy(goal).sub(this.controls.target).multiplyScalar(focusAlpha);
        this.controls.target.add(_v3Delta);
        this.camera.position.add(_v3Delta);

        if (!cf.returning && now >= cf.holdUntilMs) {
          cf.returning = true;
        } else if (cf.returning && this.controls.target.distanceTo(cf.returnTarget) < 0.06) {
          this.criticalFocus = null;
        }
      }

      // Arrow keys pan camera smoothly across the floorplan
      if (this.keysHeld.size > 0) {
        const panSpeed = 7.5 * dt;
        let px = 0;
        let pz = 0;
        if (this.keysHeld.has('ArrowLeft')) px -= panSpeed;
        if (this.keysHeld.has('ArrowRight')) px += panSpeed;
        if (this.keysHeld.has('ArrowUp')) pz -= panSpeed;
        if (this.keysHeld.has('ArrowDown')) pz += panSpeed;
        if (px !== 0 || pz !== 0) {
          this.transitioningCamera = false;
          this.criticalFocus = null;
          _v3B.set(px, 0, pz);
          this.camera.position.add(_v3B);
          this.controls.target.add(_v3B);
          this.clampCameraTarget();
        }
      }

      this.controls.update();
      this.clampCameraTarget();
    }

    // 2. Smooth Firefighter Kinematics + Articulated Legs & Arms (walk stride & action poses)
    const moveAlpha = 1 - Math.exp(-12 * dt);
    const limbDamp = 1 - Math.exp(-14 * dt);
    for (const fv of this.ffVisuals.values()) {
      const dx = fv.targetX - fv.worldX;
      const dy = fv.targetY - fv.worldY;
      const dz = fv.targetZ - fv.worldZ;
      const moving = Math.hypot(dx, dz) > 0.02 || Math.abs(dy) > 0.04;
      fv.worldX += dx * moveAlpha;
      fv.worldY += dy * moveAlpha;
      fv.worldZ += dz * moveAlpha;
      fv.root.position.set(fv.worldX, fv.worldY, fv.worldZ);

      // Smoothly rotate facing direction
      const curY = fv.bodyGroup.rotation.y;
      let diff = fv.facingYaw - curY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      fv.bodyGroup.rotation.y += diff * Math.min(1, dt * 12);

      // Advance walk stride phase & check active action animation
      if (moving) {
        fv.walkPhase += dt * 13.5;
      }
      let actionProgress = -1;
      if (fv.actionAnimKind !== 'none') {
        const p = (now - fv.actionAnimStartMs) / fv.actionAnimDurationMs;
        if (p >= 1) {
          fv.actionAnimKind = 'none';
        } else {
          actionProgress = Math.max(0, p);
        }
      }

      const incapacitated = fv.bodyGroup.rotation.z !== 0;
      const pose = computeFirefighterLimbPose({
        moving,
        walkPhase: fv.walkPhase,
        carrying: fv.carryIndicator.visible,
        actionKind: fv.actionAnimKind,
        actionProgress,
        incapacitated,
      });

      fv.leftLegPivot.rotation.x += (pose.leftLegRotX - fv.leftLegPivot.rotation.x) * limbDamp;
      fv.rightLegPivot.rotation.x += (pose.rightLegRotX - fv.rightLegPivot.rotation.x) * limbDamp;
      fv.leftArmPivot.rotation.x += (pose.leftArmRotX - fv.leftArmPivot.rotation.x) * limbDamp;
      fv.rightArmPivot.rotation.x += (pose.rightArmRotX - fv.rightArmPivot.rotation.x) * limbDamp;
      fv.rightArmPivot.rotation.z += (pose.rightArmRotZ - fv.rightArmPivot.rotation.z) * limbDamp;

      if (!incapacitated) {
        fv.bodyGroup.position.y += (pose.bodyBobY - fv.bodyGroup.position.y) * limbDamp;
      }

      if (fv.selectionRing.visible) {
        const pulse = 1 + 0.07 * Math.sin(t * 5.5);
        fv.selectionRing.scale.set(pulse, pulse, 1);
      }
      if (fv.carryIndicator.visible) {
        fv.carryIndicator.rotation.y = t * 2.5;
      }
    }

    // 3. Fire Flicker, Smoke Drift, ABT Emergency Beacons, POI Bobbing
    for (let y = 0; y < this.tileVisuals.length; y++) {
      const row = this.tileVisuals[y];
      for (let x = 0; x < row.length; x++) {
        const tv = row[x];
        if (!tv.tileRoot.visible) continue;
        if (tv.fireGroup.visible) {
          tv.flameCones.forEach((cone, idx) => {
            const ph = t * 8.5 + x * 1.9 + y * 2.7 + idx * 2.1;
            const sy = 0.85 + 0.28 * Math.sin(ph);
            const sx = 0.9 + 0.14 * Math.cos(ph * 1.2);
            cone.scale.set(sx, sy, sx);
            cone.rotation.y = ph * 0.4;
          });
        }
        if (tv.emberMesh.visible) {
          const ep = 0.8 + 0.25 * Math.sin(t * 4.5 + x + y);
          tv.emberMesh.scale.set(ep, 1, ep);
        }
        for (let s = 0; s < tv.smokeSprites.length; s++) {
          const sp = tv.smokeSprites[s];
          if (!sp.visible) continue;
          sp.position.y = 0.94 + s * 0.34 + Math.sin(t * 1.1 + x + y + s) * 0.08;
        }
      }
    }

    // Flicker active firelights subtly
    for (let i = 0; i < this.fireLights.length; i++) {
      const fl = this.fireLights[i];
      if (fl.intensity > 0) {
        fl.intensity = Math.max(0.4, fl.intensity + Math.sin(t * 14 + i * 2.2) * 0.03);
      }
    }

    // ABT-04 alternating red/blue strobe beacons & smooth road repositioning
    if (this.fireTruck) {
      const phase = Math.sin(t * 9) > 0;
      (this.fireTruck.beaconRed.material as THREE.MeshStandardMaterial).emissiveIntensity = phase ? 2.4 : 0.2;
      (this.fireTruck.beaconBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = phase ? 0.2 : 2.4;
      const dzTruck = this.truckTargetZ - this.fireTruck.group.position.z;
      if (Math.abs(dzTruck) > 0.005) {
        this.fireTruck.group.position.z += dzTruck * (1 - Math.exp(-9 * dt));
      }
    }

    // Subtle pulse on connected hydrants actively supplying the ABT truck
    for (const hv of this.hydrantVisuals.values()) {
      if (hv.supplyRing.visible) {
        const sp = 1 + 0.08 * Math.sin(t * 4.8);
        hv.supplyRing.scale.set(sp, sp, 1);
      }
    }

    // POI gentle bobbing, smooth movement interpolation & articulated victim behavioral animation
    let poiIdx = 0;
    for (const pv of this.poiVisuals.values()) {
      poiIdx += 1;
      if (!pv.root.visible) continue;
      pv.worldX += (pv.targetX - pv.worldX) * moveAlpha;
      pv.worldY += (pv.targetY - pv.worldY) * moveAlpha;
      pv.worldZ += (pv.targetZ - pv.worldZ) * moveAlpha;
      pv.root.position.set(pv.worldX, pv.worldY, pv.worldZ);
      if (pv.unknownBeacon.visible) {
        pv.unknownBeacon.position.y = Math.sin(t * 3.2) * 0.06;
      }
      if (pv.thermalBeacon.visible) {
        pv.thermalBeacon.rotation.y = t * 2.2;
      }
      if (pv.victimGroup.visible) {
        const poi = this.state.pois.find((p) => p.id === pv.id);
        if (poi && poi.kind === 'victim') {
          animateArticulatedVictim(pv.articulatedVictim, poi, t, poiIdx * 1.7);
        }
      }
    }

    // 4. Update Active Action FX (including expanding FLIR thermal scan dome & heat-signature rings)
    for (let i = this.activeFxVisuals.length - 1; i >= 0; i--) {
      const fx = this.activeFxVisuals[i];
      const progress = (now - fx.startedAt) / fx.durationMs;
      if (progress >= 1) {
        this.fxGroup.remove(fx.mesh);
        disposeObject3DTree(fx.mesh);
        this.activeFxVisuals.splice(i, 1);
        continue;
      }
      const alpha = 1 - progress;
      if (fx.kind === 'thermal' && fx.thermalWaveGroup) {
        const waveScale = 1 + progress * 7.4;
        fx.thermalWaveGroup.scale.set(waveScale, 1 + progress * 3.2, waveScale);
        fx.thermalWaveGroup.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mat = child.material as THREE.MeshBasicMaterial | undefined;
            if (mat && mat.transparent) {
              mat.opacity = (child.geometry.type === 'SphereGeometry' ? 0.24 : 0.9) * alpha;
            }
          }
        });
        if (fx.thermalSignatureRings) {
          const pulse = 1 + 0.28 * Math.sin(progress * Math.PI * 5);
          for (const sig of fx.thermalSignatureRings) {
            sig.scale.set(pulse, pulse, 1);
            const sm = sig.material as THREE.MeshBasicMaterial;
            sm.opacity = Math.min(1, progress * 3.2) * alpha * 0.92;
          }
        }
      } else if (fx.kind !== 'water') {
        const sc = 1 + progress * 1.8;
        fx.mesh.scale.set(sc, sc, 1);
        fx.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mat = child.material as THREE.MeshBasicMaterial | undefined;
            if (mat && mat.transparent) {
              mat.opacity = alpha * 0.85;
            }
          }
        });
      } else {
        fx.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mat = child.material as THREE.MeshBasicMaterial | undefined;
            if (mat && mat.transparent) {
              mat.opacity = alpha * 0.85;
            }
          }
        });
      }
    }

    // 5. Update Turn Evolution Event Callouts
    if (this.turnEventSprites.length > 0 && this.turnAnimStartMs > 0) {
      const prog = (now - this.turnAnimStartMs) / this.turnAnimDurationMs;
      if (prog >= 1) {
        while (this.turnEventGroup.children.length > 0) {
          this.turnEventGroup.remove(this.turnEventGroup.children.pop()!);
        }
        this.turnEventSprites = [];
      } else {
        const fade = prog < 0.72 ? 1 : (1 - prog) / 0.28;
        for (const item of this.turnEventSprites) {
          item.sprite.position.y = item.baseY + prog * 0.55;
          (item.sprite.material as THREE.SpriteMaterial).opacity = fade;
          const rs = 1 + prog * 1.5;
          item.ring.scale.set(rs, rs, 1);
          (item.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
        }
      }
    }

    // 6. Apply Trauma-Based Camera Shake (zero drift: applied before render, removed right after)
    let shook = false;
    if (this.cameraTrauma > 0.004 && !this.isTitleShowcase) {
      const mag = this.cameraTrauma * this.cameraTrauma * 0.28;
      this.shakeOffset.set(
        Math.sin(t * 47.3) * mag,
        Math.cos(t * 53.7) * mag * 0.55,
        Math.sin(t * 61.1 + 1.4) * mag,
      );
      this.camera.position.add(this.shakeOffset);
      shook = true;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.15);
    }

    // 7. Render & Pace Next Frame
    this.renderer.render(this.scene, this.camera);

    if (shook) {
      this.camera.position.sub(this.shakeOffset);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.clearLongPressTimer();
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerCancel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);

    this.controls.dispose();
    this.textures.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
