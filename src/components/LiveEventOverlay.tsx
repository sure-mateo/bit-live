import { useMemo } from "react";
import type { LiveEventConfig } from "@/lib/types";

interface LiveEventOverlayProps {
  event: LiveEventConfig;
}

/**
 * Pure SVG + CSS GPU-composited seasonal overlay.
 * Supports: "christmas" (full festive scene), "snow", "rain", "confetti", "ramadan".
 * All elements are pointer-events-none so they never block clicks or scrolling.
 */
export function LiveEventOverlay({ event }: LiveEventOverlayProps) {
  const isChristmas = event.theme === "christmas";
  const count = isChristmas
    ? event.intensity === "medium"
      ? 30
      : 22
    : event.intensity === "medium"
    ? 28
    : 16;

  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const layer = i % 3; // 0: far, 1: mid, 2: near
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

  const garlandBulbs = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const colors = ["#fbbf24", "#f87171", "#38bdf8", "#34d399"];
        return {
          id: i,
          x: 28 + i * 56,
          y: i % 2 === 0 ? 18 : 26,
          color: colors[i % colors.length],
          delay: `${(i * 0.35) % 2.4}s`,
        };
      }),
    []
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
      {/* Festive atmospheric glow for Christmas */}
      {isChristmas && (
        <>
          <div
            className="absolute inset-x-0 top-0 h-40 opacity-25"
            style={{
              background:
                "radial-gradient(50% 100% at 50% 0%, rgba(56, 189, 248, 0.45) 0%, transparent 75%), radial-gradient(35% 90% at 85% 0%, rgba(251, 191, 36, 0.35) 0%, transparent 70%)",
            }}
          />
          <div
            className="absolute bottom-0 right-0 h-64 w-64 opacity-25"
            style={{
              background:
                "radial-gradient(circle at 80% 80%, rgba(251, 191, 36, 0.38) 0%, rgba(16, 185, 129, 0.16) 45%, transparent 75%)",
            }}
          />

          {/* Hanging Fairy Lights Garland across top */}
          <svg
            viewBox="0 0 1008 42"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-[52px] h-9 w-full opacity-90"
          >
            <path
              d="M0 10 Q 56 30, 112 12 T 224 12 T 336 12 T 448 12 T 560 12 T 672 12 T 784 12 T 896 12 T 1008 10"
              fill="none"
              stroke="rgba(226, 232, 240, 0.25)"
              strokeWidth="1.5"
            />
            {garlandBulbs.map((b) => (
              <g key={b.id}>
                <circle
                  cx={b.x}
                  cy={b.y}
                  r="6"
                  fill={b.color}
                  opacity="0.22"
                  className="bit-twinkle"
                  style={{ animationDelay: b.delay }}
                />
                <circle
                  cx={b.x}
                  cy={b.y}
                  r="2.6"
                  fill={b.color}
                  className="bit-twinkle"
                  style={{ animationDelay: b.delay }}
                />
              </g>
            ))}
          </svg>

          {/* Subtle frosted cap sitting above the bottom navigation area */}
          <div
            className="absolute inset-x-0 bottom-0 h-16 opacity-30"
            style={{
              background:
                "linear-gradient(to top, rgba(224, 242, 254, 0.18), transparent 75%)",
            }}
          />

          {/* Professional Layered SVG Christmas Tree (bottom-right, unobtrusive) */}
          <svg
            viewBox="0 0 160 220"
            className="bit-xmas-tree absolute bottom-20 right-3 hidden h-44 w-auto drop-shadow-[0_10px_28px_rgba(0,0,0,0.55)] sm:block lg:right-6 lg:h-56"
          >
            <defs>
              <linearGradient id="pineDark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#15803d" />
                <stop offset="100%" stopColor="#064e3b" />
              </linearGradient>
              <linearGradient id="pineLight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#166534" />
              </linearGradient>
              <linearGradient id="starGold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
              <radialGradient id="starHalo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Snow ground mound */}
            <ellipse cx="80" cy="204" rx="58" ry="11" fill="rgba(224,242,254,0.82)" />
            <ellipse cx="80" cy="202" rx="44" ry="7" fill="rgba(240,249,255,0.92)" />

            {/* Trunk */}
            <rect x="70" y="176" width="20" height="24" rx="4" fill="#5c3a21" />

            {/* Tier 4 (bottom) */}
            <path d="M80 112 L18 184 Q80 198 142 184 Z" fill="url(#pineDark)" />
            <path d="M80 112 L34 176 Q80 186 126 176 Z" fill="url(#pineLight)" opacity="0.55" />

            {/* Tier 3 */}
            <path d="M80 82 L28 148 Q80 160 132 148 Z" fill="url(#pineDark)" />
            <path d="M80 82 L42 142 Q80 150 118 142 Z" fill="url(#pineLight)" opacity="0.6" />

            {/* Tier 2 */}
            <path d="M80 54 L40 112 Q80 122 120 112 Z" fill="url(#pineDark)" />
            <path d="M80 54 L52 106 Q80 114 108 106 Z" fill="url(#pineLight)" opacity="0.65" />

            {/* Tier 1 (top) */}
            <path d="M80 26 L54 78 Q80 86 106 78 Z" fill="url(#pineLight)" />

            {/* Delicate snow trim on branches */}
            <path d="M62 76 Q80 83 98 76" fill="none" stroke="rgba(240,249,255,0.55)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M48 110 Q80 119 112 110" fill="none" stroke="rgba(240,249,255,0.48)" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M36 146 Q80 156 124 146" fill="none" stroke="rgba(240,249,255,0.45)" strokeWidth="2.6" strokeLinecap="round" />

            {/* Ornaments */}
            <circle cx="66" cy="96" r="4.5" fill="#ef4444" />
            <circle cx="96" cy="100" r="4" fill="#fbbf24" />
            <circle cx="58" cy="134" r="5" fill="#38bdf8" />
            <circle cx="84" cy="128" r="4.5" fill="#ef4444" />
            <circle cx="106" cy="136" r="4.5" fill="#fbbf24" />
            <circle cx="48" cy="170" r="5.5" fill="#fbbf24" />
            <circle cx="76" cy="166" r="5" fill="#38bdf8" />
            <circle cx="108" cy="168" r="5.5" fill="#ef4444" />

            {/* Twinkling Fairy Lights on tree */}
            <circle cx="78" cy="68" r="2.6" fill="#fef08a" className="bit-twinkle" />
            <circle cx="88" cy="86" r="2.5" fill="#7dd3fc" className="bit-twinkle" style={{ animationDelay: "0.6s" }} />
            <circle cx="72" cy="116" r="2.6" fill="#fef08a" className="bit-twinkle" style={{ animationDelay: "1.1s" }} />
            <circle cx="94" cy="148" r="2.6" fill="#fda4af" className="bit-twinkle" style={{ animationDelay: "0.3s" }} />
            <circle cx="62" cy="154" r="2.6" fill="#fef08a" className="bit-twinkle" style={{ animationDelay: "1.5s" }} />
            <circle cx="90" cy="176" r="2.5" fill="#7dd3fc" className="bit-twinkle" style={{ animationDelay: "0.9s" }} />

            {/* Glowing Golden Star */}
            <circle cx="80" cy="20" r="18" fill="url(#starHalo)" className="bit-twinkle" />
            <path
              d="M80 4 L84.5 14 L95.5 15 L87 22.5 L89.5 33.5 L80 27.5 L70.5 33.5 L73 22.5 L64.5 15 L75.5 14 Z"
              fill="url(#starGold)"
            />
          </svg>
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
