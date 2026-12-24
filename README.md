# Next.js template (static export)

![App preview](og/og.png)

Base for the four Next.js gift apps (Thank-You Notes, Fresh Start Planner, Elf Workshop, AI Adoption Roadmap). Same tokens, shell, footer (including the centered author credit and Follow row, from `author` in `lib/series-config.json`), config, meta and data pattern as the plain template. No backend, no API keys, no third-party scripts. MIT licensed.

## Use it

1. Copy this folder to `apps/gift-NN-<slug>/` (push-ready as its own repo). Then rename the package: `npm pkg set name=gift-NN-<slug>` and `npm install --package-lock-only` so `package-lock.json` follows (same name as the folder and GitHub repo; never leave `playing-santa-gift-nextjs`). `npm run check` fails if the name is wrong.
2. Run `npm pkg set name=gift-NN-<slug>`. The gift number is read from the package name (see `next.config.mjs`); skin, accent, title and footer badge follow from `lib/series-config.json`.
3. Replace the `REPLACE` text in `app/layout.tsx` and `app/page.tsx`; build the app in `app/` and `components/`.
4. `npm install`, then `npm run dev`. Before pushing: `npm run lint`, `npm run build` (static export to `out/`), `npm run check`.

## Configuration

- `output: 'export'` and `images.unoptimized: true` in `next.config.mjs`.
- Framer Motion is available but optional (`components/FadeRise.tsx` shows the pattern with `useReducedMotion`). Remove the dependency if unused. Animate transform and opacity only.
- Interactive pieces are isolated client components (`"use client"`); layout and pages stay server components.

## Shared files (do not edit the copies)

`lib/series-config.json` and `lib/series-config.ts`, `app/tokens/*` (tokens, motion primitives, `graphics.js`), `scripts/check-repo.mjs`. Edit the sources in `templates/` and run `python execution/scripts/holiday_sync_templates.py`. Tokens are frozen at end of Dec 14.

## Data and Open Graph

`data/*.json` carry `dataAsOf`; render it with `<DataAsOf />`. OG image slot: `public/og/og.png` (1200 x 630); set `appUrl` in config (until then the layout falls back to the planned `https://gift-NN-slug.vercel.app`). Never change the image after release.

## Attributions

List any third-party art, fonts or code here (none by default).

## Responsive checklist

- [ ] Viewport meta (`width=device-width, initial-scale=1, viewport-fit=cover`) or Next.js `viewport` export present (enforced by `check-repo.mjs`).
- [ ] No horizontal scroll at 320 px wide; test 320, 375, 414, 768.
- [ ] Mobile-first CSS; breakpoints 360, 600, 900 px; fluid type and spacing from tokens.
- [ ] Tap targets at least 44x44 px (`--tap`); spacing between adjacent targets.
- [ ] Inputs at 16 px font-size minimum (no iOS zoom).
- [ ] `100dvh`, never `100vh`; safe-area insets respected (`--safe-*`).
- [ ] Canvas sized with `fitCanvas()` (devicePixelRatio); SVG uses viewBox and `width: 100%`.
- [ ] Every hover effect has a touch equivalent (`:active` or `:focus-visible`); use `@media (hover: hover)`.
- [ ] Print output unchanged.
- [ ] Checked on a real phone before release (not done by the foundation build).

## License

MIT, see `LICENSE`. Hosting: Vercel (`*.vercel.app`); `vercel.json` sets a Content-Security-Policy limited to self (inline scripts are allowed because Next.js emits them).

## App README (required in every gift repo)

Each gift's README starts with its title, a one-paragraph description, then these lines, each on its own line:

```
Part of the Playing Santa: Gifts Unwrapped series. Find every gift at the [Gifting Apps Hub](https://playing-santa-hub.vercel.app/).

Try it: [<App name>](https://gift-NN-<slug>.vercel.app/)
```

Then a `## How to use` section (numbered, step by step, using the exact button and field names from the UI, with separate sender and receiver paths where the app has both), placed before `## Stack`. Take the hub and app URLs from `series-config.json`; fill the app link once the Vercel URL exists.
