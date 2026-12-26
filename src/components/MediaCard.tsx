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
      className="group flex w-full cursor-pointer flex-col gap-2 text-start outline-none"
    >
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-white/[0.08] bg-slate-900/90 transition-transform duration-200 group-hover:-translate-y-1 group-hover:border-white/25 group-focus-visible:border-sky-400 ${
          aspect === "landscape" ? "aspect-video" : "aspect-[2/3]"
        }`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-xs font-semibold text-white/35">
            {title.slice(0, 2).toUpperCase()}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-60 transition-opacity duration-200 group-hover:opacity-100" />

        {typeof rating === "number" && rating > 0 && (
          <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300">
            <HugeiconsIcon icon={StarIcon} size={11} />
            {rating.toFixed(1)}
          </span>
        )}

        <span className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-black/55 text-white shadow-lg">
            <HugeiconsIcon icon={PlayIcon} size={20} />
          </span>
        </span>

        {typeof progressPercent === "number" && progressPercent > 0 && (
          <div className="absolute inset-x-2.5 bottom-2.5 h-1.5 overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      <div className="px-0.5">
        <p className="truncate text-[13px] font-semibold text-white/95 group-hover:text-white">
          {title}
        </p>
        {(subtitle || year) && (
          <p className="truncate text-[11px] text-white/45">
            {[year, subtitle].filter(Boolean).join(" • ")}
          </p>
        )}
      </div>
    </button>
  );
});
