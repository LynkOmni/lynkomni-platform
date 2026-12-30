/** LynkSchool on a guardian's own phone (build section 9B; SCHOOL UPDATE, master blueprint 80.5 and 80.16; account.lynkomni.com/school). They
 *  see the day of each of their children and whether they are on the bus, the report card in plain words, a study plan before exams, who
 *  may fetch a child, what they agreed to, and the family's fees. Everything runs on the real engines (LiveSchool, LiveSchoolCare,
 *  LiveFees, LiveTimetable) and ts/src/schoolassist.ts. A guardian sees only their own children and only what the school's limits allow;
 *  where a child is is never shown, no child is compared with another, and a payment counts only when the provider confirms it. Sample
 *  data only. */
import { LiveNamePass, npOwnHtml } from "../../../ts/src/namepass.js";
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
import { LiveBank } from "../../../ts/src/schoolbank.js";
import { LiveTeaching } from "../../../ts/src/schoolteach.js";
import { LiveFamilies } from "../../../ts/src/schoolfamilies.js";
import { LiveSchoolLife } from "../../../ts/src/schoollife.js";
import type { SlfKind } from "../../../ts/src/schoollife.js";
import { LiveSchoolPaths } from "../../../ts/src/schoolpaths.js";
import { LiveSchoolOwn } from "../../../ts/src/schoolown.js";
import { LiveSchoolRoom } from "../../../ts/src/schoolroom.js";
import { LiveSchoolBetter } from "../../../ts/src/schoolbetter.js";
import { LiveSchoolAround } from "../../../ts/src/schoolaround.js";
import { FamilyAround } from "../../../ts/src/schoolaroundpage.js";
import { LiveSchoolWide } from "../../../ts/src/schoolwide.js";
import type { SwdPlan } from "../../../ts/src/schoolwide.js";
import { sheetAnswer, sheetHtml, sheetPlace, sheetPress } from "../../../ts/src/schoolsheet.js";
import type { SheetTyped } from "../../../ts/src/schoolsheet.js";

declare const DATA: Build;
type View = "today" | "card" | "plan" | "around" | "fees" | "kid";
const S: PanelState & { view: View; child: string; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "today", child: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;

const STAFF = ([["ama", "head"], ["omar", "office"], ["tia", "teacher"], ["ben", "teacher"], ["dan", "driver"], ["olu", "bursar"], ["olga", "owner"]] as const).map(([id, role]) => ({ id: id as string, name: id as string, role: role as ScRole }));
const nowS = (): number => Math.floor(Date.now() / 1000), dayAt = (n: number): string => new Date((nowS() + n * 86_400) * 1000).toISOString().slice(0, 10);
const REST = new Set<number>(); let ME = "Nadia", AGO = 0, NOTE: { ok: boolean; text: string } | null = null, FETCH = "", KIDS: string[] = [];
let NAMES: LiveNamePass, E: LiveSchool, CARE: LiveSchoolCare, FEES: LiveFees, TIME: LiveTimetable, BANK: LiveBank, TEACH: LiveTeaching, KIN: LiveFamilies, LIFE: LiveSchoolLife, PATHS: LiveSchoolPaths, FITS: LiveSchoolRoom, HELP: LiveSchoolBetter, WIDE: LiveSchoolWide, ROUND: LiveSchoolAround, OWN: LiveSchoolOwn, TERM = "";
/** The mark the guardian asks about, and why. */
let ASK = { work: "", why: "" };
/** What the guardian is typing about days away and money paid ahead. */
let AWAY = { from: "", to: "", why: "" }, PURSE = { add: "", limit: "" };
/** Homework the child finished with no internet: it waits here with its own day and is sent later. */
let DONE: { work: string; learner: string; day: string }[] = [];
/** The child's answers on this phone, each with the time it was given; handed in with no internet they wait here and are sent later. */
let TYPED: SheetTyped = {}, AT: Record<string, number> = {}, HELD: { paper: string; learner: string; answers: Parameters<LiveBank["handIn"]>[2] }[] = [];
function seed(k = ""): void {
  NOTE = null; FETCH = ""; TYPED = {}; AT = {}; HELD = []; DONE = []; AWAY = { from: "", to: "", why: "" }; PURSE = { add: "", limit: "" }; REST.clear(); ME = k === "limited" ? "Marc" : "Nadia"; AGO = 0;
  NAMES = new LiveNamePass(() => dayAt(0), () => null); E = new LiveSchool(STAFF, () => dayAt(-AGO), nowS); CARE = new LiveSchoolCare(E); FEES = new LiveFees(E, C.pack().currency); TIME = new LiveTimetable(E, 7, 6);
  const M = t("sch_maths"), R = t("sch_science"), t1 = E.addTerm("ama", t("sch_term_1"), dayAt(-150), dayAt(-60)).id!; TERM = E.addTerm("ama", t("sch_term_1").replace("1", "2"), dayAt(-59), dayAt(30)).id!;
  const cls = E.addClass("omar", "4A", "tia", [{ subject: M, teacher: "tia" }, { subject: R, teacher: "ben" }]).id!;
  KIDS = ["Zoe", "Sam"].map((n) => { const l = E.enrol("omar", { name: n, adult: false, cls, since: dayAt(-150) }).id!; E.addGuardian("omar", l, "Nadia", "home", ""); return l; }); const [zoe, sam] = KIDS as [string, string]; S.child = zoe;
  E.addGuardian("omar", zoe, "Marc", "marc", ""); E.limit("ama", zoe, "Marc", "no_records", "1");
  const term = (id: string, m: number, r: number, ago: number, out: boolean): void => {
    AGO = ago; const a = E.addWork("tia", { cls, subject: M, term: id, title: M, max: 100, weight: id === TERM ? 9_000 : 10_000 }).id!, b = E.addWork("ben", { cls, subject: R, term: id, title: R, max: 100, weight: 10_000 }).id!;
    for (const l of KIDS) { E.mark("tia", a, l, l === zoe ? m : 58); E.mark("ben", b, l, l === zoe ? r : 71); if (out) E.publish(E.draft("tia", l, id, t("sch_comment_eg")).id!, "ama"); } AGO = 0; };
  term(t1, 60, 80, 70, true); if (k !== "no_card") term(TERM, 72, 74, 1, true);
  E.tick("tia", cls, dayAt(0), zoe, k === "absent" ? "absent" : "present"); E.tick("tia", cls, dayAt(0), sam, "late");
  CARE.agree("Nadia", zoe, "bus"); const r = CARE.addRoute("omar", t("sch_route_eg"), t("sch_stops_eg").split(/[,،、，] */)).id!; CARE.addRider("omar", r, zoe, 0); CARE.name("Nadia", zoe, "Marta");
  if (k !== "absent") { const x = CARE.startTrip("dan", r, "home").id!; CARE.getOn(x, "dan", zoe); if (k === "home") CARE.getOff(x, "dan", zoe, "Nadia"); }
  FEES.setPlan("olu", { cls, term: TERM, items: [{ name: t("sch_fee_tuition"), amount: 30_000 }, { name: t("sch_fee_books"), amount: 4_500 }], due: dayAt(10) }); FEES.billClass("olu", cls, TERM); FEES.inParts("olu", FEES.bills[0]!.id, [dayAt(5), dayAt(20)]);
  if (k !== "no_exams") { TIME.addRoom("ama", "1", 40); TIME.addExam("ama", { paper: M, date: dayAt(6), from: 540, minutes: 60, takers: KIDS, room: "1" }); TIME.addExam("ama", { paper: R, date: dayAt(9), from: 540, minutes: 60, takers: KIDS, room: "1" }); }
  // homework for this week, what was missed on a day away, days at home and a learning plan that waits for the guardian
  TEACH = new LiveTeaching(E, () => ""); E.tick("tia", cls, dayAt(-1), zoe, "excused", t("sch_why_eg")); AGO = 1; const p1 = TEACH.addPoint("ama", { cls, subject: M, text: t("sch_t_point_eg"), source: t("sch_t_src_eg") }).id!, les = TEACH.plan("tia", { cls, subject: M, day: dayAt(-1), title: t("sch_t_point_eg"), points: [p1], minutes: 45, steps: "", home: t("sch_t_home_eg") }).id!; TEACH.taught("tia", les);
  if (k !== "no_exams") { TEACH.setHomework("tia", { cls, subject: M, title: t("sch_t_home_eg"), due: dayAt(2), minutes: 40 }); TEACH.setHomework("ben", { cls, subject: R, title: t("sch_t_point2_eg"), due: dayAt(8), minutes: 30, kind: "revision" }); } AGO = 0;
  if (k === "home_days") TEACH.fromHome("ama", cls, dayAt(0), dayAt(4), t("sch_f_eg"));
  if (k === "learning_plan") { const g = TEACH.planFor("ama", { learner: zoe, goal: t("sch_p_goal_eg"), why: "", steps: [{ what: t("sch_p_what_eg"), who: "tia" }], review: dayAt(30) }).id!; TEACH.approvePlan("olga", g); }
  // what the school wrote, a question that needs a yes, the student card, points and the portfolio
  let nth = 0; KIN = new LiveFamilies(E, () => `K7QM-2XWP-${++nth}`); const ask = (title: string, text: string, photo: boolean): string => KIN.ask("omar", { title, text, classes: [], due: dayAt(5), photo }).id!, trip = ask(t("sch_a_eg"), t("sch_a_text_eg"), false); ask(t("sch_a_photo"), t("sch_a_photo"), true); if (k !== "messages") { KIN.answer("Nadia", trip, zoe, true); }
  const note = KIN.write("omar", { kind: "notice", title: t("sch_a_eg"), text: t("sch_a_text_eg"), classes: [] }).id!; KIN.approve("ama", note); if (k !== "messages") KIN.seen("Nadia", note); if (k === "urgent") KIN.write("ama", { kind: "urgent", title: t("sch_m_title_eg"), text: t("sch_f_eg"), classes: [] });
  KIN.issue("omar", zoe, dayAt(300)); KIN.praise("tia", zoe, 5, t("sch_g_eg")); KIN.add("tia", { learner: zoe, kind: "work", title: t("sch_o_eg") });
  // a small child's day, a leave pass that waits for the guardian, and money paid ahead
  LIFE = new LiveSchoolLife(E, CARE); if (k === "small_child") { LIFE.write("ama", { learner: zoe, kind: "meal", at: 720, text: t("sch_l_eg") }); LIFE.write("ama", { learner: zoe, kind: "sleep", at: 780, text: "", minutes: 45 }); LIFE.write("ama", { learner: zoe, kind: "milestone", at: 900, text: t("sch_l_first_eg") }); }
  if (k === "leave_pass") { LIFE.addBeds("omar", "1", ["1"]); LIFE.give("omar", "1", "1", zoe); LIFE.askPass("omar", zoe, dayAt(2), dayAt(4), "Nadia"); } if (k === "money_ahead") { LIFE.answer(LIFE.payIn("Nadia", zoe, 5_000).id!, true); LIFE.setLimit("Nadia", zoe, 1_000); LIFE.spend("omar", zoe, 500, t("ex_meal_lunch")); }
  // the week's lessons, an evening with teachers, two clubs, a trip and the calendar
  { const at = TIME.weekday(dayAt(0)) ?? 0, L = [[M, "tia", 1], [R, "ben", 2], [M, "tia", 4]] as const; if (!TIME.rooms.length) TIME.addRoom("ama", "1", 40); const x = TIME.save("omar", [at, (at + 1) % 7].flatMap((day) => L.map(([subject, teacher, period]) => ({ cls, subject, teacher, room: "1", day, period })))); if (x.id) TIME.approve(x.id, "ama"); }
  ROUND = new LiveSchoolAround(E, FEES); AROUND?.reset(); const unit = 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2), ev = ROUND.addEvening("omar", { title: t("sch_ar_times_eg"), day: dayAt(12), from: 960, to: 1080, minutes: 10, closes: dayAt(10), classes: [] }).id!; ROUND.okEvening("ama", ev); if (k !== "times") ROUND.book("Nadia", ev, zoe, "tia", 970, "");
  OWN = new LiveSchoolOwn(E, FEES); const shirt = OWN.addItem("omar", { name: t("sch_ow_item_eg"), price: 12 * unit, used: false, sizes: [{ size: "S", stock: 10 }, { size: "M", stock: 12 }, { size: "L", stock: 0 }] }).id!; OWN.addItem("omar", { name: t("sch_ow_item_eg"), price: 4 * unit, used: true, sizes: [{ size: "M", stock: 2 }] }); OWN.addLockers("omar", t("sch_ow_place_eg"), 1, 4); OWN.give("omar", OWN.lockers[2]!.id, zoe, dayAt(60)); if (k === "shop") OWN.ask("Nadia", zoe, shirt, "M", 1);
  const club = (title: string, leads: string, weekday: number, places: number): string => ROUND.addClub("omar", { name: title, leads, weekday, from: 900, to: 960, places, price: 25 * unit, term: TERM, classes: [], closes: dayAt(k === "clubs" ? 3 : 0) }).id!, c1 = club(t("sch_ar_club_eg"), "ben", 2, 1), c2 = club(R, "ben", 3, 1); ROUND.askClub("Nadia", c1, zoe); if (k === "drawn") { ROUND.askClub("Nadia", c1, sam); ROUND.askClub("Nadia", c2, zoe); AGO = -1; ROUND.draw("omar", c1); ROUND.draw("omar", c2); AGO = 0; }
  const tr = ROUND.addTrip("tia", { title: t("sch_a_eg"), text: t("sch_a_text_eg"), from: dayAt(21), to: dayAt(21), price: 20 * unit, classes: [cls], closes: dayAt(9) }).id!; ROUND.okTrip("ama", tr); if (k === "trip_help") { ROUND.sayTrip("Nadia", tr, zoe, true, true); ROUND.giveHelp("olu", tr, zoe, 15 * unit); } ROUND.okEvent("ama", ROUND.addEvent("omar", { title: t("sch_ar_cal_eg"), day: dayAt(8), to: dayAt(8), from: 540, classes: [], closed: false }).id!);
  // a sponsor who waits for the family's yes, and marks that may be asked about again
  WIDE = new LiveSchoolWide(E, () => ""); if (k === "leader") WIDE.approveLeader("ama", WIDE.name("tia", { learner: zoe, role: t("sch_j_role_eg"), until: dayAt(90) }).id ?? "");
  if (k === "after") { const p = WIDE.addPlan("tia", { learner: zoe, kind: "study", place: t("sch_j_where_eg"), due: dayAt(10), papers: t("sch_j_papers_eg").split(/[,\u060C\u3001\uFF0C]/) }).id!; WIDE.paperIn("tia", p, WIDE.plans[0]!.papers[0]!.name); const x = WIDE.addList("omar", { name: t("sch_j_list_eg"), due: dayAt(30), least: 1, most: 8 }).id!; WIDE.enter("omar", x, zoe, name(zoe), [t("sch_maths"), t("sch_science")]); WIDE.sawPaper("omar", x, zoe); WIDE.approveList("ama", x); WIDE.fromBoard(x, zoe, { number: "0451-207" }); }
  HELP = new LiveSchoolBetter(E); if (k === "sponsor") HELP.addSponsor("olu", { sponsor: t("sch_v_sp_eg"), learner: zoe, amount: 90_000, from: dayAt(0), to: dayAt(90) }); PATHS = new LiveSchoolPaths(E); FITS = new LiveSchoolRoom(E, PATHS); if (k === "courses") coursesSample(zoe); ASK = { work: "", why: "" }; if (k === "mark_asked") { const w = E.works.find((x) => E.markOf(x.id, zoe)?.state === "final"); if (w) PATHS.appeal("Nadia", zoe, w.id, t("sch_z_answer_eg")); }
  // a maths quiz the teacher opened: started, or closed with the answers to look at
  BANK = new LiveBank(E, (l) => TIME.extra.get(l)?.bp ?? 0); if (!k.startsWith("quiz")) return;
  const one = (text: string, options: string[], right: number): string => BANK.add("tia", { subject: M, bank: "1", kind: "one", level: "easy", points: 2, text, options, right: [right] }).id!;
  for (const q of [one("1/2 + 1/4 = ?", ["3/4", "2/6", "1/6"], 0), one("1/3 + 1/3 = ?", ["2/6", "2/3", "1/9"], 1), BANK.add("tia", { subject: M, bank: "2", kind: "number", level: "middle", points: 1, text: "0.25 × 8 = ?", number: { is: "2", within: "0" } }).id!, BANK.add("tia", { subject: M, bank: "3", kind: "open", level: "hard", points: 5, text: t("sch_q_text_eg") }).id!]) BANK.check("ama", q);
  const w = E.addWork("tia", { cls, subject: M, term: TERM, title: t("sch_quiz"), max: 10, weight: 1_000 }).id!, p = BANK.make("tia", { work: w, picks: [1, 2, 3].map((n) => ({ bank: String(n), level: null, n: n === 1 ? 2 : 1 })), minutes: 30, from: nowS() - 600, to: nowS() + 7_200 }).id!;
  if (k === "quiz") return; BANK.start(p, zoe, nowS() - 60); if (k === "quiz_on") return;
  const at = nowS() - 30, qs = BANK.sheet(p, zoe); BANK.handIn(p, zoe, Object.fromEntries(qs.map((q, i) => [q.id, { a: q.kind === "one" ? (i === 0 ? BANK.question(q.id)!.right![0]! : 2) : q.kind === "number" ? "2" : t("sch_q_answer_eg"), at }])), nowS()); BANK.give("tia", p, zoe, qs.find((q) => q.kind === "open")!.id, 4); BANK.close("tia", p);
}
let AROUND: FamilyAround | null = null;
const share = (bp: number): string => new Intl.NumberFormat(C.locale(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10_000);
const date = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`)), clock = (s: number): string => C.clock(s * 1000);
/** The week's days by their own names in the reader's language, Monday first (5 January 2026 was a Monday). */
const weekday = (i: number): string => new Intl.DateTimeFormat(C.locale(), { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2026, 0, 5 + i));
/** A time of the school day, kept as minutes, in the reader's own way of writing it. */
const hour = (m: number): string => new Intl.DateTimeFormat(C.locale(), { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(Date.UTC(2026, 0, 1, 0, m));
const name = (id: string): string => E.learner(id)?.name ?? "";
const mine = (): string[] => KIDS.filter((l) => E.guardians.some((g) => g.learner === l && g.person === ME));
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong><bdi>${esc(a)}</bdi></strong>${b ? `<span><bdi>${esc(b)}</bdi></span>` : ""}</div>${more}</li>`;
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
  return `${letters()}${m === "absent" ? alertNoteHtml(t, { word: "please_check", text: t("fam_absent", { name: name(l) }), how: t("fam_absent_how") }) : ""}${card("reg", t("of_page_sch_register"), `<p>${esc(t(word))}</p>`)}
    ${rides ? card("bus", t("of_page_sch_bus"), `<p>${esc(off ? `${t("sch_off")} ${clock(off.t)}${off.to ? ` · ${t("sch_fetched_by")} ${off.to}` : ""}` : on ? `${t(x!.way === "home" ? "sch_way_home" : "sch_way_school")} · ${t("sch_on")} ${clock(on.t)}` : t("sch_not_on"))}</p><p class="note">${esc(t("fam_no_place"))}</p>`) : ""}
    ${questions()}${sponsors()}${leader()}${passes()}${learning()}${daylog()}${awayForm()}<button class="secondary" data-act="view:kid">${esc(t("fam_kid", { name: name(l) }))}</button>${card("fetch", t("fam_fetch", { name: name(l) }), `${ul([...E.guardians.filter((g) => g.learner === l && g.limit === "none").map((g) => row(g.person, t("sch_guardian"))), ...mates.map((c) => row(c.person, "", c.by === ME ? `<button class="secondary" data-act="unname:${esc(c.person)}">${esc(t("fam_stop"))}</button>` : ""))])}
      <label class="mfield" for="fetch"><span>${esc(t("crl_f_name"))}</span><input id="fetch" value="${esc(FETCH)}" placeholder="${esc(t("of_grid_eg", { x: "Marta" }))}" autocomplete="off"></label><button class="secondary" data-act="name">${esc(t("acl_save"))}</button>`)}
    ${card("legal", t("np_title"), npOwnHtml(t, NAMES, "school_enrolment", l, ME, { day: date, online: S.online, back: true }))}
    ${card("agree", t("fam_agree"), ul((["bus", "health"] as const).map((w) => row(t(w === "bus" ? "of_page_sch_bus" : "sch_notes"), "", CARE.agreedTo(l, w) ? `<button class="secondary" data-act="stop:${w}">${esc(t("fam_stop"))}</button>` : `<button class="secondary" data-act="agree:${w}">${esc(t("fam_yes"))}</button>`))))}`;
}
const KINDS: Record<SlfKind, string> = { meal: "sch_l_meal", sleep: "sch_l_sleep", care: "sch_l_care", milestone: "sch_l_first" };
/** A sponsor who would like to help: nothing about the child goes out before the family agrees, and the yes can be taken back. */
/** A child named to lead: nothing starts before the family said yes. */
function leader(): string {
  const l = WIDE.leaders.filter((x) => x.learner === S.child && x.approved && !x.ended && x.until >= E.today()); if (!l.length) return "";
  return card("lead", t("sch_j_leaders"), `${l.map((x) => `<p><bdi>${esc(t("fam_lead", { name: name(S.child), role: x.role, day: date(x.until) }))}</bdi></p>${x.yes ? `<p><span class="tag">${esc(t("of_agreed"))}</span></p><button class="secondary" data-act="lead:${x.id}:no"${offBtn()}>${esc(t("fam_stop"))}</button>` : `<p class="note">${esc(t("fam_lead_how"))}</p><button class="primary" data-act="lead:${x.id}:yes"${offBtn()}>${esc(t("fam_yes"))}</button>`}`).join("")}${later()}`);
}
/** The family's plans for after school: papers, sending, the answer and the one place they take. The school reminds; it never chooses. */
const PLAN_WORD: Record<SwdPlan["state"], string> = { open: "sch_j_s_open", sent: "sch_j_s_sent", offer: "sch_j_s_offer", refused: "sch_j_s_no", taken: "sch_j_s_taken", dropped: "sch_j_s_drop" };
function afterSchool(): string {
  const b = (act: string, w: string, first = false): string => `<button class="${first ? "primary" : "secondary"}" data-act="${act}"${offBtn()}>${esc(t(w))}</button>`, l = WIDE.plansFor(ME, S.child).filter((p) => p.state !== "dropped");
  const plans = l.map((p) => card(`pl${p.id}`, p.place, `<p><span class="tag">${esc(t(PLAN_WORD[p.state]))}</span></p><p class="note">${esc(`${t("sch_j_by")}: ${date(p.due)}`)}</p>${p.state === "open" && p.papers.length ? ul(p.papers.map((x, i) => row(x.name, x.in ? date(x.in) : "", x.in ? "" : b(`plan:${p.id}:p${i}`, "sch_j_here")))) : ""}${p.word?.approved ? `<p class="note">${esc(t("sch_j_word"))}</p><p dir="auto">${esc(p.word.text)}</p>` : ""}<div class="days">${p.state === "open" ? b(`plan:${p.id}:sent`, "fam_sent", true) : p.state === "sent" ? `${b(`plan:${p.id}:yes`, "fam_offer", true)}${b(`plan:${p.id}:no`, "fam_refused")}` : p.state === "offer" ? b(`plan:${p.id}:take`, "fam_take", true) : ""}${p.state === "refused" ? "" : b(`plan:${p.id}:drop`, "fam_give")}</div>${later()}`)).join("");
  const nums = WIDE.mine(ME, S.child).map((x) => card("num", x.name, `<p>${esc(t("sch_j_number"))}: <strong><bdi>${esc(x.number || "–")}</bdi></strong></p>${ul(x.subjects.map((y) => row(y, x.results[y] ?? "")))}<p class="note">${esc(t("sch_j_board"))}</p>`)).join("");
  return `${nums}${plans}`;
}
function sponsors(): string {
  const l = HELP.sponsors.filter((x) => x.learner === S.child && !x.ended); if (!l.length) return "";
  return card("spon", t("sch_help_sponsor"), `${l.map((x) => `<p><bdi>${esc(t("fam_sponsor", { sponsor: x.sponsor, name: name(S.child) }))}</bdi></p><p class="note">${esc(t("fam_sponsor_how", { name: name(S.child) }))}</p>${x.yes ? `<p><span class="tag">${esc(t("of_agreed"))}</span></p><button class="secondary" data-act="spon:${x.id}:no"${offBtn()}>${esc(t("fam_stop"))}</button>` : `<button class="primary" data-act="spon:${x.id}:yes"${offBtn()}>${esc(t("fam_yes"))}</button>`}${told(x.id)}`).join("")}${later()}`);
}
/** What the sponsor has read: the family always sees the same words. */
const told = (id: string): string => { const r = HELP.forSponsor(id); return r.length ? `<p><strong>${esc(t("sch_sp_told"))}</strong></p>${ul(r.map((x) => row(`${date(x.from)} – ${date(x.to)}`, x.words)))}` : ""; };
/** Asking the school to look at a mark again, once for each mark; somebody who does not teach that work answers. */
function askMark(): string {
  const mineA = PATHS.appeals.filter((a) => a.learner === S.child), title = (w: string): string => { const x = E.works.find((y) => y.id === w); return x ? (x.title === x.subject ? x.title : `${x.title} · ${x.subject}`) : ""; }, open = E.works.filter((w) => E.markOf(w.id, S.child)?.state === "final" && !mineA.some((a) => a.work === w.id)); if (!open.length && !mineA.length) return "";
  if (!open.some((w) => w.id === ASK.work)) ASK.work = open[0]?.id ?? "";
  return card("askm", t("fam_mark"), `${mineA.length ? ul(mineA.map((a) => row(title(a.work), a.answer ? a.answer.note : t("fam_mark_wait")))) : ""}${open.length ? `<label class="mfield" for="am_w"><span>${esc(t("of_page_sch_marks"))}</span><select id="am_w" data-in="askm:work">${open.map((w) => `<option value="${w.id}"${w.id === ASK.work ? " selected" : ""}>${esc(title(w.id))}</option>`).join("")}</select></label><label class="mfield" for="am_y"><span>${esc(t("fam_mark_what"))}</span><input id="am_y" data-in="askm:why" value="${esc(ASK.why)}" placeholder="${esc(t("of_grid_eg", { x: t("sch_z_answer_eg") }))}" autocomplete="off"></label><button class="secondary" data-act="askm"${offBtn()}>${esc(t("fam_mark_ask"))}</button>${later()}` : ""}`);
}
/** What the nursery wrote about this child today. */
function daylog(): string {
  const d = LIFE.dayOf(ME, S.child); if (!d?.notes.length) return "";
  return card("log", t("bo_today"), `${ul(d.notes.map((x) => row(t(KINDS[x.kind]), [x.minutes ? t("sk_minutes", { n: x.minutes }) : "", x.text].filter(Boolean).join(" · "), `<span class="tag">${esc(hour(x.at))}</span>`)))}${d.sleep ? `<p class="note">${esc(t("sch_l_slept", { n: d.sleep }))}</p>` : ""}`);
}
/** A leave pass needs this guardian's yes; whoever is named on it fetches the child. */
function passes(): string {
  const l = LIFE.passes.filter((p) => p.learner === S.child && !p.back && !p.ended && p.to >= E.today()); if (!l.length) return "";
  return card("pass", t("sch_b_passes"), `${ul(l.map((p) => row(`${date(p.from)} – ${date(p.to)}`, `${t("sch_b_with")}: ${p.with}`, p.signed ? `<span class="tag">${esc(t(p.out ? "sch_b_out" : p.allowed ? "sch_b_allowed" : "sch_b_signed"))}</span>` : `<button class="primary" data-act="sign:${p.id}"${offBtn()}>${esc(t("sch_b_sign"))}</button>`)))}${l.some((p) => !p.signed) ? later() : ""}`);
}
/** Saying before the day that a child will be away. */
function awayForm(): string {
  const days = Array.from({ length: 14 }, (_, i) => dayAt(i)), pick = (id: "from" | "to", w: string): string => { const v = AWAY[id] || (id === "to" ? AWAY.from || days[0]! : days[0]!); return `<label class="mfield" for="aw_${id}"><span>${esc(t(w))}</span><select id="aw_${id}" data-in="away:${id}">${days.map((d) => `<option value="${d}"${d === v ? " selected" : ""}>${esc(date(d))}</option>`).join("")}</select></label>`; };
  const said = LIFE.aways.filter((a) => a.learner === S.child && a.to >= E.today());
  return card("away", t("fam_away", { name: name(S.child) }), `${said.length ? ul(said.map((a) => row(a.from === a.to ? date(a.from) : `${date(a.from)} – ${date(a.to)}`, a.reason))) : ""}${pick("from", "acl_f_from")}${pick("to", "acl_f_to")}<label class="mfield" for="aw_why"><span>${esc(t("of_credit_reason"))}</span><input id="aw_why" data-in="away:why" value="${esc(AWAY.why)}" placeholder="${esc(t("of_grid_eg", { x: t("sch_l_dentist") }))}" autocomplete="off"></label><button class="secondary" data-act="away"${offBtn()}>${esc(t("fam_away_say"))}</button>${later()}`);
}
/** A typed amount as whole minor units of the school's currency; null when it is not one. */
const minor = (text: string): number | null => { const d = new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2, m = /^(\d{1,9})(?:[.,](\d+))?$/.exec(text.replace(/\s/g, "")); return !m || (m[2]?.length ?? 0) > d ? null : Number(m[1]) * 10 ** d + Number((m[2] ?? "").padEnd(d, "0") || 0); };
/** Money paid ahead for the child: held by the payment provider, counted once they confirm it, with a limit for each day. */
function purse(): string {
  const w = LIFE.wallet(ME, S.child); if (!w) return ""; const wait = w.moves.some((m) => m.kind === "in" && m.state === "waiting"), box = (id: "add" | "limit", l: string, eg: number): string => `<label class="mfield" for="pu_${id}"><span>${esc(t(l))}</span><input id="pu_${id}" data-in="purse:${id}" inputmode="decimal" value="${esc(PURSE[id])}" placeholder="${esc(t("of_grid_eg", { x: String(eg) }))}" autocomplete="off"></label>`;
  return card("purse", t("sch_w_title"), `<p class="big">${esc(C.money(w.left))}</p><p class="note">${esc(t("fam_purse_day", { amount: C.money(w.limit) }))}</p>${wait ? `<p>${esc(t("fam_pay_wait"))}</p>` : ""}${w.moves.length ? ul([...w.moves].reverse().slice(0, 5).map((m) => row(m.what || t(m.kind === "back" ? "fam_purse_back" : "prp_paid_ahead"), date(m.day), `<span class="tag"><bdi dir="ltr">${esc(`${m.kind === "in" ? "+" : "−"}${C.money(m.amount)}`)}</bdi></span>`))) : ""}
    ${box("add", "fam_purse_add", 500)}<button class="primary" data-act="payin"${wait ? " disabled" : offBtn()}>${esc(t("fam_purse_in"))}</button>${box("limit", "fam_purse_limit", 100)}<button class="secondary" data-act="limit"${offBtn()}>${esc(t("acl_save"))}</button>${later()}`);
}
function report(): string {
  const good = may() ? pride() : ""; const v = E.view(ME, S.child), c = v?.cards.at(-1), p = c ? saCard(E, ME, S.child, c.term) : null; if (!c || !p) return `<p class="note">${esc(t("fam_no_card"))}</p>${good}`;
  const lines = [p.best ? t("fam_best", { subject: p.best }) : "", p.grow ? t("fam_grow", { subject: p.grow }) : "", ...p.up.map((x) => t("fam_up", { subject: x.subject, share: share(x.bp) })), ...p.down.map((x) => t("fam_down", { subject: x.subject, share: share(-x.bp) })), p.here_bp === null ? "" : t("sch_here", { share: share(p.here_bp) })].filter(Boolean);
  return `${card("words", E.term(c.term)?.name ?? "", lines.map((x) => `<p>${esc(x)}</p>`).join(""))}${card("marks", t("of_page_sch_marks"), ul(c.subjects.map((s) => row(s.subject, "", `<span class="tag">${esc(s.bp === null ? "–" : share(s.bp))}</span>`))))}
    ${card("say", t("sch_comment"), `<p dir="auto">${esc(c.comment)}</p>`)}${may() ? askMark() : ""}${good}`;
}
/** The child's homework, what they missed while away and the days this class learns from home. */
function homework(): string {
  const f = TEACH.family(ME, S.child); if (!f) return "";
  const held = (id: string): boolean => DONE.some((x) => x.work === id && x.learner === S.child), about = (x: { kind: string; about: string }): string => { const l = TEACH.lessons.find((y) => y.id === x.about); return l ? `${l.title}${l.home ? ` · ${l.home}` : ""}` : TEACH.homework.find((y) => y.id === x.about)?.title ?? ""; };
  return `${f.home ? noticeHtml(t, { level: "info", text: t("sch_f_on", { day: date(f.home.to) }).replace(/\.\.$/, ".") }) : ""}${f.homework.length ? card("hw", t("of_page_sch_homework"), `${ul(f.homework.map((h) => row(h.title, `${h.subject} · ${t("cs_f_due")}: ${date(h.due)} · ${t("sk_minutes", { n: h.minutes })}${h.kind === "revision" ? ` · ${t("sch_h_rev")}` : ""}`, h.state === "open" && !held(h.id) ? `<button class="secondary" data-act="hand:${h.id}">${esc(t("sch_h_in"))}</button>` : `<span class="tag">${esc(t(held(h.id) ? "bd_ds_queued" : h.state === "late" ? "of_case_late" : h.state === "excused" ? "sch_excused" : "sch_q_in"))}</span>`)))}`) : ""}
    ${f.catch_up.length ? card("catch", t("sch_c_title"), ul(f.catch_up.map((x) => row(about(x), date(x.day))))) : ""}`;
}
/** What the school wrote to this guardian. An urgent message stands first until it is read; answers and reading wait for the internet. */
const later = (): string => (S.online ? "" : `<p class="note">${esc(t("fd_go_online"))}</p>`), offBtn = (): string => (S.online ? "" : " disabled");
function letters(): string {
  const all = KIN.inbox(ME), hot = all.filter((x) => x.kind === "urgent" && !x.read), rest = all.filter((x) => !hot.includes(x)).slice(0, 5), read = (id: string): string => `<button class="secondary" data-act="seen:${id}"${offBtn()}>${esc(t("sch_m_seen"))}</button>`;
  return `${hot.map((x) => `${alertNoteHtml(t, { word: "please_check", text: `${x.title}. ${x.text}`, how: `${t("sch_m_urgent")} · ${clock(x.t)}` })}<div class="acts">${read(x.id)}</div>`).join("")}${rest.length ? card("mail", t("of_messages"), `${ul(rest.map((x) => row(x.title, x.text, x.read ? "" : read(x.id))))}${rest.some((x) => !x.read) ? later() : ""}`) : ""}`;
}
/** Questions that need a yes for this child. No answer stays no answer: it is never taken as a yes. */
function questions(): string {
  const l = KIN.toAnswer(ME).filter((x) => x.learner === S.child); if (!l.length) return "";
  return card("ask", t("fam_asks"), `${l.map((x) => `<div class="ask"><p><strong dir="auto">${esc(x.form.title)}</strong></p>${x.form.text === x.form.title ? "" : `<p dir="auto">${esc(x.form.text)}</p>`}<p class="note">${esc(`${t("sch_a_due")}: ${date(x.form.due)}`)}</p><div class="days" role="group" aria-label="${esc(x.form.title)}"><button class="secondary" data-act="ask:${x.form.id}:yes" aria-pressed="${x.mine === true}"${offBtn()}>${esc(t("fam_yes"))}</button><button class="secondary" data-act="ask:${x.form.id}:no" aria-pressed="${x.mine === false}"${offBtn()}>${esc(t("sch_a_refuse"))}</button></div></div>`).join("")}${later()}`);
}
/** The child's student card, points for something good and portfolio. */
function pride(): string {
  const l = S.child, c = KIN.card(ME, l), m = KIN.merit(ME, l), p = KIN.portfolio(ME, l);
  return `${c ? card("idc", t("sch_k_title"), `<div class="idcard"><strong dir="auto">${esc(c.name)}</strong><span dir="auto">${esc(`${t("sch_class")} ${c.cls}`)}</span><span>${esc(`${t("bo_valid_until")}: ${date(c.until)}`)}</span></div><button class="secondary" data-act="lost"${offBtn()}>${esc(t("sch_k_stop"))}</button>${later()}`) : ""}
    ${m?.list.length ? card("good", t("sch_g_title"), `<p class="big">${m.total}</p>${ul(m.list.map((x) => row(x.why, date(x.day), `<span class="tag">+${x.points}</span>`)))}`) : ""}${p?.length ? card("port", t("sch_o_title"), ul(p.map((x) => row(x.title, date(x.day))))) : ""}`;
}
/** A learning plan the school wrote: it starts only with the guardian's yes. */
function learning(): string {
  const p = TEACH.plans.find((x) => x.learner === S.child && x.state !== "ended"); if (!p) return "";
  return card("lp", t("of_page_sch_plans"), `<p><strong dir="auto">${esc(p.goal)}</strong></p>${ul(p.steps.map((x) => row(x.what, "")))}<p class="note">${esc(`${t("sch_p_review")}: ${date(p.review)}`)}</p>${p.agreed ? `<p><span class="tag">${esc(t("of_agreed"))}</span></p>` : `<button class="primary" data-act="lpyes:${p.id}"${S.online ? "" : " disabled"}>${esc(t("fam_yes"))}</button>${S.online ? "" : `<p class="note">${esc(t("fd_go_online"))}</p>`}`}`);
}
/** The quizzes of the child's class. A child under 18 answers here, in the family's own account; right answers show once the teacher closed it. */
function quizzes(): string {
  const l = S.child, cls = E.learner(l)?.cls;
  return BANK.papers.filter((p) => p.cls === cls).map((p) => {
    const s = BANK.sitting(p.id, l), w = E.works.find((x) => x.id === p.work)!, held = HELD.some((h) => h.paper === p.id && h.learner === l), back = BANK.back(p.id, l), all = `${t("pl_col_points")}: `;
    const body = back ? `<p class="big"><bdi dir="ltr">${esc(`${s!.points ?? "–"} / ${w.max}`)}</bdi></p>${ul(back.map((b) => row(b.text, b.explain, `<span class="tag">${b.right ? "✓ " : ""}<bdi dir="ltr">${esc(`${b.points} / ${b.of}`)}</bdi></span>`)))}`
      : held ? `<p>${esc(t("fam_quiz_kept"))}</p>` : s?.sent ? `<p>${esc(t(s.points === null ? "sch_q_in" : "sch_proposed"))}</p>` : !s ? (p.closed || nowS() >= p.to ? `<p>${esc(t("sch_why_quiz_open"))}</p>` : `<p>${esc(`${all}${w.max} · ${t("tc_until", { time: clock(p.to) })}`)}</p><p class="note">${esc(t("fam_quiz_time", { n: BANK.minutesFor(p, l) }))}</p><button class="primary" data-act="qstart:${p.id}"${S.online ? "" : " disabled"}>${esc(t("ag_start"))}</button>${S.online ? "" : `<p class="note">${esc(t("fd_go_online"))}</p>`}`)
      : `<p>${esc(t("tc_until", { time: clock(s.ends) }))}</p>${sheetHtml({ t, esc: (x) => esc(String(x ?? "")), act: `qpress:${p.id}:`, input: `q:${p.id}:` }, BANK.sheet(p.id, l), TYPED)}<button class="primary" data-act="qhand:${p.id}">${esc(t("sch_q_hand_in"))}</button>`;
    return card(`q${p.id}`, w.title === w.subject ? w.title : `${w.title} · ${w.subject}`, body);
  }).join("");
}
function sendHeld(): boolean { if (!S.online) return false; for (const x of DONE) TEACH.handIn(x.work, x.learner, "online", x.day); DONE = []; if (!HELD.length) return false; for (const h of HELD) BANK.handIn(h.paper, h.learner, h.answers, nowS(), /,/.test((1.5).toLocaleString(C.locale())) ? "," : "."); HELD = []; return true; }
function plan(): string {
  if (!may()) return `<p class="note">${esc(t("fam_nothing"))}</p>`;
  const ex = TIME.exams.filter((e) => e.takers.includes(S.child) && e.date > E.today()), cls = E.cls(E.learner(S.child)?.cls ?? ""), l = saRevision(ex.map((e) => ({ subject: e.paper, day: e.date, bp: cls ? E.subject(S.child, cls.id, e.paper, TERM).bp : null })), E.today(), [...REST]) ?? [];
  if (!ex.length) return `${homework()}${quizzes()}${afterSchool()}<p class="note">${esc(t("fam_no_exams"))}</p>`;
  return `${homework()}${quizzes()}${afterSchool()}<p class="note">${esc(t("fam_plan_note"))}</p>${card("ex", t("sch_exam"), ul([...ex].sort((a, b) => (a.date < b.date ? -1 : 1)).map((e) => row(e.paper, `${date(e.date)} · ${hour(e.from)}`))))}
    ${card("rest", t("fam_rest"), `<div class="days" role="group" aria-label="${esc(t("fam_rest"))}">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<button class="secondary" data-act="rest:${i}" aria-pressed="${REST.has(i)}">${esc(weekday(i))}</button>`).join("")}</div>`)}
    ${card("days", t("fam_plan"), ul(l.map((x) => row(date(x.day), x.subject, x.last ? `<span class="tag">${esc(t("fam_eve"))}</span>` : ""))))}`;
}
/** The family's own statement. Paying is a link the provider answers; until then nothing counts as paid, and nothing is paid offline. */
function fees(): string {
  const s = FEES.statement(ME); if (!s || !s.bills.length) return `<p class="note">${esc(t("fam_nothing"))}</p>${purse()}`;
  const home = E.guardians.find((g) => g.person === ME)!.household, wait = FEES.pays.find((p) => p.family === home && p.state === "sent"), due = FEES.dues(home), first = due[0];
  return `${card("owe", t("sch_to_pay"), `<p class="big">${esc(C.money(s.owed))}</p>${wait ? `<p>${esc(t("fam_pay_wait"))}</p>` : first ? `<button class="primary" data-act="pay:${first.amount}"${S.online ? "" : " disabled"}>${esc(t("of_do_pay_all"))} · ${esc(C.money(first.amount))}</button>${S.online ? "" : `<p class="note">${esc(t("fd_go_online"))}</p>`}` : ""}`)}
    ${due.length ? card("due", t("cs_f_due"), ul(due.map((d) => row(name(d.learner), date(d.due), `<span class="tag">${esc(C.money(d.amount))}</span>`)))) : ""}
    ${s.bills.map((b, i) => card(`b${i}`, name(b.learner), ul([...b.lines.map((x) => row(x.name, "", `<span class="tag">${esc(C.money(x.amount))}</span>`)), row(t("of_total"), "", `<span class="tag">${esc(C.money(b.total))}</span>`)]))).join("")}${purse()}`;
}
const SCHOOL_NAMES: Record<string, string> = { tia: "Tia", ben: "Ben" };
AROUND = new FamilyAround({ t, esc, E: () => E, A: () => ROUND, O: () => OWN, me: () => ME, child: () => S.child, kids: () => mine(), name: (id) => name(id) || SCHOOL_NAMES[id] || id, exams: () => TIME.exams, online: () => S.online, money: (n) => C.money(n), date, hour, weekday, card, row, ul, said: (r) => { NOTE = r.ok ? { ok: true, text: t("acl_ok_kept") } : { ok: false, text: t(r.why === "time_taken" ? "sch_ar_why_taken" : r.why === "time_two" ? "sch_ar_why_same" : r.why === "own_none" ? "sch_ow_why_none" : r.why === "too_late" ? "sch_why_answer" : "sch_why_not_allowed") }; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; } });
/** The child's own page, on the guardian's phone: today's lessons, homework, their own marks and points. No fees and no letters. */
/** The courses of a term for an older learner, with what each adds and what a teacher advises (ts/src/schoolroom.ts). */
function coursesSample(l: string): void {
  const add = (code: string, name: string, day: number, credits: number, needs: string[] = []): string => PATHS.addCourse("ama", { term: TERM, code, name, credits, places: 12, teacher: "tia", times: [{ day, from: 840, to: 900 }], needs }).id!;
  add("M1", t("sch_z_eg"), 0, 20); const p = add("P1", t("sch_y_pack_eg"), 2, 10); add("M2", `${t("sch_z_eg")} 2`, 3, 20, ["M1"]); PATHS.addAim("ama", t("sch_z_aim_eg"), 60, ["M1", "M2"]); FITS.advise("tia", p, l, t("sch_rm_advice_eg"));
}
function courses(): string {
  const l = S.child, a = PATHS.aims[0]; if (!a) return ""; const name = (id: string): string => PATHS.courses.find((c) => c.id === id)!.name, off = S.online ? "" : ` disabled data-why="${esc(t("offline"))}"`;
  const mineNow = PATHS.courses.filter((c) => c.term === TERM && c.in.includes(l)).map((c) => row(c.name, "", `<button class="secondary" data-act="cleave:${c.id}"${off}>${esc(t("sch_z_leave"))}</button>`));
  const open = FITS.fits(l, TERM, a.id).map((x) => { const say = x.stop === "needs" ? `${t("sch_z_needs")}: ${x.missing.map((m) => PATHS.courses.find((c) => c.code === m)?.name ?? m).join(", ")}` : x.stop === "clash" ? t("sch_z_why_clash") : x.stop === "have_it" ? t("sch_z_why_have") : x.stop === "full" ? t("sch_why_place") : `${t("sch_z_credits")}: ${x.credits}${x.must ? ` · ${t("sch_rm_must")}` : ""}`;
    return `${row(name(x.course), say, x.stop ? "" : `<button class="secondary" data-act="cpick:${x.course}"${off}>${esc(t("fam_choose"))}</button>`)}${x.advice.map((y) => `<li class="mrow"><div><span dir="auto">${esc(y.words)}</span><span><bdi>${esc(SCHOOL_NAMES[y.by] ?? "")}</bdi></span></div></li>`).join("")}`; });
  return `${mineNow.length ? card("mycourses", t("sch_z_title"), ul(mineNow)) : ""}${card("fit", t("sch_rm_fit"), ul(open))}`;
}
function kid(): string {
  const l = S.child, cls = E.learner(l)?.cls ?? "", day = E.today(), d = TIME.day(day, { cls }), c = E.view(ME, l)?.cards.at(-1), m = KIN.merit(ME, l);
  return `<p class="note">${esc(t("fam_kid_note", { name: name(l) }))}</p>${card("less", t("fam_lessons"), ul([...d].sort((a, b) => a.period - b.period).map((x) => row(x.subject, SCHOOL_NAMES[x.cover ?? x.teacher] ?? "", `<span class="tag">${x.period}</span>`)), t("fam_no_lessons")))}${homework()}${courses()}${c ? card("marks", t("of_page_sch_marks"), ul(c.subjects.map((s) => row(s.subject, "", `<span class="tag">${esc(s.bp === null ? "–" : share(s.bp))}</span>`)))) : ""}${m?.list.length ? card("good", t("sch_g_title"), `<p class="big">${m.total}</p>${ul(m.list.map((x) => row(x.why, date(x.day), `<span class="tag">+${x.points}</span>`)))}`) : ""}<button class="secondary" data-act="view:today">${esc(t("fam_kid_back"))}</button>`;
}
const FAM_TABS: readonly [View, string, string][] = [["today", "of_page_sch_today", "ui-home"], ["card", "of_page_sch_cards", "ui-doc"], ["plan", "fam_plan", "ui-check"], ["around", "fam_around", "ui-bell"], ["fees", "of_page_sch_fees", "ui-user"]];
const PATH: Record<View, string> = { today: "/school", card: "/school/cards", plan: "/school/plan", around: "/school/around", kid: "/school/child", fees: "/school/fees" };

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0;
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const tab = FAM_TABS.find(([v]) => v === S.view) ?? FAM_TABS[0]!, body = S.view === "around" ? AROUND!.html() : S.view === "kid" ? kid() : S.view === "card" ? report() : S.view === "plan" ? plan() : S.view === "fees" ? fees() : today();
  el.innerHTML = `<header class="rtop"><strong>${esc(t("fam_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(S.view === "kid" ? name(S.child) : t(tab[1]))}</h2>${says()}${S.view === "fees" || S.view === "kid" ? "" : kids()}${body}<p class="note">${esc(t("fam_sample"))}</p></div>
    ${S.view === "kid" ? "" : `<nav class="mtabs" aria-label="${esc(t("fam_title"))}" data-order="fixed" data-why="most_used">${FAM_TABS.map(([v, k, i]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : "false"}">${icon(i)}<span>${esc(t(k))}</span></button>`).join("")}</nav>`}`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://account.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"), l = S.child; NOTE = null;
  const said = (r: { ok: boolean; why?: string }): void => { NOTE = r.ok ? { ok: true, text: t("acl_ok_kept") } : { ok: false, text: t(r.why === "someone_on_board" ? "sch_why_on_board" : r.why === "name" ? "crl_why_name" : r.why === "kept_away" ? "sch_why_away" : "sch_why_not_allowed") }; };
  if (k === "view" || k === "qstart" || k === "qhand") { const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }   // the answer to a tap starts at the top
  if (k === "ar") AROUND!.act(a.slice(3));
  else if (k === "view") S.view = v as View;
  else if (k === "child") S.child = v;
  else if (k === "rest") { const n = Number(v); if (REST.has(n)) REST.delete(n); else REST.add(n); }
  else if (k === "name") { const r = CARE.name(ME, l, FETCH.trim()); said(r); if (r.ok) FETCH = ""; }
  else if (k === "unname") said(CARE.unname(ME, l, v));
  else if (k === "npgive" && S.online) { NAMES.give("school_enrolment", v, ME); said({ ok: true }); }
  else if (k === "npstop" && S.online) { NAMES.stop("school_enrolment", v, ME); said({ ok: true }); }
  else if (k === "agree") said(CARE.agree(ME, l, v as "bus" | "health"));
  else if (k === "stop") said(CARE.stopAgree(ME, l, v as "bus" | "health"));
  else if (k === "spon" && S.online) said(HELP.agree(ME, v, a.endsWith(":yes")));
  else if (k === "lead" && S.online) said(WIDE.agreeLeader(ME, v, a.endsWith(":yes")));
  else if (k === "plan" && S.online) { const x = a.split(":")[2] ?? "", p = WIDE.plans.find((y) => y.id === v), r = x === "sent" ? WIDE.sent(ME, v) : x === "yes" || x === "no" ? WIDE.answered(ME, v, x === "yes") : x === "take" ? WIDE.take(ME, v) : x === "drop" ? WIDE.drop(ME, v) : WIDE.paperIn(ME, v, p?.papers[Number(x.slice(1))]?.name ?? ""); NOTE = r.ok ? { ok: true, text: t("acl_ok_kept") } : { ok: false, text: t(r.why === "papers" ? "sch_j_why_papers" : r.why === "one_taken" ? "sch_j_why_one" : r.why === "too_late" ? "sch_why_answer" : "sch_why_not_allowed") }; }
  else if (k === "askm" && S.online) { const r = PATHS.appeal(ME, l, ASK.work, ASK.why); NOTE = r.ok ? { ok: true, text: t("fam_mark_wait") } : { ok: false, text: t(r.why === "reason_missing" ? "ct_why_reason" : "sch_why_not_allowed") }; if (r.ok) ASK = { work: "", why: "" }; }
  else if (k === "cpick" && S.online) { const r = PATHS.choose(ME, v, l); said(r); if (r.ok && r.waiting) NOTE = { ok: true, text: t("sch_z_onlist") }; }
  else if (k === "cleave" && S.online) said(PATHS.drop(ME, v, l));
  else if (k === "sign" && S.online) said(LIFE.sign(ME, v));
  else if (k === "away" && S.online) { const from = AWAY.from || dayAt(0), to = AWAY.to && AWAY.to >= from ? AWAY.to : from, r = LIFE.sayAway(ME, l, from, to, AWAY.why); NOTE = r.ok ? { ok: true, text: t("acl_ok_kept") } : { ok: false, text: t(r.why === "reason_missing" ? "ct_why_reason" : "sch_why_not_allowed") }; if (r.ok) AWAY = { from: "", to: "", why: "" }; }
  else if ((k === "payin" || k === "limit") && S.online) { const n = minor(PURSE[k === "limit" ? "limit" : "add"]), r = n === null ? { ok: false } : k === "limit" ? LIFE.setLimit(ME, l, n) : LIFE.payIn(ME, l, n); NOTE = r.ok ? { ok: true, text: t(k === "limit" ? "acl_ok_kept" : "fam_pay_wait") } : { ok: false, text: t("sch_why_figure") }; if (r.ok) { PURSE[k === "limit" ? "limit" : "add"] = ""; S.ticks = 0; } }
  else if (k === "hand") { DONE.push({ work: v, learner: l, day: E.today() }); sendHeld(); }
  else if (k === "seen" && S.online) KIN.seen(ME, v);
  else if (k === "ask" && S.online) said(KIN.answer(ME, v, l, a.endsWith(":yes")));
  else if (k === "lost" && S.online) said(KIN.stop(ME, l));
  else if (k === "lpyes" && S.online) said(TEACH.agree(ME, v));
  else if (k === "qstart" && S.online) { const x = BANK.start(v, l, nowS()); if (!x.ok) NOTE = { ok: false, text: t("sch_why_quiz_open") }; TYPED = {}; AT = {}; }
  else if (k === "qpress") { const [, p = "", q = "", i = ""] = a.split(":"), x = BANK.sheet(p, l).find((y) => y.id === q); if (x) { sheetPress(TYPED, x, Number(i)); AT[q] = nowS(); } }
  else if (k === "qhand") { HELD.push({ paper: v, learner: l, answers: Object.fromEntries(BANK.sheet(v, l).flatMap((q) => { const x = sheetAnswer(q, TYPED[q.id]); return x === null ? [] : [[q.id, { a: x, at: AT[q.id] ?? nowS() }]]; })) }); TYPED = {}; AT = {}; sendHeld(); }
  else if (k === "pay" && S.online) { FEES.pay(ME, E.guardians.find((g) => g.person === ME)!.household, Number(v), "link"); S.ticks = 0; }
  draw();
}
const STATES = ["today", "absent", "home", "limited", "card", "no_card", "plan", "no_exams", "quiz", "quiz_on", "quiz_back", "home_days", "learning_plan", "messages", "urgent", "small_child", "leave_pass", "sponsor", "leader", "mark_asked", "after", "times", "clubs", "drawn", "trip_help", "shop", "kid", "courses", "fees", "money_ahead"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), STATES, (k) => { const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; seed(k); S.view = k === "card" || k === "no_card" || k === "mark_asked" ? "card" : k === "plan" || k === "after" || k === "home_days" || k === "no_exams" || k.startsWith("quiz") ? "plan" : k === "fees" || k === "money_ahead" ? "fees" : k === "kid" || k === "courses" ? "kid" : ["times", "clubs", "drawn", "trip_help", "shop"].includes(k) ? "around" : "today"; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.id === "fetch") FETCH = plain(i.value).slice(0, 60);
    const r = /^ar:(\w+)$/.exec(i.dataset["in"] ?? ""); if (r) { AROUND!.f[r[1]!] = i.type === "checkbox" ? String(i.checked) : plain(i.value).slice(0, 40); if (r[1] === "teacher") draw(); }
    const w = /^(away|purse|askm):(\w+)$/.exec(i.dataset["in"] ?? ""); if (w) { if (w[1] === "askm") ASK[w[2] as "why"] = plain(i.value).slice(0, 300); else if (w[1] === "away") AWAY[w[2] as "why"] = plain(i.value).slice(0, 200); else PURSE[w[2] as "add"] = plain(i.value).slice(0, 14); }
    const q = /^q:([^:]+):([^:]+)(?::(\d+))?$/.exec(i.dataset["in"] ?? ""); if (q) { const x = BANK.sheet(q[1]!, S.child).find((y) => y.id === q[2]); if (x) { if (q[3] === undefined) TYPED[x.id] = plain(i.value).slice(0, 2_000); else sheetPlace(TYPED, x, Number(q[3]), i.value); AT[x.id] = nowS(); } } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang" || c.dataset["ctl"] === "country") seed(); if (c.dataset["ctl"] === "turn") turnNow(); sendHeld(); draw(); });
  // the sandbox provider answers a waiting payment after a moment, only while the phone is online
  window.setInterval(() => { S.ticks += 1; const p = FEES.pays.find((x) => x.state === "sent"); if (p && S.online && S.ticks > 4) { FEES.providerAnswer(p.id, true); draw(); } const m = LIFE.moves.find((x) => x.state === "waiting"); if (m && S.online && S.ticks > 4) { LIFE.answer(m.id, true); draw(); } }, 700);
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view", "child"], draw: () => { NOTE = null; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
