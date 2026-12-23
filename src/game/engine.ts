// Pure game rules for PULSE LOCK. No DOM, no canvas: everything here is unit-tested.

export type RGB = [number, number, number];

export const TAU = Math.PI * 2;
/** Minimum angular distance (radians) two pins need between their centres. */
export const MIN_SEP = 0.16;
export const POINTS_PER_STAGE = 5;

export function normAngle(a: number): number {
  const m = a % TAU;
  return m < 0 ? m + TAU : m;
}

/** Shortest angular distance between two angles, in [0, PI]. */
export function angDist(a: number, b: number): number {
  const d = Math.abs(normAngle(a) - normAngle(b));
  return Math.min(d, TAU - d);
}

/** A new pin collides when it overlaps or touches any existing pin. */
export function collides(pins: readonly number[], angle: number, minSep = MIN_SEP): boolean {
  return pins.some((p) => angDist(p, angle) <= minSep);
}

export function largestGap(pins: readonly number[]): number {
  if (pins.length === 0) return TAU;
  const sorted = pins.map(normAngle).sort((x, y) => x - y);
  let best = 0;
  let prev = (sorted[sorted.length - 1] ?? 0) - TAU;
  for (const a of sorted) {
    best = Math.max(best, a - prev);
    prev = a;
  }
  return best;
}

/** True while at least one gap is comfortably wide enough for another pin. */
export function hasRoom(pins: readonly number[], minSep = MIN_SEP): boolean {
  return largestGap(pins) >= minSep * 2.5;
}

export function stageForScore(score: number): number {
  return Math.floor(Math.max(0, score) / POINTS_PER_STAGE) + 1;
}

export interface StageConfig {
  stage: number;
  label: string;
  /** Core rotation speed in rad/s. */
  speed: number;
  /** Chance that the spin direction flips after a successful lock. */
  reverseChance: number;
  /** Amplitude of the slow-fast speed wave (0 = steady). */
  pulseAmp: number;
  /** Pins already locked into the core when the stage starts. */
  presetPins: number;
  accent: RGB;
}

const CYAN: RGB = [34, 230, 255];
const BLUE: RGB = [64, 140, 255];
const EMERALD: RGB = [40, 240, 160];
const VIOLET: RGB = [170, 115, 255];
const LATE_ACCENTS: readonly RGB[] = [BLUE, EMERALD, VIOLET, CYAN];
const LATE_LABELS: readonly string[] = [
  "OVERDRIVE",
  "TIGHT LOCK",
  "REVERSE SPIN",
  "PULSE WAVE",
  "HYPER SPIN",
];

export function stageConfig(stage: number): StageConfig {
  const s = Math.max(1, Math.floor(stage));
  const presetPins = Math.min(2 + s, 7);
  if (s === 1)
    return { stage: s, label: "WARM UP", speed: 1.0, reverseChance: 0, pulseAmp: 0, presetPins, accent: CYAN };
  if (s === 2)
    return { stage: s, label: "FASTER SPIN", speed: 1.3, reverseChance: 0.15, pulseAmp: 0, presetPins, accent: CYAN };
  if (s === 3)
    return { stage: s, label: "SWITCHBACK", speed: 1.45, reverseChance: 0.35, pulseAmp: 0, presetPins, accent: CYAN };
  const k = s - 4;
  const label = s === 4 ? "REVERSE SPIN" : s === 5 ? "PULSE WAVE" : (LATE_LABELS[(s - 6) % LATE_LABELS.length] ?? "OVERDRIVE");
  return {
    stage: s,
    label,
    speed: Math.min(1.6 + 0.17 * k, 3.0),
    reverseChance: Math.min(0.5 + 0.04 * k, 0.7),
    pulseAmp: Math.min(0.12 + 0.04 * k, 0.32),
    presetPins,
    accent: LATE_ACCENTS[k % LATE_ACCENTS.length] ?? CYAN,
  };
}

/** Evenly spread starting pins with a little jitter, never closer than half a slot. */
export function generatePins(count: number, rng: () => number = Math.random): number[] {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return [];
  const slot = TAU / n;
  const offset = rng() * TAU;
  const pins: number[] = [];
  for (let i = 0; i < n; i++) {
    pins.push(normAngle(offset + i * slot + (rng() - 0.5) * slot * 0.5));
  }
  return pins;
}
