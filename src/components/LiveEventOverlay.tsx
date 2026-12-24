import { useMemo } from "react";
import type { LiveEventConfig } from "@/lib/types";

interface LiveEventOverlayProps {
  event: LiveEventConfig;
}

/**
 * Photorealistic seasonal overlay using optimized transparent PNGs + pure CSS GPU-composited motion.
 * Supports: "christmas" (photorealistic pine garland with gold bells + parallax snow),
 * "snow", "rain", "confetti", "ramadan".
 * All elements are pointer-events-none so they never block clicks or scrolling.
 */
export function LiveEventOverlay({ event }: LiveEventOverlayProps) {
  const isChristmas = event.theme === "christmas";
  const count = isChristmas
    ? event.intensity === "medium"
      ? 26
      : 18
    : event.intensity === "medium"
    ? 28
    : 16;

  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const layer = i % 3;
        return {
          id: i,
          left: `${(i * 37 + 11) % 100}%`,
          size: layer === 0 ? 2.5 : layer === 1 ? 4 : 5.5,
          duration: layer === 0 ? `${13 + (i % 4)}s` : layer === 1 ? `${9 + (i % 4)}s` : `${6.5 + (i % 3)}s`,
          delay: `-${(i * 0.9) % 12}s`,
          opacity: layer === 0 ? 0.28 : layer === 1 ? 0.48 : 0.72,
          hue: (i * 47) % 360,
        };
      }),
    [count]
  );

  if (!event.active || event.theme === "none") return null;

  if (event.theme === "ramadan") {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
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
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
      {/* Photorealistic Christmas Pine Garland, Holly, Red Berries, Velvet Bows & Golden Bells */}
      {isChristmas && (
        <>
          <div
            className="absolute inset-x-0 top-0 h-44 opacity-25"
            style={{
              background:
                "radial-gradient(50% 100% at 50% 0%, rgba(251, 191, 36, 0.35) 0%, transparent 70%), radial-gradient(35% 90% at 20% 0%, rgba(16, 185, 129, 0.25) 0%, transparent 70%)",
            }}
          />

          <div className="absolute inset-x-0 top-[48px] flex justify-center overflow-hidden">
            <img
              src="/christmas-garland.png"
              alt=""
              draggable={false}
              className="h-auto w-[108%] max-w-[1600px] min-w-[760px] object-cover object-top opacity-95 drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)]"
            />
          </div>

          <div
            className="absolute inset-x-0 bottom-0 h-14 opacity-25"
            style={{
              background:
                "linear-gradient(to top, rgba(224, 242, 254, 0.16), transparent 75%)",
            }}
          />
        </>
      )}

      {/* Parallax Snow / Rain / Confetti */}
      {flakes.map((p) => (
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
                : "rgba(240, 249, 255, 0.92)",
            animationDuration: event.theme === "rain" ? `${1.1 + (p.id % 4) * 0.2}s` : p.duration,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
