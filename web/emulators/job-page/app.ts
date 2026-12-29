/** LynkJobs in the open (build section 8B): lynkomni.com/jobs in anybody's browser, without an account, on a phone, a tablet or a computer.
 *  Every rule is ts/src/jobsopen.ts', every screen ts/src/jobspage.ts'; this page holds the sample, the address and the report form. The
 *  job's facts for search engines are written into the page's head from the same job. Without internet what was saved last stays readable. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, appShortFooter, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { sampleRate } from "../../../ts/src/samplefx.js";
import { jobSample } from "../../../ts/src/jobsample.js";
import type { JbSample } from "../../../ts/src/jobsample.js";
import { jobsPageAct, jobsPageHtml, jobsPageInput, newJpState } from "../../../ts/src/jobspage.js";
import type { JpLook } from "../../../ts/src/jobspage.js";
import { joPage, joPosting, joScript } from "../../../ts/src/jobsopen.js";
import { ReportHost } from "../../../ts/src/reportform.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";

declare const DATA: Build & { jobsShareBp: number };
type Body = "phone" | "tablet" | "computer";
/** Each device with its drawn width, held upright and sideways, and the shape the shared layout rules choose from. */
const BODY = {
  phone: { width: 400, sideways: 800, shape: { interface: "phone.touch", width: 390, height: 844 } },
  tablet: { width: 760, sideways: 1060, shape: { interface: "tablet.touch", width: 800, height: 1280 } },
  computer: { width: 1160, sideways: 1160, shape: { interface: "computer.pointer", width: 1440, height: 900 } },
} as const;
/** The review states: every page on the phone, then the two pages on the wider screens. */
const STAGES: readonly [string, Body][] = [...["job", "jobs", "nothing_found", "went_on", "work_abroad", "from_home", "report", "paused", "ended", "none", "offline"].map((k): [string, Body] => [k, "phone"]), ["tablet_job", "tablet"], ["tablet_jobs", "tablet"], ["computer_job", "computer"], ["computer_jobs", "computer"]];
const S: PanelState & { body: Body; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", body: "phone", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait(), NOW = (): number => Math.floor(Date.now() / 1000);

/** US cents as whole minor units of the country's money, from the one sample table; the sample stays in US dollars where it has no rate. */
const digits = (cur: string): number => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
function amounts(): { currency: string; amt: (cents: number) => number } {
  const cur = C.pack().currency, r = cur === "USD" ? null : sampleRate("USD", cur, digits); if (!r) return { currency: "USD", amt: (c) => c };
  return { currency: cur, amt: (c) => { const n = Math.floor((c * r[0] * 2 + r[1]) / (r[1] * 2)), step = 10 ** Math.max(0, String(n).length - 2); return Math.max(1, Math.floor((n + step / 2) / step) * step); } };
}
let X: JbSample;
const ST = newJpState();   // one state for the page's whole life: the trail puts its places back into it
function sample(): void { const a = amounts(); X = jobSample({ now: NOW, country: C.pack().code, other: DATA.packOrder.find((c) => c !== C.pack().code && !DATA.packs[c]?.sample) ?? "", currency: a.currency, lang: W.htmlLang(), amt: a.amt, shareBp: DATA.jobsShareBp, spot: { lat: 1_000_000, lon: 1_000_000 } }); }
const names = (type: "region" | "language", c: string): string => { try { return new Intl.DisplayNames([W.htmlLang()], { type }).of(c) ?? c; } catch { return c; } };
const REPORT = new ReportHost({ look: () => ({ t, esc, lang: W.htmlLang(), when: (m) => C.date(m * 60_000) }), account: () => "", online: () => S.online, mint: () => Math.random().toString(36).slice(2, 10).toUpperCase(), redraw: () => draw(), sent: () => undefined });
const look = (): JpLook => ({ t, esc, lang: W.htmlLang(), online: S.online, money: (m, cur) => C.money(m, cur), num: (n) => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(n),
  date: (d) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T12:00:00Z`)), when: (s) => new Intl.DateTimeFormat(C.locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: C.pack().tz }).format(s * 1000),
  country: (c) => (DATA.packs[c]?.sample ? t("sample_country") : names("region", c)), language: (c) => names("language", c), report: (id) => (REPORT.isOpen(id) ? REPORT.html(false) : ""), address: place() });

/** Back and Forward (NAVIGATION UPDATE 102): the list is a place and so is each job. A job's own address comes with its public id. */
const where = (): { id: string; path: string; step?: string } => ({ id: ST.open ? "job" : "jobs", path: "/jobs", ...(ST.open ? { step: ST.open } : {}) });
let TRAIL: ScreenTrail<Partial<typeof ST>> | null = null;
const place = (): string => { const w = where(); return `lynkomni.com${w.path}${w.step ? `?step=${w.step}` : ""}`; };
let WAS = "";
function draw(): void {
  const el = $("#screen"), turned = S.turn ?? "upright", b = BODY[S.body], top = el.querySelector(".jscroll")?.scrollTop ?? 0, at = place();
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = $("#body"); body.className = `jbody ${S.body}`; body.setAttribute("data-turn", S.body === "computer" ? "upright" : turned);
  applyLayout(el, layoutFor(DEVICES, S.body === "computer" ? b.shape : turnedShape(turned, b.shape)));
  el.innerHTML = `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(place())}</span></div><div class="jscroll"><div class="jpage"><header class="jhead">${brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96)}<p class="jo-note">${esc(t("jo_sample"))}</p></header><div data-wait-area data-shape="list">${jobsPageHtml(look(), X, ST)}</div>${appShortFooter(C)}</div></div>`;
  const a = document.getElementById("address"); if (a) a.textContent = place();
  const again = el.querySelector(".jscroll"); if (again) again.scrollTop = at === WAS ? top : 0; WAS = at;   // a new page starts at its top, and so does what was just said
  engines(); wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
/** What search engines and other job sites read, from the same job; nothing while the page shows no open job. */
function engines(): void {
  document.getElementById("jobFacts")?.remove(); const x = ST.open ? joPosting(joPage(X.H, X.S, ST.open), digits) : null; if (!x) return;
  const el = document.createElement("script"); el.type = "application/ld+json"; el.id = "jobFacts"; el.textContent = joScript(x); document.head.append(el);
}
const width = (): number => (S.turn === "sideways" ? BODY[S.body].sideways : BODY[S.body].width);
function refit(): void { $("#rig").dataset["width"] = String(width()); fitToWidth($("#rig"), width()); }
let NOWSTAGE = "job";
function stage(k: string): void {
  const body = STAGES.find((x) => x[0] === k)?.[1] ?? "phone", v = k.replace(/^(tablet|computer)_/, ""), job = (title: string): string => X.H.jobs.find((j) => j.title.startsWith(title))?.id ?? ""; NOWSTAGE = k; S.body = body; S.online = k !== "offline"; REPORT.close(); sample();
  const j = X.H.job(job("Baker"))!; if (v === "paused") j.state = "paused"; if (v === "ended") j.state = "filled";
  Object.assign(ST, newJpState(v === "jobs" || v === "nothing_found" ? "" : v === "none" ? "j0" : v === "work_abroad" ? job("Hotel cook") : v === "from_home" ? job("Customer") : j.id)); if (v === "nothing_found") ST.q = "astronaut"; if (v === "went_on") ST.went = true; if (v === "report") report(j.id);
  panel(); draw(); refit();
}
function report(id: string): void { const j = X.H.job(id); if (j) REPORT.start({ kind: "job", ref: j.id, label: j.title, owner: j.org, lang: "en" }); }
function act(a: string): void {
  if (REPORT.act(a)) { draw(); return; }
  if (a.startsWith("jp:report:")) { report(a.slice(10)); draw(); return; }
  if (a === "jp:list" && ST.open && TRAIL?.canBack()) { TRAIL.back(); return; }
  if (jobsPageAct(X, ST, a)) draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events")); stateButtons($("#stateButtons"), STAGES.map((x) => x[0]), stage);
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; sample(); ST.open = X.H.jobs[0]?.id ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  const typed = (e: Event): void => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (k.startsWith("jp:") && jobsPageInput(ST, k, i.value, i.checked) && e.type === "change") draw(); };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && i.dataset?.["in"] === "jp:q") { e.preventDefault(); ST.q = i.value; draw(); } });
  $("#panel").addEventListener("change", (e) => { const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) stage(NOWSTAGE); draw(); refit(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  refit(); window.addEventListener("resize", refit);
}
main();
TRAIL = deviceTrail(HISTORY_RULES, { where, state: ST, keys: ["open"], draw: () => draw(), scroll: () => document.querySelector<HTMLElement>("#screen .jscroll"), device: "phone" });
TRAIL.seen();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard on the phone and the tablet; a computer types with its own keys. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => S.body !== "computer");
