/** LynkSchool on a guardian's own phone (build section 9B; SCHOOL UPDATE, master blueprint 80.5 and 80.16; account.lynkomni.com/school). They
 *  see the day of each of their children and whether they are on the bus, the report card in plain words, a study plan before exams, who
 *  may fetch a child, what they agreed to, and the family's fees. Everything runs on the real engines (LiveSchool, LiveSchoolCare,
 *  LiveFees, LiveTimetable) and ts/src/schoolassist.ts. A guardian sees only their own children and only what the school's limits allow;
 *  where a child is is never shown, no child is compared with another, and a payment counts only when the provider confirms it. Sample
 *  data only. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { alertNoteHtml } from "../../../ts/src/alertcard.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { LiveSchool } from "../../../ts/src/schoollive.js";
import type { ScRole } from "../../../ts/src/schoollive.js";
import { LiveSchoolCare } from "../../../ts/src/schoolcare.js";
import { LiveFees } from "../../../ts/src/schoolfees.js";
import { LiveTimetable } from "../../../ts/src/schooltime.js";
import { saCard, saRevision } from "../../../ts/src/schoolassist.js";

declare const DATA: Build;
type View = "today" | "card" | "plan" | "fees";
const S: PanelState & { view: View; child: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "today", child: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;

const STAFF = ([["ama", "head"], ["omar", "office"], ["tia", "teacher"], ["ben", "teacher"], ["dan", "driver"], ["olu", "bursar"]] as const).map(([id, role]) => ({ id: id as string, name: id as string, role: role as ScRole }));
const nowS = (): number => Math.floor(Date.now() / 1000), dayAt = (n: number): string => new Date((nowS() + n * 86_400) * 1000).toISOString().slice(0, 10);
const REST = new Set<number>(); let ME = "Nadia", AGO = 0, NOTE: { ok: boolean; text: string } | null = null, FETCH = "", KIDS: string[] = [];
let E: LiveSchool, CARE: LiveSchoolCare, FEES: LiveFees, TIME: LiveTimetable, TERM = "";
function seed(k = ""): void {
  NOTE = null; FETCH = ""; REST.clear(); ME = k === "limited" ? "Marc" : "Nadia"; AGO = 0;
  E = new LiveSchool(STAFF, () => dayAt(-AGO), nowS); CARE = new LiveSchoolCare(E); FEES = new LiveFees(E, C.pack().currency); TIME = new LiveTimetable(E, 7, 6);
  const M = t("sch_maths"), R = t("sch_science"), t1 = E.addTerm("ama", t("sch_term_1"), dayAt(-150), dayAt(-60)).id!; TERM = E.addTerm("ama", t("sch_term_1").replace("1", "2"), dayAt(-59), dayAt(30)).id!;
  const cls = E.addClass("omar", "4A", "tia", [{ subject: M, teacher: "tia" }, { subject: R, teacher: "ben" }]).id!;
  KIDS = ["Zoe", "Sam"].map((n) => { const l = E.enrol("omar", { name: n, adult: false, cls, since: dayAt(-150) }).id!; E.addGuardian("omar", l, "Nadia", "home", ""); return l; }); const [zoe, sam] = KIDS as [string, string]; S.child = zoe;
  E.addGuardian("omar", zoe, "Marc", "marc", ""); E.limit("ama", zoe, "Marc", "no_records", "1");
  const term = (id: string, m: number, r: number, ago: number, out: boolean): void => {
    AGO = ago; const a = E.addWork("tia", { cls, subject: M, term: id, title: M, max: 100, weight: 10_000 }).id!, b = E.addWork("ben", { cls, subject: R, term: id, title: R, max: 100, weight: 10_000 }).id!;
    for (const l of KIDS) { E.mark("tia", a, l, l === zoe ? m : 58); E.mark("ben", b, l, l === zoe ? r : 71); if (out) E.publish(E.draft("tia", l, id, t("sch_comment_eg")).id!, "ama"); } AGO = 0; };
  term(t1, 60, 80, 70, true); if (k !== "no_card") term(TERM, 72, 74, 1, true);
  E.tick("tia", cls, dayAt(0), zoe, k === "absent" ? "absent" : "present"); E.tick("tia", cls, dayAt(0), sam, "late");
  CARE.agree("Nadia", zoe, "bus"); const r = CARE.addRoute("omar", t("sch_route_eg"), t("sch_stops_eg").split(/[,،、，] */)).id!; CARE.addRider("omar", r, zoe, 0); CARE.name("Nadia", zoe, "Marta");
  if (k !== "absent") { const x = CARE.startTrip("dan", r, "home").id!; CARE.getOn(x, "dan", zoe); if (k === "home") CARE.getOff(x, "dan", zoe, "Nadia"); }
  FEES.setPlan("olu", { cls, term: TERM, items: [{ name: t("sch_fee_tuition"), amount: 30_000 }, { name: t("sch_fee_books"), amount: 4_500 }], due: dayAt(10) }); FEES.billClass("olu", cls, TERM); FEES.inParts("olu", FEES.bills[0]!.id, [dayAt(5), dayAt(20)]);
  if (k !== "no_exams") { TIME.addRoom("ama", "1", 40); TIME.addExam("ama", { paper: M, date: dayAt(6), from: 540, minutes: 60, takers: KIDS, room: "1" }); TIME.addExam("ama", { paper: R, date: dayAt(9), from: 540, minutes: 60, takers: KIDS, room: "1" }); }
}
const share = (bp: number): string => new Intl.NumberFormat(C.locale(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10_000);
const date = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`)), clock = (s: number): string => C.clock(s * 1000);
/** The week's days by their own names in the reader's language, Monday first (5 January 2026 was a Monday). */
const weekday = (i: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2026, 0, 5 + i));
/** A time of the school day, kept as minutes, in the reader's own way of writing it. */
const hour = (m: number): string => new Intl.DateTimeFormat(C.locale(), { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(Date.UTC(2026, 0, 1, 0, m));
const name = (id: string): string => E.learner(id)?.name ?? "";
const mine = (): string[] => KIDS.filter((l) => E.guardians.some((g) => g.learner === l && g.person === ME));
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong dir="auto">${esc(a)}</strong>${b ? `<span dir="auto">${esc(b)}</span>` : ""}</div>${more}</li>`;
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="m_${id}"><h3 id="m_${id}">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[], none = t("fam_nothing")): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="note">${esc(none)}</p>`);
const says = (): string => (NOTE ? noticeHtml(t, NOTE.ok ? { level: "success", text: NOTE.text } : { level: "warning", text: NOTE.text, how: t("fd_check_retry") }) : "");
/** Whose day this is: every page is about one child at a time, chosen here. */
const kids = (): string => { const l = mine(); return l.length < 2 ? "" : `<div class="days" role="group" aria-label="${esc(t("sch_learner"))}">${l.map((x) => `<button class="secondary" data-act="child:${x}" aria-pressed="${x === S.child}" dir="auto">${esc(name(x))}</button>`).join("")}</div>`; };
const may = (): boolean => E.guardians.some((g) => g.learner === S.child && g.person === ME && g.limit === "none");

function today(): string {
  if (!may()) return `<p class="note">${esc(t("fam_nothing"))}</p>`;
  const l = S.child, m = E.sessions.filter((s) => s.day === E.today()).at(-1)?.ticks[l]?.at(-1)?.mark, x = CARE.trips.at(-1), on = x?.on[l], off = x?.off[l], rides = CARE.routes.some((r) => r.riders.some((y) => y.learner === l));
  const word = m === "present" ? "sch_present" : m === "late" ? "sch_late" : m === "absent" ? "sch_absent" : m === "excused" ? "sch_excused" : "sch_unmarked", mates = CARE.collectors.filter((c) => c.learner === l);
  return `${m === "absent" ? alertNoteHtml(t, { word: "please_check", text: t("fam_absent", { name: name(l) }), how: t("fam_absent_how") }) : ""}${card("reg", t("of_page_sch_register"), `<p>${esc(t(word))}</p>`)}
    ${rides ? card("bus", t("of_page_sch_bus"), `<p>${esc(off ? `${t("sch_off")} ${clock(off.t)}${off.to ? ` · ${t("sch_fetched_by")} ${off.to}` : ""}` : on ? `${t(x!.way === "home" ? "sch_way_home" : "sch_way_school")} · ${t("sch_on")} ${clock(on.t)}` : t("sch_not_on"))}</p><p class="note">${esc(t("fam_no_place"))}</p>`) : ""}
    ${card("fetch", t("fam_fetch", { name: name(l) }), `${ul([...E.guardians.filter((g) => g.learner === l && g.limit === "none").map((g) => row(g.person, t("sch_guardian"))), ...mates.map((c) => row(c.person, "", c.by === ME ? `<button class="secondary" data-act="unname:${esc(c.person)}">${esc(t("fam_stop"))}</button>` : ""))])}
      <label class="mfield" for="fetch"><span>${esc(t("crl_f_name"))}</span><input id="fetch" value="${esc(FETCH)}" placeholder="${esc(t("of_grid_eg", { x: "Marta" }))}" autocomplete="off"></label><button class="secondary" data-act="name">${esc(t("acl_save"))}</button>`)}
    ${card("agree", t("fam_agree"), ul((["bus", "health"] as const).map((w) => row(t(w === "bus" ? "of_page_sch_bus" : "sch_notes"), "", CARE.agreedTo(l, w) ? `<button class="secondary" data-act="stop:${w}">${esc(t("fam_stop"))}</button>` : `<button class="secondary" data-act="agree:${w}">${esc(t("fam_yes"))}</button>`))))}`;
}
function report(): string {
  const v = E.view(ME, S.child), c = v?.cards.at(-1), p = c ? saCard(E, ME, S.child, c.term) : null; if (!c || !p) return `<p class="note">${esc(t("fam_no_card"))}</p>`;
  const lines = [p.best ? t("fam_best", { subject: p.best }) : "", p.grow ? t("fam_grow", { subject: p.grow }) : "", ...p.up.map((x) => t("fam_up", { subject: x.subject, share: share(x.bp) })), ...p.down.map((x) => t("fam_down", { subject: x.subject, share: share(-x.bp) })), p.here_bp === null ? "" : t("sch_here", { share: share(p.here_bp) })].filter(Boolean);
  return `${card("words", E.term(c.term)?.name ?? "", lines.map((x) => `<p>${esc(x)}</p>`).join(""))}${card("marks", t("of_page_sch_marks"), ul(c.subjects.map((s) => row(s.subject, "", `<span class="tag">${esc(s.bp === null ? "–" : share(s.bp))}</span>`))))}
    ${card("say", t("sch_comment"), `<p dir="auto">${esc(c.comment)}</p>`)}`;
}
function plan(): string {
  if (!may()) return `<p class="note">${esc(t("fam_nothing"))}</p>`;
  const ex = TIME.exams.filter((e) => e.takers.includes(S.child) && e.date > E.today()), cls = E.cls(E.learner(S.child)?.cls ?? ""), l = saRevision(ex.map((e) => ({ subject: e.paper, day: e.date, bp: cls ? E.subject(S.child, cls.id, e.paper, TERM).bp : null })), E.today(), [...REST]) ?? [];
  if (!ex.length) return `<p class="note">${esc(t("fam_no_exams"))}</p>`;
  return `<p class="note">${esc(t("fam_plan_note"))}</p>${card("ex", t("sch_exam"), ul([...ex].sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => row(e.paper, `${date(e.date)} · ${hour(e.from)}`))))}
    ${card("rest", t("fam_rest"), `<div class="days" role="group" aria-label="${esc(t("fam_rest"))}">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<button class="secondary" data-act="rest:${i}" aria-pressed="${REST.has(i)}">${esc(weekday(i))}</button>`).join("")}</div>`)}
    ${card("days", t("fam_plan"), ul(l.map((x) => row(date(x.day), x.subject, x.last ? `<span class="tag">${esc(t("fam_eve"))}</span>` : ""))))}`;
}
/** The family's own statement. Paying is a link the provider answers; until then nothing counts as paid, and nothing is paid offline. */
function fees(): string {
  const s = FEES.statement(ME); if (!s || !s.bills.length) return `<p class="note">${esc(t("fam_nothing"))}</p>`;
  const home = E.guardians.find((g) => g.person === ME)!.household, wait = FEES.pays.find((p) => p.family === home && p.state === "sent"), due = FEES.dues(home), first = due[0];
  return `${card("owe", t("sch_to_pay"), `<p class="big">${esc(C.money(s.owed))}</p>${wait ? `<p>${esc(t("fam_pay_wait"))}</p>` : first ? `<button class="primary" data-act="pay:${first.amount}"${S.online ? "" : " disabled"}>${esc(t("of_do_pay_all"))} · ${esc(C.money(first.amount))}</button>${S.online ? "" : `<p class="note">${esc(t("fd_go_online"))}</p>`}` : ""}`)}
    ${due.length ? card("due", t("cs_f_due"), ul(due.map((d) => row(name(d.learner), date(d.due), `<span class="tag">${esc(C.money(d.amount))}</span>`)))) : ""}
    ${s.bills.map((b, i) => card(`b${i}`, name(b.learner), ul([...b.lines.map((x) => row(x.name, "", `<span class="tag">${esc(C.money(x.amount))}</span>`)), row(t("of_total"), "", `<span class="tag">${esc(C.money(b.total))}</span>`)]))).join("")}`;
}
const FAM_TABS: readonly [View, string, string][] = [["today", "of_page_sch_today", "ui-home"], ["card", "of_page_sch_cards", "ui-doc"], ["plan", "fam_plan", "ui-check"], ["fees", "of_page_sch_fees", "ui-user"]];
const PATH: Record<View, string> = { today: "/school", card: "/school/cards", plan: "/school/plan", fees: "/school/fees" };

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const tab = FAM_TABS.find(([v]) => v === S.view)!, body = S.view === "card" ? report() : S.view === "plan" ? plan() : S.view === "fees" ? fees() : today();
  el.innerHTML = `<header class="rtop"><strong>${esc(t("fam_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(t(tab[1]))}</h2>${says()}${S.view === "fees" ? "" : kids()}${body}<p class="note">${esc(t("fam_sample"))}</p></div>
    <nav class="mtabs" aria-label="${esc(t("fam_title"))}" data-order="fixed" data-why="most_used">${FAM_TABS.map(([v, k, i]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : "false"}">${icon(i)}<span>${esc(t(k))}</span></button>`).join("")}</nav>`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://account.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"), l = S.child; NOTE = null;
  const said = (r: { ok: boolean; why?: string }): void => { NOTE = r.ok ? { ok: true, text: t("acl_ok_kept") } : { ok: false, text: t(r.why === "someone_on_board" ? "sch_why_on_board" : r.why === "name" ? "crl_why_name" : r.why === "kept_away" ? "sch_why_away" : "sch_why_not_allowed") }; };
  if (k === "view") { S.view = v as View; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
  else if (k === "child") S.child = v;
  else if (k === "rest") { const n = Number(v); if (REST.has(n)) REST.delete(n); else REST.add(n); }
  else if (k === "name") { const r = CARE.name(ME, l, FETCH.trim()); said(r); if (r.ok) FETCH = ""; }
  else if (k === "unname") said(CARE.unname(ME, l, v));
  else if (k === "agree") said(CARE.agree(ME, l, v as "bus" | "health"));
  else if (k === "stop") said(CARE.stopAgree(ME, l, v as "bus" | "health"));
  else if (k === "pay" && S.online) { FEES.pay(ME, E.guardians.find((g) => g.person === ME)!.household, Number(v), "link"); S.ticks = 0; }
  draw();
}
const STATES = ["today", "absent", "home", "limited", "card", "no_card", "plan", "no_exams", "fees"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), STATES, (k) => { seed(k); S.view = k === "card" || k === "no_card" ? "card" : k === "plan" || k === "no_exams" ? "plan" : k === "fees" ? "fees" : "today"; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.id === "fetch") FETCH = plain(i.value).slice(0, 60); });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang" || c.dataset["ctl"] === "country") seed(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  // the sandbox provider answers a waiting payment after a moment, only while the phone is online
  window.setInterval(() => { S.ticks += 1; const p = FEES.pays.find((x) => x.state === "sent"); if (p && S.online && S.ticks > 4) { FEES.providerAnswer(p.id, true); draw(); } }, 700);
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view", "child"], draw: () => { NOTE = null; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
