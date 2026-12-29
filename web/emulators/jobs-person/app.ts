/** LynkJobs on a person's own phone (build section 8B): account.lynkomni.com/jobs. Find a job, see in words why it fits, apply,
 *  follow every application, take shifts and freelance work, keep the work passport and choose who may find you. Every rule is the
 *  engines' own (jobslive.ts, jobseek.ts, jobwork.ts), every screen the shared view's (ts/src/jobsme.ts); this page only holds the
 *  sample. Offline, an application waits on the phone as queued and goes when the internet is back. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { sampleRate } from "../../../ts/src/samplefx.js";
import { jobSample, jobSampleMore, jobSampleOffer, JB_ME } from "../../../ts/src/jobsample.js";
import { JvRooms } from "../../../ts/src/jobsvideo.js";
import type { JbSample } from "../../../ts/src/jobsample.js";
import { jobsMeAct, jobsMeHtml, jobsMeInput, jobsMeOnline, newJmState } from "../../../ts/src/jobsme.js";
import type { JmLook } from "../../../ts/src/jobsme.js";
import { mwCountry, mwLand, mwTown } from "../../../ts/src/mapworld.js";
import { JobMap } from "../../../ts/src/jobsmap.js";
import { jobCalendar, jobCalendarKeep, jobWay } from "../../../ts/src/jobsway.js";
import type { JyTime } from "../../../ts/src/jobsway.js";
import type { JbJob } from "../../../ts/src/jobslive.js";
import { jfLook } from "../../../ts/src/jobsfind.js";
import { JobPics } from "../../../ts/src/jobspics.js";
import type { JqLearn } from "../../../ts/src/jobsmore.js";
import { jcChoose } from "../../../ts/src/jobscv.js";
import { deliverOutput } from "../../../ts/src/outputs.js";
import { ckParseAmount } from "../../../ts/src/checkout.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { ReportHost } from "../../../ts/src/reportform.js";

declare const DATA: Build & { jobsShareBp: number };
const STAGES = ["find", "find_choices", "jobs_map", "job_open", "apply_more", "practice", "business", "apply_missing", "work_abroad", "applications", "interview_time", "ask_times", "interview_set", "interview_video", "agency", "offer", "ask_offer", "offer_letter", "not_chosen", "work", "services", "own_service", "order", "work_hours", "bill_extra", "show_work", "passport", "profile", "work_school", "reference", "profile_help", "no_profile", "waits_offline"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "find", ticks: 0 };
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
let X: JbSample & { V: JvRooms }, CUR = "USD";
/** The offer letters signed on this sample page. */
const SIGNED = new Set<string>(), BILLED = new Set<string>();
const HOME = { lat: -1_301_250, lon: 36_830_680 };
const ST = newJmState(JB_ME);   // one state for the page's whole life: the trail puts its places back into it
/** Real streets of LynkMap's sample city around the sample home. The way to a job is worked out once for each job. */
const WAYS = new Map<string, JyTime[]>();
const ways = (j: JbJob): JyTime[] => { const me = X.S.profile(JB_ME)?.spot; if (!me || !j.spot || j.where === "remote") return []; const k = `${j.id}/${me.lat}/${me.lon}`, had = WAYS.get(k); if (had) return had; const l = jobWay(mwLand().city().net, me, j.spot, NOW()); WAYS.set(k, l); return l; };
const MAP = new JobMap({ t: (k, v) => t(k, v), look: () => look(), H: () => X.H, S: () => X.S, person: JB_ME, ways, now: () => ({ find: jfLook(look(), X, ST), only: ST.only, open: ST.open, way: ST.way }) });
function sample(): void { const a = amounts(); const s = jobSample({ now: NOW, country: C.pack().code, other: DATA.packOrder.find((c) => c !== C.pack().code && !DATA.packs[c]?.sample) ?? "", currency: a.currency, lang: W.htmlLang(), amt: a.amt, shareBp: DATA.jobsShareBp, spot: HOME }); X = { ...s, V: new JvRooms(s.H, () => true) }; jobSampleMore(X, a); CUR = a.currency; }
/** The pictures a person adds to the work they show; on this page they stay on the page. */
const PICS = new JobPics((k, v) => t(k, v), esc, (piece, pic) => { X.S.showPic(JB_ME, piece, pic, true); ST.fr = {}; ST.note = { ok: true, key: "jf_saved" }; }, () => draw());
/** LynkAcademy's sample courses and tests for a skill, and accounts a person can name; made up like the rest of this page. */
const LEARN: Record<string, JqLearn[]> = { "Food safety": [{ id: "fs1", kind: "course", title: "Food safety, level 2", by: "Riverside School", price: null, hours: 6 }, { id: "fs2", kind: "test", title: "Food safety test", by: "Riverside School", price: null, hours: 1 }], Till: [{ id: "ti1", kind: "test", title: "Working the till", by: "Town College", price: null, hours: 1 }], Typing: [{ id: "ty1", kind: "course", title: "Typing with ten fingers", by: "Town College", price: null, hours: 8 }] };
const PEOPLE: Record<string, string> = { "bo.lind": "Bo Lind", "lina.m": "Lina M." };
const names = (type: "region" | "language", c: string): string => { try { return new Intl.DisplayNames([W.htmlLang()], { type }).of(c) ?? c; } catch { return c; } };
const ahead = (): number => { const d = new Date(), at = (z: string): number => Date.parse(`${d.toLocaleString("sv", { timeZone: z }).replace(" ", "T")}Z`); return Math.round((at(C.pack().tz) - at("UTC")) / 1000); };
const REPORT = new ReportHost({ look: () => ({ t, esc, lang: W.htmlLang(), when: (m) => C.date(m * 60_000) }), account: () => JB_ME, online: () => S.online, mint: () => Math.random().toString(36).slice(2, 10).toUpperCase(), redraw: () => draw(), sent: () => undefined });
const look = (): JmLook => ({ t, esc, lang: W.htmlLang(), online: S.online, money: (m, cur) => C.money(m, cur), date: (d) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T12:00:00Z`)),
  when: (s) => new Intl.DateTimeFormat(C.locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: C.pack().tz }).format(s * 1000), km: (m) => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer", maximumFractionDigits: 1 }).format(m / 1000), num: (n) => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 1 }).format(n),
  chip: (s) => chip(s), country: (c) => (DATA.packs[c]?.sample ? t("sample_country") : names("region", c)), language: (c) => names("language", c), ahead: ahead(), here: C.pack().code, dir: $("#screen").getAttribute("dir") === "rtl" ? "rtl" : "ltr", out: (d, kind) => deliverOutput(d, kind), countries: DATA.packOrder.filter((c) => !DATA.packs[c]?.sample), place: (town) => { const at = mwTown(town); return at ? { lat: at[0], lon: at[1] } : null; }, learn: (s) => LEARN[s] ?? [], who: (h) => (PEOPLE[h] ? { id: h === "bo.lind" ? "bo" : "lina", name: PEOPLE[h]! } : null), langs: [...new Set(["en", ...Object.keys(DATA.i18n)])].filter((x) => x !== "sr-Latn"),
  share: DATA.jobsShareBp, pic: (i) => PICS.of(i), picBox: (piece) => PICS.box(piece), picNote: (i) => PICS.note(i), invoice: { has: (w, i) => BILLED.has(`${w}:${i}`), put: (w, i) => { BILLED.add(`${w}:${i}`); return { ok: true }; } },
  currency: CUR, amount: (s, cur) => ckParseAmount(s, digits(cur)), whole: (s) => ckParseAmount(s, 0), typed: (m, cur) => { const d = digits(cur), s = String(m).padStart(d + 1, "0"); return d ? `${s.slice(0, -d)}${/^0+$/.test(s.slice(-d)) ? "" : `.${s.slice(-d)}`}` : s; },
  way: ways, map: { any: () => MAP.any(), list: () => MAP.list.html(), way: () => MAP.one.html() },
  calendar: (i) => { const m = X.H.meets.find((y) => y.id === i), j = m && X.H.job(X.H.app(m.app)!.job); if (m && j && m.picked !== null) jobCalendarKeep(jobCalendar({ ref: `interview-${i}`, title: `${j.title}, ${X.H.org(j.org)!.name}`, ...m.times[m.picked]! }, NOW())); },
  letter: { state: (o) => (SIGNED.has(o) ? "signed" : "waits"), sign: (o) => { SIGNED.add(o); return { ok: true }; } }, report: (id) => REPORT.isOpen(id) ? REPORT.html(false) : "" });

const TAB = { find: "", apps: "/applications", work: "/work", passport: "/passport", me: "/profile" } as const;
/** Back and Forward (NAVIGATION UPDATE 102): each part of the page is a place, and so is an open job. */
const where = (): { id: string; path: string; step?: string } => (ST.open ? { id: "job", path: `/jobs${TAB[ST.tab]}`, step: ST.open } : ST.biz ? { id: "business", path: `/jobs${TAB[ST.tab]}`, step: ST.biz } : { id: ST.tab, path: `/jobs${TAB[ST.tab]}` });
let TRAIL: ScreenTrail<Partial<typeof ST>> | null = null;
const place = (): string => { const w = where(); return `account.lynkomni.com${w.path}${w.step ? `?step=${w.step}` : ""}`; };
function page(): string {
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(place())}</span></div><div class="tbody"><div class="thead">${brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96)}</div><h1>${esc(t("jo_title"))}</h1><p class="note">${esc(t("jo_sample"))}</p>
    <div class="twait" data-wait-area data-shape="list">${jobsMeHtml(look(), X, ST)}</div>${appShortFooter(C)}</div>`;
}
let WAS = "";
function draw(): void {
  if (S.online) jobsMeOnline(X, ST);
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0, at = place();
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = at;
  const again = el.querySelector(".tbody"); if (again) again.scrollTop = at === WAS && !ST.note ? top : 0; WAS = at;   // a new page starts at its top, and so does what was just said
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
function act(a: string): void {
  if (REPORT.act(a)) { draw(); return; }
  if (a.startsWith("jo:report:")) { const j = X.H.job(a.slice(10)); if (j) REPORT.start({ kind: "job", ref: j.id, label: j.title, owner: j.org, lang: "en" }); draw(); return; }
  if (a === "jo:back" && (ST.open || ST.biz) && TRAIL?.canBack()) { TRAIL.back(); return; }
  if (a.startsWith("jo:spot:")) (ST.open ? MAP.one : MAP.list).pressed(a.slice(8).split("+"));
  if (PICS.act(a)) return;
  if (jobsMeAct(look(), X, ST, a)) draw();
}
function stage(k: Stage): void {
  S.stage = k; S.online = k !== "waits_offline"; REPORT.close(); SIGNED.clear(); BILLED.clear(); PICS.clear(); sample(); Object.assign(ST, newJmState(JB_ME)); const job = (title: string): string => X.H.jobs.find((j) => j.title.startsWith(title))?.id ?? "", L = look();
  if (k === "jobs_map") ST.map = true; if (k === "find_choices") { ST.f = { open: "1", sort: "pay", within: "25", checked: "1" }; } if (k === "business") ST.biz = "umu"; if (k === "job_open") ST.open = job("Baker"); if (k === "apply_missing") { ST.open = job("Baker"); jobsMeAct(L, X, ST, "jo:apply"); } if (k === "work_abroad") ST.open = job("Hotel cook");
  if (k === "applications" || k === "not_chosen" || k === "interview_time" || k === "interview_set" || k === "offer" || k === "offer_letter") ST.tab = "apps"; if (k === "interview_time" || k === "interview_set") ST.open = job("Shop"); if (k === "interview_set") { const m = X.H.meets.find((y) => !y.off && X.H.app(y.app)!.person === JB_ME); if (m) X.H.pick(JB_ME, m.id, 0); } if (k === "not_chosen") ST.open = job("Van");
  if (k === "interview_video") { ST.tab = "apps"; ST.open = job("Shop"); const m = X.H.meets.find((y) => !y.off && X.H.app(y.app)!.person === JB_ME); if (m) { X.H.pick(JB_ME, m.id, 0); m.how = "video"; m.place = ""; m.times[0] = { from: NOW() + 300, to: NOW() + 3000 }; X.V.room(m.id)?.enter("eve", "eve", NOW()); } } if (k === "agency") { ST.open = job("Baker"); jobsMeAct(L, X, ST, "jo:agyes:harbor"); ST.note = null; }
  if (k === "offer" || k === "offer_letter" || k === "ask_offer") { jobSampleOffer(X, X.H.job(job("Shop"))!.pay.max); ST.open = job("Shop"); } if (k === "ask_offer") { ST.tab = "apps"; jobsMeAct(L, X, ST, `jo:askform:offer:${X.H.offers.at(-1)?.id ?? ""}`); } if (k === "offer_letter") jobsMeAct(L, X, ST, `jo:letter:${X.H.offers.at(-1)?.id ?? ""}`);
  if (k === "apply_more") { ST.open = job("Baker"); ST.answers = { "~letter": "I live ten minutes away and like early mornings." }; ST.cv = { name: "Amina K CV.pdf", size: 84_000, ref: "sample" }; }
  if (k === "ask_times") { ST.tab = "apps"; ST.open = job("Shop"); jobsMeAct(L, X, ST, `jo:askform:times:${X.H.meets.find((y) => !y.off && X.H.app(y.app)!.person === JB_ME)?.id ?? ""}`); }
  if (k === "practice") { ST.open = job("Baker"); ST.more = "practice"; } if (k === "reference") { ST.tab = "me"; ST.more = "ref"; } if (k === "work_school") { ST.tab = "me"; ST.more = "past"; } if (k === "work") ST.tab = "work"; if (k === "passport") ST.tab = "passport"; if (k === "profile" || k === "profile_help") ST.tab = "me"; if (k === "profile_help") ST.more = "note"; if (k === "no_profile") { X.S.forget(JB_ME); ST.tab = "me"; }
  if (["services", "own_service", "order", "work_hours", "bill_extra"].includes(k)) { ST.tab = "work"; const of = (id: string): string => X.W.services.find((y) => y.worker === id)?.id ?? "", deal = (what: string): string => X.W.works.find((y) => y.terms.what.startsWith(what))?.id ?? ""; if (k === "own_service") ST.fr = { open: `service:${of(JB_ME)}` }; if (k === "order") ST.fr = { open: `order:${of("noor")}:1` }; if (k === "services") { ST.fr = { find: "food" }; } if (k === "work_hours") ST.fr = { [`time:${deal("Help")}:0`]: "3:30" }; if (k === "bill_extra") { const id = deal("Ten recipes"), w = X.W.works.find((y) => y.id === id)!; w.client = JB_ME; w.worker = "noor"; ST.fr = { open: `extra:${id}` }; } }
  if (k === "show_work") { ST.tab = "me"; ST.fr = { open: "show:" }; }
  if (k === "waits_offline") { ST.open = job("Baker"); ST.answers = { early: "yes", years: "3" }; jobsMeAct(L, X, ST, "jo:apply"); }
  panel(); draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "find"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; mwCountry(() => (C.pack().sample ? "" : C.pack().code)); sample(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  const typed = (e: Event): void => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (/^(jo|fr):/.test(k) && jobsMeInput(ST, k, i.value, i.checked) && e.type === "change") draw(); };
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement, p = i.dataset?.["file"]?.startsWith("jpic:") ? i.files?.[0] : undefined; if (p) { PICS.choose(i.dataset["file"]!, p); i.value = ""; } });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement, f = i.dataset?.["file"] === "jo:cv" ? i.files?.[0] : undefined; if (f) void f.slice(0, 8).arrayBuffer().then((b) => { jcChoose(ST, { name: f.name, size: f.size, ref: "chosen" }, new Uint8Array(b)); draw(); }); });
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && i.dataset?.["in"] === "jo:q") { e.preventDefault(); ST.q = i.value; draw(); } });
  document.addEventListener("submit", (e) => { e.preventDefault(); });
  $("#panel").addEventListener("change", (e) => { const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) stage(S.stage); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
TRAIL = deviceTrail(HISTORY_RULES, { where, state: ST, keys: ["open", "biz", "tab"], draw: () => draw(), scroll: () => document.querySelector<HTMLElement>("#screen .tbody"), device: "phone" });
TRAIL.seen();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard: typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
