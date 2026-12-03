"use client";

import { useState } from "react";
import { useIsOnline } from "@/hooks/usePresence";

const SIZES = {
  sm: "h-7 w-7 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-11 w-11 text-base",
} as const;

const DOTS = {
  sm: "h-2.5 w-2.5",
  md: "h-3 w-3",
  lg: "h-3 w-3",
} as const;

/** First visible character, grapheme-aware so emoji names don't split a surrogate pair. */
function firstCharacter(word: string): string {
  try {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    for (const { segment } of segmenter.segment(word)) return segment;
  } catch {
    /* Intl.Segmenter unavailable — fall through to code points */
  }
  return Array.from(word)[0] ?? "";
}

export function initials(name: string | null | undefined): string {
  const label = (name ?? "").trim();
  if (!label) return "?";
  const parts = label.split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => firstCharacter(p).toUpperCase())
    .join("");
}

/**
 * Member avatar. Shows their uploaded picture when there is one and falls back
 * to initials otherwise — including when the image fails to load.
 *
 * Pass `userId` to light up the presence dot. Until the presence channel has
 * synced the dot is omitted rather than guessed, so nobody flashes as offline
 * while the app connects.
 */
export default function Avatar({
  name,
  src,
  size = "md",
  className = "",
  userId,
}: {
  name?: string | null;
  /** Public URL from profiles.avatar_url. Falls back to initials when absent. */
  src?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  /** Shows a live online/offline dot when the presence channel is ready. */
  userId?: string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const online = useIsOnline(userId);
  const shape = `${SIZES[size]} ${className}`;

  const picture =
    src && failedSrc !== src ? (
      // eslint-disable-next-line @next/next/no-img-element -- remote Storage URL, no loader needed
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        onError={() => setFailedSrc(src)}
        className={`shrink-0 rounded-full border border-line object-cover ${shape}`}
      />
    ) : (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full bg-teal-100 font-semibold text-teal-800 ${shape}`}
      >
        {initials(name)}
      </span>
    );

  return (
    <span className="relative inline-flex shrink-0">
      {picture}
      {online !== null && (
        <span
          aria-hidden="true"
          title={online ? "Online" : "Offline"}
          className={`absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-surface ${
            DOTS[size]
          } ${online ? "bg-emerald-500" : "bg-slate-300"}`}
        />
      )}
      {online === true && <span className="sr-only">Online</span>}
    </span>
  );
}
