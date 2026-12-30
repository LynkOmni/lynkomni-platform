/** LynkQueue on a person's own phone (NEW UPDATE 4; build section 3B): the page behind the QR code at the door or the link, with
 *  no app and no account. See the wait before taking a ticket, join (the link, LynkChat or a basic phone, as the place's
 *  plan and the country's partner allow), follow the place in the queue, Running late once, Leave queue, "Please come now", and the
 *  place's public queue page. The buttons beside it play reception and the counters. Never a name; the phone number is never shown. */
import { ownHeadHtml, ownLookVars } from "../../../ts/src/ownhead.js";
import { setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { markFor } from "../../../ts/src/brand.js";
import { hardwareNoneHtml } from "../../../ts/src/devicenote.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { QueueVideo } from "../../../ts/src/queuevideo.js";
import { QueueDesk, pairCode, quDriver, quPhoneView, quPublicView, quReadIn } from "../../../ts/src/queuedesk.js";
import { quAskBox } from "../../../ts/src/queueask.js";
import type { QuLook, QuPlan } from "../../../ts/src/queuedesk.js";
import type { AtTier } from "../../../ts/src/attenddesk.js";
import { callSound } from "../../../ts/src/callsound.js";
import { loadPrefs, savePrefs } from "../../../ts/src/soundprefs.js";
import { waitMinutes } from "../../../ts/src/queue.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build & { people: { queue: Record<AtTier, QuPlan> } };
const TIERS = ["free", "plus", "pro", "max"] as const;
type Tab = "ticket" | "public";
const S: PanelState & { ticks: number; tab: Tab } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0, tab: "ticket" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
quReadIn(() => S.lang);
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const HERE = new QueueDesk((type, payload, origin) => { LOG.emit(type, payload, origin); }, DATA.people.queue);
/** SANDBOX: the business's second place, so a person can choose where to go (labelled Sample). */
const THERE = new QueueDesk((type, payload, origin) => { LOG.emit(type, payload, origin); }, DATA.people.queue); for (const x of ["SRV", "PAY", "SRV"]) THERE.issue(x, false, "kiosk");
let Q = HERE;
const placeName = (d: QueueDesk): string => (d === HERE ? t("qp_place") : `${t("ppl_qu_x_north")} (${t("ppl_qu_sample")})`);
const others = (): { name: string; waiting: number; minutes: number; act: string }[] => { const d = Q === HERE ? THERE : HERE; return [{ name: placeName(d), waiting: d.waiting().length, minutes: waitMinutes(d.waiting("SRV").length + 1, d.sec("SRV")?.avg ?? 4, Math.max(1, d.openCounters("SRV"))) ?? 0, act: "other" }]; };
/** Being served by video: customer service offers it here; the real video runs through the partner signed for the country. */
const QV = new QueueVideo({ t: (k, v) => t(k, v ?? {}), now: Date.now, ready: () => !S.realUser, find: (id) => Q.tk(id), may: () => false }); QV.P.switch("SRV", true);
const clock = (ms: number): string => new Intl.DateTimeFormat(`${W.htmlLang()}-${C.pack().code}`, { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms);
const look = (): QuLook => ({ t, icon, clock, money: (c) => C.money(c, "USD"), online: S.online, partner: !S.realUser, mayManage: false, place: placeName(Q), places: others(), powered: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>`, sound: { on: loadPrefs().notification_sounds }, askBox: (d, tk) => quAskBox(d, tk, look()), video: { phone: (id) => QV.phoneHtml(id), counter: (id) => QV.counterHtml(id), setup: () => "" } });
const DM = new DeviceMode(DEVICES, "smartphone");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => null, back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });

const WAIT = new PageWait();
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: "", edit: "" });
/** The place's own look on its own page (106.9). */
const OWN = (): { name: string; colour: string } => ({ name: t("sample_shop"), colour: "#15803D" });
/** A sound, once, for each call of the person's own ticket (ts/src/callsound.ts). */
let RUNG = "";
function ringMine(): void { const me = Q.tk(Q.phone.ticket), key = me?.state === "called" ? `${me.id}:${me.calls}` : ""; if (key && key !== RUNG) callSound(); RUNG = key; }
function draw(): void {
  ringMine();
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  Q.tier = S.tier as AtTier;
  const tabs = `<div class="qp-tabs" role="tablist" data-order="alpha" data-menu="queue">${(["ticket", "public"] as const).map((k) => `<button type="button" role="tab" aria-selected="${S.tab === k}" data-act="tab:${k}">${esc(t(`qp_tab_${k}`))}</button>`).join("")}</div>`;
  el.innerHTML = `<p class="qp-addr" dir="ltr">shop.lynkomni.com/sample.place/queue</p>${ownHeadHtml(OWN())}${tabs}<div class="qp-body" role="tabpanel">${S.tab === "ticket" ? quPhoneView(Q, look()) : quPublicView(Q, look())}${S.online ? "" : `<p class="notice" role="status">${esc(t("qp_offline"))}</p>`}</div>${Q.plan.own_logo ? "" : look().powered}`;
  el.style.cssText = ownLookVars("queue_page", OWN(), S.dark ? "dark" : "light");
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = quDriver(Q, look());
  pageWaiting(WAIT, S, el, t, draw);                                  // PLACEHOLDER UPDATE 83
}
function act(a: string): void {
  // The person's own buttons need the internet (the page talks to the cloud); the building's own devices do not.
  const mineOnly = /^qu:(join|late|leave|way|atplace|pnew|ask|qaok|qano)/.test(a);
  if (a.startsWith("qv:")) { if (S.online) QV.act(a); draw(); return; }
  if (a.startsWith("qu:")) { if (!mineOnly || S.online || /^qu:(way|atplace|pnew|ask|qano)/.test(a)) Q.act(a, { online: S.online, partner: !S.realUser, pairCode, redraw: draw }); }
  else if (a === "other") Q = Q === HERE ? THERE : HERE;
  else if (a === "callsound") savePrefs({ notification_sounds: !loadPrefs().notification_sounds });
  else if (a === "tab:ticket" || a === "tab:public") S.tab = a.slice(4) as Tab;
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "plan", "country", "dark", "lang", "turn"], S, W, C, { tiers: TIERS }) + deviceChoiceHtml(DM, t) + hardwareNoneHtml(t)
    + `<div class="ctl-extra"><label><input type="checkbox" data-kctl="only" ${Q.joinFrom === "only_at_the_place" ? "checked" : ""}> <span>${esc(t("ppl_qu_join_only_at_the_place"))}</span></label>
      <label><input type="checkbox" data-kctl="public" ${Q.publicPage ? "checked" : ""}> <span>${esc(t("ppl_qu_public"))}</span></label></div>`;
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["see-the-wait", "my-ticket", "please-come", "my-turn", "video", "video-open", "missed", "public-page"], (k) => {
    for (const c of Q.counters) { if (c.serving) Q.finish(c.id, "served"); Q.counterState(c.id, "open"); }
    const old = Q.tk(Q.phone.ticket); if (old && old.state === "waiting") Q.leave(old.id);
    Q.phone.ticket = null; Q.phone.way = "smartphone"; Q.phone.note = ""; S.tab = k === "public-page" ? "public" : "ticket";
    const c1 = Q.counters[0];
    if (k !== "see-the-wait" && k !== "public-page" && c1) {
      while (Q.waiting("SRV").length < (k === "my-ticket" ? 7 : 2)) Q.issue("SRV", false, "reception");
      const me = Q.phoneJoin("SRV", true);
      if (me && (k === "video" || k === "video-open")) { QV.act(`qv:on:${me.id}`); }
      if (me && (k === "my-turn" || k === "video-open" || k === "missed")) { while (Q.tk(c1.serving)?.id !== me.id) { if (c1.serving) Q.finish(c1.id, "served"); if (!Q.callNext(c1.id)) break; } }
      if (me && k === "video-open") { QV.phoneHtml(me.id); QV.act(`qv:join:${me.id}`); }
      if (me && k === "missed") { Q.callAgain(c1.id); Q.callAgain(c1.id); Q.finish(c1.id, "missed"); }
    }
    draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  // typing a question keeps every key where it is (never a redraw while typing); Ask reads it
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["in"] === "qu:typed") Q.phone.typed = el.value; });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (el.dataset["kctl"] === "only") { Q.joinFrom = el.checked ? "only_at_the_place" : "anywhere"; draw(); return; }
    if (el.dataset["kctl"] === "public") { Q.publicPage = el.checked; draw(); return; }
    if (DEV.change(el)) return;
    if (panelChange(el, S, DATA, { tiers: TIERS })) panel(); draw();
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 380);
  $("#panel").addEventListener("change", () => fitToWidth($("#rig"), S.turn === "sideways" ? 700 : Number($("#rig").dataset["width"]) || 380));
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
