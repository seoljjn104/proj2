# 003 - Fix broken/blanket motion tokens

- **Status**: TODO
- **Severity**: MEDIUM
- **Category**: Physicality & tokens / Intent
- **Audit stamp**: `7a28ed8`
- **Skill**: `improve-animations`

## Problem

Two small motion correctness issues:
1. `animate-fade-in` is used but not defined in `globals.css` (only `fade-up` exists), so the intended animation silently does not run.
2. `.card-interactive` uses `transition-all`, which animates unintended properties and is less performant/intentional than explicit properties.

## Evidence

`src/components/marketplace/MarketplaceFeed.tsx`:

```tsx
<div className="flex flex-col gap-5 animate-fade-in">
```

`src/app/globals.css` defines `.animate-fade-up` and `@keyframes fade-up` / `page-enter` / `modal-in` / `badge-pop` / `drawer-in`, but no `.animate-fade-in` or `@keyframes fade-in`.

`src/app/globals.css`:

```css
.card-interactive {
  @apply transition-all hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-[var(--shadow-lift)];
}
```

## Goal

Make motion intent explicit and real. No visual redesign.

## Implementation plan

1. **Fix `animate-fade-in`**.
   - Decide intent: if this should match existing entrance style, replace `animate-fade-in` with `animate-fade-up` in `MarketplaceFeed.tsx`.
   - If a fade-only token is desired, add to `globals.css`:
     ```css
     .animate-fade-in {
       animation: fade-in 180ms cubic-bezier(0.22, 1, 0.36, 1) both;
     }
     @keyframes fade-in {
       from { opacity: 0; }
       to { opacity: 1; }
     }
     ```
   - Also add `.animate-fade-in` to the reduced-motion disable list if it remains.
   - Preferred: reuse `animate-fade-up` unless fade-only was deliberately wanted; it matches existing system.

2. **Replace `transition-all` on `.card-interactive`**.
   - Current hover changes: translate, border-color, box-shadow.
   - Change to explicit properties:
     ```css
     .card-interactive {
       @apply transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-[var(--shadow-lift)];
     }
     ```
   - Use ease-out, not default/ease-in. Duration 180-200ms.

3. **Check for other `transition-all` uses**.
   - `rg "transition-all" src` currently shows only the globals class. Re-check before closing.

## Scope boundaries

- No behavior changes.
- Do not alter hover distances/colors.

## Verification

- Open marketplace profile detail panel; confirm entrance animation plays (or intended fade-up).
- Hover cards; confirm same visual result, no unexpected animated properties.
- Reduced motion: no entrance animation for the chosen class.
- `npm run typecheck` and `npm run lint`.