# 005 - Tune fade-up entrance duration

- **Status**: TODO
- **Severity**: MEDIUM
- **Category**: Easing & duration
- **Audit stamp**: `7a28ed8`
- **Skill**: `improve-animations`

## Problem

`.animate-fade-up` uses 500ms for a 10px upward entrance. This feels slow for common UI surfaces and is used broadly. Emil Kowalski’s guidance favors quick, purposeful UI motion (typically ~150-300ms depending on size/distance), with ease-out for entrances.

## Evidence

`src/app/globals.css`:

```css
.animate-fade-up {
  animation: fade-up 500ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes fade-up {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
```

Used by page headers, landing sections, notifications, and other reveal surfaces.

## Goal

Make entrance motion feel responsive while remaining subtle. Keep reduced-motion behavior.

## Implementation plan

1. **Reduce duration** to `220ms` (recommended) or `200-240ms`.
   - Keep easing: `cubic-bezier(0.22, 1, 0.36, 1)` (ease-out) - already good.
   - Consider reducing travel from `10px` to `6px` for small UI elements; 10px can feel like a slide rather than a settle.

2. **Update token** in `src/app/globals.css`:
   ```css
   .animate-fade-up {
     animation: fade-up 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
   }

   @keyframes fade-up {
     from {
       opacity: 0;
       transform: translateY(6px);
     }
     to {
       opacity: 1;
       transform: none;
     }
   }
   ```

3. **Spot-check high-frequency uses**. If any large hero/marketing section needs more presence, give it a dedicated class instead of slowing the shared token.

4. **Keep reduced-motion disable rule** for `.animate-fade-up`.

## Scope boundaries

- No new animation library.
- Do not add fade-up to realtime-updating rows where it would replay annoyingly.
- Do not change opacity-only toasts/badges unless needed.

## Verification

- Compare before/after on page headers and notification appearance.
- Confirm motion feels present but not sluggish.
- Reduced motion: no animation.
- `npm run typecheck` and `npm run lint`.