# 001 - Page transition without remounting the page

- **Status**: TODO
- **Severity**: HIGH
- **Category**: Purpose & frequency / Behavior
- **Audit stamp**: `7a28ed8`
- **Skill**: `improve-animations` (no source changes made by audit)

## Problem

`PageTransition` keys its wrapper by `pathname`, remounting the entire page subtree on every pathname navigation to replay `.page-enter`. Navigation is high frequency. Remounting can reset local component state, replay mount effects, re-fire data loads, and interfere with preserved UI state. Motion should not own app state.

## Evidence

`src/components/layout/PageTransition.tsx`:

```tsx
"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * A short entrance on every route change, so navigating reads as a change of
 * place rather than a hard cut. Keyed on the pathname so React remounts the
 * wrapper and replays the animation; search-only changes (e.g. the marketplace
 * query) do not re-trigger it.
 *
 * Disabled entirely under `prefers-reduced-motion` (see globals.css).
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div key={pathname} className="page-enter flex min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}
```

`src/app/globals.css`:

```css
.page-enter {
  animation: page-enter 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes page-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .page-enter {
    transition: none;
    animation: none;
  }
}
```

## Goal

Keep a subtle route-change cue without remounting page children. Preserve existing reduced-motion behavior. Do not change data fetching, route semantics, or layout structure beyond the animation mechanism.

## Implementation plan

1. **Remove key-based remount** in `src/components/layout/PageTransition.tsx`.
   - Do not use `key={pathname}` on a wrapper that contains `children`.
   - Keep `children` mounted as React/Next intends for the active route segment.

2. **Pick a non-remount animation strategy**. Preferred simple option:
   - Keep a stable wrapper: `<div className="flex min-w-0 flex-1 flex-col">{children}</div>`.
   - On pathname change, briefly apply a class that triggers `page-enter` animation on a *sibling overlay-free wrapper* or use a stateful `animationKey` only on an empty decorative element **not** wrapping children. Alternatively, toggle a `data-enter` class on the stable wrapper and restart animation by removing/re-adding the class in an effect; be careful to avoid forced reflow patterns except the minimal class toggle.
   - Simpler acceptable option: remove page-enter animation entirely if no non-remount implementation is clean. Navigation should never sacrifice correctness for motion.

3. **If keeping animation, preserve values** unless intentionally tuned:
   - Duration: `220ms`
   - Easing: `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out)
   - Motion: opacity 0->1, translateY 6px->0
   - Reduced motion: no animation.

4. **Verify App Router behavior**. `PageTransition` is used by app layout; ensure route content still updates normally.

## Scope boundaries

- Do not introduce Framer Motion or new dependencies.
- Do not animate layout properties.
- Do not change scroll restoration behavior except as needed by not remounting.
- Do not add page transitions to search-param-only changes.

## Verification

- Navigate between `/home`, `/marketplace`, `/sessions`, `/messages`, `/notifications`, `/profile`, `/settings`.
- Confirm page content updates without full subtree remount side effects (no unexpected form state reset beyond normal route change, no duplicate fetch storms from remount).
- With DevTools Reduced Motion enabled, confirm no page-enter animation.
- Run `npm run typecheck` and `npm run lint` after implementation (if implementing outside this audit skill).
