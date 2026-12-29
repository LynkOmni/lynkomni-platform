/** LynkPOS customer-facing display, standalone (S3; 42 J added emulator): a small screen on a pole that shows only what the
 *  till sends: welcome, each line as it is added, the total with a labelled second-currency estimate, scan to pay with the
 *  honest state, and thank you. The buttons beside it play the cashier's part. "Powered by LynkOmni" follows billing FEATURES
 *  powered_by and never shows on the payment step. */
import { Cart, qtyText } from "../../../ts/src/pos.js";
import type { UserState } from "../../../ts/src/pos.js";
import { secondCurrency, fxEstimate } from "../../../ts/src/business.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, reducedMotion, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark, markFor } from "../../../ts/src/brand.js";
import { setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { dlHead, dressDevice } from "../../../ts/src/devicelook.js";
import { ideasQrHtml } from "../../../ts/src/ideasqr.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { AfterPay, afterPaymentRating } from "../../../ts/src/afterpay.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { CHAT } from "../../../ts/src/chat.generated.js";
import type { ChatMsg, ThreadView } from "../../../ts/src/chatview.js";
import { chatToEnd, setChatPictures } from "../../../ts/src/chatview.js";
import { Interpreter } from "../../../ts/src/interpret.js";
import { formatMoney } from "../../../ts/src/pos.js";
import { chatMirrorHtml } from "../../../ts/src/chatmirror.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import { SignAds } from "../../../ts/src/signads.js";
import { watchNames } from "../../../ts/src/names.js";

declare const DATA: Build & { fx: Record<string, number>; fxDecimals: Record<string, number> };
const TIERS = ["free", "plus", "pro", "max"] as const;
type Help = "" | "assistant" | "finding" | "person" | "passed" | "left";
const HELPS: readonly Help[] = ["", "assistant", "finding", "person", "passed", "left"];
type Step = "welcome" | "basket" | "pay" | "thanks";
const S: PanelState & { step: Step; payState: UserState; ticks: number; rated: number | null; help: Help } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", step: "welcome", payState: "sent", ticks: 0, rated: null, help: "" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const ITEMS = [["p_bread", 1000], ["p_milk", 600], ["p_eggs", 4500], ["p_soap", 500]] as const;
const products = ITEMS.map(([name, price]) => ({ id: newId(), name, price, category: "food" }));
const cart = new Cart();
/** LynkSurvey's rating after payment (NEW UPDATE 4, section 3): one tap on a touch screen, the QR on a screen that only shows.
 *  Never required, never before the payment is confirmed; the answer is saved here and sent when the link is back. Its words are
 *  this display's own copies of the shared "ppl_" words (same text and translation), so the display does not carry the whole shell. */
const PH = new AfterPay((type, payload, origin) => { LOG.emit(type, payload, origin); });
const tt = (k: string, v?: Record<string, string | number>): string => t(k, v ?? {});

/** When the cashier opens a help chat for this customer, their screen shows who is helping (CHAT IDENTITY 119): the picture, the lines and the
 *  newest answer, never what was typed, and never during a payment. The sample conversation is played from the buttons beside it. */
/** The business's own look on this device (106.9): a sample shop's name and colour, switched on from the panel. */
setBrandPlaceholders({ person: "", business: markFor(DATA.brand.places, "placeholder-picture", false).svg, cover: "", edit: "" });
let OWN = false;
const own = (): { name: string; colour: string } | null => (OWN ? { name: t("sample_shop"), colour: "#15803D" } : null);
setChatPictures(DATA.brand.identity);
function helpHtml(): string {
  const n = HELPS.indexOf(S.help), at = Date.now(), msg = (m: Partial<ChatMsg> & Pick<ChatMsg, "id" | "author" | "text">): ChatMsg => ({ out: false, at, state: "accepted", ...m });
  const msgs = [msg({ id: "a", author: "assistant", text: t("cdh_assist") }), ...(n >= 3 ? [msg({ id: "j", author: "system", text: "", line: { kind: "joined", values: { name: "Ama" } } }), msg({ id: "h", author: "support", text: t("cdh_person"), from: { name: "Ama" } })] : []),
    ...(n >= 4 ? [msg({ id: "p", author: "system", text: "", line: { kind: "passed", values: { from: "Ama", to: "Daniel", team: t("cdh_team") } } })] : []), ...(n === 5 ? [msg({ id: "l", author: "system", text: "", line: { kind: "left", values: { name: "Daniel" } } })] : [])];
  const who: NonNullable<ThreadView["identity"]> = n === 1 || n === 5 ? { who: "assistant" } : !S.online ? { who: "support", state: "offline" } : n === 2 ? { who: "support", state: "looking" } : { who: "support", state: "online", name: n === 4 ? "Daniel" : "Ama" };
  return chatMirrorHtml(CHAT, { t: (k, v) => t(k, v ?? {}), icon: (id) => icon(id), chip: (s) => chip(s as UserState), clock: (ms) => new Intl.DateTimeFormat(`${W.htmlLang()}-${C.pack().code}`, { timeZone: C.pack().tz, hour: "2-digit", minute: "2-digit" }).format(ms), reducedMotion: reducedMotion() }, who, msgs);
}
/** The staff member and this customer share no language (ts/src/interpret.ts; CONNECT UPDATE 71.9): the till leads, this screen speaks the
 *  customer's language, and it clears itself. Never beside a payment. */
const words = (lang: string) => (k: string, v: Record<string, string | number> = {}): string => (DATA.i18n[lang]?.texts[k] ?? DATA.i18n["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m));
const IP: Interpreter = new Interpreter({ t: (lang) => (!lang || lang === W.htmlLang() ? tt : words(lang)), esc, icon: (id) => icon(id), lang: () => W.htmlLang(), online: () => S.online, now: Date.now, redraw: () => draw(),
  languages: () => Object.entries(DATA.i18n).map(([code, p]) => ({ code, native: p.native, dir: p.dir })), money: (n, lang) => formatMoney(n, C.pack().currency, `${lang}-${C.pack().code}`), decimals: () => new Intl.NumberFormat("en", { style: "currency", currency: C.pack().currency }).resolvedOptions().maximumFractionDigits ?? 2,
  translate: (text, from, to) => { window.setTimeout(() => { const k = Object.keys(DATA.i18n["en"]?.texts ?? {}).find((x) => x.startsWith("ip_") && words(from)(x).toLowerCase() === text.toLowerCase()); IP.heard(k ? words(to)(k) : null); draw(); }, 900); } });
let TALK = false;
function display(): string {
  if (TALK && IP.open && S.step !== "pay") return IP.customerHtml(true, DM.touch());
  if (S.help && S.step !== "pay") return helpHtml();
  const cur = C.pack().currency, total = cart.total();
  const pb = S.tier === "free" && S.step !== "pay" ? `<small class="pb">${esc(t("powered_by"))} LynkOmni</small>` : "";
  const ad = signAdHtml();
  if (S.step === "welcome") return `<div class="cwel withqr" data-wait-area data-shape="text"><div class="cw-main">${dlHead("customer_display", "welcome", own()) || brandMark(DATA.brand.places, "customer-welcome", S.dark, "cmark")}<h2>${esc(t("welcome"))}</h2>${OWN ? "" : `<p>${esc(t("sample_shop"))}</p>`}${pb}</div>${ad || ideasQrHtml(t)}</div>`;
  if (S.step === "thanks") return `<div class="cwel" data-wait-area data-shape="text"><span class="bigcheck">${icon("ui-check")}</span><h2>${esc(t("thank_you_visit"))}</h2><p>${esc(C.money(total))}</p>${afterPaymentRating(PH, DM.touch(), S.rated, tt, (id) => icon(id))}${pb}</div>`;
  const second = total ? secondCurrency(total, cur, cur === "USD" ? "EUR" : "USD", fxEstimate(DATA.fx, DATA.fxDecimals)) : null;
  return `<div class="cbas"><ul>${cart.lines().map((l) => `<li><span>${esc(t(l.product.name))}</span><span>${qtyText(l.qtyMilli)} × ${esc(C.money(l.product.price))}</span><strong>${esc(C.money(l.product.price * l.qtyMilli / 1000))}</strong></li>`).join("")}</ul>
    <div class="ctot"><span>${esc(t("your_total"))}</span><strong>${esc(C.money(total))}</strong></div>${second ? `<p class="sec">${esc(t("second_currency", { amount: C.money(second.amount, second.currency), currency: cur }))}</p>` : ""}
    ${S.step === "pay" ? `<div class="cpay"><span class="qr">${icon("ui-qr")}</span><div><strong>${esc(t("pay_by_qr"))}</strong>${chip(S.payState)}<p>${esc(t("not_proof"))}</p></div></div>` : ""}${pb}</div>`;
}
/** The thank-you belongs to the person who just paid (ts/src/visitend.ts): it goes back to the welcome by itself. Before that, the till leads. */
const VE = new VisitEnd({ now: Date.now, place: () => "finished", busy: () => S.step !== "thanks", draw: () => draw(), end: () => { act("clear"); } });
/** The shop's own choice: an advert on the welcome while no sale is open (ts/src/signads.ts). A sale takes the screen back at once. */
const ADV = { on: false }, SIGN = new SignAds("customer_display_idle", { now: Date.now, ads: () => [{ id: "sample", text: t("ad_sample_text"), sample: true }], seen: () => undefined });
/** A display nobody can touch shows no ad: Why am I seeing this? and Report this ad could not be pressed there. */
const signAdHtml = (): string => !DM.touch() ? "" : SIGN.html(SIGN.current({ screen: "home", country_on: ADV.on, hosting: ADV.on, ad_free: S.tier !== "free" }, S.step === "welcome"), { t, esc, icon });
function till(): string {
  const talk = `<div class="tbtns"><button data-act="talk" aria-pressed="${TALK}">${esc(t("ip_title"))}</button></div>`;
  if (TALK && S.step !== "pay") return `<h3>${esc(t("ip_title"))}</h3>${talk}${IP.open ? IP.staffHtml(false) : IP.html()}`;
  return `<h3>${esc(t("customer_display"))}</h3>${S.step === "pay" ? "" : talk}<div class="tbtns">${products.map((p) => `<button data-act="add:${p.id}">+ ${esc(t(p.name))}</button>`).join("")}</div>
    <div class="tbtns"><button data-act="pay" ${cart.lines().length ? "" : "disabled"}>${esc(t("charge"))}</button><button data-act="clear">${esc(t("new_sale"))}</button></div>
    <div class="tbtns"><button data-act="help" aria-pressed="${S.help !== ""}">${esc(t("cdh_chat"))}</button></div>
    <div class="tbtns"><button data-act="afterpay" aria-pressed="${PH.afterPayment}">${esc(t("ppl_after_payment"))}: ${esc(t(PH.afterPayment ? "ppl_on" : "ppl_off"))}</button></div>`;
}
/** Touch or display only (DEVICE 48.17.14): the customer display shows the same screens either way; without touch nothing on it
 *  needs pressing (the till drives it), so it has no pad. */
const DM = new DeviceMode(DEVICES, "customer-display");
const DEV = wireDevice(DM, { t, icon: (id) => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`, screen: () => document.getElementById("screen"), pad: () => null, back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A): the connect request, the disconnected and locked screens,
 *  practice mode, key tones and vibration, the hardware helper and the delivery menu. */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "pos.customer_display", "Customer screen", { short_side: 480, touch: true, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
/** Turning (owner, 2026-11-26): Upright or Sideways from the panel; the body takes its turned shape and the screen its layout. */
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".cdbody"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 760, shape: { width: 800, height: 480, device: "customer-display" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); chatToEnd($("#screen")); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = display(); dressDevice(el, "customer_display", S.help ? "" : S.step, own(), S.dark ? "dark" : "light");
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = till();
}
function act(a: string): void {
  if (SIGN.act(a)) { draw(); return; }
  if (TALK && IP.act(a)) { draw(); return; }
  const [k = "", v = ""] = a.split(":");
  if (k === "talk") { TALK = !TALK; S.help = ""; IP.clear(); }
  if (k === "add") { const p = products.find((x) => x.id === v); if (p) { cart.add(p); S.step = "basket"; } }
  if (k === "pay" && cart.lines().length) {
    S.help = ""; TALK = false; IP.clear();                               // the help chat never stands beside a payment
    S.step = "pay"; S.payState = S.online ? "sent" : "queued"; LOG.emit("PaymentRecorded", { payment_id: newId(), method: "other", amount: cart.total(), status: "pending_confirmation", currency: C.pack().currency });
    window.setTimeout(() => { if (!S.online) return; S.payState = S.fail ? "failed" : "confirmed"; LOG.emit("PaymentStatusChanged", { to_status: S.fail ? "failed" : "confirmed", source: "provider_callback" }, "server"); if (!S.fail) window.setTimeout(() => { S.step = "thanks"; VE.touch(); draw(); }, 900); draw(); }, reducedMotion() ? 300 : 1800);
  }
  if (k === "clear") { cart.clear(); S.step = "welcome"; S.rated = null; S.help = ""; TALK = false; IP.clear(); }
  if (k === "help") S.help = HELPS[(HELPS.indexOf(S.help) + 1) % HELPS.length] ?? "";
  if (k === "ppl" && a.startsWith("ppl:rate:") && S.step === "thanks" && S.rated === null) { const n = Number(a.slice(9)); if (PH.rate(n, "pos", S.lang)) S.rated = n; VE.touch(); }
  if (k === "afterpay") PH.afterPayment = !PH.afterPayment;
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "fail", "plan", "country", "dark", "lang", "turn"], S, W, C, { tiers: TIERS }) + `<div class="ctl-extra"><label><input type="checkbox" data-kctl="own" ${OWN ? "checked" : ""}> <span>${esc(t("bd_title"))}</span></label></div>` + `<div class="ctl-extra"><label><input type="checkbox" data-kctl="ads" ${ADV.on ? "checked" : ""}> <span>${esc(t("ad_sponsored"))}</span></label></div>` + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["welcome", "basket", "pay", "thanks", "own-look", "own-basket", "help-assistant", "help-finding", "help-person", "help-passed", "help-left", "talk", "advert"], (k) => { TALK = k === "talk"; IP.clear(); if (TALK) { S.help = ""; S.step = "welcome"; IP.act(`ip:lang:${W.htmlLang() === "fr" ? "en" : "fr"}`); IP.act("ip:say:how_pay"); draw(); return; } S.help = k.startsWith("help-") ? k.slice(5) as Help : ""; if (S.help) { S.step = "welcome"; draw(); return; } ADV.on = k === "advert"; SIGN.stop(); if (ADV.on) { S.tier = "free"; S.step = "welcome"; cart.clear(); SIGN.show(); panel(); draw(); return; } if (!cart.lines().length && products[0] && products[1]) { cart.add(products[0]); cart.add(products[1], 2000); } OWN = k.startsWith("own-"); S.step = k === "own-look" ? "welcome" : k === "own-basket" ? "basket" : k as Step; S.payState = "sent"; draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("input", (e) => { const b = e.target as HTMLInputElement; if (b.dataset["in"]?.startsWith("ip:")) IP.input(b.dataset["in"].slice(3), b.value); });
  $("#panel").addEventListener("change", (e) => { const ck = e.target as HTMLInputElement; if (ck.dataset["kctl"] === "ads") { ADV.on = ck.checked; SIGN.stop(); if (ADV.on) SIGN.show(); draw(); return; } if (DEV.change(e.target as HTMLElement)) return; if ((e.target as HTMLInputElement).dataset["kctl"] === "own") { OWN = (e.target as HTMLInputElement).checked; draw(); return; } if (panelChange(e.target as HTMLSelectElement, S, DATA, { tiers: TIERS })) panel(); draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); VE.tick(); if (IP.tick()) draw(); if (ADV.on && S.step === "welcome") { const had = Boolean(document.querySelector("#screen .sa")); if (had !== Boolean(signAdHtml())) draw(); } }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
