import { memo } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlayIcon, StarIcon } from "@hugeicons/core-free-icons";

interface MediaCardProps {
  title: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  rating?: number | null;
  year?: string | null;
  progressPercent?: number;
  aspect?: "poster" | "landscape";
  onClick: () => void;
}

export const MediaCard = memo(function MediaCard({
  title,
  subtitle,
  imageUrl,
  rating,
  year,
  progressPercent,
  aspect = "poster",
  onClick,
}: MediaCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] text-start transition duration-200 hover:-translate-y-1 hover:border-sky-400/50 hover:bg-white/[0.08] focus-visible:border-sky-400"
    >
      <div
        className={`relative w-full overflow-hidden bg-slate-900/80 ${
          aspect === "landscape" ? "aspect-video" : "aspect-[2/3]"
        }`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-xs font-medium text-white/40">
            {title.slice(0, 2).toUpperCase()}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80 transition group-hover:opacity-100" />

        {typeof rating === "number" && rating > 0 && (
          <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
            <HugeiconsIcon icon={StarIcon} size={12} />
            {rating.toFixed(1)}
          </span>
        )}

        <span className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-500/90 text-white shadow-lg">
            <HugeiconsIcon icon={PlayIcon} size={20} />
          </span>
        </span>

        {typeof progressPercent === "number" && progressPercent > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${Math.min(100, Math.max(2, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-0.5 p-2.5">
        <p className="truncate text-sm font-semibold text-white">{title}</p>
        {(subtitle || year) && (
          <p className="truncate text-xs text-white/55">
            {[year, subtitle].filter(Boolean).join(" • ")}
          </p>
        )}
      </div>
    </button>
  );
});
