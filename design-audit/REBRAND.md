# SugoBai rebrand (2026-12)

Replaces the look described in `PLAN.md`. Same palette, same mascot, new type and structure.

## What was wrong
The October build was a set of identical rounded white cards with soft shadows, one radius on everything, and a mild grotesk at one width. Nothing about it said "Cebu home repairs": the same UI could have been selling yoga classes.

## Direction: site signage
SugoBai is hard hats, job orders and hardware-store signs. The rebrand takes its cues from those:

- **One loud thing per screen: the orange slab.** Home opens on a full-bleed orange block with a condensed headline ("What needs fixing, Ana?"), the search field and the mascot leaning in from the edge. Everything under it is quiet.
- **Condensed headlines, plain body.** Archivo is a variable font with a width axis. Headlines, prices and names use it condensed at 800 (`--t-poster`, `--t-display`, `--t-title`, `--t-price`). Body text stays at normal width. One family, two voices.
- **Lists instead of cards.** Pros are a full-bleed directory with hairline rules, the six trades a two-column board. Cards are kept only for things that really are separate objects: jobs.
- **Jobs are job-order slips.** A dashed perforation splits the job from its stub (offers, the hired pro, or the one action you can take), like a carbon-copy job order.
- **Square avatars** with rounded corners, like ID photos, instead of circles.
- **Ink tab bar.** The bottom bar is the dark ink color with an orange indicator on the active tab, so the app's frame reads as a frame and the content as content.
- **Radii follow hierarchy:** chips 8, photos 8, controls 12, cards 16, sheets 24.

## Palette (unchanged)
| Token | Hex | Use |
|---|---|---|
| `--accent` | #f7841a | Slab, primary buttons, active states (always with ink on top) |
| `--accent-ink` | #a34a00 | Orange as text on light grounds |
| `--ink` | #1e242c | Text, tab bar, secondary buttons |
| `--paper` | #f3f2ef | App background |
| `--surface` | #ffffff | Slips, inputs, sheets |
| `--trust` | #1e6b47 | "ID verified", "Available today" only |

## Copy rules kept from PLAN.md
Sentence case, plain verbs, one primary action per screen, empty states that say what to do next ("Post the job anyway. Pros who join nearby will see it and send offers.").

## Screens
Live-app screenshots (Firebase emulator) and demo screenshots were reviewed at 390×844 and in the desktop phone frame. They're not committed; regenerate with Playwright against `www/index.html?emulator` (app) or `index.html` (demo).
