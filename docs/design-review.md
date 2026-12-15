# Design review — Haircut

Direction: a credit memo that happens to be on-chain. Paper and ink, a rating-agency report, not a crypto dashboard.

## How it was verified

The deployed app was rendered in headless Chromium at 1440px and inspected as an image (landing, asset memo, registry, borrow). The markup and CSS were reviewed against `build/DESIGN.md` §4. No screenshot was taken at 375px; the responsive rules were reviewed in code (the report collapses to one column, the registry table becomes a two-column grid, the nav wraps).

## Checklist

| Item | Result |
|---|---|
| Typography | Pass — Newsreader display, IBM Plex Sans UI, IBM Plex Mono numerals; one scale |
| Hierarchy | Pass — one number per screen; the haircut is the largest element on the memo |
| Whitespace | Pass — 24/32/48 rhythm; hairlines instead of boxes |
| Composition | Pass — asymmetric report grid, meta rail, memo body |
| Colour | Pass — paper/ink plus one signal vermilion; status colours reserved for stamps |
| Shape language | Pass — 2px radius only on inputs and buttons; sheets are square |
| Component consistency | Pass — one Button, one Sheet, one Stamp, one FactsTable |
| Information density | Pass — medium; tables and footnotes carry detail |
| Responsive | Pass by code review — single column under 900px; registry table reflows |
| Mobile | Pass by code review — meta rail moves above the memo |
| Loading | Pass — ruled skeleton lines, no spinner |
| Empty | Pass — each page names the next action |
| Error | Pass — global error page plus per-flow callouts |
| Hover / active | Pass — buttons invert, links underline, nav marks the current page |
| Accessibility | Pass — semantic headings, labelled inputs, visible focus ring, `aria-live` on status, reduced motion disables transitions |
| Motion | Pass — stamp settle, nothing loops |
| Polish | Pass — footer, status bar, explorer links, print stylesheet |

## Anti-slop rules (DESIGN.md §4)

All fifteen pass. No gradients, glass, purple, rounded cards, emoji, icon library, KPI tiles, charts, stock imagery or shimmer.

## Fixes made during review

1. **Contrast:** `--ink-3` darkened from `#7A7266` to `#6B6357` so 11px meta text clears 4.5:1 on paper.
2. **Tap targets:** button padding increased to 10/16.
3. **Facts tables:** capped at 640px so values do not drift to the far right in wide sheets.
4. **Landing:** replaced the build-in-progress placeholder with the live memo and a three-step explanation.
5. **Landing selection:** the hero now picks the first *active* attestation, not the most recent (which is the slashed demo).
6. **Label:** "Wallet tUSDC" → "Wallet test USDC" to avoid a misleading ticker.

## Known visual limitation

The seeded memos show `MODEL fixture (seed)` in the facts rail. That is deliberate: fixtures must be labelled. The live underwriting path shows the real model id.
