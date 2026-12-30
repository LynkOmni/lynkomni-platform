/** LynkProperty on a person's own phone (build section 9B; SIX SERVICES UPDATE; account.lynkomni.com/home). A tenant reads and signs their
 *  agreement, pays the rent, follows the deposit and their repairs, says when somebody may come in and ends the agreement with the notice
 *  it asks for. An owner sees what their share of a place brought in and what it cost, never who lives there. Everything runs on the real
 *  engines (LiveProperty, LiveUpkeep). A payment counts only when the provider confirms it; LynkOmni never holds a deposit. Sample data
 *  only. */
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
import { PROPERTY } from "../../../ts/src/property.generated.js";
import { LiveProperty, letAdd, letMonths } from "../../../ts/src/propertylive.js";
import type { LetLease, LetRes, LetTerms } from "../../../ts/src/propertylive.js";
import { LiveTogether, LiveUpkeep } from "../../../ts/src/propertycare.js";
import type { LcJob, LcKind } from "../../../ts/src/propertycare.js";
import { check, handleFieldHtml } from "../../../ts/src/usernames.js";
import { LiveSpace } from "../../../ts/src/propertyspace.js";
import { LiveAhead } from "../../../ts/src/propertyahead.js";
import { LiveNamePass, npOwnHtml } from "../../../ts/src/namepass.js";
import { LiveDoors } from "../../../ts/src/propertydoors.js";
import { chatToEnd } from "../../../ts/src/chatview.js";
import { LiveTenant } from "../../../ts/src/tenantlive.js";
import { LivePropertyLinks, LkSandboxInsurer } from "../../../ts/src/propertylinks.js";
import { LiveHomeDesk } from "../../../ts/src/homedesk.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml } from "../../../ts/src/outputs.js";
import type { OutDoc, OutputKind } from "../../../ts/src/outputs.js";
import { hsPointsFrom, LiveHomeStart } from "../../../ts/src/homestart.js";
import { TP_FIELDS, TP_WHY, TenantPage } from "../../../ts/src/tenantpage.js";

declare const DATA: Build;
type View = "home" | "rent" | "repairs" | "building" | "own";
const S: PanelState & { view: View; ticks: number; me: string } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "home", ticks: 0, me: "Nadia" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;

const STAFF = ([["mia", "manager"], ["leo", "letting"], ["bea", "accountant"], ["cal", "caretaker"], ["olu", "owner"]] as const).map(([id, role]) => ({ id: id as string, name: id as string, role }));
const nowS = (): number => Math.floor(Date.now() / 1000), TODAY = (): string => new Date(nowS() * 1000).toISOString().slice(0, 10);
const F: Record<string, string> = {}; let HDAY = "", SURE = false, NOTE: { ok: boolean; text: string } | null = null, H: LiveProperty, CARE: LiveUpkeep, SPACE: LiveSpace, DOORS: LiveDoors, AHEAD: LiveAhead, NAMES: LiveNamePass, TEN: LiveTenant, COVERS: LivePropertyLinks, GROUP: LiveTogether, START: LiveHomeStart, DESK: LiveHomeDesk, BACK = 0;
/** The practice programme of the landlord: one point for each whole unit of money. The real one is the business's own LynkRewards, in the cloud. */
const practicePoints = () => { const n: Record<string, number> = {}, was = new Map<string, [string, number]>(); return { programme: { points: true }, join: () => ({ ok: true }), sale: (s: string, p: string, a: number) => { const g = was.get(s)?.[1] ?? Math.floor(a / 10 ** places()); if (!was.has(s)) { was.set(s, [p, g]); n[p] = (n[p] ?? 0) + g; } return { points: g }; }, refund: (s: string) => { const x = was.get(s); if (!x) return 0; was.delete(s); n[x[0]] = (n[x[0]] ?? 0) - x[1]; return x[1]; }, balance: (p: string) => n[p] ?? 0 }; };
let STARTED = false;
function seed(k = ""): void {
  NOTE = null; SURE = false; for (const x of Object.keys(F)) delete F[x];
  S.me = k === "sign" || k === "setup" ? "Rosa" : k === "deposit" ? "Karl" : k === "owner" ? "Ben" : k === "both" ? "Ann" : k === "none" ? "Zed" : "Nadia";
  BACK = 0; HDAY = TODAY(); H = new LiveProperty(STAFF.map((s) => ({ ...s })), () => HDAY); CARE = new LiveUpkeep(H, nowS); SPACE = new LiveSpace(H); AHEAD = new LiveAhead(H, nowS); NAMES = new LiveNamePass(() => HDAY, () => null); TEN = new LiveTenant(H, CARE, nowS); COVERS = new LivePropertyLinks(H, AHEAD, { insurer: new LkSandboxInsurer(), insurerOn: () => true, now: nowS }); if (k !== undefined && STARTED) PAGE_T.reset(); STARTED = true; DOORS = new LiveDoors(H, CARE, AHEAD, (lock) => (k === "lockaway" && lock !== "S-1" ? null : "open"));
  const end = HDAY, first = `${end.slice(0, 7)}-01`, start = letMonths(first, -3), cur = C.pack().currency, unit = 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 0), add = (name: string, owner: string): string => H.addPlace("mia", { name, kind: "building", currency: cur, country: S.country || "XX", owners: [{ owner, bp: 6000 }, { owner: "Ben", bp: 4000 }], from: start, fee_bp: 800, keep: 0, cost_limit: 150 * unit }).id!;
  const place = add("River House", "Ann"), far = add("Hill House", "Eve"), u = (p: string, name: string): string => H.addUnit("mia", { place: p, name, kind: "home", area: 5200 }).id!, a1 = u(place, "A1"), a2 = u(place, "A2"), a3 = u(place, "A3"), b1 = u(far, "B1");
  { const R = practicePoints(); START = new LiveHomeStart(H, hsPointsFrom(() => R, () => HDAY, () => cur)); START.set("mia", place, { service: "water", way: "in_rent" }); START.set("mia", place, { service: "power", way: "yours", company: "Volta", note: t("prp_st_eg") }); START.set("mia", place, { service: "internet", way: "yours", company: "Netline" }); START.offer("mia", place, true); }
  GROUP = new LiveTogether(H, place, nowS); GROUP.setWeights("mia", { [a1]: 1, [a2]: 1, [a3]: 1 }, { [a1]: "Ann", [a2]: "Ben", [a3]: "Ann" });
  const room = GROUP.addSpace("mia", t("prp_shared_area"), 4, 2).id!;
  const terms = (x: string, who: string, o: Partial<LetTerms> = {}): LetTerms => ({ unit: x, tenants: [who], kind: "home", from: start, to: null, rent: 900 * unit, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 900 * unit, notice_days: 30, rise: { kinds: ["percent"], told_days: 30, months_between: 3, cap_bp: 500 }, late: null, words: t("prp_nothing_kept_back_before"), ...o });
  const write = (d: LetTerms, sign = true): string => { const id = H.write("leo", d).id!; H.agree(id, "mia"); if (sign) for (const x of d.tenants) H.sign(id, x, H.hash(H.lease(id)!)); return id; };
  HDAY = start; const mine = write(terms(a1, "Nadia", k === "share" ? { tenants: ["Nadia", "Omar"] } : {})), gone = write(terms(a3, "Karl", { to: letAdd(first, -1) })), hers = write(terms(b1, "Ann", { rent: 700 * unit, deposit: 700 * unit })), all = [mine, gone, hers];
  for (const [i, l] of all.entries()) H.takeDeposit("bea", l, H.lease(l)!.deposit, "scheme", `S-102${i + 1}`);
  for (let m = 0; m <= 3; m++) { const f = letMonths(start, m); if (f > end) break; HDAY = f; H.billAll("bea"); for (const l of all) { const owed = H.bills.filter((x) => x.lease === l).reduce((n, x) => n + H.open(x), 0); if (owed > 0 && (m < 3 || k === "paid")) H.pay("bea", l, owed, "cash"); } }
  HDAY = end; write(terms(a2, "Rosa", { from: letAdd(end, 10), rent: 1100 * unit, deposit: 1100 * unit }), k === "setup");
  { DESK = new LiveHomeDesk(H, nowS); const w = DESK.ask("Nadia", mine, t("prp_dk_wish_eg")).id; if (w) DESK.answer("mia", w, true, t("prp_dk_say_eg")); const p = DESK.addPaper("leo", place, { title: t("prp_dk_house_eg"), text: t("prp_dk_house_text") }).id; if (p) DESK.okPaper("mia", p); DESK.call("mia", GROUP, { what: t("prp_dk_meet_eg"), where: t("prp_shared_area"), at: (Math.floor(nowS() / 86_400) + 14) * 86_400 + 18 * 3600, agenda: [t("prp_new_roof"), t("prp_garden")] }); H.askOwners("bea", place, 500 * unit, t("prp_new_roof"), letAdd(end, 20)); for (const x of H.putins) H.approveAsk(x.id, "mia"); }
  DOORS.add("mia", { place, name: t("prp_k_street"), lock: "S-1" }); DOORS.add("mia", { place, unit: a1, name: "A1", lock: "S-2" });
  TEN.post("mia", { place, kind: "ordinary", title: t("prp_n_eg_title"), text: t("prp_n_eg"), until: letAdd(end, 6) }); TEN.okNotice(TEN.notices[0]!.id, "olu"); if (k === "building") TEN.post("cal", { place, kind: "urgent", title: t("prp_water_coming_in"), text: t("prp_n_eg_now"), until: letAdd(end, 1) });
  { const at = (Math.floor(nowS() / 86_400) + 1) * 86_400 + 15 * 3600; if (k === "building") GROUP.book(room, a1, "Nadia", at + 86_400, at + 93_600); }
  { const at = (Math.floor(nowS() / 86_400) + 5) * 86_400 + 14 * 3600, e = TEN.addEvent("mia", { place, title: t("prp_e_eg"), text: t("prp_e_eg_text"), from: at, to: at + 7200 }).id!; TEN.okEvent(e, "olu"); if (k === "insured") { TEN.come("Nadia", e, 2); COVERS.askCover("Nadia", "things", mine); insurer(); } }
  if (k === "auto") { TEN.askStanding("Nadia", mine, 1000 * unit); TEN.standingAnswer("Nadia", mine, true); TEN.runStanding(); }
  if (k === "share") TEN.split("Omar", mine, [{ person: "Nadia", bp: 6000 }, { person: "Omar", bp: 4000 }]);
  if (k === "change") { H.addPage("leo", mine, { from: letMonths(first, 2), rent: 880 * unit, words: t("prp_c_eg") }); H.agreePage(mine, 0, "mia"); }
  if (k === "look") { NAMES.give("lease", mine, "Nadia"); CARE.look("cal", { unit: a1, kind: "move_in", items: [{ room: t("of_dept_kitchen"), item: t("prp_door_window"), found: "good", note: "", photos: [] }, { room: t("of_dept_kitchen"), item: t("prp_plumbing"), found: "worn", note: t("prp_tap_drips"), photos: [] }] }); }
  if (k === "owner") AHEAD.offer("Vera", { place, amount: 98_000 * unit, words: "", ends: letMonths(end, 1) });
  if (k === "write") { PAGE_T.C.write("Nadia", mine, null, t("prp_ht_eg"), t, true); PAGE_T.C.tick(true); PAGE_T.C.answer("mia", PAGE_T.C.threads[0]!.id, t("prp_ht_eg_2"), t, true); PAGE_T.C.tick(true); PAGE_T.act("write:"); }
  if (k === "choice") { SPACE.addChoice("mia", { lease: mine, kind: "renew", unit: null, tell_from: end, tell_to: letAdd(end, 30), words: t("prp_o_eg") }); }
  if (k === "guest" || k === "lockaway") { DOORS.guest("Nadia", DOORS.doors[1]!.id, "omar.k", end, letAdd(end, 2)); DOORS.open("omar.k", DOORS.doors[1]!.id); DOORS.open("mia", DOORS.doors[1]!.id); }
  if (k === "rise") { const r = H.prepareRise("leo", mine, { from: letMonths(first, 3), kind: "percent", bp: 300 }); if (r.id) H.approveRise(mine, r.id, "mia"); }
  H.keepBack("bea", gone, { reason: "damage", amount: 75 * unit, was: t("prp_door_whole"), is: t("prp_door_broken") }); H.okKeep(gone, 0, "mia"); H.giveBack("mia", gone);
  const c = H.cost("bea", { place, kind: "insurance", what: t("prp_building_insurance"), amount: 80 * unit, day: end }); if (c.id) H.okCost(c.id, "mia");
  const p = H.preparePayout("bea", place, k === "owner" ? "Ben" : "Ann", 300 * unit); if (p.id) H.approvePayout(p.id, "mia");
  const wk = CARE.addWorker("cal", { name: "Pia", does: ["plumbing", "flood"], insured_to: letAdd(end, 200), licence_to: null }).id!, tap = CARE.report("Nadia", { place, unit: a1, kind: "plumbing", what: t("prp_tap_drips") }).id!; CARE.give(tap, "cal", wk);
  const at = (Math.floor(nowS() / 86_400) + 2) * 86_400 + 10 * 3600; CARE.visit(tap, "cal", at, at + 7200);
  if (k === "fixed") { CARE.sayYes(tap, "Nadia"); CARE.finish(tap, wk, { note: t("prp_new_tap"), cost: 80 * unit }); } if (k === "danger") CARE.report("Nadia", { place, unit: a1, kind: "flood", what: t("prp_water_under_sink") });
}
/** The practice insurer's answers: an offer first, then its confirmation. A real one is written by the cloud alone. */
function insurer(): boolean { const c = COVERS.covers.find((x) => x.state === "asked" || x.state === "taken"), d = TODAY(); if (!c) return false; if (c.state === "asked") COVERS.offered(c.id, { price: Math.round((H.lease(c.lease)?.rent ?? 0) / 90), every: "month", covers: t("hom_ins"), insurer: `${t("fa_f_insurer")} A`, until: letAdd(d, 14) }); else COVERS.confirmed(c.id, d, letAdd(d, 365)); return true; }
const date = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`)), when = (s: number): string => `${C.date(s * 1000)}, ${C.clock(s * 1000)}`;
const share = (bp: number): string => new Intl.NumberFormat(C.locale(), { style: "percent", maximumFractionDigits: 2 }).format(bp / 10_000);
const row = (a: string, b: string, more = ""): string => `<li class="mrow"><div><strong dir="auto">${esc(a)}</strong>${b ? `<span dir="auto">${esc(b)}</span>` : ""}</div>${more}</li>`;
const tag = (x: string): string => `<span class="tag">${esc(x)}</span>`, money = (n: number): string => C.money(n);
const card = (id: string, title: string, body: string): string => `<section class="mcard" aria-labelledby="h_${id}"><h3 id="h_${id}">${esc(title)}</h3>${body}</section>`;
const ul = (rows: string[]): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="note">${esc(t("hom_nothing"))}</p>`);
const btn = (a: string, word: string, kind = "secondary", off = false): string => `<button class="${kind}" data-act="${a}"${off ? " disabled" : ""}>${esc(word)}</button>`;
const box = (id: string, label: string, eg: string, more = ""): string => `<label class="mfield" for="${id}"><span>${esc(t(label))}</span><input id="${id}" value="${esc(F[id] ?? "")}" placeholder="${esc(t("of_grid_eg", { x: eg }))}" autocomplete="off"${more}></label>`;
const says = (): string => (NOTE ? noticeHtml(t, NOTE.ok ? { level: "success", text: NOTE.text } : { level: "warning", text: NOTE.text, how: t("fd_check_retry") }) : "");
const mine = (): LetLease[] => H.tenantSees(S.me).leases, lease = (): LetLease | undefined => mine().find((l) => H.state(l) === "running") ?? mine().at(-1);
const where = (l: LetLease): string => `${H.placeOf(l).name} · ${H.unit(l.unit)!.name}`;
const offline = (): string => (S.online ? "" : `<p class="note">${esc(t("fd_go_online"))}</p>`);
const PH_REPAIR: Record<LcKind, string> = { gas: "prp_gas_smell", fire: "prp_fire", flood: "prp_water_coming_in", no_power: "prp_no_power", no_water: "prp_no_water", locked_out: "prp_locked_out", heating: "prp_heating", plumbing: "prp_plumbing", electric: "prp_electric", appliance: "prp_appliance", door_window: "prp_door_window", pest: "prp_pests", shared_area: "prp_shared_area", other: "acl_bk_other" };
const PH_JOB: Record<string, string> = { new: "of_stage_new", given: "prp_given_out", done: "of_done", closed: "bu_o_closed" };
const PH_HELD: Record<string, string> = { scheme: "prp_licensed_scheme", landlord_account: "prp_landlords_own_separate_account", guarantee: "prp_guarantee" };
/** Danger comes first on every page until the job is done. */
const danger = (): string => { const j = CARE.tenantJobs(S.me).find((x) => x.haste === "urgent" && (x.state === "new" || x.state === "given")); return j ? alertNoteHtml(t, { word: "urgent", text: t("hom_danger", { what: t(PH_REPAIR[j.kind]) }), how: t("hom_danger_how") }) : ""; };

/** The second at an hour of a day, on this country's clock. */
const secondsAt = (day: string, hour: number): number => { const tz = C.pack().tz, want = Date.parse(`${day}T00:00:00Z`) + hour * 3_600_000, as = (ms: number): number => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(ms).map((x) => [x.type, x.value])); return Date.parse(`${p["year"]}-${p["month"]}-${p["day"]}T${p["hour"]}:${p["minute"]}:00Z`); }; return Math.round((want - (as(want) - want)) / 1000); };
const places = (): number => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 0;
const said = (r: LetRes, word = "acl_ok_kept"): boolean => { NOTE = { ok: r.ok, text: t(r.ok ? word : PH_WHY[r.why ?? ""] ?? TP_WHY[r.why ?? ""] ?? "prp_check_what_you_typed") }; return r.ok; };
const PAGE_T: TenantPage = new TenantPage({ t, esc, f: F, H: () => H, care: () => CARE, T: () => TEN, L: () => COVERS, X: () => START, D: () => DESK, g: () => GROUP, me: () => S.me, lease: () => lease(), online: () => S.online, money, date, when, clock: (s) => C.clock(s * 1000), share, seconds: secondsAt, decimals: places, doc: () => ({ lang: S.lang, dir: document.getElementById("screen")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr" }), card, row, ul, btn, box, tag, said, redraw: () => draw() });
function home(): string {
  const l = lease(); if (!l) return `<p class="note">${esc(t("hom_none"))}</p>`;
  const st = H.state(l), signed = !!l.signed[S.me], end = H.ends(l), rise = l.rises.find((r) => r.ok && r.told && r.from > H.today()), dep = H.deposits.find((d) => d.lease === l.id);
  const facts = ul([row(t("prp_rent_each_month"), "", tag(money(H.rentOn(l, H.today() < l.from ? l.from : H.today())))), row(t("so_f_promo_from"), "", tag(date(l.from))), ...(end ? [row(t("so_f_promo_to"), "", tag(date(end)))] : []), row(t("prp_rent_deposit"), "", tag(money(l.deposit))), row(t("ct_f_notice"), "", tag(String(l.notice_days))), ...l.extras.map((x) => row(x.name, "", tag(money(x.amount)))), ...(l.rise?.cap_bp ? [row(t("prp_highest_rise_in_year"), "", tag(share(l.rise.cap_bp)))] : []), ...(l.late ? [row(t("prp_late_fee"), "", tag(l.late.amount !== null ? money(l.late.amount) : share(l.late.bp ?? 0)))] : [])]) + `<p dir="auto">${esc(l.words)}</p>`;
  const leave = st !== "running" ? "" : l.notice ? card("leave", t("hom_leave"), `<p>${esc(t("hom_left", { day: date(l.notice.last) }))}</p>`) : card("leave", t("hom_leave"), `<p class="note">${esc(t("hom_leave_note", { n: l.notice_days }))}</p>${box("last", "so_f_promo_to", letAdd(H.today(), l.notice_days + 5), ' inputmode="numeric"')}${SURE ? `<p>${esc(t("hom_leave_sure"))} ${esc(/^\d{4}-\d\d-\d\d$/.test(F["last"] ?? "") ? date(F["last"]!) : "")}</p><div class="days">${btn("leaveyes", t("hom_leave_yes"), "primary", !S.online)}${btn("leaveno", t("acl_no"))}</div>` : btn("leave", t("hom_leave"), "secondary", !S.online)}${offline()}`);
  const kept = (dep?.less ?? []).map((x, i) => ({ x, i })).filter(({ x }) => x.ok);
  return `${signed ? PAGE_T.moving(l) + PAGE_T.setup(l) : ""}${card("deal", where(l), `${facts}${signed ? "" : `<p class="note">${esc(t("hom_read"))}</p>${btn(`sign:${l.id}`, t("hom_sign"), "primary", !S.online)}${offline()}`}`)}
    ${card("legal", t("np_title"), npOwnHtml(t, NAMES, "lease", l.id, S.me, { day: date, online: S.online, back: !signed }))}${looks(l)}
    ${changes(l)}${PAGE_T.wishes(l)}${rise ? card("rise", t("prp_rent_rises_2"), `<p>${esc(t("hom_rise", { amount: money(rise.rent), day: date(rise.from) }))}</p>`) : ""}
    ${dep ? card("dep", t("prp_rent_deposit"), `${ul([row(t("prp_held_at"), dep.ref, tag(t(PH_HELD[dep.held]!))), ...dep.back.map((b) => row(t("prp_given_back"), date(b.day), tag(money(b.amount))))])}${kept.map(({ x, i }) => `<div class="mask"><p><strong>${esc(t("hom_kept"))}: ${esc(money(x.amount))}</strong></p><p dir="auto">${esc(x.was)} → ${esc(x.is)}</p>${x.says === "disagree" ? `<p class="note">${esc(t("hom_said_no"))}</p>` : x.says ? `<p class="note">${esc(t("gd_agree"))}</p>` : `<div class="days">${btn(`say:${i}:1`, t("gd_agree"))}${btn(`say:${i}:0`, t("hom_disagree"))}</div>`}</div>`).join("")}<p class="note">${esc(t("hom_deposit_safe"))}</p>`) : ""}${choices(l)}${doors(l)}${signed ? PAGE_T.things(l) : ""}${PAGE_T.papers()}${leave}`;
}
/** What was written when somebody looked round this home: the tenant signs it, with their own words beside it. */
const PH_FOUND: Record<string, string> = { good: "prp_f_good", worn: "prp_f_worn", damaged: "prp_f_damaged", missing: "prp_f_gone" };
function looks(l: LetLease): string {
  return CARE.checks.filter((c) => c.lease === l.id).map((c) => card(`look${c.id}`, t("prp_look"), `${ul(c.items.map((i) => row(`${i.room}: ${i.item}`, i.note, tag(t(PH_FOUND[i.found]!)))))}<p class="note">${esc(date(c.day))}</p>${c.signed ? `<p>${esc(t("sg_ok_signed", { name: c.signed.by }))}</p>${c.signed.note ? `<p dir="auto">${esc(c.signed.note)}</p>` : ""}` : `${box("lookn", "prp_look_note", t("prp_tap_drips"))}${btn(`look:${c.id}`, t("prp_look_sign"), "primary", !S.online)}`}`)).join("");
}
/** A page added to the agreement, which counts only once this tenant and everybody else signed it. */
function changes(l: LetLease): string {
  return l.pages.map((p, i) => ({ p, i })).filter(({ p }) => p.ok).map(({ p, i }) => card(`page${i}`, t("hom_change"), `<p dir="auto">${esc(p.words)}</p>${ul([row(t("so_f_promo_from"), "", tag(date(p.from))), ...(p.rent !== null ? [row(t("prp_rent_each_month"), "", tag(money(p.rent)))] : []), ...(p.to ? [row(t("so_f_promo_to"), "", tag(date(p.to)))] : [])])}${p.signed[S.me] ? `<p class="note">${esc(t(l.tenants.every((x) => p.signed[x]) ? "prp_c_counts" : "hom_change_wait", { day: date(p.from) }))}</p>` : `<p class="note">${esc(t("hom_change_note"))}</p>${btn(`page:${i}`, t("hom_change_sign"), "primary", !S.online)}${offline()}`}`)).join("");
}
/** What the agreement lets this tenant choose, only inside its own days. */
function choices(l: LetLease): string {
  const d = H.today(), word: Record<string, string> = { renew: "prp_o_renew", leave: "prp_o_leave", bigger: "prp_o_bigger", first_refusal: "prp_o_first", buy: "prp_o_buy" }, list = SPACE.choices.filter((c) => c.lease === l.id && (c.used || c.tell_to >= d)); if (!list.length) return "";
  return card("choice", t("hom_choices"), list.map((c) => `<div class="mask"><p><strong>${esc(t(word[c.kind]!))}</strong></p><p dir="auto">${esc(c.words)}</p><p class="note">${esc(t("prp_o_when"))}: ${esc(`${date(c.tell_from)} – ${date(c.tell_to)}`)}</p>${c.used ? `<p>${esc(t("prp_o_used", { day: date(c.used) }))}</p>` : c.tell_from <= d ? btn(`choose:${c.id}`, t("hom_choose"), "secondary", !S.online) : ""}</div>`).join(""));
}
/** The tenant's own doors: a door shows as open only when its lock said so, and nothing is kept to open later. */
function doors(l: LetLease): string {
  const mineD = DOORS.doors.filter((d) => DOORS.may(S.me, d.id) === "lives"), own = mineD.find((d) => d.unit); if (H.state(l) !== "running" || !mineD.length) return "";
  const names: Record<string, string> = { mia: "Mia", leo: "Leo", bea: "Bea", cal: "Cal" }, said: Record<string, string> = { open: "sd_h_opened", refused: "prp_k_refused", failed: "prp_k_no_answer" };
  const guests = own ? DOORS.guests(S.me).map((g) => row(`@${g.guest}`, `${date(g.from)} – ${date(g.to)}`, btn(`gback:${g.id}`, t("prp_withdraw")))) : [], log = own ? DOORS.mine(S.me).filter((x) => x.door === own.id).slice(-6).reverse().map((x) => row(x.who === S.me ? t("hom_you") : names[x.who] ?? `@${x.who}`, when(x.t), tag(t(said[x.state]!)))) : [];
  return `${card("doors", t("hom_doors"), `${ul(mineD.map((d) => row(d.name, d.unit ? "" : t("prp_shared_area"), btn(`door:${d.id}`, t("prp_open_door")))))}<p class="note">${esc(t("hom_doors_note"))}</p>`)}
    ${own ? card("guests", t("hom_guest"), `${guests.length ? ul(guests) : ""}${handleFieldHtml({ id: "guest", kind: "user", value: F["guest"] ?? "", label: t("hom_guest_who") })}${box("gfrom", "so_f_promo_from", H.today(), ' inputmode="numeric"')}${box("gto", "so_f_promo_to", letAdd(H.today(), 2), ' inputmode="numeric"')}${btn(`guest:${own.id}`, t("hom_guest_add"))}<p class="note">${esc(t("hom_guest_note", { n: PROPERTY.doors.pass_days }))}</p>`) : ""}
    ${log.length ? card("log", t("hom_log"), `${ul(log)}<p class="note">${esc(t("hom_log_note"))}</p>`) : ""}`;
}
/** The tenant's own rent. Paying is a link the provider answers; until then nothing counts as paid, and nothing is paid offline. */
function rent(): string {
  const l = lease(); if (!l) return `<p class="note">${esc(t("hom_none"))}</p>`;
  const v = H.tenantSees(S.me), open = v.bills.filter((b) => b.lease === l.id && H.open(b) > 0), owed = open.reduce((n, b) => n + H.open(b), 0), wait = v.pays.find((p) => p.lease === l.id && p.state === "sent"), credit = H.credit(l.id), part = TEN.part(S.me, l.id);
  const word: Record<string, string> = { sent: "iv_waiting_provider", confirmed: "hom_confirmed", failed: "bu_p_failed" };
  return `${card("owe", t("sch_to_pay"), `<p class="big">${esc(money(part))}</p>${part !== owed ? `<p class="note">${esc(t("hom_all_open", { amount: money(owed) }))}</p>` : ""}${wait ? `<p>${esc(t("hom_pay_wait"))}</p>` : part > 0 ? `${btn(`tp:all:${part}`, `${t("of_do_pay_all")} · ${money(part)}`, "primary", !S.online)}${offline()}` : ""}${credit > 0 ? `<p>${esc(t("prp_paid_ahead"))}: ${esc(money(credit))}</p>` : ""}`)}
    ${open.length ? card("due", t("cs_f_due"), ul(open.map((b) => row(`${date(b.from)} – ${date(b.to)}`, date(b.due), tag(money(H.open(b))))))) : ""}${wait ? "" : PAGE_T.part(l)}${PAGE_T.points(l)}${PAGE_T.auto(l)}${PAGE_T.sharing(l)}
    ${card("paid", t("hom_payments"), ul([...v.pays].filter((p) => p.lease === l.id).reverse().map((p) => row(money(p.amount), date(p.day), tag(t(word[p.state]!))))))}`;
}
function job(j: LcJob): string {
  const v = j.visit && j.state === "given" ? j.visit : null;
  return card(j.id, j.what, `<p>${esc(t(PH_REPAIR[j.kind]))} · ${esc(t(PH_JOB[j.state]!))}</p>${v ? `<p>${esc(t("hom_visit", { when: when(v.from) }))}</p>${v.yes ? `<p class="note">${esc(t("prp_tenants_yes"))}: ${esc(v.yes)}</p>` : btn(`enter:${j.id}`, t("hom_visit_yes"), "primary")}` : ""}
    ${j.done ? `<p dir="auto">${esc(j.done.note)}</p>` : ""}${j.state === "done" ? `<div class="days">${btn(`fixed:${j.id}`, t("hom_fixed"), "primary")}</div>${box("still", "hom_still", t("prp_tap_drips"))}${btn(`again:${j.id}`, t("hom_not_fixed"))}` : ""}${PAGE_T.job(j)}`);
}
function repairs(): string {
  const l = mine().find((x) => H.state(x) === "running"); if (!l) return `<p class="note">${esc(t("hom_none"))}</p>`;
  const kinds = PROPERTY.upkeep.kinds.map((k) => `<option value="${k}"${(F["kind"] ?? "plumbing") === k ? " selected" : ""}>${esc(t(PH_REPAIR[k]))}</option>`).join("");
  return `<p class="note">${esc(t("hom_visit_rule"))}</p>${[...CARE.tenantJobs(S.me)].reverse().map(job).join("")}
    ${card("new", t("prp_write_down_problem"), `<label class="mfield" for="kind"><span>${esc(t("acl_col_journal_kind"))}</span><select id="kind" data-order="fixed" data-why="safety">${kinds}</select></label>${box("what", "mk_f_wrong", t("prp_tap_drips"))}${PAGE_T.entry()}${PAGE_T.picker()}${btn("report", t("hom_send"), "primary")}`)}`;
}
/** An owner's own share of each place this month. Who lives there is never shown here. */
/** One owner's month as a paper to print or keep: the same figures as on the page. */
function ownPaper(id: string): OutDoc {
  const now = H.today(), from = letMonths(`${now.slice(0, 7)}-01`, -BACK), end = letAdd(letMonths(from, 1), -1), to = end < now ? end : now, r = H.statement(id, from, to).find((x) => x.owner === S.me)!, line = (k: string, n: number): [string, { text: string; minor: number; decimals: number }] => [t(k), { text: money(n), minor: n, decimals: places() }], word = `${H.place(id)!.name} ${from.slice(0, 7)}`;
  return { title: word, lang: S.lang, dir: document.getElementById("screen")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", file: word, about: [S.me, `${date(from)} – ${date(to)}`], sections: [{ heading: H.place(id)!.name, table: { head: [t("of_col_what"), t("of_col_amount")], num: [1], rows: [line("cs_col_before", r.opening), line("hom_came_in", r.income), line("hom_fee", r.fee), line("fa_col_costs", r.costs), line("prp_paid_out", r.paid), line("prp_dk_put", r.put), line("hom_yours", r.closing)] } }] };
}
function own(): string {
  const now = H.today(), from = letMonths(`${now.slice(0, 7)}-01`, -BACK), end = letAdd(letMonths(from, 1), -1), d = end < now ? end : now; const status: Record<string, string> = { let: "prp_let_tenant", partly: "prp_partly_let", empty: "prp_empty", off: "prp_out_use" };
  return H.ownerSees(S.me).map((id) => {
    const p = H.place(id)!, r = H.statement(id, from, d).find((x) => x.owner === S.me)!, way = H.payouts.filter((x) => x.place === id && x.owner === S.me && x.state === "sent"), jobs = CARE.jobs.filter((j) => j.place === id && j.state !== "closed"), offers = AHEAD.offersFor(S.me).filter((o) => o.place === id && o.state === "open");
    return `${card(`o${id}`, p.name, `<p>${esc(t("hom_share", { share: share(H.sharesOn(p, d).find((s) => s.owner === S.me)?.bp ?? 0) }))}</p><p class="big">${esc(money(r.closing))}</p><p class="note">${esc(t("hom_yours"))}</p>${way.map((x) => `<p>${esc(t("hom_coming"))}: ${esc(money(x.amount))}</p>`).join("")}`)}
      ${card(`m${id}`, new Intl.DateTimeFormat(C.locale(), { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${from}T12:00:00Z`)), `<p class="note">${esc(t("hom_owner_note"))}</p>${ul([row(t("hom_came_in"), "", tag(money(r.income))), row(t("hom_fee"), "", tag(money(r.fee))), row(t("fa_col_costs"), "", tag(money(r.costs))), row(t("prp_paid_out"), "", tag(money(r.paid))), ...(r.put ? [row(t("prp_dk_put"), "", tag(money(r.put)))] : [])])}<div class="days">${btn("month:1", t("prp_dk_before"))}${BACK ? btn("month:-1", t("prp_dk_after")) : ""}</div>${outputsHtml(t, esc, `ownout:${id}`)}`)}
      ${H.putins.filter((x) => x.place === id && x.owner === S.me && x.state !== "prepared").map((x) => card(`i${x.id}`, `${t("prp_dk_owner_ask")}: ${money(x.amount)}`, `<p dir="auto">${esc(x.why)}</p><p>${esc(t("cs_f_due"))}: ${esc(date(x.due))}</p>${x.state === "asked" ? btn(`putin:${x.id}`, t("prp_dk_owner_pay"), "primary", !S.online) : `<p role="status">${esc(t(x.state === "sent" ? "hom_pay_wait" : "hom_confirmed"))}</p>`}`)).join("")}
      ${id === GROUP.place ? DESK.meetingsFor(S.me, GROUP).map((m) => card(m.id, m.what, `<p>${esc(when(m.at))} · <span dir="auto">${esc(m.where)}</span></p><ul data-order="fixed" data-why="steps">${m.agenda.map((x) => `<li dir="auto">${esc(x)}</li>`).join("")}</ul>${m.notes ? `<p><strong>${esc(t("prp_dk_notes"))}</strong></p><p dir="auto">${esc(m.notes)}</p>` : ""}`)).join("") : ""}
      ${card(`u${id}`, t("prp_homes_units"), `${ul(H.roll(id, d).map((x) => row(H.unit(x.unit)?.name ?? x.unit, t(status[x.status]!), x.rent ? tag(money(x.rent)) : "")))}<p class="note">${esc(t("hom_private"))}</p>`)}
      ${offers.length ? card(`f${id}`, t("prp_offers_buy"), ul(offers.map((o) => row(o.person, o.words || date(o.ends), tag(money(o.amount)))))) : ""}
      ${jobs.length ? card(`j${id}`, t("of_page_prp_repairs"), ul(jobs.map((j) => row(t(PH_REPAIR[j.kind]), "", tag(t(PH_JOB[j.state]!)))))) : ""}`;
  }).join("");
}
const HOME_TABS: readonly [View, string, string][] = [["home", "hom_title", "ui-home"], ["rent", "of_page_prp_rent", "ui-doc"], ["repairs", "of_page_prp_repairs", "ui-check"], ["building", "hom_building", "ui-bell"], ["own", "hom_own", "ui-user"]];
const PATH: Record<View, string> = { home: "/home", rent: "/home/rent", repairs: "/home/repairs", building: "/home/building", own: "/home/property" };
/** Only the pages this person has: an owner without a home of their own here sees only their property. */
const tabs = (): typeof HOME_TABS => { const l = mine().length > 0, o = H.ownerSees(S.me).length > 0; return HOME_TABS.filter(([v]) => (v === "own" ? o : l || !o)); };

const DM = new DeviceMode(DEVICES, "rider-phone");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { if (TRAIL?.canBack()) TRAIL.back(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null, REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".phone"), screens: [$("#screen")], turn: S.turn, width: 400, sidewaysWidth: 800, shape: { width: 390, height: 844, device: "phone" } }, REFIT);
function draw(): void {
  const el = $("#screen"); if (!el) return; const keep = el.querySelector(".rbody")?.scrollTop ?? 0, has = tabs(); if (!has.some(([v]) => v === S.view)) S.view = has[0]![0];
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const tab = has.find(([v]) => v === S.view)!, body = PAGE_T.talking ? PAGE_T.chat(icon) : S.view === "rent" ? rent() : S.view === "repairs" ? repairs() : S.view === "building" ? PAGE_T.building() : S.view === "own" ? own() : home();
  el.innerHTML = `<header class="rtop"><strong>${esc(t("hom_title"))}</strong><span class="net${S.online ? "" : " off"}">${esc(t(S.online ? "online" : "offline"))}</span></header><div class="rbody" data-wait-area data-shape="list"><h2>${esc(t(tab[1]))}</h2>${danger()}${says()}${body}<p class="note">${esc(t("hom_sample"))}</p></div>
    ${has.length < 2 ? "" : `<nav class="mtabs" style="grid-template-columns:repeat(${has.length},1fr)" aria-label="${esc(t("hom_title"))}" data-order="fixed" data-why="most_used">${has.map(([v, k, i]) => `<button data-act="view:${v}" aria-current="${S.view === v ? "page" : "false"}">${icon(i)}<span>${esc(t(k))}</span></button>`).join("")}</nav>`}`;
  const b = el.querySelector<HTMLElement>(".rbody"); if (b) b.scrollTop = keep; if (PAGE_T.talking) chatToEnd(el);
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://account.lynkomni.com${PATH[S.view]}`;
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen();
}
const PH_WHY: Record<string, string> = { notice_days: "prp_agreement_asks_more_days", days: "prp_agreement_does_not_allow", changed: "prp_something_changed_since_look", lock_away: "prp_door_away", lock_refused: "prp_door_no", no_right: "prp_door_right", handle: "hom_guest_why", name: "hom_guest_why", limit: "hom_guest_many" };
function act(a: string): void {
  const [k = "", v = "", w = ""] = a.split(":"), l = lease(); NOTE = null;
  if (k === "tp") { const rest = a.slice(3); if (v === "all" && l) { if (S.online) { const r = TEN.pay(S.me, l.id, Number(w)); if (!r.ok) said(r); S.ticks = 0; } } else { PAGE_T.act(rest); S.ticks = 0; } draw(); return; }
  if (k === "view") { PAGE_T.leave(); S.view = v as View; SURE = false; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }
  else if (k === "sign" && S.online && l) said(H.sign(v, S.me, H.hash(l)));
  else if (k === "month") BACK = Math.max(0, Math.min(23, BACK + Number(v)));
  else if (k === "ownout") { if (H.ownerSees(S.me).includes(v) && (OUTPUT_KINDS as readonly string[]).includes(w)) deliverOutput(ownPaper(v), w as OutputKind); }
  else if (k === "putin" && S.online) { S.ticks = 0; said(H.putIn(v, S.me), "hom_pay_wait"); }
  else if (k === "say" && l) said(H.says(l.id, Number(v), S.me, w === "1"));
  else if (k === "leave" && l) { const d = F["last"] ?? "", ok = /^\d{4}-\d\d-\d\d$/.test(d) && d >= letAdd(H.today(), l.notice_days); if (ok) SURE = true; else said({ ok: false, why: /^\d{4}-\d\d-\d\d$/.test(d) ? "notice_days" : "typed" }); }
  else if (k === "leaveno") SURE = false;
  else if (k === "leaveyes" && S.online && l) { SURE = false; said(H.notice(l.id, "tenant", S.me, H.today(), F["last"] ?? "")); }
  else if (k === "npgive" && S.online && l) { NAMES.give("lease", v, S.me); said({ ok: true }); }
  else if (k === "npstop" && S.online && l && !l.signed[S.me]) { NAMES.stop("lease", v, S.me); said({ ok: true }); }
  else if (k === "look" && S.online) { if (said(CARE.signLook(v, S.me, F["lookn"] ?? ""))) F["lookn"] = ""; }
  else if (k === "page" && S.online && l) said(H.signPage(l.id, Number(v), S.me, H.pageHash(l, Number(v))));
  else if (k === "choose" && S.online) said(SPACE.use(v, S.me));
  else if (k === "door") { const r = DOORS.open(S.me, v); said(r, "prp_door_open"); if (r.why === "lock_away") NOTE = { ok: false, text: `${t("prp_door_away")} ${t("prp_door_how")}` }; }
  else if (k === "guest") { const who = check(F["guest"]), r = !who.ok ? { ok: false, why: "handle" } : DOORS.guest(S.me, v, who.username ?? "", (F["gfrom"] ?? "").trim(), (F["gto"] ?? "").trim()); if (r.why === "days") NOTE = { ok: false, text: t("hom_guest_note", { n: PROPERTY.doors.pass_days }) }; else if (said(r)) for (const x of ["guest", "gfrom", "gto"]) delete F[x]; }
  else if (k === "gback") said(DOORS.takeBack(S.me, v));
  else if (k === "enter") said(CARE.sayYes(v, S.me));
  else if (k === "fixed") said(CARE.fixed(v, S.me, true));
  else if (k === "again") { if (said(CARE.fixed(v, S.me, false, { note: F["still"] ?? "" }))) delete F["still"]; }
  else if (k === "report" && l) { if (said(CARE.report(S.me, { place: H.placeOf(l).id, ...(F["kind"] === "shared_area" ? {} : { unit: l.unit }), kind: (F["kind"] ?? "plumbing") as LcKind, what: F["what"] ?? "", photos: [...PAGE_T.photos], entry: F["tentry"] ?? "" }), "hom_sent")) { delete F["what"]; delete F["tentry"]; PAGE_T.photos = []; const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; } }
  if (NOTE && ["door", "guest", "gback", "page", "choose"].includes(k)) { const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; }      // the answer stands at the top of the page
  draw();
}
const STATES = ["home", "sign", "setup", "rise", "change", "choice", "look", "guest", "lockaway", "deposit", "rent", "paid", "repairs", "fixed", "danger", "owner", "both", "share", "auto", "building", "write", "insured", "none"];
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  stateButtons($("#stateButtons"), STATES, (k) => { seed(k); S.view = k === "building" || k === "write" ? "building" : k === "rent" || k === "paid" || k === "share" || k === "auto" ? "rent" : k === "repairs" || k === "fixed" || k === "danger" ? "repairs" : k === "owner" || k === "both" ? "own" : "home"; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (!DEV.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (["last", "still", "what", "guest", "gfrom", "gto", ...TP_FIELDS].includes(i.id) || /^tpart\d$/.test(i.id)) F[i.id] = plain(i.value).slice(0, 120); else if (i.id === "chIn") PAGE_T.write(i.value); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLSelectElement; if (i.id === "kind") F["kind"] = i.value; if (i.id === "tphoto") { const x = e.target as HTMLInputElement; if (x.files?.length) PAGE_T.files(x.files); x.value = ""; } });
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(c, S, DATA)) panel(); if (c.dataset["ctl"] === "lang" || c.dataset["ctl"] === "country") seed(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  // the sandbox provider answers a waiting payment after a moment, only while the phone is online
  window.setInterval(() => { S.ticks += 1; if (S.online && S.ticks % 4 === 0 && insurer()) draw(); if (S.ticks % 3 === 0 && PAGE_T.tick()) draw(); const pin = H.putins.find((x) => x.state === "sent"); if (pin && S.online && S.ticks > 4) { H.putInAnswer(pin.id, true); draw(); } const p = H.pays.find((x) => x.state === "sent"); if (p && S.online && S.ticks > 4) { H.answer(p.id, true); START.carry(); draw(); } const o = lease() && TEN.order(S.me, lease()!.id); if (o?.state === "asked" && S.online && S.ticks > 4) { TEN.standingAnswer(o.person, o.lease, true); TEN.runStanding(); draw(); } }, 700);
  REFIT = fitRig($("#rig"), 400); turnNow();
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: S.view, path: PATH[S.view] }), state: S, keys: ["view", "me"], draw: () => { NOTE = null; draw(); }, scroll: () => document.querySelector<HTMLElement>("#screen .rbody"), device: "phone" });
}
main();
watchNames(document.body, () => t);
