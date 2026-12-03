"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Live microphone level for the in-call UI.
 *
 * Jitsi owns the call's audio track and does not expose its level to the
 * parent page, so this opens a second, local-only capture. Nothing is ever
 * played back — the track exists purely to drive the meter — and every failure
 * path is silent: when the browser refuses a second capture the meter is
 * simply unavailable, and the call itself is untouched.
 */
export function useMicLevel(enabled: boolean): {
  level: number;
  available: boolean;
} {
  const [level, setLevel] = useState(0);
  const [available, setAvailable] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!enabled) {
      setLevel(0);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices) return;

    let cancelled = false;
    let ctx: AudioContext | null = null;
    let frame = 0;

    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      void ctx?.close().catch(() => {});
      ctx = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setAvailable(true);

        const Ctx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!Ctx) return;

        ctx = new Ctx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
          setLevel(Math.min(1, peak / 90));
          frame = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        if (!cancelled) setAvailable(false);
      }
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled]);

  return { level, available };
}
