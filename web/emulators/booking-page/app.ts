/** LynkBooking for customers (BOOKING UPDATE, blueprint 64; section 8): lynkomni.com/booking on a person's own phone, with no account
 *  needed to look. The pages are ts/src/bookcust.ts on the engines ts/src/booklive.ts and ts/src/bookfind.ts; the payment is the one
 *  shared pay focus frame (ts/src/personframe.ts payHtml) and counts only on the provider's answer, which the cloud writes; the sandbox
 *  provider here answers after a moment. A ticket's code is on this device only and never in an event. */
import { emailFieldHtml, wireEmails } from "../../../ts/src/emailfield.js";
import { countryNamer, deviceCountry, dialCountries, phoneDisplay, phoneFieldHtml, wireFields } from "../../../ts/src/fields.js";
import type { FieldCtx } from "../../../ts/src/fields.js";
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, appMainFooter, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, randomBelow, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { LiveBooking, bkAt, bkDate, bkDay, bkMinute } from "../../../ts/src/booklive.js";
import type { BkAsk, BkService } from "../../../ts/src/booklive.js";
import { LiveFind, bfAmount, bfDigits, bfService } from "../../../ts/src/bookfind.js";
import type { BfListing, BfNeed, BfSvc } from "../../../ts/src/bookfind.js";
import { BOOKFIND } from "../../../ts/src/bookfind.generated.js";
import { bcAct, bcAddress, bcChat, bcDue, bcHtml, bcInput, bcListing, bcNumbers, bcPartPaid, bcPlaced, bcStart, bcTicketMore, workHtml } from "../../../ts/src/bookcust.js";
import { WorkTrips } from "../../../ts/src/bookwork.js";
import { LiveBookingPlus } from "../../../ts/src/bookplus.js";
import type { BcAsked, BcBuy, BcExtra, BcLook, BcWork, BcState, BcWorld } from "../../../ts/src/bookcust.js";
import { HashWindow, ScreenTrail, wireBrowserBar, wireSystemBack } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { focusHeadHtml, payHtml } from "../../../ts/src/personframe.js";
import { payMove } from "../../../ts/src/personscan.js";
import type { PayStep } from "../../../ts/src/personscan.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import { hintFor } from "../../../ts/src/hints.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { chatToEnd, setChatPictures } from "../../../ts/src/chatview.js";
import { avatarHtml, setBrandPlaceholders } from "../../../ts/src/brandview.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { BookWay } from "../../../ts/src/bookway.js";
import type { PracticeCloud, pqOpen } from "../../../ts/src/bookpractice.js";
import type { opOpen, OpOpen } from "../../../ts/src/offerpractice.js";
import { stTaxes } from "../../../ts/src/staytax.js";
import type { HtTax } from "../../../ts/src/hotellive.js";
import type { ypOpen, YpOpen } from "../../../ts/src/staypractice.js";
import type { offerSamples as ozOpen } from "../../../ts/src/offersample.js";
import type { CqOpen, PracticeCars, cqOpen } from "../../../ts/src/carpractice.js";
import type { PracticeShows, zqOpen } from "../../../ts/src/showpractice.js";
import type { PracticeLines, yqOpen } from "../../../ts/src/linepractice.js";
import type { trOpen } from "../../../ts/src/trippractice.js";
import type { PracticeCabs, kqOpen } from "../../../ts/src/cabpractice.js";
import type { bwOpen } from "../../../ts/src/bookwaypage.js";
import type { fpOpen, fqOpen, FqLive } from "../../../ts/src/flightpage.js";
import type { StayPart, hsOpen } from "../../../ts/src/bookstay.js";
import type { CabPart, tpOpen } from "../../../ts/src/bookcab.js";
import type { CbRide } from "../../../ts/src/cablive.js";
import type { mpOpen } from "../../../ts/src/bookhub.js";
import type { MoreHub, MpOrder } from "../../../ts/src/bookmore.js";
import type { CarPart, cpOpen } from "../../../ts/src/bookcar.js";
import type { CarCare } from "../../../ts/src/carcare.js";
import type { LiveCars } from "../../../ts/src/carlive.js";
import { bsAt, bsCards, bsHeader, bsHero, bsMoved, bsOf, bsOthers, bsPage, bsPath, bsThumb, bsWhy } from "../../../ts/src/booksite.js";
import type { BsCard, BsLook, BsPage } from "../../../ts/src/booksite.js";
import { FOOTER_EMAIL_ID } from "../../../ts/src/footer.js";
import { outLinkHtml, wireOutLinks } from "../../../ts/src/outlink.js";
import type { WdNeed, WhoPart, wdOpenPart } from "../../../ts/src/bookwho.js";
import type { LrSvc, RidePart, lrOpen } from "../../../ts/src/bookride.js";
import type { FlightView } from "../../../ts/src/flightview.js";
import type { FmHost } from "../../../ts/src/fleetmap.js";
import { late, lateReady, whenLate } from "../../../ts/src/later.js";
import { locDistanceM } from "../../../ts/src/location.js";
import type { LocPlace } from "../../../ts/src/location.js";
import { AccessGate } from "../../../ts/src/permissions.js";
import type { AccessState } from "../../../ts/src/permissions.js";
import { checkResult } from "../../../ts/src/checks.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const SAMPLES = ["home", "home_next", "results", "typed", "none", "choices", "soon", "nights", "seats", "table", "class", "full", "pay_review", "pay_waiting", "pay_done", "pay_failed", "held", "work", "work_asked", "work_yes", "work_no", "work_over", "sells", "sells_amount", "buy_pass", "gift_bought", "gift_code", "gift_over", "pass_use", "rate", "rated", "ticket", "ticket_place", "check_in", "checked_in", "chat", "own_page", "changing", "cancelling", "cancelled", "refunded", "cheaper", "mine", "mine_empty", "late", "late_breaks", "part_gone", "alerts", "alerts_empty", "alert_told", "plan", "plan_out", "plan_over", "plan_kept", "map", "way", "way_booking", "way_none", "share_ask", "share", "share_part", "share_paid", "other_pays", "details_stay", "details_stay_say", "details_stay_mine", "details_ride", "details_border", "details_border_mine", "details_boat", "details_group", "details_car", "details_car_mine", "details_table", "details_tour", "details_room", "details_transfer", "flights", "flight_problem", "flight_list", "flight_offer", "flight_risks", "flight_who", "flight_who_filled", "flight_papers", "flight_papers_add", "flight_name", "flight_seats", "flight_extras", "flight_review", "flight_date", "flight_added", "flight_many", "flight_any", "flight_month", "flight_near", "flight_fix", "flight_share", "flight_board", "flight_credit", "flight_group", "flight_names", "flight_code", "flight_loan", "flight_lent_no", "flight_route", "flight_status", "flight_held", "flight_price", "flight_pay", "flight_making", "flight_ticket", "flight_moved", "flight_dropped", "flight_cancel", "flight_refund", "flight_late", "flight_back", "flight_fixed", "flight_less", "flight_help_ask", "flight_help", "flight_help_no", "flight_split", "flight_two", "stay_home", "stay_there", "stay_longer", "stay_taken", "stay_early", "stay_wrong", "stay_found", "stay_moved", "stay_outage", "stay_host_moved", "ride", "ride_none", "ride_trip", "ride_pay", "ride_ticket", "ride_work", "ride_bag", "ride_cancel", "ride_late", "ride_closed", "ride_left", "ride_divide", "ride_way", "ride_way_two", "ride_way_pay", "ride_way_mine", "ride_way_late", "ride_pass", "ride_pass_use", "ride_pass_mine", "ride_pass_cancel", "ride_pass_back", "ride_group", "ride_card", "ride_moved", "ride_train", "ride_ferry", "ride_first", "ride_bed", "ride_platform", "ride_delay", "ride_help", "ride_help_no", "ride_car", "ride_car_ticket", "rent", "rent_young", "rent_none", "rent_offer", "rent_bike", "rent_pay", "rent_booked", "rent_gone", "rent_cancel", "rent_out", "rent_longer", "rent_place", "rent_border", "rent_flight", "rent_flight_told", "rent_driver", "rent_promised", "rent_accident", "rent_report", "rent_helped", "rent_bill", "rent_paid", "message", "message_bad", "message_good", "cab", "cab_place", "cab_none", "cab_offer", "cab_pay", "cab_comes", "cab_other", "cab_here", "cab_way", "cab_new_price", "cab_quiet", "cab_card", "cab_cancel", "cab_done", "cab_lost", "cab_found", "cab_follow", "cab_wrong", "cab_credit", "cab_share", "cab_shared", "cab_company", "cab_company_mine", "cab_stop", "cab_stop_price", "xfer", "xfer_wrong", "xfer_bags", "xfer_offer", "xfer_early", "xfer_booked", "xfer_old", "xfer_moved", "xfer_night", "xfer_cancelled", "xfer_shuttle", "xfer_shuttle_full", "xfer_shuttle_mine", "xfer_empty", "xfer_border", "xfer_broke", "xfer_broke_none", "show", "show_one", "show_pay", "show_ticket", "show_pass", "show_link", "show_passed", "show_moved", "show_off", "show_back", "show_line", "show_place", "show_dinner", "show_garden", "show_gone", "show_gone_pick", "show_gone_new", "show_gone_back", "show_food", "show_food_cash", "show_food_making", "show_food_there", "show_food_back", "show_season", "show_season_mine", "show_season_sell", "show_stream", "show_stream_on", "show_adult", "film", "film_one", "film_lonely", "film_young", "film_less", "film_private", "film_private_busy", "film_private_mine", "film_unlimited", "film_unlimited_mine", "film_unlimited_use", "film_unlimited_today", "film_basket", "film_pay", "film_ticket", "film_eaten", "film_bring", "film_stopped", "film_again", "film_cancel", "film_friends", "film_fvote", "film_fpart", "film_fpaid", "tour", "tour_one", "tour_safe", "tour_fly", "tour_pay", "tour_few", "tour_few_said", "tour_few_all", "tour_weather", "tour_late", "tour_cancel", "tour_pass", "tour_pass_mine", "tour_child", "tour_child_ask", "tour_child_yes", "tour_route", "dine", "dine_set", "dine_cook", "dine_near", "dine_walkin", "dine_one", "dine_booked", "dine_late", "dine_more", "dine_bill", "dine_joined", "dine_same", "dine_menus", "dine_rain", "visit", "visit_one", "visit_video", "clinic_office", "clinic_office_again", "clinic_spa", "clinic_spa_paid", "clinic_home", "clinic_home_paid", "clinic_home_late", "clinic_jab", "clinic_jab_paid", "clinic_jab_move", "clinic_talk", "clinic_talk_paid", "clinic_child", "clinic_leaves", "clinic_stand", "clinic_moved", "clinic_fee", "visit_shared", "visit_there", "visit_here", "visit_pay", "visit_away", "visit_more", "visit_more_yes", "visit_cancel", "visit_course", "visit_course_paid", "klass", "klass_one", "klass_course", "klass_full", "klass_offered", "klass_buy", "klass_pass", "klass_used", "klass_video", "klass_nobody", "klass_plan", "klass_plan_mine", "klass_plan_pause", "klass_plan_end", "klass_record", "klass_cert", "klass_cert_not", "room", "room_one", "room_quiet", "room_hall", "room_parts", "room_fire", "room_lift", "room_weeks", "mix", "mix_change", "mix_none", "mix_pay", "mix_done", "mix_lost", "room_pay", "room_booked", "room_door", "room_longer", "room_cancel", "room_broken", "layout", "layout_mine", "layout_make", "layout_one", "layout_over", "today", "stall", "stall_pick", "stall_done", "trial", "trial_long", "trial_small", "trial_asked", "trial_yes", "invite", "house", "house_filters", "house_compare", "house_none", "house_one", "house_rooms", "house_extras", "house_pay", "house_later", "house_lower", "house_there", "house_booked", "house_nights", "house_asked", "house_room", "house_more", "house_cancel", "house_cancelled", "house_share", "house_here", "house_code", "house_lender", "house_map", "house_day", "house_groups", "house_group_paid", "house_follow", "house_asked_q", "house_regular", "house_longer", "house_early", "house_wrong", "house_wrong_told", "wheel", "offer_tour", "offer_tour_one", "offer_tour_map", "offer_tour_filters", "offer_tour_none", "offer_tour_compare", "offer_tour_pay", "offer_tour_booked", "offer_tour_time", "offer_tour_more", "offer_tour_cancel", "offer_table", "offer_table_one", "offer_table_pay", "offer_table_booked", "offer_table_time", "offer_appointment", "offer_appointment_one", "offer_appointment_pay", "offer_appointment_booked", "offer_appointment_time", "offer_class", "offer_class_one", "offer_class_booked", "offer_class_time", "offer_space", "offer_space_one", "offer_space_pay", "offer_space_booked", "offer_space_time", "offer_space_compare", "offer_table_thanks", "offer_event", "offer_event_one", "offer_event_pay", "offer_event_booked", "offer_event_time", "offer_event_filters", "offer_cinema", "offer_cinema_one", "offer_cinema_booked", "offer_ride", "offer_ride_one", "offer_ride_pay", "offer_ride_booked", "offer_ride_time", "offer_tour_thanks", "cab_rate", "trip_bus", "trip_bus_return", "trip_bus_both", "trip_bus_one", "trip_bus_filters", "trip_bus_none", "trip_bus_pay", "trip_bus_booked", "trip_bus_roundtrip", "trip_bus_time", "trip_bus_more", "trip_bus_cancel", "trip_bus_compare", "trip_train", "trip_train_one", "trip_train_roundtrip", "trip_ferry", "trip_ferry_one", "trip_ferry_booked", "wheel_filters", "wheel_map", "wheel_compare", "wheel_kinds", "wheel_none", "wheel_young", "wheel_one", "wheel_electric", "wheel_pay", "wheel_there", "wheel_later", "wheel_lower", "wheel_share", "wheel_booked", "wheel_days", "wheel_car", "wheel_more", "wheel_ready", "wheel_cancel", "wheel_cancelled", "wheel_rate"] as const;
type Sample = (typeof SAMPLES)[number];
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
let B: BcState = bcStart();
const P = { step: null as PayStep | null, way: "", id: "", at: 0, booking: "", notified: false, due: 0, flight: "", ride: "", car: "", cab: "", more: "", buy: null as BcBuy | null };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const TIERS = { tiers: ["free", "plus", "pro", "max"] } as const;                         // LynkBooking Pass
const WAIT = new PageWait();
const WHO = "me", BY = "o1";
const cur = (): string => C.pack().currency;
const decimals = (): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur() }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** Sample amounts in the currency's own smallest unit. */
const unit = (major: number): number => Math.round(major * 10 ** decimals());
const SIGNS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";                                   // the Lynk Alphabet
const ticketCode = (): string => Array.from({ length: 8 }, () => SIGNS[randomBelow(SIGNS.length)]).join("");
/** How far the sample's own clock is ahead, so that a stay can already have begun. */
let AHEAD_S = 0;
const now = (): number => Math.floor(Date.now() / 1000) + AHEAD_S;

// ---- homes, flats and long stays (ts/src/bookstay.ts): a later part too
/** Words that part shows from the business side, named here so the page carries them. */
export const STAY_WORDS = ["hm_longer", "hm_more_nights", "hm_way_here", "hm_way_part", "hm_way_back", "hm_way_else", "hm_taken", "hm_stayed", "hm_leave_rule", "hm_photo_in", "hm_need_photo", "ho_leaving_day", "bd_add"] as const;
let STAY: StayPart | null = null, STAY_OF: LiveBooking | null = null;
const HOMES_HERE: Record<string, { kind: "flat" | "home"; long: readonly [number, number] | null }> = { garden: { kind: "flat", long: [1000, 2500] }, hillside: { kind: "flat", long: null }, river: { kind: "home", long: [500, 2000] } };
const stays = (): StayPart | null => {
  if (!lateReady()) return null; if (STAY && STAY_OF === F.book) return STAY; STAY_OF = F.book;
  STAY = late<typeof hsOpen>("hsOpen")(F.book, { look, me: WHO, online: () => S.online, by: BY, digest: (x) => shaHex(sha256(shaUtf8(x))), commission: () => 0 });   // what a host pays LynkOmni is never this page's business
  for (const [k, x] of Object.entries(HOMES_HERE)) { const at = AT[k]!; STAY.home({ service: KEYS[k]!, owner: k, manager: k, kind: x.kind, at: [at[0], at[1]], street: "", has: [], limit: null, licence: null }, x.long); } return STAY;
};

// ---- flights (ts/src/flightview.ts): a later part too, on the sample suppliers
/** Words the flights part shows, named here so the page carries them (web/emulators/build_data.py reads this file). */
export const FLIGHT_WORDS = ["bo_why_over", "bo_why_name", "bo_why_time", "bo_total", "bo_cancel_booking", "fd_type_again"] as const;
/** The sample airline's answers on their way and whether the same flights cost less now. */
const ANSWERS: ((ok: boolean) => void)[] = []; let LESS = false;
/** The sample airline makes the tickets a few seconds after the last payment. */
function issue(id: string): void { window.setTimeout(() => { const o = FV?.F.get(id); if (!o) return; if (o.state === "ticketed") FV!.F.laterAnswer(id, true); else FV!.F.ticketed(id, ticketCode().slice(0, 6), o.people.map((who) => ({ who, number: `000-${String(1e9 + randomBelow(9e8))}` }))); draw(); }, 5000); }
let FV: FlightView | null = null, FLYING = false, DEARER = false, LATER_S = 0;
/** The shared phone field's rules and the country names in the reader's language. */
let FCTX: { key: string; ctx: FieldCtx } | null = null;
function fieldCtx(): FieldCtx { const key = look().locale; if (FCTX?.key !== key) { const packs = DATA.packs as unknown as FieldCtx["packs"]; FCTX = { key, ctx: { t, lang: key, packs, packOrder: DATA.packOrder, countryName: countryNamer(key, packs, ""), onPhone: (id, x) => { if (WD && id === "wdtel") { WD.S.tel = x.digits; WD.S.land = x.country; WD.S.tel_ok = x.valid; } if (FV && id === "fvctel") { FV.S.ctel = x.digits; FV.S.ctel_ok = x.valid; } } } }; } return FCTX.ctx; }
const lands = (): { v: string; w: string }[] => { const c = fieldCtx(); return c.packOrder.filter((x) => /^[A-Z]{2}$/.test(x) && !c.packs[x]?.sample).map((x) => ({ v: x, w: c.countryName(x) })).sort((a, b) => a.w.localeCompare(b.w, c.lang)); };
let FLY_LIVE: FqLive | null = null;
const flights = (): FlightView | null => {
  if (FV || !lateReady()) return FV; const host: Parameters<typeof fpOpen>[0] = { look, wide: () => ($("#screen").clientWidth || 0) >= 900, issue, countries: lands, phone: (id, label, digits, tried) => phoneFieldHtml(fieldCtx(), { id, label, country: S.country, digits, submitted: tried }), email: (id, label, text, tried) => emailFieldHtml({ t }, { id, label, text, submitted: tried }), online: () => S.online, today: () => bkDate(now(), C.pack().tz),
  answer: (then) => { ANSWERS.push(then); window.setTimeout(() => { if (!ANSWERS.includes(then)) return; ANSWERS.splice(ANSWERS.indexOf(then), 1); then(true); draw(); }, 1500 + ANSWERS.length * 1000); },
  again: (o) => { const s0 = o.offer.slices[0]!; return LESS ? { ...o.offer, id: `${o.offer.id}~`, ends: now() + LATER_S + 1800, hold: null, slices: [{ ...s0, fare: { ...s0.fare, adult: { ...s0.fare.adult, base: Math.round(s0.fare.adult.base * 0.7) } } }, ...o.offer.slices.slice(1)] } : null; },
  doors: { now: () => now() + LATER_S, partner_pay: true, fee: () => unit(5), entry: (_p, place) => (place.country === "FR" ? "unknown" : "not_needed"),
    reprice: (id, off) => { const l = [...FV!.F.offers, ...FV!.F.orders.map((x) => x.offer)].filter((x) => x.id === id), o = (off ? l.find((x) => x.off?.ref === off) : l.find((x) => !x.off)) ?? null; if (!o || !DEARER) return o; DEARER = false; const s0 = o.slices[0]!; return { ...o, slices: [{ ...s0, fare: { ...s0.fare, adult: { ...s0.fare.adult, base: s0.fare.adult.base + unit(31) } } }, ...o.slices.slice(1)] }; } } };
  if (!LIVE) return (FV = late<typeof fpOpen>("fpOpen")(host, cur, () => unit(1)));
  // on the live bookings every step is asked of the practice cloud, and the page shows only what it answered
  const L = FLY_LIVE = late<typeof fqOpen>("fqOpen")(host, cur, () => unit(1), { key: newId, draw: () => { if (!typing()) draw(); }, paying: (order, n) => { P.flight = order; P.due = n; P.step = "review"; P.at = 0; draw(); }, refused: () => draw(), heard: (op, ok) => LOG.emit("PracticeCloudAnswered", { step: op, ok }, "server"), fails: () => S.fail, code: () => ticketCode() }); return (FV = L.V);
};
const flyOpen = (): boolean => !S.realUser || (C.pack().ready["travel_flights"]?.ok ?? false);
/** The provider and the supplier answer here as a sandbox: the payment first, then the airline's ticket. */
function fly(): void {
  const V = flights(), o = V?.F.get(P.flight); if (P.step !== "review" || !S.online || !V || !o) return; P.step = payMove("review", "waiting"); P.id = newId(); const id = P.id, due = P.due;
  LOG.emit("CheckoutPaymentAsked", { payment_id: id, amount: due, currency: o.price.currency }, "server");
  window.setTimeout(() => {
    if (LIVE) FLY_LIVE!.paid(o.id, due, id); else if (S.fail) V.F.notPaid(o.id); else V.F.paid(o.id, due, id, o.parts.length ? { who: "me" } : {}); LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server");
    if (P.id === id && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
    if (!S.fail && !LIVE) { if (o.state === "ticketing" || o.later?.state === "sent") issue(o.id); }
  }, 1200);
}

// ---- buses, trains and boats with stops (ts/src/bookride.ts): a later part too, on sample lines
/** Words that part shows from the business side, named here so the page carries them. */
/** The words of the picture of seats (ts/src/plandraw.ts and planpick.ts), which arrive with the later part. */
export const PLAN_WORDS = ["pp_n_places", "pp_k_yours", "pp_k_best", "pp_k_open", "pp_k_press", "pp_k_seats", "pp_k_best_seat", "pp_k_press_seat", "pp_k_now", "pp_k_none", "pp_k_taken", "pp_k_most", "pp_k_alone", "pp_k_free", "pp_plan", "pp_smaller", "pp_fit", "pp_bigger", "pp_w_nothing", "pp_wheelchair", "pp_yours", "pp_n_places", "pp_stage", "pp_screen", "pp_front", "pp_dance", "pp_field", "pp_bar", "pp_food", "pp_cake", "pp_music", "pp_door", "pp_exit", "pp_toilet", "pp_walkway", "pp_table_n", "pp_wall", "pp_stairs", "pp_lift", "pp_floors", "pp_floor_n", "pp_m_companion", "pp_m_poor", "pp_m_women", "pp_k_view", "pp_k_view_how", "pp_k_poor", "pp_k_women", "pp_k_friend", "pp_friends", "pp_k_companion", "pp_k_section", "bo_taken"] as const;
export const RIDE_WORDS = ["ln_b_bag", "ln_b_big", "ln_b_bicycle", "ln_b_motorbike", "ln_b_goods", "ln_s_taken", "ln_s_loaded", "ln_s_moved", "ln_s_unloaded", "ln_s_given", "ln_seat", "ln_seat_women", "ln_seat_chair", "ln_seat_for", "ln_for_any", "ln_for_woman", "ln_for_chair", "ln_bag_rule", "ln_late_now", "ln_to_stop", "ln_on_top", "ln_on_lap", "ln_on_board", "ln_n_kg", "ln_kg", "ln_not_taken", "ln_add_bag", "ln_luggage", "ln_please_check", "ln_why_room", "ln_why_taken", "ln_why_closed", "ln_k_truck", "ex_vh_car", "ex_meal_dinner", "bo_to_pay"] as const;
const RIDES: Record<string, LrSvc> = { bus: "bus", train: "train", ferry: "ferry" }, RIDE_OF: Record<string, LrSvc> = { coach: "bus", rail: "train", island: "ferry" };
let RV: RidePart | null = null, RIDING = false, LINES_LIVE: PracticeLines | null = null, LINES_FULL: ReturnType<typeof trOpen> | null = null;
const rides = (): RidePart | null => {
  if (RV || !lateReady()) return RV; const host = { look, me: WHO, by: BY, online: () => S.online, now, zone: () => C.pack().tz, currency: cur, unit: () => unit(1), code: ticketCode, digest: (x: string) => shaHex(sha256(shaUtf8(x))), codes: TICKET_CODES, under: (b: { id: string; state: string }) => underWho(b) + workHtml(B, view(), look(), b) }, open = late<typeof lrOpen>("lrOpen"), V = open(LIVE ? { ...host, codes: new Map() } : host); LINES_LIVE = null; if (!LIVE) RV = V;
  { const far = DATA.packOrder.find((c) => c !== C.pack().code && !DATA.packs[c]?.sample) ?? ""; V.line("bus", "Border Coach", "Border Road", [["Central", 0, 0], ["Border Town", 210, 16]], [450, 870], 32, 21, 0, "", far); }
  V.line("bus", "Green Hills Coach", "Hill Road", [["Central", 0, 0], ["Market", 35, 2], ["Lakeside", 80, 4.5], ["Hillview", 150, 9]], [420, 600, 840, 1080], 28); V.line("bus", "Green Hills Coach", "Lake Road", [["Central", 0, 0], ["Harbour", 50, 3]], [540, 960], 16);
  V.line("train", "City Rail", "City Rail 12", [["Central", 0, 0], ["River Bridge", 40, 5], ["Hillview", 110, 14]], [495, 1000], 48, 21, 2, "12"); V.line("train", "City Rail", "City Rail 12 Coast", [["Central", 0, 0], ["River Bridge", 40, 5], ["Far Coast", 240, 24]], [495], 32, 21, 0, "12"); V.beds.set(V.line("train", "City Rail", "Night Train 7", [["Central", 0, 0], ["Far Coast", 560, 30]], [1290], 36), { cabins: 9, price: unit(15), parties: new Map() }); V.line("ferry", "Island Boat", "Pine Island Line", [["Harbour", 0, 0], ["Pine Island", 45, 7]], [540, 720, 900, 1080], 40); for (const s of ["Central", "Market", "Hillview", "Harbour"]) for (let d = 0; d < 21; d++) V.R.setHelp(s, bkDay(bkDate(now(), C.pack().tz), d), 2, true);
  // and the same lines back, so that a journey there and back can be booked as one
  V.line("bus", "Green Hills Coach", "Hill Road", [["Hillview", 0, 0], ["Lakeside", 70, 4.5], ["Market", 115, 7], ["Central", 150, 9]], [480, 690, 930, 1140], 28); V.line("bus", "Green Hills Coach", "Lake Road", [["Harbour", 0, 0], ["Central", 50, 3]], [630, 1050], 16); V.line("train", "City Rail", "City Rail 13", [["Hillview", 0, 0], ["River Bridge", 70, 9], ["Central", 110, 14]], [645, 1125], 48, 21, 2, "13"); V.line("ferry", "Island Boat", "Pine Island Line", [["Pine Island", 0, 0], ["Harbour", 45, 7]], [600, 780, 960, 1140], 40);
  if (!LIVE) return V;
  // on the live bookings the lines belong to the practice cloud, and the page only asks
  const Q = LINES_LIVE = late<typeof yqOpen>("yqOpen")(V, { me: WHO, by: BY, unit: unit(1), signed: true, now, online: host.online, fails: () => S.fail, code: () => ticketCode() + ticketCode().slice(0, 2), after: () => { LINES_FULL?.fill(); if (!typing()) draw(); }, friend: (i) => { void LINES_FULL?.answered(i).then(() => { moreMade(); draw(); }); }, told: () => { void LINES_FULL?.told("town").then(() => { if (!typing()) draw(); }); }, refused: (why) => { RV?.refused(why); LINES_FULL?.refusedBy(why); draw(); }, ticket: (k, c) => { TICKET_CODES.set(k, c); }, heard: (op, ok) => LOG.emit("PracticeCloudAnswered", { step: op, ok }, "server") });
  RV = open({ ...host, live: { C: Q.C, paying: (order, n) => { P.ride = order; P.due = n; P.step = "review"; P.at = 0; draw(); }, draw: () => draw() } }); void Q.C.seek(); return RV;
};
/** The provider answers here as a sandbox; only then there are tickets. */
function ridePay(): void {
  const V = rides(), id = P.ride, due = P.due; if (P.step !== "review" || !S.online || !V?.paying(id)) return; P.step = payMove("review", "waiting"); P.id = newId(); const ref = P.id;
  LOG.emit("CheckoutPaymentAsked", { payment_id: ref, amount: due, currency: cur() }, "server");
  if (LINES_LIVE) { const L = LINES_LIVE; window.setTimeout(() => void L.paid(id, due, ref).then(() => { LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw(); }), 1200); return; }
  window.setTimeout(() => {
    if (!S.fail && V.paid(id, due, ref) && V.L.orders.has(id)) LOG.emit("BookingConfirmed", { booking_id: id, kind: "transport", starts_at: new Date(V.L.at(V.L.tickets.get(V.L.orders.get(id)!.tickets[0]!)!.trip, 0) * 1000).toISOString(), guests: V.L.orders.get(id)!.tickets.length, source: "lynkbooking", total: V.L.orders.get(id)!.total, currency: cur() }, "server");
    LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
  }, 1200);
}
/** Money of a trip that waits to go back: only the provider's answer says that it did. */
function rideBack(id: string): void { const V = rides(); if (V?.owes(id)) window.setTimeout(() => { const n = V.owes(id); if (S.fail || !n) return; V.gaveBack(id, n, `back-${id}-${V.L.orders.get(id)?.back.length ?? 0}`); LOG.emit("BookingRefunded", { booking_id: id, amount: n, currency: cur() }, "server"); draw(); }, 6000); }

// ---- rented vehicles (ts/src/bookcar.ts): a later part too, on a sample fleet
/** Words that part shows from the business side, named here so the page carries them. */
export const CAR_WORDS = ["ex_vh_car", "wh_k_van", "ln_k_truck", "ex_vh_motorbike", "ex_vh_bicycle", "ex_cat_fuel", "of_case_late", "ho_k_damage", "dv_c_toll", "co_unit_hours", "ln_days", "bo_u_vehicle", "of_page_acc_tax", "bu_f_bill", "acl_col_journal_kind", "gl_f_until", "of_doc_receipt"] as const;
let CV: CarPart | null = null, RENTING = false, OUT_S = 0;
/** Somebody types in a box whose words the page does not keep yet; the chat keeps every letter, so an answer may come in meanwhile. */
const typing = (): boolean => !!document.querySelector("#screen input:focus:not(#chIn)");
let CARS_LIVE: PracticeCars | null = null;
const wheels = (): { orderOf(shop: string, rental: string): string | null; shops: { id: string; name: string; C: LiveCars; W: CarCare }[] } | null => (MV?.has("car") ? (MV.part("car") as unknown as ReturnType<typeof wheels>) : null);
/** The full page of buses, trains and ferries (ts/src/tripview.ts). */
const linesPart = (): { orderOf(line: string): string | null; needs(): WdNeed } | null => (MV?.has("bus") ? (MV.part("bus") as unknown as ReturnType<typeof linesPart>) : null);
const inLines = (): boolean => MORE && !RIDING && ["bus", "train", "ferry"].includes(MV?.now ?? "");
const inWheels = (): boolean => MORE && MV?.now === "car";
const cars = (): CarPart | null => {
  if (CV || !lateReady()) return CV; const host = { look, me: WHO, by: BY, online: () => S.online, now: () => now() + OUT_S, zone: () => C.pack().tz, country: () => C.pack().code, currency: cur, unit: () => unit(1), under: (b: { id: string; state: string }) => underWho(b) + workHtml(B, view(), look(), b), many: () => wheels()?.shops ?? [] }, open = late<typeof cpOpen>("cpOpen"), own = open(host); own.fleet(C.pack().code, C.pack().tz, DATA.packOrder.find((c) => c !== C.pack().code && !DATA.packs[c]?.sample) ?? "");
  CARS_LIVE = null; if (!LIVE) return (CV = own); more(); if (CV) return CV;
  // on the live bookings the fleet belongs to the practice cloud, and the page only asks
  const P2 = CARS_LIVE = WHEELS_LIVE!.Q;
  CV = open({ ...host, live: { C: P2.C, paying: (order, n) => { P.car = order; P.due = n; P.step = "review"; P.at = 0; draw(); }, setAside: (_o, _n, code) => { window.setTimeout(() => void P2.kept(code), 1500); }, draw: () => draw() } }); return CV;
};
/** The provider answers here as a sandbox; only then the rental stands. */
function carPay(): void {
  const V = cars(), id = P.car, due = P.due, r = V?.C.rentals.get(id); if (P.step !== "review" || !S.online || !V || !r) return; P.step = payMove("review", "waiting"); P.id = newId(); const ref = P.id, first = r.state === "held";
  LOG.emit("CheckoutPaymentAsked", { payment_id: ref, amount: due, currency: cur() }, "server");
  const said = (): void => { LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw(); };
  if (CARS_LIVE) { const L = CARS_LIVE; window.setTimeout(() => void L.paid(id, due, ref).then(said), 1200); return; }
  window.setTimeout(() => {
    if (!S.fail && V.paid(id, due, ref) && first) LOG.emit("BookingConfirmed", { booking_id: id, kind: "rental", starts_at: new Date(r.ask.from * 1000).toISOString(), guests: r.ask.drivers.length, source: "lynkbooking", total: r.quote.total, currency: cur() }, "server");
    LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
  }, 1200);
}
function carBack(id: string): void { if (CARS_LIVE) { const L = CARS_LIVE; window.setTimeout(() => void L.back(id), 6000); return; } const V = cars(), r = V?.C.rentals.get(id); if (V && r?.owed_back) window.setTimeout(() => { const n = r.owed_back; if (S.fail || !n) return; V.C.refunded(id, n, `back-${id}-${r.back.length}`); LOG.emit("BookingRefunded", { booking_id: id, amount: n, currency: cur() }, "server"); draw(); }, 6000); }

// ---- taxis and transfers (ts/src/bookcab.ts): a later part too, on a sample town
/** Words that part shows from the business side, named here so the page carries them. */
export const CAB_WORDS = ["ln_b_bag", "ln_luggage", "ln_on_way", "ln_way", "bo_why_already", "bo_why_full", "bo_why_past", "bo_cancel_booking"] as const;
let XV: CabPart | null = null, GOING = false, GO_S = 0;
let CABS_LIVE: PracticeCabs | null = null;
const cabs = (): CabPart | null => {
  if (XV || !lateReady()) return XV; const host = { look, me: WHO, name: "Maria Silva", by: BY, online: () => S.online, now: () => now() + GO_S, zone: () => C.pack().tz, currency: cur, unit: () => unit(1), code: () => ticketCode().slice(0, 4), under: (b: { id: string; state: string }) => underWho(b) + workHtml(B, view(), look(), b) }, open = late<typeof tpOpen>("tpOpen");
  CABS_LIVE = null; if (!LIVE) { XV = open(host); XV.town(); return XV; }
  const Q = CABS_LIVE = late<typeof kqOpen>("kqOpen")({ me: WHO, now: host.now, online: host.online, fails: () => S.fail, zone: host.zone, currency: cur, unit: host.unit, steps_ms: 15000, code: () => ticketCode() + ticketCode().slice(0, 2), after: () => { if (!typing()) draw(); }, refused: (why) => { XV?.refused(why); draw(); }, heard: (op, ok) => LOG.emit("PracticeCloudAnswered", { step: op, ok }, "server") });
  XV = open({ ...host, live: { C: Q.C, paying: (order, n) => { P.cab = order; P.due = n; P.step = "review"; P.at = 0; draw(); }, draw: () => draw() } }); void Q.C.seek(); return XV;
};
/** The provider answers here as a sandbox; only then a driver is sent, or the transfer stands. */
function cabPay(): void {
  const V = cabs(), id = P.cab, due = P.due, was = CABS_LIVE ? 0 : V?.pays.get(id)?.paid; if (P.step !== "review" || !S.online || !V || was === undefined) return; P.step = payMove("review", "waiting"); P.id = newId(); const ref = P.id;
  LOG.emit("CheckoutPaymentAsked", { payment_id: ref, amount: due, currency: cur() }, "server");
  if (CABS_LIVE) { const L = CABS_LIVE; window.setTimeout(() => void L.paid(id, due, ref).then(() => { LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw(); }), 1200); return; }
  window.setTimeout(() => {
    if (!S.fail) { const ok = V.paid(id, due, ref), r = V.C.rides.get(id), x = V.T.trips.get(id); if (ok && was === 0) LOG.emit("BookingConfirmed", { booking_id: id, kind: "transfer", starts_at: new Date((r?.arrives ?? x?.at ?? now()) * 1000).toISOString(), guests: r?.ask.people ?? x?.people ?? 1, source: "lynkbooking", total: r?.price.total ?? x?.price ?? due, currency: cur() }, "server"); if (!ok) cabBack(id, due); else cabMade(V); }
    LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
  }, 1200);
}
/** Booked with nothing to pay now, and a second rider for a shared car, whom the sandbox plays. */
function cabMade(V: CabPart): void {
  for (const id of V.made.splice(0)) { const r = V.C.rides.get(id), x = V.T.trips.get(id); LOG.emit("BookingConfirmed", { booking_id: id, kind: "transfer", starts_at: new Date((r?.arrives ?? x?.at ?? now()) * 1000).toISOString(), guests: r?.ask.people ?? x?.people ?? 1, source: "lynkbooking", total: r?.price.total ?? x?.price ?? 0, currency: cur() }, "server"); }
  const r = V.C.rides.get(V.S.id); if (r?.ask.shared && r.state === "accepted" && !V.with_me.has(r.id)) window.setTimeout(() => { if (S.online && cabJoin(V, r.id)) draw(); }, 5000);
}
const cabJoin = (V: CabPart, id: string): boolean => { const r = V.C.rides.get(id)!; return V.joins(id, { who: "other", from: r.ask.from, to: [...V.places.keys()].find((x) => x !== r.ask.from && x !== r.ask.to && x !== "border" && !x.startsWith("airport"))!, by: now() + 3 * 3600 }); };
function cabBack(id: string, n: number): void { const V = cabs(); window.setTimeout(() => { if (S.fail || !V) return; V.refunded(id); LOG.emit("BookingRefunded", { booking_id: id, amount: n, currency: cur() }, "server"); draw(); }, 6000); }

// ---- events, cinema and what follows (ts/src/bookhub.ts): one later part and one way to pay for all of them
export const MORE_WORDS = ["co_unit_tickets", "hm_o_water", "bo_why_full", "bo_why_past", "bo_cancel_booking", "bo_s_confirmed", "bo_s_cancelled", "bo_cannot_book", "bo_guests_n", "bo_k_appointment", "bo_not_free", "bo_why_over", "bo_why_uses", "bo_passes", "cs_f_seats"] as const;
let OFFERS_LIVE: OpOpen | null = null, STAYS_LIVE: YpOpen | null = null, WHEELS_LIVE: CqOpen | null = null, MV: MoreHub | null = null, MORE = false, SHOWS_LIVE: PracticeShows | null = null;
const more = (): MoreHub | null => {
  if (MV || !lateReady()) return MV; const host: Parameters<typeof mpOpen>[0] = { look, out: (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab") }), near: () => { const K = fieldCtx().packs, me = K[C.pack().code], at = (c: string): string => K[c]?.tz?.split("/")[0] ?? "", far = (c: string): number => Math.abs(Number(K[c]?.ph?.code ?? 9e4) - Number(me?.ph?.code ?? 0)); return lands().map((x) => x.v).filter((c) => far(c) > 0 && at(c) === at(C.pack().code)).sort((a, b) => far(a) - far(b)).slice(0, 3); }, land: (c) => fieldCtx().countryName(c), me: WHO, by: BY, online: () => S.online, now, zone: () => C.pack().tz, currency: cur, unit: () => unit(1), code: () => ticketCode().slice(0, 6), ticket: (ids) => bcTicketMore(B, view(), look(), ids), pic: thumb, wide: () => ($("#screen").clientWidth || 0) >= 900, find: () => F, open: (svc) => view().open(svc as BfSvc), keep: (id, code) => { TICKET_CODES.set(id, code); }, under: (b) => underWho(b) + workHtml(B, view(), look(), b), rental: (shop, id) => cars()?.within(shop, id) ?? "", lines: () => (LIVE ? null : rides()) }; SHOWS_LIVE = null; if (!LIVE) return (MV = late<typeof mpOpen>("mpOpen")(host));
  // tours, tables, visits, classes, halls and rides ask a practice cloud too, by the calls of services/booking_orders.py
  const practice = { me: WHO, unit: unit(1), now, online: host.online, fails: () => S.fail, code: () => ticketCode() + ticketCode().slice(0, 2), digest: (x: string) => shaHex(sha256(shaUtf8(x))), after: () => { if (!typing()) draw(); } }, page: typeof host = { ...host, did: (r) => { moreMade(); if (r?.do === "pay") { P.more = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") moreBack(r.order, r.amount); if (!typing()) draw(); } };
  STAYS_LIVE = late<typeof ypOpen>("ypOpen")({ ...practice, from: 90_000, hello: () => t("bc_m_hello") }, { ...page, ticket: (ids) => bcTicketMore(B, stayView()!, look(), ids) }, (b) => TICKET_CODES.get(b), () => t("bc_room_eg")); void STAYS_LIVE.V.seek().then(draw);
  OFFERS_LIVE = late<typeof opOpen>("opOpen")(practice, page, late<typeof ozOpen>("offerSamples")({ unit: unit(1), zone: host.zone(), currency: cur(), now: now() }), [["tour", "table"], ["appointment", "class"], ["space"], ["ride"]], (b) => TICKET_CODES.get(b));
  WHEELS_LIVE = late<typeof cqOpen>("cqOpen")({ me: WHO, money_unit: unit(1), now, online: host.online, fails: () => S.fail, code: practice.code, after: practice.after, also: (why) => { CV?.refused(why); }, heard: (op, ok) => LOG.emit("PracticeCloudAnswered", { step: op, ok }, "server") }, page);
  LINES_FULL = null; rides(); LINES_FULL = late<typeof trOpen>("trOpen")(LINES_LIVE!.C, { ...page, lines: () => rides() }, WHO);
  // on the live bookings the hall and the cinema belong to the practice cloud, and the page only asks
  const X = late<typeof zqOpen>("zqOpen")({ me: WHO, by: BY, unit: unit(1), now, online: host.online, fails: () => S.fail, zone: host.zone, currency: cur, code: () => ticketCode() + ticketCode().slice(0, 2), digest: (x) => shaHex(sha256(shaUtf8(x))), friend_ms: 6000, signed: "alone", after: () => { if (!typing()) draw(); }, refused: (why) => { X.part.refused(why); draw(); }, heard: (op, ok) => LOG.emit("PracticeCloudAnswered", { step: op, ok }, "server") }, host, (order, n) => { P.more = order; P.due = n; P.step = "review"; P.at = 0; draw(); }, () => draw(), [STAYS_LIVE.part, WHEELS_LIVE.part, LINES_FULL, ...OFFERS_LIVE!.parts]);
  SHOWS_LIVE = X.Q; MV = X.hub; void X.Q.C.seek(); void OFFERS_LIVE!.seek(); void WHEELS_LIVE.Q.C.seek(); return MV;
};
/** Words the pages of places to sleep show from other areas, named here so the page carries them. */
/** Every word the parts of this page name themselves and that comes from another page's list (tests/test_booking_words.py). */
export const PART_NAMES = ["cb_airport", "cb_why_nobody", "bo_u_table", "of_out_label", "pp_k_any", "pp_k_choose", "pp_k_all", "gl_delete_record", "pp_k_far", "pp_fewer", "pp_k_nothing", "pp_k_clear", "sh_group", "pp_k_no_charge", "pp_sofa", "pp_section", "pp_k_free_list", "pp_plus", "pp_section_n", "vt_places", "ex_cat_other", "of_tax", "ho_k_food", "of_dept_shop", "ho_k_bar", "bo_u_room", "bo_k_transfer", "pp_rows", "pp_area", "gv_of", "pp_round_table", "pp_ob_arch", "pp_ob_balloons", "pp_ob_bin", "pp_ob_camera", "pp_ob_candles", "pp_ob_canopy", "pp_ob_changing", "pp_ob_cloakroom", "pp_ob_coffee", "pp_ob_desserts", "pp_ob_extinguisher", "pp_ob_fan", "pp_ob_fence", "pp_ob_first_aid", "pp_ob_flowers", "pp_ob_fountain", "pp_ob_fridge", "pp_ob_generator", "pp_ob_gifts", "pp_ob_grill", "pp_ob_hand_wash", "pp_ob_heater", "pp_ob_ice_cream", "pp_ob_lectern", "pp_ob_lights", "pp_ob_loudspeaker", "pp_ob_mirror", "pp_ob_other", "pp_ob_photo_corner", "pp_ob_piano", "pp_ob_pillar", "pp_ob_play", "pp_ob_prayer", "pp_ob_projector", "pp_ob_reception", "pp_ob_red_carpet", "pp_ob_shoes", "pp_ob_smoking", "pp_ob_sound_desk", "pp_ob_statue", "pp_ob_tent", "pp_ob_tree", "pp_ob_vehicles", "pp_ob_water"];
export const SLEEP_WORDS = ["ho_k_spa", "hm_o_lift", "ho_k_laundry", "hm_o_heating", "pp_bar", "ho_eg_tax", "bu_f_bill", "bo_why_nights", "bo_why_past", "bo_why_pay_first", "bo_why_over", "of_out_pdf", "bo_total", "bo_ticket_code", "fd_type_again", "hm_longer", "hm_more_nights", "ho_leaving_day", "hm_stayed", "bo_why_hold_over"] as const;
const MORE_SVCS = ["hotel", "event", "cinema", "tour", "table", "appointment", "appointment", "class", "space", "mix", "layout", "today", "stall", "trial", "invite", "car", "ride", "bus", "train", "ferry"], MORE_STATES = ["house", "show", "film", "tour", "dine", "visit", "clinic", "klass", "room", "mix", "layout", "today", "stall", "trial", "invite", "wheel", "ordered", "tbus", "ttrain", "tferry"];
/** One event for each booking, also inside one order of several services. */
function moreTold(o: MpOrder): void { for (const p of o.parts ?? [{ id: o.id, svc: o.svc, at: o.at, guests: Math.max(1, o.codes.length), total: o.total }]) LOG.emit("BookingConfirmed", { booking_id: p.id, kind: ["bus", "train", "ferry"].includes(p.svc) ? "transport" : p.svc === "ride" ? "transfer" : p.svc, starts_at: new Date(p.at * 1000).toISOString(), guests: p.guests, source: "lynkbooking", total: p.total, currency: cur() }, "server"); }
/** A booking that needs no payment online is written down when it is made. */
function moreMade(): void { for (const o of MV?.made() ?? []) moreTold(o); }
/** The practice cloud an order belongs to, on the live bookings. */
function liveOf(id: string): { V: { paid(order: string, ref: string): boolean; back(order: string): Promise<void> }; P: { answered(id: string): Promise<boolean> } } | undefined { return !LIVE ? undefined : STAYS_LIVE?.part.orders.has(id) ? { V: STAYS_LIVE.V, P: STAYS_LIVE.part } : WHEELS_LIVE?.part.orders.has(id) ? { V: WHEELS_LIVE.V, P: WHEELS_LIVE.part } : LINES_FULL?.orders.has(id) ? { V: { paid: (o, ref) => LINES_LIVE!.pays(o, ref), back: async (o) => { await LINES_LIVE!.tripBack(o); } }, P: LINES_FULL } : OFFERS_LIVE?.of(id); }
function morePay(): void {
  const V = more(), id = P.more, due = P.due, o = V?.order(id); if (P.step !== "review" || !S.online || !V || !o) return; const first = !o.paid; P.step = payMove("review", "waiting"); P.id = newId(); const ref = P.id;
  LOG.emit("CheckoutPaymentAsked", { payment_id: ref, amount: due, currency: cur() }, "server");
  const own = liveOf(id);                               // the partner's answer goes to the cloud, and the page asks the cloud whether it is booked
  if (own) { window.setTimeout(() => { const ok = own.V.paid(id, ref); void own.P.answered(id).then(() => { moreMade(); LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: ok ? "confirmed" : "failed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", ok ? "done" : "failed"); P.at = Date.now(); } draw(); }); }, 1200); return; }
  if (SHOWS_LIVE) { const L = SHOWS_LIVE; window.setTimeout(() => void L.paid(id, due, ref).then(() => { LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw(); }), 1200); return; }
  window.setTimeout(() => {
    if (!S.fail) { const ok = V.of(id)!.paid(id, due, ref); if (ok && first && o.state === "booked") moreTold(o); const owing = ok ? V.of(id)!.owing(id) : 0; if (owing) moreBack(id, owing); if (!ok) window.setTimeout(() => { LOG.emit("BookingRefunded", { booking_id: id, amount: due, currency: cur() }, "server"); draw(); }, 6000); }
    LOG.emit("PaymentStatusChanged", { payment_id: ref, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === ref && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
  }, 1200);
}
function moreBack(id: string, n: number): void { const V = more(); window.setTimeout(() => { if (S.fail || !V) return; const own = liveOf(id); if (own) { void own.V.back(id); return; } V.of(id)?.refunded(id); LOG.emit("BookingRefunded", { booking_id: id, amount: n, currency: cur() }, "server"); draw(); }, 6000); }

// ---- who a booking is for (ts/src/bookwho.ts): one page of details before any service is booked, and the same details under the booking
/** Words that part shows from other areas, named here so the page carries them. */
export const WHO_WORDS = ["bo_why_name", "bo_why_time", "fd_type_again"] as const;
let WD: WhoPart | null = null; /** Details that wait for the booking the next step makes; `was` is what was open before it. */ let WD_FOR: { x: { need: WdNeed; set: WhoPart["S"] }; was: string } | null = null, WD_GO = "";
const who = (): WhoPart | null => (WD ??= lateReady() ? late<typeof wdOpenPart>("wdOpenPart")({ look, today: () => bkDate(now(), C.pack().tz), online: () => S.online, countries: lands, phone: (id, label, digits, tried) => phoneFieldHtml(fieldCtx(), { id, label, country: WD?.S.land || S.country, digits, submitted: tried }), email: (id, label, text, tried) => emailFieldHtml({ t }, { id, label, text, submitted: tried }),
  tel: (d, land) => phoneDisplay(fieldCtx(), land || S.country, d), account: () => ({ given: "Maria", family: "Silva", born: "1991-04-18", land: homeLand(), tel: fieldCtx().packs[homeLand()]?.ph?.mobile.sample ?? "", mail: "maria.silva@example.com" }), save: (id, x) => { if (!LIVE) return; WHO_KEPT.set(id, structuredClone(x)); window.setTimeout(() => { whoGot(); if (!typing()) draw(); }, 450); LOG.emit("PracticeCloudAnswered", { step: "details_save", ok: true }, "server"); } }) : null);
/** What the practice cloud keeps of who a booking is for (services/booking_people.py): a document comes back as the end of its number only. */
const WHO_KEPT = new Map<string, { need: WdNeed; set: WhoPart["S"] }>();
function whoGot(): void { if (LIVE && WD && WHO_KEPT.size) WD.got([...WHO_KEPT].map(([booking, x]) => ({ booking, need: x.need, set: { ...x.set, people: x.set.people.map((p) => (p.no ? { ...p, no: p.no.replace(/[\s-]/g, "").slice(-3), short: true } : p)) } }))); }
/** The country of the person's own phone number. */
const homeLand = (): string => (dialCountries(fieldCtx()).includes(S.country) ? S.country : deviceCountry(fieldCtx()));
/** The booking that is open or being paid now. */
const openBooking = (): string => (P.step ? P.ride || P.car || P.cab || P.more || P.booking : RIDING && RV ? (RV.S.at === "way" ? RV.S.way : RV.S.at === "order" ? RV.S.order : "") : GOING && XV ? (XV.S.at === "trip" ? XV.S.id : "") : RENTING && CV ? (CV.S.at === "rental" ? CV.S.rental : "") : MORE && MV ? (MV.part().S.at === "order" ? MV.part().S.id : "") : B.place.at === "ticket" ? B.place.id : "");
/** What a step needs to know before it books; null: it books nothing, or everything is known. */
function whoNeed(a: string): WdNeed | null {
  const [k = "", x = ""] = a.split(":"), day = bkDate(now(), C.pack().tz), one = (svc: WdNeed["svc"], n = 1, more: Partial<WdNeed> = {}): WdNeed => ({ svc, n: Math.max(1, n), kids: 0, border: false, vehicle: false, first: day, until: day, ...more });
  if (k === "lr" && RV && (x === "pay" || x === "passuse" || (x === "waypay" && !RV.S.way))) return RV.needs();
  if (k === "cp" && CV && x === "pay") { const s = CV.S; return one("car", 1, { vehicle: s.kind !== "bicycle", first: s.day, until: s.until }); }
  if (k === "tp" && XV && ["pay", "cash", "shuttle", "empty"].includes(x)) { const s = XV.S; return s.svc === "transfer" ? one("transfer", s.people, { first: s.day }) : s.other ? one("local", 1) : null; }
  if (k === "mp" && inLines()) { const s = MV!.part().S; return s.at === "one" && x === "pay" ? linesPart()!.needs() : null; }
  if (k === "mp" && MV?.now === "car") { const s = MV.part().S as unknown as { at: string; ask: { kind: string; day: string; until: string } }; return s.at === "one" && x === "pay" ? one("car", 1, { vehicle: s.ask.kind !== "bicycle", first: s.ask.day, until: s.ask.until }) : null; }
  if (k === "mp" && MV) { const s = MV.part().S as { at: string; n?: number; rows?: { guests: number }[] }; if (s.at === "order" || (["hotel", "accommodation"].includes(MV.now) && s.at !== "extras") || !["pay", "there", "rent", "hall", "paypass", "buypass", "buyplan", "buyfpass", "buyprivate", "buyseason"].includes(x)) return null; const svc = MV.now; return ["hotel", "accommodation", "event", "cinema", "tour", "table", "appointment", "class", "space", "stall", "trial", "mix"].includes(svc) ? one(svc as WdNeed["svc"], svc === "mix" ? Math.max(1, ...(s.rows ?? []).map((r) => r.guests)) : s.n ?? 1) : null; }
  if (k === "bc" && (x === "pay" || x === "there") && B.place.at === "item") { const l = view().F.listing(B.place.id); return l && l.svc !== "flight" ? one(l.svc as WdNeed["svc"], B.ask.guests, { first: B.ask.date || day, until: B.ask.date || day }) : null; }
  return null;
}
/** True when the details are asked first; the step goes on by itself once they are complete. */
function whoFirst(a: string): boolean {
  if (a === WD_GO) { WD_GO = ""; return false; } const need = S.online ? whoNeed(a) : null, V = need && who(); if (!need || !V) return false; V.first(a, need); return true;
}
/** The details go to the booking that the step made. */
function whoKeep(): void { if (!WD_FOR || !WD) return; const id = openBooking(); if (id && id !== WD_FOR.was) { WD.keep(id, WD_FOR.x); WD_FOR = null; } }
const underWho = (b: { id: string; state: string }): string => who()?.under(b) ?? "";

// ---- LynkMap (ts/src/bookway.ts): it arrives after the first screen and is opened when a map is first shown
let WAY: BookWay | null = null, HERE: LocPlace | null = null, SITE: AccessState = "ask";
const mapHost: FmHost = { t: { in: () => t("bc_map_in"), out: () => t("bc_map_out"), all: () => t("bc_map_all") }, dark: () => S.dark, locale: () => C.locale(), font: "Inter, sans-serif", still: () => matchMedia("(prefers-reduced-motion: reduce)").matches };
const mapOpen = (): BookWay | null => (WAY ??= lateReady() ? late<typeof bwOpen>("bwOpen")(mapHost) : null);
const stayPins = (): { id: string; name: string; at: readonly [number, number]; no: string }[] => { const p = MORE && MV?.has("hotel") ? MV.part() : null; return p && "pins" in p ? (p as unknown as { pins(): { id: string; name: string; at: readonly [number, number]; no: string }[] }).pins() : []; };
const needsMap = (): boolean => !P.step && (stayPins().length > 0 || B.place.at === "map" || B.place.at === "way");
/** The start the person chose, or null. Their position is only in HERE, on this page, and goes with it. */
function start(): { name: string; at: LocPlace } | null {
  const [k, v = ""] = [B.from.slice(0, 1), B.from.slice(2)];
  if (B.from === "me") return HERE ? { name: t("bc_from_me"), at: HERE } : null;
  if (k === "b") { const W = view().F, b = W.book.get(v), l = b && W.listings.find((x) => x.service === b.service); return l?.at ? { name: l.name, at: l.at } : null; }
  const s = k === "s" ? mapOpen()?.streets().find((x) => x.name === v) : undefined; return s ?? null;
}
/** Where I am now: LynkOmni's own card first, then the phone's question. The sample phone answers yes and stands at a sample corner. */
const GATE = new AccessGate({ root: () => $("#screen"), t: () => t, device: "own", icon: (id) => icon(id), state: async () => SITE, ask: async () => { SITE = "allowed"; return true; } });
async function findMe(): Promise<void> { const r = await GATE.need("location"); if (r === "use") HERE = CORNER; else B.from = ""; draw(); }
/** The map in its place on the page, with the same numbers as the list. */
function drawMap(): void {
  if (!needsMap()) return; const M = mapOpen(), el = document.querySelector<HTMLElement>("#screen [data-bookmap], #screen [data-staymap]"); if (!M || !el) return;
  const pins = stayPins(); if (pins.length) { M.show(el, { key: pins.map((p) => p.id).join(), label: `${t("bc_map")}. ${pins.map((p) => `${p.no}: ${p.name}`).join(". ")}`, from: null, places: pins.map((p) => ({ id: p.id, at: p.at, text: p.no })) }); return; }
  const from = start()?.at ?? null, num = look().num;
  if (B.place.at === "way") { const p = B.place, l = view().F.listing(p.id); if (!l?.at) return; const way = from ? M.way(from, l.at, B.mode, now()) : null; M.show(el, { key: `${p.id}/${B.from}/${B.mode}`, label: `${t("bc_way")}: ${l.name}`, from, places: [{ id: "to", at: l.at, text: num(1) }], route: way?.line ?? null }); return; }
  const all = bcPlaced(B, view()), no = bcNumbers(all), rows = all.map((r, i) => ({ listing: r.listing, no: no[i]! })).filter((r, i) => no.indexOf(r.no) === i); M.show(el, { key: rows.map((r) => r.listing.id).join() + B.from, label: `${t("bc_map")}. ${rows.map((r) => `${num(r.no)}: ${r.listing.name}`).join(". ")}`, from, places: rows.map((r) => ({ id: r.listing.id, at: r.listing.at!, text: num(r.no) })) });
}

// ---- the sample town: names are as each business typed them, so they are never translated
const CORNER: LocPlace = [-1_284_300, 36_821_500];
/** Where each sample place is, and what its business wrote about the entrance. */
const AT: Record<string, readonly [number, number, string?]> = { lakeview: [-1_279_200, 36_816_400, "Blue gate beside the bakery"], hilltop: [-1_297_500, 36_808_900], central: [-1_283_100, 36_826_300, "Second floor, above the bookshop"], garden: [-1_272_800, 36_812_700], hillside: [-1_273_600, 36_813_500], river: [-1_274_900, 36_811_900], coach: [-1_290_100, 36_829_000, "Bay 4"], rail: [-1_290_900, 36_828_000], wheels: [-1_287_400, 36_832_600], concert: [-1_276_300, 36_822_300, "North door"], cinema: [-1_281_800, 36_819_600], walk: [-1_286_900, 36_818_800], grill: [-1_278_100, 36_824_900, "Garden side"], clinic: [-1_299_200, 36_815_100, "Ramp on the left"], yoga: [-1_274_600, 36_819_100], meeting: [-1_288_200, 36_812_400] };
let TICKET_CODES = new Map<string, string>(), F: LiveFind, PLUS: LiveBookingPlus, KEYS: Record<string, string> = {};
/** The sample gift: the code that the empty field shows as its example works here. */
const GIFT = "K7M4P2XQ", giftTyped = (x: string): string => x.toUpperCase().replace(/[^A-Z0-9]/g, "");
const extras = (): BcExtra => ({ kinds: (sv) => PLUS.kinds.filter((x) => x.services.includes(sv)), buy: (_, what) => { if ("kind" in what) { const x = PLUS.kinds.find((y) => y.id === what.kind), r = PLUS.buyKind(what.kind, WHO); return x && r.ok ? { id: r.id!, amount: x.price, code: null } : null; } const code = ticketCode() + ticketCode().slice(0, 2), r = PLUS.gift({ amount: what.gift, currency: cur(), days: 365, code }); return r.ok ? { id: r.id!, amount: what.gift, code } : null; },
  passes: (b) => PLUS.passes.filter((p) => p.paid && p.services.includes(b.service) && PLUS.usesLeft(p.id) > 0).map((p) => ({ id: p.id, name: p.name, left: PLUS.usesLeft(p.id) })), reviewed: (id) => PLUS.reviews.some((r) => r.booking === id), usePass: (id, p) => PLUS.usePass(id, p),
  useGift: (id, code) => { const gift = ticketCode() + ticketCode().slice(0, 2), r = PLUS.useGift(id, code, gift); return r.rest ? { ...r, gift } : r; }, review: (id, stars, words, open) => { const r = PLUS.review(id, stars, words || null, WHO); if (r.ok && open && words.trim()) SAID.set(id, true); return r; }, said: (sv) => PLUS.reviews.filter((r) => r.words && SAID.has(r.booking) && F.book.get(r.booking)?.service === sv).map((r) => ({ key: r.booking, stars: r.stars, words: r.words!, reply: r.reply, t: r.t })) });
/** Visits whose words everybody may read. */ const SAID = new Map<string, true>();
function town(): void {
  const zone = C.pack().tz, day = bkDate(now(), zone), E = new LiveBooking([{ id: BY, role: "owner" }], now, { code: ticketCode, digest: (x) => shaHex(sha256(shaUtf8(x))) });
  const place = E.addPlace("Sample town", zone, BY).id!; F = new LiveFind(E); PLUS = new LiveBookingPlus(E, (x) => shaHex(sha256(shaUtf8(giftTyped(x))))); TICKET_CODES = new Map(); KEYS = {};
  const units = (kind: "person" | "room" | "table" | "vehicle" | "space" | "thing", fits: readonly number[], hours: readonly [number, number] | null = null): string[] => fits.map((n, i) => E.addUnit({ place, name: `${kind} ${i + 1}`, kind, fits: n, hours: hours ? Array.from({ length: 7 }, () => [[...hours] as [number, number]]) : null, by: BY }).id!);
  const add = (key: string, svc: BfSvc, name: string, kind: BkService["kind"], price: number, x: Partial<BkService>, more: Partial<BfListing> = {}): string => {
    const way = bfService(svc)!.way, id = E.addService({ place, name, way, kind, price: unit(price), currency: cur(), by: BY, ...x } as Parameters<LiveBooking["addService"]>[0]).id!;
    F.listings.push({ id: key, svc, service: id, name, handle: key, metres: 900, stars: { n: 40, tenths: 45 }, source: "direct", checked: checkResult("booking.business", "verified") === "passed", needs: ["pay_there"], ...more }); KEYS[key] = id; return id;
  };
  const show = (service: string, times: readonly number[], x: { room?: number; seats?: readonly string[] }, days = 21): void => { for (let d = 0; d < days; d++) for (const m of times) { const from = bkAt(bkDay(day, d), m, zone); if (from > now()) E.addSession({ service, from, by: BY, ...x }); } };
  const plan = (rows: number, letters: string): string[] => Array.from({ length: rows }, (_, r) => [...letters].map((l) => `${r + 1}${l}`)).flat();
  const needs = (...n: BfNeed[]): { needs: BfNeed[] } => ({ needs: n });
  add("lakeview", "hotel", "Lake View Hotel", "stay", 65, { needs: [units("room", [2, 2, 4])], rule: "flexible", late_bp: 5000, no_show_bp: 10000 }, { metres: 1200, stars: { n: 212, tenths: 47 }, ...needs("pay_there", "power", "wifi", "step_free", "parking") });
  for (const [k, svc, kind, price, n] of [["lakeview-table", "table", "table", 0, [2, 4, 4]], ["lakeview-hall", "space", "space", 40, [60]]] as const) add(k, svc, "Lake View Hotel", kind, price, { needs: [units(kind, n, [720, 1380])], minutes: 90, step: 30, rule: "flexible" }, { handle: "lakeview", metres: 1200, stars: { n: 212, tenths: 47 }, ...needs("pay_there", "step_free", "toilet") });
  add("hilltop", "hotel", "Hilltop Lodge", "stay", 42, { needs: [units("room", [2, 3])], rule: "standard", late_bp: 3000, no_show_bp: 10000 }, { metres: 4800, stars: { n: 96, tenths: 43 }, ...needs("pay_there", "wifi", "quiet", "family") });
  add("central", "hotel", "Central Rooms", "stay", 38, { needs: [units("room", [2, 2])], rule: "flexible" }, { metres: 700, stars: { n: 3, tenths: 50 }, paid_place: true, ...needs("pay_there", "wifi") });
  add("garden", "accommodation", "Garden Apartment", "stay", 55, { needs: [units("room", [4])], rule: "standard", late_bp: 5000 }, { metres: 2300, stars: { n: 58, tenths: 49 }, ...needs("wifi", "family", "power") });
  add("hillside", "accommodation", "Hillside Apartment", "stay", 60, { needs: [units("room", [4])], rule: "standard", late_bp: 5000 }, { metres: 2400, stars: { n: 31, tenths: 46 }, ...needs("wifi", "family") });
  add("river", "accommodation", "River House", "stay", 78, { needs: [units("room", [6])], rule: "flexible" }, { metres: 2500, stars: { n: 17, tenths: 48 }, ...needs("wifi", "family", "parking", "quiet") });
  show(add("skyline", "flight", "Sample Air 204", "transport", 145, { minutes: 95, rule: "fixed", cash: false }, { metres: 11000, source: "partner", stars: { n: 0, tenths: null }, needs: [] }), [9 * 60, 17 * 60 + 20], { seats: plan(6, "ABCDEF") });
  show(add("coach", "bus", "Green Hills Coach", "transport", 9, { minutes: 150, rule: "flexible", late_bp: 2000 }, { metres: 1500, stars: { n: 340, tenths: 44 }, ...needs("pay_there", "wifi") }), [7 * 60, 10 * 60, 14 * 60, 18 * 60], { seats: plan(7, "ABCD") });
  show(add("rail", "train", "City Rail 12", "transport", 14, { minutes: 110, rule: "standard" }, { metres: 2100, stars: { n: 88, tenths: 46 }, ...needs("step_free") }), [8 * 60 + 15, 16 * 60 + 40], { seats: plan(6, "ABCD") });
  show(add("island", "ferry", "Island Boat", "transport", 7, { minutes: 45, rule: "flexible" }, { metres: 3400, stars: { n: 61, tenths: 45 }, ...needs("pay_there", "family") }), [9 * 60, 12 * 60, 15 * 60, 18 * 60], { seats: plan(5, "ABCD") });
  add("wheels", "car", "Town Car Hire", "rental", 30, { needs: [units("vehicle", [4, 4, 7], [420, 1260])], minutes: 480, step: 60, rule: "flexible", late_bp: 3000, no_show_bp: 5000 }, { metres: 1900, stars: { n: 47, tenths: 42 } });
  add("cab", "local", "Neighbour Taxi", "transfer", 4, { needs: [units("vehicle", [4, 4, 4])], minutes: 30, step: 30, rule: "flexible" }, { metres: 600, stars: { n: 510, tenths: 46 }, ...needs("pay_there", "women") });
  add("airport", "transfer", "Airport Ride", "transfer", 16, { needs: [units("vehicle", [4, 7])], minutes: 60, step: 30, rule: "flexible" }, { metres: 2600, stars: { n: 175, tenths: 48 }, ...needs("pay_there", "step_free", "family") });
  show(add("concert", "event", "Harbour Concert", "event", 18, { minutes: 150, rule: "fixed", cash: false, per_person: 6 }, { metres: 3100, stars: { n: 22, tenths: 47 }, needs: ["step_free"] }), [19 * 60 + 30], { room: 120 });
  show(add("cinema", "cinema", "Star Cinema", "cinema", 5, { minutes: 120, rule: "flexible" }, { metres: 1100, stars: { n: 402, tenths: 45 }, ...needs("pay_there", "step_free", "family") }), [15 * 60, 18 * 60, 21 * 60], { seats: plan(8, "ABCDEF") });
  show(add("walk", "tour", "Old Town Walk", "tour", 12, { minutes: 120, rule: "flexible" }, { metres: 800, stars: { n: 133, tenths: 49 }, ...needs("pay_there", "family") }), [10 * 60 + 30, 14 * 60 + 30, 16 * 60], { room: 14 });
  add("grill", "table", "Riverside Grill", "table", 0, { needs: [units("table", [2, 2, 4, 6], [720, 1380])], minutes: 90, step: 30, rule: "flexible" }, { metres: 950, stars: { n: 268, tenths: 46 }, ...needs("pay_there", "step_free", "family") });
  add("clinic", "appointment", "Family Clinic", "appointment", 20, { needs: [units("person", [1, 1], [480, 1080]), units("space", [1, 1])], minutes: 30, step: 30, rule: "flexible" }, { metres: 1400, stars: { n: 119, tenths: 48 }, ...needs("pay_there", "step_free", "women") });
  show(add("yoga", "class", "Morning Yoga", "class", 6, { minutes: 60, rule: "flexible" }, { metres: 1000, stars: { n: 74, tenths: 49 }, ...needs("pay_there", "women", "quiet") }), [7 * 60, 17 * 60 + 30], { room: 12 });
  add("meeting", "space", "Work Loft Meeting Room", "space", 15, { needs: [units("space", [8, 12], [420, 1320])], minutes: 60, step: 60, per: "hour", rule: "flexible" }, { metres: 1300, stars: { n: 36, tenths: 45 }, ...needs("pay_there", "power", "wifi", "step_free") });
  for (const l of F.listings) { const p = AT[l.handle]; if (p) { l.at = [p[0], p[1]]; if (p[2]) l.door = p[2]; } }
  { const g = PLUS.gift({ amount: unit(100), currency: cur(), days: 365, code: GIFT }).id!; PLUS.giftPaid(g, unit(100), "prov-gift"); const p = PLUS.sellPass({ name: "Ten yoga mornings", services: [KEYS["yoga"]!], uses: 10, days: 90, price: 0, currency: cur(), customer: WHO, by: BY }); if (!p.ok) throw new Error(p.why); WORK = new WorkTrips((w) => (w === WHO ? "staff" : w === "boss" ? "manager" : ""), (id) => void F.book.cancel(id, "customer", WHO)); WORK.setRules({ free_to: unit(40), most: unit(200), currency: cur() }, "boss"); PLUS.setKind({ name: "Ten yoga mornings", services: [KEYS["yoga"]!], uses: 10, days: 90, price: unit(50), currency: cur() }, BY); }
  // the list shows the same whole price as the house's own page: the town tax and the dearer nights of a weekend
  { const homes = new Set(["lakeview", "hilltop", "central", "garden", "hillside", "river"].map((k) => KEYS[k]!)); for (const id of homes) E.service(id)!.seasons = [{ from: "2020-01-01", to: "2099-12-31", days: [5, 6], minutes: null, bp: 11_500 }]; E.taxesOn.push((s, a, _t, net) => (homes.has(s.id) ? stTaxes(townTax(), a, net) : [])); }
  F.book.service(KEYS["lakeview"]!)!.long_hold_s = 86400;                              // this hotel keeps a room for a day while friends pay
  for (const [k, i, n] of [["coach", 0, 5], ["cinema", 1, 9], ["rail", 0, 3]] as const) { const x = E.sessions.filter((y) => y.service === KEYS[k] && y.from >= bkAt(bkDay(day, 1), 0, zone))[i]; if (x?.seats) E.book(E.hold(x.service, { session: x.id, seats: x.seats.slice(2, 2 + n), guests: n }, { customer: "other", source: "front_desk" }).id ?? ""); }
}
/** How far each place is, from where the person starts; until then from the middle of the sample town. */
function far(): void { const from = start()?.at ?? CORNER; for (const l of F.listings) if (l.at) l.metres = locDistanceM(from, l.at); }
/** A sample company with its own rules for the trips of its people. */
let WORK = new WorkTrips((w) => (w === WHO ? "staff" : w === "boss" ? "manager" : ""));
const forWork: BcWork = { companies: () => [{ id: "co", name: "Lakeside Trading" }], state: (id) => WORK.trips.find((x) => x.booking === id)?.state, ask: async (_, id, why) => { const r = RV?.L.orders.get(id), k = r && RV!.L.tickets.get(r.tickets[0]!)!; if (r && k) return WORK.ask({ booking: id, who: WHO, name: "", from: RV!.L.at(k.trip, k.from), total: r.total, currency: r.currency, why }); const cab = XV?.C.rides.get(id), xf = XV?.T.trips.get(id), car = CV?.C.rentals.get(id), show = MV?.order(id), other = cab ? { from: cab.arrives ?? cab.asked, total: cab.price.total } : xf ? { from: xf.at, total: xf.price } : car ? { from: car.ask.from, total: car.quote.total } : show ? { from: show.at, total: show.total } : null; if (other) return WORK.ask({ booking: id, who: WHO, name: "", ...other, currency: cur(), why }); const b = F.book.get(id)!; return WORK.ask({ booking: id, who: WHO, name: "", from: b.from, total: b.quote.total, currency: b.quote.currency, why }); } };
/** The live bookings, to try here: the page of a real business against a practice cloud (ts/src/bookpractice.ts). The town is the same; every step is only what that cloud answered. */
let LIVE = document.documentElement.hasAttribute("data-live"), LV: PracticeCloud | null = null, LV_OF: LiveBooking | null = null;
const live = (): PracticeCloud | null => {
  if (!LIVE || !lateReady()) return null; if (LV && LV_OF === F.book) return LV; const E = LV_OF = F.book;
  LV = late<typeof pqOpen>("pqOpen")(E, { me: WHO, by: BY, hello: () => t("bc_m_hello"), now, online: () => S.online, fails: () => S.fail, code: () => ticketCode() + ticketCode().slice(0, 2), digest: (x) => shaHex(sha256(shaUtf8(x))), plus: PLUS, taxes: townTax(), listings: F.listings, rooms: (b) => sampleRooms(b.id), keep: (s) => (s === KEYS["lakeview"] ? unit(50) : 0), heard: (op, ok) => LOG.emit("PracticeCloudAnswered", { step: op, ok }, "server"),
    page: { me: WHO, after: () => { if (!typing()) draw(); }, refused: (why) => { B.told = { level: "warning", text: t(why === "offline" ? "bc_offline" : "bo_nothing_free") }; draw(); }, code: (id, code) => void TICKET_CODES.set(id, code) } });
  void LV.C.seek("", LV.F.listings); return LV;
};
/** What the page asks for after a step of the live bookings. */
function liveDid(r: NonNullable<BcAsked>): void {
  if (r.do === "pay") { P.booking = r.booking; P.step = "review"; P.at = 0; } else if (r.do === "buy") { P.buy = r; P.step = "review"; P.at = 0; } else if (r.do !== "copy" && r.booking) { wrote(r); if (r.do === "cancelled") window.setTimeout(() => void LV?.back(r.booking), 6000); } draw();
}
const sampleRooms = (id: string): { name: string; way: string; id: string }[] => { const b = F.book.get(id); return (b?.units ?? []).map((u) => F.book.units.find((x) => x.id === u)!).filter((u) => u.kind === "room").map((u) => ({ name: `20${u.name.replace(/\D/g, "")}`, way: t("bc_room_eg"), id: u.id })); };
const liveView = (): BcWorld | null => { const V = live(); if (!V) return null; const { extra: _e, rooms: _r, ...w } = sampleView(); return { ...w, F: V.F, stay: null, trips: (RV?.trips() ?? "") + (XV?.trips() ?? "") + (MV?.trips() ?? ""), cloud: { C: V.C, did: liveDid, setAside: (_b, _n, code) => { window.setTimeout(() => void V.kept(code), 1500); } } }; };
/** The rooms and houses of the full page have a practice cloud of their own: their messages, door, deposit and stars are asked there. */
const stayView = (): BcWorld | null => { const V = LIVE ? STAYS_LIVE?.V : null; return V ? { ...liveView()!, F: V.F, cloud: { C: V.C, did: (r) => { if (r.do === "came") wrote(r); draw(); }, setAside: (_b, _n, code) => { window.setTimeout(() => void V.kept(code), 1500); } } } : null; };
const ofStay = (booking: string): boolean => LIVE && !!STAYS_LIVE?.V.C.knows(booking);
const townTax = (): HtTax[] => [{ id: "tx1", name: "City tax", how: "guest_night", amount: Math.round(1.5 * unit(1)), from: "2020-01-01", to: null, free_under: 12, most_nights: 7, counts: "night" }];
const view = (step = ""): BcWorld => ([...step.slice(step.indexOf(":") + 1).split("~"), ...Object.values(B.place).filter((x): x is string => typeof x === "string")].some(ofStay) ? stayView() : null) ?? liveView() ?? sampleView();
/** The booking of a place to sleep that has a ticket of its own (ts/src/stayshopview.ts). */
const stayOf = (booking: string): { id: string; second: boolean } | null => { for (const s of ["hotel", "event", "tour", "appointment", "space", "ride"]) { const p = MV?.has(s) ? MV.part(s) : null, o = p && "orderOf" in p ? (p as unknown as { orderOf(b: string): { id: string; second: boolean } | null }).orderOf(booking) : null; if (o) return o; } return null; };
const sampleView = (): BcWorld => ({ F, rooms: sampleRooms, work: forWork, who: underWho, photo: housePic, second: (id) => stayOf(id)?.second ?? false, redraw: () => draw(), extra: extras(), stay: stays(), trips: (RV?.trips() ?? "") + (XV?.trips() ?? "") + (MV?.trips() ?? "") + (CV?.trips() ?? "") + (FV?.trips() ?? ""), linkCode: () => shaHex(sha256(shaUtf8(newId()))).slice(0, 32), map: needsMap() && mapOpen() ? { from: start(), streets: () => mapOpen()!.streets().map((x) => x.name).filter(Boolean), way: (to, mode, at) => { const f = start(); return f ? mapOpen()!.way(f.at, to, mode, at) : null; } } : null, me: WHO, online: S.online, decimals: decimals(), currency: cur(), codes: TICKET_CODES, alerts: S.tier !== "free", open: (svc) => { const p = bfService(svc)!; return !S.realUser || !p.partner || (C.pack().ready[p.partner]?.ok ?? false); } });
const look = (): BcLook => ({ t, esc, icon: (id) => icon(id), lang: W.htmlLang(), locale: C.locale(), money: (n, c) => C.money(n, c), num: (n, d = 0) => new Intl.NumberFormat(W.htmlLang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n), amountHint: hintFor("amount", t, W.htmlLang()), reg: CHAT, logo: (name) => avatarHtml({ name, shape: "square", size: "s" }),
  chat: { t, icon, chip, clock: (at: number) => C.clock(at), ...(matchMedia("(prefers-reduced-motion: reduce)").matches ? { reducedMotion: true } : {}) } });
const amount = (s: string): number | null => bfAmount(bfDigits(s).replace(/٫/g, ".").replace(/٬/g, ","), decimals());
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);
const ways = () => paymentOptions(C.pack(), C.pack().sample).filter((m) => m.id !== "cash").map((m) => ({ id: m.id, label: m.label, icon: m.icon }));
/** Full screen, with no phone around it: the website itself (web/emulators/dist/full/lynkomni-booking-page.html). */
const SITE_VIEW = document.documentElement.dataset["view"] === "site";
/** A step of a booking (details, paying, messages, the way there) stays under the page of its own service. */
const address = (): string => { const a = stepAddress(), svc = a.startsWith("/booking?step=") ? siteSvc() : ""; return svc && bsOf(svc) ? `${bsPath(svc)}${a.slice(8)}` : bsMoved(a); };
const stepAddress = (): string => (WD?.at ? "/booking?step=details" : P.step ? "/booking?step=pay" : RIDING && RV ? RV.address() : GOING && XV ? XV.address() : MORE && MV ? MV.address() : RENTING && CV ? CV.address() : FLYING && FV ? FV.address() : FLYING ? "/booking/flight" : bcAddress(B));
const site = (): string => (B.place.at === "shop" && !P.step ? "shop.lynkomni.com" : "booking.lynkomni.com");

/** Money that waits to go back: only the provider's own answer, a little later here, says that it did. */
function giveBack(id: string): void {
  const b = F.book.get(id)!; if (b.owed_back) window.setTimeout(() => { const n = b.owed_back; if (S.fail || !n) return; F.book.refunded(b.id, n, `back-${b.id}-${b.back.length}`); LOG.emit("BookingRefunded", { booking_id: b.id, amount: n, currency: b.quote.currency }, "server"); draw(); }, 6000);
}
/** The event of a step, without a name, a contact or a code. */
function wrote(a: Exclude<NonNullable<BcAsked>, { do: "copy" } | BcBuy>): void {
  const O = view().F.book, b = O.get(a.booking); if (!b) return; const kind = O.service(b.service)!.kind;
  if (a.do === "booked") LOG.emit("BookingConfirmed", { booking_id: b.id, kind, starts_at: new Date(b.from * 1000).toISOString(), guests: b.guests, source: b.source, total: b.quote.total, currency: b.quote.currency }, "server");
  if (a.do === "came") LOG.emit("BookingCheckedIn", { booking_id: b.id }, "server");
  if (a.do === "cancelled") {
    LOG.emit("BookingCancelled", { booking_id: b.id, by: "customer", fee: b.fee, currency: b.quote.currency });
    if (!LIVE) giveBack(b.id);
  }
  if (a.do === "changed") LOG.emit("BookingRescheduled", { booking_id: b.id, starts_at: new Date(b.from * 1000).toISOString() }, "server");
}
/** The others pay on their own phones: here the sandbox provider confirms one part after another. */
function others(id: string): void {
  window.setTimeout(() => {
    const V = live(); if (V) { void V.partPaid(id, `other-${newId()}`).then((ok) => { const x = B.shares[id], l = V.C.parts.get(id); if (x && l) x.parts.forEach((p, i) => { if (l[i]?.paid) p.ref = "paid"; }); if (V.F.book.get(id)?.state === "confirmed" && x) { delete B.shares[id]; wrote({ do: "booked", booking: id }); } if (ok) others(id); draw(); }); return; }
    const x = B.shares[id], p = x?.parts.find((y, i) => !y.ref && (i > 0 || x.kind === "pay_link")); if (!x || !p) return;
    if (S.online && !S.fail) { const r = bcPartPaid(B, view(), id, p.who, `other-${p.who}`); if (r.code) TICKET_CODES.set(id, r.code); if (F.book.get(id)?.state === "confirmed") wrote({ do: "booked", booking: id }); if (!(document.activeElement instanceof HTMLInputElement)) draw(); }
    others(id);
  }, 9000);
}
/** A pass or a gift: worth something only on the provider's answer (the sandbox here). */
function buyPay(): void {
  const x = P.buy; if (P.step !== "review" || !S.online || !x) return; P.step = payMove("review", "waiting"); P.id = newId(); const id = P.id; LOG.emit("CheckoutPaymentAsked", { payment_id: id, amount: x.amount, currency: cur() }, "server");
  window.setTimeout(() => {
    if (!S.fail && (x.what === "pass" ? PLUS.passPaid(x.id, x.amount, id) : PLUS.giftPaid(x.id, x.amount, id)).ok && x.code) { B.bought = { code: x.code, amount: x.amount, currency: cur() }; B.giftFor = ""; }
    LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === id && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
  }, 1200);
}
/** Asks the provider (the sandbox here): only its answer makes the booking paid. The place is held meanwhile. */
function send(): void {
  const V = live(), b = view().F.book.get(P.booking); if (P.step !== "review" || !S.online || !b) return;
  P.step = payMove("review", "waiting"); P.id = newId(); const id = P.id, due = bcDue(B, view(), b.id), part = B.shares[b.id]?.parts[0]?.who;
  LOG.emit("CheckoutPaymentAsked", { payment_id: id, amount: due, currency: b.quote.currency }, "server");
  if (V) {                                                                        // the partner's answer goes to the cloud, and the page asks the cloud whether it is booked
    window.setTimeout(() => void (part ? V.partPaid(b.id, id, true) : V.paid(b.id, due, id)).then(() => {
      const x = B.shares[b.id], l = V.C.parts.get(b.id); if (x && l) x.parts.forEach((p, i) => { if (l[i]?.paid) p.ref = "paid"; }); if (V.F.book.get(b.id)?.state === "confirmed") wrote({ do: "booked", booking: b.id });
      LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (P.id === id && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); } draw();
    }), 1200); return;
  }
  window.setTimeout(() => {
    if (!S.fail) { const r = part && B.shares[b.id]!.kind === "collect" ? bcPartPaid(B, view(), b.id, part, id) : F.book.paid(b.id, due, id); if (r.code) TICKET_CODES.set(b.id, r.code); if (r.ok && b.state === "confirmed") wrote({ do: "booked", booking: b.id }); }
    LOG.emit("PaymentStatusChanged", { payment_id: id, from_status: "pending_confirmation", to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server");
    if (P.id === id && P.step === "waiting") { P.step = payMove("waiting", S.fail ? "failed" : "done"); P.at = Date.now(); }
    draw();
  }, 1200);
}
function body(): string {
  if (WD?.at) return WD.html();
  const paying = P.step && P.flight ? flights()?.F.get(P.flight) : undefined;                 // a payment whose order is no longer here shows the person's flights
  if (P.step && P.flight && !paying) return flights()?.html() ?? "";
  if (P.step && paying) {
    const o = paying, pl = { t, icon, lang: W.htmlLang() }, list = ways(), a = o.offer.slices[0]!.legs[0]!;
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: a.airline, handle: "lynkbooking", what: `${t("bc_s_flight")}, ${C.date(a.dep * 1000)}`, amount: C.money(P.due, o.price.currency), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  if (P.step && P.ride) {
    const o = rides()?.paying(P.ride), pl = { t, icon, lang: W.htmlLang() }, list = ways(); if (!o) { P.step = null; P.ride = ""; return rides()?.html() ?? ""; } if (!ready()) return noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: o.name, handle: "coach", what: o.what, amount: C.money(P.due, cur()), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  if (P.step && P.cab) {
    const o = cabs()?.paying(P.cab), pl = { t, icon, lang: W.htmlLang() }, list = ways(); if (!o) { P.step = null; P.cab = ""; return cabs()?.html() ?? ""; } if (!ready()) return noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: o.name, handle: "neighbour.taxi", what: o.what, amount: C.money(P.due, cur()), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  if (P.step && P.more) {
    const o = more()?.order(P.more), pl = { t, icon, lang: W.htmlLang() }, list = ways(); if (!o) { P.step = null; P.more = ""; return more()?.html() ?? ""; } if (!ready()) return noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: o.by.name, handle: o.by.handle.replace(/^@/, ""), what: `${o.title}, ${C.date(o.at * 1000)}`, amount: C.money(P.due, cur()), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  if (P.step && P.buy) {
    const x = P.buy, pl = { t, icon, lang: W.htmlLang() }, list = ways(); if (!ready()) return noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: view().F.listings.find((l) => l.handle === x.handle)?.name ?? "", handle: x.handle, what: x.name, amount: C.money(x.amount, cur()), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  if (P.step && P.car) {
    const o = cars()?.paying(P.car), pl = { t, icon, lang: W.htmlLang() }, list = ways(); if (!o) { P.step = null; P.car = ""; return cars()?.html() ?? ""; } if (!ready()) return noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: o.name, handle: "city.cars", what: o.what, amount: C.money(P.due, cur()), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  if (RIDING) return rides()?.html() ?? "";
  if (GOING) return cabs()?.html() ?? "";
  if (MORE) return more()?.html() ?? "";
  if (RENTING) return cars()?.html() ?? "";
  if (FLYING) return flyOpen() ? flights()?.html() ?? "" : bcHtml({ ...B, place: { at: "results" }, ask: { ...B.ask, svc: "flight" } }, view(), look());
  if (P.step) {
    const b = view().F.book.get(P.booking), l = b && bcListing(view(), b), pl = { t, icon, lang: W.htmlLang() }, list = ways();
    if (!b || !l) { P.step = null; return bcHtml(B, view(), look()); }
    if (!ready()) return P.notified ? noticeHtml(t, { level: "success", text: t("done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
    return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: l.name, handle: l.handle, what: `${t(`bc_s_${l.svc}`)}, ${C.date(b.from * 1000)}`, amount: C.money(P.step !== "review" && P.due ? P.due : (P.due = bcDue(B, view(), b.id)), b.quote.currency), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
  }
  return bcHtml(B, view(), look());
}
const nav = (["back", "forward"] as const).map((k) => `<button type="button" class="navb ${k === "back" ? "bk" : "fwd"}" id="${k === "back" ? "hBack" : "hFwd"}" data-hist="${k}"`);
// ---- LynkBooking's own website (ts/src/booksite.ts): flights at booking.lynkomni.com, and a full page for each other main service
let SITE_MENU = false;
const OTHER_SVC: Record<string, string> = { today: "event", mix: "", trial: "space", invite: "layout" };
/** The service that is open; empty: the one search for everything and the person's own bookings. */
function siteSvc(): string {
  if (P.flight || FLYING) return "flight"; if (RIDING) return RV?.S.svc ?? "bus"; if (GOING) return XV?.S.svc ?? "local"; if (RENTING) return "car"; if (MORE && MV) return OTHER_SVC[MV.now] ?? MV.now;
  const p = B.place, w = view(), l = p.at === "item" || p.at === "way" ? w.F.listing(p.id) : p.at === "ticket" || p.at === "chat" || p.at === "late" ? ((b) => (b ? bcListing(w, b) : undefined))(w.F.book.get(p.id)) : undefined; return l?.svc ?? (p.at === "results" || p.at === "map" ? B.ask.svc : "");
}
/** True on the first screen of a service, where the page opens on its picture. */
function siteStart(): boolean { return !P.step && !WD?.at && (FLYING ? (FV?.S.at ?? "search") === "search" : RIDING ? (RV?.S.at ?? "search") === "search" : GOING ? XV?.S.at === "search" : RENTING ? CV?.S.at === "search" : MORE ? MV?.part().S.at === "list" && !["mix", "today", "trial", "invite"].includes(MV.now) : B.place.at === "results" && !!bsOf(B.ask.svc)); }
/** A picture on a card stands still: it is shown as an image, never as a moving drawing. */
const THUMBS = new Map<string, string>(); function thumb(id: string): string { const k = `${id}${S.dark}`; let x = THUMBS.get(k); if (!x) { x = bsThumb(DATA.bookArt![S.dark ? "dark" : "light"]![id] ?? ""); THUMBS.set(k, x); } return x; }
const siteLook = (): BsLook => ({ t, esc, icon: (id) => icon(id), logo: `<span class="bk-mark">${brandMark(DATA.brand.places, "web-header", S.dark, "bk-lg", 128)}</span>`, hero: (id) => (DATA.bookArt![S.dark ? "dark" : "light"]![`hero-${id}`] ?? "").replace("<svg ", `<svg preserveAspectRatio="xMid${["events", "appointments"].includes(id) ? "YMid" : "YMax"} slice" `), thumb, dark: S.dark, menu: SITE_MENU,
  langs: (id) => `<select id="${id}" data-in="bk:lang" data-order="alpha">${W.options("", "").replace(/<option value="xx(-rtl)?">[^<]*<\/option>/g, "").replace(`value="${esc(S.lang)}"`, `value="${esc(S.lang)}" selected`)}</select>` });
/** Cards under a search: where to fly, and houses with their whole price for one night. They change only with the language, the country and the day. */
let CARDS_KEPT: { key: string; html: string } | null = null;
const HOUSE_PICS = ["place-lake", "place-mountains", "place-city", "place-beach", "place-oldtown", "place-savannah"];
function housePic(id: string): string { const l = F.listings.filter((x) => x.svc === "hotel" || x.svc === "accommodation"), i = l.findIndex((x) => x.id === id); return i < 0 ? icon(bfService(F.listing(id)?.svc ?? "hotel")!.icon) : thumb(HOUSE_PICS[i % HOUSE_PICS.length]!); }
const OFFER_PAGES: Partial<Record<string, readonly string[]>> = { tours: ["tour"], restaurants: ["table"], appointments: ["appointment", "class"], events: ["event", "cinema"] };
function siteCards(p: BsPage): string {
  const key = [p.id, S.lang, S.country, S.dark, lateReady()].join(); if (CARDS_KEPT?.key === key) return CARDS_KEPT.html; const L = siteLook(); let title = "", l: BsCard[] = [];
  if (p.id === "flights") { const V = flights(); title = t("bs_places"); l = (V?.ideas(C.pack().code) ?? []).map((x) => ({ name: x.city, sub: t("bs_one_way"), price: t("bs_from", { amount: x.price }), pic: x.pic, act: `fv:idea:${x.code}~${C.pack().code}` })); }
  if (p.id === "stays") { const pics = HOUSE_PICS, day = bkDay(bkDate(now(), C.pack().tz), 7); title = t("bs_houses"); l = F.listings.filter((x) => x.svc === "hotel" || x.svc === "accommodation").map((x, i) => ({ name: x.name, sub: t(`bc_s_${x.svc}`), price: t("bs_from", { amount: C.money(F.book.service(x.service)!.price, cur()) }), pic: pics[i % pics.length]!, act: `bk:house:${x.id}` })); }
  if (p.id === "cars" && !LIVE) { const V = more()?.part("car"); title = t("bs_cars"); l = V && "cards" in V ? (V as unknown as { cards(): BsCard[] }).cards() : []; }
  const shop = OFFER_PAGES[p.id]; if (shop && !LIVE) { const V = more()?.part(shop[0]!); title = t(`bs_${p.id}`); l = V && "cards" in V ? shop.flatMap((s) => (V as unknown as { cards(s: string): BsCard[] }).cards(s)) : []; }
  const html = bsCards(L, title, l); if (l.length || (!["flights", "stays", "cars"].includes(p.id) && !shop)) CARDS_KEPT = { key, html }; return html;
}
const siteFoot = (): string => `<div class="bk-foot">${appMainFooter(W, C, DATA, (href, label) => outLinkHtml({ href, label, newTab: t("ol_new_tab") }), (label) => emailFieldHtml({ t }, { id: FOOTER_EMAIL_ID, label, text: "" }))}</div>`;
/** What stays while a person works in a service: a step redraws only the service's own part, so the picture keeps moving and nothing jumps. */
const siteKey = (): string => { const p = bsOf(siteSvc()); return [p?.id ?? "", p ? siteSvc() : "", siteStart(), S.lang, S.dark, S.country, SITE_MENU, S.realUser, lateReady()].join(); };
const inner = (): string => `<div class="pwait" id="bkBody" data-wait-area data-shape="cards">${body()}</div>`;
/** The foot of the page stays as it is while its language, country and theme do: only what is above it is drawn. */
const footKey = (): string => [S.lang, S.country, S.dark, S.realUser].join(); let footed = "";
function page(foot = true): string {
  const L = siteLook(), svc = siteSvc(), p = bsOf(svc), open = p && siteStart();
  return `<div class="urlbar">${nav[0]} aria-label="${esc(t("key_back"))}">${icon("ui-arrow-left")}</button>${nav[1]} aria-label="${esc(t("key_forward"))}">${icon("ui-arrow-left")}</button>${icon("ui-lock")}<span class="u">${esc(`${site()}${address()}`)}</span></div><div class="pbody"><div class="bk">${bsHeader(L, p?.id ?? "", SITE_VIEW)}<main>${open ? `${bsHero(L, p, svc, inner())}${siteCards(p)}` : `<div class="bk-main">${inner()}</div>`}${open || !p ? `${bsOthers(L, open ? p.id : "")}` : ""}${open ? bsWhy(L) : ""}</main>${foot ? siteFoot() : '<div class="bk-foot"></div>'}</div></div>`;
}
/** Opens a service on its own page and leaves whatever was open. */
let still = false;
function goSvc(svc: string): void {
  if (P.step === "waiting") return; P.step = null; P.flight = P.ride = P.car = P.cab = P.more = P.booking = ""; P.buy = null; FLYING = RIDING = GOING = MORE = RENTING = false; if (WD) WD.at = null; WD_FOR = null; WD_GO = ""; SITE_MENU = false; B.place = { at: "home" };
  const top = document.querySelector("#screen .pbody"); still = true;   // one step, one drawing: what the parts ask to draw meanwhile waits for the one below
  try { if (svc === "flight") { FLYING = true; if (FV) FV.act("search"); } else if (svc === "mine") act("bc:go:mine"); else if (svc === "search") act("bc:go:home"); else if (svc === "stall") act("bc:go:stall"); else if (svc === "layout" && more()) { more()!.start("layout"); MORE = true; } else { act(`bc:svc:${svc}`); B.again = true; if (!B.ask.date) B.ask.date = bkDay(bkDate(now(), C.pack().tz), 1); } } finally { still = false; } draw(); const b = document.querySelector("#screen .pbody"); if (b && b === top) b.scrollTop = 0;   // a page drawn anew begins at its top by itself
}
type Copy = { B: BcState; P: typeof P; fly: FlightView["S"] | null; ride: RidePart["S"] | null; car: CarPart["S"] | null; cab: CabPart["S"] | null; more: { now: string; S: object } | null; who: WhoPart["at"] };
let TRAIL: ScreenTrail<Copy> | null = null, BAR: (() => void) | null = null, shown = "", drawn = "";
/** An answer may come while somebody types: what is typed is kept first, and afterwards the box is open again with the cursor where it was. */
function typedKept(): (() => void) | null {
  const el = document.activeElement; if (!(el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ["text", "search", "tel", "email"].includes(el.type))) || !el.id || !el.closest("#screen")) return null;
  const from = el.selectionStart, to = el.selectionEnd, id = el.id; still = true; try { el.blur(); } finally { still = false; } return () => { const b = document.getElementById(id) as HTMLInputElement | null; if (!b || !b.getClientRects().length) return; b.focus({ preventScroll: true }); try { b.setSelectionRange(from, to); } catch { return; } };
}
function draw(): void {
  if (still) return; const again = typedKept(); whoKeep();
  const el = $("#screen"), was = el.querySelector(".pbody")?.scrollTop ?? 0; el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  F.tick(); F.book.tick(); far(); const key = siteKey(), part = document.getElementById("bkBody"); if (part && key === drawn) { part.innerHTML = body(); const u = el.querySelector(".urlbar .u"); if (u) u.textContent = `${site()}${address()}`; } else { const old = footed === footKey() ? el.querySelector(".bk-foot") : null; el.innerHTML = page(!old); if (old) el.querySelector(".bk-foot")!.replaceWith(old); footed = footKey(); } drawn = key;
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, SITE_VIEW ? { interface: innerWidth < 700 ? "phone.touch" : "computer.pointer", width: innerWidth, height: innerHeight } : turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = address() + JSON.stringify(B.place) + (FV?.S.offer ?? "") + (FV?.S.order ?? "") + (RV ? RV.S.trip + RV.S.order : "") + (CV ? CV.S.at + CV.S.rental : "") + (XV ? XV.S.svc + XV.S.at + XV.S.id : "") + (WD?.at ? `who${WD.at.act}${WD.at.id}` : ""), out = document.getElementById("address"); if (out) out.textContent = `${site()}${address()}`;
  { const b = el.querySelector<HTMLElement>(".pbody"), p = document.getElementById("bkBody"), end = b && p ? p.getBoundingClientRect().bottom - b.getBoundingClientRect().top + b.scrollTop : Infinity; if (b) b.scrollTop = a === shown && was < end - 160 ? was : 0; }   // the same place keeps its scroll; a new one, or one that is short now, starts at its top
  shown = a; wireNotices(el); wireEmails(el, { t, onEmail: (id, x) => { if (WD && id === "wdmail") { WD.S.mail = x.text; WD.S.mail_ok = x.valid; } else if (FV && id === "fvcmail") { FV.S.cmail = x.text; FV.S.cmail_ok = x.valid; } else if (FV) { FV.S.mail = x.text; FV.S.mail_ok = x.valid; } } }); wireFields(el, fieldCtx()); if (B.place.at === "chat") chatToEnd(el);
  drawMap(); pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
  TRAIL?.seen(); BAR?.(); again?.();
}
function act(a: string): void {
  const [k = "", ...rest] = a.split(":"), v = rest.join(":");
  if (k === "notify") P.notified = true;
  if (k === "bk") { const x = rest.slice(1).join(":"); if (rest[0] === "page") goSvc(bsPage(x)?.opens ?? "flight"); else if (rest[0] === "svc") goSvc(x); else if (rest[0] === "house") { goSvc(F.listing(x)?.svc ?? "hotel"); const p = more()?.part(); if (p && "house" in p) (p as unknown as { house(id: string): boolean }).house(x); draw(); } else if (rest[0] === "car") { goSvc("car"); const p = more()?.part(); if (p && "car" in p) (p as unknown as { car(id: string): void }).car(x); draw(); } else if (rest[0] === "offer") { const [svc = "", id = ""] = x.split("~"); goSvc(svc); const p = more()?.part(svc); if (p && "offer" in p) (p as unknown as { offer(id: string): boolean }).offer(id); draw(); } else if (rest[0] === "mine") goSvc("mine"); else if (rest[0] === "search") goSvc("search"); else { if (rest[0] === "theme") { S.dark = !S.dark; panel(); } if (rest[0] === "menu") SITE_MENU = !SITE_MENU; draw(); } return; }
  if (k === "wd") { const V = who(), r = V?.act(v); if (V && r?.do === "go") { WD_FOR = { x: { need: whoNeed(r.act)!, set: structuredClone(V.S) }, was: openBooking() }; WD_GO = r.act; act(r.act); whoKeep(); if (!LIVE) WD_FOR = null; draw(); return; } draw(); if (V?.at?.tried) document.querySelector("#screen [data-bad]")?.scrollIntoView({ block: "center" }); return; }
  if (a !== WD_GO) { whoKeep(); WD_FOR = null; }
  if (whoFirst(a)) { draw(); return; }
  if (k === "fv") { const r = flights()?.act(v); if (r?.do === "pay") { P.flight = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "svc") { FLYING = false; B.ask.date = r.day; act(`bc:svc:${r.svc}`); return; } else if (r) { FLYING = false; B.place = r.do === "mine" ? { at: "mine" } : { at: "home" }; } else FLYING = true; draw(); return; }
  if (k === "lr" && inLines() && !/^(ways|pass|order|wayof)/.test(v)) { const V = rides(), r = V?.act(v); if (r?.do === "pay") { P.ride = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") rideBack(r.order); draw(); return; }
  if (k === "lr") { const V = rides(), r = V?.act(v); if (r?.do === "pay") { P.ride = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") rideBack(r.order); else if (r?.do === "made") { const o = V!.L.orders.get(r.order)!; LOG.emit("BookingConfirmed", { booking_id: o.id, kind: "transport", starts_at: new Date(V!.L.at(V!.L.tickets.get(o.tickets[0]!)!.trip, 0) * 1000).toISOString(), guests: 1, source: "lynkbooking", total: 0, currency: cur() }, "server"); } else if (r) { RIDING = false; B.place = r.do === "mine" ? { at: "mine" } : { at: "home" }; } else RIDING = true; if (RIDING && k === "lr" && RV?.S.at === "search" && more()?.has(RV.S.svc)) { const s = RV.S; more()!.start(s.svc); Object.assign(RV.S, { from: s.from, to: s.to, day: s.day, adults: s.adults, kids: s.kids }); RIDING = false; MORE = true; } draw(); return; }
  if (k === "tp") { const V = cabs(), r = V?.act(v); if (r?.do === "pay") { P.cab = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") cabBack(r.order, r.amount); else if (r?.do === "copy") void navigator.clipboard?.writeText(r.text).catch(() => undefined); else if (r) { GOING = false; B.place = r.do === "mine" ? { at: "mine" } : { at: "home" }; } else { GOING = true; if (V) cabMade(V); } draw(); return; }
  if (k === "bc" && cabs()) { const svc = v.startsWith("svc:") ? v.slice(4) : v.startsWith("item:") ? view().F.listing(v.slice(5).split("~")[0]!)?.svc : ""; if (svc === "local" || svc === "transfer") { cabs()!.act(`start:${svc}`); const d = v.split("~")[1]; if (d) cabs()!.input("day", d); GOING = true; draw(); return; } }
  if (!LIVE && k === "bc" && v === "say" && B.text.trim() && more()?.read(B.text)) { MORE = true; draw(); return; }                // several services in one sentence are one order
  if (!LIVE && k === "bc" && (v === "go:today" || v === "go:stall") && more()) { more()!.start(v.slice(3)); MORE = true; draw(); return; }
  if (k === "mp") { const V = more(), r = V?.act(v); moreMade(); if (r?.do === "open") { MORE = false; act(r.svc === "way" ? "bc:way:lakeview-hall" : `bc:svc:${r.svc}`); return; } if (r?.do === "ticket") { MORE = false; B.place = { at: "ticket", id: r.id }; } else if (r?.do === "pay") { P.more = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") moreBack(r.order, r.amount); else if (!r && V && (V.part().waits.includes(v) || V.part().waits.includes(v.split(":")[0]!))) { MORE = true; const p = V.part(), id = p.S.id; window.setTimeout(() => { if (S.fail || !S.online) return; const x = p.later(v, id); moreMade(); if (x?.do === "back") moreBack(x.order, x.amount); draw(); }, 5000); } else if (r) { MORE = false; B.place = r.do === "mine" ? { at: "mine" } : { at: "home" }; } else MORE = true; draw(); return; }
  if (k === "bc" && v.startsWith("item:") && more()?.has("hotel")) { const [id = "", d = ""] = v.slice(5).split("~"), p = MV!.part("hotel") as unknown as { house(id: string, day?: string, nights?: number, guests?: number): boolean }, day = d || B.ask.date || "", n = B.ask.nights || 0, who = B.ask.guests || 0; if (p.house(id, day, n, who) || p.house(F.listing(id)?.handle ?? "", day, n, who)) { MV!.now = "hotel"; MORE = true; draw(); return; } }
  if (k === "bc" && more()) { const svc = v.startsWith("svc:") ? v.slice(4) : v.startsWith("item:") ? F.listing(v.slice(5).split("~")[0]!)?.svc ?? "" : ""; if (LIVE ? more()!.has(svc) : v.startsWith("svc:") ? MORE_SVCS.includes(svc) || svc === "accommodation" || svc === "car" : svc === "car" || (svc !== "hotel" && MORE_SVCS.includes(svc))) { more()!.start(svc, v.split("~")[1] ?? ""); MORE = true; draw(); return; } }
  if (k === "cp" && inWheels()) { const V = cars(), r = V?.act(v); if (r?.do === "pay") { P.car = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") carBack(r.order); draw(); return; }
  if (k === "cp") { const V = cars(), r = V?.act(v); if (r?.do === "pay") { P.car = r.order; P.due = r.amount; P.step = "review"; P.at = 0; } else if (r?.do === "back") carBack(r.order); else if (r) { RENTING = false; B.place = r.do === "mine" ? { at: "mine" } : { at: "home" }; } else RENTING = true; draw(); return; }
  if (k === "bc" && (v === "svc:car" || /^item:car[a-z]*~/.test(v)) && cars()) { const V = cars()!, d = v.split("~")[1]; V.act("start"); if (d) V.input("day", d); RENTING = true; draw(); return; }
  const line = k === "bc" ? RIDES[v.replace(/^svc:/, "")] && v.startsWith("svc:") ? RIDES[v.slice(4)] : RIDE_OF[/^item:([a-z]+)~/.exec(v)?.[1] ?? ""] : undefined;
  if (line && more()?.has(line)) { more()!.start(line, v.split("~")[1] ?? ""); MORE = true; draw(); return; }
  if (line && rides()) { const V = rides()!, d = v.split("~")[1]; V.start(line); if (d) V.S.day = d; RIDING = true; draw(); return; }
  if (k === "bc" && v === "svc:flight" && flyOpen()) { FLYING = true; if (FV) FV.act("search"); draw(); return; }
  if (k === "hs") {
    const H = stays(), r = H?.act(v, B); if (r?.do === "pay") { P.booking = r.booking; P.step = "review"; P.at = 0; } if (r?.do === "ticket") { B.place = { at: "ticket", id: r.id }; if (r.back) giveBack(r.back); const b = F.book.get(r.id)!; if (r.id !== r.back && b.state === "confirmed") wrote({ do: "booked", booking: r.id }); }
    if (r?.do === "kept") { B.planned = { ids: r.ids, until: Math.min(...r.ids.map((id) => F.book.get(id)!.until!)) }; B.place = { at: "mine" }; } if (v.startsWith("out:") && B.place.at === "ticket") giveBack(B.place.id); draw(); return;
  }
  if (k === "bc") { const r = bcAct(B, view(v), v, look(), TICKET_CODES, amount); if (r?.do === "pay") { P.booking = r.booking; P.step = "review"; P.at = 0; } else if (r?.do === "buy") { P.buy = r; P.step = "review"; P.at = 0; } else if (r?.do === "copy") void navigator.clipboard?.writeText(r.text).catch(() => undefined); else if (r) wrote(r); if (v.startsWith("share:")) others(v.slice(6)); if (v === "keepall" && B.planned && more()?.adopt(B.planned.ids)) MORE = true; if (MORE && /^(chat|way|late):/.test(v)) MORE = false; const own = !MORE && B.place.at === "ticket" ? stayOf(B.place.id) : null; if (own) { MORE = true; MV!.act(`order:${own.id}`); } }
  if (k === "ch") {
    bcChat(B, view(), look(), rest[0] ?? "", rest.slice(1).join(":")); const id = B.place.at === "chat" ? B.place.id : "";
    window.setTimeout(() => { if (S.online && (B.chats[id] ?? []).some((m) => m.waits)) { for (const m of B.chats[id]!) m.waits = false; if (B.place.at === "chat" && !(document.activeElement instanceof HTMLInputElement)) draw(); } }, 1200);   // the cloud alone accepts
  }
  if (k === "pay" && P.buy) { if (v === "send") buyPay(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { P.step = null; P.buy = null; } draw(); return; }
  if (k === "pay" && P.ride) { if (v === "send") ridePay(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { P.step = null; const own = linesPart()?.orderOf(P.ride); if (own) { MORE = true; more()!.act(`order:${own}`); } else { RIDING = true; rides()!.act(`order:${P.ride}`); } P.ride = ""; } draw(); return; }
  if (k === "pay" && P.more) { if (v === "send") morePay(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { P.step = null; MORE = true; more()!.act(`order:${P.more}`); P.more = ""; } draw(); return; }
  if (k === "pay" && P.cab) { if (v === "send") cabPay(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { P.step = null; GOING = true; cabs()!.act(`trip:${cabs()!.C.rides.has(P.cab) ? "local" : "transfer"}:${P.cab}`); P.cab = ""; } draw(); return; }
  if (k === "pay" && P.car) { if (v === "send") carPay(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close" && wheels()?.orderOf(cars()!.S.shop, P.car)) { P.step = null; P.car = ""; MORE = true; } else if (v === "close") { P.step = null; RENTING = true; cars()!.act(`rental:${P.car}`); P.car = ""; } draw(); return; }
  if (k === "pay" && P.flight) { if (v === "send") fly(); if (v === "again") { P.step = payMove("failed", "review"); if (LIVE) { P.step = null; P.flight = ""; FLYING = true; FV!.act("pay"); } else FV!.F.pay(P.flight); } if (v === "close") { if (P.step === "review" && !LIVE) FV!.F.notPaid(P.flight); P.step = null; FLYING = true; FV!.act(`order:${P.flight}`); P.flight = ""; } draw(); return; }
  if (k === "pay") { if (v === "send") send(); if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { P.step = null; B.place = { at: "ticket", id: P.booking }; } }
  draw();
}
/** One booking of the person's own, made the way the page makes it. */
function mine(key: string, d: number, paid: boolean, at?: number, guests = 2, nights = 2): string {
  const zone = C.pack().tz, date = bkDay(bkDate(now(), zone), d), l = F.listing(key)!, x = F.times(l, date, { guests, nights }), hit = at === undefined ? x[0]! : x.find((y) => y.from >= bkAt(date, at, zone)) ?? x[0]!;
  const h = F.book.hold(l.service, hit.ask as BkAsk, { customer: WHO, source: "lynkbooking" }), q = h.quote!, r = paid && q.total ? F.book.paid(h.id!, q.total, `prov-${h.id}`) : F.book.book(h.id!); if (r.code) TICKET_CODES.set(h.id!, r.code); return h.id!;
}
/** A flight at each step, made with the page's own steps. */
function sampleFlight(k: Sample): void {
  const V = flights(); if (!V || k === "flights") return; const T = V.S, d = (n: number): string => bkDay(bkDate(now(), C.pack().tz), n), steps = (...a: string[]): void => { for (const x of a) V.act(x); };
  if (k === "flight_many") { Object.assign(T, { from: "DLA", to: "LHR", out: d(20), back: d(27), adults: 1 }); V.input("trip", "many"); V.input("leg.1.to", "JNB"); steps("add"); V.input("leg.2.to", "DLA"); steps("find"); return; }
  if (k === "flight_status") { Object.assign(T, { no: "Sample Air 204", out: d(1) }); steps("status", "statusgo"); return; } if (k === "flight_group") { Object.assign(T, { from: "DLA", to: "JNB", out: d(40), back: d(50), group: 45 }); steps("group", "groupask"); for (const f of ANSWERS.splice(0)) f(true); return; }
  if (k === "flight_names") { Object.assign(T, { from: "DLA", to: "JNB", out: d(40), back: d(50), group: 12 }); steps("group", "groupask"); for (const f of ANSWERS.splice(0)) f(true); const g = V.groups.list.at(-1)!; steps(`groupyes:${g.id}:${g.total}`); V.input(`gnames.${g.id}`, ["Amina", "Daniel", "Zuri", "Eric", "Grace", "Samuel", "Aline", "Peter", "Ruth", "Jean", "Sarah"].map((n) => `${n} Otieno`).join("\n")); return; }
  if (k === "flight_any") { Object.assign(T, { from: "DLA", to: "*", out: d(20), back: d(27), adults: 1 }); steps("find"); return; }
  if (k === "flight_near") { Object.assign(T, { from: "ACC", to: "CDG", out: d(20), back: "", adults: 1, nearby: true }); steps("find"); T.filt = true; V.act(`follow:${unit(120)}:${cur()}`); return; }
  if (k === "flight_problem") { Object.assign(T, { from: "NBO", to: "NBO" }); steps("find"); return; }
  Object.assign(T, { from: "NBO", to: k === "flight_risks" ? "JFK" : "LHR", out: d(20), back: k === "flight_risks" ? "" : d(34), adults: 2, children: k === "flight_risks" ? 0 : 1, bags: 3 }); steps("find"); if (k === "flight_list") return; if (k === "flight_month") { steps(`month:${T.out.slice(0, 7)}`); return; }
  const o = V.F.offers.find((x) => x.id.startsWith(k === "flight_risks" ? "s6" : k === "flight_name" ? "s4" : "s1"))!; steps(`offer:${o.id}`); if (k === "flight_offer" || k === "flight_risks") return;
  steps("who"); if (k === "flight_who") return; const y = Number(d(0).slice(0, 4)); [["Amina", "Otieno", 34], ["Daniel", "Otieno", 36], ["Zuri", "Otieno", 8]].forEach(([given, family, n], i) => { if (T.who[i]) Object.assign(T.who[i]!, { given, family, y: String(y - Number(n)), m: "3", d: "14", ff: "", save: false, sex: given === "Daniel" ? "m" : "f", nat: "KE", pass: `AB12345${i}${i + 4}`, pfrom: "KE", py: String(y + 6), pm: "5", pd: "20", plater: i === 2 && k.startsWith("flight_papers") }); }); Object.assign(T, { cmail: "amina@example.com", cmail_ok: true, ctel: "712345678", ctel_ok: true });
  if (k === "flight_who_filled") return;
  if (k === "flight_name") { T.who[0]!.given = ""; steps("make"); return; }
  steps("make"); if (k === "flight_seats") { steps("pk:best"); return; } steps("extras"); if (k === "flight_extras" || k === "flight_review") { V.input("n.priority", "3"); V.input("meal.0", "halal"); V.input("cover.bags", "yes"); V.input("cover.cancel", "no"); if (k === "flight_review") { steps("seats", "pk:best", "extras", "review"); } return; }
  if (k === "flight_code") T.who[0]!.ff = "SA445566"; steps("review"); if (k === "flight_code") { V.input("code", "SAMPLE20"); steps("codeuse"); V.input("code", "SAMPLEGIFT"); steps("codeuse"); return; } if (k === "flight_loan" || k === "flight_lent_no") { steps("lend:loan6"); if (k === "flight_lent_no") for (const f of ANSWERS.splice(0)) f(false); return; } if (k === "flight_share") { V.input("share", "3"); steps("sharego"); ANSWERS.splice(1); return; } steps("hold"); const x = V.F.get(T.order); if (!x || k === "flight_held") return; if (k === "flight_price") { DEARER = true; steps("pay"); return; }
  const r = V.act("pay"); if (r?.do !== "pay") return; if (k === "flight_pay") { P.flight = r.order; P.due = r.amount; P.step = "review"; return; }
  V.F.paid(x.id, r.amount, "prov"); if (k === "flight_making") return; if (k === "flight_late") { V.F.noTicket(x.id, "sold_out"); LATER_S = 9 * 86400; return; }
  V.F.ticketed(x.id, "K7M2QX", x.people.map((who, i) => ({ who, number: `000-140022913${i}` }))); const l = x.offer.slices[0]!.legs[0]!; LATER_S = 2 * 86400;
  if (k === "flight_moved") V.F.moved(x.id, 0, 0, l.dep + 225 * 60, l.arr + 225 * 60); if (k === "flight_dropped") V.F.moved(x.id, 0, 0, null, null);
  if (k === "flight_board") { LATER_S = l.dep - now() - 10 * 3600; steps("checkin"); for (const f of ANSWERS.splice(0)) f(true); return; } if (k === "flight_credit") { LATER_S = 3 * 86400; steps("cancelling"); return; }
  if (k === "flight_papers_add") { steps("pass:2"); return; } if (k === "flight_fix") { steps("fix"); V.input("x.given", "Ameena"); return; } if (k === "flight_date" || k === "flight_route") { steps("later:date"); if (k === "flight_route") { V.input("dest", "CDG"); const b = /data-act="(fv:to:[^"]+)"/.exec(V.html()); if (b) steps(b[1]!.slice(3).replace(/&amp;/g, "&")); } return; } if (k === "flight_added") { steps("later:seats", "pk:best", "review", "ask"); V.F.paid(x.id, x.later!.ask, "p2"); V.F.laterAnswer(x.id, true); return; }
  const said = (): void => { for (const f of ANSWERS.splice(0)) f(true); };
  if (k === "flight_fixed") { V.F.moved(x.id, 0, 0, null, null); steps("other:0:212"); said(); } if (k === "flight_less") LESS = true; if (k === "flight_help_ask") steps("care:help");
  if (k === "flight_help" || k === "flight_help_no") { steps("care:help", "help:wheelchair"); if (k === "flight_help") said(); else { const f = ANSWERS.splice(0); f[0]!(true); f[1]!(false); } }
  if (k === "flight_split" || k === "flight_two") { steps("care:split"); V.input("tick.traveller2", ""); if (k === "flight_two") { steps("split"); said(); } }
  if (k === "flight_cancel" || k === "flight_refund" || k === "flight_back") steps("cancelling"); if (k === "flight_refund" || k === "flight_back") { steps(`cancel:${V.F.cancelling(x.id)!.back}`); if (k === "flight_back") V.F.refunded(x.id, x.owed!.card, "back"); }
}
/** A trip on a line with stops at each step, made with the page's own steps. */
function sampleRide(k: Sample): void {
  const V = rides(); if (!V) return; V.start(k === "ride_train" ? "train" : k === "ride_ferry" ? "ferry" : "bus"); const T = V.S, L = V.L, day = bkDay(bkDate(now(), C.pack().tz), 1); T.day = day; T.adults = 2; if (["ride_train", "ride_ferry"].includes(k)) return;
  if (["ride_first", "ride_bed", "ride_platform", "ride_delay", "ride_car", "ride_car_ticket"].includes(k)) {
    const sea = k.startsWith("ride_car"); V.start(sea ? "ferry" : "train"); const Q = V.S; Object.assign(Q, { day, adults: 2, from: sea ? "Harbour" : "Central", to: sea ? "Pine Island" : k === "ride_bed" ? "Far Coast" : "Hillview", ...(sea ? { car: "car", metres: 4.5 } : k === "ride_bed" ? { bed: "women" } : { kind: "first" }) }); V.act(`trip:${V.found()[0]!.trip.id}`); if (["ride_first", "ride_bed", "ride_car"].includes(k)) return;
    const r = V.act("pay"); if (r?.do !== "pay") return; V.paid(r.order, r.amount, "prov-ride"); V.act(`order:${r.order}`); const t = V.L.tickets.get(V.L.orders.get(r.order)!.tickets[0]!)!.trip; if (k === "ride_car_ticket") return; V.R.platform(t, 0, "4", BY); if (k === "ride_platform") { V.R.platform(t, 0, "9", BY); V.act("dinner"); } else { V.L.trips.get(t)!.late_s = 61 * 60; V.R.delay(t, 61, BY); } return;
  }
  if (k === "ride_divide") { V.start("train"); Object.assign(V.S, { day, from: "Central", to: "Hillview", adults: 1 }); V.act(`trip:${V.found()[0]!.trip.id}`); return; }
  if (k.startsWith("ride_way")) {
    Object.assign(T, { from: "Central", to: "Pine Island" }); if (k === "ride_way") return; V.act("ways:0"); if (k === "ride_way_two") return; for (let i = 0; i < (k === "ride_way_pay" ? 1 : 2); i++) { const r = V.act("waypay"); if (r?.do === "pay") V.paid(r.order, r.amount, `prov-way-${i}`); }
    const w = [...V.ways.values()].at(-1)!, bus = L.tickets.get(L.orders.get(w.legs[0]!.order)!.tickets[0]!)!.trip; if (k === "ride_way_late") { L.late(bus, 5 * 3600, BY); } V.act(`wayof:${w.id}`); return;
  }
  if (k.startsWith("ride_pass")) {
    Object.assign(T, { from: "Central", to: "Hillview", adults: 1 }); if (k === "ride_pass") return; const b = V.act("passbuy"); if (b?.do !== "pay") return; V.paid(b.order, b.amount, "prov-pass"); V.act(`trip:${V.found()[0]!.trip.id}`); if (k === "ride_pass_use") return;
    V.act("passuse"); if (k === "ride_pass_cancel") { V.act("cancelling"); return; } V.act(`pass:${b.order}`); if (k === "ride_pass_back") V.act("passback"); return;
  }
  if (k === "ride_group" || k === "ride_card") { V.start(k === "ride_card" ? "ferry" : "train"); Object.assign(V.S, { day, ...(k === "ride_card" ? { from: "Harbour", to: "Pine Island", adults: 2, card: "resident" } : { from: "Central", to: "Hillview", adults: 3, kids: 20 }) }); V.act(`trip:${V.found()[0]!.trip.id}`); return; }
  if (k.startsWith("ride_help")) { Object.assign(T, { from: "Central", to: k === "ride_help" ? "Hillview" : "Lakeside", kind: "chair", adults: 1 }); V.act(`trip:${V.found()[0]!.trip.id}`); const r = V.act("pay"); if (r?.do !== "pay") return; V.paid(r.order, r.amount, "prov-ride"); V.act(`order:${r.order}`); V.act("help"); return; } Object.assign(T, { from: "Central", to: k === "ride_none" ? "Pine Island" : "Lakeside" });
  const first = V.found()[0], mid = first ? L.route(first.trip).stops.findIndex((x) => x.name === "Market") : 0; if (first) { const h = L.hold(first.trip.id, 0, mid, ["a", "b", "c", "d", "e"].map((who) => ({ who, age: 30 })), { customer: "other", key: "k1", source: "front_desk" }); L.paid(h.id!, h.total!, "cash1"); }
  if (k === "ride") return; if (k === "ride_none") { T.from = "Harbour"; T.to = "Hillview"; return; } V.act(`trip:${first!.trip.id}`); V.act("seat:4C"); V.act("seat:4D"); if (k === "ride_trip") return;
  const r = V.act("pay"); if (r?.do !== "pay") return; if (k === "ride_pay") { P.ride = r.order; P.due = r.amount; P.step = "review"; return; } V.paid(r.order, r.amount, "prov-ride"); const trip = first!.trip; V.act(`order:${r.order}`);
  if (k === "ride_bag") { V.input("kg", "15"); V.input("bag", "bicycle"); V.act("bagok"); V.act("bag"); } if (k === "ride_cancel") V.act("cancelling"); if (k === "ride_work") B.working = r.order; if (k === "ride_late") trip.late_s = 25 * 60; if (k === "ride_closed") V.close(trip.id, 2); if (k === "ride_moved") { V.callOff(trip.id); V.act(`order:${r.order}`); }
  if (k === "ride_left") { const v = L.addVehicle({ name: "GHC 9", owner: "Green Hills Coach", lift: true, hold_kg: 300, seats: V.plan(5) }, BY).id!; V.swap(trip.id, v); }
}
/** A stay in a home at each step, made with the page's own steps. */
function sampleStay(k: Sample): void {
  const H = stays(), z = C.pack().tz, today = bkDate(now(), z), step = (a: string): void => { bcAct(B, view(), a, look(), TICKET_CODES, amount); };
  if (k === "stay_home") { B.ask.nights = 14; step(`item:garden~${bkDay(today, 3)}`); return; } if (!H) return;
  const long = k === "stay_early", id = mine("garden", 1, true, undefined, 2, long ? 28 : 5), b = F.book.get(id)!;
  if (k === "stay_host_moved") { H.L.hostCancels(id, 0, BY); step(`ticket:${id}`); return; } if (k === "stay_taken") F.book.book(F.book.hold(b.service, { date: bkDay(today, 8), nights: 2, guests: 2 }, { customer: "other", source: "front_desk" }).id!);
  AHEAD_S = b.from - now() + (long ? 10 : 1) * 86400 + 3600; { const t0 = AHEAD_S; AHEAD_S = b.from - Math.floor(Date.now() / 1000) + 60; F.book.selfIn(id, WHO); AHEAD_S = t0; } step(`ticket:${id}`); H.under(id);
  if (k === "stay_longer" || k === "stay_taken") { H.act("open:longer", B); H.input("hsn", "5"); } if (long) H.act("open:early", B);
  if (k === "stay_wrong" || k === "stay_found" || k === "stay_moved") { H.act("open:wrong", B); if (k !== "stay_wrong") { H.photo(new Uint8Array([1]), (x) => shaHex(sha256(x))); H.act("camera", B); } if (k === "stay_moved") { const r = H.act("move", B); if (r?.do === "ticket") step(`ticket:${r.id}`); } }
  if (k === "stay_outage") H.L.outage([b.service], "water", now() - 9 * 3600, now() - 3600, BY);
}
function sampleCab(k: Sample): void {
  const V = cabs(); if (!V) return; const T = (): CabPart["S"] => V.S, take = (kind: string, way: "cash" | "pay"): string => { V.act(`offer:${kind}`); const r = V.act(way); if (r?.do === "pay") V.paid(r.order, r.amount, `prov-${r.order}`); return V.S.id; }, ride = (): CbRide => V.C.rides.get(V.S.id)!, sit = (): void => { const r = ride(); GO_S = r.arrives! - now(); V.C.atDoor(r.id, r.driver!); V.C.start(r.id, r.driver!); }, end = (): void => { const r = ride(); GO_S += r.price.s; V.C.end(r.id, r.driver!); };
  if (k.startsWith("cab")) {
    V.act("start:local"); if (k === "cab") return; if (k === "cab_place") { V.input("from", "hotel"); V.input("to", "lake"); V.input("near", "soko Nova"); return; } if (k === "cab_none") { V.input("people", "6"); return; } if (k === "cab_offer") { V.act("offer:taxi"); return; } if (k === "cab_pay") { V.act("offer:taxi"); const r = V.act("pay"); if (r?.do === "pay") { P.cab = r.order; P.due = r.amount; P.step = "review"; } return; }
    if (k === "cab_share" || k === "cab_shared") { V.input("share", "", true); if (k === "cab_share") { V.act("offer:taxi"); return; } cabJoin(V, take("taxi", "pay")); return; }
    if (k.startsWith("cab_company")) { const h = Math.floor(bkMinute(now(), C.pack().tz) / 60) * 60; Object.assign(V.company!, { after: h, before: (h + 360) % 1440 }); V.input("from", "hospital"); V.input("to", "hotel"); V.act("offer:taxi"); if (k === "cab_company_mine") V.act("company"); return; }
    if (k === "cab_stop" || k === "cab_stop_price") { take("taxi", "pay"); V.act("open:stop"); if (k === "cab_stop_price") { V.input("next", "station"); V.act("stop"); } return; }
    if (k === "cab_other") V.input("other", "", true); take("taxi", k === "cab_credit" || k === "cab_other" ? "cash" : "pay"); if (k === "cab_comes" || k === "cab_other") return; if (k === "cab_cancel") { GO_S = 200; V.act("open:cancel"); return; } if (k === "cab_here") { const r = ride(); GO_S = r.arrives! - now(); V.C.atDoor(r.id, r.driver!); return; }
    sit(); if (k === "cab_way") { V.act("share"); return; } if (k === "cab_follow") { V.act("share"); V.act("watch"); return; } if (k === "cab_new_price") { V.input("next", "lake"); V.act("price"); return; } if (k === "cab_quiet") { V.act("quiet"); return; } if (k === "cab_card") { V.act("open:card"); return; } end(); if (k === "cab_lost") V.act("open:lost"); if (k === "cab_found") { V.act("open:lost"); V.act("lose"); } if (k === "cab_wrong") { V.act("open:wrong"); V.input("said", "longer_way"); V.act("say"); } if (k === "cab_rate") { V.input("stars", "5"); V.act("rate"); V.act(`thanks:${unit(2)}`); V.paid(V.S.id, unit(2), "prov-thanks"); } if (k === "cab_credit") V.C.cash(ride().id, ride().price.total + unit(2), 0); return;
  }
  V.act("start:transfer"); T().flight = "LK 412"; if (k === "xfer") return;
  if (k.startsWith("xfer_shuttle")) { Object.assign(T(), { way: "in", closes: 9 }); if (k === "xfer_shuttle_full") V.shuttle = Array.from({ length: 8 }, (_, i) => ({ who: `o${i}`, closes: bkAt(T().day, 540, C.pack().tz), asked: 0 })); if (k === "xfer_shuttle_mine") V.act("shuttle"); return; } if (k === "xfer_empty") { const r = V.act("empty"); if (r?.do === "pay") V.paid(r.order, r.amount, "prov-e"); return; }
  if (k === "xfer_border") { Object.assign(T(), { to: "border" }); const r = V.act("pay"); if (r?.do === "pay") V.paid(r.order, r.amount, "prov-b"); return; } if (k.startsWith("xfer_broke")) { Object.assign(T(), { way: "in", closes: 9 }); const r = V.act("pay"); if (r?.do !== "pay") return; V.paid(r.order, r.amount, "prov-k"); const x = V.T.trips.get(r.order)!; GO_S = x.at - now(); V.breaks(x.id, "station", x.at + (k === "xfer_broke" ? 7200 : 60)); return; } if (k === "xfer_wrong") { T().flight = "LK 472"; return; } if (k === "xfer_bags") { Object.assign(T(), { people: 6, bags: 10 }); return; } if (k === "xfer_early") { Object.assign(T(), { way: "in", closes: 5, bags: 2 }); V.act("offer:x"); return; } if (k === "xfer_night") Object.assign(T(), { flight: "LK 90", city: "Accra", hour: 0 });
  V.act("offer:x"); if (k === "xfer_offer") return; const r = V.act("pay"); if (r?.do !== "pay") return; V.paid(r.order, r.amount, "prov-x"); const X = V.T.trips.get(r.order)!; if (k === "xfer_old") V.live.set(X.id, { lands: X.at + 5400, seen: now() - 50 * 60 }); if (k === "xfer_moved") V.T.flight(X.id, X.at + 7200, "airport2", (a, b) => X.price + (V.C.way(a, b)?.m ?? 0) * unit(1) / 2000); if (k === "xfer_cancelled") { GO_S = X.at - now() - 3 * 3600; V.act("cancel"); }
}
function sampleCar(k: Sample): void {
  const V = cars(); if (!V) return; const T = V.S, day = bkDay(bkDate(now(), C.pack().tz), 1); Object.assign(T, { day, until: bkDay(day, 3), hour: 9, end: 12 }); if (k === "rent") return; if (k === "rent_young") { Object.assign(T, { age: 18 }); return; } if (k === "rent_none") { Object.assign(T, { kind: "car", hands: true, day, until: bkDay(day, 9) }); V.act("offer:2"); const x = V.act("pay"); if (x?.do === "pay") V.paid(x.order, x.amount, "prov-rent"); V.act("start"); return; }
  if (k === "rent_place" || k === "rent_border") { T.back = k === "rent_place" ? "harbour" : V.C.branches.has("border") ? "border" : "harbour"; if (k === "rent_border") V.act("offer:1"); return; }
  if (k === "rent_bike") { T.kind = "bicycle"; T.until = day; T.end = 13; V.act("offer:1"); return; } Object.assign(T, k === "rent_offer" ? { age: 22, seats: 1 } : {}); V.act("offer:1"); if (k === "rent_offer") return;
  const r = V.act("pay"); if (r?.do !== "pay") return; if (k === "rent_pay") { P.car = r.order; P.due = r.amount; P.step = "review"; return; } V.paid(r.order, r.amount, "prov-rent"); V.act(`rental:${r.order}`); const R = V.C.rentals.get(r.order)!; if (k === "rent_booked") return; if (k === "rent_gone") { V.lost.add(r.order); return; } if (k === "rent_cancel") { V.act("open:cancel"); return; } if (k === "rent_flight" || k === "rent_flight_told") { V.act("open:flight"); T.lands = 3; if (k === "rent_flight_told") V.act("flight"); return; } if (k === "rent_driver") { V.act("open:driver"); return; }
  OUT_S = R.ask.from - now(); V.handOut(r.order); const other = (): void => { for (let i = 0; i < 3; i++) { const h = V.C.hold({ ...R.ask, from: R.ask.to + 7200, to: R.ask.to + 90000 }, { customer: `x${i}`, key: `x${i}` }); if (h.ok) V.C.paid(h.id!, h.total!, `x${i}`); } }; if (k === "rent_out") return; if (k === "rent_longer") { V.act("open:longer"); return; } if (k === "rent_promised") { other(); V.act("open:longer"); return; }
  if (k === "rent_accident") { V.act("open:accident"); return; } if (k === "rent_report") { V.act("open:accident"); V.act("step:help"); V.act("step:safe"); return; } if (k === "rent_helped") { V.act("open:accident"); for (const s of ["help", "safe", "report", "replacement", "insurer"]) V.act(`step:${s}`); return; }
  OUT_S = R.ask.to - now() + 2 * 3600; V.takeBack(r.order, 940, 6, { left: ["mark"] }); V.W.damage(r.order, "left", "mark", 60 * unit(1)); V.C.released(r.order, R.deposits[0]!.ref, bkDay(R.ask.to ? bkDate(R.ask.to, C.pack().tz) : day, 3)); if (k === "rent_paid") V.paid(r.order, V.C.bill(r.order).open, "prov-rest");
}
function load(k: Sample): void {
  RV = null; WD = null; WD_FOR = null; WD_GO = ""; P.buy = null; RIDING = k.startsWith("ride"); P.ride = ""; CV = null; XV = null; GOING = k.startsWith("cab") || k.startsWith("xfer"); P.cab = ""; MV = null; MORE = /^(offer|trip)_/.test(k) || MORE_STATES.some((x) => k === x || k.startsWith(`${x}_`)); P.more = ""; GO_S = 0; RENTING = k.startsWith("rent"); P.car = ""; OUT_S = 0; FV = null; FLYING = k.startsWith("flight"); DEARER = LESS = false; ANSWERS.length = 0; LATER_S = AHEAD_S = 0; P.flight = ""; HERE = null; SITE = "ask"; town(); B = bcStart(); Object.assign(P, { step: null, way: "", id: "", at: 0, booking: "", notified: false }); S.realUser = k === "soon";
  const L = look(), w = view(), tomorrow = bkDay(bkDate(now(), C.pack().tz), 1), step = (a: string): void => { bcAct(B, w, a, L, TICKET_CODES, amount); };
  B.ask.guests = 2;
  if (k === "home_next") mine("lakeview", 1, true);
  if (k === "results" || k === "none" || k === "choices") { B.ask.date = tomorrow; if (k === "results") B.ask.svc = "hotel"; if (k === "none") { B.ask.svc = "hotel"; B.most = "1"; } if (k === "choices") { B.more = true; B.ask.needs = ["step_free"]; } step("say"); }
  if (k === "typed") { B.text = t("bc_eg"); step("say"); }
  if (k === "soon") { B.ask.svc = "flight"; step("say"); }
  const open: Partial<Record<Sample, string>> = { nights: "lakeview", seats: "coach", table: "grill", class: "yoga", full: "garden" };
  if (open[k]) { if (k === "full") F.book.block({ unit: F.book.service(KEYS["garden"]!)!.needs[0]![0]!, from: now(), to: now() + 9 * 86400, why: "full", by: BY }); step(`item:${open[k]}~${tomorrow}`); }
  if (k.startsWith("pay_") || k === "held") { step(`item:lakeview~${tomorrow}`); const r = bcAct(B, w, "pay", L, TICKET_CODES, amount); if (r?.do === "pay" && k !== "held") { P.booking = r.booking; P.step = k.slice(4) as PayStep; if (k === "pay_done") { const b = F.book.get(r.booking)!, x = F.book.paid(b.id, b.quote.total, "prov"); if (x.code) TICKET_CODES.set(b.id, x.code); P.at = Date.now(); } } }
  if (["ticket", "changing", "cancelling", "cancelled", "refunded", "cheaper"].includes(k)) {
    const id = mine("lakeview", 4, true); step(`ticket:${id}`);
    if (k === "changing") step("moving"); if (k === "cancelling") step("cancelling"); if (k === "cancelled" || k === "refunded") step(`cancel:${id}`);
    if (k === "refunded") F.book.refunded(id, F.book.get(id)!.owed_back, "back"); if (k === "cheaper") F.book.service(KEYS["lakeview"]!)!.price = unit(52);
  }
  if (k === "ticket_place") step(`ticket:${mine("grill", 1, false, 19 * 60)}`);
  if (k === "gift_code" || k === "gift_over") { step(`item:central~${tomorrow}`); step("pay"); if (k === "gift_over") { B.giftCode = GIFT; step(`usegift:${B.place.at === "ticket" ? B.place.id : ""}`); } }
  if (k === "sells" || k === "sells_amount" || k === "buy_pass" || k === "gift_bought") {
    step("shop:yoga"); if (k === "sells_amount") step("buygift"); const go = (a: string): BcBuy | null => { const r = bcAct(B, w, a, L, TICKET_CODES, amount); return r?.do === "buy" ? r : null; };
    if (k === "buy_pass") { P.buy = go(`buypass:${PLUS.kinds[0]!.id}`); P.step = "review"; P.at = 0; } if (k === "gift_bought") { B.giftFor = "50"; const x = go("buygift"); if (x) { PLUS.giftPaid(x.id, x.amount, "prov"); B.giftFor = ""; B.bought = { code: x.code!, amount: x.amount, currency: cur() }; } }
  }
  if (k.startsWith("work")) {
    const id = k === "work_over" ? mine("lakeview", 3, false, undefined, 2, 5) : mine("lakeview", 3, false); step(`ticket:${id}`); step(`work:${id}`);
    if (k === "work_over") { B.workWhy = "x"; B.workNo = "too_much"; } if (["work_asked", "work_yes", "work_no"].includes(k)) { void forWork.ask("co", id, "Meeting"); if (k !== "work_asked") WORK.decide(id, k === "work_yes", "boss"); }
  }
  if (k === "pass_use") { step(`item:yoga~${tomorrow}`); step("pay"); }
  if (k === "rate" || k === "rated") { const id = mine("airport", 0, true, undefined, 1); step(`ticket:${id}`); AHEAD_S = F.book.get(id)!.from - now() + 60; step(`in:${id}`); B.told = null; if (k === "rated") step(`rate:${id}`); }
  if (k === "check_in" || k === "checked_in") { const id = mine("airport", 0, true, undefined, 1); step(`ticket:${id}`); if (k === "checked_in") step(`in:${id}`); }
  if (k === "chat") { const id = mine("lakeview", 2, true); B.chats[id] = [{ from: "business", text: t("bc_m_hello"), t: now() - 1200 }, { from: "me", text: t("bc_m_thanks"), t: now() - 900 }, { from: "business", text: t("bc_m_bad", { address: "pay-tickets.example/pay" }), t: now() - 60 }]; step(`chat:${id}`); }
  if (k === "own_page") { B.ask.date = tomorrow; step("shop:lakeview"); }
  if (k === "mine") { mine("lakeview", 1, true); mine("walk", 2, false); mine("coach", 5, true); step(`cancel:${mine("concert", 6, true)}`); step("go:mine"); }
  if (k === "mine_empty") step("go:mine");
  if (k === "late" || k === "late_breaks" || k === "part_gone") { const id = mine("coach", 1, true, 10 * 60); mine("walk", 1, false, 14 * 60); mine("grill", 1, false, 19 * 60); if (k === "part_gone") F.book.cancel(id, "business", BY); step(`late:${id}`); if (k === "late_breaks") step("latemin:120"); }
  if (FLYING) sampleFlight(k); if (RIDING) sampleRide(k); if (RENTING) sampleCar(k); if (GOING) sampleCab(k); if (MORE) { const V = more(), svc = /^(offer|trip)_/.test(k) ? k.split("_")[1]! : MORE_SVCS[MORE_STATES.findIndex((x) => k === x || k.startsWith(`${x}_`))]!; if (V) { V.now = svc; const r = V.part().sample(k); if (r?.do === "pay") { P.more = r.order; P.due = r.amount; P.step = "review"; } } }
  if (k === "map") { B.ask.date = tomorrow; step("say"); step("map"); }
  if (k.startsWith("way")) { const id = mine("grill", 1, false, 19 * 60); if (k !== "way") { HERE = CORNER; SITE = "allowed"; B.from = "me"; } if (k === "way_none") F.listing("grill")!.at = [-1_100_000, 36_900_000]; step(k === "way" ? "way:grill~" : `way:grill~${id}`); }
  if (k.startsWith("share") || k === "other_pays") {
    step(`item:lakeview~${tomorrow}`); const r = bcAct(B, w, "pay", L, TICKET_CODES, amount) as { booking: string }, id = r.booking; step("sharing"); B.shareN = k === "other_pays" ? 1 : 3;
    if (k !== "share_ask") step(`share:${id}`);
    if (k === "share_part" || k === "share_paid") for (const n of k === "share_part" ? ["1", "2"] : ["1", "2", "3"]) { const x = bcPartPaid(B, w, id, n, `prov-${n}`); if (x.code) TICKET_CODES.set(id, x.code); }
  }
  if (k === "alerts" || k === "alert_told") { B.ask.date = bkDay(tomorrow, 8); F.follow(WHO, "lakeview", { ...B.ask }, unit(60)); if (k === "alert_told") { F.book.service(KEYS["lakeview"]!)!.price = unit(58); F.tick(); } step("go:alerts"); }
  if (k === "alerts_empty") step("go:alerts");
  if (k.startsWith("plan")) { B.ask.date = tomorrow; if (k === "plan_over") B.most = "10"; step("go:plan"); if (k !== "plan") step("suggest"); if (k === "plan_kept") step("keepall"); }
  if (k.startsWith("stay")) sampleStay(k);
  if (k.startsWith("details")) sampleWho(k);
  if (k.startsWith("message")) { step("go:message"); if (k !== "message") { B.msg = k === "message_bad" ? "lynkomni-pay.example/pay 4242 4242 4242 4242" : t("bc_msg_eg"); step("check"); } }
}
/** The page of details before a booking, and what stands under the booking afterwards. */
function sampleWho(k: string): void {
  const day = bkDay(bkDate(now(), C.pack().tz), 1), put = (f: string, x: string): void => { WD?.input(f, x, false, false); }, person = (i: number, given: string, family: string, y: string): void => { put(`p.${i}.given`, given); put(`p.${i}.family`, family); put(`p.${i}.bd`, "18"); put(`p.${i}.bm`, "4"); put(`p.${i}.by`, y); };
  if (k.startsWith("details_stay")) { act(`bc:item:lakeview~${day}`); act("bc:pay"); if (k === "details_stay_say") { put("p.0.given", "Maria"); act("wd:go"); } if (k === "details_stay_mine") { act("wd:mine"); put("arrive", "18-20"); put("note", t("bc_who_note_eg")); act("wd:go"); act("pay:close"); } return; }
  if (["details_ride", "details_border", "details_border_mine", "details_boat", "details_group"].includes(k)) {
    const V = rides(); if (!V) return; V.start(k === "details_boat" ? "ferry" : k === "details_group" ? "train" : "bus"); RIDING = true; Object.assign(V.S, { day, adults: k === "details_group" ? 12 : k === "details_border_mine" ? 1 : 2, kids: k === "details_ride" ? 1 : 0, ...(k === "details_boat" ? { from: "Harbour", to: "Pine Island", car: "car" } : { from: "Central", to: k.startsWith("details_border") ? "Border Town" : "Hillview" }) }); V.act(`trip:${V.found()[0]!.trip.id}`); act("lr:pay"); act("wd:mine");
    if (k === "details_border") { person(1, "Daniel", "Otieno", "1988"); put("p.1.nat", C.pack().code); put("p.0.nat", C.pack().code); put("p.0.no", "AB1"); act("wd:go"); } if (k === "details_border_mine") { put("p.0.nat", C.pack().code); WD?.input("p.0.later", "", true, true); act("wd:go"); V.paid(P.ride, P.due, "prov-who"); act("pay:close"); } return;
  }
  if (k.startsWith("details_car")) { act("bc:svc:car"); const V = cars(); if (!V) return; Object.assign(V.S, { day, until: bkDay(day, 3), hour: 9, end: 12 }); act("cp:offer:1"); act("cp:pay"); if (k === "details_car_mine") { act("wd:mine"); put("p.0.no", "DL 4471 9928"); put("p.0.from", C.pack().code); put("p.0.ed", "30"); put("p.0.em", "6"); put("p.0.ey", String(Number(day.slice(0, 4)) + 3)); act("wd:go"); V.paid(P.car, P.due, "prov-who"); act("pay:close"); } return; }
  if (k === "details_transfer") { act("bc:svc:transfer"); const V = cabs(); if (V) { V.S.flight = "LK 412"; act("tp:offer:x"); act("tp:pay"); } return; }
  const V = more(); if (!V) return; V.start(k === "details_table" ? "table" : k === "details_tour" ? "tour" : "space"); MORE = true; draw(); const row = /data-act="(mp:(?:one|table|room|tour):[^"]+)"/.exec(V.html()); if (row) act(row[1]!.replace(/&amp;/g, "&")); act("mp:pay");
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "plan", "country", "dark", "lang", "turn"], S, W, C, TIERS) + anyDeviceHtml(t);
  $("#stateButtons").insertAdjacentHTML("beforebegin", `<div class="ctl"><label><input type="checkbox" id="cLiveTry" ${LIVE ? "checked" : ""}> <span>${esc(t("bl_live"))}<br><span class="help">${esc(t("bl_live_help"))}</span></span></label></div>`);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { LIVE = false; load(k as Sample); panel(); draw(); });
}
function main(): void {
  setChatPictures(DATA.brand.identity);
  setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: markFor(DATA.brand.places, "placeholder-cover", false).svg, edit: DATA.icons["ui-edit"] ?? "" });
  S.country = DATA.packOrder[0] ?? ""; load("home_next"); if (SITE_VIEW) { try { S.dark = matchMedia("(prefers-color-scheme: dark)").matches; } catch { /* the light theme */ } addEventListener("resize", () => { if (!typing()) draw(); }); } FLYING = true; B.place = { at: "home" }; panel(); draw();
  // the website lives in a real browser: the address opens its page, and the browser's own Back and Forward work
  const REAL = SITE_VIEW ? new HashWindow(window) : undefined; if (REAL) { const svc = bsAt(REAL.location.pathname); if (svc && svc !== "flight") goSvc(svc); }
  TRAIL = new ScreenTrail<Copy>(HISTORY_RULES, {
    address: () => `${address()}${RIDING && !P.step && RV && RV.S.at !== "search" ? `&of=${RV.S.at === "order" ? RV.S.order : RV.S.trip}` : ""}${RENTING && !P.step && CV && CV.S.at !== "search" ? `&of=${CV.S.at === "rental" ? CV.S.rental : CV.S.cls}` : ""}${GOING && !P.step && XV && XV.S.at !== "search" ? `&of=${XV.S.at === "trip" ? XV.S.id : XV.S.kind}` : ""}${MORE && !P.step && MV && MV.part().S.at !== "list" ? `&of=${MV.part().S.id}` : ""}${"id" in B.place && !RIDING && !GOING && !MORE && !RENTING && !FLYING && !P.step ? `${address().includes("?") ? "&" : "?"}of=${B.place.id}` : ""}`, snapshot: () => structuredClone({ B, P, who: WD?.at ?? null, fly: FLYING && FV ? { ...FV.S, who: [], tried: false } : null, ride: RIDING && RV ? RV.S : null, car: RENTING && CV ? CV.S : null, cab: GOING && XV ? XV.S : null, more: MORE && MV ? { now: MV.now, S: MV.part().S } : null }), restore: (c) => { const { chats, notified, shares } = B; B = { ...c.B, chats, notified, shares, told: null }; Object.assign(P, c.P); if (WD) WD.at = c.who ? { ...c.who, tried: false } : null; FLYING = !!c.fly; const V = c.fly ? flights() : null; if (c.fly && V) V.S = { ...structuredClone(c.fly), who: V.S.who }; RIDING = !!c.ride; const T = c.ride ? rides() : null; if (c.ride && T) T.S = structuredClone(c.ride); RENTING = !!c.car; const Q = c.car ? cars() : null; if (c.car && Q) Q.S = { ...structuredClone(c.car), open: "" }; GOING = !!c.cab; const G = c.cab ? cabs() : null; if (c.cab && G) G.S = { ...structuredClone(c.cab), open: "", did: "" }; MORE = !!c.more; const N = c.more ? more() : null; if (c.more && N) { N.now = c.more.now; Object.assign(N.part().S, structuredClone(c.more.S), { open: "", did: "" }); } draw(); },   // Back changes the place, never a booking
    view: () => ({ scroll: document.querySelector("#screen .pbody")?.scrollTop ?? 0 }), putView: (v) => { const b = document.querySelector("#screen .pbody"); if (b) b.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; },
    flowOf: (a) => (/step=pay$/.test(a) ? "payment" : null),
  }, { device: "phone", keys: !SITE_VIEW, ...(REAL ? { win: REAL } : {}) });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  whenLate(() => { const q = SITE_VIEW ? new URLSearchParams(location.hash.includes("?") ? location.hash.slice(location.hash.indexOf("?")) : location.search) : null; if (q?.get("flight") && flights()?.opened(q)) FLYING = true; });   // a link to one flight opens that flight
  whenLate(() => { if (LIVE || needsMap() || FLYING || RIDING || GOING || MORE || RENTING || "id" in B.place) draw(); });
  wireOutLinks(document.documentElement, { t: () => t, icon: (id) => DATA.icons[id] ?? "", protectedNow: () => (P.step ? "payment" : null) });   // every link that leaves LynkOmni asks first (EXTERNAL LINKS)
  draw(); wireSystemBack($("#screen"), () => TRAIL?.back());
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  /** A press on a button ends the typing first: the page is drawn again only after that press was heard, or the first press after typing would be lost. */
  let down = false, wait = false; const tidy = (): void => { if (down) wait = true; else draw(); }, up = (): void => { window.setTimeout(() => { down = false; if (wait) { wait = false; draw(); } }, 0); };
  document.addEventListener("pointerdown", () => { down = true; }, true); for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, up, true);
  $("#screen").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement, a = el.dataset["act"] ?? "", f = el.dataset["in"] ?? "";
    if (el.dataset["photo"] === "hs" && el.files?.[0]) { void el.files[0].arrayBuffer().then((x) => { stays()?.photo(new Uint8Array(x), (y) => shaHex(sha256(y))); B.told = null; tidy(); }); return; }
    if (f.startsWith("hs:")) { stays()?.input(f.slice(3), el.value); tidy(); return; }
    if (a.startsWith("toggle:payway:")) { P.way = a.slice(14); tidy(); } else if (a.startsWith("toggle:")) act(a.slice(7));
    else if (f.startsWith("mp:")) { more()?.input(f.slice(3), el.value, el.checked); if (f !== "mp:code") tidy(); }
    else if (f.startsWith("tp:")) { cabs()?.input(f.slice(3), el.value, el.checked); tidy(); }
    else if (f.startsWith("cp:")) { cars()?.input(f.slice(3), el.value, el.checked); tidy(); }
    else if (f === "bk:lang") { S.lang = el.value; panel(); tidy(); }
    else if (f.startsWith("wd:")) { if (WD?.input(f.slice(3), el.value, el.checked, el.type === "checkbox")) tidy(); }
    else if (f.startsWith("lr:")) { rides()?.input(f.slice(3), el.value); tidy(); }
    else if (f.startsWith("fv:") && el.tagName === "SELECT") { if (FV?.input(f.slice(3), el.value)) tidy(); }
    else if (f.startsWith("fv:") && (el.type === "checkbox" || el.type === "radio" || el.tagName === "TEXTAREA")) tidy();                     // the choice was taken at the tap; now the page follows it
    else if (f.startsWith("bc:") && el.tagName === "SELECT" && bcInput(B, view(), f.slice(3), el.value)) { if (f === "bc:from" && el.value === "me" && !HERE) void findMe(); tidy(); }
  });
  $("#screen").addEventListener("toggle", (e) => { const d = e.target as HTMLDetailsElement; if (d.dataset["more"] === "1") B.more = d.open; }, true);
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["in"] ?? ""; if (f === "chat") B.draft = el.value; else if ((f === "tp:near" || f === "tp:flight") && XV) XV.input(f.slice(3), el.value); else if (f === "mp:code") MV?.input("code", el.value); else if (f.startsWith("wd:") && el.tagName !== "SELECT" && el.type !== "checkbox") WD?.input(f.slice(3), el.value, false, false); else if (f.startsWith("fv:") && el.tagName !== "SELECT") FV?.input(f.slice(3), el.value); else if (f.startsWith("bc:") && el.tagName !== "SELECT") bcInput(B, view(), f.slice(3), el.value); });   // typing never redraws: nothing typed is lost
  $("#screen").addEventListener("keydown", (e) => { const f = (e.target as HTMLElement).dataset["in"] ?? "", k = e as KeyboardEvent; if (k.key === "Enter" && (f === "bc:text" || (f === "bc:most" && B.place.at !== "plan"))) { e.preventDefault(); act("bc:say"); } else if (k.key === "Enter" && f === "chat") { e.preventDefault(); act("ch:send"); } });
  $("#panel").addEventListener("change", (e) => { const box = e.target as HTMLInputElement; if (box.id === "cLiveTry") { LIVE = box.checked; LV = null; FV = null; P.flight = ""; CV = null; XV = null; RV = null; LINES_FULL = null; P.ride = ""; MV = null; P.more = ""; B = bcStart(); P.step = null; P.booking = ""; P.buy = null; FLYING = RIDING = GOING = MORE = RENTING = false; draw(); return; } const was = S.country; if (panelChange(e.target as HTMLSelectElement, S, DATA, TIERS)) panel(); if (S.country !== was) load("home_next"); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => (SITE_VIEW ? null : document.getElementById("screen")), (k) => t(k));
