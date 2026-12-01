# SiPilah 3R logo: team reference

> **Reference draft, not the final logo.** The course asks that final visual
> assets be drawn by the team. Use these files as a guide to redraw the logo
> by hand or in your own vector tool, then replace them.

![Preview](preview.png)

## Concept

**Tugu Muda di tengah putaran 3R.** Semarang's Tugu Muda, the monument to the
Pertempuran Lima Hari, stands in the round garden and fountain pool of the
Bundaran Tugu Muda roundabout. In the logo, that round pool becomes three
chasing arrows, the 3R loop (reduce, reuse, recycle), circling the monument. One arc passes behind the monument and two in front, so
it reads as a real ring around it.

Parts of the monument kept in the drawing:

- stepped base (two steps)
- pedestal with a relief panel (the real monument's battle reliefs, here a
  simple zigzag that also hints at "data")
- cornice
- five-sided tapering shaft (shown as a front face plus a shaded right face
  with a centre edge)
- collar and flame on top

## Files

| File | Use |
|---|---|
| `logo-mark.svg` | Main mark, 96 px and larger |
| `logo-mark-small.svg` | Simplified (no relief, thicker strokes, wider shaft) for 16–64 px: favicon, PWA icon |
| `logo-mark-mono.svg` | One colour (ink on white) for stamps, letterheads, photocopies |
| `logo-horizontal.svg` | Mark + "SiPilah 3R" + tagline for headers and documents |
| `preview.png` | All of the above at real sizes |

Regenerate after changing the geometry: `bun run scripts/brand/build-logo.ts`.

## Construction (512 × 512 grid)

- Badge: 448 × 448 square, corner radius 64, ink border 16, hard shadow offset
  24 down and right (same style as the app's cards).
- Monument centred on x = 240; flame top at y ≈ 34, base bottom at y ≈ 386.
- Pond ellipse centred (240, 374), radii 172 × 54. Three arcs of 96° with 24°
  gaps; arrowheads point clockwise.
- Strokes: ink 10 on the monument, arcs are a yellow 16 line on an ink 30 line.

## Colours (from the app tokens)

| Role | Hex |
|---|---|
| Ink (outlines, shadow) | `#0b0b0b` |
| Badge (primary green) | `#22c55e` |
| 3R loop, flame (secondary yellow) | `#facc15` |
| Monument (paper) | `#fffbeb` |
| Shaft shade | `#e9dcb8` |

## Usage

- Clear space around the mark: at least 1/4 of its width.
- Minimum size: 24 px on screen with `logo-mark-small.svg`; 15 mm in print.
- Don't recolour the badge per page, stretch it, or put it on busy photos;
  on green or dark backgrounds use the mono version on a white tile.
- The horizontal lockup uses Space Grotesk 700 and DM Sans 500 (the app's
  fonts); convert text to outlines before sending to print.

## Where it is used in the app

Wired in as the working logo until the team's redraw replaces these files:

- Header logo everywhere: `src/components/brand/logo.tsx` (landing and public
  pages, app sidebar and mobile bar, sign-in page), served from `public/brand/`.
- Favicon `src/app/icon.svg`, Apple touch icon `src/app/apple-icon.png`.
- PWA icons `public/icons/icon-192.png`, `icon-512.png`,
  `icon-maskable-512.png` (full-bleed green, art inside the safe zone).
- Open Graph share cards (`src/lib/og/card.tsx`, via `src/lib/brand/logo-svg.ts`).

To swap in the team's version: replace the geometry in
`scripts/brand/build-logo.ts` (or drop new SVGs into `public/brand/` and
`src/app/icon.svg`), then run:

```sh
bun run scripts/brand/build-logo.ts
node scripts/brand/render-icons.mjs
```
