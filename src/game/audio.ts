// Procedural sound effects (Web Audio API, no files).

const LEVEL = 0.5;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;

  /** Must be called from a user gesture so the browser allows sound. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : LEVEL;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : LEVEL;
  }

  dispose(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
  }

  private tone(
    freq: number,
    type: OscillatorType,
    delay: number,
    dur: number,
    vol: number,
    slideTo?: number,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Crisp metallic lock tick; pitch climbs with each pin in the stage. */
  tick(step: number): void {
    const base = 1250 * Math.pow(1.06, step);
    this.tone(base, "square", 0, 0.05, 0.12, base * 0.7);
    this.tone(base * 2.76, "triangle", 0, 0.09, 0.16);
    this.tone(base * 5.4, "sine", 0, 0.05, 0.06);
  }

  /** Harmonic chime for a cleared stage. */
  chime(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, "sine", i * 0.07, 0.55, 0.22);
      this.tone(f * 2, "triangle", i * 0.07, 0.3, 0.05);
    });
  }

  /** Softer two-note chime when the spin flips. */
  flip(): void {
    this.tone(880, "sine", 0.03, 0.22, 0.12);
    this.tone(1318.5, "sine", 0.1, 0.28, 0.1);
  }

  /** Punchy bass burst on a collision. */
  fail(): void {
    const ctx = this.ctx;
    const master = this.master;
    this.tone(150, "sine", 0, 0.5, 0.9, 36);
    this.tone(90, "sawtooth", 0, 0.28, 0.3, 30);
    if (!ctx || !master || this.muted) return;
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.35;
    src.connect(lp).connect(gain).connect(master);
    src.start();
  }
}
