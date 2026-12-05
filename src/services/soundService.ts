import {
  DEFAULT_SOUND_VOLUME,
  RAPID_TAP_COOLDOWN_MS,
  SOUND_ASSET_URLS,
  shouldAllowSoundPlayback,
  type SoundEffectKind,
  type SoundGateState,
} from './soundLogic';

export type { SoundEffectKind };

export interface SoundPlaybackTelemetry {
  lastPlayedKind: SoundEffectKind | null;
  playCounts: Record<SoundEffectKind, number>;
  blockedCount: number;
  unlocked: boolean;
}

class SoundService {
  private gateState: SoundGateState = {
    enabled: true,
    lastPlayedAt: {},
  };

  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private decodedBuffers: Partial<Record<SoundEffectKind, AudioBuffer>> = {};
  private loadingPromises: Partial<Record<SoundEffectKind, Promise<void>>> = {};
  private unlockListenersAttached = false;
  private telemetry: SoundPlaybackTelemetry = {
    lastPlayedKind: null,
    playCounts: { habit: 0, workout: 0, levelUp: 0, whoosh: 0 },
    blockedCount: 0,
    unlocked: false,
  };

  setEnabled(enabled: boolean): void {
    this.gateState.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.gateState.enabled;
  }

  getTelemetry(): SoundPlaybackTelemetry {
    return {
      ...this.telemetry,
      playCounts: { ...this.telemetry.playCounts },
    };
  }

  resetTelemetry(): void {
    this.gateState.lastPlayedAt = {};
    this.telemetry = {
      lastPlayedKind: null,
      playCounts: { habit: 0, workout: 0, levelUp: 0, whoosh: 0 },
      blockedCount: 0,
      unlocked: this.telemetry.unlocked,
    };
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = DEFAULT_SOUND_VOLUME;
      this.masterGain.connect(this.audioCtx.destination);
    }
    return this.audioCtx;
  }

  private async preloadFile(kind: SoundEffectKind): Promise<void> {
    if (this.decodedBuffers[kind]) return;
    const assetUrl = SOUND_ASSET_URLS[kind];
    if (!assetUrl) return;
    if (this.loadingPromises[kind]) return this.loadingPromises[kind];

    const ctx = this.ensureContext();
    if (!ctx || typeof fetch === 'undefined') return;

    const task = (async () => {
      try {
        const res = await fetch(assetUrl);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.decodedBuffers[kind] = decoded;
      } catch {
        // Fallback Web Audio synth handles playback seamlessly if fetch/decode fails
      }
    })();

    this.loadingPromises[kind] = task;
    return task;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    this.telemetry.unlocked = true;
    void this.preloadFile('habit');
    void this.preloadFile('workout');
    void this.preloadFile('levelUp');
  }

  attachUnlockListeners(): void {
    if (typeof window === 'undefined' || this.unlockListenersAttached) return;
    this.unlockListenersAttached = true;

    const handleFirstTap = () => {
      this.unlock();
      window.removeEventListener('pointerdown', handleFirstTap);
      window.removeEventListener('keydown', handleFirstTap);
      window.removeEventListener('touchstart', handleFirstTap);
    };

    window.addEventListener('pointerdown', handleFirstTap, { passive: true });
    window.addEventListener('keydown', handleFirstTap, { passive: true });
    window.addEventListener('touchstart', handleFirstTap, { passive: true });
  }

  play(kind: SoundEffectKind): boolean {
    const now = Date.now();
    if (!shouldAllowSoundPlayback(this.gateState, kind, now, RAPID_TAP_COOLDOWN_MS)) {
      this.telemetry.blockedCount += 1;
      return false;
    }

    this.gateState.lastPlayedAt[kind] = now;
    this.telemetry.lastPlayedKind = kind;
    this.telemetry.playCounts[kind] += 1;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return true;
    }

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }

    const buffer = this.decodedBuffers[kind];
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.masterGain);
      source.start(0);
    } else {
      this.playSynthFallback(ctx, this.masterGain, kind);
      void this.preloadFile(kind);
    }

    return true;
  }

  private playSynthFallback(
    ctx: AudioContext,
    destination: GainNode,
    kind: SoundEffectKind
  ): void {
    const t0 = ctx.currentTime;

    if (kind === 'whoosh') {
      // Quiet, airy 0.24s bandpass-filtered whoosh tied to Sound effects toggle
      const duration = 0.24;
      const sampleCount = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.55;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(320, t0);
      filter.frequency.exponentialRampToValueAtTime(1150, t0 + 0.11);
      filter.frequency.exponentialRampToValueAtTime(420, t0 + duration);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.16, t0 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      noise.connect(filter).connect(gain).connect(destination);
      noise.start(t0);
      noise.stop(t0 + duration + 0.02);
      return;
    }

    if (kind === 'habit') {
      // Soft pop (0.06s) + gentle chime (~0.38s total)
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(420, t0);
      popOsc.frequency.exponentialRampToValueAtTime(150, t0 + 0.055);
      popGain.gain.setValueAtTime(0.001, t0);
      popGain.gain.linearRampToValueAtTime(0.45, t0 + 0.006);
      popGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);
      popOsc.connect(popGain).connect(destination);
      popOsc.start(t0);
      popOsc.stop(t0 + 0.065);

      const notes = [1046.5, 1567.98];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0 + 0.035);
        gain.gain.setValueAtTime(0.001, t0 + 0.035);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.42 : 0.22, t0 + 0.048);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.40);
        osc.connect(gain).connect(destination);
        osc.start(t0 + 0.035);
        osc.stop(t0 + 0.42);
      });
      return;
    }

    if (kind === 'workout') {
      // Warm ascending 4-note chord (~1.0s)
      const notes = [
        { offset: 0.0, freq: 523.25, end: 0.55 },
        { offset: 0.11, freq: 659.25, end: 0.65 },
        { offset: 0.22, freq: 783.99, end: 0.78 },
        { offset: 0.34, freq: 1046.5, end: 1.0 },
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, t0 + n.offset);
        gain.gain.setValueAtTime(0.001, t0 + n.offset);
        gain.gain.linearRampToValueAtTime(0.36, t0 + n.offset + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.end);
        osc.connect(gain).connect(destination);
        osc.start(t0 + n.offset);
        osc.stop(t0 + n.end + 0.02);
      });
      return;
    }

    // levelUp fanfare (~1.5s)
    const fanfare = [
      { offset: 0.0, freq: 392.0, end: 0.42, gain: 0.3 },
      { offset: 0.13, freq: 523.25, end: 0.55, gain: 0.32 },
      { offset: 0.26, freq: 659.25, end: 0.7, gain: 0.34 },
      { offset: 0.39, freq: 783.99, end: 0.95, gain: 0.36 },
      { offset: 0.56, freq: 1046.5, end: 1.48, gain: 0.42 },
      { offset: 0.56, freq: 523.25, end: 1.48, gain: 0.25 },
      { offset: 0.56, freq: 783.99, end: 1.45, gain: 0.22 },
    ];
    fanfare.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t0 + n.offset);
      gain.gain.setValueAtTime(0.001, t0 + n.offset);
      gain.gain.linearRampToValueAtTime(n.gain, t0 + n.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.end);
      osc.connect(gain).connect(destination);
      osc.start(t0 + n.offset);
      osc.stop(t0 + n.end + 0.02);
    });
  }
}

export const soundService = new SoundService();

if (typeof window !== 'undefined') {
  (window as unknown as { __braceSoundService?: SoundService }).__braceSoundService =
    soundService;
}
