export type SoundCue =
  | 'step'
  | 'hose'
  | 'hose_connect'
  | 'extinguisher'
  | 'door'
  | 'breach'
  | 'inspect'
  | 'thermal'
  | 'medkit'
  | 'pickup'
  | 'rescue'
  | 'resupply'
  | 'trade'
  | 'support'
  | 'select'
  | 'turn_end'
  | 'fire_spread'
  | 'alarm'
  | 'radio_chirp'
  | 'undo'
  | 'explosion'
  | 'flashover'
  | 'collapse'
  | 'ladder'
  | 'floor_switch'
  | 'victory'
  | 'defeat'
  | 'error';

export interface AudioSettings {
  masterVolume: number;   // 0..1
  sfxVolume: number;      // 0..1
  ambienceVolume: number; // 0..1
  radioVolume: number;    // 0..1
  muted: boolean;
}

export interface AmbienceStateInput {
  activeFires: number;
  maxFireLevel: number;
  smokeCount: number;
  active: boolean;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 0.85,
  sfxVolume: 0.9,
  ambienceVolume: 0.55,
  radioVolume: 0.8,
  muted: false,
};

const AUDIO_STORAGE_KEY = 'comando_incendio_audio_settings_v1';

export function clampUnitVolume(v: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

export function normalizeAudioSettings(partial?: Partial<AudioSettings> | null): AudioSettings {
  return {
    masterVolume: clampUnitVolume(partial?.masterVolume ?? DEFAULT_AUDIO_SETTINGS.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume),
    sfxVolume: clampUnitVolume(partial?.sfxVolume ?? DEFAULT_AUDIO_SETTINGS.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
    ambienceVolume: clampUnitVolume(partial?.ambienceVolume ?? DEFAULT_AUDIO_SETTINGS.ambienceVolume, DEFAULT_AUDIO_SETTINGS.ambienceVolume),
    radioVolume: clampUnitVolume(partial?.radioVolume ?? DEFAULT_AUDIO_SETTINGS.radioVolume, DEFAULT_AUDIO_SETTINGS.radioVolume),
    muted: Boolean(partial?.muted ?? DEFAULT_AUDIO_SETTINGS.muted),
  };
}

export function loadAudioSettings(): AudioSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    return normalizeAudioSettings(JSON.parse(raw) as Partial<AudioSettings>);
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(normalizeAudioSettings(settings)));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function computeAmbienceTargetGain(input: AmbienceStateInput): number {
  if (!input.active) return 0;
  const fireFactor = Math.min(1, input.activeFires / 8) * 0.65 + Math.min(1, input.maxFireLevel / 3) * 0.25;
  const smokeFactor = Math.min(1, input.smokeCount / 14) * 0.1;
  return Math.min(0.28, (fireFactor + smokeFactor) * 0.28);
}

class TacticalSoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };

  // Multi-bus mixer nodes
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private radioGain: GainNode | null = null;

  // Continuous procedural fire/scene ambience nodes
  private ambienceStarted = false;
  private ambienceTargetGain: GainNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private lastAmbienceState: AmbienceStateInput = {
    activeFires: 0,
    maxFireLevel: 0,
    smokeCount: 0,
    active: false,
  };

  private ensureContext(): AudioContext | null {
    if (this.settings.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.setupMixerBuses(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupMixerBuses(ctx: AudioContext): void {
    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.ambienceGain = ctx.createGain();
    this.radioGain = ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.radioGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.syncMixerGains();
  }

  private syncMixerGains(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambienceGain || !this.radioGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.03);
    this.ambienceGain.gain.setTargetAtTime(this.settings.ambienceVolume, now, 0.05);
    this.radioGain.gain.setTargetAtTime(this.settings.radioVolume, now, 0.03);
  }

  private ensureAmbienceGraph(ctx: AudioContext): void {
    if (this.ambienceStarted || !this.ambienceGain) return;
    this.ambienceStarted = true;

    // Looping low-passed noise bed simulating distant structural fire roar & crackle
    const duration = 2.5;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < sampleCount; i++) {
      const white = Math.random() * 2 - 1;
      // Pink/brown-ish filtered rumble + sparse crisp crackles
      lastOut = (lastOut + 0.04 * white) / 1.04;
      const crackle = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.45 : 0;
      data[i] = Math.max(-1, Math.min(1, lastOut * 3.4 + crackle));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, ctx.currentTime);
    filter.Q.setValueAtTime(0.8, ctx.currentTime);

    const dynamicGain = ctx.createGain();
    dynamicGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    src.connect(filter);
    filter.connect(dynamicGain);
    dynamicGain.connect(this.ambienceGain);
    src.start();

    this.ambienceFilter = filter;
    this.ambienceTargetGain = dynamicGain;
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public applySettings(next: Partial<AudioSettings>): AudioSettings {
    this.settings = normalizeAudioSettings({ ...this.settings, ...next });
    this.syncMixerGains();
    if (this.settings.muted) {
      this.applyAmbienceLevel();
    } else if (this.ctx) {
      this.applyAmbienceLevel();
    }
    return this.getSettings();
  }

  public isMuted(): boolean {
    return this.settings.muted;
  }

  public toggleMute(): boolean {
    this.applySettings({ muted: !this.settings.muted });
    return this.settings.muted;
  }

  public updateAmbience(input: AmbienceStateInput): void {
    this.lastAmbienceState = { ...input };
    // Only spin up ambience once audio context already exists (respects browser autoplay policy)
    if (!this.ctx || this.settings.muted) {
      this.applyAmbienceLevel();
      return;
    }
    this.ensureAmbienceGraph(this.ctx);
    this.applyAmbienceLevel();
  }

  private applyAmbienceLevel(): void {
    if (!this.ctx || !this.ambienceTargetGain || !this.ambienceFilter) return;
    const now = this.ctx.currentTime;
    const target = this.settings.muted
      ? 0
      : computeAmbienceTargetGain(this.lastAmbienceState);
    this.ambienceTargetGain.gain.setTargetAtTime(Math.max(0.0001, target), now, 0.18);
    const cutoff = 260 + Math.min(3, this.lastAmbienceState.maxFireLevel) * 140;
    this.ambienceFilter.frequency.setTargetAtTime(cutoff, now, 0.2);
  }

  private getBus(kind: 'sfx' | 'radio'): AudioNode | null {
    if (!this.ctx) return null;
    if (kind === 'radio') return this.radioGain ?? this.ctx.destination;
    return this.sfxGain ?? this.ctx.destination;
  }

  public play(cue: SoundCue): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Start ambience smoothly on first user-triggered audio event if active
    if (this.lastAmbienceState.active && !this.ambienceStarted) {
      this.ensureAmbienceGraph(ctx);
      this.applyAmbienceLevel();
    }

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    const sfxOut = this.getBus('sfx') ?? ctx.destination;
    const radioOut = this.getBus('radio') ?? ctx.destination;

    switch (cue) {
      case 'select': {
        this.tone(ctx, sfxOut, 'triangle', 540 * jitter, 680 * jitter, 0.06, 0.07, now);
        break;
      }
      case 'step': {
        this.noiseBurst(ctx, sfxOut, 0.055, 420 * jitter, 0.08, now);
        break;
      }
      case 'hose': {
        this.noiseBurst(ctx, sfxOut, 0.28, 1200 * jitter, 0.14, now);
        this.tone(ctx, sfxOut, 'sine', 240, 140, 0.22, 0.05, now);
        break;
      }
      case 'hose_connect': {
        this.tone(ctx, sfxOut, 'triangle', 340, 520, 0.07, 0.09, now);
        this.tone(ctx, sfxOut, 'square', 680, 620, 0.05, 0.06, now + 0.055);
        this.noiseBurst(ctx, sfxOut, 0.14, 1500, 0.08, now + 0.08);
        break;
      }
      case 'extinguisher': {
        this.noiseBurst(ctx, sfxOut, 0.22, 2400 * jitter, 0.14, now);
        break;
      }
      case 'door': {
        this.tone(ctx, sfxOut, 'square', 190 * jitter, 120, 0.07, 0.06, now);
        this.tone(ctx, sfxOut, 'triangle', 320, 260, 0.05, 0.05, now + 0.04);
        break;
      }
      case 'breach': {
        this.noiseBurst(ctx, sfxOut, 0.16, 300, 0.20, now);
        this.tone(ctx, sfxOut, 'sawtooth', 160, 52, 0.18, 0.15, now);
        break;
      }
      case 'inspect': {
        this.tone(ctx, sfxOut, 'sine', 480, 640, 0.09, 0.07, now);
        this.tone(ctx, sfxOut, 'sine', 640, 820, 0.10, 0.07, now + 0.08);
        break;
      }
      case 'thermal': {
        this.tone(ctx, sfxOut, 'sine', 960, 1480, 0.16, 0.085, now);
        this.tone(ctx, sfxOut, 'sine', 1240, 760, 0.22, 0.065, now + 0.12);
        this.tone(ctx, sfxOut, 'triangle', 1680, 1180, 0.14, 0.04, now + 0.22);
        break;
      }
      case 'medkit': {
        this.tone(ctx, sfxOut, 'sine', 523.25, 659.25, 0.12, 0.08, now);
        this.tone(ctx, sfxOut, 'sine', 659.25, 783.99, 0.16, 0.08, now + 0.1);
        break;
      }
      case 'pickup': {
        this.tone(ctx, sfxOut, 'triangle', 300, 440, 0.11, 0.08, now);
        break;
      }
      case 'rescue': {
        this.tone(ctx, sfxOut, 'triangle', 523.25, 523.25, 0.12, 0.1, now);
        this.tone(ctx, sfxOut, 'triangle', 659.25, 659.25, 0.12, 0.1, now + 0.1);
        this.tone(ctx, sfxOut, 'triangle', 783.99, 1046.5, 0.24, 0.11, now + 0.2);
        break;
      }
      case 'resupply':
      case 'trade': {
        this.tone(ctx, sfxOut, 'triangle', 380, 520, 0.08, 0.07, now);
        this.tone(ctx, sfxOut, 'triangle', 520, 620, 0.09, 0.07, now + 0.07);
        break;
      }
      case 'support': {
        this.tone(ctx, sfxOut, 'sine', 440, 660, 0.1, 0.08, now);
        this.tone(ctx, sfxOut, 'sine', 660, 880, 0.14, 0.08, now + 0.09);
        break;
      }
      case 'radio_chirp': {
        // Authentic tactical VHF walkie-talkie roger chirp + subtle squelch tail
        this.noiseBurst(ctx, radioOut, 0.045, 2200, 0.06, now);
        this.tone(ctx, radioOut, 'sine', 1320, 1580, 0.055, 0.08, now + 0.02);
        this.tone(ctx, radioOut, 'sine', 1580, 1180, 0.065, 0.07, now + 0.08);
        this.noiseBurst(ctx, radioOut, 0.04, 1850, 0.045, now + 0.14);
        break;
      }
      case 'undo': {
        this.tone(ctx, sfxOut, 'triangle', 520, 340, 0.09, 0.08, now);
        this.tone(ctx, sfxOut, 'triangle', 340, 260, 0.08, 0.06, now + 0.065);
        break;
      }
      case 'ladder': {
        this.tone(ctx, sfxOut, 'square', 280, 420, 0.07, 0.06, now);
        this.tone(ctx, sfxOut, 'triangle', 460, 580, 0.09, 0.06, now + 0.07);
        break;
      }
      case 'floor_switch': {
        this.tone(ctx, sfxOut, 'sine', 420, 640, 0.07, 0.065, now);
        break;
      }
      case 'turn_end': {
        this.tone(ctx, sfxOut, 'triangle', 260, 196, 0.15, 0.08, now);
        break;
      }
      case 'fire_spread': {
        this.noiseBurst(ctx, sfxOut, 0.32, 520, 0.11, now);
        this.tone(ctx, sfxOut, 'sawtooth', 120, 85, 0.25, 0.06, now);
        break;
      }
      case 'explosion': {
        this.noiseBurst(ctx, sfxOut, 0.55, 210, 0.28, now);
        this.tone(ctx, sfxOut, 'sawtooth', 110, 32, 0.45, 0.22, now);
        this.noiseBurst(ctx, sfxOut, 0.3, 680, 0.14, now + 0.08);
        break;
      }
      case 'flashover': {
        this.noiseBurst(ctx, sfxOut, 0.46, 860, 0.22, now);
        this.tone(ctx, sfxOut, 'sawtooth', 180, 64, 0.36, 0.15, now);
        break;
      }
      case 'collapse': {
        this.noiseBurst(ctx, sfxOut, 0.48, 260, 0.24, now);
        this.tone(ctx, sfxOut, 'square', 95, 38, 0.38, 0.16, now);
        this.noiseBurst(ctx, sfxOut, 0.22, 420, 0.12, now + 0.16);
        break;
      }
      case 'alarm': {
        this.tone(ctx, radioOut, 'sawtooth', 620, 440, 0.16, 0.09, now);
        this.tone(ctx, radioOut, 'sawtooth', 620, 440, 0.16, 0.09, now + 0.19);
        break;
      }
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          this.tone(ctx, sfxOut, 'triangle', freq, freq, 0.22, 0.1, now + i * 0.11);
        });
        break;
      }
      case 'defeat': {
        const notes = [329.63, 293.66, 246.94, 196.0];
        notes.forEach((freq, i) => {
          this.tone(ctx, sfxOut, 'sawtooth', freq, freq * 0.96, 0.26, 0.08, now + i * 0.15);
        });
        break;
      }
      case 'error': {
        this.tone(ctx, sfxOut, 'square', 180, 140, 0.1, 0.06, now);
        break;
      }
    }
  }

  private tone(
    ctx: AudioContext,
    dest: AudioNode,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    startTime: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    duration: number,
    filterFreq: number,
    volume: number,
    startTime: number,
  ) {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(1.1, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}

export const soundEngine = new TacticalSoundEngine();
