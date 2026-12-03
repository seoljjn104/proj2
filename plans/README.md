# Animation / Motion Plans

Audit: `improve-animations` (Emil Kowalski motion bar), stamped at `7a28ed8`.
Scope: audit + plans only. No source code modified by this audit.

## Status

| Plan | Severity | Finding | Status |
| --- | --- | --- | --- |
| [001-page-transition-no-remount.md](001-page-transition-no-remount.md) | HIGH | PageTransition remounts page subtree on every pathname change | DONE |
| [002-appnav-compositor-width.md](002-appnav-compositor-width.md) | HIGH | AppNav animates layout `width` | DONE |
| [003-motion-token-fixes.md](003-motion-token-fixes.md) | MEDIUM | Undefined `animate-fade-in`; `.card-interactive` uses `transition-all` | DONE |
| [004-reduced-motion-coverage.md](004-reduced-motion-coverage.md) | MEDIUM | Reduced-motion coverage is partial | DONE |
| [005-fade-up-duration.md](005-fade-up-duration.md) | MEDIUM | `fade-up` 500ms feels slow for common UI | DONE |

## Recommended order

1. **001** - removes remount side effects; highest behavior/perf leverage.
2. **002** - compositor-safe nav animation; frequent interaction.
3. **003** - small correctness/token fixes.
4. **004** - accessibility consistency; do after 003 so token names are stable.
5. **005** - tuning after token/coverage decisions.

## Missed opportunities (not planned)

- Call join/leave toast enter/exit (`src/components/sessions/CallRoom.tsx`) - subtle reduced-motion-safe fade/slide.
- Call panel sheet/backdrop enter/exit (`src/components/sessions/CallPanel.tsx`) - short spatial transition.
- Self-view PiP corner-snap settle (`src/components/sessions/SelfView.tsx`) - short ease-out settle, disabled under reduced motion.
- Dense list loading/empty-to-content settle (notifications/messages/sessions) - only on initial reveal, never on frequent realtime updates.
