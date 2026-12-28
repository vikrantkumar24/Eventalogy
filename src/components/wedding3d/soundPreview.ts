export interface SoundSpatial {
  /** -1 (source to the left) .. +1 (source to the right). */
  pan: number;
  /** 0 (far) .. 1 (close to the source). */
  proximity: number;
}

const PAD_NOTES = [146.83, 220.0, 293.66, 369.99]; // D major-ish tanpura drone
const BELL_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 739.99];

/**
 * Small procedural Web Audio ambience so the sound preview needs no paid or
 * licensed music files. It is a soft tanpura-style drone with occasional
 * bells, panned toward the stage/speakers as the camera moves.
 */
export class AmbientSoundPreview {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private busGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private melodyTimer: number | null = null;
  private step = 0;
  private starting = false;

  get running(): boolean {
    return this.ctx !== null && this.ctx.state !== "closed";
  }

  async start(): Promise<void> {
    if (this.ctx || this.starting) return;
    if (typeof window === "undefined") return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error("Web Audio is not supported in this browser.");
    this.starting = true;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.17, ctx.currentTime + 1.2);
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
      this.melodyTimer = window.setInterval(playBell, 1900);
    } catch (error) {
      this.cleanup();
      throw error;
    } finally {
      this.starting = false;
    }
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
    if (this.melodyTimer !== null) {
      window.clearInterval(this.melodyTimer);
      this.melodyTimer = null;
    }
    const ctx = this.ctx;
    const master = this.master;
    const sources = this.sources;
    this.ctx = null;
    this.master = null;
    this.busGain = null;
    this.panner = null;
    this.sources = [];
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

  private cleanup(): void {
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.busGain = null;
    this.panner = null;
    this.sources = [];
    if (this.melodyTimer !== null) {
      window.clearInterval(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (ctx) {
      try {
        if (ctx.state !== "closed") void ctx.close();
      } catch {
        // ignore
      }
    }
  }
}
