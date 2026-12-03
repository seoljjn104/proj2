"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * A short entrance on route changes. The wrapper stays mounted so navigation
 * never remounts page state just to replay motion. Search-only changes do not
 * retrigger it because pathname is unchanged.
 *
 * Disabled entirely under `prefers-reduced-motion`.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    if (!mounted.current) {
      mounted.current = true;
      el.classList.add("page-enter");
      return;
    }

    el.classList.remove("page-enter");
    // Force reflow so the animation can replay on a stable element.
    void el.offsetWidth;
    el.classList.add("page-enter");
  }, [pathname]);

  return (
    <div ref={ref} className="flex min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}
