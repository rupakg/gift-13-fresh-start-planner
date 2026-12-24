# Fresh Start Planner (Gift 13)

![Fresh Start Planner preview](og/og.png)

Turn a New Year resolution into a plan. Write it in SMART fields, set three milestones, check in week by week, and print a clean one-page copy. Free, MIT licensed, provided as-is. A starting point, not a verdict, and no health, medical or weight advice.

Part of the Playing Santa: Gifts Unwrapped series. Find every gift at the [Gifting Apps Hub](https://playing-santa-hub.vercel.app/).

Try it: [Fresh Start Planner](https://gift-13-fresh-start-planner.vercel.app/)

**Your plan stays on your device.** It is saved in this browser's `localStorage` and the app sends nothing anywhere. Clearing browser data, using a private window, or switching device or browser removes it, so export a copy you want to keep.

## How to use

1. Optional. Under **Start from an example**, press one (such as **Read more books**, **Learn an instrument**, **Start a blog** or **Go to the gym**) to fill the fields with a sample plan, then change the words to fit. If a plan is already there, confirm with **Replace my plan** or press **Keep my plan**.
2. Under **Write your resolution**, edit the sample text in the boxes, or type over it. Start with **My resolution, in one sentence**, then fill **My resolution, in one sentence**, then fill **Specific**, **Measurable**, **Achievable** and **Relevant**.
3. Under **Time-bound**, pick a **Start date** and **End date**, or set a **Start date** and press **8 weeks**, **12 weeks** or **16 weeks**.
4. Under **Set three milestones**, type **Milestone 1**, **Milestone 2** and **Milestone 3**, each with an optional **Due date**. Press **Space the dates evenly** to spread them across the plan. Tick a milestone when it is done.
5. Under **Check in each week**, set **Habits start on** to the day the habits kick in (it starts as Jan 1, 2027). Week 1 begins on that date and the 52 weeks in the strip run from there, whatever the plan's end date is. Pick a week from the strip (or **Go to this week**), choose **On track**, **Partly** or **Off track** under **How did this week go?**, and add **One line about the week** if wanted. **Previous week** and **Next week** move along the plan.
6. **Where you are** shows weeks checked in out of 52, how many were on track, and milestones done.
7. Under **Print, copy or save**, press **Print the plan** for a printable sheet with the 52-week table (A4 or Letter). With nothing written, it prints as a blank worksheet to fill in by hand. **Copy as text** copies the plan as plain text.
8. Under **Back up or move your plan**, press **Export JSON** to save a copy and **Import JSON** to load a saved copy (after confirming that it replaces the current plan).
9. **Clear this plan** removes everything from this browser after one more confirmation.

## Stack

Next.js (static export), React and TypeScript from the series template, with the shared Playing Santa tokens and footer. No backend, no database, no third-party scripts, no API keys, system fonts only. The plan logic is a small pure engine (`lib/plan.mjs`) with date helpers (`lib/dates.mjs`), sample plans (`lib/examples.mjs`) and storage (`lib/store.mjs`). The plan is stored in `localStorage` under `fresh-start-planner.plan.v1`. A note under the Write your resolution heading, shown when a goal mentions health or weight, points to a qualified professional and gives no advice. A web app manifest (`public/manifest.webmanifest`) makes the app installable, and a service worker (`public/sw.js`) keeps the page for offline use. Motion uses transform and opacity only and is off under reduced motion. Print output comes from a dedicated print sheet (`components/PrintSheet.tsx`).

## Run it

```
npm install
npm run dev -- -p 9013        # then open http://localhost:9013
npm run build                 # static export to out/
cd out && python3 -m http.server 9013   # serve the built site, then open http://localhost:9013
npm test                      # plan engine, dates and storage tests (node:test, Node 20+)
npm run lint
npm run check                 # repo check: LICENSE, README, disclaimer, no third-party scripts, key scan
npm run browser-check         # optional: drives headless Chrome against out/ (run npm run build first)
```

## Export format

Export files are JSON named `fresh-start-plan-YYYY-MM-DD.json`. Import reads only the known plan fields, trims them to their limits, and never inserts text from a file as markup. Files over 64 KB are refused.

## Files

- `lib/plan.mjs` the pure plan engine (no DOM) for fields, weeks, summary, nudges, text, export and import; `lib/dates.mjs` local date math; `lib/examples.mjs` the sample plans; `lib/store.mjs` saving and clearing (safe when storage is blocked)
- `components/Planner.tsx` the form, milestones, weekly check-in and data tools; `components/PrintSheet.tsx` the print layout; `components/Graphics.tsx` and `components/Trail.tsx` the art; `components/RegisterSW.tsx` and `public/sw.js` offline support
- `public/manifest.webmanifest` and `public/icons/` the install icons
- `lib/series-config.*`, `app/tokens/`, `scripts/check-repo.mjs` come from the Next.js template (do not edit)
- `og/og.png` original Open Graph image (1200 x 630); its OG tags point at https://gift-13-fresh-start-planner.vercel.app/

## Attributions

All graphics (trail art, Open Graph image, icons) are original inline SVG; no third-party fonts, images or code. System fonts only.

## License

MIT, see `LICENSE`. Hosting: Vercel (`*.vercel.app`); `vercel.json` sets a Content-Security-Policy limited to self (inline scripts are allowed because Next.js emits them).
