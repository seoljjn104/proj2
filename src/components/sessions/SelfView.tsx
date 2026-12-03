"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const CORNERS: Corner[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

function cornerStyle(corner: Corner): React.CSSProperties {
  const pad = 12;
  const top = { top: pad };
  const bottom = { bottom: 88 }; // above call bar
  const left = { left: pad };
  const right = { right: pad };
  switch (corner) {
    case "top-left":
      return { ...top, ...left };
    case "top-right":
      return { ...top, ...right };
    case "bottom-left":
      return { ...bottom, ...left };
    case "bottom-right":
      return { ...bottom, ...right };
  }
}

function nearestCorner(x: number, y: number, w: number, h: number): Corner {
  const midX = w / 2;
  const midY = h / 2;
  if (x < midX && y < midY) return "top-left";
  if (x >= midX && y < midY) return "top-right";
  if (x < midX) return "bottom-left";
  return "bottom-right";
}

interface Props {
  /** Whether the user's camera is currently on in the call. */
  camOn: boolean;
  /** Label for screen readers. */
  label?: string;
}

/**
 * Draggable self-view preview. Uses a local-only getUserMedia stream so the
 * user can always see themselves even when Jitsi's self tile is hidden. The
 * video is never mirrored — "this is how others see you".
 */
export default function SelfView({ camOn, label = "Your camera preview" }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: number;
    startX: number;
    startY: number;
    originLeft: number;
    originTop: number;
  } | null>(null);

  const [corner, setCorner] = useState<Corner>("bottom-right");
  const [dragging, setDragging] = useState(false);
  const [offset, setOffset] = useState<{ left: number; top: number } | null>(
    null,
  );
  const [hasStream, setHasStream] = useState(false);
  const [error, setError] = useState(false);
  const [mirrored, setMirrored] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sg.call.selfViewCorner");
      if (saved && CORNERS.includes(saved as Corner)) {
        setCorner(saved as Corner);
      }
      const savedMirror = localStorage.getItem("sg.call.selfViewMirror");
      if (savedMirror === "1") setMirrored(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("sg.call.selfViewCorner", corner);
    } catch {
      /* ignore */
    }
  }, [corner]);

  useEffect(() => {
    try {
      localStorage.setItem("sg.call.selfViewMirror", mirrored ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [mirrored]);

  useEffect(() => {
    if (!camOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setHasStream(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices) return;
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setHasStream(true);
        setError(false);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [camOn]);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originLeft: rect.left,
      originTop: rect.top,
    };
    setDragging(true);
    setOffset({ left: rect.left, top: rect.top });
    el.setPointerCapture(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    setOffset({
      left: drag.originLeft + (e.clientX - drag.startX),
      top: drag.originTop + (e.clientY - drag.startY),
    });
  }, []);

  const endDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const el = wrapRef.current;
    dragRef.current = null;
    setDragging(false);
    if (el) {
      const rect = el.getBoundingClientRect();
      const parent = el.offsetParent as HTMLElement | null;
      const pw = parent?.clientWidth ?? window.innerWidth;
      const ph = parent?.clientHeight ?? window.innerHeight;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      setCorner(nearestCorner(cx, cy, pw, ph));
    }
    setOffset(null);
  }, []);

  const onKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    setCorner((c) => CORNERS[(CORNERS.indexOf(c) + 1) % CORNERS.length]);
  }, []);

  const style: React.CSSProperties = dragging && offset
    ? { left: offset.left, top: offset.top, position: "fixed" }
    : { position: "absolute", ...cornerStyle(corner) };

  if (!camOn && !error) {
    return (
      <div
        ref={wrapRef}
        style={style}
        className="z-20 w-28 overflow-hidden rounded-xl border border-white/15 bg-[#1c1912] shadow-lg sm:w-36"
        aria-label={label}
      >
        <div className="flex aspect-video items-center justify-center text-[11px] text-[#9c937f]">
          Camera off
        </div>
      </div>
    );
  }

  if (error) return null;

  return (
    <div
      ref={wrapRef}
      role="group"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      style={style}
      className={`z-20 w-28 touch-none select-none overflow-hidden rounded-xl border border-white/15 bg-black shadow-lg outline-none ring-teal-400/70 focus-visible:ring-2 sm:w-40 ${
        dragging ? "cursor-grabbing opacity-95" : "cursor-grab"
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        className={`aspect-video h-full w-full object-cover ${mirrored ? "-scale-x-100" : ""}`}
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-2 py-1.5">
        <span className="text-[10px] font-medium text-white/90">You</span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMirrored((m) => !m);
          }}
          className="rounded px-1.5 py-0.5 text-[10px] text-white/80 hover:bg-white/15 hover:text-white"
          aria-label={mirrored ? "Show unmirrored preview" : "Mirror preview"}
          title={mirrored ? "Show unmirrored" : "Mirror preview"}
        >
          {mirrored ? "Mirrored" : "Mirror"}
        </button>
      </div>
      {!hasStream && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-[11px] text-[#9c937f]">
          Starting camera…
        </div>
      )}
    </div>
  );
}