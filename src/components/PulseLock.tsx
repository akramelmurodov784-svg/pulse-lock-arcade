import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

import { Sfx } from "@/game/audio";
import {
  POINTS_PER_STAGE,
  TAU,
  collides,
  generatePins,
  hasRoom,
  normAngle,
  stageConfig,
  stageForScore,
  type RGB,
  type StageConfig,
} from "@/game/engine";

type Phase = "lobby" | "playing" | "over";

interface Pin {
  a: number;
  born: number;
  /** Fired by the player: starts magenta and cools to the accent color. */
  fresh: boolean;
  bad: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  c: RGB;
}

interface Dust {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
}

interface Ui {
  phase: Phase;
  score: number;
  best: number;
  stage: number;
  label: string;
  newRecord: boolean;
  hint: boolean;
}

const BEST_KEY = "pulse-lock-best";
const MUTE_KEY = "pulse-lock-muted";
const MAGENTA: RGB = [255, 61, 216];
const DANGER: RGB = [255, 90, 120];
const WHITE: RGB = [255, 255, 255];
const FLIGHT_TIME = 0.085;
const ORB_SPEED = 0.7;
const RESTART_DELAY_MS = 500;

const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutBack = (t: number) => {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); the game still works.
  }
}

export function PulseLock() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<{ start: () => void; action: () => void } | null>(null);
  const sfxRef = useRef<Sfx | null>(null);
  const [fatal, setFatal] = useState<Error | null>(null);
  const [muted, setMuted] = useState(false);
  const [ui, setUi] = useState<Ui>({
    phase: "lobby",
    score: 0,
    best: 0,
    stage: 1,
    label: stageConfig(1).label,
    newRecord: false,
    hint: true,
  });

  // Surface a broken frame to the error boundary instead of a frozen canvas.
  if (fatal) throw fatal;

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setFatal(new Error("Canvas is not available in this browser"));
      return;
    }

    const sfx = new Sfx();
    sfxRef.current = sfx;
    const startMuted = readStorage(MUTE_KEY) === "1";
    sfx.setMuted(startMuted);
    setMuted(startMuted);

    const savedBest = Number(readStorage(BEST_KEY) ?? 0);
    let best = Number.isFinite(savedBest) && savedBest > 0 ? Math.floor(savedBest) : 0;
    setUi((u) => ({ ...u, best }));

    // ---- game state -------------------------------------------------------
    let phase: Phase = "lobby";
    let t = 0;
    let cfg: StageConfig = stageConfig(1);
    let accent: RGB = [...cfg.accent];
    let coreRot = 0;
    let dir = 1;
    let dirSmooth = 1;
    let orbAngle = -Math.PI / 2;
    let orbBorn = 0;
    let flight: { angle: number; p: number } | null = null;
    let pins: Pin[] = generatePins(6).map((a) => ({ a, born: -1, fresh: false, bad: false }));
    let particles: Particle[] = [];
    let score = 0;
    let taps = 0;
    let shake = 0;
    let kick = 0;
    let flash = 0;
    let inputLockedUntil = 0;
    let overAt = 0;

    const dust: Dust[] = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: 0.6 + Math.random() * 1.5,
      speed: 0.006 + Math.random() * 0.016,
      phase: Math.random() * TAU,
    }));

    // ---- geometry ---------------------------------------------------------
    let dpr = 1;
    let w = 1;
    let h = 1;
    let cx = 0;
    let cy = 0;
    let unit = 1;
    let R = 1; // core radius
    let P = 1; // pin tip radius
    let T = 1; // orb track radius
    let headR = 1;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      cx = w / 2;
      cy = h * 0.54;
      unit = Math.min(w, h * 0.62, 640);
      R = unit * 0.115;
      P = unit * 0.255;
      T = unit * 0.4;
      headR = unit * 0.019;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    resize();

    // ---- helpers ----------------------------------------------------------
    const burst = (x: number, y: number, c: RGB, count: number, power: number) => {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * TAU;
        const sp = power * (0.25 + Math.random() * 0.75);
        const max = 0.35 + Math.random() * 0.55;
        particles.push({
          x,
          y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          life: max,
          max,
          size: 1 + Math.random() * 2.4,
          c,
        });
      }
    };

    const tipOf = (localAngle: number): [number, number] => {
      const a = localAngle + coreRot;
      return [Math.cos(a) * P, Math.sin(a) * P];
    };

    const resetPins = (count: number) => {
      pins = generatePins(count).map((a) => ({ a, born: t, fresh: false, bad: false }));
    };

    const clearPinsWithBurst = () => {
      for (const pin of pins) {
        const [x, y] = tipOf(pin.a);
        burst(x, y, accent, 9, unit * 0.9);
      }
      flash = 1;
      inputLockedUntil = t + 0.38;
    };

    const start = () => {
      sfx.unlock();
      phase = "playing";
      score = 0;
      taps = 0;
      cfg = stageConfig(1);
      dir = 1;
      flight = null;
      particles = [];
      shake = 0;
      orbBorn = t;
      resetPins(cfg.presetPins);
      inputLockedUntil = t;
      setUi((u) => ({
        ...u,
        phase,
        score: 0,
        stage: 1,
        label: cfg.label,
        newRecord: false,
        hint: true,
      }));
    };

    const gameOver = (localAngle: number) => {
      pins.push({ a: localAngle, born: t, fresh: true, bad: true });
      const [x, y] = tipOf(localAngle);
      burst(x, y, MAGENTA, 46, unit * 1.5);
      burst(x, y, DANGER, 26, unit * 1.0);
      burst(x, y, WHITE, 14, unit * 0.7);
      shake = 1;
      phase = "over";
      overAt = performance.now();
      sfx.fail();
      const newRecord = score > best;
      if (newRecord) {
        best = score;
        writeStorage(BEST_KEY, String(best));
      }
      setUi((u) => ({ ...u, phase, score, best, newRecord, stage: cfg.stage, label: cfg.label }));
    };

    const resolveFlight = (worldAngle: number) => {
      const local = normAngle(worldAngle - coreRot);
      orbBorn = t;
      if (collides(pins.map((p) => p.a), local)) {
        gameOver(local);
        return;
      }
      pins.push({ a: local, born: t, fresh: true, bad: false });
      score += 1;
      kick = 1;
      const [x, y] = tipOf(local);
      burst(x, y, MAGENTA, 10, unit * 0.6);
      sfx.tick((score - 1) % POINTS_PER_STAGE);

      const nextStage = stageForScore(score);
      if (nextStage !== cfg.stage) {
        // Stage cleared: blow the old pins away and start a tighter, faster one.
        clearPinsWithBurst();
        cfg = stageConfig(nextStage);
        resetPins(cfg.presetPins);
        sfx.chime();
      } else if (!hasRoom(pins.map((p) => p.a))) {
        // Fairness guard: never leave the player without a gap that fits.
        clearPinsWithBurst();
        resetPins(cfg.presetPins);
      }
      if (Math.random() < cfg.reverseChance) {
        dir = -dir;
        if (nextStage === stageForScore(score - 1)) sfx.flip();
      }
      setUi((u) => ({ ...u, score, stage: cfg.stage, label: cfg.label }));
    };

    const fire = () => {
      if (phase !== "playing" || flight || t < inputLockedUntil) return;
      flight = { angle: orbAngle, p: 0 };
      taps += 1;
      if (taps === 3) setUi((u) => ({ ...u, hint: false }));
    };

    apiRef.current = {
      start,
      action: () => {
        sfx.unlock();
        if (phase === "playing") fire();
        else if (phase === "lobby") start();
        else if (performance.now() - overAt > RESTART_DELAY_MS) start();
      },
    };

    // ---- simulation -------------------------------------------------------
    const update = (dt: number) => {
      t += dt;
      const speed = phase === "playing" ? cfg.speed : phase === "lobby" ? 0.55 : 0.18;
      const wave = phase === "playing" ? 1 + cfg.pulseAmp * Math.sin(t * 1.7) : 1;
      dirSmooth += (dir - dirSmooth) * Math.min(1, dt * 7);
      coreRot = normAngle(coreRot + dirSmooth * speed * wave * dt);
      // The orb always travels against the core so the aim point keeps moving.
      orbAngle = normAngle(orbAngle - dirSmooth * ORB_SPEED * dt);

      if (flight) {
        flight.p += dt / FLIGHT_TIME;
        if (flight.p >= 1) {
          const angle = flight.angle;
          flight = null;
          resolveFlight(angle);
        }
      }

      const k = Math.min(1, dt * 2.5);
      accent = mix(accent, cfg.accent, k);
      shake = Math.max(0, shake - dt * 2.8);
      kick = Math.max(0, kick - dt * 6);
      flash = Math.max(0, flash - dt * 1.8);

      if (particles.length > 0) {
        const drag = Math.pow(0.04, dt);
        for (const p of particles) {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= drag;
          p.vy *= drag;
        }
        particles = particles.filter((p) => p.life > 0);
      }
      for (const d of dust) {
        d.y -= d.speed * dt;
        if (d.y < -0.02) {
          d.y = 1.02;
          d.x = Math.random();
        }
      }
    };

    // ---- drawing ----------------------------------------------------------
    const drawPin = (pin: Pin) => {
      const age = t - pin.born;
      const grow = pin.fresh ? 1 : easeOutBack(clamp01(age / 0.28));
      const color = pin.bad
        ? mix(DANGER, WHITE, 0.5 + 0.5 * Math.sin(t * 24))
        : pin.fresh
          ? mix(MAGENTA, accent, clamp01(age / 0.7))
          : accent;
      const tip = R + (P - R) * grow;
      const pop = pin.fresh ? 1 + 0.5 * Math.max(0, 1 - age / 0.18) : 1;
      ctx.save();
      ctx.rotate(pin.a);
      ctx.shadowColor = rgba(color, 0.9);
      ctx.shadowBlur = unit * 0.03;
      ctx.strokeStyle = rgba(color, 0.95);
      ctx.lineWidth = unit * 0.011;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(R * 0.98, 0);
      ctx.lineTo(tip, 0);
      ctx.stroke();
      ctx.fillStyle = rgba(mix(color, WHITE, 0.25), 1);
      ctx.beginPath();
      ctx.arc(tip, 0, headR * grow * pop, 0, TAU);
      ctx.fill();
      ctx.restore();
    };

    const render = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.8);
      bg.addColorStop(0, "#0d1740");
      bg.addColorStop(0.4, "#070b22");
      bg.addColorStop(1, "#010207");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // floating dust
      for (const d of dust) {
        const a = 0.1 + 0.09 * Math.sin(t * 0.8 + d.phase);
        ctx.fillStyle = rgba(accent, a);
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.size, 0, TAU);
        ctx.fill();
      }

      ctx.save();
      if (shake > 0) {
        const m = shake * shake * unit * 0.04;
        ctx.translate((Math.random() - 0.5) * 2 * m, (Math.random() - 0.5) * 2 * m);
      }
      ctx.translate(cx, cy);

      // concentric pulse rings
      const reach = Math.max(w, h) * 0.62;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.16 + i / 4) % 1;
        ctx.strokeStyle = rgba(accent, (1 - ph) * (1 - ph) * 0.17);
        ctx.beginPath();
        ctx.arc(0, 0, R + ph * reach, 0, TAU);
        ctx.stroke();
      }

      // soft core halo
      const halo = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, T * 1.05);
      halo.addColorStop(0, rgba(accent, 0.2));
      halo.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, T * 1.05, 0, TAU);
      ctx.fill();

      // orb track
      ctx.strokeStyle = rgba(accent, 0.07);
      ctx.lineWidth = unit * 0.022;
      ctx.beginPath();
      ctx.arc(0, 0, T, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba(accent, 0.38);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, T, 0, TAU);
      ctx.stroke();

      // stage-clear shockwave
      if (flash > 0) {
        const p = 1 - flash;
        ctx.strokeStyle = rgba(mix(accent, WHITE, 0.4), flash * 0.8);
        ctx.lineWidth = unit * 0.012 * flash + 1;
        ctx.beginPath();
        ctx.arc(0, 0, R + (T * 1.35 - R) * p, 0, TAU);
        ctx.stroke();
      }

      // core + pins
      ctx.save();
      const scale = 1 + 0.045 * kick;
      ctx.scale(scale, scale);
      ctx.rotate(coreRot);
      for (const pin of pins) drawPin(pin);

      ctx.shadowColor = rgba(accent, 0.95);
      ctx.shadowBlur = unit * 0.06;
      const body = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      body.addColorStop(0, "#12284a");
      body.addColorStop(1, "#040915");
      ctx.fillStyle = body;
      ctx.strokeStyle = rgba(accent, 1);
      ctx.lineWidth = unit * 0.012;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // mechanical details
      ctx.strokeStyle = rgba(accent, 0.55);
      ctx.lineWidth = unit * 0.006;
      ctx.lineCap = "round";
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74);
        ctx.lineTo(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88);
        ctx.stroke();
      }
      ctx.save();
      ctx.rotate(-coreRot * 2);
      ctx.setLineDash([R * 0.34, R * 0.2]);
      ctx.strokeStyle = rgba(accent, 0.7);
      ctx.lineWidth = unit * 0.007;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.56, 0, TAU);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = rgba(accent, 0.16);
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.34, 0, TAU);
      ctx.fill();
      ctx.shadowColor = rgba(accent, 1);
      ctx.shadowBlur = unit * 0.04;
      ctx.fillStyle = rgba(mix(accent, WHITE, 0.6), 1);
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.13 + 0.02 * Math.sin(t * 3)), 0, TAU);
      ctx.fill();
      ctx.restore();

      // orb
      if (phase !== "over") {
        const angle = flight ? flight.angle : orbAngle;
        const radius = flight ? T + (P - T) * clamp01(flight.p) : T;
        const ox = Math.cos(angle) * radius;
        const oy = Math.sin(angle) * radius;
        const orbR = headR * 1.25 * (flight ? 1 : easeOutBack(clamp01((t - orbBorn) / 0.16)));

        if (!flight) {
          // trail along the track, behind the direction of travel
          for (let i = 1; i <= 9; i++) {
            const a = angle + dirSmooth * i * 0.045;
            ctx.fillStyle = rgba(MAGENTA, 0.34 * (1 - i / 10));
            ctx.beginPath();
            ctx.arc(Math.cos(a) * T, Math.sin(a) * T, orbR * (1 - i / 14), 0, TAU);
            ctx.fill();
          }
          if (phase === "playing") {
            // faint aim line
            ctx.save();
            ctx.setLineDash([3, 7]);
            ctx.strokeStyle = rgba(MAGENTA, 0.22);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.cos(angle) * (T - orbR * 1.6), Math.sin(angle) * (T - orbR * 1.6));
            ctx.lineTo(Math.cos(angle) * (P + headR * 1.4), Math.sin(angle) * (P + headR * 1.4));
            ctx.stroke();
            ctx.restore();
          }
        } else {
          ctx.strokeStyle = rgba(MAGENTA, 0.5);
          ctx.lineWidth = orbR * 1.1;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * T, Math.sin(angle) * T);
          ctx.lineTo(ox, oy);
          ctx.stroke();
        }

        ctx.save();
        ctx.shadowColor = rgba(MAGENTA, 1);
        ctx.shadowBlur = unit * 0.06;
        ctx.fillStyle = rgba(MAGENTA, 1);
        ctx.beginPath();
        ctx.arc(ox, oy, orbR, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,225,250,0.95)";
        ctx.beginPath();
        ctx.arc(ox, oy, orbR * 0.45, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // particles
      if (particles.length > 0) {
        ctx.globalCompositeOperation = "lighter";
        for (const p of particles) {
          const life = p.life / p.max;
          ctx.fillStyle = rgba(p.c, life);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.4 + life * 0.8), 0, TAU);
          ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
      }

      ctx.restore();
    };

    // ---- loop -------------------------------------------------------------
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(Math.max((now - last) / 1000, 0), 0.033);
      last = now;
      try {
        update(dt);
        render();
      } catch (err) {
        setFatal(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      e.preventDefault();
      if (e.repeat) return;
      apiRef.current?.action();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
      apiRef.current = null;
      sfxRef.current = null;
      sfx.dispose();
    };
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      sfxRef.current?.unlock();
      sfxRef.current?.setMuted(next);
      writeStorage(MUTE_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  const { phase } = ui;

  return (
    <div
      ref={wrapRef}
      className="fixed inset-0 h-dvh w-full touch-none overflow-hidden bg-background font-sans select-none"
      onPointerDown={() => {
        if (phase !== "lobby") apiRef.current?.action();
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" aria-hidden="true" />

      {/* HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center px-16 pt-[max(1rem,env(safe-area-inset-top))] text-center">
        {phase !== "lobby" && (
          <>
            <p className="font-display text-[11px] font-bold tracking-[0.45em] text-primary/80 text-glow-soft">
              PULSE LOCK
            </p>
            <p
              className="mt-1 font-display text-3xl font-black tracking-[0.12em] text-foreground text-glow-soft sm:text-4xl"
              data-testid="score"
            >
              SCORE: {ui.score}
            </p>
            <p className="mt-1 text-xs font-medium tracking-[0.3em] text-muted-foreground">
              BEST: {ui.best}
            </p>
            <p className="mt-2 font-display text-[11px] font-bold tracking-[0.28em] text-primary sm:text-xs">
              STAGE {ui.stage}: {ui.label}
            </p>
          </>
        )}
      </div>

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={toggleMute}
        aria-label={muted ? "Unmute sound" : "Mute sound"}
        aria-pressed={muted}
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-3 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card/40 text-primary backdrop-blur-sm transition-colors hover:bg-card/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
      >
        {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>

      {phase === "playing" && (
        <p
          className={`pointer-events-none absolute inset-x-0 bottom-[max(2rem,env(safe-area-inset-bottom))] text-center font-display text-xs font-medium tracking-[0.4em] text-muted-foreground transition-opacity duration-700 ${
            ui.hint ? "animate-pulse opacity-100" : "opacity-0"
          }`}
        >
          TAP TO LOCK PIN
        </p>
      )}

      {/* Lobby */}
      {phase === "lobby" && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-6 pt-[max(4.5rem,12dvh)] pb-[max(3rem,9dvh)] text-center">
          <div>
            <h1 className="font-display text-[2.6rem] leading-none font-black tracking-[0.14em] text-primary text-glow sm:text-7xl">
              PULSE LOCK
            </h1>
            <p className="mt-4 text-sm font-medium tracking-[0.4em] text-muted-foreground">
              BEST: {ui.best}
            </p>
          </div>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => apiRef.current?.start()}
            className="rounded-full bg-primary px-14 py-4 font-display text-lg font-black tracking-[0.35em] text-primary-foreground box-glow transition-transform duration-150 hover:scale-105 focus-visible:ring-2 focus-visible:ring-foreground focus-visible:outline-hidden active:scale-95"
          >
            PLAY
          </button>
        </div>
      )}

      {/* Game over */}
      {phase === "over" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
          <div
            role="dialog"
            aria-label="Game over"
            className="pointer-events-auto w-full max-w-[19rem] animate-in rounded-2xl border border-border bg-card/55 p-6 text-center backdrop-blur-md duration-300 fill-mode-both zoom-in-95 fade-in delay-300"
          >
            <p className="font-display text-[11px] font-bold tracking-[0.45em] text-magenta text-glow-soft">
              GAME OVER
            </p>
            {ui.newRecord && (
              <p className="mt-2 animate-pulse font-display text-sm font-black tracking-[0.3em] text-gold text-glow">
                NEW RECORD!
              </p>
            )}
            <p className="mt-3 font-display text-6xl leading-none font-black text-foreground text-glow-soft">
              {ui.score}
            </p>
            <p className="mt-1 text-[11px] font-medium tracking-[0.4em] text-muted-foreground">
              SCORE
            </p>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-background/50 py-2.5">
                <dt className="text-[10px] tracking-[0.3em] text-muted-foreground">BEST</dt>
                <dd className="font-display text-xl font-bold text-primary">{ui.best}</dd>
              </div>
              <div className="rounded-xl bg-background/50 py-2.5">
                <dt className="text-[10px] tracking-[0.3em] text-muted-foreground">STAGE</dt>
                <dd className="font-display text-xl font-bold text-primary">{ui.stage}</dd>
              </div>
            </dl>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => apiRef.current?.start()}
              className="mt-6 w-full rounded-full bg-primary py-3.5 font-display text-sm font-black tracking-[0.3em] text-primary-foreground box-glow transition-transform duration-150 hover:scale-[1.03] focus-visible:ring-2 focus-visible:ring-foreground focus-visible:outline-hidden active:scale-95"
            >
              PLAY AGAIN
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
