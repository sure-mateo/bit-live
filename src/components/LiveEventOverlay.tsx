import { useMemo } from "react";
import type { LiveEventConfig } from "@/lib/types";

interface LiveEventOverlayProps {
  event: LiveEventConfig;
}

function FairyCornerSwag({ flip = false }: { flip?: boolean }) {
  const uid = flip ? "r" : "l";
  const bulbs = [
    { x: 56, y: 18, r: 2.3 },
    { x: 88, y: 31, r: 2.2 },
    { x: 124, y: 40, r: 2.4 },
    { x: 162, y: 44, r: 2.2 },
    { x: 198, y: 42, r: 2.5 },
    { x: 234, y: 35, r: 2.3 },
    { x: 266, y: 24, r: 2.2 },
    { x: 300, y: 12, r: 2.1 },
    { x: 332, y: 18, r: 2.2 },
    { x: 364, y: 19, r: 1.9 },
  ];

  return (
    <svg
      viewBox="0 0 390 105"
      className={`pointer-events-none absolute top-0 hidden h-[96px] w-[370px] sm:block ${
        flip ? "right-0 -scale-x-100" : "left-0"
      }`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`warmGlow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7d6" stopOpacity="1" />
          <stop offset="28%" stopColor="#fde68a" stopOpacity="0.82" />
          <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`baubleRed-${uid}`} x1="25%" y1="15%" x2="80%" y2="90%">
          <stop offset="0%" stopColor="#ff6b6b" />
          <stop offset="35%" stopColor="#dc2626" />
          <stop offset="78%" stopColor="#881313" />
          <stop offset="100%" stopColor="#450a0a" />
        </linearGradient>
        <linearGradient id={`starGold-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fffbeb" />
          <stop offset="45%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <radialGradient id={`starGlow-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Intersecting ultra-thin warm-gold wires */}
      <path
        d="M36 0 Q 158 84, 304 0"
        fill="none"
        stroke="rgba(253, 230, 138, 0.34)"
        strokeWidth="0.9"
      />
      <path
        d="M110 0 Q 222 68, 326 0"
        fill="none"
        stroke="rgba(253, 230, 138, 0.22)"
        strokeWidth="0.8"
      />
      <path
        d="M284 0 Q 332 32, 376 16"
        fill="none"
        stroke="rgba(253, 230, 138, 0.24)"
        strokeWidth="0.8"
      />

      {/* Soft bokeh warm fairy bulbs */}
      {bulbs.map((b, i) => (
        <g key={i}>
          <circle cx={b.x} cy={b.y} r={b.r * 5.2} fill={`url(#warmGlow-${uid})`} />
          <circle cx={b.x} cy={b.y} r={b.r} fill="#fffbeb" />
        </g>
      ))}

      {/* Hanging delicate 4-point golden star (left) */}
      <g>
        <line x1="124" y1="40" x2="124" y2="62" stroke="rgba(253, 230, 138, 0.45)" strokeWidth="0.7" />
        <circle cx="124" cy="68" r="14" fill={`url(#starGlow-${uid})`} />
        <path
          d="M124 56 L126.2 65.8 L134 68 L126.2 70.2 L124 80 L121.8 70.2 L114 68 L121.8 65.8 Z"
          fill={`url(#starGold-${uid})`}
        />
      </g>

      {/* Hanging glossy metallic red Christmas bauble (center) */}
      <g>
        <line x1="198" y1="42" x2="198" y2="67" stroke="rgba(253, 230, 138, 0.5)" strokeWidth="0.75" />
        {/* Tiny gold cap */}
        <rect x="194.5" y="65.5" width="7" height="3.5" rx="1" fill="#eab308" />
        <circle cx="198" cy="64.8" r="1.4" fill="none" stroke="#fde047" strokeWidth="0.8" />
        {/* Glossy red sphere */}
        <circle cx="198" cy="79" r="11" fill={`url(#baubleRed-${uid})`} />
        {/* Subtle decorative band */}
        <path
          d="M187.4 79.5 Q 198 83, 208.6 79.5"
          fill="none"
          stroke="rgba(254, 226, 226, 0.55)"
          strokeWidth="1.2"
        />
        <path
          d="M187.8 81.8 Q 198 85, 208.2 81.8"
          fill="none"
          stroke="rgba(254, 226, 226, 0.35)"
          strokeWidth="0.8"
        />
        {/* Specular highlight */}
        <ellipse
          cx="194"
          cy="74.2"
          rx="3.2"
          ry="2"
          transform="rotate(-24 194 74.2)"
          fill="rgba(255, 255, 255, 0.55)"
        />
      </g>

      {/* Hanging smaller 4-point golden star (right) */}
      <g>
        <line x1="254" y1="30" x2="254" y2="56" stroke="rgba(253, 230, 138, 0.42)" strokeWidth="0.7" />
        <circle cx="254" cy="62" r="11" fill={`url(#starGlow-${uid})`} />
        <path
          d="M254 53 L255.7 60.3 L261.5 62 L255.7 63.7 L254 71 L252.3 63.7 L246.5 62 L252.3 60.3 Z"
          fill={`url(#starGold-${uid})`}
        />
      </g>
    </svg>
  );
}

/**
 * Refined, ultra-lightweight seasonal overlay.
 * - "christmas": intersecting warm-gold fairy wires, bokeh bulbs, hanging 4-point stars,
 *   glossy red metallic baubles in top corners + sparse gentle parallax snow.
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
          size: layer === 0 ? 2 : layer === 1 ? 3 : 4.2,
          duration: layer === 0 ? `${15 + (i % 4)}s` : layer === 1 ? `${11 + (i % 4)}s` : `${7.5 + (i % 3)}s`,
          delay: `-${(i * 0.9) % 12}s`,
          opacity: layer === 0 ? 0.2 : layer === 1 ? 0.35 : 0.55,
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
          <FairyCornerSwag />
          <FairyCornerSwag flip />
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
