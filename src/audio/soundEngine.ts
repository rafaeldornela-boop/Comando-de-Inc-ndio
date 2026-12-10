export type SoundCue =
  | 'step'
  | 'hose'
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
  | 'victory'
  | 'defeat'
  | 'error';

class TacticalSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public play(cue: SoundCue): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    switch (cue) {
      case 'select': {
        this.tone(ctx, 'triangle', 540 * jitter, 680 * jitter, 0.06, 0.07, now);
        break;
      }
      case 'step': {
        this.noiseBurst(ctx, 0.055, 420 * jitter, 0.08, now);
        break;
      }
      case 'hose': {
        this.noiseBurst(ctx, 0.28, 1200 * jitter, 0.14, now);
        this.tone(ctx, 'sine', 240, 140, 0.22, 0.05, now);
        break;
      }
      case 'extinguisher': {
        this.noiseBurst(ctx, 0.22, 2400 * jitter, 0.14, now);
        break;
      }
      case 'door': {
        this.tone(ctx, 'square', 190 * jitter, 120, 0.07, 0.06, now);
        this.tone(ctx, 'triangle', 320, 260, 0.05, 0.05, now + 0.04);
        break;
      }
      case 'breach': {
        this.noiseBurst(ctx, 0.16, 300, 0.20, now);
        this.tone(ctx, 'sawtooth', 160, 52, 0.18, 0.15, now);
        break;
      }
      case 'inspect': {
        this.tone(ctx, 'sine', 480, 640, 0.09, 0.07, now);
        this.tone(ctx, 'sine', 640, 820, 0.10, 0.07, now + 0.08);
        break;
      }
      case 'thermal': {
        this.tone(ctx, 'sine', 960, 1480, 0.14, 0.08, now);
        this.tone(ctx, 'sine', 1200, 880, 0.16, 0.06, now + 0.12);
        break;
      }
      case 'medkit': {
        this.tone(ctx, 'sine', 523.25, 659.25, 0.12, 0.08, now);
        this.tone(ctx, 'sine', 659.25, 783.99, 0.16, 0.08, now + 0.1);
        break;
      }
      case 'pickup': {
        this.tone(ctx, 'triangle', 300, 440, 0.11, 0.08, now);
        break;
      }
      case 'rescue': {
        this.tone(ctx, 'triangle', 523.25, 523.25, 0.12, 0.1, now);
        this.tone(ctx, 'triangle', 659.25, 659.25, 0.12, 0.1, now + 0.1);
        this.tone(ctx, 'triangle', 783.99, 1046.5, 0.24, 0.11, now + 0.2);
        break;
      }
      case 'resupply':
      case 'trade': {
        this.tone(ctx, 'triangle', 380, 520, 0.08, 0.07, now);
        this.tone(ctx, 'triangle', 520, 620, 0.09, 0.07, now + 0.07);
        break;
      }
      case 'support': {
        this.tone(ctx, 'sine', 440, 660, 0.1, 0.08, now);
        this.tone(ctx, 'sine', 660, 880, 0.14, 0.08, now + 0.09);
        break;
      }
      case 'turn_end': {
        this.tone(ctx, 'triangle', 260, 196, 0.15, 0.08, now);
        break;
      }
      case 'fire_spread': {
        this.noiseBurst(ctx, 0.32, 520, 0.11, now);
        this.tone(ctx, 'sawtooth', 120, 85, 0.25, 0.06, now);
        break;
      }
      case 'alarm': {
        this.tone(ctx, 'sawtooth', 620, 440, 0.16, 0.09, now);
        this.tone(ctx, 'sawtooth', 620, 440, 0.16, 0.09, now + 0.19);
        break;
      }
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          this.tone(ctx, 'triangle', freq, freq, 0.22, 0.1, now + i * 0.11);
        });
        break;
      }
      case 'defeat': {
        const notes = [329.63, 293.66, 246.94, 196.0];
        notes.forEach((freq, i) => {
          this.tone(ctx, 'sawtooth', freq, freq * 0.96, 0.26, 0.08, now + i * 0.15);
        });
        break;
      }
      case 'error': {
        this.tone(ctx, 'square', 180, 140, 0.1, 0.06, now);
        break;
      }
    }
  }

  private tone(
    ctx: AudioContext,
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
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    duration: number,
    filterFreq: number,
    volume: number,
    startTime: number,
  ) {
    const sampleCount = Math.floor(ctx.sampleRate * duration);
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
    gain.connect(ctx.destination);

    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }
}

export const soundEngine = new TacticalSoundEngine();
