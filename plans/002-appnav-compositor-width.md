# 002 - AppNav compositor-safe collapse animation

- **Status**: TODO
- **Severity**: HIGH
- **Category**: Performance
- **Audit stamp**: `7a28ed8`
- **Skill**: `improve-animations`

## Problem

The desktop sidebar animates `width`, a layout property. Width transitions trigger layout/reflow on every frame and can cause jank, especially on lower-end devices. Collapse/expand is a frequent user action.

## Evidence

`src/components/layout/AppNav.tsx`:

```tsx
<aside
  className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-line bg-side motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out lg:flex ${
    collapsed ? "w-[72px]" : "w-[220px]"
  }`}
>
```

## Goal

Preserve the same visual intent (compact/expanded rail) with compositor-friendly animation, or a crisp no-motion state change. Keep accessibility, keyboard/focus behavior, and current layout intact.

## Implementation plan

1. **Choose a compositor-safe approach**. Options:
   - **Preferred**: Keep outer aside at expanded width and animate an inner container with `transform: translateX(...)`/opacity for labels, while adjusting main content margin if needed. This avoids width layout animation.
   - **Alternative**: Use CSS grid `grid-template-columns`? No - grid-template-columns is also layout. Avoid.
   - **Alternative**: Animate `clip-path`/`opacity` on label area and keep icon rail fixed; make aside width snap but content crossfade. Acceptable if it feels intentional and reduced-motion friendly.
   - **Do not** animate `width`, `left/right/margin` layout properties for the main effect.

2. **Target values if using transform/opacity**:
   - Duration: `200ms` (keep current feel) or `180-220ms`.
   - Easing: `cubic-bezier(0.22, 1, 0.36, 1)` for ease-out; avoid `ease-in`.
   - Properties: `transform`, `opacity` only.

3. **Handle labels and tooltips**:
   - Collapsed labels should not be focusable/visible when hidden.
   - Preserve `aria-label`, `title`, and current nav semantics.

4. **Reduced motion**:
   - Under `prefers-reduced-motion: reduce`, disable the transition; state change should be immediate.

## Scope boundaries

- No new dependencies.
- Do not redesign the sidebar.
- Do not break mobile tab bar behavior.

## Verification

- Toggle collapse repeatedly; confirm no visible layout jank.
- DevTools Performance: confirm no layout thrash caused by width animation.
- Keyboard navigation through nav items in both states.
- Reduced motion: immediate toggle, no animated slide.
- `npm run typecheck` and `npm run lint` after implementation.