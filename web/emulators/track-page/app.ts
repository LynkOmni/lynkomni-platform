/** The customer's tracking page (owner request 9 November 2026): what a customer sees when they open the tracking link a shop
 *  sends, with no account (shop.lynkomni.com/track/(LOORD-)). Every step comes from the shared tracking engine
 *  (ts/src/tracking.ts) replaying the cloud's events, and is drawn by the shared look (ts/src/trackview.ts), so it reads the same
 *  as the shop's phone and the rider's. Only customer steps show: never an address, a phone number, the rider's identity or a
 *  position; live progress is a share of the trip. "Tell me each step" records how the customer wants to hear (by text message or
 *  in chat), in their language; offline, the page keeps the last known step and says so. */
import { copyFieldHtml } from "../../../ts/src/copyfield.js";
import { ownHeadHtml, ownLookVars } from "../../../ts/src/ownhead.js";
import { setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { guestCardHtml } from "../../../ts/src/noticemore.js";
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, publicId, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { Tracking } from "../../../ts/src/tracking.js";
import type { View } from "../../../ts/src/tracking.js";
import { REGISTER } from "../../../ts/src/tracking.generated.js";
import { trackerHtml } from "../../../ts/src/trackview.js";
import { askChoiceProblem, askOffered, askWhyNot, trackAsksHtml } from "../../../ts/src/tracklinks.js";
import type { AskDraft, AskState, LinkRole } from "../../../ts/src/tracklinks.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
type Stage = "placed" | "preparing" | "ready" | "on_the_way" | "late" | "delivered" | "failed";
/** A private link (TRACKING UPDATE 72.3; ts/src/tracklinks.ts): who holds it (the buyer, or the person receiving), what they asked
 *  the shop for and its answers. The sample shop takes every request; the real settings and the code live in the cloud. */
const TAKES = { new_time: true, place: true, pickup: true, cancel: true };
const L: { role: LinkRole; ended: boolean; asked: { action: string; state: AskState }[]; draft: AskDraft; shared: boolean; link: string; here: boolean; hear: "all" | "bad" | "door" | "stopped" } = { role: "buyer", ended: false, asked: [], draft: { open: null, place: "", tried: null }, shared: false, link: "", here: false, hear: "all" };
const STAGES: readonly Stage[] = ["placed", "preparing", "ready", "on_the_way", "late", "delivered", "failed"];
const S: PanelState & { stage: Stage; channel: string; ticks: number; last: View | null } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "on_the_way", channel: "", ticks: 0, last: null };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const ORDER = newId(), DELIVERY = newId(), PUBLIC = publicId("ORD");
const clock = (iso: string): string => { try { return new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(Date.parse(iso)); } catch { return iso.slice(11, 16); } };
const WAIT = new PageWait();
const look = { t, esc, icon, time: clock, chip: (s: View["state"]) => chip(s) };

/** The cloud's events up to a stage, replayed by the shared engine: the page holds no step of its own. */
function replay(stage: Stage): View | null {
  const tr = new Tracking(REGISTER), at = Date.now() / 1000 - 1800;
  const late = stage === "late", promise = new Date((late ? at + 600 : at + 3600) * 1000).toISOString().slice(0, 19) + "Z";
  const ev = (type: string, payload: Record<string, unknown>, dt: number): void => { tr.apply({ type, payload, at: at + dt }, "shop"); };
  const order = STAGES.indexOf(stage === "late" ? "on_the_way" : stage);
  ev("OrderSentToKitchen", { order_id: ORDER, table_id: newId(), lines: [{ line_no: 0 }, { line_no: 1 }] }, 0);
  if (order >= 1) ev("KitchenItemReady", { order_id: ORDER, line_no: 0 }, 300);
  if (order >= 2) ev("KitchenItemReady", { order_id: ORDER, line_no: 1 }, 600);
  if (order >= 3 || stage === "failed") {
    ev("DeliveryRequested", { delivery_id: DELIVERY, order_id: ORDER, own_rider: false, price: 1500, currency: C.pack().currency }, 700);
    ev("DeliveryAccepted", { delivery_id: DELIVERY, partner_reference: "SBXD-SAMPLE", eta: promise }, 760);
  }
  if (stage === "failed") ev("DeliveryFailed", { delivery_id: DELIVERY, reason_code: "timeout" }, 900);
  if (order >= 3 && stage !== "failed") { ev("DeliveryPickedUp", { delivery_id: DELIVERY }, 900); tr.setProgress("delivery", DELIVERY, late ? 0.6 : 0.45); }
  if (stage === "delivered") ev("DeliveryDelivered", { delivery_id: DELIVERY, proof: "code" }, 1500);
  const now = Date.now() / 1000;
  if (L.role === "receiver") return tr.view("delivery", DELIVERY, "customer", now);   // a receiver follows the delivery, never the order
  return tr.view("order", ORDER, "customer", now);
}
const askLook = () => ({ ...look, btn: { primary: "tl-primary", secondary: "tl-secondary" }, online: S.online, points: [{ id: "p1", name: t("sample_shop") }],
  day: (n: number): string => { const d = new Date(Date.now() + n * 86400000); try { return new Intl.DateTimeFormat(C.locale(), { timeZone: C.pack().tz, weekday: "long", day: "numeric", month: "long" }).format(d); } catch { return d.toISOString().slice(0, 10); } } });
const waitingFor = (): string[] => L.asked.filter((a) => a.state === "sent").map((a) => a.action);
/** Sends one request: the shop's answer comes later, and the tracker itself never moves because of it. */
function ask(action: string, choice: string): void {
  const v = S.online ? replay(S.stage) : S.last;
  if (!v || askWhyNot(action, v.kind, v.step, L.role, TAKES, S.online, waitingFor()) || askChoiceProblem(action, choice)) return;
  L.asked = [...L.asked.filter((a) => a.action !== action), { action, state: "sent" }]; L.draft = { open: null, place: "", tried: null };
  LOG.emit("TrackingRequestMade", { ask_id: newId(), kind: v.kind, record: v.kind === "order" ? ORDER : DELIVERY, action }, "server");
  window.setTimeout(() => { const x = L.asked.find((a) => a.action === action && a.state === "sent"); if (!x) return; x.state = S.fail ? "failed" : "confirmed"; LOG.emit("TrackingRequestAnswered", { ask_id: newId(), agreed: !S.fail }, "server"); draw(); }, 1800);
}
/** A dashcam clip given to the police or a lawyer (LynkMotion; catalog/motion.v1.json dashcam, ts/src/dashlive.ts open): the code travels after
 *  the # and is never sent in the address; no driver's name, no place, and every opening is written down. */
const CL = { on: false, pressed: false };
function clipPage(): string {
  const at = Date.now(), filmed = at - 86_400_000;
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${CLIP_AT}</span></div><div class="tbody"><div class="thead">${ownHeadHtml({ name: t("sample_shop") })}${brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96)}</div><h1>${esc(t("cl_title"))}</h1>
    <p>${esc(t("cl_intro", { shop: `\u2068${t("sample_shop")}\u2069` }))}</p><section class="card"><p><strong>${esc(t("cl_filmed"))}</strong><br><bdi>${esc(`${C.date(filmed)}, ${C.clock(filmed)}`)}</bdi></p>
    ${CL.pressed ? `<p class="note" role="status">${esc(t("cl_sample"))}</p>` : `<div class="btns"><button data-act="clip:get"${S.online ? "" : " disabled"}>${esc(t("cl_get"))}</button></div>`}
    <h2>${esc(t("cl_print"))}</h2>${copyFieldHtml(t, { name: t("cl_print"), value: CLIP_PRINT, long: true })}<p class="note">${esc(t("cl_print_how"))}</p></section>
    <p class="note">${esc(t("cl_ends", { date: `\u2068${C.date(at + 14 * 86_400_000)}\u2069` }))}</p><p class="note">${esc(t("cl_logged"))}</p><p class="note">${esc(t("cl_care"))}</p>${appShortFooter(C)}</div>`;
}
const CLIP_AT = "shop.lynkomni.com/track/clip", CLIP_PRINT = "9f2c 41d7 0b6e 85aa 3c19 f0d2 7e54 b8c3 16fd 2a90 cb47 5e01 d83b 6f72 a4e5 1c08";
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: "", edit: "" });
/** What the person wants to hear about this one order; every step until they choose less, and one press stops it all. */
const HEAR = ["all", "bad", "door"] as const, HEAR_WORD: Record<(typeof HEAR)[number], string> = { all: "tl_hear_all", bad: "tl_hear_bad", door: "tl_hear_door" };
function page(): string {
  if (L.ended) return `<div class="urlbar">${icon("ui-lock")}<span class="u">${CL.on ? CLIP_AT : "shop.lynkomni.com/track/shared"}</span></div><div class="tbody"><div class="thead">${brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96)}</div>
    <p class="banner" role="status">${icon("ui-info")}<span>${esc(t(CL.on ? "cl_ended" : "tl_ended"))}</span></p>${appShortFooter(C)}</div>`;
  if (CL.on) return clipPage();
  const v = S.online ? replay(S.stage) : S.last;
  if (S.online) S.last = v;
  const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96);
  const notify = S.channel
    ? `${L.hear === "all" ? `<p class="note" role="status">${esc(t("trk_notify_done"))}</p>` : ""}<p id="tlHear"><strong>${esc(t("tl_hear"))}</strong></p><div class="btns" role="group" aria-labelledby="tlHear">${HEAR.map((h) => `<button data-act="hear:${h}" aria-pressed="${L.hear === h}">${esc(t(HEAR_WORD[h]))}</button>`).join("")}</div><div class="btns"><button data-act="hear:stop">${esc(t("tl_hear_stop"))}</button></div>`
    : `${L.hear === "stopped" ? `<p class="note" role="status">${esc(t("tl_hear_stopped"))}</p>` : ""}<div class="btns">${["sms", "chat"].map((c) => `<button data-act="notify:${c}" aria-pressed="false">${esc(t(`trk_by_${c}`))}</button>`).join("")}</div>`;
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">shop.lynkomni.com/track/shared</span></div><div class="tbody">
    <div class="thead">${ownHeadHtml({ name: t("sample_shop") })}${logo}</div><h1>${esc(t(L.role === "receiver" ? "trk_k_delivery" : "track_heading"))}</h1>
    ${S.online ? "" : `<p class="banner" role="status">${icon("ui-offline")}<span>${esc(t("trk_last_known"))}</span></p>`}
    <div class="twait" data-wait-area data-shape="tracker">${v ? trackerHtml(v, look, t(`trk_k_${v.kind}`)) + trackAsksHtml(askOffered(v.kind, v.step, L.role, TAKES, waitingFor()), L.asked, L.draft, askLook()) : `<p class="note">${esc(t("trk_none"))}</p>`}
    <section class="card"><h2>${esc(t("trk_notify"))}</h2>${v && !(v.steps[v.steps.length - 1]?.done) ? guestCardHtml(L.here, t) : ""}${notify}</section>
    ${L.role === "buyer" ? `<section class="card"><h2>${esc(t("tl_share"))}</h2><p class="note">${esc(t("tl_share_note"))}</p><div class="btns">${L.shared ? `${copyFieldHtml(t, { name: t("trk_link"), value: `https://shop.lynkomni.com/track/${L.link}`, shown: `shop.lynkomni.com/track/${L.link}` })}<button data-act="share:stop">${esc(t("tl_stop"))}</button>` : `<button data-act="share:make"${S.online ? "" : " disabled"}>${esc(t("tl_share"))}</button>`}</div></section>` : ""}</div>
    <p class="note">${esc(t("trk_privacy"))}</p>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  if (!L.ended) for (const part of el.querySelectorAll<HTMLElement>(".tbody > :not(footer)")) part.style.cssText = ownLookVars("tracking_page", { name: "", colour: "#15803D" }, S.dark ? "dark" : "light");   // the shop's own look on its own page, never on LynkOmni's footer (106.9)
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = CL.on ? CLIP_AT : "shop.lynkomni.com/track/shared";
  wireNotices(el);
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83: the steps wait well on a first open
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":");
  if (k === "ask") {
    if (v === "open") L.draft = { open: L.draft.open === a.slice(9) ? null : a.slice(9) || null, place: "", tried: null };
    else if (v === "place") { if (askChoiceProblem("place", L.draft.place)) L.draft.tried = L.draft.place || " "; else ask("place", L.draft.place); }
    else { const [, , action = "", ...rest] = a.split(":"); ask(action, rest.join(":")); }
  }
  if (a === "clip:get" && S.online) CL.pressed = true;
  if (k === "share" && v === "make" && S.online) { L.shared = true; L.link = newId(); LOG.emit("TrackingLinkMade", { link_id: L.link, kind: "order", record: ORDER, role: "receiver" }, "server"); }
  if (k === "share" && v === "stop") { L.shared = false; LOG.emit("TrackingLinkStopped", { link_id: L.link }, "server"); }
  if (a === "nm:guest") { L.here = true; LOG.emit("TrackingSubscribed", { kind: "order", record: ORDER, channel: "push", lang: W.htmlLang() }, "server"); }   // this browser only, for this one order
  if (k === "hear") { if (v === "stop") { S.channel = ""; L.hear = "stopped"; } else L.hear = HEAR.find((h) => h === v) ?? "all"; }
  if (k === "notify" && (v === "sms" || v === "chat")) {
    S.channel = v; L.hear = "all";   // the contact itself stays in the PII vault; the cloud records only the way and the language (TrackingSubscribed)
    LOG.emit("TrackingSubscribed", { kind: "order", record: ORDER, channel: v, lang: W.htmlLang() }, "server");
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), [...STAGES, "receiver", "hear", "hear_stopped", "link_ended", "clip", "clip_ended"], (k) => { CL.on = k.startsWith("clip"); CL.pressed = false; L.role = k === "receiver" ? "receiver" : "buyer"; L.ended = k === "link_ended" || k === "clip_ended"; L.asked = []; L.draft = { open: null, place: "", tried: null }; L.shared = false; S.stage = (STAGES as readonly string[]).includes(k) ? (k as Stage) : "on_the_way"; S.channel = k === "hear" ? "chat" : ""; L.hear = k === "hear_stopped" ? "stopped" : "all"; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.id === "tlPlace") L.draft.place = el.value; });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
