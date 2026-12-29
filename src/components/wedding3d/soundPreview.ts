import type { ThemeId } from "./types";

export interface SoundSpatial {
  /** -1 (source to the left) .. +1 (source to the right). */
  pan: number;
  /** 0 (far) .. 1 (close to the source). */
  proximity: number;
}

export type SoundProfileId = "wedding" | "birthday" | "concert" | "campus" | "corporate";

export interface SoundPreviewOptions {
  eventType?: string | null;
  theme?: ThemeId | null;
  volume?: number;
  muted?: boolean;
}

export interface SoundProfileInfo {
  id: SoundProfileId;
  label: string;
  description: string;
}

export function soundProfileFor(eventType?: string | null): SoundProfileInfo {
  const t = (eventType || "").toLowerCase();
  if (t.includes("concert") || t.includes("festival")) {
    return {
      id: "concert",
      label: "Festival crowd + bass groove",
      description: "Low crowd bed with a soft kick and bass pulse",
    };
  }
  if (t.includes("campus") || t.includes("college") || t.includes("university")) {
    return {
      id: "campus",
      label: "Campus crowd murmur + acoustic plucks",
      description: "Light crowd murmur with gentle acoustic plucks",
    };
  }
  if (t.includes("corporate") || t.includes("conference") || t.includes("business")) {
    return {
      id: "corporate",
      label: "Conference room ambience + cue chime",
      description: "Subtle room ambience with a soft cue chime",
    };
  }
  if (t.includes("birthday") || t.includes("party")) {
    return {
      id: "birthday",
      label: "Birthday marimba pulse",
      description: "Soft upbeat pulse with a light percussion bed",
    };
  }
  return {
    id: "wedding",
    label: "Wedding drone + bells",
    description: "Soft tanpura-style drone with gentle bells",
  };
}

const PAD_NOTES = [146.83, 220.0, 293.66, 369.99]; // D major-ish tanpura drone
const BELL_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 739.99];
const BIRTHDAY_NOTES = [
  523.25, 659.25, 783.99, 659.25, 587.33, 783.99, 880.0, 783.99,
  523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 587.33,
];
const CONCERT_BASS = [110.0, 110.0, 98.0, 98.0, 130.81, 130.81, 82.41, 82.41];
const CONCERT_ARP = [
  440.0, 523.25, 659.25, 523.25, 440.0, 392.0, 523.25, 659.25,
  783.99, 659.25, 587.33, 523.25, 440.0, 392.0, 329.63, 440.0,
];
const CAMPUS_CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C
  [246.94, 293.66, 392.0], // G
  [261.63, 329.63, 440.0], // Am
  [261.63, 349.23, 440.0], // F
];
const CAMPUS_PATTERN = [0, 1, 2, 1, 0, 2, 1, 2];

type NoiseFilterType = BiquadFilterType;

/**
 * Procedural Web Audio preview (no external or licensed audio files).
 * Each event type gets its own soft, off-by-default ambience, panned toward
 * the stage/speakers as the camera moves. Audio is only started by a user
 * gesture and is always a relative planning preview, not an acoustic model.
 */
export class AmbientSoundPreview {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private busGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private timers: number[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private step = 0;
  private starting = false;
  private baseGain = 0.17;
  private volume = 0.8;
  private muted = false;
  private profileId: SoundProfileId = "wedding";

  get running(): boolean {
    return this.ctx !== null && this.ctx.state !== "closed";
  }

  get profile(): SoundProfileId {
    return this.profileId;
  }

  async start(options: SoundPreviewOptions = {}): Promise<void> {
    if (this.ctx || this.starting) return;
    if (typeof window === "undefined") return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error("Web Audio is not supported in this browser.");
    this.starting = true;
    try {
      const profile = soundProfileFor(options.eventType);
      this.profileId = profile.id;
      this.volume = Math.max(0, Math.min(1, options.volume ?? 0.8));
      this.muted = options.muted === true;
      this.baseGain =
        profile.id === "wedding"
          ? 0.17
          : profile.id === "corporate"
            ? 0.14
            : profile.id === "campus"
              ? 0.15
              : 0.16;
      this.step = 0;
      this.noiseBuffer = null;

      const ctx = new Ctor();
      this.ctx = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, this.effectiveGain()),
        ctx.currentTime + 1.1
      );
      master.connect(ctx.destination);
      this.master = master;

      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.7, ctx.currentTime);
      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime(0, ctx.currentTime);
        bus.connect(panner);
        panner.connect(master);
        this.panner = panner;
      } else {
        bus.connect(master);
      }
      this.busGain = bus;

      if (profile.id === "birthday") this.buildBirthday(ctx, bus);
      else if (profile.id === "concert") this.buildConcert(ctx, bus);
      else if (profile.id === "campus") this.buildCampus(ctx, bus);
      else if (profile.id === "corporate") this.buildCorporate(ctx, bus);
      else this.buildWedding(ctx, bus);
    } catch (error) {
      this.cleanup();
      throw error;
    } finally {
      this.starting = false;
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    this.applyMasterGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  update(spatial: SoundSpatial): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    const now = ctx.currentTime;
    if (this.panner) {
      const pan = Math.max(-1, Math.min(1, spatial.pan));
      this.panner.pan.setTargetAtTime(pan, now, 0.1);
    }
    if (this.busGain) {
      const proximity = Math.max(0, Math.min(1, spatial.proximity));
      this.busGain.gain.setTargetAtTime(0.55 + proximity * 0.5, now, 0.15);
    }
  }

  stop(): void {
    this.clearTimers();
    const ctx = this.ctx;
    const master = this.master;
    const sources = this.sources;
    this.ctx = null;
    this.master = null;
    this.busGain = null;
    this.panner = null;
    this.sources = [];
    this.noiseBuffer = null;
    if (!ctx) return;
    if (master) {
      try {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      } catch {
        // ignore
      }
    }
    window.setTimeout(() => {
      for (const source of sources) {
        try {
          source.stop();
        } catch {
          // already stopped
        }
      }
      try {
        if (ctx.state !== "closed") void ctx.close();
      } catch {
        // ignore
      }
    }, 450);
  }

  /* ----------------------------- Helpers ----------------------------- */

  private effectiveGain(): number {
    return this.muted ? 0.0001 : Math.max(0.0001, this.baseGain * this.volume);
  }

  private applyMasterGain(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || ctx.state === "closed") return;
    const now = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(this.effectiveGain(), now, 0.04);
    } catch {
      // ignore
    }
  }

  private addTimer(fn: () => void, ms: number): void {
    const id = window.setInterval(fn, ms);
    this.timers.push(id);
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearInterval(id);
    this.timers = [];
  }

  private cleanup(): void {
    this.clearTimers();
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.busGain = null;
    this.panner = null;
    this.sources = [];
    this.noiseBuffer = null;
    if (ctx) {
      try {
        if (ctx.state !== "closed") void ctx.close();
      } catch {
        // ignore
      }
    }
  }

  private getNoise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.floor(ctx.sampleRate * 3);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, white * 0.55 + last * 2.4));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private addLoopNoise(
    ctx: AudioContext,
    target: AudioNode,
    opts: {
      type: NoiseFilterType;
      frequency: number;
      q?: number;
      gain: number;
      lfoRate?: number;
      lfoDepth?: number;
    }
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type;
    filter.frequency.value = opts.frequency;
    filter.Q.value = opts.q ?? 0.7;
    const gain = ctx.createGain();
    gain.gain.value = opts.gain;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(target);
    if (opts.lfoRate) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = opts.lfoRate;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = opts.gain * (opts.lfoDepth ?? 0.4);
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      lfo.start();
      this.sources.push(lfo);
    }
    src.start(0, Math.random() * 2.2);
    this.sources.push(src);
  }

  private addPad(
    ctx: AudioContext,
    target: AudioNode,
    notes: number[],
    opts: { gain: number; filterFreq: number; type?: OscillatorType }
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = opts.filterFreq;
    filter.Q.value = 0.5;
    filter.connect(target);
    for (const freq of notes) {
      for (const [detune, mix, type] of [
        [-5, 1, opts.type ?? "triangle"],
        [6, 0.55, "sine"],
      ] as Array<[number, number, OscillatorType]>) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = opts.gain * mix;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.sources.push(osc);
      }
    }
  }

  private ping(
    target: AudioNode,
    freq: number,
    opts: {
      type?: OscillatorType;
      gain?: number;
      attack?: number;
      decay?: number;
      when?: number;
    } = {}
  ): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    const t0 = opts.when ?? ctx.currentTime;
    const attack = opts.attack ?? 0.012;
    const decay = opts.decay ?? 0.35;
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? "sine";
    osc.frequency.setValueAtTime(freq, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain ?? 0.07), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    osc.connect(g);
    g.connect(target);
    osc.start(t0);
    osc.stop(t0 + attack + decay + 0.06);
  }

  private noiseBurst(
    target: AudioNode,
    opts: {
      type: NoiseFilterType;
      frequency: number;
      q?: number;
      gain: number;
      attack?: number;
      decay: number;
      when?: number;
    }
  ): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    const t0 = opts.when ?? ctx.currentTime;
    const attack = opts.attack ?? 0.005;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type;
    filter.frequency.value = opts.frequency;
    filter.Q.value = opts.q ?? 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + opts.decay);
    src.connect(filter);
    filter.connect(g);
    g.connect(target);
    src.start(t0, Math.random() * 2);
    src.stop(t0 + attack + opts.decay + 0.06);
  }

  private kick(
    target: AudioNode,
    opts: {
      gain?: number;
      startFreq?: number;
      endFreq?: number;
      decay?: number;
      when?: number;
    } = {}
  ): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    const t0 = opts.when ?? ctx.currentTime;
    const decay = opts.decay ?? 0.2;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(opts.startFreq ?? 125, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq ?? 44), t0 + decay * 0.65);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain ?? 0.3), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    osc.connect(g);
    g.connect(target);
    osc.start(t0);
    osc.stop(t0 + decay + 0.06);
  }

  private bassNote(target: AudioNode, freq: number, gain = 0.18, decay = 0.42): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === "closed") return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, t0);
    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(freq, t0);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(260, t0);
    filter.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.8;
    osc.connect(filter);
    filter.connect(g);
    sub.connect(subGain);
    subGain.connect(g);
    g.connect(target);
    osc.start(t0);
    osc.stop(t0 + decay + 0.06);
    sub.start(t0);
    sub.stop(t0 + decay + 0.06);
  }

  /* ----------------------------- Profiles ----------------------------- */

  private buildWedding(ctx: AudioContext, bus: GainNode): void {
    // Soft low-pass filter keeps the drone warm instead of buzzy.
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(920, ctx.currentTime);
    filter.Q.setValueAtTime(0.6, ctx.currentTime);
    filter.connect(bus);

    // Slow breathing LFO on the pad level.
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0.02, ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(bus.gain);
    lfo.start();
    this.sources.push(lfo);

    for (let i = 0; i < PAD_NOTES.length; i++) {
      const freq = PAD_NOTES[i];
      for (const [detune, gainValue, type] of [
        [-5, 0.2, "sawtooth"],
        [6, 0.15, "triangle"],
      ] as Array<[number, number, OscillatorType]>) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.detune.setValueAtTime(detune, ctx.currentTime);
        const g = ctx.createGain();
        g.gain.setValueAtTime(gainValue * (i === 0 ? 1.1 : 0.8), ctx.currentTime);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.sources.push(osc);
      }
    }

    // Ambient feedback delay for bells.
    const delay = ctx.createDelay(1.0);
    delay.delayTime.setValueAtTime(0.42, ctx.currentTime);
    const feedback = ctx.createGain();
    feedback.gain.setValueAtTime(0.3, ctx.currentTime);
    const wet = ctx.createGain();
    wet.gain.setValueAtTime(0.28, ctx.currentTime);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(bus);

    const playBell = () => {
      if (!this.ctx || this.ctx.state === "closed") return;
      const now = this.ctx.currentTime;
      const sequence = [0, 2, 1, 3, 2, 4, 1, 5, 3, 2, 0, 4];
      const freq = BELL_NOTES[sequence[this.step % sequence.length] % BELL_NOTES.length];
      this.step++;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      const harmonic = this.ctx.createOscillator();
      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(freq * 2.01, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.075, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
      const hg = this.ctx.createGain();
      hg.gain.setValueAtTime(0.018, now);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      osc.connect(g);
      harmonic.connect(hg);
      hg.connect(g);
      g.connect(bus);
      g.connect(delay);
      osc.start(now);
      osc.stop(now + 2.2);
      harmonic.start(now);
      harmonic.stop(now + 1.4);
    };

    playBell();
    this.addTimer(playBell, 1900);
  }

  private buildBirthday(ctx: AudioContext, bus: GainNode): void {
    this.addPad(ctx, bus, [130.81, 196.0, 261.63], { gain: 0.03, filterFreq: 850 });
    const tick = () => {
      if (!this.ctx || this.ctx.state === "closed") return;
      const s = this.step++;
      const beat = s % 8;
      if (beat === 0 || beat === 4) {
        this.kick(bus, { gain: 0.34, decay: 0.17, startFreq: 112, endFreq: 48 });
      }
      if (beat === 2 || beat === 6) {
        this.noiseBurst(bus, { type: "bandpass", frequency: 1800, q: 0.9, gain: 0.1, decay: 0.09 });
      }
      if (beat % 2 === 1) {
        this.noiseBurst(bus, { type: "highpass", frequency: 6500, gain: 0.055, decay: 0.04 });
      }
      const note = BIRTHDAY_NOTES[s % BIRTHDAY_NOTES.length];
      if (beat % 2 === 0 || s % 8 === 3) {
        this.ping(bus, note, { type: "triangle", gain: 0.11, attack: 0.008, decay: 0.3 });
        this.ping(bus, note * 2, { type: "sine", gain: 0.03, attack: 0.008, decay: 0.22 });
      }
    };
    tick();
    this.addTimer(tick, 268);
  }

  private buildConcert(ctx: AudioContext, bus: GainNode): void {
    // Low crowd bed + sub rumble.
    this.addLoopNoise(ctx, bus, {
      type: "bandpass",
      frequency: 520,
      q: 0.55,
      gain: 0.075,
      lfoRate: 0.17,
      lfoDepth: 0.35,
    });
    this.addLoopNoise(ctx, bus, {
      type: "lowpass",
      frequency: 210,
      gain: 0.05,
      lfoRate: 0.09,
      lfoDepth: 0.2,
    });
    this.addPad(ctx, bus, [110.0, 164.81, 220.0], { gain: 0.028, filterFreq: 460 });

    const tick = () => {
      if (!this.ctx || this.ctx.state === "closed") return;
      const s = this.step++;
      if (s % 4 === 0) {
        this.kick(bus, { gain: 0.42, decay: 0.22, startFreq: 128, endFreq: 42 });
        const bass = CONCERT_BASS[Math.floor(s / 4) % CONCERT_BASS.length];
        this.bassNote(bus, bass, 0.17, 0.4);
      }
      if (s % 8 === 4) {
        this.noiseBurst(bus, { type: "bandpass", frequency: 1500, q: 0.8, gain: 0.085, decay: 0.1 });
      }
      if (s % 4 === 2) {
        this.noiseBurst(bus, { type: "highpass", frequency: 7200, gain: 0.055, decay: 0.045 });
      } else if (s % 2 === 1) {
        this.noiseBurst(bus, { type: "highpass", frequency: 8200, gain: 0.028, decay: 0.035 });
      }
      if (s % 2 === 1) {
        const arp = CONCERT_ARP[s % CONCERT_ARP.length];
        this.ping(bus, arp, { type: "triangle", gain: 0.05, attack: 0.008, decay: 0.17 });
        this.ping(bus, arp * 2, { type: "sine", gain: 0.018, attack: 0.008, decay: 0.12 });
      }
    };
    tick();
    this.addTimer(tick, 242);
  }

  private buildCampus(ctx: AudioContext, bus: GainNode): void {
    this.addLoopNoise(ctx, bus, {
      type: "bandpass",
      frequency: 650,
      q: 0.5,
      gain: 0.06,
      lfoRate: 0.13,
      lfoDepth: 0.4,
    });
    this.addLoopNoise(ctx, bus, { type: "lowpass", frequency: 300, gain: 0.03, lfoRate: 0.08, lfoDepth: 0.25 });
    this.addPad(ctx, bus, [130.81, 196.0, 261.63], { gain: 0.032, filterFreq: 780 });

    const tick = () => {
      if (!this.ctx || this.ctx.state === "closed") return;
      const s = this.step++;
      const chord = CAMPUS_CHORDS[Math.floor(s / 8) % CAMPUS_CHORDS.length];
      const note = chord[CAMPUS_PATTERN[s % CAMPUS_PATTERN.length] % chord.length];
      this.ping(bus, note, { type: "triangle", gain: 0.085, attack: 0.01, decay: 0.32 });
      this.ping(bus, note * 2, { type: "sine", gain: 0.024, attack: 0.01, decay: 0.2 });
      if (s % 2 === 1) {
        this.noiseBurst(bus, { type: "highpass", frequency: 6200, gain: 0.036, decay: 0.04 });
      }
      if (s % 8 === 0) {
        this.kick(bus, { gain: 0.16, decay: 0.16, startFreq: 92, endFreq: 46 });
      }
    };
    tick();
    this.addTimer(tick, 340);
  }

  private buildCorporate(ctx: AudioContext, bus: GainNode): void {
    this.addLoopNoise(ctx, bus, {
      type: "lowpass",
      frequency: 360,
      gain: 0.045,
      lfoRate: 0.06,
      lfoDepth: 0.2,
    });
    this.addLoopNoise(ctx, bus, { type: "bandpass", frequency: 1200, q: 0.4, gain: 0.012, lfoRate: 0.05, lfoDepth: 0.3 });
    this.addPad(ctx, bus, [130.81, 164.81, 196.0, 293.66], { gain: 0.025, filterFreq: 720 });

    // Small echo for the cue chime.
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.34;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;
    const wet = ctx.createGain();
    wet.gain.value = 0.24;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(bus);

    const chime = () => {
      if (!this.ctx || this.ctx.state === "closed") return;
      const now = this.ctx.currentTime;
      this.ping(bus, 783.99, { type: "sine", gain: 0.1, attack: 0.02, decay: 1.5, when: now });
      this.ping(delay, 783.99, { type: "sine", gain: 0.05, attack: 0.02, decay: 1.4, when: now });
      this.ping(bus, 1046.5, { type: "sine", gain: 0.07, attack: 0.02, decay: 1.6, when: now + 0.16 });
      this.ping(delay, 1046.5, { type: "sine", gain: 0.035, attack: 0.02, decay: 1.5, when: now + 0.16 });
    };
    chime();
    this.addTimer(chime, 6500);
  }
}
