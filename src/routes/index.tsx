import { createFileRoute } from "@tanstack/react-router";

import { GameErrorBoundary } from "@/components/GameErrorBoundary";
import { PulseLock } from "@/components/PulseLock";

const TITLE = "PULSE LOCK — One-Tap Neon Arcade Game";
const DESCRIPTION =
  "Tap to fire the orbiting orb into a spinning neon core. Lock every pin without touching another as the stages get faster.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <GameErrorBoundary>
      <PulseLock />
    </GameErrorBoundary>
  );
}
