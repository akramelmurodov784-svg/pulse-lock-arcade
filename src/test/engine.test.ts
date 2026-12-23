import { describe, expect, it } from "vitest";
import {
  MIN_SEP,
  TAU,
  angDist,
  collides,
  generatePins,
  hasRoom,
  largestGap,
  stageConfig,
  stageForScore,
} from "@/game/engine";

describe("collision", () => {
  it("measures the shortest angle across the 0/2π seam", () => {
    expect(angDist(0.05, TAU - 0.05)).toBeCloseTo(0.1, 10);
  });

  it("ends the game when a pin overlaps or touches another", () => {
    expect(collides([1], 1 + MIN_SEP * 0.5)).toBe(true);
    expect(collides([1], 1 + MIN_SEP)).toBe(true);
    expect(collides([TAU - 0.05], 0.05)).toBe(true);
  });

  it("lets a pin lock in a free gap", () => {
    expect(collides([1, 3], 2)).toBe(false);
    expect(collides([], 2)).toBe(false);
  });
});

describe("stages", () => {
  it("advances every 5 points", () => {
    expect(stageForScore(0)).toBe(1);
    expect(stageForScore(4)).toBe(1);
    expect(stageForScore(5)).toBe(2);
    expect(stageForScore(9)).toBe(2);
    expect(stageForScore(10)).toBe(3);
    expect(stageForScore(15)).toBe(4);
  });

  it("gets faster and reverses more often, with pulses from stage 4", () => {
    const [s1, s2, s3, s4, s9] = [1, 2, 3, 4, 9].map(stageConfig) as [
      ReturnType<typeof stageConfig>,
      ReturnType<typeof stageConfig>,
      ReturnType<typeof stageConfig>,
      ReturnType<typeof stageConfig>,
      ReturnType<typeof stageConfig>,
    ];
    expect(s2.speed).toBeGreaterThan(s1.speed);
    expect(s3.reverseChance).toBeGreaterThan(s2.reverseChance);
    expect(s3.pulseAmp).toBe(0);
    expect(s4.pulseAmp).toBeGreaterThan(0);
    expect(s4.label).toBe("REVERSE SPIN");
    expect(s9.speed).toBeGreaterThan(s4.speed);
  });

  it("always leaves room for every pin of a stage", () => {
    for (let stage = 1; stage <= 40; stage++) {
      const cfg = stageConfig(stage);
      for (let run = 0; run < 20; run++) {
        const pins = generatePins(cfg.presetPins);
        // Worst case: the 4 pins already added this stage, wherever they landed.
        const total = pins.length + 4;
        expect(TAU / total).toBeGreaterThanOrEqual(MIN_SEP * 2.5);
        expect(hasRoom(pins)).toBe(true);
        expect(largestGap(pins)).toBeGreaterThan(MIN_SEP * 2);
        for (const p of pins) expect(collides(pins.filter((q) => q !== p), p)).toBe(false);
      }
    }
  });
});
