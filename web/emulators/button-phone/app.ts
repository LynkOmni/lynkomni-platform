/** LynkPOS on a button phone (42 J build section 3): for phones without a touch screen. A numbered menu records a sale by
 *  product number and quantity, shows today's total and stock, and queues facts by SMS when there is no data (blueprint
 *  section 2: one sync protocol over any link). Agent services are online only, so the menu says so instead of queuing them. */
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { Cart, qtyText, salePayload } from "../../../ts/src/pos.js";
import type { UserState } from "../../../ts/src/pos.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { hardwareNoneHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { APP_HOST } from "../../../ts/src/deviceshell.js";
import { chooseInterface } from "../../../ts/src/interfaces.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { LiveIdeas } from "../../../ts/src/ideaslive.js";
import { chPage, chPPage, chPStart, chPStep, chQPage, chQStart, chQStep, chRender, chSPage, chSStart, chSStep, chStart, chStep, chHeard, chShownNames, parseSms } from "../../../ts/src/channels.js";
import { BA_SAMPLE, baAsk, baSampleProof } from "../../../ts/src/badges.js";
import { cyPage, cyStart, cyStep, cyTyped } from "../../../ts/src/checkphone.js";
import type { CyAnswer } from "../../../ts/src/checkphone.js";
import type { CyState } from "../../../ts/src/checkphone.js";
import { pvPage, pvStart, pvStep } from "../../../ts/src/providerphone.js";
import type { PvCtx, PvState } from "../../../ts/src/providerphone.js";
import { VB, vbPage, vbStart, vbStep, vbText } from "../../../ts/src/votephone.js";
import type { VbCtx, VbLook } from "../../../ts/src/votephone.js";
import { ES_SERVICES, esService } from "../../../ts/src/essential.js";
import type { EsServiceId } from "../../../ts/src/essential.js";
import { LiveEssential, esSample } from "../../../ts/src/essentiallive.js";
import type { EsQuote, EsRefusal } from "../../../ts/src/essentiallive.js";
import { mfPage, mfStart, mfStep } from "../../../ts/src/mapphone.js";
import type { MfCtx, MfState } from "../../../ts/src/mapphone.js";
import { gbPage, gbStart, gbStep } from "../../../ts/src/gatephone.js";
import type { GbCtx, GbState } from "../../../ts/src/gatephone.js";
import { xqPage, xqStart, xqStep } from "../../../ts/src/exchangephone.js";
import type { XqCtx, XqState } from "../../../ts/src/exchangephone.js";
import { LiveRates } from "../../../ts/src/xcratelive.js";
import { xcTyped, xcUnit } from "../../../ts/src/exchange.js";
import { SAMPLE_USD_RATES } from "../../../ts/src/fxsample.generated.js";
import { sampleRate } from "../../../ts/src/samplefx.js";
import { cbPage, cbStart, cbStep } from "../../../ts/src/cambasic.js";
import type { CbCtx, CbState } from "../../../ts/src/cambasic.js";
import { afPage, afStart, afStep } from "../../../ts/src/adphone.js";
import type { AfCtx, AfState } from "../../../ts/src/adphone.js";
import { hpPage, hpStart, hpStep } from "../../../ts/src/hirephone.js";
import type { HpCtx, HpState } from "../../../ts/src/hirephone.js";
import { spPage, spStart, spStep } from "../../../ts/src/seatphone.js";
import type { SpCtx, SpState } from "../../../ts/src/seatphone.js";
import type { ChPCtx, ChPState, ChQAction, ChQCtx, ChQState, ChSCtx, ChSState, ChState } from "../../../ts/src/channels.js";
import { ASK_INTENTS, nextCode, runningLate, ticketNumber, waitMinutes } from "../../../ts/src/queue.js";
import { askAnswer } from "../../../ts/src/queueask.js";
import type { AskIntent } from "../../../ts/src/queue.js";
import { helpArticles } from "../../../ts/src/assist.js";
import { format, luhnDigit } from "../../../ts/src/idformat.js";
import { readShort, shortAddress } from "../../../ts/src/shortpay.js";
import { SHORT_PAY } from "../../../ts/src/shortpay.generated.js";
import { bpPage, bpStart, bpStep, textNotification } from "../../../ts/src/basicphone.js";
import { ageBlocked } from "../../../ts/src/waysin.js";
import type { BpBill, BpCtx, BpState, PinCheck } from "../../../ts/src/basicphone.js";
import { check } from "../../../ts/src/usernames.js";
import { loadPrefs, savePrefs } from "../../../ts/src/soundprefs.js";
import type { Volume } from "../../../ts/src/soundprefs.js";
import { playSound, soundForAct } from "../../../ts/src/keytones.js";
import type { Sound } from "../../../ts/src/keytones.js";
import { SOUNDS } from "../../../ts/src/sounds.generated.js";
import { watchNames } from "../../../ts/src/names.js";

declare const DATA: Build;
/** Shell parts on a button phone (41 B, decided 9 November 2026): there is no touch screen, so "find or do" is the numbered menu
 *  itself (every action is one number away), and help, language and region, sync and the account are menu items. */
type Screen = "menu" | "sell" | "qty" | "basket" | "done" | "today" | "stock" | "agent" | "help" | "locale" | "sync" | "account";
const S: PanelState & { scr: Screen; sel: number; buf: string; prod: number; total: number; count: number; link: "data" | "sms" | "none"; ticks: number; last: string; pics: boolean } =
  { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", scr: "locale", sel: 0, pics: false, buf: "", prod: 0, total: 0, count: 0, link: "data", ticks: 0, last: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
/** Which phone this is (DEVICE 48.17): the registered device decides the interface. A button phone runs the app, a simple phone
 *  the lighter app, and a basic phone with no apps reaches LynkPOS by USSD, text message or a voice menu (core/channels.py). */
type Kind = "button-phone" | "feature-phone" | "basic-phone";
const KINDS: Kind[] = ["button-phone", "feature-phone", "basic-phone"];
const WORKING_MS = 700;
const PH = { heard: "", working: false, kind: "button-phone" as Kind, mode: "idle" as "idle" | "ussd" | "sms" | "voice" | "acct" | "queue" | "survey" | "map" | "plan" | "seats" | "hire" | "check" | "gate" | "rates" | "cctv" | "ads" | "provider" | "vote", st: chStart() as ChState, input: "", sms: "", reply: "", ended: false,
  // MASTER UPDATE section 3: the LynkOmni account on a basic phone (identity/basic_phone.py): sign up, sign in, help, the bell
  acct: bpStart() as BpState, wrong: 0, read: new Set<string>(), created: false, appDone: false, ageRefusedAt: null as number | null };
/** LynkQueue by basic phone (build section 3B; core/channels.py queue menu): a sample place whose queue keeper gives the number. The
 *  menu only asks; ticket codes and the order come from the queue rules (ts/src/queue.ts). "#" plays the counter serving the next person. */
const QQ = { st: chQStart() as ChQState, place: newId(), last: null as string | null, said: -1, order: ["a", "b", "c", "d"] as string[], me: null as null | { id: string; code: string; late: boolean; state: "waiting" | "called" | "served" } };
const Q_SECTIONS: [string, boolean][] = [["ch_q_sec_1", true], ["ch_q_sec_2", false]];
const qCtx = (): ChQCtx => {
  const me = QQ.me, at = me ? QQ.order.indexOf(me.id) + 1 : 0;
  return { place: t("sample_shop"), sections: Q_SECTIONS.map(([k, open], i): [string, number, number, boolean] => [t(k), i ? 0 : QQ.order.length - (me && me.state === "waiting" ? 1 : 0), waitMinutes(QQ.order.length + 1, 4, 1) ?? 0, open]),
    ticket: me ? { number: ticketNumber("SRV", me.code), place: at, minutes: waitMinutes(Math.max(1, at), 4, 1) ?? 0, state: me.state, late_used: me.late, counter: t("ch_q_counter") } : null, ask: qSay() };
};
/** The questions a caller may say on the ticket page, in the phone's language (queue.ts askIntent; LynkQueue leader gap ai_assistant). */
const Q_SAY: Record<AskIntent, string> = { where: "ppl_qa_q_where", how_long: "ppl_qa_q_how_long", counter: "ppl_qa_q_counter", number: "ppl_qa_q_number", running_late: "ppl_qa_q_running_late", leave: "ppl_qa_q_leave" };
const qSay = (): Partial<Record<AskIntent, string[]>> => Object.fromEntries(ASK_INTENTS.map((i) => [i, [t(Q_SAY[i])]]));
function queueAsk(action: ChQAction): void {
  if ("ask" in action) {      // a question said in words: the answer comes from the ticket alone; Running late and Leave still need their number
    const tk = qCtx().ticket, [key, vars] = askAnswer(action.ask, tk ? { number: tk.number, state: tk.state, place: tk.place, minutes: tk.minutes, counter: tk.state === "called" ? tk.counter ?? null : null, late_used: tk.late_used } : { number: "", state: "none", place: null, minutes: null, counter: null, late_used: false });
    PH.reply = t(key, vars); return;
  }
  PH.reply = "";
  if ("join" in action) {
    const code = nextCode(QQ.last) ?? "222222"; QQ.last = code; QQ.me = { id: newId(), code, late: false, state: "waiting" }; QQ.order.push(QQ.me.id);
    LOG.emit("TicketIssued", { ticket_id: QQ.me.id, place_id: QQ.place, section: "SRV", code, via: "basic_phone", priority: false });
  } else if (QQ.me && "running_late" in action) { QQ.order = runningLate(QQ.order, QQ.me.id); QQ.me.late = true; LOG.emit("TicketRunningLate", { ticket_id: QQ.me.id }, "server"); }
  else if (QQ.me) { QQ.order = QQ.order.filter((x) => x !== QQ.me?.id); LOG.emit("TicketLeft", { ticket_id: QQ.me.id }, "server"); QQ.me = null; }
}
/** The counter serves the next person: when it is this phone's turn the ticket is called (a text would tell the person). */
function queueMove(): void {
  const next = QQ.order.shift(); if (!next) return;
  if (QQ.me && next === QQ.me.id) { QQ.me.state = "called"; LOG.emit("TicketCalled", { ticket_id: QQ.me.id, counter_id: QQ.place, call: 1, by_number: true }); }
  if (QQ.order.length < 2) QQ.order.push(newId());
}
/** LynkSurvey by basic phone (build section 3B; core/channels.py survey menu): a sample survey asked one question a page; the
 *  answers go to the cloud when the last one is given (anonymous here: no name and no number in the answer). */
const SQ = { st: chSStart() as ChSState, survey: newId() };
const sCtx = (): ChSCtx => ({ org: t("sample_shop"), minutes: 1, anonymous: true, questions: [{ id: "visit", type: "rating", text: t("ch_s_sample_q1") }, { id: "again", type: "yes_no", text: t("ch_s_sample_q2") }] });
/** LynkMap by basic phone (MAP; core/channels.py map menu): the person types where they are; "*" types a sample town. Sample places, open ones first. */
/** A clinic's medicine plan by phone call (MED-31; core/channels.py plan menu): the clinic calls, the page is read aloud and the keys answer.
 *  Sample medicines, never medical advice. First the plan is understood; the next call is the reminder. */
const PLN = { st: chPStart() as ChPState, knows: false, waits: 0 }, PLN_YEAR = "1961";
const plCtx = (): ChPCtx => { const h = (x: number): string => new Intl.DateTimeFormat(C.locale(), { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(Date.UTC(2026, 0, 1, x)); return { place: t("ch_m_place"), asks_year: true, year: (x) => x === PLN_YEAR, can_wait: PLN.waits < 2, minutes: 30, due: ["a"],
  plan: [{ id: "a", name: "Paracetamol", how: "500 mg", times: [h(8), h(14), h(20)] }, { id: "b", name: "Amoxicillin", how: "500 mg", times: [h(8), h(20)] }] }; };
const MF = { st: mfStart() as MfState }, MF_TOWN = "Kigali", MF_CODE = "2P43+8X";
const mfCtx = (): MfCtx => { const km = (x: number): string => new Intl.NumberFormat(C.locale(), { style: "unit", unit: "kilometer", unitDisplay: "short", maximumFractionDigits: 1 }).format(x), line = (n: string, x: number, o: boolean | null): string => `Sample ${n}, ${km(x)}, ${t(o === null ? "mp_h_unknown" : o ? "mp_v_open" : "mp_v_closed")}`; return { names: { clinic: t("mp_h_clinic"), pharmacy: t("mp_h_pharmacy"), fuel: t("mp_h_fuel") }, place: (x) => ([MF_TOWN.toLowerCase(), MF_CODE.toLowerCase()].includes(x.trim().toLowerCase()) ? MF_TOWN : null), find: (_p, k) => (k === "clinic" ? [line("A", 1.2, true), line("C", 1.9, null), line("B", 0.8, false), line("D", 3.1, false)] : k === "pharmacy" ? [line("A", 0.4, true)] : [line("A", 2.2, true)]) }; };
/** LynkGate by basic phone (GATE UPDATE; core/channels.py gate menu): open my gate, my balance, a visitor's code, pay by plate ("*" types the
 *  sample plate). The menu only asks; the site's own engine answers. Sample estate, sample account. */
const CB = { st: cbStart() as CbState, mode: "closed" as "open" | "closed", alarms: [["a1", "yard", "intrusion"], ["a2", "door", "loiter"]] as [string, "yard" | "door", "intrusion" | "loiter"][] };
/** LynkCCTV by basic phone (core/channels.py cam menu): the site's alarms, and open or closed. */
const cbCtx = (): CbCtx => ({ place: "Corner Shop", mode: CB.mode, names: { alarms: t("cv_b_alarms"), open: t("cv_open"), closed: t("cv_closed"), go: t("cv_b_go"), nothing: t("cv_was_false") }, alarms: CB.alarms.map(([id, place, kind]) => [id, `${t(place === "yard" ? "cv_s_yard" : "cv_s_door")}: ${t(kind === "intrusion" ? "cv_a_intrusion" : "cv_a_loiter")}`] as const), pinOk: (x) => x === PIN, pinDuress: (x) => x === DURESS_PIN });
const GB = { st: gbStart() as GbState, paid: false }, GB_PLATE = "LK 440 C";
const gCtx = (): GbCtx => ({ place: "Palm Court", names: { open: t("ga_p_open"), balance: t("ga_b_balance"), visitor: t("ga_b_visitor"), plate: t("ga_b_pay_plate"), pay: t("ga_b_pay_phone") }, balance: C.money(1000), opened: S.link !== "none", code: ["40718265", C.clock(new Date().setHours(23, 59, 0, 0))],
  owed: (p) => (!GB.paid && p.toUpperCase().replace(/\s/g, "") === GB_PLATE.replace(/\s/g, "") ? C.money(300) : null), pinOk: (x) => x === PIN, pinDuress: (x) => x === DURESS_PIN });
/** LynkExchange by basic phone (EXCHANGE UPDATE; core/channels.py exchange menu): today's rate, tell me, my alerts; never a payment. The real
 *  rate rules (LiveRates) on LynkOmni's one table of sample rates; "*" is the point in a number. */
const XQ = { st: xqStart() as XqState, home: "", told: "", rates: new LiveRates(() => Math.floor(Date.now() / 1000)) };
const xqDec = (cur: string): number => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
const xqNum = (n: string): string => { const d = n.split(".")[1]?.length ?? 0; try { return new Intl.NumberFormat(C.locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n as unknown as number); } catch { return n; } };
const xqUnit = (rate: readonly [number, number], cur: string): string => xqNum(xcUnit(rate, xqDec(cur), xqDec(XQ.home)));
function xqSeed(): void {
  const c = C.pack().currency, home = SAMPLE_USD_RATES[c] ? c : "USD"; if (home === XQ.home) return; XQ.home = home; XQ.st = xqStart(); XQ.rates = new LiveRates(() => Math.floor(Date.now() / 1000)); const at = Math.floor(Date.now() / 1000);
  for (const cur of Object.keys(SAMPLE_USD_RATES).sort()) { const m = cur === home ? null : sampleRate(cur, home, xqDec); if (m) XQ.rates.put({ pair: `${cur}-${home}`, rate: m, t: at - (cur === "EUR" ? 7_200 : 600), source: "Sample" }); }
}
const xqCtx = (): XqCtx => { xqSeed(); const mine = XQ.rates.alerts.filter((a) => !a.ended); return { names: { rates: t("xc_t_rates"), tell: t("xc_alert_do"), alerts: t("xb_b_alerts"), remove: t("xc_remove") }, home: XQ.home, curs: Object.keys(SAMPLE_USD_RATES).filter((k) => k !== XQ.home).sort().map((k) => [k, k]),
  rate: (cur) => { const r = XQ.rates.rate(cur, XQ.home); return r ? { n: xqUnit(r.rate as [number, number], cur), time: C.clock(r.t * 1000), old: r.old } : null; }, alerts: mine.map((a) => { const cur = a.pair.split("-")[0]!; return [a.id, cur, xqUnit(a.target as [number, number], cur)]; }), full: mine.length >= (XQ.rates.limit() ?? Infinity), told: XQ.told, number: (x) => xcTyped(x, 4) !== null }; };
/** LynkCheck by basic phone (core/channels.py check menu): the code on a paper, a ticket or a label is typed; "*" types the next sample. */
const CY = { st: cyStart() as CyState, n: 0 }, CY_TRY = ["RECE-2345-AB67", "NVCE-2345-AB68", "LABL-2345-AB78", "ABCD-2345-WXYZ"];
/** Three sample letters of a round that confirms everyone on a list: "*" types the number, then the code. */
const CY_LETTERS: Record<string, [string, CyAnswer]> = { "7701": ["482913", "confirmed"], "7702": ["305566", "in_person"], "7703": ["917240", "held"] };
const cyNow = (): number => Math.floor(Date.now() / 1000);
const cyCtx = { badge: (n: string, p: string | null) => baAsk(BA_SAMPLE.rows, BA_SAMPLE.business, n, p, cyNow()), confirm: (n: string, c: string): CyAnswer => (CY_LETTERS[n]?.[0] === c ? CY_LETTERS[n]![1] : "code"), find: (x: string) => cyTyped(x, Math.floor(Date.now() / 1000), (s) => new Intl.DateTimeFormat(C.locale(), { dateStyle: "medium", timeZone: "UTC" }).format(s * 1000)) };
/** Requests from layouts for a seller with a basic phone (LL piece 11; core/channels.py hire menu): two samples. The yes is written by the cloud, after the PIN. */
const HP = { st: hpStart() as HpState, done: new Set<number>() };
const hpCtx = (): HpCtx => { const u = PRODUCTS[0]!.price, day = (n: number): string => new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short" }).format(Date.now() + n * 86_400_000), ask = (what: string, n: number, area: string, people: number, k: number, bp: number) => { const p = u * k, s = Math.round((p * bp) / 10000); return { what, day: day(n), area, people, price: C.money(p), share: C.money(s), gets: C.money(p - s) }; };
  return { requests: [ask(t("ch_h_eg_1"), 24, "Lakeside", 200, 40, 600), ask(t("ch_h_eg_2"), 38, "Old Town", 40, 10, 800)].filter((_, i) => !HP.done.has(i)), pin_ok: (x) => x === PIN }; };
/** LynkLayout by basic phone (SEAT; core/channels.py seats menu): a sample concert. The cloud offers free places together from its layout (services/layouts.py offers). */
const SP = { st: spStart() as SpState }, SP_FREE = ["A1, A2, A3", "A6, A7", "B2, B3, B4, B5"];
const spCtx = (): SpCtx => { const p = PRODUCTS[0]!.price * 3; return { name: t("ch_b_sample"), sections: [[t("ch_b_sec_1"), C.money(p), 9], [t("ch_b_sec_2"), C.money(p / 3), 0]],
  offers: (_s, n) => SP_FREE.map((x) => x.split(", ")).filter((x) => x.length >= n).map((x): [string, string] => [x.slice(0, n).join(", "), C.money(p * n)]) }; };
/** LynkAds by basic phone (core/ad_phone.py): a new ad for one of the shop's own products, your ads, stop. The most it can cost comes before the PIN. */
const AFH = { st: afStart() as AfState, tries: 0, ads: [] as { id: string; name: string; most: number; spent: number; on: boolean }[] };
const afCtx = (): AfCtx => ({ names: { new: t("adp_new"), mine: t("adp_title"), stop: t("adp_o_stop") }, items: PRODUCTS.map((x): [string, string] => [x.name, t(x.name)]), ads: AFH.ads.map((x): [string, string] => [x.id, x.name]), money: (cents) => new Intl.NumberFormat(C.locale(), { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" }).format(cents / 100),
  one: (id) => { const x = AFH.ads.find((y) => y.id === id)!; return { spent: x.spent, most: x.most, state: x.on ? "on" : "off" }; }, left: Math.max(0, 5 - AFH.tries), pin: (typed) => { if (typed === ACCT_PIN) { AFH.tries = 0; return "ok"; } return ++AFH.tries >= 5 ? "locked" : "wrong"; } });
/** What this phone can do, in one list: eight on a page, and 9 is More (the same key as on every menu of a basic phone). */
const MODES = [["ussd", "ch_dial"], ["sms", "ch_text"], ["voice", "ch_voice"], ["acct", "bp_dial_account"], ["queue", "ch_q_dial"], ["survey", "ch_s_dial"], ["map", "mp_h_near"], ["seats", "ch_b_dial"], ["check", "kc_check"], ["gate", "ga_b_dial"], ["rates", "xc_t_rates"], ["cctv", "cv_b_dial"], ["ads", "adp_title"], ["provider", "bp_pay"], ["plan", "ch_m_call"], ["hire", "ch_h_dial"], ["vote", "vb_dial"]] as const;
const MODE_PAGE = 8, modePage = (): number => Math.floor(S.sel / MODE_PAGE), modeMore = (): void => { const next = (modePage() + 1) * MODE_PAGE; S.sel = next < MODES.length ? next : 0; };
/** Pay a provider by basic phone (blueprint 85; core/channels.py provider menu, services/essential_phone.py): sample providers whose names
 *  say so; "*" types the sample number. The payment partner's request comes to the phone, and the code is read under My purchases. */
const VP = { st: pvStart() as PvState, live: null as LiveEssential | null, seen: new Map<string, EsQuote>(), n: 0 };
const VP_TRY: Partial<Record<string, string>> = { power_token: "79927398713", power_bill: "20260101", water: "30303030", tv: "1234567890", internet: "40404040", school_fees: "S-1042", tickets: "2", transport_card: "5555500000" };
const VP_NO: Partial<Record<EsRefusal, string>> = { coming_soon: "coming_soon", partner_decides: "es_n_partner", provider_down: "es_n_down", offer_gone: "es_n_offer_gone", offer: "es_n_offer", amount: "es_n_amount", missing: "es_n_missing", only_digits: "es_n_digits", length: "es_n_length", check_digit: "es_n_check" };
const vpUnit = (): number => 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2);
const vpNow = (): number => Math.floor(Date.now() / 1000);
const vpLive = (): LiveEssential => (VP.live ??= new LiveEssential(esSample(C.pack().code, C.pack().currency, vpUnit() * (vpUnit() > 1 ? 1 : 100), Math.floor(vpNow() / 86400)), "caller", vpNow, () => null, { ready: () => !S.realUser }));
const vpMoney = (n: number): string => new Intl.NumberFormat(C.locale(), { style: "currency", currency: C.pack().currency }).format(n / vpUnit());
function vpQuote(s: PvState): EsQuote | { refused: EsRefusal } {
  const k = [s.service, s.provider, s.offer, s.amount, s.detail].join("|"), had = VP.seen.get(k); if (had) return had;
  const q = vpLive().quote({ service: s.service as EsServiceId, provider: s.provider!, country: C.pack().code, detail: s.detail, offer: s.offer, amount: s.amount }); if (!("refused" in q)) VP.seen.set(k, q); return q;
}
const vpCtx = (): PvCtx => { const k = vpLive(), p = (id: string) => k.providers.find((x) => x.id === id)!, at = C.pack().code; return {
  say: (w) => t(w), own: "5550101", services: () => ES_SERVICES.filter((x) => !("partner_decides" in x && x.partner_decides) && !("step_up" in x && x.step_up) && x.detail !== "device" && k.find(x.id, at).length).map((x): [string, string] => [x.id, t(`es_s_${x.id}`)]),
  providers: (s) => k.find(s as EsServiceId, at).map((x): [string, string] => [x.id, x.name]), offers: (s, id) => p(id).offers(s as EsServiceId).map((o): [string, string] => [o.id, `${o.size ? new Intl.NumberFormat(C.locale(), { style: "unit", unit: "megabyte" }).format(o.size) : o.name ?? ""} ${vpMoney(o.amount)}`.trim()]),
  kind: (s) => esService(s as EsServiceId).amount ?? "", detail: (s) => esService(s as EsServiceId).detail, limits: (s, id) => { const r = p(id).rule(s as EsServiceId); return { least: vpMoney(r.least ?? 1), most: vpMoney(r.most ?? 0) }; }, minor: (x) => (/^[0-9]{1,7}$/.test(x) && Number(x) > 0 ? Number(x) * vpUnit() : null),
  quote: (s) => { const q = vpQuote(s); return "refused" in q ? { refused: VP_NO[q.refused] ?? "es_n_not_known" } : { provider: p(q.ask.provider).name, holder: q.holder, fee: vpMoney(q.fee), total: vpMoney(q.total), signs: q.signs }; }, asked: () => "waiting",
  mine: () => k.mine().map((b) => ({ name: `${t(`es_s_${b.quote.ask.service}`)}, ${vpMoney(b.quote.total)}`, says: b.state === "waiting_payment" ? "waiting" : b.state === "payment_failed" ? "failed" : b.state === "refund_due" || b.state === "refund_asked" ? "refund" : b.state, code: b.state === "delivered" ? b.result?.text ?? null : null })) }; };
/** After Yes: the purchase is made once, and the payment partner's answer comes a moment later. */
function vpPay(): void {
  const q = vpQuote(VP.st); if ("refused" in q) return; const k = vpLive(), b = k.buy(q.id, `call-${VP.n++}`, { confirmed: q.must }); if (!("purchase" in b)) return;
  const say = (state: string): void => { LOG.emit("ProviderPurchaseMoved", { purchase_id: b.purchase, state, service: q.ask.service }, "server"); }; say("waiting_payment"); VP.seen.clear();
  window.setTimeout(() => say(k.paid(b.purchase, !S.fail)), 1500);
}
/** Vote by basic phone (LynkVote; core/channels.py vote menu, services/vote_phone.py): three sample voting sheets. "*" types what is
 *  printed on the sheet: its number, its PIN, then the code of a choice. The menu never learns which choice a code is. */
const BB = { st: vbStart(), n: 0, code: 0, wrong: 0 };
const BB_SHEETS: Record<string, { pin: string; codes: [string, string][]; look: VbLook }> = {
  "4000000001": { pin: "284716", codes: [["3482 9675", "4821"], ["7264 5538", "0937"], ["9546 2283", "6605"], ["5877 3429", "1174"]], look: { choices: ["Ama K.", "Bola O.", "Chidi N."], blank: true, voted: false, again: true } },
  "4000000002": { pin: "605193", codes: [["6629 4857", "3308"], ["2895 7346", "7452"]], look: { choices: ["Ama K.", "Bola O."], blank: false, voted: true, again: false } },
};
const bbCtx = (): VbCtx => ({ say: (w) => t(w),
  look: (n, p) => { if (BB.wrong >= 5) return { refused: "wait" }; const x = BB_SHEETS[n]; if (x?.pin === p) { BB.wrong = 0; return { ...x.look }; } BB.wrong += 1; return { refused: "wrong" }; },
  vote: (n, _p, c) => { const got = BB_SHEETS[n]?.codes.find(([code]) => code.replace(" ", "") === c); return got ? { check: got[1] } : { refused: "code" }; } });
/** What "*" types on this page, or nothing where the voter only presses a menu number. */
const bbTry = (): string | null => { const s = BB.st, x = BB_SHEETS[s.number]; return s.screen === "number" ? Object.keys(BB_SHEETS)[BB.n % 2]! : s.screen === "pin" ? x?.pin ?? null : s.screen === "code" && x ? x.codes[BB.code % x.codes.length]![0].replace(" ", "") : null; };
const bbText = (): string => { const [n, x] = Object.entries(BB_SHEETS)[0]!; return `${VB.word} ${n} ${x.pin} ${x.codes[0]![0].replace(" ", "")}`; };
function bbTook(number: string, way: string): void { BB_SHEETS[number]!.look.voted = true; LOG.emit("BallotCast", { vote_id: newId(), tracking_code: [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join(""), way }, "server"); }
const ACCT_PIN = "4719";                 // the sample account's PIN
const DURESS_PIN = "8642";               // the sample duress PIN (owner rule 2026-11-24): the same pages, and the cloud raises the alert silently
const SAMPLE_USER = "ama.shop";          // "*" types it: a basic phone types letters by tapping a key several times
/** Another screen asks for this person (Continue with LynkOmni; identity/elsewhere_phone.py): the sample screen shows this number. */
const APP_SCREEN = { id: "r1", app: "Rota Board", screen: "Sample TV", number: "48", numbers: ["27", "48", "91"] };
/** The sample person's own things (services/phone_self.py): the names, the leave days left, and one unpaid invoice for rent held on paper. */
const ME: { shown: string; often: boolean; legal: string; wrong: number; paid: boolean; /** still in the days for a typing mistake */ fix: boolean; /** the staff member at the sample agent point has typed the new name */ asked: boolean } = { shown: "Ama", often: false, fix: true, asked: false, legal: "Ama Serwaa Mensah", wrong: 0, paid: false };
const ME_BILL = `20261226001${luhnDigit("20261226001")}`;
/** What "*" types on the account pages that ask for words or a long number. */
const acctTry = (): string | null => ({ username: SAMPLE_USER, legal: ME.legal, legal_fix: ME.legal, show_name: "Ama S.", name_new: "Ama S.", bill_number: ME_BILL } as Record<string, string>)[PH.acct.screen] ?? null;
const acctCtx = (): BpCtx => { const d = new Date(); return { names: { shown: ME.shown, username: SAMPLE_USER, fix: ME.fix, often: ME.often, asked: ME.asked ? ["h1", "legal", ME.legal, t("sample_shop")] : null }, leave: [[t("bp_x_annual"), new Intl.NumberFormat(W.htmlLang()).format(12)], [t("bp_x_sick"), new Intl.NumberFormat(W.htmlLang()).format(4.5)]], signins: PH.appDone ? [] : [[APP_SCREEN.id, APP_SCREEN.app, APP_SCREEN.screen, t("bp_app_x_fact"), APP_SCREEN.numbers]], age: 18, today: [d.getFullYear(), d.getMonth() + 1, d.getDate()], age_blocked: ageBlocked(PH.ageRefusedAt), lines: [["n1", t("bp_new_sign_in")], ["n2", t("bp_low_rice")], ["n3", t("bp_day_closed")]].filter(([nid]) => !PH.read.has(nid!)) as [string, string][], recovery: "7F3K-9Q2M-X81B-4TZC", case: "LOCASE-2101-7710-0042", articles: helpArticles(DATA.i18n[S.lang]?.texts ?? DATA.i18n["en"]?.texts ?? {}).map((x): [string, string, string] => [x.id, x.q, x.short]) }; };
const acctRules = {
  pinCheck: (p: string): PinCheck => { if (p === ACCT_PIN) { PH.wrong = 0; return "ok"; } if (p === DURESS_PIN) { PH.wrong = 0; return "duress"; } PH.wrong += 1; return PH.wrong >= 10 ? "locked" : ["wrong", 10 - PH.wrong]; },
  usernameCheck: (u: string): string | null => { const r = check(u); return r.ok ? null : r.reason; },
  taken: (u: string): boolean => u === "mamas.kitchen",
  nameCode: (quiet: boolean): string => { if (!quiet) ME.asked = true; return "4MN8RT"; },   // the sample code; the sample staff member then types the name
  bill: (d: string): BpBill | number | null => { if (ME.wrong >= SHORT_PAY.wrong_tries) return SHORT_PAY.wait_minutes; if (!readShort(shortAddress(format("INV", d))) || d !== ME_BILL) { ME.wrong += 1; return null; }
    return [format("INV", d), t("sample_shop"), C.money(24_000), C.date(Date.now() + 14 * 86_400_000), !ME.paid]; },
};
const iface = (): string => chooseInterface(DEVICES, { registered: { device: PH.kind, version: "non_touch" } }).interface;
const PIN = "1234";
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); draw(); });
const PRODUCTS = ([["p_rice", 1500], ["p_sugar", 1400], ["p_bread", 1000], ["p_soap", 500], ["p_water", 700]] as const).map(([name, price]) => ({ id: newId(), name, price, category: "food", level: 20_000 }));
const cart = new Cart();
const MENU: [Screen, string][] = [["sell", "sell"], ["today", "today_sales"], ["stock", "stock"], ["agent", "agent"], ["help", "help"], ["locale", "language_region"], ["sync", "sync"], ["account", "account_menu"]];
const PATH: Record<Screen, string> = { menu: "/", sell: "/pos", qty: "/pos", basket: "/pos/basket", done: "/pos/receipt", today: "/pos/sales", stock: "/stock", agent: "/services", help: "/", locale: "/", sync: "/", account: "account.lynkomni.com" };
/** Picture mode (S4): the picture for each menu line, the word always beside it. */
const PIC: Partial<Record<Screen, string>> = { sell: "lit-sell", today: "lit-reports", stock: "product-stock", agent: "lit-agent", help: "ui-info", locale: "ui-globe", sync: "ui-sync", account: "ui-user" };
const HELP = ["ask_assist_short", "chat_with_person", "open_case"];
const HELP_DONE = ["assist_opening", "support_connecting", "case_opened"];

function chCtx() {
  return { products: PRODUCTS.map((p): [string, string, string] => [t(p.name), C.money(p.price), qtyText(p.level)]), today: [S.count, C.money(S.total)] as [number, string], receipt: S.last, pinOk: (x: string) => x === PIN, pinDuress: (x: string) => x === DURESS_PIN };
}
function channelBody(): string {
  const head = `<div class="bhead"><span>${esc(PH.mode === "vote" ? "LynkVote" : t("ch_idle"))}</span><span>${esc(S.link === "none" ? t("offline") : "")}</span></div>`;
  if (PH.working) return `${head}<p class="bnote" role="status">${PH.mode === "voice" ? `${icon("ui-mic")} ` : ""}${esc(t("ch_working"))}</p>`;
  const soft = (l: string, r: string): string => `<div class="bsoft"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;
  if (PH.mode === "acct") {
    const text = chRender(bpPage(PH.acct, acctCtx()), (k) => t(k));
    return `${head}<pre class="bussd" role="status">${esc(text)}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.acct.screen === "pin" || PH.acct.screen === "app_pin" || PH.acct.screen === "bill_pin" || PH.acct.screen === "new_pin" || PH.acct.screen === "pin_again" ? "•".repeat(PH.input.length) : PH.input)}</strong>_</p>${acctTry() ? `<p class="bnote">${esc(t("bp_star_hint", { name: acctTry()! }))}</p>` : ""}`}${soft(t("ch_send"), t("back"))}`;
  }
  if (PH.mode === "idle") { const from = modePage() * MODE_PAGE; return `${head}<ol class="bmenu">${MODES.slice(from, from + MODE_PAGE).map(([, w], i) => `<li class="${from + i === S.sel ? "sel" : ""}">${i + 1}. ${esc(t(w))}</li>`).join("")}<li>${esc(t("ch_more", { n: 9 }))}</li></ol><p class="bnote">${esc(t("ch_sandbox"))}</p>${soft(t("confirm"), "")}`; }
  if (PH.mode === "queue") {
    const text = chRender(chQPage(QQ.st, qCtx()), (k) => t(k));
    const said = PH.heard && PH.reply ? `<p class="bnote">“${esc(PH.heard)}”</p><p class="breply" role="status">${esc(PH.reply)}</p>` : "";
    return `${head}<pre class="bussd" role="status">${esc(text)}</pre>${said}${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>`}<p class="bnote">${esc(t("ch_q_text_help"))} ${esc(t("ch_q_sandbox"))}${QQ.me ? ` ${esc(t("ppl_qa_star_hint"))}` : ""}</p>${soft(t("ch_send"), t("back"))}`;
  }
  if (PH.mode === "survey") {
    const text = chRender(chSPage(SQ.st, sCtx()), (k) => t(k));
    return `${head}<pre class="bussd" role="status">${esc(text)}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  }
  if (PH.mode === "map") return `${head}<pre class="bussd" role="status">${esc(chRender(mfPage(MF.st, mfCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "gate") return `${head}<pre class="bussd" role="status">${esc(chRender(gbPage(GB.st, gCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(GB.st.screen === "pin" ? "•".repeat(PH.input.length) : PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "cctv") return `${head}<pre class="bussd" role="status">${esc(chRender(cbPage(CB.st, cbCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(CB.st.screen === "pin" ? "•".repeat(PH.input.length) : PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "rates") return `${head}<pre class="bussd" role="status">${esc(chRender(xqPage(XQ.st, xqCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong><bdi dir="ltr">${esc(PH.input)}</bdi></strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "check") return `${head}<pre class="bussd" role="status">${esc(chRender(cyPage(CY.st, cyCtx), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "hire") return `${head}<pre class="bussd" role="status">${esc(chRender(hpPage(HP.st, hpCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(HP.st.screen === "pin" ? "•".repeat(PH.input.length) : PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "seats") return `${head}<pre class="bussd" role="status">${esc(chRender(spPage(SP.st, spCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "ads") return `${head}<pre class="bussd" role="status">${esc(chRender(afPage(AFH.st, afCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(AFH.st.screen === "sure" || AFH.st.screen === "wrong" ? "•".repeat(PH.input.length) : PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "provider") { const hint = VP.st.screen === "detail" ? VP_TRY[VP.st.service ?? ""] : undefined; return `${head}<pre class="bussd" role="status">${esc(chRender(pvPage(VP.st, vpCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>${hint ? `<p class="bnote">${esc(t("bp_star_hint", { name: hint }))}</p>` : ""}`}${soft(t("ch_send"), t("back"))}`; }
  if (PH.mode === "vote") { const hint = bbTry(); return `${head}<pre class="bussd" role="status">${esc(chRender(vbPage(BB.st, bbCtx()), (k) => t(k)))}</pre>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>${hint ? `<p class="bnote">${esc(t("bp_star_hint", { name: hint }))}</p>` : ""}`}${soft(t("ch_send"), t("back"))}`; }
  if (PH.mode === "plan") return `${head}<pre class="bussd" role="status">${esc(chRender(chPPage(PLN.st, plCtx()), (k) => t(k)))}</pre><p class="bnote">${icon("ui-mic")} ${esc(t("ch_spoken"))}</p>${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>${PLN.st.screen === "year" ? `<p class="bnote">${esc(t("bp_star_hint", { name: PLN_YEAR }))}</p>` : ""}`}${soft(t("ch_send"), t("back"))}`;
  if (PH.mode === "sms") return `${head}<p class="bt">${esc(t("ch_message_to"))}</p><p class="bsms">${esc(PH.sms)}_</p>${PH.reply ? `<p class="bsms in" role="status">${esc(PH.reply)}</p>` : ""}${PH.sms ? "" : `<p class="bnote">${esc(t("bp_star_hint", { name: bbText() }))}</p>`}${soft(t("ch_send"), t("back"))}`;
  const text = chRender(chPage(PH.st, chCtx()), (k) => t(k));
  const spoken = PH.mode === "voice" ? `<p class="bnote">${icon("ui-mic")} ${esc(t("ch_spoken"))}</p>` : "";
  return `${head}<pre class="bussd" role="status">${esc(text)}</pre>${spoken}${PH.ended ? `<p class="bnote">${esc(t("ch_session_ended"))}</p>` : `<p class="breply">${esc(t("ch_reply"))}: <strong>${esc(PH.input)}</strong>_</p>`}${soft(t("ch_send"), t("back"))}`;
}
function sellFromChannel(prod: number, qtyMilli: number): void {
  const p = PRODUCTS[prod]; if (!p) return;
  cart.clear(); cart.add(p, qtyMilli);
  const sale = salePayload(cart, newId(), `BP-${S.count + 1}`, C.pack().currency); S.last = sale.receipt_number_local;
  LOG.emit("SaleRecorded", sale, "server"); LOG.emit("PaymentRecorded", { payment_id: newId(), sale_id: sale.sale_id, method: "cash", amount: sale.total, status: "cash_received", currency: C.pack().currency }, "server");
  p.level -= qtyMilli; S.total += sale.total; S.count += 1; cart.clear();
}
/** An SOS from a basic phone (LynkSentry, ts/src/sentryin.ts LiveSos.press): the cloud raises it once, whichever way it came. */
const SOS_ME = newId();                  // the sample seller
function sosFromChannel(): void { LOG.emit("ProtectionAlertRaised", { alert_id: newId(), subject_id: SOS_ME, alert: "sos", level: "urgent" }, "server"); }
/** An idea for LynkOmni (FEEDBACK UPDATE 115.2): the event carries a fingerprint, never the words. */
const MY_IDEAS = new LiveIdeas();
function ideaSent(text: string): void { const r = MY_IDEAS.suggest("you", { kind: "idea", service: "", title: text, text: "", lang: W.isTest() ? "en" : S.lang, country: C.pack().code, public: false }, Date.now()), e = MY_IDEAS.events[MY_IDEAS.events.length - 1]; if (r.ok && e) LOG.emit(e.type, { suggestion_id: e.ref, fingerprint: e.fingerprint }, "server"); }
function channelAct(a: string): void {
  const n = /^d(\d)$/.exec(a), long = PH.mode !== "idle" && a.startsWith("nav:") ? document.querySelector<HTMLElement>("#screen .bussd, #screen .bsms.in") : null;
  if (long) { long.scrollTop += a === "nav:down" ? 40 : -40; return; }      // the up and down keys read a page longer than the box
  if (PH.mode === "idle") {
    const pickMode = (i: number): void => { const m = MODES[i]; if (!m) return; PH.mode = m[0]; PH.st = chStart(); PH.acct = bpStart(); QQ.st = chQStart(QQ.me !== null); SQ.st = chSStart(); MF.st = mfStart(); SP.st = spStart(); CY.st = cyStart(); GB.st = gbStart(); XQ.st = xqStart(); CB.st = cbStart(); AFH.st = afStart(); VP.st = pvStart(); PLN.st = chPStart(PLN.knows ? "dose" : "plan"); HP.st = hpStart(); BB.st = vbStart(); BB.wrong = 0; PH.input = ""; PH.sms = ""; PH.reply = ""; PH.ended = false; };
    if (n && n[1] === "9") modeMore(); else if (n && /^[1-8]$/.test(n[1]!)) pickMode(modePage() * MODE_PAGE + Number(n[1]) - 1);
    else if (a === "call" || a === "soft:left") pickMode(S.sel);
    else if (a === "nav:up") S.sel = Math.max(0, S.sel - 1); else if (a === "nav:down") S.sel = Math.min(MODES.length - 1, S.sel + 1);
    draw(); return;
  }
  if (a === "end" || a === "soft:right") { if (PH.mode === "sms" && PH.sms) PH.sms = PH.sms.slice(0, -1); else { PH.mode = "idle"; S.sel = 0; } draw(); return; }
  if (PH.mode === "sms") {
    if (n) PH.sms = (PH.sms + n[1]).slice(0, 40); else if (a === "star" && !PH.sms) PH.sms = bbText(); else if (a === "star" || a === "hash") PH.sms = (PH.sms + " ").replace(/\s+$/, " ");
    else if (a === "call" || a === "soft:left") {
      const c = parseSms(PH.sms), b = vbText(PH.sms);
      if (b) {                                    // a vote by text: the check number, then a reminder to delete the message
        const x = bbCtx(), l = x.look(b.number, b.pin), r = "refused" in l ? l : l.voted && !l.again ? { refused: "voted" } : x.vote(b.number, b.pin, b.code); if (!("refused" in r)) bbTook(b.number, "basic_phone_menu");
        PH.reply = chRender([...("refused" in r ? [[`vb_no_${r.refused}`, {}]] : [["vb_done", {}], ["vb_compare", { check: r.check }]]) as [string, Record<string, string>][], ["vb_delete", {}]], (k) => t(k));
      }
      else if (!c) PH.reply = t("ch_no_command");
      else if (c.command === "sell") { if (c.pin === PIN && PRODUCTS[c.product]) { sellFromChannel(c.product, c.qty_milli); PH.reply = chRender([["ch_sale_saved", { receipt: S.last }]], (k) => t(k)); } else PH.reply = t("ch_no_command"); }
      else if (c.command === "suggest" && c.text) { ideaSent(c.text); PH.reply = t("ch_sg_saved"); }
      else { if (c.command === "sos_sent") sosFromChannel(); PH.reply = chRender(chPage({ screen: c.command, prod: null, qty: null, off: 0 }, chCtx()), (k) => t(k)); }
      PH.sms = "";
    }
    draw(); return;
  }
  if (PH.ended) { PH.mode = "idle"; S.sel = 0; draw(); return; }
  if (PH.mode === "queue") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 2);
    else if (a === "hash") queueMove();
    else if (a === "star" && QQ.me) {          // SANDBOX: a sample spoken question (the voice call hears words; the keypad stands in for the caller)
      QQ.said = (QQ.said + 1) % 4; const said = t(Q_SAY[(["how_long", "where", "number", "counter"] as const)[QQ.said]!]);
      const [st, ends, action] = chQStep(QQ.st, said, qCtx()); PH.heard = said; if (action) queueAsk(action); QQ.st = st; PH.ended = ends;
    }
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = chQStep(QQ.st, PH.input, qCtx()); PH.input = ""; PH.heard = "";
      if (action) queueAsk(action);
      QQ.st = st; PH.ended = ends;
    }
    draw(); return;
  }
  if (PH.mode === "survey") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 2);
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = chSStep(SQ.st, PH.input, sCtx()); PH.input = "";
      if (action) LOG.emit("SurveyAnswerReceived", { answer_id: newId(), survey_id: SQ.survey, version: 1, way: "basic_phone", test: false }, "server");
      SQ.st = st; PH.ended = ends;
    }
    draw(); return;
  }
  if (PH.mode === "plan") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 4); else if (a === "star" && PLN.st.screen === "year") PH.input = PLN_YEAR;
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = chPStep(PLN.st, PH.input, plCtx()); PH.input = "";
      if (action && "understood" in action) PLN.knows = true;
      if (action && "wait" in action) PLN.waits += 1; else if (action && ("taken" in action || "not_taken" in action)) PLN.waits = 0;
      if (action) LOG.emit("plan_call_answered", { call: "CL-1" }, "server");      // never who, which medicine or why
      PLN.st = st; PH.ended = ends;
    }
    draw(); return;
  }
  if (PH.mode === "map") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 20); else if (a === "star" && (MF.st.screen === "where" || MF.st.screen === "lost")) PH.input = MF_TOWN;
    else if (a === "call" || a === "soft:left") { const [st, ends] = mfStep(MF.st, PH.input, mfCtx()); PH.input = ""; MF.st = st; PH.ended = ends; }
    draw(); return;
  }
  if (PH.mode === "gate") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 20); else if (a === "star" && GB.st.screen === "plate") PH.input = GB_PLATE;
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = gbStep(GB.st, PH.input, gCtx()); PH.input = ""; GB.st = st; PH.ended = ends;
      if (action?.pay) GB.paid = true;                                   // a sample answer: the provider's own approval pays it
      if (action?.duress) LOG.emit("DuressSignalled", { device_id: "basic-phone", person: "account", path: "text", at: Date.now() }, "server");
    }
    draw(); return;
  }
  if (PH.mode === "cctv") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 20);
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = cbStep(CB.st, PH.input, cbCtx()); PH.input = ""; CB.st = st; PH.ended = ends;
      if (action?.mode) CB.mode = action.mode;
      if (action?.go || action?.nothing) CB.alarms = CB.alarms.filter((x) => x[0] !== (action.go ?? action.nothing));
      if (action?.duress) LOG.emit("DuressSignalled", { device_id: "basic-phone", person: "account", path: "text", at: Date.now() }, "server");
    }
    draw(); return;
  }
  if (PH.mode === "ads") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 12);
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = afStep(AFH.st, PH.input, afCtx()); PH.input = ""; AFH.st = st; PH.ended = ends;
      if (action?.start) { const [id, cents, days] = action.start; AFH.ads.unshift({ id: `a${AFH.ads.length + 1}`, name: t(id), most: cents * days, spent: 0, on: true }); LOG.emit("ads.started", { channel: "ussd", total: cents * days, days }, "server"); }
      if (action?.stop) { AFH.ads.find((x) => x.id === action.stop)!.on = false; LOG.emit("ads.stopping", { channel: "ussd" }, "server"); }
    }
    draw(); return;
  }
  if (PH.mode === "rates") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 12); else if (a === "star" && XQ.st.screen === "type" && PH.input && !PH.input.includes(".")) PH.input += ".";
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = xqStep(XQ.st, PH.input, xqCtx()); PH.input = ""; XQ.st = st; PH.ended = ends;
      if (action?.alert) { const [cur, typed] = action.alert, n4 = xcTyped(typed, 4)!; XQ.told = xqNum(typed.replace(/\.$/, "")); XQ.rates.alert("me", `${cur}-${XQ.home}`, [n4 * 10 ** xqDec(XQ.home), 10_000 * 10 ** xqDec(cur)]); }
      if (action?.stop) XQ.rates.stopAlert(action.stop, "me");
    }
    draw(); return;
  }
  if (PH.mode === "check") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 20); else if (a === "star" && CY.st.screen === "ask") PH.input = CY_TRY[CY.n++ % CY_TRY.length]!; else if (a === "star" && CY.st.screen === "letter") PH.input = Object.keys(CY_LETTERS)[CY.n++ % 3]!; else if (a === "star" && CY.st.screen === "badge") PH.input = BA_SAMPLE.rows[CY.n++ % 3]!.number; else if (a === "star" && CY.st.screen === "proof") PH.input = baSampleProof(CY.st.number, cyNow()).numbers; else if (a === "star" && CY.st.screen === "secret") PH.input = CY_LETTERS[CY.st.number]?.[0] ?? "";
    else if (a === "call" || a === "soft:left") { const [st, ends] = cyStep(CY.st, PH.input, cyCtx); PH.input = ""; CY.st = st; PH.ended = ends; }
    draw(); return;
  }
  if (PH.mode === "hire") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 6); else if (a === "call" || a === "soft:left") { const [st, ends, act] = hpStep(HP.st, PH.input, hpCtx()); PH.input = ""; HP.st = st; PH.ended = ends; void act; }
    draw(); return;
  }
  if (PH.mode === "seats") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 2); else if (a === "call" || a === "soft:left") { const [st, ends] = spStep(SP.st, PH.input, spCtx()); PH.input = ""; SP.st = st; PH.ended = ends; }
    draw(); return;
  }
  if (PH.mode === "provider") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 20); else if (a === "star" && VP.st.screen === "detail") PH.input = VP_TRY[VP.st.service ?? ""] ?? "1";
    else if (a === "call" || a === "soft:left") { const [st, ends, action] = pvStep(VP.st, PH.input, vpCtx()); PH.input = ""; VP.st = st; PH.ended = ends; if (action) vpPay(); }
    draw(); return;
  }
  if (PH.mode === "vote") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 10); else if (a === "star") { PH.input = bbTry() ?? PH.input; if (BB.st.screen === "number") BB.n += 1; if (BB.st.screen === "code") BB.code += 1; }
    else if (a === "call" || a === "soft:left") { const [st, ends, action] = vbStep(BB.st, PH.input, bbCtx()); PH.input = ""; BB.st = st; PH.ended = ends; if (action) bbTook(st.number, "basic_phone_menu"); }
    draw(); return;
  }
  if (PH.mode === "acct") {
    if (n) PH.input = (PH.input + n[1]).slice(0, 30);
    else if (a === "star" && acctTry()) PH.input = acctTry()!;
    else if (a === "call" || a === "soft:left") {
      const [st, ends, action] = bpStep(PH.acct, PH.input, acctCtx(), acctRules); PH.input = "";
      if (action && "age_refused" in action) PH.ageRefusedAt = Math.floor(Date.now() / 1000);   // the cloud blocks this number until an ID check clears it (identity/account.py age_refused)
      if (action && "create" in action) { PH.created = true; LOG.emit("AccountCreated", { username: action.create.username, channel: "ussd" }, "server"); }
      if (action && "sign_in" in action) { LOG.emit("SessionStarted", { site: "basic_phone", channel: "ussd" }, "server"); if (action.duress) LOG.emit("DuressSignalled", { device_id: "basic-phone", person: "account", path: "text", at: Date.now() }, "server"); }
      if (action && "app_answer" in action) { const x = action.app_answer; PH.appDone = true; LOG.emit("SignedInElsewhere", { app: APP_SCREEN.app, signed_in: x.yes && x.number === APP_SCREEN.number && !action.duress, channel: "ussd" }, "server"); if (action.duress) LOG.emit("DuressSignalled", { device_id: "basic-phone", person: "account", path: "text", at: Date.now() }, "server"); }
      if (action && "show_name" in action && !action.duress) { ME.shown = action.show_name; LOG.emit("DisplayNameChanged", { username: SAMPLE_USER, channel: "ussd" }, "server"); }   // the name itself is never in an event
      if (action && "fix_legal" in action) ME.fix = false;                                         // the sample then shows the page of someone whose days for a typing mistake are over
      if (action && "name_answer" in action) ME.asked = false;                                  // the yes goes to the cloud, which asks the licensed partner for the ID check
      if (action && "pay_bill" in action && !action.duress) { const id = newId(); LOG.emit("CheckoutPaymentAsked", { payment_id: id, amount: 24_000, currency: C.pack().currency, channel: "ussd" }, "server"); if (S.online) { ME.paid = true; LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: "confirmed", source: "provider_callback" }, "server"); } }
      if (action && "duress" in action && !("sign_in" in action) && !("app_answer" in action)) LOG.emit("DuressSignalled", { device_id: "basic-phone", person: "account", path: "text", at: Date.now() }, "server");
      if (action && "read" in action) { PH.read.add(action.read); LOG.emit("NotificationRead", { nid: action.read, channel: "ussd" }, "server"); }
      if (action && "hand_over" in action) LOG.emit("SupportCaseOpened", { case: "LOCASE-2101-7710-0042", channel: "ussd" }, "server");
      if (action && "send_link" in action) PH.reply = textNotification(t("bp_link_sent"), null, (k) => t(k));
      PH.acct = st; PH.ended = ends;
    }
    draw(); return;
  }
  if (n) PH.input = (PH.input + n[1]).slice(0, 4);
  else if (a === "star" && PH.st.screen === "suggest") PH.input = t("ch_sg_sample");   // SANDBOX: a sample idea stands in for typed or spoken words
  else if (a === "call" || a === "soft:left") {
    const [st, ends, action] = chStep(PH.st, PH.mode === "voice" ? chHeard(PH.input, chShownNames(PH.st, chCtx())) : PH.input, chCtx()); PH.input = "";   // a voice call: the spoken word back is 0
    if (action && "sos" in action) sosFromChannel();
    else if (action && "suggest" in action) ideaSent(action.suggest); else if (action) { sellFromChannel(action.sale, action.qty_milli); if (action.duress) LOG.emit("DuressSignalled", { device_id: "basic-phone", person: "seller", path: "text", at: Date.now() }, "server"); }
    PH.st = st; PH.ended = ends;
  }
  draw();
}
function body(): string {
  if (PH.kind === "basic-phone") return channelBody();
  const net = S.link === "data" ? t("online") : S.link === "sms" ? "SMS" : t("offline");
  const head = `<div class="bhead"><span>${esc(t("sample_shop"))}</span><span>${esc(net)}${LOG.pending().count ? ` ${LOG.pending().count}` : ""}</span></div>`;
  const soft = (l: string, r: string): string => `<div class="bsoft"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;
  switch (S.scr) {
    case "menu": return `${head}<ol class="bmenu${S.pics ? " pics" : ""}">${MENU.map(([k, w], i) => `<li class="${i === S.sel ? "sel" : ""}">${i + 1}. ${S.pics ? icon(PIC[k] ?? "ui-grid") : ""}${esc(t(w))}</li>`).join("")}</ol>${soft(t("confirm"), "")}`;
    case "sell": return `${head}<p class="bt">${esc(t("products"))}</p><ol class="bmenu">${PRODUCTS.map((p, i) => `<li class="${i === S.sel ? "sel" : ""}">${i + 1}. ${esc(t(p.name))} ${esc(C.money(p.price))}</li>`).join("")}</ol>${soft(t("basket"), t("back"))}`;
    case "qty": return `${head}<p class="bt">${esc(t(PRODUCTS[S.prod]?.name ?? ""))}</p><p>${esc(t("qty"))}: <strong>${esc(S.buf || "1")}</strong>_</p>${soft(t("confirm"), t("back"))}`;
    case "basket": return `${head}<p class="bt">${esc(t("basket"))}</p><ul class="bmenu">${cart.lines().map((l) => `<li>${qtyText(l.qtyMilli)} ${esc(t(l.product.name))}</li>`).join("") || `<li>—</li>`}</ul><p>${esc(t("total"))}: <strong>${esc(C.money(cart.total()))}</strong></p><p>OK = ${esc(t("cash"))}</p>${soft(t("pay"), t("back"))}`;
    case "done": return `${head}<p class="bt">${esc(t("done"))}</p><p>${esc(t("receipt"))} ${esc(S.last)}</p><p>${esc(S.link === "data" ? t("st_sent") : S.link === "sms" ? t("st_queued") + " (SMS)" : t("st_queued"))}</p>${soft(t("new_sale"), "")}`;
    case "today": return `${head}<p class="bt">${esc(t("today_sales"))}</p><p>${S.count} · <strong>${esc(C.money(S.total))}</strong></p>${soft("", t("back"))}`;
    case "stock": return `${head}<p class="bt">${esc(t("stock"))}</p><ul class="bmenu">${PRODUCTS.map((p) => `<li>${esc(t(p.name))}: ${qtyText(p.level)}</li>`).join("")}</ul>${soft("", t("back"))}`;
    case "agent": return `${head}<p class="bt">${esc(t("agent"))}</p><p>${esc(t("online_only"))}</p>${soft("", t("back"))}`;
    case "help": return `${head}<p class="bt">${esc(t("help"))}</p>${S.last.startsWith("help:") ? `<p role="status">${esc(t(HELP_DONE[Number(S.last.slice(5))] ?? ""))}</p>` : ""}<ol class="bmenu">${HELP.map((k, i) => `<li class="${i === S.sel ? "sel" : ""}">${i + 1}. ${esc(t(k))}</li>`).join("")}</ol>${soft(t("confirm"), t("back"))}`;
    case "locale": { const p = C.pack(); return `${head}<p class="bt">${esc(t("locale_title"))}</p><p>${esc(DATA.i18n[S.lang]?.native ?? S.lang)} · ${esc(p.sample ? t("sample_country") : p.name)} · ${esc(p.currency)}</p><ol class="bmenu">${["looks_right", "english", "change"].map((k, i) => `<li class="${i === S.sel ? "sel" : ""}"${k === "english" ? ' lang="en" dir="ltr"' : ""}>${i + 1}. ${k === "english" ? "English" : esc(t(k))}</li>`).join("")}</ol>${soft(t("confirm"), "")}`; }
    case "sync": { const p = LOG.pending(); const last = LOG.events.find((e) => e.sync === "accepted")?.at; return `${head}<p class="bt">${esc(t("sync"))}</p><p>${esc(p.count ? t("waiting_send", { n: p.count }) : t("all_sent"))}</p><p>${esc(t("last_sync"))}: ${esc(last ? C.clock(last) : t("not_yet"))}</p>${soft("", t("back"))}`; }
    case "account": return `${head}<p class="bt">${esc(t("account_menu"))}</p><p>${esc(t("role_cashier"))} · <code>LOID-…-7715</code></p><ol class="bmenu"><li class="${S.sel === 0 ? "sel" : ""}">1. ${esc(t("sign_out"))}</li><li class="${S.sel === 1 ? "sel" : ""}" role="switch" aria-checked="${S.pics}">2. ${esc(t("low_literacy"))}: ${esc(t(S.pics ? "on" : "off"))}</li></ol>${soft(t("confirm"), t("back"))}`;
  }
}
function draw(): void { const el = $("#screen"); if (!el) return; el.dataset["interface"] = iface(); el.dataset["deviceClass"] = DEVICES.interfaces[iface()]?.class ?? "phone"; el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = body(); el.querySelector(".bmenu .sel")?.scrollIntoView({ block: "nearest" });
  const ad = document.getElementById("address"); if (ad) { const p = PATH[S.scr]; ad.textContent = !p.startsWith("/") ? p : `${APP_HOST}${p}`; } }
function ok(): void {
  if (S.scr === "menu") { S.scr = MENU[S.sel]?.[0] ?? "menu"; S.sel = 0; S.last = ""; }
  else if (S.scr === "locale") { if (S.sel === 1) { S.lang = "en"; panel(); } if (S.sel === 2) document.querySelector<HTMLSelectElement>('[data-ctl="lang"]')?.focus(); S.scr = "menu"; S.sel = 0; }
  else if (S.scr === "help") { S.last = `help:${S.sel}`; }
  else if (S.scr === "account") { if (S.sel === 1) S.pics = !S.pics; else { S.scr = "menu"; S.sel = 0; } }
  else if (S.scr === "sell") { S.prod = S.sel; S.buf = ""; S.scr = "qty"; }
  else if (S.scr === "qty") { const p = PRODUCTS[S.prod]; if (p) cart.add(p, Math.max(1, Number(S.buf || "1")) * 1000); S.scr = "basket"; }
  else if (S.scr === "basket" && cart.lines().length) {
    const sale = salePayload(cart, newId(), `BP-${S.count + 1}`, C.pack().currency); S.last = sale.receipt_number_local;
    LOG.emit("SaleRecorded", sale); LOG.emit("PaymentRecorded", { payment_id: newId(), sale_id: sale.sale_id, method: "cash", amount: sale.total, status: "cash_received", currency: C.pack().currency });
    for (const l of cart.lines()) { const p = PRODUCTS.find((x) => x.id === l.product.id); if (p) p.level -= l.qtyMilli; }
    S.total += sale.total; S.count += 1; cart.clear(); S.scr = "done";
  } else if (S.scr === "done") S.scr = "sell";
  draw();
}
/** Key tones and press vibration like a real button phone (owner, 19 November 2026): each number key its own keypad pair, the
 *  green key, the red key, the arrows and the soft keys each their own sound; both can be turned off in the panel. */
const P0 = loadPrefs();   // the person's Sounds and vibration, remembered and followed here (catalog/sounds.v1.json)
const TONES = { tones: P0.tones, vibration: P0.vibration, volume: P0.volume as string, pin_tones: "per_key" as "per_key" | "same" };
function keySound(a: string): void { const k: Sound = soundForAct(a); playSound(SOUNDS, k, TONES); }
function act(a: string): void {
  keySound(a);
  if (PH.kind === "basic-phone") {
    const asks = PH.mode !== "idle" && PH.mode !== "sms" && !PH.ended && (a === "call" || a === "soft:left");
    channelAct(a);
    // 83.7: while the network answers, the phone says once that it is working (read aloud on a voice call), never silence
    if (asks && !PH.ended) { PH.working = true; draw(); window.setTimeout(() => { PH.working = false; draw(); }, WORKING_MS); }
    return;
  }
  const n = /^d(\d)$/.exec(a);
  const list = S.scr === "menu" ? MENU.length : S.scr === "sell" ? PRODUCTS.length : S.scr === "help" || S.scr === "locale" ? 3 : S.scr === "account" ? 2 : 0;
  if (n) { const d = Number(n[1]); if (S.scr === "qty") S.buf = (S.buf + d).slice(0, 3); else if (d >= 1 && d <= list) { S.sel = d - 1; ok(); return; } }
  else if (a === "call" || a === "soft:left") { if (a === "soft:left" && S.scr === "sell") S.scr = "basket"; else ok(); return; }
  else if (a === "end" || a === "soft:right") { S.scr = S.scr === "qty" ? "sell" : S.scr === "basket" ? "sell" : "menu"; S.sel = 0; }
  else if (a === "nav:up") S.sel = Math.max(0, S.sel - 1);
  else if (a === "nav:down") S.sel = Math.min(Math.max(list - 1, 0), S.sel + 1);
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["country", "dark", "lang"], S, W, C) + deviceChoiceHtml(new DeviceMode(DEVICES, "button-phone"), t) + turnFixedHtml(t, "turn_fixed_keypad") + hardwareNoneHtml(t);
  $("#panel").insertAdjacentHTML("beforeend", `<label class="center"><input type="checkbox" id="cTones"${TONES.tones ? " checked" : ""}> <span>${esc(t("bp_key_tones"))}</span></label><label class="center"><input type="checkbox" id="cVibe"${TONES.vibration ? " checked" : ""}> <span>${esc(t("bp_vibration"))}</span></label><label class="center"><span>${esc(t("bp_volume"))}</span> <select id="cVol">${(["low", "medium", "high"] as const).map((v) => `<option value="${v}"${TONES.volume === v ? " selected" : ""}>${esc(t(`bp_vol_${v}`))}</option>`).join("")}</select></label>`);
  $("#panel").insertAdjacentHTML("afterbegin", `<label class="center"><span>${esc(t("internet"))}</span> <select id="cLink"><option value="data">${esc(t("online"))}</option><option value="sms">SMS</option><option value="none">${esc(t("offline"))}</option></select></label>`);
  ($("#cLink") as HTMLSelectElement).value = S.link;
  $("#panel").insertAdjacentHTML("afterbegin", `<label class="center"><span>${esc(t("bp_kind"))}</span> <select id="cKind">${KINDS.map((k) => `<option value="${k}"${k === PH.kind ? " selected" : ""}>${esc(t(k === "button-phone" ? "bp_kind_button" : k === "feature-phone" ? "bp_kind_feature" : "bp_kind_basic"))}</option>`).join("")}</select></label>`);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  // what the paper says, so a tester can type it and compare the check number (core: services/vote_phone.py sheet_lines)
  const [num, x] = Object.entries(BB_SHEETS)[0]!, names = [...x.look.choices, t("vb_blank")];
  $("#panel").insertAdjacentHTML("beforeend", `<div class="note" data-names="off"><strong>${esc(t("vb_dial"))}</strong><br>${[t("vb_p_number", { number: num }), t("vb_p_pin", { pin: x.pin }), ...x.codes.map(([code, check], i) => t("vb_p_choice", { name: names[i]!, code, check }))].map(esc).join("<br>")}</div>`);
  stateButtons($("#stateButtons"), ["menu", "sell", "qty", "basket", "done", "today", "stock", "agent", "help", "locale", "sync", "account"], (k) => { if (k === "basket" || k === "done") { if (!cart.lines().length && PRODUCTS[0]) cart.add(PRODUCTS[0], 2000); } S.scr = k as Screen; S.sel = 0; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement & HTMLInputElement; if (el.id === "cTones") { TONES.tones = el.checked; savePrefs({ tones: el.checked }); return; } if (el.id === "cVibe") { TONES.vibration = el.checked; savePrefs({ vibration: el.checked }); return; } if (el.id === "cVol") { TONES.volume = savePrefs({ volume: el.value as Volume }).volume; keySound("ok"); return; } if (el.id === "cKind") { PH.kind = KINDS.find((k) => k === el.value) ?? "button-phone"; PH.mode = "idle"; S.sel = 0; S.scr = "menu"; draw(); return; } if (el.id === "cLink") { S.link = el.value === "sms" ? "sms" : el.value === "none" ? "none" : "data"; draw(); return; } if (panelChange(el, S, DATA)) panel(); draw(); });
  document.addEventListener("keydown", (e) => { if (/^\d$/.test(e.key)) act(`d${e.key}`); else if (e.key === "Enter") act("call"); else if (e.key === "Escape" || e.key === "Backspace") act("end"); else if (e.key === "ArrowUp") act("nav:up"); else if (e.key === "ArrowDown") act("nav:down"); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.link !== "none", S.link === "sms", S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 300);
  (window as unknown as { __settle: () => void }).__settle = () => { if (S.scr === "locale") { S.scr = "menu"; S.sel = 0; } draw(); };
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
