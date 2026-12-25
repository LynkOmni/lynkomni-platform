/** LynkBooking on a person's own phone (build section 8; BOOKING UPDATE, master blueprint 64): find something free, see the full price
 *  first, book it, and keep the ticket, which works with no internet. The pages are ts/src/bookpage.ts on ts/src/bookfind.ts and each
 *  business's own LiveBooking; the payment is the one shared pay focus frame (ts/src/personframe.ts payHtml) and counts only on the
 *  provider's answer, which the cloud writes. The sandbox provider here answers after a moment. No event carries a name or a code. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, plain, randomBelow, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { avatarHtml, setBrandPlaceholders } from "../../../ts/src/brandview.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import { chatToEnd, setChatPictures } from "../../../ts/src/chatview.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";
import { BookHouse } from "../../../ts/src/bookhouse.js";
import { bkAt, bkDate, bkDay } from "../../../ts/src/booklive.js";
import { BookFind } from "../../../ts/src/bookfind.js";
import type { BfHost } from "../../../ts/src/bookfind.js";
import { BookPage, bcAddress, bcStart, bcWord } from "../../../ts/src/bookpage.js";
import type { BcState } from "../../../ts/src/bookpage.js";
import { ScreenTrail, wireBrowserBar, wireSystemBack } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { focusHeadHtml, payHtml } from "../../../ts/src/personframe.js";
import { payMove } from "../../../ts/src/personscan.js";
import type { PayStep } from "../../../ts/src/personscan.js";
import { paymentOptions } from "../../../ts/src/payments.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const SAMPLES = ["home", "nothing_found", "times", "check", "pay_review", "pay_waiting", "pay_done", "pay_failed", "hold_over", "ticket", "check_in", "checked_in", "cancel", "move", "mine", "mine_empty", "chat", "follow"] as const;
type Sample = (typeof SAMPLES)[number];
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
const P = { step: null as PayStep | null, way: "", ref: "", at: 0, notified: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const SIGNS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const ticketCode = (): string => Array.from({ length: 8 }, () => SIGNS[randomBelow(SIGNS.length)]).join("");
const digest = (x: string): string => shaHex(sha256(shaUtf8(x.trim().toUpperCase())));

// ---- the sample town: three businesses, each with its own books. The sample day opens at 13:50 of their own clock and runs on.
let BORN = Date.now(), NOON = 0;
const now = (): number => NOON + Math.floor((Date.now() - BORN) / 1000);
const OWNER = [{ id: "o1", role: "owner" }];
const decimals = (cur: string): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** Typed money: digits in any of the page's scripts, one decimal mark, whole smallest units; null for anything else. */
function parse(text: string): number | null {
  const x = text.trim().replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0)!; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0)! - z < 9) z--; return String(d.codePointAt(0)! - z); }).replace(/[٫,]/g, "."), n = decimals(C.pack().currency);
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(x); if (!m || (m[2]?.length ?? 0) > n) return null;
  return Number(m[1]! + (m[2] ?? "").padEnd(n, "0"));
}
const num = (n: number, d = 0): string => new Intl.NumberFormat(W.htmlLang(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const day = (d: string): string => plain(new Intl.DateTimeFormat(W.htmlLang(), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`)));
let B: BookPage;
function town(): BfHost[] {
  const zone = C.pack().tz, cur = C.pack().currency, doors = { code: ticketCode, digest }; BORN = Date.now(); NOON = bkAt(bkDate(Math.floor(BORN / 1000), zone), 830, zone);
  const make = (sample: boolean): BookHouse => new BookHouse(now, zone, cur, doors, OWNER, () => undefined, sample);
  const blue = make(true), eat = make(false), rooms = make(false), by = "o1", open = (from: number, to: number): [number, number][][] => Array.from({ length: 7 }, () => [[from, to]]);
  const tables = [2, 4, 6].map((n) => eat.B.addUnit({ place: eat.place, name: String(n), kind: "table", fits: n, hours: open(1080, 1320), by }).id!);
  eat.B.addService({ place: eat.place, name: "bo_k_table", way: "table", kind: "table", price: 0, currency: cur, minutes: 90, step: 30, needs: [tables], by });
  const r = [1, 2].map((n) => rooms.B.addUnit({ place: rooms.place, name: String(n), kind: "room", fits: 3, by }).id!);
  rooms.B.addService({ place: rooms.place, name: "bo_k_stay", way: "nights", kind: "stay", price: 3800, currency: cur, needs: [r], no_show_bp: 10000, by });
  const h = (id: string, name: string, metres: number, sum: number, reviews: number, house: BookHouse, access: BfHost["access"]): BfHost => ({ id, name: t(name), handle: id, checked: true, metres, stars_sum: sum, reviews, access, house });
  return [h("mamas.kitchen", "sample_shop", 900, 92, 20, blue, ["step_free", "toilet"]), h("corner.shop", "hint_shop", 300, 48, 10, eat, ["step_free"]), h("lake.rooms", "bc_sample_rooms", 5200, 0, 0, rooms, ["quiet"])];
}
const look = () => ({ t, esc, icon: (id: string) => icon(id), money: (n: number, c: string) => C.money(n, c), clock: (s: number) => C.clock(s * 1000), day, num, online: S.online, ready: ready(), parse, reg: CHAT, logo: (h: BfHost) => avatarHtml({ name: h.name, shape: "square", size: "s" }),
  chat: { t, icon, chip, clock: (at: number) => C.clock(at), ...(matchMedia("(prefers-reduced-motion: reduce)").matches ? { reducedMotion: true } : {}) } });
setChatPictures(DATA.brand.identity);
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: markFor(DATA.brand.places, "placeholder-cover", false).svg, edit: DATA.icons["ui-edit"] ?? "" });
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);
const ways = () => paymentOptions(C.pack(), C.pack().sample).map((m) => ({ id: m.id, label: m.label, icon: m.icon }));
const address = (): string => (P.step ? bcAddress(B.s, B.f).replace("step=check", "step=pay") : bcAddress(B.s, B.f));

/** Asks the provider (the sandbox here): only its answer makes the booking paid, wherever the person has gone meanwhile. */
function send(): void {
  const s = B.s, hold = s.hold, b = B.bk({ host: s.host, id: hold }); if (P.step !== "review" || !S.online || b?.state !== "held") return;
  P.step = payMove("review", "waiting"); const ref = P.ref = `prov-${ticketCode()}`; draw();
  window.setTimeout(() => {
    if (P.ref !== ref) return;
    const ok = !S.fail, booked = ok && B.paid(ref); P.step = ok && !booked ? null : payMove("waiting", ok ? "done" : "failed"); P.at = Date.now();
    if (booked) { LOG.emit("BookingPaid", { booking_id: hold, amount: b.quote.total, currency: b.quote.currency }, "server"); LOG.emit("BookingConfirmed", { booking_id: hold }, "server"); }
    draw();
  }, 1200);
}
function body(): string {
  if (!P.step) return B.draw();
  const s = B.s, id = P.step === "done" ? s.id : s.hold, b = B.bk({ host: s.host, id }), h = B.f.host(s.host); if (!b || !h || P.step === "review" && b.state !== "held") return B.draw();
  if (!ready()) return P.notified ? noticeHtml(t, { level: "success", text: t("done") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:pay" } });
  if (P.step === "waiting" && b.state === "confirmed") P.step = "done";   // the answer came while the person was elsewhere
  const pl = { t, icon, lang: W.htmlLang() }, list = ways(), sv = h.house.B.service(b.service)!;
  return (P.step === "review" ? focusHeadHtml(pl, { chip: "", act: "pay:close", cancel: true }) : "") + payHtml(pl, { step: P.step, name: h.name, handle: h.handle, what: `${bcWord(t, sv.name)} · ${B.when(b.from)}`, amount: C.money(b.quote.total, b.quote.currency), ways: list, way: P.way || list[0]?.id || "", online: S.online, ...(P.at ? { when: C.clock(P.at) } : {}) });
}
const nav = (["back", "forward"] as const).map((k) => `<button type="button" class="navb ${k === "back" ? "bk" : "fwd"}" id="${k === "back" ? "hBack" : "hFwd"}" data-hist="${k}"`);
function page(): string {
  return `<div class="urlbar">${nav[0]} aria-label="${esc(t("key_back"))}">${icon("ui-arrow-left")}</button>${nav[1]} aria-label="${esc(t("key_forward"))}">${icon("ui-arrow-left")}</button>${icon("ui-lock")}<span class="u">${esc(address())}</span></div><div class="pbody"><div>${brandMark(DATA.brand.places, "web-header", S.dark, "plogo", 96)}</div>
    <div class="pwait" data-wait-area data-shape="cards">${body()}</div>${appShortFooter(C)}</div>`;
}
type Copy = { s: BcState; P: typeof P };
let TRAIL: ScreenTrail<Copy> | null = null, BAR: (() => void) | null = null, shown = "";
function draw(): void {
  const el = $("#screen"), was = el.querySelector(".pbody")?.scrollTop ?? 0; el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = address(), out = document.getElementById("address"); if (out) out.textContent = a;
  if (a === shown) { const b = el.querySelector(".pbody"); if (b) b.scrollTop = was; }   // the same place keeps its scroll
  shown = a; wireNotices(el); if (B.s.at === "chat") chatToEnd(el);
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
  TRAIL?.seen(); BAR?.();
}
/** What the person did, for the log: never a name or a code. */
function tell(was: string, hold: string): void {
  const s = B.s, b = B.bk(); if (hold && !s.hold && s.id === hold && b?.state === "confirmed" && !P.step) LOG.emit("BookingConfirmed", { booking_id: hold }, "server");
  if (b && was === "confirmed" && b.state === "checked_in") LOG.emit("BookingCheckedIn", { booking_id: b.id }, "server");
  if (b && was === "confirmed" && b.state === "cancelled") LOG.emit("BookingCancelled", { booking_id: b.id }, "server");
}
function act(a: string): void {
  const [k = "", ...rest] = a.split(":"), v = rest.join(":");
  if (k === "notify") P.notified = true;
  if (k === "pay") { if (v === "send") { send(); return; } if (v === "again") P.step = payMove("failed", "review"); if (v === "close") { P.step = null; P.at = 0; } }
  if (k === "ch") {
    const chat = `${B.s.host}:${B.s.id}`; B.chat(rest[0] ?? "", rest.slice(1).join(":"));
    window.setTimeout(() => { if (S.online && (B.s.chats[chat] ?? []).some((m) => m.waits)) { for (const m of B.s.chats[chat]!) m.waits = false; if (B.s.at === "chat" && !(document.activeElement instanceof HTMLInputElement)) draw(); } }, 1200);   // the cloud alone accepts
  }
  if (k === "bc") {
    const word = v.split(":")[0]!, was = B.bk()?.state ?? "", hold = B.s.hold;
    if (!S.online && ["take", "place", "in", "moved", "following"].includes(word) || !S.online && v === "cancel:yes") B.s.said = { level: "info", text: t("pn_needs_net") };
    else { if (B.act(v) === "pay") { P.step = "review"; P.at = 0; P.notified = false; } tell(was, hold); }
  }
  draw();
}
/** A labelled sample of one step: every booking is made through the real engine. */
function load(k: Sample): void {
  const f = new BookFind(town(), C.pack().currency); B = new BookPage(bcStart(f.hosts[0]!.house.today()), f, look, now); Object.assign(P, { step: null, way: "", ref: "", at: 0, notified: false });
  const s = B.s, blue = f.hosts[0]!, id = (n: string, h = blue): string => h.house.B.services.find((x) => x.name === n && x.place === h.house.place)!.id;
  const open = (n: string, h = blue): void => { B.act(`open:${h.id}:${id(n, h)}`); const l = f.times(h, id(n, h), s.ask); s.key = l[0]?.key ?? ""; };
  const book = (n: string, h = blue): void => { open(n, h); B.act("take"); s.name = "Aline"; if (B.bk({ host: s.host, id: s.hold })?.quote.total) B.paid(`prov-${ticketCode()}`); else B.act("place"); s.said = null; };
  if (k === "nothing_found") { s.ask.kind = "event"; s.ask.day = bkDay(s.ask.day, 40); }
  if (k === "times") open("bo_k_stay");
  if (["check", "hold_over"].includes(k) || k.startsWith("pay_")) { open("bo_k_event"); B.act("take"); if (k !== "check") s.name = "Aline"; }
  if (k === "hold_over") { const b = B.bk({ host: s.host, id: s.hold }); if (b) b.until = now(); }
  if (k === "pay_done") { B.paid("prov-sample"); P.at = Date.now(); } if (k.startsWith("pay_")) P.step = k.slice(4) as PayStep;
  if (["ticket", "cancel", "chat"].includes(k)) book("bo_k_event");
  if (k === "check_in" || k === "checked_in") { book("bo_k_stay"); if (k === "checked_in") B.act("in"); }
  if (k === "cancel") B.act("cancel:ask"); if (k === "move") { book("bo_k_table", f.hosts[1]); B.act("move"); }
  if (k === "mine") { book("bo_k_event"); book("bo_k_table", f.hosts[1]); open("bo_k_stay", f.hosts[2]); s.below = num(20); B.act("follow"); s.below = "20"; B.act("following"); s.said = null; B.act("mine"); }
  if (k === "mine_empty") B.act("mine"); if (k === "follow") { open("bo_k_stay", f.hosts[2]); B.act("follow"); }
  if (k === "chat") { s.chats[`${s.host}:${s.id}`] = [{ from: "business", text: t("bc_m_hello"), t: now() - 1200 }, { from: "me", text: t("bc_m_thanks"), t: now() - 900 }, { from: "business", text: t("bc_m_bad", { address: "pay-tickets.example" }), t: now() - 60 }]; B.act("chat"); }
  s.said = null;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  load("home"); panel(); draw();
  TRAIL = new ScreenTrail<Copy>(HISTORY_RULES, {
    address, snapshot: () => structuredClone({ s: B.s, P }), restore: (c) => { const { mine, chats } = B.s; Object.assign(B.s, c.s, { mine, chats, said: null, sure: false }); Object.assign(P, c.P); draw(); },   // Back changes the place, never what is booked
    view: () => ({ scroll: document.querySelector("#screen .pbody")?.scrollTop ?? 0 }), putView: (v) => { const b = document.querySelector("#screen .pbody"); if (b) b.scrollTop = typeof v["scroll"] === "number" ? v["scroll"] : 0; },
    flowOf: (a) => (/step=(check|pay)$/.test(a) ? "payment" : null),
  }, { device: "phone", keys: true });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  draw(); wireSystemBack($("#screen"), () => TRAIL?.back());
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b?.tagName === "SUMMARY") e.preventDefault(); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement, a = el.dataset["act"] ?? "", f = el.dataset["in"] ?? "";
    if (a.startsWith("toggle:payway:")) { P.way = a.slice(14); draw(); } else if (el.type === "checkbox" && a.startsWith("bc:")) act(a);
    else if (f.startsWith("bc:") && el.tagName === "SELECT" && B.input(f.slice(3), el.value)) draw();
  });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement, f = el.dataset["in"] ?? ""; if (f === "chat") B.s.draft = el.value; else if (f.startsWith("bc:") && el.tagName !== "SELECT") B.input(f.slice(3), el.value); });   // typing never redraws: nothing typed is lost
  $("#screen").addEventListener("keydown", (e) => { const f = (e.target as HTMLElement).dataset["in"] ?? ""; if ((e as KeyboardEvent).key === "Enter" && ["bc:text", "bc:most"].includes(f)) act("bc:search"); if ((e as KeyboardEvent).key === "Enter" && f === "chat") act("ch:send"); });
  $("#panel").addEventListener("change", (e) => { const was = S.country; panelChange(e.target as HTMLSelectElement, S, DATA) && panel(); if (S.country !== was) load("home"); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); const b = B.s.at === "check" && !P.step ? B.bk({ host: B.s.host, id: B.s.hold }) : undefined; if (b?.state === "held" && b.until && now() >= b.until && document.querySelector(".bc-hold")) draw(); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
