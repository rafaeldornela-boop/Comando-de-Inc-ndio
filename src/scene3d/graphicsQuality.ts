export type GraphicsQualityTier = 'low' | 'medium' | 'high';
export type GraphicsQualityPreference = 'auto' | GraphicsQualityTier;

export interface DeviceGraphicsCapabilities {
  isSoftwareGl: boolean;
  gpuRenderer: string;
  deviceMemoryGb?: number;
  hardwareConcurrency?: number;
  maxTextureSize?: number;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  isCoarsePointer: boolean;
  prefersReducedMotion: boolean;
}

export interface GraphicsQualityConfig {
  tier: GraphicsQualityTier;
  label: string;
  pixelRatioCap: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  maxFireLights: number;
  maxSmokeLayersPerTile: number;
  maxAnisotropyCap: number;
  useBumpMaps: boolean;
  envMapEnabled: boolean;
  /** Minimum interval in ms between frames (0 = native rAF speed). */
  targetFrameIntervalMs: number;
}

const STORAGE_KEY = 'comando_incendio_graphics_quality_v1';

const LOW_END_GPU_RE =
  /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mali-4\d\d|Mali-T\d\d\d|Mali-G3\d|Mali-G51|Mali-G52|Adreno \(TM\) [345]\d\d|Adreno \(TM\) 61\d|PowerVR GE8\d\d\d|Intel\(R\) HD Graphics [345]\d\d/i;

const HIGH_END_GPU_RE =
  /RTX|GTX 1[0678]\d\d|GTX 2\d\d\d|RX [5678]\d\d\d|Radeon Pro|Apple M[1-9]|Apple GPU|Adreno \(TM\) 7[3456]\d|Immortalis-G7/i;

export const GRAPHICS_QUALITY_PRESETS: Record<GraphicsQualityTier, GraphicsQualityConfig> = {
  low: {
    tier: 'low',
    label: 'Baixa',
    pixelRatioCap: 1,
    antialias: false,
    shadowsEnabled: false,
    shadowMapSize: 512,
    maxFireLights: 1,
    maxSmokeLayersPerTile: 1,
    maxAnisotropyCap: 1,
    useBumpMaps: false,
    envMapEnabled: true,
    targetFrameIntervalMs: 33,
  },
  medium: {
    tier: 'medium',
    label: 'Média',
    pixelRatioCap: 1.5,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 512,
    maxFireLights: 2,
    maxSmokeLayersPerTile: 2,
    maxAnisotropyCap: 4,
    useBumpMaps: true,
    envMapEnabled: true,
    targetFrameIntervalMs: 0,
  },
  high: {
    tier: 'high',
    label: 'Alta',
    pixelRatioCap: 2,
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    maxFireLights: 4,
    maxSmokeLayersPerTile: 3,
    maxAnisotropyCap: 8,
    useBumpMaps: true,
    envMapEnabled: true,
    targetFrameIntervalMs: 0,
  },
};

export function resolveAutoQualityTier(caps: DeviceGraphicsCapabilities): GraphicsQualityTier {
  if (caps.isSoftwareGl) {
    return 'low';
  }

  const isCompactViewport = Math.min(caps.viewportWidth, caps.viewportHeight) <= 768;
  const isMobileLike = caps.isCoarsePointer || isCompactViewport;
  const lowEndGpu = LOW_END_GPU_RE.test(caps.gpuRenderer);
  const highEndGpu = HIGH_END_GPU_RE.test(caps.gpuRenderer);

  if (lowEndGpu) {
    return 'low';
  }

  if (caps.maxTextureSize !== undefined && caps.maxTextureSize <= 2048) {
    return 'low';
  }

  if (caps.deviceMemoryGb !== undefined && caps.deviceMemoryGb <= 2) {
    return 'low';
  }

  if (isMobileLike) {
    const lowMem = caps.deviceMemoryGb !== undefined && caps.deviceMemoryGb <= 3;
    const lowCores = caps.hardwareConcurrency !== undefined && caps.hardwareConcurrency <= 4;
    if (lowMem || (lowCores && !highEndGpu)) {
      return 'low';
    }

    const strongMem = caps.deviceMemoryGb === undefined || caps.deviceMemoryGb >= 6;
    const strongCores = caps.hardwareConcurrency === undefined || caps.hardwareConcurrency >= 6;
    if (highEndGpu && strongMem && strongCores && !caps.prefersReducedMotion) {
      return 'high';
    }
    return 'medium';
  }

  // Desktop / Laptop: preserve High quality unless hardware is clearly constrained
  const constrainedDesktop =
    (caps.deviceMemoryGb !== undefined && caps.deviceMemoryGb <= 4) &&
    (caps.hardwareConcurrency !== undefined && caps.hardwareConcurrency <= 2);

  if (constrainedDesktop) {
    return 'medium';
  }

  return 'high';
}

export function resolveGraphicsConfig(
  caps: DeviceGraphicsCapabilities,
  preference: GraphicsQualityPreference = 'auto',
): GraphicsQualityConfig {
  // Always honor software-GL guard so CPU-rendered WebGL never enables heavy shadows/AA
  if (caps.isSoftwareGl) {
    return {
      ...GRAPHICS_QUALITY_PRESETS.low,
      targetFrameIntervalMs: 0, // Software GL uses afterDraw() pacing directly
    };
  }
  const tier: GraphicsQualityTier =
    preference === 'auto' ? resolveAutoQualityTier(caps) : preference;
  return GRAPHICS_QUALITY_PRESETS[tier];
}

export function stepDownQualityTier(current: GraphicsQualityTier): GraphicsQualityTier {
  if (current === 'high') return 'medium';
  return 'low';
}

export function computeEffectivePixelRatio(
  devicePixelRatio: number,
  config: GraphicsQualityConfig,
): number {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.max(1, Math.min(safeDpr, config.pixelRatioCap));
}

export function loadGraphicsQualityPreference(): GraphicsQualityPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'auto' || raw === 'low' || raw === 'medium' || raw === 'high') {
      return raw;
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return 'auto';
}

export function saveGraphicsQualityPreference(pref: GraphicsQualityPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function probeDeviceGraphicsCapabilities(): DeviceGraphicsCapabilities {
  let isSoftwareGl = false;
  let gpuRenderer = '';
  let maxTextureSize: number | undefined;

  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) {
      isSoftwareGl = true;
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      gpuRenderer = String(gl.getParameter(param) ?? '');
      const texSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE));
      if (Number.isFinite(texSize) && texSize > 0) {
        maxTextureSize = texSize;
      }
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRenderer);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    isSoftwareGl = true;
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    isSoftwareGl,
    gpuRenderer,
    deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    hardwareConcurrency:
      typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    maxTextureSize,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1440,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 900,
    isCoarsePointer,
    prefersReducedMotion,
  };
}
