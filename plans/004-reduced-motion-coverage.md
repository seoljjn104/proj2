# 004 - Consistent reduced-motion coverage

- **Status**: TODO
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Audit stamp**: `7a28ed8`
- **Skill**: `improve-animations`

## Problem

Reduced-motion handling is partial. The global media query disables transitions/animations for a small allowlist (`a, button, .skeleton, .animate-fade-up, .animate-badge-pop, .page-enter, .card-interactive`), but many other `transition-*` and animated elements remain active. Users requesting reduced motion should get minimal non-essential motion consistently.

## Evidence

`src/app/globals.css`:

```css
@media (prefers-reduced-motion: reduce) {
  html {
    scroll-behavior: auto;
  }
  a,
  button,
  .skeleton,
  .animate-fade-up,
  .animate-badge-pop,
  .page-enter,
  .card-interactive {
    transition: none;
    animation: none;
  }
  a:active,
  button:active {
    transform: none;
  }
}
```

Many components use `transition-colors/transform/opacity/[width]` on divs, spans, inputs, menu items, chips, etc. Some are covered by `a`/`button` rules, others are not.

## Goal

Make reduced-motion behavior consistent and intentional. Preserve essential state visibility; remove decorative movement/fades/transitions where appropriate.

## Implementation plan

1. **Adopt a clear strategy**. Two acceptable options:
   - **A (strict, simple)**: Under `prefers-reduced-motion: reduce`, set `*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }` and remove transform-based motion where needed. This is broad; verify it doesn't break essential UI cues.
   - **B (targeted)**: Add `motion-safe:` / `motion-reduce:` variants across components and expand the global class allowlist. More work, more control.

   Preferred for this codebase: **A**, with targeted exceptions only if something becomes unreadable. The app already uses `motion-safe:` in some places.

2. **Audit exceptions before applying strict rule**:
   - Progress bars/mic meters using `transition-[width] duration-75` communicate live state; instant updates are acceptable under reduced motion.
   - Focus rings must remain visible.
   - `scroll-behavior: auto` already set - keep it.

3. **Update globals.css**. If choosing A, replace the narrow allowlist with:
   ```css
   @media (prefers-reduced-motion: reduce) {
     html:focus-within {
       scroll-behavior: auto;
     }
     *, *::before, *::after {
       animation-duration: 0.01ms !important;
       animation-iteration-count: 1 !important;
       transition-duration: 0.01ms !important;
       scroll-behavior: auto !important;
     }
   }
   ```
   Be careful with `!important`; it can override meaningful transitions. Alternatively use `animation: none; transition: none;` but that may affect properties unexpectedly. Test carefully.

4. **If choosing B**, add a checklist and migrate by file: `ConfirmDialog`, `AuthModal`, menus, drawers, toasts, page transitions, hover lifts, nav width/collapse.

## Scope boundaries

- Do not remove focus-visible outlines.
- Do not change information architecture.
- Do not make loading/progress state invisible.

## Verification

- Enable OS/DevTools “Reduce motion”.
- Check: page navigation, modal open, account menu, notification menu, mobile nav, call panel, toasts, card hover, button presses.
- Confirm no decorative movement remains; state changes still clear.
- `npm run typecheck` and `npm run lint`.