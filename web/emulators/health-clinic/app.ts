/** The clinic's tablet (MED, build section 9C; catalog/health.v1.json). Each person signs in with their own PIN and sees only their part:
 *  reception the arrivals and the bill, the nurse the signs and the colour, the doctor the visit, the pharmacist the medicines and the
 *  laboratory the tests. Danger comes first, an allergy stops the hand, a critical result calls until a clinician has seen it, and nothing
 *  is lost. Everything runs on the real engine (ts/src/medcare.ts LiveMed) with no internet. Sample people, medicine list and limits only,
 *  never medical advice. The product's name and mark wait for the lawyer (ledger item medix_name_clearance), so neither is shown here. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import type { UserState } from "../../../ts/src/pos.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, plain, stateButtons, pageWaiting, randomBelow } from "../../../ts/src/emulator.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { panelShell, sampleAccount } from "../../../ts/src/deviceshell.js";
import type { Entry } from "../../../ts/src/shell.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { watchNames } from "../../../ts/src/names.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { alertListHtml, alertNoteHtml, alertTagHtml, AlertBell, alertRing } from "../../../ts/src/alertcard.js";
import type { AlertCard } from "../../../ts/src/alertcard.js";
import { HEALTH_REG } from "../../../ts/src/health.generated.js";
import { LiveMedPost, MedCoverPost, MedPlacePost } from "../../../ts/src/medpost.js";
import type { MedStep } from "../../../ts/src/medpost.js";
import { MedPostView, MedSandPost } from "../../../ts/src/medpostview.js";
import { MedCoverAsk, MedSandBook } from "../../../ts/src/medbook.js";
import { LiveCoverDesk } from "../../../ts/src/medcover.js";
import type { MedCoverState } from "../../../ts/src/medlink.js";
import { LiveBoard } from "../../../ts/src/medboard.js";
import type { MedCalled } from "../../../ts/src/medboard.js";
import { LiveMedDesk, LiveMedSync, MedSandCloud, medNewAllergies } from "../../../ts/src/medcloud.js";
import { LiveMedTodo, MedSandTasks, MedTodoView } from "../../../ts/src/medtodo.js";
import { MedLinksView, MedSandLinks } from "../../../ts/src/medlinks.js";
import type { MedLinkKind } from "../../../ts/src/medlinks.js";
import { MedDevicesView, MedJoinView, MedSandDevices } from "../../../ts/src/meddevices.js";
import type { MedDevicesHost } from "../../../ts/src/meddevices.js";
import { LiveCallBacks } from "../../../ts/src/medcalls.js";
import type { MedBack } from "../../../ts/src/medcalls.js";
import { LiveMedDetails, MED_NOTE_PARTS, MED_SEXES, MED_SIGNS, medLetter, medLetterOff, medLetters, medLinePoints, medNoteParts, medReady, medReadyAdd, medReadyOff, medSaid, medSaidNow, medSick, medSignLine, medSignsRead, medWasHere } from "../../../ts/src/medchart.js";
import type { MedDetails, MedDetailField, MedLetterOut, MedNotePart, MedSignId } from "../../../ts/src/medchart.js";
import { medClaimId, medBills, medPricesAdd } from "../../../ts/src/medbill.js";
import { MedMoneyView } from "../../../ts/src/medmoney.js";
import type { MedMoneyClaim } from "../../../ts/src/medmoney.js";
import { medAppt } from "../../../ts/src/medday.js";
import { MedDayView, MedSandBooked } from "../../../ts/src/meddayview.js";
import { MedReportView } from "../../../ts/src/medreportview.js";
import { MedSandStaff, MedStaffView } from "../../../ts/src/medstaff.js";
import { deliverOutput } from "../../../ts/src/outputs.js";
import type { DocSection } from "../../../ts/src/outputs.js";
import { countryNamer, phoneDisplay, phoneFieldHtml, phoneValue, wireFields } from "../../../ts/src/fields.js";
import type { FieldCtx } from "../../../ts/src/fields.js";
import { phoneCodes, phoneReadPasted, phoneRules, phoneSample } from "../../../ts/src/phone.js";
import { medAlertAct, medAlertCards, medArrivalCards, medAlertsHtml, medCallCards, medDrawSoon, medMinuteDraw } from "../../../ts/src/medalert.js";
import type { MedAlertBox, MedAlertHost } from "../../../ts/src/medalert.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { feelFor } from "../../../ts/src/notify.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { LiveMed } from "../../../ts/src/medcare.js";
import type { MedColour, MedList, MedOp, MedOrder, MedRole, MedRx } from "../../../ts/src/medcare.js";
import { medEvent } from "../../../ts/src/medreach.js";
import { LivePharmacy } from "../../../ts/src/medpharm.js";
import { LiveCheckIn } from "../../../ts/src/medcheckin.js";
import type { MedNeed } from "../../../ts/src/medcheckin.js";
import { medAskAct, medAskHtml } from "../../../ts/src/medask.js";

import { medKeepOrder, medValueRead, medValueText } from "../../../ts/src/medlab.js";
import { LiveListening, medWatch } from "../../../ts/src/medjourney.js";
import { SPEECH_LANGUAGES } from "../../../ts/src/speech.generated.js";
import { MED_SAMPLE_LIMITS, MED_SAMPLE_SIGN_HINT, MED_SAMPLE_SIGNS, MED_SAMPLE_TALK, MED_SAMPLE_TESTS, medSampleTest } from "../../../ts/src/medsample.js";

declare const DATA: Build & { brand: { body: string } };
type View = "day" | "staff" | "reports" | "money" | "waiting" | "patient" | "tests" | "medicines" | "open" | "calls" | "tasks" | "links" | "devices";
type Part = "visit" | "person" | "lines" | "papers";
type Msg = { level: "error" | "warning" | "success" | "info"; text: string; how?: string; field?: string } | null;
const S: PanelState & { view: View; p: string; part: Part; f: Record<string, string>; sure: boolean; msg: Msg; ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "waiting", p: "", part: "visit", f: {}, sure: false, msg: null, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

/** Everyone has their own PIN (owner rule 2026-11-24). 8642 is the doctor's sample duress PIN: the screen looks the same but shows nobody,
 *  while the alert leaves silently. Samples only: a real device keeps a slow salted hash in its encrypted database. */
const TEAM: { id: string; name: string; role: MedRole; pin: string; duress?: string }[] = [
  { id: "ama", name: "Ama", role: "doctor", pin: "2580", duress: "8642" }, { id: "nia", name: "Nia", role: "nurse", pin: "1357" }, { id: "rosa", name: "Rosa", role: "reception", pin: "2468" },
  { id: "paul", name: "Paul", role: "pharmacist", pin: "3691" }, { id: "leo", name: "Leo", role: "laboratory", pin: "4719" }, { id: "cleo", name: "Cleo", role: "clinical_lead", pin: "5937" }, { id: "olu", name: "Olu", role: "owner", pin: "6048" }];
const STAFF = new StaffLock(TEAM.map((x) => ({ person: x.id, name: x.name, role: x.role, pin: x.pin, ...(x.duress ? { duress: x.duress } : {}) })));
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "health-clinic", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const me = (): string => GATE.me()?.person ?? "";
const who = (id: string): string => TEAM.find((x) => x.id === id)?.name ?? "";

// ---- the real engine, with sample people
const CLINIC_DAY = 1440, now = (): number => Math.floor(Date.now() / 60_000);
const ITEMS = ["Amoxicillin", "Ibuprofen", "Paracetamol", "Warfarin"], TESTS = MED_SAMPLE_TESTS.map((x) => x.id);
/** The list and limits a licensed partner and the laboratory lead hand in; here a sample of them. */
const LIST = (): MedList => ({ day: now() - 3 * CLINIC_DAY, of: { Amoxicillin: ["penicillin"], Ibuprofen: ["anti-inflammatory"], Paracetamol: ["paracetamol"], Warfarin: ["thinner"] }, clash: [["thinner", "anti-inflammatory"]] });
/** A stand-in for the list of illness codes; a real place uses the classification it has a licence for. */
const ILL_CODES = (): { code: string; what: string }[] => [{ code: "S-1", what: t("hc_ill_hint") }];
const ROOMS = ["1", "2", "3"] as const;
let M: LiveMed, P: LivePharmacy, KIOSK: LiveCheckIn, BOARD: LiveBoard, DESK: LiveCoverDesk, COV: MedCoverAsk, LETTERS: MedSandPost, POST: LiveMedPost, BILLS: MedPlacePost, INSURER: MedCoverPost, NAMES: Record<string, string> = {}, sent = 0, TRACK: Record<string, string> = {};
function seed(): void {
  let at = now() - 60; const c = () => at;
  ROSTER.splice(0, ROSTER.length, ...TEAM.map((x) => ({ id: x.id, role: x.role })), { id: "kiosk", role: "kiosk" });
  M = new LiveMed("tab", ROSTER, () => (at ? c() : now()), { list: LIST(), codes: ILL_CODES(), limits: MED_SAMPLE_LIMITS, law: () => (C.pack().sample ? null : C.pack().hl ?? {}) }); P = new LivePharmacy(M);
  KIOSK = new LiveCheckIn(M, "kiosk", { section: "CLN", after: "A2K9P2", minutes: 12, rooms: () => BOARD.openRooms(), midnight: (x) => { const d = new Date(x * 60_000); d.setHours(0, 0, 0, 0); return Math.floor(d.getTime() / 60_000); } }); BOARD = new LiveBoard(M, KIOSK, { rooms: ROOMS, minutes: 12 }); NAMES = {}; TRACK = {}; sent = 0;
  // A month ago: somebody who comes back today, and a medicine that was given and may be prescribed again.
  const today0 = at; at = now() - 30 * CLINIC_DAY; for (const [item, batch, qty] of [["Ibuprofen", "I-019", 60]] as const) M.receive("paul", item, batch, qty, now() + 60 * CLINIC_DAY);
  const before = (name: string, born: string): string => { const r = M.register("rosa", { ref: `vault-${name}` }); if (!r.ok) return ""; NAMES[r.p] = name; M.setField("rosa", r.p, "born", born); M.arrive("rosa", r.p); M.seen("ama", r.p); at += 5; return r.p; };
  before("Sam", "1984-05-30"); before("Samira", "2019"); const linaP = before("Lina", "1961-11-02"); { const o = M.prescribe("ama", linaP, "Ibuprofen", 30, undefined, t("hc_take_hint"), 10); if (o.ok) M.dispense("paul", o.id); }
  { const five = (m: number): number => Math.round((now() + m) / 5) * 5, book = (p: string, m: number, by: string, room: string): void => { medAppt(M, "rosa", { p, at: five(m), minutes: 20, who: by, room }); }, [samP = "", samiraP = ""] = M.patients(); book(samP, -30, "ama", "1"); book(samiraP, 90, "ama", "1"); book(linaP, CLINIC_DAY, "nia", "2");
    BOOKED = new MedSandBooked(() => S.online, () => [{ at: five(150) * 60, p: samP }, { at: five(CLINIC_DAY + 60) * 60, p: samiraP }]); CREW = new MedSandStaff(() => S.online, () => Math.floor(Date.now() / 1000), TEAM.map((x, i) => ({ person: x.id, role: x.role, since: Math.floor(Date.now() / 1000) - (400 - 30 * i) * 86_400, name: x.name, username: `${x.id}.clinic` })), { "eva.nurse": { person: "eva", name: "Eva" } }); }
  at = today0;
  BOARD.setRoom("ama", "1", "open"); BOARD.setRoom("nia", "2", "open");
  const add = (name: string, colour: MedColour | null, pulse: number): string => { const r = M.register("rosa", { ref: `vault-${name}` }); if (!r.ok) return ""; NAMES[r.p] = name; KIOSK.atDesk("rosa", r.p, { lang: "en" }); if (colour) M.signs("nia", r.p, { pulse }, colour); at += 6; return r.p; };
  for (const [item, batch, qty, days] of [["Amoxicillin", "A-114", 300, 200], ["Paracetamol", "P-220", 500, 90], ["Paracetamol", "P-198", 40, 20], ["Ibuprofen", "I-031", 200, 300], ["Warfarin", "W-007", 60, 150]] as const) M.receive("paul", item, batch, qty, now() + days * CLINIC_DAY);
  const alma = add("Alma", "yellow", 96), jean = add("Jean", "red", 128); add("Bea", null, 0); const omar = add("Omar", "green", 74), lina = linaP; KIOSK.atDesk("rosa", lina, { lang: "en" }); M.signs("nia", lina, { pulse: 80 }, "green"); at += 6;
  { const old = M.prescribe("ama", omar, "Amoxicillin", 21, undefined, t("hc_take_hint")); if (old.ok) { M.allergy("nia", omar, "penicillin"); P.ask("paul", old.id, t("ma_question_hint")); } }
  M.allergy("nia", alma, "penicillin"); M.prescribe("ama", jean, "Warfarin", 10, undefined, t("hc_take_hint")); M.order("ama", omar, "glucose"); M.seen("ama", omar); M.seen("ama", lina); M.prescribe("ama", lina, "Paracetamol", 20, undefined, t("hc_take_hint")); medPricesAdd(M, "olu", [{ code: "C1", what: t("hx_visit"), cents: VISIT }, { code: "L1", what: t("hc_t_glucose"), cents: 2_000 }, { code: "M1", what: "Paracetamol", cents: 1_500 }, { code: "S1", what: t("hc_cv_scan"), cents: 8 * VISIT }]); M.bill("rosa", lina, [{ code: "C1", what: t("hx_visit"), n: 1, cents: VISIT }, { code: "M1", what: "Paracetamol", n: 1, cents: 1_500 }]); M.refer("ama", omar, "eye_clinic");
  at = now(); KIOSK.withoutName({ lang: "sw", needs: ["wheelchair", "sign_language"] }); KIOSK.help("fr");
  const d0 = coverDay(), cover = (p: string, member: string): void => { M.put("rosa", p, "cover_link", { insurer: "sample", member }); };
  DESK = new LiveCoverDesk([{ id: "Ines", insurer: "sample", role: "senior" }], coverDay); COV = new MedCoverAsk(new MedSandBook(() => S.online, DESK), () => S.online, () => Date.now() / 1000); DESK.plan("Ines", { insurer: "sample", id: "std", pays_bp: { C1: 8_000, S1: 9_000 }, needs_yes: ["S1"], limit_cents: 150_000 });
  for (const [m, to] of [["M-1041", 200], ["M-1042", 90], ["M-1043", -4]] as const) DESK.L.issue("Ines", { insurer: "sample", member: m, plan: "std", from: d0 - 300, paid_to: d0 + to, grace: 15 });
  cover(alma, "M-1041"); cover(omar, "M-1042"); cover(lina, "M-1043"); DESK.L.send({ id: "K-1", insurer: "sample", member: "M-1042", place: "north", code: "C1", day: d0 - 6, cents: VISIT }); DESK.decide("Ines", "K-1", "refused", { why: t("hc_cv_why") }); DESK.rule("Ines", "sample", ["C1"], 10 * VISIT);
  // the clinic and the insurer only ever meet in the cloud's letters (ts/src/medpost.ts); here a stand-in keeps them, and Ines answers after a while
  LETTERS = new MedSandPost(() => S.online, () => Math.floor(Date.now() / 1000)); LETTERS.fromCover(DESK, "sample"); const always = (): boolean => true, desk = LETTERS.door("sample", always);
  POST = new LiveMedPost("north", LETTERS.door("north"), (by) => M.roleOf(by) ?? "", () => S.online, LETTERS.kept("north", TEAM.map((x) => x.role))); BILLS = new MedPlacePost(POST);
  INSURER = new MedCoverPost(DESK, new LiveMedPost("sample", desk, () => "senior", always, LETTERS.kept("sample", ["senior"])), desk); INSURER.sync();
  at = 0; sent = M.log.size; PAYS = []; LISTEN = new LiveListening(M, now); TALK = null; BACKS = new LiveCallBacks(M); TEL = {}; cloudSeed(omar, alma); detailSeed(alma, omar); taskSeed(omar, alma, lina);
}
/** The insurer's own desk, played here: its rule says yes to a usual visit, and Ines answers what the clinic asked first. */
async function insurerSays(): Promise<void> { const was = DESK.log.length; const I = INSURER; await I.P.round("Ines"); I.sync(); const n = I.runRule().yes.length, q = DESK.waitingApprovals("sample").filter((x) => !I.P.waits("approval", x.id)); for (const x of q) I.answerApproval("Ines", x.id, true); if (n || q.length) { await I.P.round("Ines"); I.sync(); } if (DESK.log.length !== was || n) for (const m of DESK.L.members.values()) COV.stale(m.insurer, m.member); }
const memberOf = (x: MedStep): string => x.go.do === "send" ? String(x.go.body["member"] ?? "") : x.go.do === "answer" ? String(POST.letter(x.go.kind, x.go.id)?.body["member"] ?? "") : "";
const PO = new MedPostView({ t, esc, me: () => me(), open: () => GATE.open, hidden: () => hidden(), online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who: (id) => who(id), leads: () => M.can(me(), "bill"),
  label: (x) => { const b = x.go.do === "send" ? x.go.body : x.go.do === "answer" ? POST.letter(x.go.kind, x.go.id)?.body ?? {} : {}; return `${C.money(Number(b["cents"] ?? 0))} · ${x.go.do !== "recall" && x.go.kind === "approval" ? t("hc_cv_scan") : t("hc_cover")}`; },
  sync: () => undefined }, () => POST);
/** The tablet and the cloud (services/health.py; here a stand-in kept in memory): what is written here goes up by itself, what others wrote
 *  comes down, and staff ask for one moment what only the cloud knows. */
const CARD_SAMPLE = "K7P2M9QRT4WXH3VA";
let CLOUD: MedSandCloud, SYNC: LiveMedSync, CDESK: LiveMedDesk;
function cloudSeed(omar: string, alma: string): void {
  CLOUD = new MedSandCloud(() => Array.from({ length: 10 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[randomBelow(30)]).join("")); CLOUD.online = () => S.online;
  SYNC = new LiveMedSync(M, CLOUD, () => Date.now()); CDESK = new LiveMedDesk(M, CLOUD, () => S.online, () => SYNC.round());
  const e = (n: number, by: string, p: string, kind: string, d: Record<string, unknown>): MedOp => ({ id: `lake:${n}`, at: now() - 90 * n, by, p, kind, d });
  CLOUD.aside = [{ ref: "A1", why: "role", entry: e(1, "rosa", omar, "note", { text: t("hc_note_hint"), topic: null }) }, { ref: "A2", why: "changed", entry: e(2, "nia", alma, "signs", { s: { pulse: 88 }, colour: "green" }) }];
  CLOUD.shared.set(alma, [{ place: t("hc_refer_hint"), entries: [e(3, "x", "q", "allergy", { to: "ibuprofen" }), e(4, "x", "q", "allergy", { to: "penicillin" }), e(5, "x", "q", "rx", { item: "Paracetamol", qty: 20 }), e(6, "x", "q", "note", { text: t("hc_note_hint") })] }]);
  CLOUD.cards.set(CARD_SAMPLE, { allergies: ["penicillin"], medicines: ["Warfarin"], blood_group: ["O+"] });
}
/** Details stand beside the record, never in it (ts/src/medchart.ts); here the cloud's side is kept in memory. */
let D: LiveMedDetails, TELS: Partial<Record<"phone" | "call_phone", { country: string; digits: string }>> = {};
function detailSeed(alma: string, omar: string): void {
  const all: Record<string, MedDetails> = {}, net = <T,>(f: () => T): Promise<T> => (S.online ? Promise.resolve(f()) : Promise.reject(new Error("offline")));
  D = new LiveMedDetails(M, { handDetails: (_, p, d) => net(() => { all[p] = { ...all[p], ...d }; }), details: () => net(() => structuredClone(all)) }, (id) => SYNC.state(id) === "accepted", () => Date.now()); TELS = {};
  const v = phoneValue(fieldCtx(), S.country, SAMPLE_TEL()); D.set("rosa", alma, { ...(v.valid ? { phone: v.international } : {}), own_no: "C-1024", address: t("hx_address_hint"), call_name: "Bea", call_who: t("hx_rel_hint") }); D.set("rosa", omar, { own_no: "C-1025" });
  medReadyAdd(M, "ama", "plan", (MED_SAMPLE_TALK[S.lang] ?? MED_SAMPLE_TALK["en"]!).at(-1)!.text);
}
/** A kept number as the phone field needs it: the country, and the digits after its code. */
const telParts = (x: string): { country: string; digits: string } | null => { if (!x) return null; const packs = fieldCtx().packs, [country, digits] = phoneReadPasted(x, S.country, (c) => phoneRules(packs[c]?.ph ?? null), phoneCodes(packs as Parameters<typeof phoneCodes>[0])); return { country, digits }; };
const cloudRound = (): void => { if (S.online && SYNC.due() && SYNC.queue().length) { const n = M.log.size; void SYNC.round().then(() => { if (M.log.size !== n && GATE.open && !typing()) medDrawSoon(() => $("#screen"), draw); }); } };
/** Sample tasks, as the automations of the cloud would write them. */
let TASKS = new MedSandTasks(() => null), MEDSENDS = new MedSandLinks(() => null), JOINDESK = new MedSandDevices(() => null, () => 0, () => "");
const sandCode = (): string => Array.from({ length: 10 }, () => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[randomBelow(30)]).join("");
function taskSeed(omar: string, alma: string, lina: string): void {
  TASKS = new MedSandTasks((by) => M.roleOf(by)); const s = Math.floor(Date.now() / 1000), day = 86_400;
  TASKS.add("danger_sign", "nurse", s - 240, { p: lina }); TASKS.add("missed_visit", "nurse", s - day, { p: omar }); TASKS.add("referral_waits", "doctor", s - 2 * day, { p: alma }); TASKS.add("book_follow_up", "reception", s - 3600, { p: alma });
  TASKS.add("refill", "pharmacist", s - 7200, { p: omar, item: "Metformin" }); TASKS.add("order_stock", "pharmacist", s - 5400, { lines: [{ item: "Paracetamol", qty: 155 }] }); TASKS.add("claim_needs", "billing", s - 9000, { record: "K-2", needs: t("hc_cv_why") }); TASKS.add("claim_asked", "billing", s - 3600, { p: omar, record: "K-1" }); TASKS.add("please_correct", "clinical_lead", s - 1800, { p: omar, wrong: "day", entry_day: s - 6 * 86_400 });
  TASKS.add("expires_soon", "owner", s - 600, { due: s + 30 * day }); TASKS.add("unusual_rise", "clinical_lead", s - 300, { this_week: 7, usual: 3 });
  TODO.use(new LiveMedTodo(TASKS, () => S.online));
  // what the other services sent, as the cloud keeps it: two matched, the rest waits
  const hour = s - (s % 3600);
  const wait = (kind: MedLinkKind, theirs: string, name: string | null, n: number, ago: number, starts: number | null = null) => ({ kind, theirs, name, n, seen: s - ago * day, starts });
  MEDSENDS = new MedSandLinks((by) => M.roleOf(by), [wait("customer", "c1", null, 2, 1, hour + 2 * day), wait("customer", "c2", null, 1, 0, hour + 5 * day + 5400), wait("staff", "s1", "Nia", 1, 0), wait("item", "i1", "Paracetamol", 1, 2), wait("item", "i2", "Zinc", 3, 3)],
    [{ kind: "booking_place", theirs: "r1", name: null, ours: "" }, { kind: "item", theirs: "i0", name: "Amoxicillin", ours: "Amoxicillin" }]); MEDLINKS.use(MEDSENDS);
  JOINDESK = new MedSandDevices((by) => M.roleOf(by), () => Math.floor(Date.now() / 1000), sandCode, [["t1", t("role_reception"), "staff", 90, 0], ["t2", roomWord("1"), "staff", 60, 3600], ["k1", "", "kiosk", 30, 300]].map(([device, name, kind, since, ago], i) => ({ device: String(device), name: String(name), kind: kind as "staff" | "kiosk", code: `d${i + 1}`, since: s - Number(since) * day, seen: s - Number(ago) })), "t1"); MEDDEVS.use(JOINDESK);
}
const typing = (): boolean => { const f = document.activeElement; return !!$("#screen").querySelector('[aria-expanded="true"]') || (!!f && $("#screen").contains(f) && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName)); };
/** Asks the cloud, then draws: the answer or, in plain words, why not. */
function ask(f: Promise<{ ok: true } | { ok: false; why: string }>, title: string, no: Record<string, string> = {}): void {
  const u = me(); void f.then((r) => { if (me() !== u) return; if (!r.ok) S.msg = { level: "error", text: t(no[r.why] ?? (r.why === "offline" ? "offline" : r.why === "wait" ? "fd_wait_retry" : "hc_need")), how: title }; else S.msg = null; if (GATE.open) draw(); });
}
/** What did not fit in the cloud: only the clinical lead takes it in or leaves it out, and nothing changed is ever taken over the first. */
const ASIDE_WORD: Readonly<Record<string, string>> = { note: "hc_notes", signs: "hc_signs", allergy: "hc_allergies", rx: "hc_medicines", order: "hc_tests", result: "hc_result", referral: "hc_refer", problem: "hc_ill", letter: "hx_papers", was_here: "hx_was", consent: "hx_consent" };
const entryText = (o: MedOp): string => String(o.d["text"] ?? o.d["to"] ?? o.d["item"] ?? o.d["value"] ?? (o.kind === "problem" || o.kind === "consent" ? o.d["what"] : o.d["from"]) ?? "").split("\n").join(" · ");
function asideCard(): string {
  if (hidden() || !CDESK.leads(me()) || !CDESK.list.length) return "";
  return card("aside", t("hc_as"), CDESK.list.map((x) => `<div class="row"><div><strong>${esc([name(x.entry.p), ASIDE_WORD[x.entry.kind] ? t(ASIDE_WORD[x.entry.kind]!) : "", entryText(x.entry)].filter(Boolean).join(" · "))}</strong><span class="sub">${esc(`${t(x.why === "role" ? "hc_as_role" : x.why === "person_unknown" ? "hc_as_person" : x.why === "changed" ? "hc_as_changed" : "hc_as_other")} · ${who(x.entry.by)}`)}</span></div><div class="acts">${CDESK.mayTake(x) ? btn(`as_in:${esc(x.ref)}`, t("hc_as_in"), true) : ""}${btn(`as_out:${esc(x.ref)}`, t("hc_as_out"))}</div></div>`).join(""));
}
/** A code for the person's own phone, so that they see their record themselves. */
function codeCard(p: string): string {
  const x = CDESK.shown(me(), p);
  return card("pcode", t("hc_pcode"), `${x?.kind === "code" ? `<p class="pcode" dir="ltr">${esc(x.code)}</p>` : ""}<p class="sub">${esc(t("hc_pcode_how", { n: num(30) }))}</p><div class="acts">${btn("pcode", t("hc_pcode_make"))}</div>`);
}
/** What other places wrote, while the person lets this clinic read. An allergy nobody knew here stands first, with one tap to keep it. */
function elseCard(p: string): string {
  const x = CDESK.shown(me(), p), l = x?.kind === "elsewhere" ? x.places : [], fresh = medNewAllergies(l, M.allergies(p)), of = (es: readonly MedOp[], kind: string, k: string): string => [...new Set(es.filter((o) => o.kind === kind).map((o) => String(o.d[k] ?? "")))].filter(Boolean).join(", ");
  return card("else", t("hc_else"), `${fresh.map((a) => alertNoteHtml(t, { word: "allergy", text: a, acts: M.can(me(), "allergy") ? [{ label: t("hc_add"), act: `el_add:${a}` }] : [] })).join("")}${list(l.flatMap((q) => [["hc_allergies", of(q.entries, "allergy", "to")], ["hc_medicines", of(q.entries, "rx", "item")], ["hc_notes", of(q.entries, "note", "text")]].filter(([, v]) => v).map(([k, v]) => line(`${t(k!)}: ${v}`, q.place))), "")}<div class="acts">${btn("else", t("hc_open_visit"))}</div>`);
}
/** A life is at risk and nobody can ask the person: the few facts of their emergency card, with a reason they read later. */
function lifeCard(): string {
  if (hidden() || !M.can(me(), "break_glass")) return ""; const x = CDESK.shown(me()), c = x?.kind === "card" ? x.facts : null;
  const rows = c ? [["hc_allergies", c.allergies], ["hc_medicines", c.medicines], ["hc_blood", c.blood_group], ["hc_ill", c.conditions], ["hc_contact", c.contact]].filter((r): r is [string, string[]] => !!r[1]?.length) : [];
  return card("life", t("hc_em"), `${rows.length ? list(rows.map(([k, v]) => line(`${t(k)}: ${v.join(", ")}`, "")), "") : ""}${field("em_code", t("hc_em_code"), t("hc_em_code"), { max: 24 })}${field("em_why", t("hc_em_why"), t("hc_em_hint"), { max: 200 })}<div class="acts">${btn("em_open", t("hc_open_visit"))}<button class="link" data-act="em_sample">${esc(t("hc_samples"))}</button></div>`);
}
/** What leaves the device: a kind, a time and a tracking number, never who with what (ts/src/medreach.ts medEvent). */
function tell(): void {
  const all = M.log.all().filter((o) => o.id.startsWith("tab:")).sort((a, b) => Number(a.id.split(":")[1]) - Number(b.id.split(":")[1]));   // what came from the cloud was told by its own device
  for (const o of all.slice(sent)) { const e = medEvent(o as MedOp, (p) => (TRACK[p] ??= `T${Object.keys(TRACK).length + 1}`)); LOG.emit(e.type, { ref: e.ref }); }
  sent = all.length;
}
const role = (): MedRole => M.roleOf(me()) ?? "reception";
const CLINIC_TABS: Partial<Record<MedRole, View[]>> = { owner: ["money", "staff", "reports", "links", "devices", "tasks"], clinical_lead: ["waiting", "day", "tasks", "calls", "open", "money", "reports", "links", "devices"], doctor: ["waiting", "day", "tasks", "calls", "open"], nurse: ["waiting", "day", "tasks", "calls", "open"], reception: ["waiting", "day", "tasks", "money", "links"], billing: ["money", "tasks"], pharmacist: ["medicines", "tasks", "calls", "links"], laboratory: ["tests"] };
const tabs = (): View[] => CLINIC_TABS[role()] ?? ["waiting"];
const PATH: Record<View, string> = { day: "/health/calendar", staff: "/health/staff", reports: "/health/reports", money: "/health/money", waiting: "/health/waiting", patient: "/health/visit", tests: "/health/tests", medicines: "/health/medicines", open: "/health/open", calls: "/health/calls", tasks: "/health/for-you", links: "/health/connections", devices: "/health/devices" };
const tabWord = (v: View): string => v === "tasks" ? TODO.tab() : v === "links" ? MEDLINKS.tab() : v === "devices" ? t("hd_tab") : v === "day" ? t("md_tab") : v === "staff" ? t("md_staff") : v === "reports" ? t("md_reports") : t(v === "money" ? "mb_money" : v === "waiting" ? "hc_waiting" : v === "tests" ? "hc_tests" : v === "medicines" ? "hc_medicines" : v === "calls" ? "hc_cb" : "hc_open");
const name = (p: string): string => NAMES[p] ?? NAMES[M.id(p)] ?? String(M.of(p, "patient")[0]?.d["tag"] ?? "");
const testWord = (x: string): string => t(x === "potassium" ? "hc_t_potassium" : x === "haemoglobin" ? "hc_t_haemoglobin" : "hc_t_glucose");
/** A value with its unit, in the reader's own way of writing numbers. */
const val = (x: string, v: number): string => { const m = medSampleTest(x), n = new Intl.NumberFormat(C.locale(), { minimumFractionDigits: m.places, maximumFractionDigits: m.places }).format(v / 10 ** m.places); return medKeepOrder(`${n} ${m.unit}`, W.dir()); };
const num = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
/** Every colour has its word beside it, so nothing hangs on the colour alone. */
const colourWord = (c: MedColour): string => t(c === "red" ? "hc_c_red" : c === "orange" ? "hc_c_orange" : c === "yellow" ? "hc_c_yellow" : "hc_c_green");
const colourTag = (c: MedColour): string => `<span class="tri tri-${c}">${esc(colourWord(c))}</span>`;
const hidden = (): boolean => GATE.limited;               // the quiet duress view shows nobody

/** What waits for whoever is signed in: the same list on every health screen (ts/src/medtodo.ts). */
const TODO = new MedTodoView({ t, esc, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), who, name, num, date: (s) => C.date(s * 1000), money: (c) => C.money(c), f: () => S.f, visit: (p) => (tabs().includes("waiting") ? { label: t("hc_open_visit"), act: `open:${p}` } : null) }, new LiveMedTodo(TASKS, () => S.online));
/** What the other services may tell this place, and which of their things is ours (ts/src/medlinks.ts). */
const MEDLINKS = new MedLinksView({ t, esc, num, me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), date: (s) => C.date(s * 1000), f: () => S.f, saved: (text) => { S.msg = { level: "success", text }; },
  moment: (s) => new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(s * 1000),
  ours: (kind) => kind === "staff" ? TEAM.map((x) => ({ id: x.id, label: x.name })) : kind === "item" ? ITEMS.map((x) => ({ id: x, label: x })) : kind === "customer" ? M.patients().map((p) => ({ id: p, label: [name(p), bornOf(p)].filter(Boolean).join(" · ") })) : [] }, MEDSENDS);

/** Bills, cash, card and phone, the claims and the price list (ts/src/medmoney.ts). In this demo the payment partner is played here: it
 *  says yes a few seconds after the code was made, and only its yes counts. */
let PAYS: { p: string; bill: string; cents: number; at: number }[] = [], PAYRUN = 0;
const claimsOf = (): MedMoneyClaim[] => { const by = new Map(M.patients().flatMap((p) => { const l = coverOf(p); return l ? [[l.member, p] as const] : []; })); return POST.letters("claim").map((c) => { const h = c.history.at(-1)!, pays = [...c.history].reverse().find((x) => typeof x.d["pays"] === "number")?.d["pays"]; const p = by.get(String(c.body["member"])); return { id: c.id, name: p ? name(p) : String(c.body["member"]), cents: Number(c.body["cents"]), day: cvDay(Number(c.body["day"])), state: ["approved", "part_approved"].includes(c.state) ? "yes" : c.state, word: c.state === "appealed" ? t("hc_cv_again") : claimWord(c.state), more: h.by && typeof h.d["why"] === "string" ? `${h.by}: ${h.d["why"]}` : pays !== undefined ? t("mb_insurer", { amount: C.money(Number(pays)) }) : "" }; }); };
/** Every line of every bill that the insurer has not had yet, for people with a cover. */
function claimsLeft(only?: string): { p: string; insurer: string; id: string; member: string; code: string; day: number; cents: number }[] {
  return medBills(M).filter((b) => b.off === null && (only === undefined || M.id(b.p) === M.id(only))).flatMap((b) => { const l = coverOf(b.p); return l ? b.lines.map((x, i) => ({ p: b.p, insurer: l.insurer, id: medClaimId(b.id, i), member: l.member, code: x.code, day: Math.floor(b.at / 1440), cents: x.cents })).filter((x) => !POST.letter("claim", x.id) && !POST.waits("claim", x.id)) : []; });
}
const sendClaims = (only?: string): void => { for (const { p: _, insurer, ...c } of claimsLeft(only)) BILLS.claim(me(), insurer, c); };
const MONEY = new MedMoneyView({ t, esc, num: (n) => num(n), money: (c) => C.money(c), date: (m) => C.date(m * 60_000), places: () => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 0, dir: () => W.dir(), lang: () => S.lang,
  M: () => M, me: () => me(), hidden: () => hidden(), online: () => S.online, draw: () => draw(), f: () => S.f, plain, name: (p) => name(p), place: () => t("hc_place"), say: (m) => { S.msg = m; }, print: (d) => deliverOutput(d, "print"),
  claims: () => claimsOf(), unsent: () => claimsLeft().length, sendAll: () => sendClaims(), sent: (c) => !!POST.letter("claim", c) || !!POST.waits("claim", c),
  pay: async (p, bill) => { const cents = M.owed(bill); PAYS = [...PAYS.filter((x) => x.bill !== bill), { p, bill, cents, at: Date.now() }]; return { url: `https://pay.lynkomni.com/link#SAMPLE${++PAYRUN}`, cents }; } });
function partnerSays(): void {
  for (const b of medBills(M)) b.lines.forEach((_, line) => { const c = POST.letter("claim", medClaimId(b.id, line)), pays = c && ["approved", "part_approved"].includes(c.state) ? [...c.history].reverse().find((x) => typeof x.d["pays"] === "number")?.d["pays"] : undefined; if (typeof pays === "number" && !M.of(b.p, "covered").some((o) => o.d["claim"] === c!.id && o.d["cents"] === pays)) { M.put("cloud", b.p, "covered", { bill: b.id, line, cents: pays, claim: c!.id }); if (GATE.open) medDrawSoon(() => $("#screen"), draw); } });
  const ready = PAYS.filter((x) => S.online && Date.now() - x.at > 8_000); if (!ready.length) return; PAYS = PAYS.filter((x) => !ready.includes(x));
  for (const x of ready) if (M.owed(x.bill) === x.cents) M.put("cloud", x.p, "paid", { bill: x.bill, cents: x.cents, ref: `SAMPLE-${PAYRUN}` });
  tell(); if (!GATE.open) return; if (S.view === "patient" && ready.some((x) => M.id(x.p) === M.id(S.p))) draw(); else medDrawSoon(() => $("#screen"), draw);   // the bill on the screen is paid: said at once, even with the finger in the cash box
}

/** The calendar, the owner's staff page and the monthly reports (ts/src/meddayview.ts, medstaff.ts, medreportview.ts). */
const TZ = (): string => C.pack().tz, weekFirst = (): number => { try { const l = new Intl.Locale(C.locale()) as unknown as { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }; return (l.getWeekInfo?.() ?? l.weekInfo)?.firstDay ?? 1; } catch { return 1; } };
let BOOKED = new MedSandBooked(() => S.online, () => []), CREW = new MedSandStaff(() => S.online, () => 0, []);
const ROSTER = TEAM.map((x): { id: string; role: MedRole; until?: number } => ({ id: x.id, role: x.role })), clinicians = (): { id: string; name: string }[] => TEAM.filter((x) => ["doctor", "nurse", "clinical_lead"].includes(M.roleOf(x.id) ?? "")).map((x) => ({ id: x.id, name: x.name }));
const CALENDAR = new MedDayView({ t, esc, num: (n) => num(n), clock: (m) => C.clock(m * 60_000), locale: () => C.locale(), tz: TZ, firstDay: weekFirst, M: () => M, me: () => me(), hidden: () => hidden(), online: () => S.online, draw: () => draw(), later: () => medDrawSoon(() => $("#screen"), draw), f: () => S.f, plain, name: (p) => name(p), born: (p) => bornOf(p), open: () => tabs().includes("waiting"),
  staff: clinicians, rooms: () => ROOMS, room: (r) => roomWord(r), known: (x) => knownAs(x), add: (n) => { const r = M.register(me(), { ref: `vault-${n}` }); if (!r.ok) return ""; NAMES[r.p] = n; return r.p; }, say: (m) => { S.msg = m; } }, () => BOOKED);
const CREWPAGE = new MedStaffView({ t, esc, date: (s) => C.date(s * 1000), me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), f: () => S.f, role: (r) => t(`role_${r}`), saved: () => { S.msg = { level: "success", text: t("hc_saved") }; for (const x of ROSTER) { const y = CREW.all.find((z) => z.person === x.id); if (y) { x.role = y.role as MedRole; delete x.until; } else if (x.id !== "kiosk") x.until = now(); } } }, () => CREW);
const REPORT = new MedReportView({ t, esc, num: (n) => num(n), money: (c) => C.money(c), locale: () => C.locale(), lang: () => S.lang, dir: () => W.dir(), tz: TZ, M: () => M, me: () => me(), hidden: () => hidden(), draw: () => draw(), who: (id) => who(id), test: (x) => testWord(x), place: () => t("hc_place"), out: (d, k) => deliverOutput(d, k) });

/** The devices of this place, and the page of a new one (ts/src/meddevices.ts). */
const DEVHOST: MedDevicesHost = { t, esc, hint: () => roomWord("2"), me, open: () => GATE.open, hidden, online: () => S.online, screen: () => $("#screen"), draw: () => draw(), f: () => S.f, saved: (text) => { S.msg = { level: "success", text }; },
  moment: (s) => new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(s * 1000) };
const MEDDEVS = new MedDevicesView(DEVHOST, JOINDESK, "t1"), MEDJOIN = new MedJoinView(DEVHOST, (code) => JOINDESK.join(code), () => undefined);

const DSH = panelShell({
  st: S, t, icon: (id) => icon(id), clock: (ms) => C.clock(ms),
  native: () => (DATA.i18n[S.lang]?.native ?? S.lang), region: () => (C.pack().sample ? t("sample_country") : C.pack().name), currency: () => C.pack().currency,
  pending: () => LOG.pending().count, lastSync: () => LOG.events.find((e) => e.sync === "accepted")?.at ?? null,
  screen: () => ({ id: S.view, title: document.querySelector("#screen h2")?.textContent?.trim() || t("hc_title"), path: MEDJOIN.on ? "/health/join" : PATH[S.view] }),
  entries: (): Entry[] => [...tabs().map((v): Entry => ({ id: v, kind: "action", title: tabWord(v), act: `view:${v}` })),
    ...(hidden() || !tabs().includes("waiting") ? [] : M.patients().map((p): Entry => ({ id: p, kind: "customer", title: name(p), act: `open:${p}` })))],
  account: () => sampleAccount(t, "manager", ["manager"], t("hc_place"), S.dark ? "dark" : "light", DATA.i18n[S.lang]?.native ?? S.lang, C.pack().sample ? t("sample_country") : C.pack().name),
  run: (a) => { act(a); }, redraw: () => draw(),
});

// ---- the screens
const field = (id: string, label: string, hint: string, o: { whole?: boolean; max?: number; was?: string; secret?: boolean } = {}): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><input id="f_${id}" data-field="${id}"${o.secret ? " data-sensitive" : ""} value="${esc(S.f[id] ?? o.was ?? "")}" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="${o.max ?? 300}"${(o.max ?? 300) < 13 ? ' data-count="off"' : ""}${o.whole ? ' inputmode="numeric"' : ""} autocomplete="off"></label>`;
const choice = (id: string, label: string, all: readonly string[], word: (x: string) => string): string => `<label class="field" for="f_${id}"><span>${esc(label)}</span><select id="f_${id}" data-field="${id}">${all.map((x) => `<option value="${esc(x)}"${(S.f[id] ?? all[0]) === x ? " selected" : ""}>${esc(word(x))}</option>`).join("")}</select></label>`;
const btn = (a: string, word: string, main = false): string => `<button class="${main ? "primary" : "secondary"}" data-act="${a}" data-saves>${esc(word)}</button>`;
const card = (id: string, title: string, body: string): string => `<section class="card" aria-labelledby="c_${id}"><h3 id="c_${id}">${esc(title)}</h3>${body}</section>`;
const line = (a: string, b: string, more = ""): string => `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`;
const list = (rows: string[], none: string): string => (rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${esc(none)}</p>`);
const notice = (): string => (S.msg ? noticeHtml(t, { level: S.msg.level, text: S.msg.text, ...(S.msg.how ? { how: S.msg.how } : {}), ...(S.msg.field ? { field: S.msg.field } : {}) } as Parameters<typeof noticeHtml>[1]) : "");
const allergyBar = (p: string): string => { const a = M.allergies(p); return a.length ? alertNoteHtml(t, { word: "allergy", text: a.join(", "), how: t("hc_allergic_how") }) : `<p class="sub">${esc(t("hc_no_allergy"))}</p>`; };
/** A dangerous result calls the clinicians on whatever page they are, until somebody says what was done (LIVE ALERTS). */
let BOX: MedAlertBox | null = null; const BELL = new AlertBell();
const host = (): MedAlertHost => ({ t, me: me(), line: ["ama", "nia"], people: [...TEAM], name: who, num, when: (m) => C.clock(m * 60_000), text: (o) => t("hc_critical", { name: name(o.p), test: testWord(o.test), n: val(o.test, o.result ?? 0) }), typed: S.f.al_text ?? "", box: BOX });
const callCards = (): AlertCard[] => (hidden() ? [] : medCallCards(BACKS, { ...host(), line: ["nia", "ama"] }, (b) => t("hc_cb_ill", { name: name(b.p) }), (b) => [telOf(b.p)].filter(Boolean)));
const calls = (): string => (M.can(me(), "confirm") && !hidden() ? medAlertsHtml(M, host()) : "") + alertListHtml(t, callCards(), num);
/** The number the person gave for the calls, in the shared phone field (ts/src/fields.ts). In the real app it lives in the vault. */
let BACKS: LiveCallBacks, TEL: Record<string, { country: string; digits: string }> = {}, FCTX: { key: string; ctx: FieldCtx } | null = null;
function fieldCtx(): FieldCtx {
  const key = `${C.locale()}|${S.lang}`; if (FCTX?.key === key) return FCTX.ctx;
  const packs = DATA.packs as unknown as FieldCtx["packs"], ctx: FieldCtx = { t, lang: C.locale(), packs, packOrder: DATA.packOrder, countryName: countryNamer(C.locale(), packs, t("sample_country")), onPhone: (id, v) => { const x = { country: v.country, digits: v.digits }; if (id === "pcTel") TEL[S.p] = x; else if (id === "dtTel") TELS.phone = x; else if (id === "dtCall") TELS.call_phone = x; } };
  FCTX = { key, ctx }; return ctx;
}
/** The country's own sample number, only ever in the sample clinic. */
const SAMPLE_TEL = (): string => phoneSample(phoneRules(fieldCtx().packs[S.country]?.ph ?? null)).replace(/\D/g, "");
const telOf = (p: string): string => { const x = TEL[p] ?? telParts(D.of(p).phone); return x && phoneValue(fieldCtx(), x.country, x.digits).valid ? phoneDisplay(fieldCtx(), x.country, x.digits) : ""; };
const backWhy = (b: MedBack): string => t(b.why === "plan" ? "hc_cb_plan" : b.why === "year" ? "hc_cb_year" : b.why === "no_answer" ? "hc_cb_no" : "hc_cb_missed");
/** People to call: who feels ill stands above as an alert; the others wait here until somebody says what was done. */
function people(): string {
  const l = hidden() ? [] : BACKS.open().filter((b) => b.why !== "ill");
  return `<h2>${esc(t("hc_cb"))} <span class="count">${esc(num(hidden() ? 0 : BACKS.open().length))}</span></h2>${notice()}${l.length ? l.map((b) => card(`cb${b.id}`, name(b.p), `${alertNoteHtml(t, { word: "please_check", text: backWhy(b), ...(telOf(b.p) ? { how: telOf(b.p) } : {}) })}${field(`cb_${b.id}`, t("al_done_what"), t("hc_cb_hint"), { max: 200 })}<div class="acts">${btn(`cb_done:${b.id}`, t("hc_done"), true)}<button class="secondary" data-act="open:${esc(b.p)}">${esc(t("hc_open_visit"))}</button></div>`)).join("") : `<p class="sub">${esc(t("hc_nobody"))}</p>`}`;
}
/** Somebody at the check-in screen asked for help: the same card, for everybody who may meet people who arrive. */
const arrived = (): AlertCard[] => (hidden() || !M.can(me(), "arrivals") ? [] : medArrivalCards(KIOSK, { ...host(), line: ["nia", "rosa", "ama"] }, (id) => M.can(id, "arrivals"), (a) => `${a.number}: ${t(a.ask === "help" ? "hc_asked_help" : "hc_danger_sign")}`, (a) => [[DATA.i18n[a.lang]?.native ?? "", ...a.needs.map(kioskNeed)].filter(Boolean).join(" · ")].filter(Boolean)));
/** It sounds when it comes and at each call; never in the quiet duress view. A minute that passes is shown at once, but never while somebody types. */
let MINUTE = 0;
function ringNow(): void {
  if (!GATE.open || hidden()) return; const doc = M.can(me(), "confirm"), all = [...(doc ? medAlertCards(M, host()) : []), ...callCards(), ...arrived()];
  const s = BELL.due(all); if (s) alertRing(feelFor(s, { quiet: false, silent: false, lowData: false }).tones, EMULATOR_REGISTER.sounds.volume_gain[loadPrefs().volume] ?? 0.06);
  if (now() !== MINUTE) { if (!all.length || medMinuteDraw($("#screen"), draw)) MINUTE = now(); }
}

const kioskNeed = (n: MedNeed): string => t(n === "wheelchair" ? "hc_n_chair" : n === "sign_language" ? "hc_n_sign" : n === "reading" ? "hc_n_read" : "hc_n_quiet");
/** Who checked in alone on the kiosk: the number, the language and what the person needs, and a call for help that stays until somebody went. */
const came = (p: string): string => { const a = KIOSK.arrivals().find((x) => x.p === p); return a ? `<span>${esc([name(p) === a.number ? "" : a.number, DATA.i18n[a.lang]?.native ?? "", ...a.needs.map(kioskNeed)].filter(Boolean).join(" · "))}</span>` : ""; };
/** The room this person works in, and the next number for it. The wall shows the number; the name stays on this tablet. */
const ROOM_OF: Record<string, (typeof ROOMS)[number]> = { ama: "1", nia: "2" };   // only ever one of the clinic's own rooms, never what the page says
const myRoom = (): (typeof ROOMS)[number] => ROOM_OF[me()] ?? "1";
const roomWord = (r: string): string => t("hc_room_n", { n: num(Number(r)) });
const called = (x: MedCalled): string => { const n = name(x.p); return n === x.number ? n : `${n} · ${x.number}`; };
const backRow = (x: MedCalled, word: string): string => line(called(x), t("hc_minutes", { n: num(Math.max(0, now() - x.at)) }), M.can(me(), "arrivals") ? `<button class="secondary" data-act="c_back:${esc(x.number)}">${esc(word)}</button>` : "");
function roomCard(): string {
  if (hidden() || !M.can(me(), "arrivals")) return ""; const look = BOARD.lookFor(), away = BOARD.away(), lists = [look.length ? card("look", t("hc_look_for"), list(look.map((x) => backRow(x, t("hc_put_back"))), "")) : "", away.length ? card("away", t("hc_at_test"), list(away.map((x) => backRow(x, t("hc_is_back"))), "")) : ""].join("");
  if (!M.can(me(), "call")) return lists;
  const r = BOARD.rooms().find((x) => x.room === myRoom())!, x = r.now, first = BOARD.waiting()[0], go = r.state === "open" && !x && first && BOARD.danger(first.p) ? first : null;
  const body = r.state !== "open" ? `<div class="acts">${r.state === "soon" ? `<span class="tag">${esc(t("hc_soon"))}</span>` : ""}${btn("c_open", t("hc_open_room"), true)}</div>`
    : x ? `<p><strong>${esc(called(x))}</strong> <span class="tag">${esc(x.state === "called" ? t("hc_called_n", { n: num(x.calls) }) : x.state === "in" ? t("hc_in_room") : t("hc_brought"))}</span></p>${x.state === "called" && x.needs.length ? `<p class="sub">${esc([DATA.i18n[x.lang]?.native ?? "", ...x.needs.map(kioskNeed)].filter(Boolean).join(" · "))}${x.needs.includes("sign_language") ? ` · ${esc(t("hc_not_hear"))}` : ""}</p>` : ""}<div class="acts">${x.state === "in" ? `${btn(`open:${esc(x.p)}`, t("hc_open_visit"), true)}${btn("c_later", t("hc_to_test"))}` : `${btn("c_came", t("hc_in_room"), true)}${x.state !== "called" ? "" : x.calls < HEALTH_REG.board.call_times ? btn("c_again", t("hc_call_again")) : btn("c_missed", t("hc_look_for"))}`}</div>`
    : go ? alertNoteHtml(t, { word: "urgent", text: t("hc_go_to", { name: called(go) }), acts: KIOSK.calls().some((a) => a.number === go.number) ? [] : [{ label: t("hc_bring"), act: `c_fetch:${go.number}`, main: true }] })
    : `<div class="acts">${first ? btn("c_next", t("hc_call_next"), true) : `<span class="sub">${esc(t("hc_nobody"))}</span>`}${btn("c_soon", t("hc_soon"))}${btn("c_close", t("hc_close_room"))}</div>`;
  return card("room", t("hc_room"), `${choice("room", t("hc_room"), ROOMS, roomWord).replace(/<span>[^<]*<\/span><select /, `<select aria-label="${esc(t("hc_room"))}" `).replace(`<option value="${myRoom()}"`, `<option selected value="${myRoom()}"`)}${body}`) + lists;
}
/** Typing a name shows who is already known, so a person who comes back is never written down twice. */
const plainName = (x: string): string => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const knownAs = (x: string): string[] => { const q = plainName(x), n = D.find(x); return n.length ? n.slice(0, 5) : q.length < 2 ? [] : M.patients().filter((p) => plainName(name(p)).split(/\s+/).some((w, i, l) => l.slice(i).join(" ").startsWith(q))).sort((a, b) => Number(plainName(name(b)) === q) - Number(plainName(name(a)) === q) || name(a).localeCompare(name(b), C.locale())).slice(0, 5); };
function knownHtml(): string {
  const l = knownAs(S.f.name ?? ""), line0 = new Set(M.line().map((x) => x.p)); if (!l.length) return "";
  return `<ul data-order="fixed" data-why="most_used">${l.map((p) => { const b = M.field(p, "born").value ?? "", at = M.of(p, "arrived").at(-1)?.at; return line([name(p), b].filter(Boolean).join(" · "), at === undefined ? "" : t("hc_last_visit", { day: C.date(at * 60_000) }), line0.has(p) ? `<span class="tag">${esc(t("hc_waiting"))}</span>` : `<button class="primary" data-act="again:${esc(p)}">${esc(t("hc_to_line"))}</button>`); }).join("")}</ul>`;
}
/** Somebody who typed their name at the check-in screen may already have a record here. The desk says so; nothing is joined by itself. */
const bornOf = (p: string): string => String(M.field(p, "born").value ?? "");
const twoOf = (p: string, q: string): string => `${[name(p), bornOf(p)].filter(Boolean).join(" · ")} / ${[name(q), bornOf(q)].filter(Boolean).join(" · ")}`;
const sameCards = (): string => (hidden() || !M.can(me(), "join") ? "" : KIOSK.arrivals().flatMap((a) => KIOSK.maybe(a.p).map((q) => alertNoteHtml(t, { word: "please_check", text: t("hc_known", { name: name(q) }), how: twoOf(a.p, q), acts: [{ label: t("hc_same"), act: `same:${a.p}|${q}`, main: true }, { label: t("hc_other_person"), act: `other:${a.p}|${q}` }] }))).join(""));
/** Whoever cares for them sees it too, with the allergies of the record that may be theirs. */
const sameNote = (p: string): string => KIOSK.maybe(p).map((q) => alertNoteHtml(t, { word: "please_check", text: t("hc_known", { name: name(q) }), how: [twoOf(p, q), role() !== "reception" && M.allergies(q).length ? `${t("hc_allergies")}: ${M.allergies(q).join(", ")}` : ""].filter(Boolean).join(" · ") })).join("");
function waiting(): string {
  const by = new Map(M.line().map((x) => [x.p, x])), l = hidden() ? [] : KIOSK.order().map((p) => by.get(p)!);
  const rows = l.map((x) => { const signed = M.of(x.p, "signs").length > 0; return `<li><button class="jb" data-act="open:${esc(x.p)}">${signed ? colourTag(x.colour) : `<span class="tri">${esc(t("hc_not_checked"))}</span>`}<strong>${esc(name(x.p))}</strong><span>${esc(t("hc_minutes", { n: num(Math.max(0, now() - x.at)) }))}${M.allergies(x.p).length && role() !== "reception" ? ` · ${esc(t("hc_allergies"))}` : ""}</span>${came(x.p)}</button></li>`; });
  const others = hidden() ? [] : M.patients().filter((p) => !l.some((x) => x.p === p) && (M.of(p, "arrived").at(-1)?.at ?? 0) > now() - CLINIC_DAY);
  const un = l.filter((x) => !M.of(x.p, "signs").length).length;
  return `<h2>${esc(t("hc_waiting"))} <span class="count">${esc(num(l.length))}</span></h2><p class="sub">${esc(t("hc_waiting_note"))}</p>${alertListHtml(t, arrived(), num)}${sameCards()}${roomCard()}${un ? alertNoteHtml(t, { word: "please_check", text: `${t("hc_not_checked")}: ${num(un)}`, how: t("hc_unchecked_how") }) : ""}
    ${rows.length ? `<ul class="line" data-order="fixed" data-why="safety">${rows.join("")}</ul>` : `<p class="sub">${esc(t("hc_nobody"))}</p>`}
    ${M.can(me(), "register") && !hidden() ? card("new", t("hc_new"), `${notice()}${field("name", t("hc_name"), t("hc_name_hint"), { max: 60 })}<div id="known" aria-live="polite">${knownHtml()}</div>${field("born", t("hc_born"), "1984-05-30", { max: 10 })}<div class="acts">${btn("register", S.sure ? t("hc_other_person") : t("hc_add"), !S.sure)}</div>`) : ""}
    ${others.length ? card("seen", t("hc_seen_today"), list(others.map((p) => line(name(p), "", `<button class="secondary" data-act="open:${esc(p)}">${esc(t("hc_open_visit"))}</button>`)), "")) : ""}${lifeCard()}`;
}
/** Dangerous and not finished: it stays marked until somebody says what was done. */
const burning = (o: MedOrder): boolean => o.critical && !o.steps.some((x) => x.what === "done");
const orderLine = (o: MedOrder): string => line(testWord(o.test), o.result === null ? t("hc_no_result") : `${t("hc_result")}: ${val(o.test, o.result)}`,
  o.released === null ? "" : burning(o) ? alertTagHtml(t, "urgent") : o.confirmed ? `<span class="tag">${esc(t("hc_seen_by", { name: who(o.confirmed.by) }))}</span>` : M.can(me(), "confirm") ? `<button class="secondary" data-act="seen:${esc(o.id)}">${esc(t("hc_seen_it"))}</button>` : "");
/** What the insurer says, never what LynkOmni says: covered or not, about how much, and each claim's answer with the name behind it. With no
 *  internet the last answer shows with its day, and what is asked waits on the tablet. Urgent care never waits for any of it. */
const coverDay = (): number => Math.floor(Date.now() / 86_400_000), cvDay = (d: number): string => C.date(d * 86_400_000 + 43_200_000);
const coverOf = (p: string): { insurer: string; member: string } | null => { const o = M.of(p, "cover_link").at(-1); return o ? { insurer: String(o.d.insurer), member: String(o.d.member) } : null; };
const coverWord = (s: MedCoverState): string => t(s === "covered" ? "hc_cv_covered" : s === "grace" ? "hc_cv_late" : s === "waiting" || s === "ended" ? "hc_cv_ended" : "hc_cv_unknown");
const claimWord = (s: string): string => t(s === "sent" ? "hc_cv_sent" : s === "asked" ? "hc_cv_asked" : s === "refused" ? "hc_cv_no" : s === "paid" ? "hc_cv_paid" : "hc_cv_yes");
/** Listening to the visit: only after the person's yes, only online, only in a language that passed its test. Sentences come one by one; none
 *  is in the note until the clinician keeps it, and where the two listeners heard something different they say which is right. */
let LISTEN: LiveListening, TALK: { id: string; p: string; next: number } | null = null, RUNS = 0;
const hearsLang = (): boolean => (SPEECH_LANGUAGES[S.lang]?.state ?? "closed") !== "closed" && !!MED_SAMPLE_TALK[S.lang];
const heardHtml = (x: string): string => medWatch(x, SPEECH_LANGUAGES[S.lang]?.watch ?? []).map((w) => (w.watch ? `<mark>${esc(w.word)}</mark>` : esc(w.word))).join("");
/** The demo's sentences, one every two seconds. Listening ends by itself when the visit is no longer on the screen, at Lock and with no internet. */
function listening(): void {
  const r = TALK && LISTEN.runs.get(TALK.id); LISTEN.tick(); if (!TALK || !r || r.state !== "on") return;
  if (!GATE.open || r.by !== me() || S.view !== "patient" || S.p !== TALK.p || !S.online) { LISTEN.stop(TALK.id); draw(); return; }
  const l = MED_SAMPLE_TALK[S.lang] ?? []; if (S.ticks % 5 || TALK.next >= l.length || document.activeElement instanceof HTMLInputElement) return;
  const x = l[TALK.next]!; TALK.next += 1; LISTEN.hear(TALK.id, { id: String(TALK.next), lang: S.lang, who: x.who, text: x.text, ...(x.other ? { other: x.other } : {}) }); draw();
}
function listenCard(p: string): string {
  const title = t("hc_ls"), heard = TALK?.p === p ? LISTEN.runs.get(TALK.id) : undefined, r = heard?.by === me() ? heard : undefined, says = (k: string): string => card("listen", title, `<p class="sub">${esc(t(k))}</p>`);
  if (!M.allows("listening")) return says("hc_soon");
  if (!r || r.state === "gone") return !hearsLang() ? says("hc_ls_lang") : !S.online ? says("hc_ls_net") : card("listen", title, `<label class="tick"><input type="checkbox" data-field="ls_yes" ${S.f.ls_yes ? "checked" : ""}><span>${esc(t("hc_ls_yes"))}</span></label><div class="acts">${btn("ls_start", t("hc_ls_start"))}</div>`);
  const on = r.state === "on";
  return card("listen", title, `<p class="sub" role="status">${esc(t(on ? "hc_ls_on" : "hc_ls_keep_note"))}</p>${on ? `<div class="acts">${btn("ls_end", t("hc_ls_end"), true)}${btn("ls_stop", t("hc_ls_stop"))}</div>` : ""}
    ${r.lines.length ? `<ul class="heard" data-order="fixed" data-why="steps">${r.lines.map((l) => `<li><p><span class="sub">${esc(l.who === "person" ? name(p) : who(r.by))}</span> ${heardHtml(l.text ?? "")}</p>${on ? "" : l.other !== undefined ? `<p class="sub">${esc(t("hc_ls_which"))}</p><div class="acts">${[["first", l.text], ["second", l.other]].filter(([, x]) => x).map(([k, x]) => `<button class="secondary" data-act="ls_${k}:${esc(l.id)}">${esc(x!)}</button>`).join("")}</div>` : `<div class="acts"><button class="secondary" data-act="ls_keep:${esc(l.id)}" aria-pressed="${!!l.kept}">${l.kept ? icon("ui-check") : ""}${esc(t("hc_ls_keep"))}</button></div>`}</li>`).join("")}</ul>` : ""}
    ${on ? "" : `<div class="acts">${r.lines.some((l) => l.kept) ? btn("ls_sign", t("hc_sign"), true) : ""}${btn("ls_drop", t("hc_ls_drop"))}</div>`}`);
}
/** A plan read by phone call, for a person with a button phone (MED-31). The clinician chooses how often; the cloud makes the calls. */
const PC_TIMES: Readonly<Record<string, readonly number[]>> = { "1": [480], "2": [480, 1200], "3": [480, 840, 1200], "4": [420, 720, 1020, 1320] };
const pcAt = (n: string): string => (PC_TIMES[n] ?? []).map((m) => new Intl.DateTimeFormat(C.locale(), { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(Date.UTC(2026, 0, 1, 0, m))).join(", ");
function planCard(p: string): string {
  const rx = M.rx(p).filter((x) => !x.stopped && x.how), last = M.of(p).filter((o) => o.kind === "call_plan" || o.kind === "call_stop").at(-1); if (!rx.length) return "";
  if (!M.allows("plan_calls")) return card("calls", t("hc_pc"), `<p class="sub">${esc(t("hc_soon"))}</p>`);
  if (last?.kind === "call_plan") { const l = last.d.lines as { rx: string; times: number[] }[]; return card("calls", t("hc_pc"), `${list(l.map((x) => line(rx.find((y) => y.id === x.rx)?.item ?? "", pcAt(String(x.times.length)))), "")}<p class="sub" role="status">${esc(t("hc_pc_wait"))}</p><div class="acts">${btn("pc_stop", t("hc_pc_stop"))}</div>`); }
  return card("calls", t("hc_pc"), `${phoneFieldHtml(fieldCtx(), { id: "pcTel", label: t("hc_tel"), country: (TEL[p] ?? telParts(D.of(p).phone))?.country ?? S.country, digits: (TEL[p] ?? telParts(D.of(p).phone))?.digits ?? "" })}${rx.map((x) => { const k = `pc_${x.id}`, v = S.f[k] ?? "0"; return `<label class="field" for="f_${esc(k)}"><span>${esc(`${x.item} · ${t("hc_pc_often")}`)}</span><select id="f_${esc(k)}" data-field="${esc(k)}">${["0", ...Object.keys(PC_TIMES)].map((n) => `<option value="${n}"${n === v ? " selected" : ""}>${esc(n === "0" ? num(0) : `${num(Number(n))} · ${pcAt(n)}`)}</option>`).join("")}</select></label>`; }).join("")}
    ${[["pc_shared", "hc_pc_shared"], ["pc_yes", "hc_ls_yes"]].map(([k, w]) => `<label class="tick"><input type="checkbox" data-field="${k}" ${S.f[k!] ? "checked" : ""}><span>${esc(t(w!))}</span></label>`).join("")}<div class="acts">${btn("pc_start", t("hc_pc_start"))}</div>`);
}
function coverCard(p: string): string {
  if (!M.allows("insurer_link")) return card("cover", t("hc_cover"), `<p class="sub">${esc(t("hc_soon"))}</p>`);
  const l = coverOf(p); if (!l) return card("cover", t("hc_cover"), `<div class="inline">${field("member", t("hc_cv_number"), "M-1041", { max: 20 })}${btn("cv_link", t("hc_add"))}</div>`);
  const { answer: a, fresh, why: noAnswer } = COV.check(l.insurer, l.member, "C1"), price = COV.price(l.insurer, l.member, "C1", VISIT), scan = `Q-${l.member}`, q = POST.letter("approval", scan, l.insurer), claims = POST.letters("claim").filter((c) => c.to === l.insurer && c.body["member"] === l.member), pays = M.can(me(), "bill");
  const bill = claimsLeft(p).length > 0, on = a && (a.state === "covered" || a.state === "grace"), free = (state: string) => claims.find((c) => c.state === state && !POST.waits("claim", c.id));
  const row = (c: (typeof claims)[number]): string => { const h = c.history.at(-1)!, said = [...c.history].reverse().find((x) => typeof x.d["pays"] === "number"), why = h.by && typeof h.d["why"] === "string" ? `${h.by}: ${h.d["why"]}` : ""; return line(`${C.money(Number(c.body["cents"]))} · ${cvDay(Number(c.body["day"]))}`, why || (said ? C.money(Number(said.d["pays"])) : ""), `<span class="tag">${esc(c.state === "appealed" ? t("hc_cv_again") : claimWord(c.state))}</span>`); };
  return `${card("cover", t("hc_cover"), `<p><strong>${esc(`${t("hc_cv_insurer")} · ${l.member}`)}</strong> ${a ? `<span class="tag">${esc(coverWord(a.state))}</span>` : ""}</p>${noAnswer ? `<p class="sub" role="status">${esc(t(noAnswer === "wait" ? "fd_wait_retry" : "td_po_refused"))}</p>` : a ? (fresh || S.online ? "" : `<p class="sub">${esc(t("hc_cv_old", { day: cvDay(a.day) }))}</p>`) : S.online ? "" : `<p class="sub">${esc(t("hc_cv_waits"))}</p>`}
    ${price && on ? `<p>${esc(t("hc_cv_about", { a: C.money(price.insurer), b: C.money(price.person) }))}</p>` : ""}
    ${claims.length ? list(claims.map(row), "") : ""}
    ${pays && free("asked") ? `<div class="inline">${field("cv_answer", t("hc_cv_asked"), t("hc_cv_right_hint"), { max: 200 })}${btn("cv_mend", t("hc_cv_send"))}</div>` : ""}
    ${pays && free("refused") ? `<div class="inline">${field("cv_why", t("hc_cv_right"), t("hc_cv_right_hint"), { max: 200 })}${btn("cv_appeal", t("hc_cv_look"))}</div>` : ""}
    <div class="acts">${pays && on && bill ? btn("cv_claim", t("hc_cv_send"), true) : ""}${q ? `<span class="tag">${esc(`${t("hc_cv_scan")} · ${t(q.state === "yes" ? "hc_cv_yes" : q.state === "no" ? "hc_cv_no" : "hc_cv_sent")}`)}</span>` : POST.waits("approval", scan) ? "" : on ? btn("cv_scan", `${t("hc_cv_scan")} · ${t("hc_cv_ask_scan")}`) : ""}</div>`)}${PO.html((x) => memberOf(x) === l.member)}`;
}
/** Two records that were joined and may be two people. A doctor or the clinical lead says whose each entry written since then is, one by one;
 *  what each had before, and every result of a test, goes to the right person by itself. */
const twoWord = (p: string, born: string): string => [NAMES[p] ?? name(p), born].filter(Boolean).join(" · ");
const entryWord = (o: MedOp): string => [ASIDE_WORD[o.kind] ? t(ASIDE_WORD[o.kind]!) : "", o.kind === "order" ? testWord(String(o.d["test"])) : entryText(o)].filter(Boolean).join(": ");
function twoCard(p: string): string {
  if (!M.can(me(), "settle")) return "";
  return M.joins(p).map((j) => { const pair = [["keep", twoWord(j.keep, j.born[1])], ["gone", twoWord(j.gone, j.born[0])]] as const;
    if (S.f.un !== j.gone) return card(`two${j.gone}`, t("hc_un"), `<p>${esc(pair.map((x) => x[1]).join(" / "))}</p><p class="sub">${esc(t("hc_un_by", { day: C.date(j.at * 60_000), name: who(j.by) }))}</p><div class="acts">${btn(`un_open:${esc(j.gone)}`, t("hc_un_two"))}</div>`);
    const l = M.unsorted(j.gone);
    return card(`two${j.gone}`, t("hc_un_two"), `${l.length ? `<p>${esc(t("hc_un_sort"))}</p>` : ""}<ul data-order="fixed" data-why="steps">${l.map((o) => `<li class="whose"><p><strong>${esc(entryWord(o))}</strong> <span class="sub">${esc(`${who(o.by)} · ${C.clock(o.at * 60_000)}`)}</span></p><div class="acts">${pair.map(([k, w]) => `<button class="secondary" data-act="un_is:${esc(o.id)}|${k}" aria-pressed="${S.f[`w_${o.id}`] === k}">${esc(w)}</button>`).join("")}</div></li>`).join("")}</ul>${field("un_why", t("hc_un_why"), t("hc_un_why_hint"), { max: 200 })}<div class="acts">${btn(`un_go:${esc(j.gone)}`, t("hc_un_go"), true)}${btn("un_shut", t("back"))}</div>`);
  }).join("");
}
/** After two records were parted, each asks for a check with the person, the other one's allergies beside it. */
const partedNote = (p: string): string => M.partNews(p).map((x) => alertNoteHtml(t, { word: "please_check", text: t("hc_un_news"), ...(x.allergies.length && role() !== "reception" ? { how: `${twoWord(x.other, "")} · ${t("hc_allergies")}: ${x.allergies.join(", ")}` } : {}), acts: M.can(me(), "confirm") ? [{ label: t("hc_un_seen"), act: `un_seen:${x.id}` }] : [] })).join("");
// ---- the other parts of a person's page (ts/src/medchart.ts)
const NOTE_BOX: Readonly<Record<MedNotePart, string>> = { said: "note", found: "n_found", think: "n_think", plan: "n_plan" };
const partsOf = (): Part[] => { const c = (a: Parameters<LiveMed["can"]>[1]) => M.can(me(), a); return ["visit", ...(c("field") ? ["person" as const] : []), ...(c("signs") ? ["lines" as const] : []), ...(c("letter") || c("note") || c("register") ? ["papers" as const] : [])]; };
const signWord = (id: MedSignId): string => t(id === "pulse" || id === "breaths" ? `hc_${id}` : `hx_${id}`), signLabel = (id: MedSignId): string => { const u = MED_SIGNS.find((x) => x.id === id)!.unit; return u ? `${signWord(id)} (${u})` : signWord(id); };
const signNum = (id: MedSignId, v: number): string => { const n = MED_SIGNS.find((x) => x.id === id)!.places; return new Intl.NumberFormat(C.locale(), { minimumFractionDigits: n, useGrouping: false }).format(v / 10 ** n); };
const signVal = (id: MedSignId, v: number): string => { const u = MED_SIGNS.find((x) => x.id === id)!.unit; return u ? medKeepOrder(`${signNum(id, v)} ${u}`, W.dir()) : signNum(id, v); };
const isoToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const isoDay = (d: string): string => C.date(Date.parse(`${d}T12:00:00Z`));
function codesHtml(): string { const q = plainName(S.f.ill ?? ""), l = q.length < 2 ? [] : ILL_CODES().filter((x) => plainName(x.what).startsWith(q) || plainName(x.code) === q).slice(0, 5); return l.length ? `<div class="acts">${l.map((x) => `<button class="secondary" data-act="ill_code:${esc(x.code)}" data-saves>${esc(`${x.what} · ${x.code}`)}</button>`).join("")}</div>` : ""; }
/** Sentences this place uses often. Choosing one puts it into its own box; nothing is signed by itself. */
function readyHtml(): string {
  const l = MED_NOTE_PARTS.flatMap((k) => medReady(M, k).map((x) => ({ ...x, k })));
  return `${l.length ? `<div class="inline"><label class="field" for="f_rd"><span>${esc(t("hx_ready"))}</span><select id="f_rd" data-field="rd">${l.map((x) => `<option value="${esc(x.id)}"${S.f.rd === x.id ? " selected" : ""}>${esc(`${t(`hx_${x.k}`)}: ${x.text}`)}</option>`).join("")}</select></label>${btn("rd_use", t("hc_add"))}${btn("rd_off", t("hd_remove"))}</div>` : ""}<div class="acts">${btn("rd_keep", t("hx_keep"))}</div>`;
}
const numberNote = (p: string): string => (hidden() ? [] : D.same(p)).map((q) => alertNoteHtml(t, { word: "please_check", text: t("hc_known", { name: name(q) }), how: twoOf(p, q) })).join("");
function personPage(p: string): string {
  const d = D.of(p), sex = S.f.dt_sex ?? M.field(p, "sex").value ?? "", tel = (k: "phone" | "call_phone", id: string, label: string): string => { const x = TELS[k] ?? telParts(d[k]); return phoneFieldHtml(fieldCtx(), { id, label, country: x?.country ?? S.country, digits: x?.digits ?? "" }); };
  return `${card("dt", t("hx_details"), `<div class="two">${field("dt_born", t("hc_born"), "1994-05-30", { max: 10, was: bornOf(p) })}<label class="field" for="f_dt_sex"><span>${esc(t("hx_sex"))}</span><select id="f_dt_sex" data-field="dt_sex"><option value="" data-place="first">${esc(t("hl_choose"))}</option>${MED_SEXES.map((x) => `<option value="${x}"${sex === x ? " selected" : ""}>${esc(t(x === "other" ? "hx_another" : `hx_${x}`))}</option>`).join("")}</select></label></div>
    ${tel("phone", "dtTel", t("hc_tel"))}${field("dt_address", t("hx_address"), t("hx_address_hint"), { max: 200, was: d.address })}<div class="two">${field("dt_own_no", t("hx_own"), "C-1024", { max: 30, was: d.own_no })}${field("dt_id_no", t("hx_idno"), "", { max: 40, was: d.id_no, secret: true })}</div>`)}
    ${card("dc", t("hc_contact"), `<div class="two">${field("dt_call_name", t("hc_name"), t("hc_name_hint"), { max: 80, was: d.call_name })}${field("dt_call_who", t("hx_rel"), t("hx_rel_hint"), { max: 60, was: d.call_who })}</div>${tel("call_phone", "dtCall", t("hc_tel"))}`)}
    <div class="acts">${btn("dt_save", t("hx_save"), true)}${D.waits(p) && !S.online ? `<span class="tag">${esc(t("hc_cv_waits"))}</span>` : ""}</div>`;
}
/** Each sign that was measured, as a small line with the same facts below in words. Nothing says what is usual: that was not handed in. */
function linesPage(p: string): string {
  const rtl = W.dir() === "rtl", cards = MED_SIGNS.map((x) => { const l = medSignLine(M, p, x.id).slice(-8); if (!l.length) return ""; const q = medLinePoints(l.map((y) => y.v), 300, 90, 14, rtl), at = (y: { at: number }): string => `${C.date(y.at * 60_000)}, ${C.clock(y.at * 60_000)}`;
    return card(`ln_${x.id}`, signWord(x.id), `${l.length > 1 ? `<svg class="sline" viewBox="0 0 300 90" role="img" aria-label="${esc(`${signWord(x.id)}: ${l.map((y) => `${at(y)} ${signVal(x.id, y.v)}`).join("; ")}`)}"><polyline points="${q.map((y) => `${y.x},${y.y}`).join(" ")}"/>${q.map((y) => `<circle cx="${y.x}" cy="${y.y}" r="5"/>`).join("")}</svg>` : ""}${list([...l].reverse().map((y) => line(signVal(x.id, y.v), `${at(y)} · ${who(y.by)}`)), "")}`); }).join("");
  return cards ? `<div class="lines">${cards}</div>` : `<p class="sub">${esc(t("hc_none"))}</p>`;
}
const letterWord = (x: MedLetterOut): string => t(x.what === "sick" ? "hx_sick" : x.what === "letter" ? "hx_letter" : "hx_was"), rxNow = (p: string): MedRx[] => { const l = M.rx(p).filter((x) => !x.stopped), day = (x: MedRx): string => C.date(x.at * 60_000), last = l.at(-1); return last ? l.filter((x) => day(x) === day(last)) : []; };
function papersPage(p: string): string {
  const can = (a: Parameters<LiveMed["can"]>[1]) => M.can(me(), a), l = medLetters(M, p), said = can("note") ? medSaidNow(M, p) : [], rx = can("prescribe") ? rxNow(p) : [], print = (a: string): string => `<button class="secondary" data-act="${a}">${esc(t("hx_print"))}</button>`;
  const list0 = l.filter((x) => x.what === "was_here" || can("note"));
  return `${list0.length ? card("pp", t("hx_papers"), list(list0.map((x) => line(letterWord(x), [x.what === "sick" ? `${isoDay(x.from)} – ${isoDay(x.until)}` : x.what === "letter" ? x.to : "", t("hx_by", { name: who(x.by) }), C.date(x.at * 60_000)].filter(Boolean).join(" · "), x.off ? `<span class="tag">${esc(t("hx_off"))}</span>` : `<div class="acts po-acts">${print(`pr:${esc(x.id)}`)}${x.what !== "was_here" && can("letter") ? `<button class="secondary" data-act="lt_off:${esc(x.id)}">${esc(t("hx_cancel"))}</button>` : ""}</div>`)), "")) : ""}
    ${rx.length ? card("prx", t("hx_rx"), `${list(rx.map((x) => line(`${x.item} · ${num(x.qty)}`, x.how ?? "")), "")}<div class="acts">${print("pr:rx")}</div>`) : ""}
    ${can("letter") ? card("sick", t("hx_sick"), `<div class="two">${field("sk_from", t("hx_from"), isoToday(), { max: 10, was: isoToday() })}${field("sk_until", t("hx_until"), isoToday(), { max: 10 })}</div><div class="acts">${btn("sick", t("hc_sign"))}</div>`) + card("letter", t("hx_letter"), `${field("lt_to", t("hx_to"), t("hc_refer_hint"), { max: 80 })}${field("lt_text", t("hx_text"), t("hc_note_hint"))}<div class="acts">${btn("letter", t("hc_sign"))}</div>`) : ""}
    ${can("register") ? `<div class="acts">${btn("was", t("hx_was"))}</div>` : ""}
    ${can("note") ? card("yes", t("hx_consent"), `${list(said.map((x) => line(x.what, [`${t(x.who === "guardian" ? "hx_guardian" : "hx_person")}: ${t(x.yes ? "hx_yes" : "hx_no")}`, x.paper ? t("hx_paper") : "", `${who(x.by)}, ${C.date(x.at * 60_000)}`].filter(Boolean).join(" · "))), t("hc_none"))}<div class="two">${field("ys_what", t("hx_treat"), t("hc_cv_scan"), { max: 100 })}${choice("ys_who", t("hx_decides"), ["person", "guardian"], (x) => t(`hx_${x}`))}</div>
      ${[["ys_told", "hx_told"], ["ys_paper", "hx_paper"]].map(([k, w]) => `<label class="tick"><input type="checkbox" data-field="${k}" ${S.f[k!] ? "checked" : ""}><span>${esc(t(w!))}</span></label>`).join("")}<div class="acts">${btn("ys:yes", t("hx_yes"), true)}${btn("ys:no", t("hx_no"))}</div>`) : ""}`;
}
/** One paper, laid out for print; the print window also saves it as a PDF. A sick note names no illness. */
function printPaper(id: string): void {
  const p = S.p, l = medLetters(M, p).find((x) => x.id === id && !x.off), rx = id === "rx" && M.can(me(), "prescribe") ? rxNow(p) : []; if (!l && !rx.length) return;
  const by = l?.by ?? rx[0]!.by, day = C.date((l?.at ?? rx[0]!.at) * 60_000), title = l ? letterWord(l) : t("hx_rx"), n = name(p);
  const sections: DocSection[] = [l ? { heading: l.what === "letter" ? l.to : n, lines: [l.what === "sick" ? t("hx_sickl", { name: n, a: isoDay(l.from), b: isoDay(l.until) }) : l.what === "letter" ? l.text : t("hx_wasl", { name: n, place: t("hc_place"), day })] } : { heading: t("hc_medicines"), table: { head: [t("hc_medicines"), t("hc_how_many"), t("hc_take")], rows: rx.map((x) => [x.item, num(x.qty), x.how ?? ""]), num: [1] } }, { heading: "", lines: [t("hx_by", { name: who(by) }), t("hc_sample")] }];
  deliverOutput({ title, about: [t("hc_place"), [n, l?.what === "was_here" ? "" : bornOf(p)].filter(Boolean).join(" · "), day], sections, lang: S.lang, dir: W.dir(), file: title }, "print");
}
function patient(): string {
  const p = S.p, r = role(), can = (a: Parameters<LiveMed["can"]>[1]) => M.can(me(), a), v = SHOWN;
  const last = M.of(p, "signs").at(-1), signs = (last?.d.s ?? {}) as Record<string, number>, colour = last?.d.colour as MedColour | undefined;
  const parts: string[] = [];
  if (r !== "reception") parts.push(allergyBar(p) + (can("allergy") ? `<div class="inline">${field("allergy", t("hc_allergies"), "penicillin", { max: 60 })}${btn("allergy", t("hc_add"))}</div>` : ""));
  if (r !== "reception") parts.push(elseCard(p));
  if (can("signs")) parts.push(card("signs", t("hc_signs"), `${last ? `<p>${colour ? colourTag(colour) : ""} <span class="sub">${esc(MED_SIGNS.filter((x) => signs[x.id] !== undefined).map((x) => `${signWord(x.id)}: ${signVal(x.id, signs[x.id]!)}`).join(" · "))}</span></p>` : ""}
    <div class="two">${MED_SIGNS.map((x) => field(x.id, signLabel(x.id), signNum(x.id, MED_SAMPLE_SIGN_HINT[x.id]!), { whole: !x.places, max: 6 })).join("")}</div><p class="sub">${esc(t("hc_choose_colour"))}</p><div class="acts">${(["red", "orange", "yellow", "green"] as const).map((c) => `<button class="tri tri-${c} trib" data-act="colour:${c}" data-saves>${esc(colourWord(c))}</button>`).join("")}</div>`));
  if (can("note")) parts.push(listenCard(p));
  if (can("note")) parts.push(card("notes", t("hc_notes"), `${list(((v.notes as string[] | undefined) ?? []).map((x) => line(x.split("\n").join(" · "), "")), t("hc_none"))}${MED_NOTE_PARTS.map((k) => field(NOTE_BOX[k], t(`hx_${k}`), k === "said" ? t("hc_note_hint") : k === "found" ? t("ma_answer_hint") : k === "think" ? t("hc_ill_hint") : t("hc_take_hint"))).join("")}<div class="acts">${btn("note", t("hc_sign"), true)}</div>${readyHtml()}`));
  if (can("note")) { const pr = M.problems(p); parts.push(card("ill", t("hc_ill"), `${list(pr.map((x) => line(x.code ? `${x.what} · ${x.code}` : x.what, [who(x.by), t("hc_since", { day: C.date(x.since * 60_000) })].filter(Boolean).join(" · "), x.over === null ? btn(`ill_over:${x.id}`, t("hc_ill_over")) : `<span class="tag">${esc(t("hc_ill_over"))}</span>`)), t("hc_none"))}${field("ill", t("hc_ill"), t("hc_ill_hint"), { max: 60 })}<div id="illCodes">${codesHtml()}</div><div class="acts">${btn("ill_add", t("hc_add"))}</div>`)); }
  if (v.tests) parts.push(card("tests", t("hc_tests"), `${list(M.orders(p).map(orderLine), t("hc_none"))}${can("order") ? `<div class="inline">${choice("test", t("hc_tests"), TESTS, testWord)}${btn("order", t("hc_order"))}</div>` : ""}`));
  if (v.medicines) parts.push(card("meds", t("hc_medicines"), `${list(M.rx(p).map((x) => line(`${x.item} · ${num(x.qty)}`, [x.how ?? "", x.reason ? `${t("hc_reason")}: ${x.reason}` : ""].filter(Boolean).join(" · "), `<span class="tag">${esc(t(x.left < 1 ? "hc_given" : x.stopped ? "ma_stopped" : "hc_to_do"))}</span>${can("prescribe") && x.left < 1 && !M.rx(p).some((y) => y.item === x.item && y.at > x.at) ? `<button class="secondary" data-act="rx_again:${esc(x.id)}">${esc(t("ma_again"))}</button>` : ""}`)), t("hc_none"))}
    ${can("prescribe") ? `${WARN ? `${alertNoteHtml(t, { word: "please_check", text: warnWords(WARN), how: t("hc_warn_how") })}${field("reason", t("hc_reason"), t("hc_reason_hint"))}` : ""}<div class="inline">${choice("item", t("hc_medicines"), ITEMS, (x) => x)}${field("qty", t("hc_how_many"), num(20), { whole: true, max: 4 })}${field("days", t("hc_days"), num(7), { whole: true, max: 3 })}</div><div class="inline">${field("take", t("hc_take"), t("hc_take_hint"), { max: 120 })}${btn("prescribe", t("hc_prescribe"), !WARN)}</div>` : ""}`));
  if (can("refer")) parts.push(card("refer", t("hc_refer"), `<div class="inline">${field("to", t("hc_refer_to"), t("hc_refer_hint"), { max: 80 })}${btn("refer", t("hc_send"))}</div>`));
  if (can("bill")) parts.push(MONEY.patient(p));
  if (can("prescribe") || can("question")) parts.push(planCard(p));
  if (can("arrivals")) parts.push(CALENDAR.patient(p));
  if (can("cover")) parts.push(coverCard(p));
  if (can("register")) parts.push(codeCard(p));
  parts.push(twoCard(p));
  const all = partsOf(), on = all.includes(S.part) ? S.part : "visit", tabsRow = all.length > 1 ? `<nav class="acts" aria-label="${esc(name(p))}" data-order="fixed" data-why="most_used">${all.map((x) => `<button class="secondary" data-act="part:${x}" aria-pressed="${on === x}">${esc(t(x === "person" ? "hx_details" : `hx_${x}`))}</button>`).join("")}</nav>` : "";
  const top = `<button class="link" data-act="back">${icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(name(p))}</h2>${tabsRow}${notice()}${partedNote(p)}${sameNote(p)}${numberNote(p)}`;
  if (on !== "visit") return `${top}${on === "person" ? personPage(p) : on === "lines" ? linesPage(p) : papersPage(p)}`;
  return `${top}${parts.join("")}${can("note") && M.line().some((x) => x.p === p) ? `<div class="acts">${btn("finish", t("hc_finish"), true)}</div>` : ""}`;
}
const VISIT = 5_000;
let WARN: string[] | null = null, SHOWN: Record<string, unknown> = {};
const warnWords = (w: string[]): string => w.map((x) => (x.startsWith("allergy:") ? `${t("hc_allergic", { list: x.slice(8) })}.` : x.startsWith("clash:") ? t("hc_w_clash", { what: x.slice(6) }) : t("hc_w_list"))).join(" ");
function medicines(): string {
  const all: MedRx[] = hidden() ? [] : M.rx(), todo = all.filter((x) => x.left > 0 && !x.stopped);
  return `<h2>${esc(t("hc_medicines"))}</h2>${notice()}${card("give", t("hc_to_do"), list(todo.map((x) => line(`${name(x.p)} · ${x.item} · ${num(x.qty)}`, [x.how ?? "", M.allergies(x.p).length ? t("hc_allergic", { list: M.allergies(x.p).join(", ") }) : "", x.reason ? `${t("hc_reason")}: ${x.reason}` : ""].filter(Boolean).join(" · "), x.asked ? `<span class="tag">${esc(t("ma_waits"))}</span>` : M.news(x).length ? `<span class="tri tri-orange">${esc(t("ma_new"))}</span><button class="secondary" data-act="askdoc:${esc(x.id)}">${esc(t("ma_ask"))}</button>` : `<button class="primary" data-act="dispense:${esc(x.id)}">${esc(t("hc_give"))}</button>`)), t("hc_nobody")))}
    ${card("stock", t("hc_stock"), hidden() ? "" : list([...M.stock()].sort((a, b) => a.expiry - b.expiry).map((b) => line(`${b.item} · ${b.batch}`, `${t("hc_left", { n: num(b.left) })} · ${t("hc_until", { day: C.date(b.expiry * 60_000) })}`, b.hold ? `<span class="tag">${esc(t("hc_held"))}</span>` : `<button class="secondary" data-act="hold:${esc(b.batch)}">${esc(t("hc_hold"))}</button>`)), ""))}`;
}
function tests(): string {
  const all = hidden() ? [] : M.orders(), todo = all.filter((o) => o.result === null);
  return `<h2>${esc(t("hc_tests"))}</h2>${notice()}${card("todo", t("hc_to_do"), todo.length ? `<ul data-order="fixed" data-why="time_size">${todo.map((o) => `<li class="row"><div><strong>${esc(name(o.p))} · ${esc(testWord(o.test))}</strong><span class="sub">${esc(t("hc_asked_by", { name: who(o.by) }))}</span></div><div class="inline">${field(`r_${o.id}`, `${t("hc_result")} (${medSampleTest(o.test).unit})`, medValueText(medSampleTest(o.test).usual.low, medSampleTest(o.test).places), { max: 8 })}${btn(`result:${o.id}`, t("hc_release"), true)}</div></li>`).join("")}</ul>` : `<p class="sub">${esc(t("hc_none"))}</p>`)}
    ${card("done", t("hc_done"), list(all.filter((o) => o.result !== null).map((o) => line(`${name(o.p)} · ${testWord(o.test)}`, `${t("hc_result")}: ${val(o.test, o.result ?? 0)}`, burning(o) ? alertTagHtml(t, "urgent") : `<span class="tag">${esc(o.confirmed ? t("hc_seen_by", { name: who(o.confirmed.by) }) : t("hc_not_seen"))}</span>`)), t("hc_none")))}`;
}
function open(): string {
  const all = hidden() ? [] : M.open();
  return `<h2>${esc(t("hc_open"))}</h2>${notice()}${asideCard()}${M.can(me(), "answer") && !hidden() ? medAskHtml(P, { t, esc, name, who, num, warn: warnWords, typed: (k) => S.f[k] ?? "" }) : ""}${card("open", t("hc_open"), list(all.map((x) => line(`${name(x.p)} · ${x.kind === "test" ? testWord(M.orders().find((o) => o.id === x.id)?.test ?? "") : t("hc_refer")}`, who(x.owner), x.kind === "referral" ? `<button class="secondary" data-act="closeref:${esc(x.id)}">${esc(t("hc_patient_back"))}</button>` : `<button class="secondary" data-act="open:${esc(x.p)}">${esc(t("hc_open_visit"))}</button>`)), t("hc_done")))}`;
}

const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => back(), redraw: () => draw(), rtl: () => document.getElementById("screen")?.getAttribute("dir") === "rtl" });
const WAIT = new PageWait();
let REFIT: () => void = () => undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (GATE.open ? { id: S.view, path: PATH[S.view], step: S.view === "patient" ? "visit" : undefined } : null), state: S, keys: ["view", "p", "part"], draw: () => { S.msg = null; WARN = null; S.f = {}; TELS = {}; look(); draw(); }, scroll: () => $("#screen").querySelector<HTMLElement>(".rbody"), device: "tablet" });
}
function draw(): void {
  const el = $("#screen"); if (!el) return;
  if (GATE.open && S.view !== "patient" && !tabs().includes(S.view)) S.view = tabs()[0]!;
  if (GATE.open && S.view === "patient" && (hidden() || !tabs().includes("waiting"))) S.view = tabs()[0]!;   // the next person never lands on a visit that is not theirs
  DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const top = (bar: string): string => `<header class="rtop"><strong>${esc(MEDJOIN.on ? "LynkOmni" : t("hc_place"))}</strong>${bar}</header>`;
  if (!GATE.open) el.innerHTML = `${top("")}<div class="rbody">${MEDJOIN.on ? MEDJOIN.html(`<button class="link" data-act="hd:sample">${esc(t("hc_samples"))}</button>`) : GATE.view()}</div>${DSH.overlay()}`;
  else { const T = tabs(), body = S.view === "patient" ? patient() : S.view === "medicines" ? medicines() : S.view === "tests" ? tests() : S.view === "open" ? open() : S.view === "calls" ? people() : S.view === "money" ? MONEY.page(notice()) : S.view === "day" && !hidden() ? CALENDAR.html(notice()) : S.view === "day" ? `<h2>${esc(t("md_tab"))}</h2>` : S.view === "staff" ? notice() + CREWPAGE.html() : S.view === "reports" ? REPORT.html() : S.view === "tasks" ? TODO.html() : S.view === "links" ? notice() + MEDLINKS.html() : S.view === "devices" ? notice() + MEDDEVS.html() : waiting();
    el.innerHTML = `${top(DSH.bar())}<div class="rbody" data-wait-area data-shape="list">${GATE.whoRow()}${T.length > 1 ? `<nav class="acts" aria-label="${esc(t("hc_place"))}" data-order="fixed" data-why="most_used">${T.map((v) => `<button class="secondary" data-act="view:${v}" aria-pressed="${S.view === v}">${esc(tabWord(v))}</button>`).join("")}</nav>` : ""}${calls()}${body}<p class="sub">${esc(t("hc_sample"))}</p></div>${DSH.overlay()}`; }
  $("#mark").innerHTML = DATA.brand.body; const ad = document.getElementById("address"); if (ad) ad.textContent = DSH.address();
  wireFields(el, fieldCtx()); wireNotices(el); if (GATE.open) pageWaiting(WAIT, S, el, t, draw);
  if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
/** Opening a visit is one look, written down with who looked; the parts are the ones this person's role may see. */
/** Asked when a person's page opens, and again after five minutes or when the internet is back; the last answer stays with its day. */
function askCover(): void {
  if (S.view !== "patient" || !GATE.open || hidden() || !S.online || !M.can(me(), "cover") || !M.allows("insurer_link")) return; const l = coverOf(S.p), u = me(), p = S.p;
  if (l) void COV.ask(u, l.insurer, l.member, "C1").then((moved) => { if (moved && me() === u && S.p === p && S.view === "patient") medDrawSoon(() => $("#screen"), draw); });
}
function look(): void { SHOWN = {}; if (S.view !== "patient" || !GATE.open || hidden()) return; askCover(); const v = M.view(me(), S.p); if (v.ok) SHOWN = v.parts; tell(); }
const refresh = (): void => { const v = S.view === "patient" ? SHOWN : null; if (v?.notes) v.notes = M.of(S.p, "note").filter((o) => !o.d.topic).map((o) => String(o.d.text)); };
function back(): void { S.msg = null; S.f = {}; WARN = null; if (TRAIL?.canBack()) TRAIL.back(); else { S.view = tabs()[0]!; draw(); } }
const whole = (k: string): number | null => { const v = plain(S.f[k] ?? "").trim(); return /^\d{1,6}$/.test(v) ? Number(v) : null; };
const need = (k: string, text = t("hc_need")): void => { S.msg = { level: "error", text, how: t("hc_need_how"), field: `f_${k}` }; };
const done = (...k: string[]): void => { for (const x of k) delete S.f[x]; S.msg = { level: "success", text: t("hc_saved") }; };
function act(a: string): void {
  if (a === "hd:sample") { void JOINDESK.deviceInvite("cleo", "staff", "").then((c) => { S.f.hd_code = c; draw(); }); return; } if (MEDJOIN.act(a)) return; if (MEDJOIN.on) return;
  if (GATE.act(a)) { if (!GATE.open) { S.f = {}; S.msg = null; WARN = null; S.p = ""; S.view = "waiting"; SHOWN = {}; CDESK.clear(); MONEY.clear(); CALENDAR.clear(); CREWPAGE.clear(); REPORT.clear(); } draw(); return; }
  if (!GATE.open || (hidden() && !a.startsWith("view:"))) { draw(); return; }
  if (PO.act(a)) return;
  if (a === "md:book") { const p = S.p; act("view:day"); if (S.view === "day") { CALENDAR.choose(p); draw(); } return; }
  if (a.startsWith("md:")) { if (S.view !== "day") return; S.msg = null; CALENDAR.act(a); tell(); return; } if (a.startsWith("st:")) { S.msg = null; CREWPAGE.act(a); return; } if (REPORT.act(a)) return;
  if (TODO.act(a)) return; if (a.startsWith("mb:")) { S.msg = null; MONEY.act(a); refresh(); tell(); draw(); void PO.kick(); return; } if (a.startsWith("hl:")) { S.msg = null; MEDLINKS.act(a); return; } if (a.startsWith("hd:")) { S.msg = null; MEDDEVS.act(a); return; }
  { const r = medAlertAct(KIOSK.calls().some((x) => a.split(":")[2] === x.number) ? KIOSK : BACKS.open().some((x) => a.split(":")[2] === x.id) ? BACKS : M, me(), a, S.f.al_text ?? ""); if (r) { BOX = r.box; if (!BOX) delete S.f.al_text; if (r.wrote) S.msg = null; tell(); draw(); return; } }
  const i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1), u = me(), p = S.p, f = (x: string): string => (S.f[x] ?? "").trim();
  if (k === "back") { back(); return; }
  if (k !== "prescribe" && k !== "rx_again") WARN = null; if (k !== "register") S.sure = false;
  if (k === "view" || k === "open") CDESK.clear();
  if (k === "view") { S.view = v as View; S.p = ""; S.msg = null; S.f = {}; if (v === "open" && CDESK.leads(u)) ask(CDESK.load(u), t("hc_as")); }
  else if (k === "as_in" || k === "as_out") ask(CDESK.settle(u, v, k === "as_in").then((r) => { if (r.ok) window.setTimeout(() => { done(); draw(); }); return r; }), t("hc_as"));
  else if (k === "pcode") ask(CDESK.code(u, p), t("hc_pcode"));
  else if (k === "else") ask(CDESK.elsewhere(u, p), t("hc_else"), { not_shared: "hc_else_no" });
  else if (k === "un_open") { S.f = { un: v }; S.msg = null; }
  else if (k === "un_shut") { S.f = {}; S.msg = null; }
  else if (k === "un_is") { const [id = "", w = ""] = v.split("|"); if (w === "keep" || w === "gone") S.f[`w_${id}`] = w; S.msg = null; }
  else if (k === "un_go") { const l = M.unsorted(v), whose = Object.fromEntries(l.flatMap((o) => { const w = S.f[`w_${o.id}`]; return w === "keep" || w === "gone" ? [[o.id, w] as const] : []; })); if (l.some((o) => !whose[o.id])) S.msg = { level: "error", text: t("hc_need"), how: t("hc_un_sort") }; else if (!f("un_why")) need("un_why"); else if (M.part(u, v, f("un_why"), whose).ok) { S.f = {}; done(); look(); } }
  else if (k === "un_seen") { if (M.partSeen(u, p, v).ok) done(); }
  else if (k === "same" || k === "other") { const [x = "", y = ""] = v.split("|"); if ((k === "same" ? KIOSK.same(u, x, y) : KIOSK.other(u, x, y)).ok) done(); }
  else if (k === "el_add") { if (M.allergy(u, p, v).ok) done(); }
  else if (k === "em_sample") { S.f.em_code = CARD_SAMPLE; S.msg = null; }
  else if (k === "em_open") { if (!f("em_code")) need("em_code"); else if (!f("em_why")) need("em_why"); else ask(CDESK.card(u, f("em_code"), f("em_why")), t("hc_em_code"), { unknown: "hc_em_bad" }); }
  else if (k === "open") { if (M.patients().includes(v) && tabs().includes("waiting")) { S.view = "patient"; S.p = v; S.part = "visit"; S.msg = null; S.f = {}; TELS = {}; look(); } }
  else if (k === "part") { const x = partsOf().find((y) => y === v); if (x) { S.part = x; S.msg = null; S.f = {}; TELS = {}; if (S.online && x === "person") void D.round(u); const b = document.querySelector("#screen .rbody"); if (b) b.scrollTop = 0; } }
  else if (k === "dt_save") {
    const b = S.f.dt_born === undefined ? null : plain(S.f.dt_born).trim(), sex = S.f.dt_sex, x: Partial<Record<MedDetailField, string>> = {}; for (const y of ["address", "own_no", "id_no", "call_name", "call_who"] as const) if (S.f[`dt_${y}`] !== undefined) x[y] = S.f[`dt_${y}`]!;
    const bad = (["phone", "call_phone"] as const).find((y) => { const n = TELS[y]; if (!n) return false; const w = phoneValue(fieldCtx(), n.country, n.digits); if (n.digits && !w.valid) return true; x[y] = n.digits ? w.international : ""; return false; });
    if (b && !KIOSK.bornOk(b)) need("dt_born", t("hc_need_born")); else if (bad) S.msg = { level: "error", text: t(bad === "phone" ? "hc_tel" : "hc_contact"), how: t("hc_need_how") };
    else { if (b && b !== bornOf(p)) M.setField(u, p, "born", b); if (sex && MED_SEXES.some((y) => y === sex) && sex !== M.field(p, "sex").value) M.setField(u, p, "sex", sex); if (D.set(u, p, x).ok) { S.f = {}; TELS = {}; done(); if (S.online) void D.round(u); } }
  }
  else if (k === "sick") { const r = medSick(M, u, p, plain(S.f.sk_from ?? isoToday()).trim(), plain(f("sk_until"))); if (r.ok) { done("sk_from", "sk_until"); printPaper(r.id); } else if (r.why === "order") need("sk_until", t("hx_order")); else if (r.why !== "role") need(r.why === "from" ? "sk_from" : "sk_until"); }
  else if (k === "letter") { const r = medLetter(M, u, p, f("lt_to"), f("lt_text")); if (r.ok) { done("lt_to", "lt_text"); printPaper(r.id); } else if (r.why !== "role") need(r.why === "to" ? "lt_to" : "lt_text"); }
  else if (k === "was") { const r = medWasHere(M, u, p); if (r.ok) { done(); printPaper(r.id); } }
  else if (k === "lt_off") { if (medLetterOff(M, u, v).ok) done(); }
  else if (k === "pr") printPaper(v);
  else if (k === "ys") { const r = medSaid(M, u, p, { what: f("ys_what"), yes: v === "yes", who: S.f.ys_who === "guardian" ? "guardian" : "person", paper: !!S.f.ys_paper, explained: !!S.f.ys_told }); if (r.ok) done("ys_what", "ys_who", "ys_paper", "ys_told"); else if (r.why === "what") need("ys_what"); else if (r.why === "explained") S.msg = { level: "error", text: t("hc_need"), how: t("hx_told") }; }
  else if (k === "ill_code") { const x = ILL_CODES().find((y) => y.code === v); if (x && M.problem(u, p, x.what, undefined, x.code).ok) done("ill"); }
  else if (k === "rd_use" || k === "rd_off") { const l = MED_NOTE_PARTS.flatMap((y) => medReady(M, y).map((z) => ({ ...z, y }))), x = l.find((z) => z.id === S.f.rd) ?? l[0]; if (x && k === "rd_off") { if (medReadyOff(M, u, x.id).ok) done("rd"); } else if (x) { const b = NOTE_BOX[x.y]; S.f[b] = [f(b), x.text].filter(Boolean).join(" "); S.msg = null; } }
  else if (k === "rd_keep") { const y = MED_NOTE_PARTS.find((z) => NOTE_BOX[z] === S.f.n_last && f(NOTE_BOX[z])) ?? MED_NOTE_PARTS.find((z) => f(NOTE_BOX[z])); if (!y) need("note"); else { const r = medReadyAdd(M, u, y, f(NOTE_BOX[y]), M.patients().map(name)); if (r.ok) done(); else if (r.why === "name") need(NOTE_BOX[y], t("hx_noname")); } }
  else if (k.startsWith("c_")) { const R = myRoom(); S.msg = null; if (k === "c_next") BOARD.next(u, R); else if (k === "c_again") BOARD.again(u, R); else if (k === "c_came") BOARD.came(u, R); else if (k === "c_missed") BOARD.missed(u, R); else if (k === "c_later") BOARD.later(u, R); else if (k === "c_fetch") BOARD.bring(u, R, v); else if (k === "c_back") BOARD.back(u, v); else BOARD.setRoom(u, R, k === "c_open" ? "open" : k === "c_soon" ? "soon" : "closed"); }
  else if (k === "cv_link") { const m = plain(f("member")).toUpperCase(); if (!m) need("member"); else { M.put(u, p, "cover_link", { insurer: "sample", member: m }); done("member"); askCover(); } }
  else if (k === "cv_claim") { sendClaims(p); done(); }
  else if (k === "cv_scan") { const l = coverOf(p); if (l) BILLS.approval(u, l.insurer, { id: `Q-${l.member}`, member: l.member, code: "S1", cents: 8 * VISIT, emergency: false }); done(); }
  else if (k === "cv_appeal" || k === "cv_mend") { const l = coverOf(p), w = k === "cv_mend", box = w ? "cv_answer" : "cv_why", c = POST.letters("claim").find((x) => x.body["member"] === l?.member && x.state === (w ? "asked" : "refused") && !POST.waits("claim", x.id)); if (!f(box)) need(box); else if (c && (w ? BILLS.mend(u, c.id, f(box)) : BILLS.appeal(u, c.id, f(box))).ok) done(box); }
  else if (k === "again") { const n = M.patients().includes(v) ? KIOSK.atDesk(u, v, { lang: S.lang }) : null; if (n?.ok) { done("name", "born"); S.msg = { level: "success", text: `${t("hc_saved")} ${name(v)} · ${n.ticket.number}` }; } }
  else if (k === "register") { const b = plain(f("born")), same = knownAs(f("name")).filter((q) => plainName(name(q)) === plainName(f("name"))); if (!f("name")) need("name"); else if (b && !KIOSK.bornOk(b)) need("born", t("hc_need_born")); else if (same.length && !S.sure) { S.sure = true; S.msg = { level: "warning", text: t("hc_known", { name: name(same[0]!) }), how: t("hc_to_line") }; } else { S.sure = false; const r = M.register(u, { ref: `vault-${M.patients().length + 1}` }); if (r.ok) { NAMES[r.p] = f("name"); if (b) M.setField(u, r.p, "born", b); const n = KIOSK.atDesk(u, r.p, { lang: S.lang }); done("name", "born"); if (n.ok) S.msg = { level: "success", text: `${t("hc_saved")} ${n.ticket.number}` }; } } }
  else if (k === "allergy") { if (!f("allergy")) need("allergy"); else if (M.allergy(u, p, f("allergy").toLowerCase()).ok) done("allergy"); }
  else if (k === "ill_add") { const w = f("ill"); if (!w) need("ill"); else { M.problem(u, p, w); done("ill"); } }
  else if (k === "ill_over") { M.problemOver(u, a.slice(9)); done(); }
  else if (k === "colour") { const r = medSignsRead(Object.fromEntries(MED_SIGNS.map((x) => [x.id, plain(S.f[x.id] ?? "")])), MED_SAMPLE_SIGNS); if (!r.ok) need(r.at, r.why === "both" ? t("hc_need") : t("hc_not_possible")); else if (M.signs(u, p, r.s, v as MedColour).ok) done(...MED_SIGNS.map((x) => x.id)); }
  else if (k === "note") { const r = medNoteParts(M, u, p, Object.fromEntries(MED_NOTE_PARTS.map((x) => [x, f(NOTE_BOX[x])]))); if (r.ok) done("n_last", ...Object.values(NOTE_BOX)); else if (r.why === "empty") need("note"); }
  else if (k === "order") { if (M.order(u, p, f("test") || "glucose").ok) done(); }
  else if (k === "seen") { if (M.confirm(u, v).ok) done(); }
  else if (k === "prescribe") { const q = whole("qty"), dd = f("days") ? whole("days") : undefined; if (!q) need("qty", t("hc_need_whole")); else if (dd === null || dd === 0) need("days", t("hc_need_whole")); else if (!f("take")) need("take"); else { const r = M.prescribe(u, p, f("item") || ITEMS[0]!, q, f("reason") || undefined, f("take"), dd ?? undefined); if (r.ok) { WARN = null; done("qty", "reason", "take", "days"); } else if (r.why === "warning" && "warnings" in r) { if (WARN) need("reason", t("hc_need")); else S.msg = null; WARN = r.warnings; } } }
  else if (k === "rx_again") { const x = M.rx(p).find((y) => y.id === v); if (x) { const r = M.prescribe(u, p, x.item, x.qty, undefined, x.how ?? undefined, x.days ?? undefined); WARN = null; if (r.ok) done(); else if (r.why === "warning" && "warnings" in r) { S.msg = null; WARN = r.warnings; S.f = { ...S.f, item: x.item, qty: String(x.qty), take: x.how ?? "", ...(x.days ? { days: String(x.days) } : {}) }; } } }   // checked again as new today; a warning opens the form, already filled in
  else if (k === "pc_start") {
    const l = M.rx(p).filter((x) => !x.stopped && x.how && PC_TIMES[S.f[`pc_${x.id}`] ?? ""]).map((x) => ({ rx: x.id, times: [...PC_TIMES[S.f[`pc_${x.id}`]!]!] }));
    if (!l.length) S.msg = { level: "error", text: t("hc_need"), how: t("hc_pc_often") }; else if (!S.f.pc_yes) S.msg = { level: "error", text: t("hc_ls_ask"), how: t("hc_ls_yes") };
    else if (S.f.pc_shared && !M.field(p, "born").value) S.msg = { level: "error", text: t("hc_need"), how: t("hc_born") };      // the call must be able to ask who answers
    else if (!telOf(p)) S.msg = { level: "error", text: t("hc_need"), how: t("hc_tel") };
    else if (!S.online) S.msg = { level: "error", text: t("offline"), how: t("hc_pc") };
    else { M.put(u, p, "call_plan", { lines: l, shared: !!S.f.pc_shared }); done("pc_yes", "pc_shared", ...l.map((x) => `pc_${x.rx}`)); }
  }
  else if (k === "cb_done") { const x = f(`cb_${v}`); if (!x) need(`cb_${v}`, t("al_need_note")); else { BACKS.answer(u, v, "going"); if (BACKS.answer(u, v, "done", { text: x }).ok) done(`cb_${v}`); } }
  else if (k === "pc_stop") { M.put(u, p, "call_stop", {}); done(); }
  else if (k === "ls_start") { if (!S.f.ls_yes) S.msg = { level: "error", text: t("hc_ls_ask"), how: t("hc_ls_yes") }; else { const id = `L${++RUNS}`; if (LISTEN.start(id, u, p, true).ok) { TALK = { id, p, next: 0 }; done("ls_yes"); S.msg = null; } } }
  else if (TALK && k === "ls_end") { LISTEN.stop(TALK.id); S.msg = null; }
  else if (TALK && (k === "ls_stop" || k === "ls_drop")) { if (k === "ls_stop") LISTEN.stop(TALK.id, true); else LISTEN.forget(TALK.id, u); TALK = null; S.msg = { level: "success", text: t("hc_ls_gone") }; }
  else if (TALK && (k === "ls_first" || k === "ls_second")) { LISTEN.settle(TALK.id, u, v, k === "ls_first" ? "first" : "second"); LISTEN.keep(TALK.id, u, v); S.msg = null; }
  else if (TALK && k === "ls_keep") { LISTEN.keep(TALK.id, u, v, !LISTEN.runs.get(TALK.id)?.lines.find((x) => x.id === v)?.kept); S.msg = null; }
  else if (TALK && k === "ls_sign") { if (LISTEN.signKept(TALK.id, u).ok) { TALK = null; done(); S.msg = { level: "success", text: `${t("hc_saved")} ${t("hc_ls_gone")}` }; } }
  else if (k === "refer") { if (!f("to")) need("to"); else if (M.refer(u, p, f("to")).ok) done("to"); }
  else if (k === "closeref") { if (M.closeReferral(u, v, "came_back").ok) done(); }
  else if (k === "finish") { M.seen(u, p); S.view = "waiting"; S.p = ""; S.f = {}; done(); }
  else if (k === "dispense") { const r = M.dispense(u, v); if (r.ok) S.msg = { level: "success", text: `${t("hc_given")}: ${r.from.map((x) => `${x.batch} · ${num(x.qty)}`).join(", ")}` }; else S.msg = { level: "error", text: t("hc_not_enough"), how: t("hc_not_enough_how") }; }
  else if (k === "askdoc") { const x = M.rx().find((y) => y.id === v); if (x && P.ask(u, v, warnWords(M.news(x))).ok) done(); }
  else if (k === "hold") { if (M.hold(u, v, "checked_by_hand").ok) done(); }
  else if (k === "result") { const x = medSampleTest(M.orders().find((o) => o.id === v)?.test ?? ""), n = medValueRead(plain(S.f[`r_${v}`] ?? ""), x.places); if (n === null || n < x.possible.low || n > x.possible.high) need(`r_${v}`, t("hc_not_possible")); else { const r = M.result(u, v, n); if (r.ok) { delete S.f[`r_${v}`]; S.msg = r.critical ? { level: "info", text: t("hc_calling") } : { level: "success", text: t("hc_saved") }; } } }
  else { const r = medAskAct(P, u, a, (x) => S.f[x] ?? ""); if (r) { if ("done" in r) done(); else if ("need" in r) need(r.need, t("ma_why")); } }
  refresh(); tell(); draw(); void PO.kick();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + DEV.control() + hardwareNoneHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["lock_screen", "duress", "waiting", "calling", "look_for", "visit", "person", "over_time", "papers", "calendar", "week", "staff", "reports", "money", "bill", "heard", "cover", "cover_no", "insurer_asks", "waits_to_go", "not_accepted", "allergy_warning", "critical", "medicines", "tests", "open", "calls", "feels_ill", "elsewhere", "own_code", "life", "set_aside", "same_person", "parting", "parted", "for_you", "links", "devices", "new_device"], (k) => {
    MEDJOIN.on = false; if (k === "new_device") { GATE.lockNow(); S.view = "waiting"; S.p = ""; S.f = {}; seed(); MEDJOIN.start(); draw(); return; }
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); S.view = "waiting"; S.p = ""; draw(); return; }
    GATE.goAfterPin(() => { S.online = k !== "waits_to_go"; panel(); seed(); S.msg = null; S.f = {}; WARN = null; S.p = ""; S.view = k === "set_aside" ? "open" : (k === "medicines" || k === "tests" || k === "open" || k === "calls") ? k : k === "for_you" ? "tasks" : k === "links" ? "links" : k === "devices" ? "devices" : k === "feels_ill" ? "calls" : "waiting"; const byName = (x: string): string => M.patients().find((q) => NAMES[q] === x) ?? "", alma = byName("Alma"), omar = byName("Omar");
      if (k === "same_person") { const sam = byName("Sam"), r = KIOSK.withName(() => [], "Sam", "1984", "vault-Sam-2", { lang: "en" }), p = r.ok ? KIOSK.arrivals().find((x) => x.number === r.ticket.number)?.p : ""; if (p) { NAMES[p] = "Sam"; M.put("machine", p, "maybe_same", { with: [sam] }); tell(); if (!M.can(me(), "join")) act(`open:${p}`); } }
      if (k === "parting" || k === "parted") { const sam = byName("Sam"), r = KIOSK.withName(() => [], "Sam", "1984-11-02", "vault-Sam-2", { lang: "en" }), p = r.ok ? KIOSK.arrivals().find((x) => x.number === r.ticket.number)?.p : ""; if (p) { NAMES[p] = "Sam"; M.put("machine", p, "maybe_same", { with: [sam] }); KIOSK.same("rosa", p, sam); M.allergy("nia", sam, "latex"); M.note("ama", sam, t("hc_note_hint")); M.order("ama", sam, "glucose"); if (k === "parted") M.part("ama", p, t("hc_un_why_hint"), Object.fromEntries(M.unsorted(p).map((o) => [o.id, "gone" as const]))); tell(); act(`open:${sam}`); if (k === "parting" && M.can(me(), "settle")) act(`un_open:${p}`); } }
      if (k === "set_aside") act("view:open"); if (k === "elsewhere" || k === "own_code") { act(`open:${alma}`); act(k === "elsewhere" ? "else" : "pcode"); } if (k === "life") { act("em_sample"); S.f.em_why = t("hc_em_hint"); act("em_open"); }
      if (k === "calls" || k === "feels_ill") { (k === "calls" ? [["Omar", "missed"], ["Bea", "plan"], ["Samira", "no_answer"], ["Alma", "year"]] : [["Lina", "ill"], ["Omar", "missed"]]).forEach(([n, why], i) => { const q = byName(n!); if (q) { M.put("machine", q, "call_back", { back: `PB-${i + 1}`, why }); TEL[q] = { country: S.country, digits: SAMPLE_TEL() }; } }); tell(); }
      if (k === "person" || k === "over_time" || k === "papers") { let at = now() - 3 * CLINIC_DAY; if (k === "over_time") M.join([[385, 128, 84], [379, 124, 82], [368, 120, 80]].map(([temp, upper, lower], i) => ({ id: `lake:${20 + i}`, at: (at += CLINIC_DAY / 2), by: "nia", p: alma, kind: "signs", d: { s: { temp, upper, lower, oxygen: 95 + i, weight: 624 }, colour: "yellow" } }))); if (k === "papers") { medSick(M, "ama", alma, isoToday(), isoToday()); medSaid(M, "ama", alma, { what: t("hc_cv_scan"), yes: true, who: "person", paper: true, explained: true }); M.prescribe("ama", alma, "Paracetamol", 20, undefined, t("hc_take_hint")); } act(`open:${alma}`); act(`part:${k === "over_time" ? "lines" : k}`); }
      if (k === "visit" || k === "allergy_warning" || k === "heard") { S.view = "patient"; S.p = alma; S.part = "visit"; look(); if (k === "heard" && M.can(me(), "note")) { const id = `L${++RUNS}`; LISTEN.start(id, me(), alma, true); (MED_SAMPLE_TALK[S.lang] ?? MED_SAMPLE_TALK["en"]!).forEach((x, i) => LISTEN.hear(id, { id: String(i + 1), lang: S.lang, ...x })); LISTEN.stop(id); TALK = { id, p: alma, next: 9 }; } if (k === "allergy_warning") { S.f = { item: "Amoxicillin", qty: "20", take: t("hc_take_hint") }; WARN = M.check(alma, "Amoxicillin").warnings; } }
      if (k === "calling" || k === "look_for") { const g = BOARD.waiting()[0]!; KIOSK.answer("rosa", g.number, "going"); const j = BOARD.waiting()[0]!; if (BOARD.danger(j.p)) BOARD.bring("nia", "2", j.number); BOARD.next("ama", "1"); if (k === "look_for") { BOARD.again("ama", "1"); BOARD.again("ama", "1"); BOARD.missed("ama", "1"); BOARD.next("ama", "1"); } }
      if (k === "waits_to_go" || k === "not_accepted") { S.view = "patient"; S.p = alma; S.part = "visit"; const id = medClaimId("tab:1"); if (k === "not_accepted") LETTERS.no.set(id, "changed"); BILLS.claim("rosa", "sample", { id, member: "M-1041", code: "C1", day: coverDay(), cents: VISIT }); BILLS.approval("rosa", "sample", { id: "Q-M-1041", member: "M-1041", code: "S1", cents: 8 * VISIT, emergency: false }); look(); void PO.kick(); }
      if (k === "insurer_asks") { S.view = "patient"; S.p = omar; S.part = "visit"; const d = coverDay(); LETTERS.put("claim", "K-2", "north", "sample", { id: "K-2", member: "M-1042", code: "C1", day: d - 4, cents: VISIT }, [["sent", d - 3, null, {}], ["asked", d - 1, "Ines", { why: t("hc_cv_why") }]]); look(); void PO.kick(); }
      if (k === "cover" || k === "cover_no") { S.view = "patient"; S.p = k === "cover" ? alma : omar; S.part = "visit"; look(); }
      if (k === "calendar" || k === "week") { act("view:day"); if (k === "week") act("md:week"); } if (k === "staff" || k === "reports") act(`view:${k}`);
      if (k === "money" || k === "bill") { if (k === "money") act("view:money"); else { const lina = byName("Lina"); act(`open:${lina}`); act(`mb:pay:${M.of(lina, "bill")[0]!.id}`); } }
      if (k === "critical") { M.order("ama", omar, "potassium"); M.result("leo", M.orders(omar).at(-1)!.id, 68); }
      tell(); draw(); }); draw(); });   // never skips the PIN (owner, 2026-11-26)
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (DEV.act(b.dataset["act"] ?? "")) return; if (b.classList.contains("dsh-scrim") && (e.target as HTMLElement).closest("[data-stop]")) return; if (!DSH.act(b.dataset["act"] ?? "")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("keydown", (e) => { if (GATE.key(e)) return; if (DSH.key(e)) return; DEV.key(e); });
  (window as unknown as { __settle: () => void }).__settle = () => { DSH.settle(); draw(); };
  const typed = (e: Event): void => { const el = e.target as HTMLInputElement; if (e.type === "input" && DSH.input(el)) return; if (el.dataset?.["in"]) { MONEY.input(el.dataset["in"], el.value); return; } const k = el.dataset?.["field"]; if (e.type === "change" && k && (CALENDAR.typed(k, (k === "md_only" || k === "rp_month") ? el.value : "") || REPORT.typed(k, el.value))) { if (k !== "md_name") return; } if (k === "room") { const room = ROOMS.find((x) => x === el.value); if (e.type === "change" && room && ROOM_OF[me()] !== room) { ROOM_OF[me()] = room; S.msg = null; draw(); } return; } if (k && el.type === "checkbox") { S.f[k] = el.checked ? "1" : ""; return; } if (k) S.f[k] = e.type === "input" && el.tagName === "INPUT" ? el.value.slice(0, 300) : el.value; if (k && Object.values(NOTE_BOX).includes(k)) S.f.n_last = k; if (k === "ill" && e.type === "input") { const b = document.getElementById("illCodes"); if (b) b.innerHTML = codesHtml(); } if (k === "md_name" && e.type === "input") CALENDAR.typed(k, el.value); if (k === "name" && e.type === "input") { S.sure = false; const b = document.getElementById("known"); if (b) b.innerHTML = knownHtml(); } };
  document.addEventListener("input", typed); document.addEventListener("change", typed);
  $("#panel").addEventListener("change", (e) => { const c = e.target as HTMLSelectElement & HTMLInputElement; if (DEV.change(c)) { panel(); draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); if (c.dataset["ctl"] === "turn") turnNow(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); TODO.tick(Date.now()); MEDLINKS.tick(Date.now(), tabs().includes("links")); MEDDEVS.tick(Date.now(), tabs().includes("devices")); CREWPAGE.tick(Date.now(), tabs().includes("staff")); CALENDAR.tick(Date.now(), GATE.open && S.view === "day"); if (S.ticks % 15 === 0) void insurerSays(); PO.tick(Date.now()); if (S.ticks % 12 === 0) askCover(); const el = document.getElementById("log"); if (el && S.ticks % 3 === 0) el.innerHTML = LOG.html(esc, chip, t("no_events")); if (GATE.tick()) { CDESK.clear(); MONEY.clear(); CALENDAR.clear(); CREWPAGE.clear(); REPORT.clear(); draw(); } listening(); cloudRound(); partnerSays(); if (S.online && S.ticks % 5 === 0 && GATE.open && D.waits()) void D.round(me()); ringNow(); }, 400);
  new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k), () => DM.touch());
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
watchNames(document.body, () => t);
