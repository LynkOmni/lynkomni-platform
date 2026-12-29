/** LynkJobs for a business that hires (build section 8B): app.lynkomni.com/jobs, on a phone, a tablet or a computer. Every rule is the
 *  engines' own (jobslive.ts, jobseek.ts, jobwork.ts), every screen the shared view's (ts/src/jobsdesk.ts); this page only holds the
 *  sample and who is signed in. Without internet everything can be read and nothing that others see is changed. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { sendMarks, wireSends } from "../../../ts/src/sendcheck.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { sampleRate } from "../../../ts/src/samplefx.js";
import { ckParseAmount } from "../../../ts/src/checkout.js";
import { jcLine } from "../../../ts/src/jobsgave.js";
import { deliverOutput } from "../../../ts/src/outputs.js";
import type { OutputKind } from "../../../ts/src/outputs.js";
import type { JbPlan } from "../../../ts/src/jobslive.js";
import { JT_AGENCY, JT_ORG, JT_TEAM, jobsTeam } from "../../../ts/src/jobsteam.js";
import type { JtSample } from "../../../ts/src/jobsteam.js";
import { jobsDeskAct, jobsDeskDoc, jobsDeskHtml, jobsDeskInput, newJdState } from "../../../ts/src/jobsdesk.js";
import type { JdLook, JdState } from "../../../ts/src/jobsdesk.js";
import type { JlDoor, JlDoors, JlState } from "../../../ts/src/jobslinks.js";
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";

declare const DATA: Build & { jobsShareBp: number; jobsPlan: JbPlan };
type Body = "phone" | "tablet" | "computer";
/** Each device with its drawn width, held upright and sideways, and the shape the shared layout rules choose from. */
const BODY = {
  phone: { width: 400, sideways: 800, shape: { interface: "phone.touch", width: 390, height: 844 } },
  tablet: { width: 760, sideways: 1060, shape: { interface: "tablet.touch", width: 800, height: 1280 } },
  computer: { width: 1160, sideways: 1160, shape: { interface: "computer.pointer", width: 1440, height: 900 } },
} as const;
type Who = keyof typeof JT_TEAM;
type Put = (st: JdState, x: JtSample) => void;
const app = (x: JtSample, who: string): string => x.H.apps.find((a) => a.person.startsWith(who))?.id ?? "";
const go = (act: string): Put => (st, x) => { jobsDeskAct(look(), x, st, act); };
const VIEWS: Record<string, [Who, Put]> = {
  jobs: ["owner", () => undefined], job: ["recruiter", (st, x) => { st.open = x.baker; }], job_draft: ["owner", (st, x) => { st.open = x.draft; }], job_change: ["owner", (st, x) => { st.open = x.baker; st.more = "change"; }], job_links: ["owner", (st, x) => { st.open = x.shop; go(`jd:l:ad:${x.shop}`)(st, x); }], names_hidden: ["recruiter", (st, x) => { st.open = x.shop; }],
  new_job: ["recruiter", go("jd:new")], new_job_help: ["recruiter", (st, x) => { go("jd:new")(st, x); Object.assign(st.f, { title: "Baker", words_job: "You bake bread.", where: "on_site", town: "Riverside", per: "month", min: "400", max: "900", hours: "36", must: "Baking, Food safety", nice: "Till" }); go("jd:help")(st, x); }], new_job_wrong: ["recruiter", (st, x) => { go("jd:new")(st, x); go("jd:ask_in")(st, x); Object.assign(st.f, { title: "Baker", words_job: "Call 0788 000 000", kind: "full_time", where: "on_site", per: "month", min: "900", max: "100" }); go("jd:save")(st, x); }],
  many_answers: ["recruiter", (st, x) => { st.open = x.baker; st.pick = [app(x, "Tomas"), app(x, "Sana")]; }], application: ["recruiter", (st, x) => { st.app = app(x, "Tomas"); }], say_no: ["recruiter", (st, x) => { st.app = app(x, "Grace"); st.more = "no"; }], second_look: ["owner", (st, x) => { st.app = app(x, "Kofi"); }],
  interview_plan: ["recruiter", (st, x) => { st.app = app(x, "Lena"); st.more = "times"; }], offer_waits: ["owner", (st, x) => { st.app = app(x, "Omar"); }], offer_asks: ["recruiter", (st, x) => { const o = x.H.offers.at(-1)!, a = x.H.app(o.app)!, j = x.H.job(a.job)!; x.H.approveOffer("bo", o.id); x.H.askOffer(a.person, o.id, j.pay.max, null, "I pay for the bus every day."); st.app = a.id; }], cv_and_words: ["recruiter", (st, x) => { st.app = app(x, "Nadia"); }], hired: ["owner", (st, x) => { st.app = app(x, "Mira"); }],
  people: ["manager", (st) => { st.tab = "people"; }], jobs_found: ["owner", (st) => { st.find = { jobs: "", state: "open", sort: "people" }; st.fr["open"] = "from"; }], people_found: ["recruiter", (st) => { st.tab = "people"; st.find = { people: "baking", psort: "name" }; }], person_put_in: ["recruiter", (st, x) => { st.open = x.H.jobs.find((j) => j.access.length)!.id; st.fr["open"] = "hand"; }], questions: ["recruiter", (st, x) => { st.open = x.shop; st.fr["open"] = "iq"; }], friend_link: ["recruiter", (st, x) => { st.open = x.shop; go(`ht:friend:${x.shop}`)(st, x); }],
  notes: ["recruiter", (st, x) => { st.app = app(x, "Nadia"); st.fr["open"] = "note"; }], labels: ["recruiter", (st, x) => { st.app = app(x, "Lena"); st.fr["open"] = "lab"; }], from_counter: ["recruiter", (st, x) => { st.app = x.H.apps.find((a) => a.person.startsWith("hand:"))!.id; }], by_video: ["manager", (st, x) => { const m = x.H.meets.find((y) => y.how === "video")!; st.app = m.app; }], team: ["owner", (st) => { st.tab = "team"; st.fr["open"] = "msg:"; }], agency: ["agent", (st) => { st.tab = "agency"; st.fr["open"] = "put:0"; }], interviews: ["manager", (st) => { st.tab = "meets"; }], interviewer: ["interviewer", (st) => { st.tab = "meets"; }], interviewer_ready: ["interviewer", (st, x) => { st.tab = "meets"; const m = x.H.meets.find((y) => !y.off && y.panel.includes(st.who) && x.H.app(y.app)!.stage === "interview" && x.H.score(y.app) === null); if (m) st.more = `prep:${m.id}`; }],
  work: ["owner", (st) => { st.tab = "work"; }], shift_new: ["manager", (st, x) => { st.tab = "work"; go("jd:form:shift")(st, x); }], search: ["recruiter", (st) => { st.tab = "search"; }], figures: ["manager", (st) => { st.tab = "figures"; }], figures_job: ["manager", (st, x) => { st.tab = "figures"; st.f["figjob"] = x.baker; }],
  not_checked: ["owner", () => undefined], offline: ["recruiter", (st, x) => { st.open = x.baker; }],
};
/** The review states: every page on the phone, then the pages that change most on the wider screens. */
const STAGES: readonly [string, Body][] = [...Object.keys(VIEWS).map((k): [string, Body] => [k, "phone"]), ["tablet_job", "tablet"], ["tablet_application", "tablet"], ["computer_jobs", "computer"], ["computer_job", "computer"], ["computer_application", "computer"], ["computer_new_job", "computer"], ["computer_work", "computer"], ["computer_figures", "computer"], ["computer_people", "computer"], ["computer_team", "computer"], ["tablet_by_video", "tablet"]];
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
/** The sample business has LynkFiles, LynkCheck, LynkHR and LynkAds beside LynkJobs; no partner for other job sites is signed yet. */
function doors(x: JtSample): JlDoors {
  const door = (after: JlState, first: Record<string, JlState> = {}): JlDoor => { const at = new Map(Object.entries(first)); return { state: (i) => at.get(i) ?? "none", go: (i) => { at.set(i, after); return { ok: true }; } }; };
  const mira = x.H.apps.find((a) => a.person === "Mira T.")!, o = x.H.offers.find((y) => y.app === mira.id)!; return { letter: door("waits", { [o.id]: "yes" }), check: door("waits", { [mira.id]: "yes" }), hr: door("yes"), sites: { state: () => "soon", go: () => ({ ok: true }) }, ad: door("yes") };
}
let X: JtSample & { D?: JlDoors }, MONEY = { currency: "USD" };
const ST = newJdState(JT_TEAM.owner, JT_ORG);   // one state for the page's whole life: the trail puts its places back into it
function sample(checked = true): void { const a = amounts(); MONEY = a; X = jobsTeam({ now: NOW, country: C.pack().code, other: DATA.packOrder.find((c) => c !== C.pack().code && !DATA.packs[c]?.sample) ?? "", currency: a.currency, lang: W.htmlLang(), amt: a.amt, shareBp: DATA.jobsShareBp, plan: DATA.jobsPlan, checked }); X.D = doors(X); }
const names = (type: "region" | "language", c: string): string => { try { return new Intl.DisplayNames([W.htmlLang()], { type }).of(c) ?? c; } catch { return c; } };
/** Seconds the place is ahead of UTC at a moment. */
const ahead = (sec: number): number => { const p = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: C.pack().tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(sec * 1000).map((x) => [x.type, x.value])); return Date.parse(`${p["year"]}-${p["month"]}-${p["day"]}T${p["hour"]}:${p["minute"]}:00Z`) / 1000 - Math.floor(sec / 60) * 60; };
const DESK_LANGS = [...new Set(["en", ...Object.keys(DATA.i18n)])].filter((x) => x !== "sr-Latn");
const look = (): JdLook => ({ t, esc, lang: W.htmlLang(), dir: $("#screen").getAttribute("dir") === "rtl" ? "rtl" : "ltr", online: S.online, jobAddress: (job, code) => `lynkomni.com/jobs?step=${job}&from=${code}`, currency: MONEY.currency, share: DATA.jobsShareBp, out: (d, kind) => deliverOutput(d, kind), money: (m, cur) => C.money(m, cur), num: (n) => new Intl.NumberFormat(C.locale(), { maximumFractionDigits: 2 }).format(n),
  date: (d) => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T12:00:00Z`)), when: (s) => new Intl.DateTimeFormat(C.locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: C.pack().tz }).format(s * 1000),
  country: (c) => (DATA.packs[c]?.sample ? t("sample_country") : names("region", c)), language: (c) => names("language", c), langs: DESK_LANGS.map((id) => ({ id, label: names("language", id) })),
  open: (f, g) => deliverOutput({ title: g.name ?? "", about: [f.name], sections: [{ heading: t("jd_past_got"), lines: (g.past ?? []).map((x) => jcLine(look(), x)) }], lang: W.htmlLang(), dir: "ltr", file: f.name.replace(/\.\w+$/, "") }, "docx"),   // the sample's file, made here; a real one comes from LynkFiles
  amount: (s, cur) => ckParseAmount(s, digits(cur)), whole: (s) => ckParseAmount(s, 0), typed: (m, cur) => { const d = digits(cur), s = String(m).padStart(d + 1, "0"); return d ? `${s.slice(0, -d)}${/^0+$/.test(s.slice(-d)) ? "" : `.${s.slice(-d)}`}` : s; },
  sec: (day, time) => { const utc = Date.parse(`${day}T${time}:00Z`) / 1000; if (Number.isNaN(utc)) return null; const first = utc - ahead(utc); return utc - ahead(first); }, hm: (s) => new Date((s + ahead(s)) * 1000).toISOString().slice(11, 16) });

/** Back and Forward (NAVIGATION UPDATE 102): each part, job and application is a place. */
const where = (): { id: string; path: string; step?: string } => { const step = ST.form ? `${ST.form}-form` : ST.app || ST.open || (ST.tab === "jobs" ? "" : ST.tab); return { id: ST.form || (ST.app ? "app" : ST.open ? "job" : ST.tab), path: "/jobs", ...(step ? { step } : {}) }; };
let TRAIL: ScreenTrail<Partial<typeof ST>> | null = null;
const place = (): string => { const w = where(); return `app.lynkomni.com${w.path}${w.step ? `?step=${w.step}` : ""}`; };
let WAS = "";
function draw(): void {
  const el = $("#screen"), turned = S.turn ?? "upright", b = BODY[S.body], top = el.querySelector(".jscroll")?.scrollTop ?? 0, at = `${place()}${ST.who}`, me = X.H.staff.find((s) => s.id === ST.who)!;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const body = $("#body"); body.className = `jbody ${S.body}`; body.setAttribute("data-turn", S.body === "computer" ? "upright" : turned);
  applyLayout(el, layoutFor(DEVICES, S.body === "computer" ? b.shape : turnedShape(turned, b.shape)));
  el.innerHTML = `<div class="jscroll"><div class="jpage"><header class="jhead">${brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96)}<p class="jo-note"><bdi data-names="off">${esc(X.H.org(ST.org)!.name)}</bdi> · <bdi data-names="off">${esc(me.name)}</bdi> · ${esc(t(`jd_r_${me.role}`))}</p></header><h1>${esc(t("jd_title"))}</h1><p class="jo-note">${esc(t("jd_sample"))}</p><div data-wait-area data-shape="list">${jobsDeskHtml(look(), X, ST)}</div></div></div>`;
  const a = document.getElementById("address"); if (a) a.textContent = place();
  const again = el.querySelector(".jscroll"); if (again) again.scrollTop = at === WAS && !ST.note ? top : 0; WAS = at;   // a new page starts at its top, and so does what was just said
  sendMarks(el, t); wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
const width = (): number => (S.turn === "sideways" ? BODY[S.body].sideways : BODY[S.body].width);
function refit(): void { $("#rig").dataset["width"] = String(width()); fitToWidth($("#rig"), width()); }
let NOWSTAGE = "jobs";
function stage(k: string): void {
  const body = STAGES.find((x) => x[0] === k)?.[1] ?? "phone", v = VIEWS[k.replace(/^(tablet|computer)_/, "")] ?? VIEWS["jobs"]!; NOWSTAGE = k; S.body = body; S.online = k !== "offline"; sample(k !== "not_checked"); Object.assign(ST, newJdState(JT_TEAM[v[0]], v[0] === "agent" ? JT_AGENCY : JT_ORG)); v[1](ST, X); panel(); draw(); refit();
}
function act(a: string): void {
  if (a.startsWith("jd:out:")) { const d = jobsDeskDoc(look(), X, ST); if (d) deliverOutput(d, a.slice(7) as OutputKind); return; }
  if (a === "jd:back" && !ST.form && TRAIL?.canBack()) { TRAIL.back(); return; }
  if (jobsDeskAct(look(), X, ST, a)) draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events")); stateButtons($("#stateButtons"), STAGES.map((x) => x[0]), stage);
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; sample(); panel(); draw(); wireSends(document, () => t);
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  const typed = (e: Event): void => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (/^(jd|fr|h[tz]):/.test(k) && jobsDeskInput(ST, k, i.value, i.checked, i.type === "checkbox", { E: X, online: S.online }) && e.type === "change") draw(); };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && /^(jd:find|hz:(jobs|people))$/.test(i.dataset?.["in"] ?? "")) { e.preventDefault(); act(i.dataset["in"] === "jd:find" ? "jd:find" : "ht:look"); } });
  $("#panel").addEventListener("change", (e) => { const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (S.country !== was) stage(NOWSTAGE); draw(); refit(); });
  // the sandbox payment partner answers what was sent a moment ago; never in the middle of typing
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (!S.online || S.ticks % 6) return; let n = 0; for (const w of X.W.works) w.miles.forEach((m, i) => { if (m.asked) { X.W.answer(w.id, i, m.asked, true); n++; } }); if (n && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "")) draw(); }, 400);
  refit(); window.addEventListener("resize", refit);
}
main();
TRAIL = deviceTrail(HISTORY_RULES, { where, state: ST, keys: ["open", "app", "tab", "form"], draw: () => draw(), scroll: () => document.querySelector<HTMLElement>("#screen .jscroll"), device: "phone" });
TRAIL.seen();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard on the phone and the tablet; a computer types with its own keys. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => S.body !== "computer");
