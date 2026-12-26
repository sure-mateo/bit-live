import { useMemo } from "react";
import type { LiveEventConfig } from "@/lib/types";

interface LiveEventOverlayProps {
  event: LiveEventConfig;
}

/**
 * Clean, Stremio-style subtle seasonal overlay:
 * - In "christmas" mode: delicate corner fairy lights ONLY in top-left & top-right corners
 *   (zero overlap with search bar, hero, or posters!) + gentle sparse snowfall.
 */
export function LiveEventOverlay({ event }: LiveEventOverlayProps) {
  const isChristmas = event.theme === "christmas";
  const count = isChristmas ? 18 : event.intensity === "medium" ? 24 : 14;

  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const layer = i % 3;
        return {
          id: i,
          left: `${(i * 37 + 11) % 100}%`,
          size: layer === 0 ? 2 : layer === 1 ? 3 : 4.5,
          duration: layer === 0 ? `${14 + (i % 4)}s` : layer === 1 ? `${10 + (i % 4)}s` : `${7 + (i % 3)}s`,
          delay: `-${(i * 0.9) % 12}s`,
          opacity: layer === 0 ? 0.22 : layer === 1 ? 0.38 : 0.58,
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
          className="absolute inset-x-0 top-0 h-36 opacity-25"
          style={{
            background:
              "radial-gradient(60% 100% at 50% 0%, rgba(251, 191, 36, 0.5) 0%, transparent 75%)",
          }}
        />
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
      {isChristmas && (
        <>
          {/* Top-left delicate corner fairy garland */}
          <svg
            viewBox="0 0 260 56"
            className="absolute left-0 top-0 hidden h-14 w-64 opacity-90 sm:block"
          >
            <path
              d="M0 4 Q 60 36, 130 18 T 260 2"
              fill="none"
              stroke="rgba(226,232,240,0.22)"
              strokeWidth="1.2"
            />
            {[
              { x: 26, y: 15, c: "#fbbf24" },
              { x: 64, y: 24, c: "#f87171" },
              { x: 108, y: 22, c: "#fde047" },
              { x: 154, y: 14, c: "#34d399" },
              { x: 204, y: 8, c: "#fbbf24" },
            ].map((b, idx) => (
              <g key={idx}>
                <circle cx={b.x} cy={b.y} r="6" fill={b.c} opacity="0.22" />
                <circle cx={b.x} cy={b.y} r="2.6" fill={b.c} />
              </g>
            ))}
          </svg>

          {/* Top-right delicate corner fairy garland */}
          <svg
            viewBox="0 0 260 56"
            className="absolute right-0 top-0 hidden h-14 w-64 opacity-90 sm:block"
          >
            <path
              d="M260 4 Q 200 36, 130 18 T 0 2"
              fill="none"
              stroke="rgba(226,232,240,0.22)"
              strokeWidth="1.2"
            />
            {[
              { x: 234, y: 15, c: "#fbbf24" },
              { x: 196, y: 24, c: "#f87171" },
              { x: 152, y: 22, c: "#fde047" },
              { x: 106, y: 14, c: "#34d399" },
              { x: 56, y: 8, c: "#fbbf24" },
            ].map((b, idx) => (
              <g key={idx}>
                <circle cx={b.x} cy={b.y} r="6" fill={b.c} opacity="0.22" />
                <circle cx={b.x} cy={b.y} r="2.6" fill={b.c} />
              </g>
            ))}
          </svg>
        </>
      )}

      {flakes.map((p) => (
        <span
          key={p.id}
          className="bit-particle"
          style={{
            left: p.left,
            width: `${p.size}px`,
            height: event.theme === "rain" ? `${12 + p.size * 2}px` : `${p.size}px`,
            borderRadius: event.theme === "confetti" ? "2px" : "9999px",
            opacity: p.opacity,
            backgroundColor:
              event.theme === "confetti"
                ? `hsl(${p.hue}, 85%, 65%)`
                : event.theme === "rain"
                ? "rgba(125, 211, 252, 0.65)"
                : "rgba(240, 249, 255, 0.9)",
            animationDuration: event.theme === "rain" ? `${1.1 + (p.id % 4) * 0.2}s` : p.duration,
            animationDelay: p.delay,
          }}
        />
      ))}
    </div>
  );
}
