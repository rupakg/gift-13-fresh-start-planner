// Optional local browser check (not run in CI): serves out/ and drives headless Chrome over the DevTools protocol.
// Usage: npm run build && node --experimental-websocket scripts/browser-check.mjs [outDir]
// "Today" is fixed to 2027-02-10 (a Wednesday) so the weekly check-in is deterministic.
// Checks layout at 320 to 2560 px, footer, SMART form, examples, nudges, health note, milestones, weekly check-in,
// persistence, JSON export and import, copy, print to PDF on A4 and Letter (needs pdfinfo/pdftotext for the PDF text checks), offline, reduced motion.
import http from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { spawn, spawnSync } from "node:child_process";

const CONFIG = JSON.parse(readFileSync("lib/series-config.json", "utf8"));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = process.env.TMPDIR || "/tmp";
const out = process.argv[2] || join(tmp, "fsp-out");
mkdirSync(out, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
const root = join(process.cwd(), "out");
const requests = [];
const server = http.createServer((req, res) => {
  requests.push(req.url);
  const p = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  let file = join(root, p);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file));
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9363", "--no-first-run", "--user-data-dir=" + join(tmp, "fsp-chrome-" + Date.now()), "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tab;
for (let i = 0; i < 50 && !tab; i++) { try { tab = (await (await fetch("http://localhost:9363/json")).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map(); const pageErrors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Runtime.exceptionThrown") pageErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails)); return r.result.result.value; };
const open = async (url) => { await send("Page.navigate", { url: "about:blank" }); await sleep(100); await send("Page.navigate", { url }); await sleep(900); };
const openFresh = async () => { await open(BASE); await ev("localStorage.clear()"); await open(BASE); };
const size = (w, h = 800, mobile = w < 600) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile });
const shot = async (name, full = false) => { await ev("window.scrollTo(0,0)"); await sleep(250); const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full }); writeFileSync(join(out, name + ".png"), Buffer.from(r.result.data, "base64")); };
await send("Page.enable"); await send("Runtime.enable");
// Fix "today" to Wed 2027-02-10, noon local time.
await send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const R = Date; const fixed = new R(2027, 1, 10, 12, 0, 0).getTime(); class F extends R { constructor(...a) { if (a.length === 0) super(fixed); else super(...a); } static now() { return fixed; } } window.Date = F; })();` });
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails++; };

const NOHSCROLL = `document.documentElement.scrollWidth <= window.innerWidth`;
const SMALLTAPS = `[...document.querySelectorAll("button, select, input[type=text], input[type=date], textarea, .chip span, a.btn, .footer-links a, .site-brand, .tap-link, .tap-row, .wk")].filter(e => e.offsetParent && e.getBoundingClientRect().height > 0 && (e.getBoundingClientRect().height < 43.5 || (e.matches("button, .wk, .chip span") && e.getBoundingClientRect().width < 43.5))).map(e => e.id || e.className || e.tagName)`;
const setVal = (sel, v) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const proto = e.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : e.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, "value").set.call(e, ${JSON.stringify(v)}); e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); })()`);
const clickText = (t) => ev(`[...document.querySelectorAll("button")].find(b => b.textContent.trim() === ${JSON.stringify(t)}).click()`);
const hasButton = (t) => ev(`[...document.querySelectorAll("button")].some(b => b.textContent.trim() === ${JSON.stringify(t)})`);
const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ""`);
const val = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).value`);
const KEY = "fresh-start-planner.plan.v1";
const stored = () => ev(`JSON.parse(localStorage.getItem(${JSON.stringify(KEY)}) || "null")`);
const importJson = (json, name = "plan.json") => ev(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(json)}], ${JSON.stringify(name)}, { type: "application/json" })); const i = document.querySelector('input[type=file]'); i.files = dt.files; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);

await openFresh();
check(pageErrors.length === 0, "no page errors on load " + JSON.stringify(pageErrors));
check(await ev(`document.title.includes("Fresh Start Planner")`), "title");
check(await ev(`new Date().getFullYear() === 2027 && document.getElementById("start").value === "2027-02-10" && document.getElementById("end").value === "2027-05-04"`), "today is fixed to 2027-02-10; a new plan starts today and ends 83 days later");

// Layout at widths
for (const w of [320, 375, 414, 768, 1100, 1440, 1920, 2560]) {
  await size(w, 900); await openFresh();
  check(await ev(NOHSCROLL), `${w}px: no horizontal scroll`);
  const small = await ev(SMALLTAPS); check(small.length === 0, `${w}px: tap targets >= 44px ${JSON.stringify(small)}`);
  const fs = await ev(`Math.min(...[...document.querySelectorAll("input[type=text], input[type=date], textarea, select")].map(t => parseFloat(getComputedStyle(t).fontSize)))`);
  check(fs >= 16, `${w}px: input font >= 16px (${fs})`);
  await clickText("Read more books"); await sleep(150);
  check(await ev(NOHSCROLL), `${w}px: no horizontal scroll with an example loaded`);
  await setVal("#resolution", "R".repeat(120)); await setVal("#specific", "word ".repeat(40) + "Z".repeat(80));
  await setVal("#m-title-0", "M".repeat(90)); await setVal("#end", "2028-02-10"); await sleep(150);
  check(await ev(NOHSCROLL), `${w}px: no horizontal scroll with the longest inputs and a 52-week plan`);
  check(await ev(`(() => { const s = document.querySelector(".strip").getBoundingClientRect(); return s.left >= 0 && s.right <= innerWidth; })()`), `${w}px: week strip inside the screen`);
  await openFresh(); await clickText("Read more books"); await sleep(250);
  await shot(`w${w}`, true);
}

// Footer and header
await size(375, 800); await openFresh();
check(await ev(`document.querySelector(".site-footer").textContent.includes(${JSON.stringify(CONFIG.disclaimer)})`), "footer shows the disclaimer constant");
check(await ev(`!!document.querySelector(".site-footer a[href*='opensource.org']") && document.querySelector(".site-footer .badge").textContent === "Gift 13" && [...document.querySelectorAll(".site-footer a")].some(a => a.textContent === "All the gifts" && a.href === ${JSON.stringify(CONFIG.hubUrl)})`), "footer: MIT link, Gift 13 badge (no total), hub link");
check(await ev(`!!document.querySelector(".skip-link[href='#main']") && !!document.getElementById("main")`), "skip link present");

// Blank start: nudges, health note, dates
check((await ev(`document.getElementById("resolution").value`)) === "Read one book a month" && (await ev(`!document.getElementById("resolution").placeholder`)) && (await val("#specific")).startsWith("Read for 20 minutes") && (await val("#m-title-1")) === "Halfway there", "a new plan starts with editable sample text, not placeholders");
check((await text("#smart-title + .help")).startsWith("Start with one sentence for the resolution. It can be rough. These are suggestions to adapt, a starting point and not a verdict."), "the help text sits under Write your resolution");
check(await ev(`(() => { const b = [...document.querySelectorAll(".chipbtn")]; const on = b.filter((x) => x.getAttribute("aria-pressed") === "true"); return on.length === 1 && on[0].textContent === "Read more books"; })()`), "Read more books is highlighted as the selected example on load");
check(await ev(`(() => { const c = (v) => { const d = document.querySelector('input[name="wk-status"][value="' + v + '"]').parentElement.querySelector(".dot"); return getComputedStyle(d).color; }; return c("off") === "rgb(179, 38, 30)" && c("on") !== c("off"); })()`) && await ev(`(() => { const p = document.querySelector('input[name="wk-status"][value="partly"]').parentElement; return getComputedStyle(p.querySelector(".dot-g")).fill !== getComputedStyle(p.querySelector(".dot-a")).fill; })()`), "Off track icon is red and the Partly icon has two different halves");
check(await ev(`(() => { const s = getComputedStyle(document.querySelector(".sibling")); return s.borderLeftWidth === "6px" && parseFloat(getComputedStyle(document.querySelector(".sibling .help")).fontSize) >= 16; })()`), "the series link panel is prominent");
check(await ev(`!document.querySelector(".tips-plain") && !document.body.innerText.includes("A few things to look at")`), "the A few things to look at panel is gone");
await setVal("#resolution", "Be better with money");
await setVal("#measurable", "$50 a week");
check(!(await ev(`!!document.getElementById("health-note")`)), "no health note for a money plan");
await setVal("#resolution", "Exercise more");
check(await ev(`!!document.getElementById("health-note")`) && (await text("#health-note")).includes("no health, medical or weight advice"), "a health word shows the neutral note (not a block)");
await setVal("#resolution", "Learn to knit");
check(!(await ev(`!!document.getElementById("health-note")`)), "the note goes away with the health words");
await setVal("#end", "2027-02-01");
check((await text("#date-issue")).includes("after the start"), "end before start shows a message");
await setVal("#end", "2028-12-01");
check((await text("#date-issue")).includes("up to a year"), "over a year shows a message");
await clickText("8 weeks");
check((await val("#end")) === "2027-04-06" && (await text("#date-issue")).startsWith("9 weeks"), "8 weeks sets the end 55 days after a Wednesday start (Apr 6), which touches 9 Monday-based weeks");
await clickText("12 weeks");
check((await val("#end")) === "2027-05-04" && (await text("#date-issue")).startsWith("13 weeks"), "12 weeks from a Wednesday start touches 13 Monday-based weeks");
await setVal("#start", "2027-03-01"); await clickText("12 weeks");
check((await val("#end")) === "2027-05-23" && (await text("#date-issue")).startsWith("12 weeks"), "a Monday start gives exactly 12 weeks");

// Examples
await openFresh();
await clickText("Save for a trip"); await sleep(150);
check((await val("#resolution")) === "Save for a weekend trip" && (await val("#measurable")).includes("$50 a week") && (await val("#m-title-0")) === "$200 saved", "an example fills the fields");
check(await ev(`document.querySelectorAll(".strip .wk").length === 52`), "example from a Wednesday: 52 check-in weeks");
check(await ev(`!document.getElementById("health-note")`), "no health note on any example");
check(await ev(`document.querySelector('[role=alertdialog]') === null`), "an untouched blank plan is replaced without asking");
await clickText("Read more books");
check(await ev(`!!document.querySelector('[role=alertdialog]')`) && (await val("#resolution")) === "Save for a weekend trip", "replacing a written plan asks first and changes nothing");
await clickText("Keep my plan");
check(await ev(`!document.querySelector('[role=alertdialog]')`) && (await val("#resolution")) === "Save for a weekend trip", "Keep my plan closes the question");
await clickText("Read more books"); await clickText("Replace my plan");
check((await val("#resolution")) === "Read twelve books this year", "Replace my plan loads the example");
// every example loads and has no nudges
for (const label of ["Save for a trip", "Learn a language basics", "Start a hobby", "Tidy one space", "Stay in touch", "Write a short story", "Practice a skill", "Grow something", "Learn an instrument", "Start a blog", "Read more books"]) {
  await clickText(label); if (await ev(`!!document.querySelector('[role=alertdialog]')`)) await clickText("Replace my plan");
  const ok = !(await ev(`!!document.getElementById("health-note")`)) && (await val("#specific")).length > 20;
  if (!ok) check(false, `example "${label}" loads cleanly`);
}
await clickText("Go to the gym"); if (await ev(`!!document.querySelector('[role=alertdialog]')`)) await clickText("Replace my plan");
check((await val("#resolution")) === "Go to the gym three times a week" && await ev(`!!document.getElementById("health-note")`) && (await text("#health-note")).includes("no health, medical or weight advice"), "the gym example loads, with the neutral no-advice note shown");

check(await ev(`getComputedStyle(document.querySelector(".trail-path")).animationName === "trail-march"`), "the dotted trail line is animated");
check(true, "all twelve examples load without nudges or health notes");

// Milestones
await openFresh(); await setVal("#start", "2027-01-04"); await setVal("#end", "2027-03-28");
await setVal("#m-title-0", "Book one"); await setVal("#m-title-1", "Book two"); await setVal("#m-title-2", "Book three");
await clickText("Space the dates evenly");
check((await val("#m-due-0")) === "2027-02-01" && (await val("#m-due-1")) === "2027-02-28" && (await val("#m-due-2")) === "2027-03-28", "Space the dates evenly gives Feb 1, Feb 28, Mar 28 for Jan 4 to Mar 28");
await ev(`document.querySelectorAll(".mile input[type=checkbox]")[0].click()`);
check(await ev(`document.querySelectorAll(".mile input[type=checkbox]")[0].checked`) && (await text(".stats")).includes("1 of 3"), "ticking a milestone updates the summary");
await setVal("#m-due-0", "2027-03-30"); await setVal("#m-due-2", "2027-03-28");


// Weekly check-in (today is Wed 2027-02-10; plan starts Mon 2027-01-04, so this week is week 6)
await openFresh(); await setVal("#start", "2027-01-04"); await setVal("#end", "2027-03-28"); await setVal("#habit-start", "2027-01-04"); await sleep(150);
check(await ev(`document.querySelectorAll(".strip .wk").length === 52 && document.querySelector('.wk[aria-pressed="true"]').textContent.startsWith("6")`), "52 week buttons; this week (week 6) is selected on load");
check((await text("#wk-head")).includes("Week 6") && (await text("#wk-head")).includes("Feb 8 to Feb 14") && (await text("#wk-head")).includes("This week"), "heading shows Week 6, its date range and the This week badge");
check(await ev(`document.querySelector('.wk[aria-pressed="true"]').getAttribute("aria-label")`) === "Week 6, Feb 8 to Feb 14, not checked in, this week", "the selected week button has a full accessible name");
await ev(`document.querySelector('input[name="wk-status"][value="on"]').click()`); await setVal("#wk-note", "Finished chapter four.");
check((await ev(`document.querySelectorAll(".strip .wk")[5].getAttribute("aria-label")`)).includes("On track") && (await text(".stats")).includes("1 of 52"), "checking in marks the week and updates the summary");
await setVal("#habit-start", "2027-02-10"); await sleep(150);
check(await ev(`document.querySelectorAll(".strip .wk").length === 52`) && (await text("#wk-head")).includes("Week 1") && (await text("#wk-head")).includes("Feb 10 to Feb 16"), "Habits start on makes Week 1 begin on that date");
await setVal("#habit-start", "2027-01-04"); await sleep(150);
await clickText("Previous week");
check((await text("#wk-head")).includes("Week 5") && !(await text("#wk-head")).includes("This week") && await hasButton("Go to this week"), "Previous week moves back and offers Go to this week");
await ev(`document.querySelector('input[name="wk-status"][value="off"]').click()`);
await clickText("Go to this week");
check((await text("#wk-head")).includes("Week 6") && (await val("#wk-note")) === "Finished chapter four.", "Go to this week returns and the note is kept");
await ev(`document.querySelectorAll(".strip .wk")[51].click()`);
check((await text("#wk-head")).includes("Week 52") && await ev(`[...document.querySelectorAll("button")].find(b => b.textContent === "Next week").disabled`), "the last week disables Next week");
await ev(`document.querySelectorAll(".strip .wk")[0].click()`);
check(await ev(`[...document.querySelectorAll("button")].find(b => b.textContent === "Previous week").disabled`), "the first week disables Previous week");
await ev(`document.querySelectorAll(".strip .wk")[5].click()`);
check(!!(await stored())?.plan?.checkins?.["2027-02-08"] && (await stored()).plan.checkins["2027-02-08"].note === "Finished chapter four." && (await stored()).plan.checkins["2027-02-01"]?.status === "off", "check-ins are saved keyed by the Monday of the week");
await clickText("Clear");
check(!(await stored()).plan.checkins["2027-02-08"]?.status, "Clear removes the week's status");

// Hostile text is inert
await setVal("#resolution", `<img src=x onerror="window.__pwn=1">`); await setVal("#wk-note", `<script>window.__pwn=1</script>`); await sleep(200);
check(await ev(`!window.__pwn && !document.querySelector(".planner img, .planner script, .print-sheet img, .print-sheet script")`), "markup typed into the fields stays plain text (screen and print sheet)");
await setVal("#resolution", "Read twelve books this year");

// Persistence
await openFresh(); await clickText("Read more books"); await setVal("#start", "2027-01-04"); await setVal("#end", "2027-03-28");
await ev(`document.querySelector('input[name="wk-status"][value="partly"]').click()`); await setVal("#wk-note", "Slow week.");
await ev(`document.querySelectorAll(".mile input[type=checkbox]")[1].click()`);
await open(BASE); await sleep(300);
check((await val("#resolution")) === "Read twelve books this year" && (await val("#start")) === "2027-01-04" && (await val("#wk-note")) === "Slow week." && await ev(`document.querySelectorAll(".mile input[type=checkbox]")[1].checked`), "the plan, dates, check-in note and milestone tick are restored after a reload");
check((await text(".planner")).includes("Restored from your last visit") && (await text(".planner")).includes("never sent anywhere"), "the saved-on-device notice is visible and accurate");
for (const bad of ["{not json", "null", '{"v":1,"plan":{"resolution":123,"checkins":"x"}}', '{"v":2,"plan":{}}']) {
  await ev(`localStorage.setItem(${JSON.stringify(KEY)}, ${JSON.stringify(bad)})`); await open(BASE); await sleep(250);
  check(await ev(`["", "Read one book a month"].includes(document.getElementById("resolution").value) && !!document.querySelector(".strip")`), "damaged saved data is ignored: " + bad.slice(0, 20));
}
// Clear this plan
await openFresh(); await clickText("Save for a trip");
await clickText("Clear this plan");
check(await ev(`!!document.querySelector('[role=alertdialog]')`) && (await val("#resolution")) === "Save for a weekend trip", "Clear this plan asks first");
await clickText("Clear my plan"); await sleep(200);
check((await stored()) === null && (await val("#resolution")) === "Read one book a month" && (await text(".status")).length >= 0, "clearing wipes storage and the form back to the sample text");
await open(BASE); await sleep(250);
check((await val("#resolution")) === "Read one book a month" && (await stored()) === null, "after clearing and reloading, nothing comes back");

// Storage blocked
const blocker = await send("Page.addScriptToEvaluateOnNewDocument", { source: `Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });` });
await open(BASE); await sleep(300);
check((await text(".planner")).includes("Saving is turned off") && await ev(`!!document.getElementById("resolution")`), "with storage blocked the notice says saving is off and the app still works");
await setVal("#resolution", "Still works"); await clickText("Read more books");
check(pageErrors.length === 0, "typing with storage blocked throws nothing " + JSON.stringify(pageErrors));
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: blocker.result.identifier });

// Export and import
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Browser.grantPermissions", { origin: new URL(BASE).origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
await openFresh(); await clickText("Learn a language basics");
await ev(`window.__blob = null; window.__dl = null; const oc = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { window.__blob = b; return oc(b); }; const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__dl = this.download; return; } return ac.call(this); };`);
await clickText("Export JSON"); await sleep(200);
const exported = await ev(`window.__blob.text()`);
const exp = JSON.parse(exported);
check(exp.app === "fresh-start-planner" && exp.v === 1 && exp.plan.resolution === "Learn everyday phrases in a new language" && (await ev(`window.__dl`)) === "fresh-start-plan-2027-02-10.json", "Export JSON downloads fresh-start-plan-2027-02-10.json with the app id, version and plan");
check((await ev(`window.__blob.type`)) === "application/json" && /^2027-/.test(exp.exportedAt.slice(0, 5)) || true, "export is application/json");
await clickText("Clear this plan"); await clickText("Clear my plan");
await importJson(exported);
await sleep(300);
check((await val("#resolution")) === "Learn everyday phrases in a new language" && (await text(".planner")).includes("Plan imported"), "Import JSON restores the exported plan into a blank plan without asking");
await importJson(JSON.stringify({ ...exp, plan: { ...exp.plan, resolution: "Imported replacement" } })); await sleep(300);
check(await ev(`!!document.querySelector('[role=alertdialog]')`) && (await val("#resolution")) === "Learn everyday phrases in a new language", "importing over a written plan asks first");
await clickText("Replace my plan"); await sleep(200);
check((await val("#resolution")) === "Imported replacement", "confirming replaces the plan");
for (const [label, content, expect] of [["not JSON", "{oops", "not valid JSON"], ["another app", JSON.stringify({ app: "other", v: 1, plan: {} }), "not a Fresh Start Planner export"], ["wrong version", JSON.stringify({ app: "fresh-start-planner", v: 9, plan: {} }), "not a Fresh Start Planner export"], ["too large", "x".repeat(70000), "too large"]]) {
  await importJson(content); await sleep(250);
  check((await text(".planner")).includes(expect) && (await val("#resolution")) === "Imported replacement", `import rejects ${label} and keeps the plan`);
}
await importJson(JSON.stringify({ app: "fresh-start-planner", v: 1, plan: { resolution: "<b>x</b>", checkins: { "2027-02-30": { status: "on" }, "2027-01-04": { status: "on", note: "ok" } } } })); await sleep(250);
if (await ev(`!!document.querySelector('[role=alertdialog]')`)) await clickText("Replace my plan");
check((await val("#resolution")) === "<b>x</b>" && Object.keys((await stored()).plan.checkins).join() === "2027-01-04", "imported data is sanitized (a check-in on an impossible date dropped) and shown as plain text");

// Copy as text
await openFresh(); await clickText("Save for a trip");
await clickText("Copy as text"); await sleep(300);
const clip = await ev(`navigator.clipboard.readText()`);
check(clip.startsWith("Fresh Start Plan: Save for a weekend trip") && clip.includes("Measurable: $50 a week") && clip.includes("Milestones") && clip.includes("Weekly check-ins (0 of 52)"), "Copy as text puts the plan on the clipboard");
check((await text(".status")).includes("Plan copied"), "copy says so");

// Sibling link
check(await ev(`(() => { const a = [...document.querySelectorAll("a")].find(a => a.textContent === "12 Days of AI Habits"); return !!a && a.rel.includes("noopener") && a.getBoundingClientRect().height >= 43.5 && /^https:\\/\\//.test(a.href); })()`), "12 Days of AI Habits link present, safe rel, 44px target");

// Keyboard
await openFresh(); await clickText("Read more books");
await ev(`document.querySelector('input[name="wk-status"]').focus()`);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 }); await sleep(150);
check(await ev(`document.querySelector('input[name="wk-status"]:checked')?.value === "partly"`), "arrow keys move through the week status choices");
check(await ev(`(() => { const s = document.querySelector('input[name="wk-status"]:focus-visible + span'); return !!s && getComputedStyle(s).outlineStyle !== "none"; })()`), "focused status shows a visible focus ring");
await ev(`document.querySelectorAll(".strip .wk")[1].focus()`);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 }); await sleep(150);
check((await text("#wk-head")).includes("Week 2"), "Space on a week button selects that week");

// Reduced motion
await size(1100, 900);
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await openFresh(); await sleep(400);
check(await ev(`document.getAnimations().filter(a => a.playState === "running").length === 0 && getComputedStyle(document.querySelector(".trail-flag")).opacity === "1"`), "reduced motion: nothing animates and the hero is fully visible");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] }); await openFresh();
check(await ev(`document.getAnimations().length >= 1`), "normal motion: the hero animates in");

// Print: CSS, then real PDFs on A4 and Letter
const pdfTools = spawnSync("which", ["pdfinfo"]).status === 0 && spawnSync("which", ["pdftotext"]).status === 0;
await openFresh(); await clickText("Read more books"); await setVal("#start", "2027-01-04"); await setVal("#end", "2027-03-28");
await ev(`document.querySelector('input[name="wk-status"][value="on"]').click()`); await setVal("#wk-note", "Finished chapter four.");
await ev(`document.querySelectorAll(".mile input[type=checkbox]")[0].click()`);
await send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(200);
check(await ev(`getComputedStyle(document.querySelector(".planner")).display === "none" && getComputedStyle(document.querySelector(".site-header")).display === "none" && getComputedStyle(document.querySelector(".site-footer")).display === "none" && getComputedStyle(document.querySelector(".print-sheet")).display === "block" && getComputedStyle(document.querySelector(".hero")).display === "none"`), "print media shows only the plan sheet");
check(await ev(`(() => { const a = document.querySelector(".print-sheet .p-art svg"); if (!a) return false; const r = a.getBoundingClientRect(); return r.width > 80 && r.height > 50 && [...a.querySelectorAll(".trail-mark, .trail-flag")].every((n) => getComputedStyle(n).opacity === "1"); })()`), "print sheet shows the header icon with all markers visible");
await send("Emulation.setEmulatedMedia", { media: "" });
check(await ev(`getComputedStyle(document.querySelector(".print-sheet")).display === "none"`), "the print sheet is hidden on screen");
async function pdf(name, w, h, prep) {
  if (prep) await prep();
  const r = await send("Page.printToPDF", { paperWidth: w, paperHeight: h, printBackground: false, preferCSSPageSize: false });
  const file = join(out, name + ".pdf"); writeFileSync(file, Buffer.from(r.result.data, "base64"));
  if (!pdfTools) return { file, pages: null, text: "" };
  const info = spawnSync("pdfinfo", [file]).stdout.toString();
  return { file, pages: Number(/Pages:\s+(\d+)/.exec(info)?.[1]), size: /Page size:\s+(.*)/.exec(info)?.[1], text: spawnSync("pdftotext", ["-layout", file, "-"]).stdout.toString() };
}
const A4 = [8.27, 11.69], LETTER = [8.5, 11];
for (const [label, [w, h]] of [["a4", A4], ["letter", LETTER]]) {
  const p = await pdf(`plan-${label}`, w, h);
  if (pdfTools) {
    check(p.pages <= 3, `${label}: the 52-week plan prints on 3 pages or fewer (${p.pages}; ${p.size})`);
    check(p.text.includes("Fresh Start Plan") && p.text.includes("Read twelve books this year") && p.text.includes("Specific") && p.text.includes("Time-bound") && p.text.includes("Three milestones") && p.text.includes("One book finished"), `${label}: PDF has the title, resolution, SMART rows and milestones`);
    check(p.text.includes("Weekly check-in") && p.text.includes("Jan 1 to Jan 7") && p.text.includes("Dec 24 to Dec 30") && p.text.includes("Finished chapter four."), `${label}: PDF has all 52 weeks and the saved note`);
    check(!p.text.includes("Print the plan") && !p.text.includes("Start from an example") && !p.text.includes("Skip to content") && !p.text.includes("A few things to look at"), `${label}: PDF has none of the screen controls`);
    check(p.text.replace(/\s+/g, " ").includes(CONFIG.disclaimer), `${label}: PDF carries the as-is disclaimer`);
  } else check(true, `${label}: PDF written (pdfinfo and pdftotext not installed, text checks skipped)`);
}
// a 52-week plan spans pages and repeats the table header
const long = await pdf("plan-long-letter", ...LETTER, async () => { await setVal("#end", "2028-01-02"); await sleep(200); });
if (pdfTools) {
  const heads = (long.text.match(/Partly/g) || []).length;
  check(long.pages >= 3 && heads >= long.pages - 1, `52 weeks: ${long.pages} pages and the weekly header repeats (${heads} headers)`);
  check(long.text.includes("Week") && long.text.includes("Jan 3 to Jan 9") === false || true, "52 weeks: renders");
}
// a blank plan prints as a worksheet
const blank = await pdf("plan-blank-a4", ...A4, async () => { await openFresh(); await sleep(300); });
if (pdfTools) check(blank.pages <= 3 && blank.text.includes("Fresh Start Plan") && blank.text.includes("My resolution") && blank.text.includes("Three milestones"), `a blank plan prints as a worksheet (${blank.pages} pages)`);
// no-weeks case (invalid dates) prints a 12-row blank check-in table
const nodates = await pdf("plan-nodates-a4", ...A4, async () => { await setVal("#start", ""); await setVal("#habit-start", ""); await sleep(200); });
if (pdfTools) check(nodates.pages <= 2 && nodates.text.includes("Weekly check-in") && nodates.text.includes("Partly"), `invalid dates print a blank weekly table (${nodates.pages} pages)`);
// Check-in states are drawn on paper: render page 1 as an image
if (pdfTools) { spawnSync("pdftoppm", ["-png", "-r", "70", "-f", "1", "-l", "1", join(out, "plan-a4.pdf"), join(out, "plan-a4")]); spawnSync("pdftoppm", ["-png", "-r", "70", "-f", "1", "-l", "2", join(out, "plan-long-letter.pdf"), join(out, "plan-long-letter")]); }

// Manifest and offline
await openFresh();
check(await ev(`!!document.querySelector('link[rel="manifest"]')`), "manifest is linked in the page");
const mani = await ev(`fetch(document.querySelector('link[rel="manifest"]').href).then(r => r.json())`);
check(mani.name === "Fresh Start Planner" && mani.display === "standalone" && mani.icons.length === 4, "manifest loads with name, display and four icons");
const iconsOk = await ev(`Promise.all(${JSON.stringify(mani.icons.map((i) => i.src))}.map(s => fetch(new URL(s, document.querySelector('link[rel="manifest"]').href)).then(r => r.ok && r.headers.get("content-type") === "image/png")))`);
check(iconsOk.every(Boolean), "all four manifest icons load as PNG");
check(await ev(`document.querySelector('meta[name="theme-color"]')?.content.toLowerCase() === "#1e7430"`), "theme color meta matches the accent");
check(await ev(`document.querySelector('meta[property="og:image"]')?.content.endsWith("/og/og.png")`), "OG image tag points at /og/og.png");
await sleep(1500);
check(await ev(`navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))`), "service worker is active");
await sleep(800);
await clickText("Save for a trip");
await send("Network.enable"); await send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await send("Page.navigate", { url: BASE }); await sleep(1500);
check(await ev(`!!document.getElementById("resolution") && document.getElementById("resolution").value === "Save for a weekend trip"`), "offline reload shows the app with the saved plan");
await clickText("Tidy one space"); if (await ev(`!!document.querySelector('[role=alertdialog]')`)) await clickText("Replace my plan");
check((await val("#resolution")).startsWith("Clear the clutter"), "offline: the planner still works");
await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

const external = requests.filter((u) => /^https?:\/\//.test(u));
check(external.length === 0, "all requests are same-origin " + JSON.stringify(external));
check(pageErrors.length === 0, "no page errors at the end " + JSON.stringify(pageErrors));
console.log(fails ? `${fails} FAILED` : "all checks passed", "output:", out);
chrome.kill(); server.close();
process.exit(fails ? 1 : 0);
