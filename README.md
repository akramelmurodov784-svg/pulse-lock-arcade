# Pulse Lock Arcade

Build a clean, ultra-responsive, full-screen HTML5 Canvas arcade game in English titled "PULSE LOCK" using React, TypeScript, and Tailwind CSS.



### 1. Visual Design (Match Clean Neon Aesthetic)

- Deep dark navy-to-black radial background with subtle glowing concentric pulse rings and faint floating particles.

- Centerpiece: a sleek glowing neon cyan mechanical core with rounded radiating pins already locked into it, and a glowing magenta/pink orbiting orb rotating smoothly on an outer track ring.

- Zero clutter: NO shop, NO skins, NO customization, NO coins, NO extra menus or settings panels.

- Minimal HUD during gameplay:

  - Top center: title "PULSE LOCK", bold "SCORE: X", subtle "BEST: X", and current stage label (e.g., "STAGE 4: REVERSE SPIN").

  - Top right: single clean Sound Mute/Unmute icon button.

  - Bottom center: subtle hint text "TAP TO LOCK PIN" (fades out after first few taps).



### 2. Lobby (Start Screen) & Game Over

- **Lobby:** The live rotating neon core runs in the background so the screen feels alive immediately. Overlay only the glowing "PULSE LOCK" title, current "BEST" score (from localStorage), and a single clean glowing "PLAY" button.

- **Game Over:** Crisp particle burst + short screen-shake on collision. Show a compact translucent card with Score, Best Score (highlight "NEW RECORD!" if beaten), Stage reached, and one prominent "PLAY AGAIN" button (also triggered by Space/tap).



### 3. Core Gameplay & Escalating Difficulty

- **Mechanic:** Single action (tap/click anywhere or press Space). Fires the orbiting magenta orb straight inward into the rotating core to lock it as a new glowing pin.

- **Collision:** Use exact angular distance checks. If the new pin overlaps or touches any existing pin on the core, trigger Game Over.

- **Endless Progression (Easy to Hard):**

  - Stage 1 (0–4 pts): Slow steady rotation, wide open gaps.

  - Stage 2 (5–9 pts): Slightly faster spin.

  - Stage 3 (10–14 pts): Direction reverses slightly more often.

  - Stage 4+ (every 5 points): Gradually increase rotation speed, trigger smooth "REVERSE SPIN" flips after hits, add subtle speed pulses (slow-fast wave), and gently shift the neon accent palette between cyan, electric blue, emerald, and violet.

  - Keep it fair: always ensure enough angular gap exists on the core so the next pin can physically fit; when a stage clears, briefly clear old pins with a satisfying burst animation to start the next tighter/faster stage.



### 4. Polish, Physics & Audio

- Frame-rate independent animation using `requestAnimationFrame` and clamped delta time (`dt <= 0.033`).

- Crisp Canvas DPR scaling (`Math.min(devicePixelRatio, 2)`) via ResizeObserver so it fits `100dvh` cleanly on both mobile and desktop with zero scrolling.

- Procedural Web Audio API sounds (no external files): crisp metallic/synth lock tick on hit, harmonic chime on stage clear/direction flip, punchy bass burst on fail.

- Wrap rendering in a React ErrorBoundary so it never shows a blank screen.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5186e71b-d481-480b-96a9-9e2c3b73c90b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
