import { useMemo } from "react";
import type { LiveEventConfig } from "@/lib/types";

interface LiveEventOverlayProps {
  event: LiveEventConfig;
}

/**
 * Pure CSS GPU-composited seasonal overlay (snow / rain / confetti / ramadan glow).
 * Uses only transform + opacity — zero WebGL, negligible CPU/battery impact on mobile.
 */
export function LiveEventOverlay({ event }: LiveEventOverlayProps) {
  const count = event.intensity === "medium" ? 28 : 16;

  const particles = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: `${(i * 37 + 13) % 100}%`,
        size: event.theme === "rain" ? 2 : 4 + (i % 5),
        duration: `${7 + (i % 6) * 1.4}s`,
        delay: `-${(i * 0.7) % 8}s`,
        opacity: 0.35 + ((i % 4) * 0.14),
        hue: (i * 47) % 360,
      })),
    [count, event.theme]
  );

  if (!event.active || event.theme === "none") return null;

  if (event.theme === "ramadan") {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-44 opacity-30"
          style={{
            background:
              "radial-gradient(60% 100% at 50% 0%, rgba(251, 191, 36, 0.55) 0%, transparent 75%)",
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className="bit-particle"
          style={{
            left: p.left,
            width: `${p.size}px`,
            height: event.theme === "rain" ? `${14 + p.size * 3}px` : `${p.size}px`,
            borderRadius: event.theme === "confetti" ? "2px" : "9999px",
            opacity: p.opacity,
            backgroundColor:
              event.theme === "confetti"
                ? `hsl(${p.hue}, 85%, 65%)`
                : event.theme === "rain"
                ? "rgba(125, 211, 252, 0.7)"
                : "rgba(240, 249, 255, 0.9)",
            animationDuration: event.theme === "rain" ? `${1.1 + (p.id % 4) * 0.2}s` : p.duration,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
