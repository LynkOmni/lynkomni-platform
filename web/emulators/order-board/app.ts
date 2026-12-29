/** The order board of LynkPOS on LynkDScreen (emulator pos.order_board; build section 13): which orders are being prepared and which
 *  are ready to collect, by number only. It follows the till and the kitchen over the shop's own network, so it works without internet;
 *  the buttons beside it play them. A chime and a voice in up to two languages, off until switched on. Rules: ts/src/orderboard.ts. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, newId, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { LiveOrderBoard, obBoardHtml, obNext, obStaffHtml, obVoice } from "../../../ts/src/orderboard.js";
import type { ObT, ObWhat } from "../../../ts/src/orderboard.js";
import { sha256, shaHex, shaUtf8 } from "../../../ts/src/sha256.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { ScreenShow, ssBandHtml, ssToday } from "../../../ts/src/screenshow.js";
import { watchNames } from "../../../ts/src/names.js";

declare const DATA: Build;
const TIERS = ["free", "plus", "pro", "max"] as const, MIN = 60_000;
const S: PanelState & { ticks: number; sound: boolean; said: string; second: string; silent: boolean } = { online: true, fail: false, type: "restaurant", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0, sound: false, said: "", second: "", silent: false };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const digits = (n: number): string => new Intl.NumberFormat(C.locale()).format(n);
const speakIn = (lang: string): ObT => (k, vars = {}) => (W.isTest() ? t(k, vars) : (DATA.i18n[lang]?.texts[k] ?? DATA.i18n["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m)));
const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });

/** The till's and the kitchen's side: the facts they send, with the events they write. */
let B = new LiveOrderBoard(), LAST = 16;
function obdSay(order: string, what: ObWhat, at = Date.now(), number?: string): void {
  B.take({ id: newId(), order, what, at, ...(number ? { number } : {}) }, Date.now());
  if (what === "placed") LOG.emit("OrderSentToKitchen", { order_id: order, table_id: newId(), lines: [{ line_no: 1, product_id: newId(), quantity_milli: 1000 }] }, "device", "accepted");
  if (what === "ready") LOG.emit("KitchenItemReady", { order_id: order, line_no: 1 });
  if (what === "collected") LOG.emit("PickupHandedOver", { pickup_id: newId(), order_id: order, code_hash: shaHex(sha256(shaUtf8(order))) });
}
function place(at = Date.now()): string { const n = obNext("A", LAST, B.taken(Date.now())); LAST = n.count; const id = newId(); obdSay(id, "placed", at, n.number); return id; }
function sample(prep: number, ready: number): void {
  B = new LiveOrderBoard(); LAST = 16; const now = Date.now();
  for (let i = 0; i < 6; i++) { const o = place(now - (40 - i) * MIN); obdSay(o, "ready", now - (33 - i) * MIN); obdSay(o, "collected", now - (32 - i) * MIN); }
  for (let i = 0; i < ready; i++) { const o = place(now - (12 - i) * MIN); obdSay(o, "ready", now - (ready - i) * 20_000); }
  for (let i = 0; i < prep; i++) place(now - (prep - i) * 25_000);
}

/** The chime and the voice through the screen's own speaker: two soft notes, then the call read aloud. Off until switched on, and silent where the browser has no sound. */
function chime(texts: { text: string; lang: string }[]): void {
  if (!S.sound) return;
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext; if (!AC) return;
    const ac = new AC(), now = ac.currentTime;
    for (const [i, f] of [660, 880].entries()) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, now + i * 0.22); g.gain.exponentialRampToValueAtTime(0.2, now + i * 0.22 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 0.2); o.connect(g).connect(ac.destination); o.start(now + i * 0.22); o.stop(now + i * 0.22 + 0.21); }
    if ("speechSynthesis" in window) for (const x of texts) { const u = new SpeechSynthesisUtterance(x.text); u.lang = x.lang; window.speechSynthesis.speak(u); }
  } catch { /* no sound on this device: the screen still shows the call in numbers */ }
}
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "pos.order_board", "Order Board", { short_side: 1080, keys: true, speaker: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
/** The business's own news and offers between calls: a sample of what the owner put on the screens. */
const SHOW = new ScreenShow(); const OWNER = { id: "o1", role: "owner" };
const today = (): string => ssToday(Date.now(), C.pack().tz);
const showDay = (d: string): string => new Intl.DateTimeFormat(C.locale(), { timeZone: "UTC", day: "numeric", month: "long" }).format(Date.parse(d));
function band(lastCall: number | null): string {
  const d = today(); SHOW.items = []; for (const [kind, title, text] of [["news", "ss_h_title", "ss_h_text"], ["offer", "p_soup", ""]] as const) SHOW.add({ kind, title: t(title), text: text ? t(text) : "", from: d, until: kind === "offer" ? ssToday(Date.now() + 5 * 86_400_000, C.pack().tz) : "" }, OWNER, Date.now(), d);
  return ssBandHtml(SHOW.current(Date.now(), d, lastCall), { t, day: showDay, icon });
}
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); }
function drawScreen(): void {
  const el = $("#screen"), now = Date.now(); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.dataset["alone"] = "";
  if (!S.silent) { for (const o of B.due(now)) B.take(B.again(o, now), now); B.heard(now); }
  const v = B.view(S.silent ? now + MIN : now, S.turn === "sideways" ? "sideways" : "upright"), key = v.call?.key ?? "", fresh = v.call !== null && now - Number(key.split(":").pop()) < 12_000;
  el.innerHTML = obBoardHtml(v, { t, place: t("sample_shop"), clock: C.clock(now), flash: fresh, bell: DATA.icons["ui-bell"] ?? "", digits, footer: `<small class="pb">${esc(t("ppl_qu_powered", { brand: "LynkOmni" }))}</small>` })
    + (v.fresh ? band(v.call ? Number(key.split(":").pop()) : null) : "") + `<div class="ds-keys"><button type="button" class="ghost" data-act="ob:say" ${v.call ? "" : "disabled"}>${esc(t("ob_call"))}</button><button type="button" class="ghost" data-act="ob:sound" aria-pressed="${S.sound}">${esc(t("obd_sound"))}: ${esc(t(S.sound ? "ppl_on" : "ppl_off"))}</button></div>`;
  if (v.call && key !== S.said && (fresh || S.said === "again")) chime([S.lang, ...(S.second && S.second !== S.lang ? [S.second] : [])].map((l) => ({ text: obVoice(v.call!.number, speakIn(l)), lang: W.isTest() ? "en" : l })));
  S.said = key;
  const tl = $("#till"); applyRoot(tl, W); tl.innerHTML = `<div class="tbtns"><button type="button" data-act="ob:new">+ ${esc(t("ob_new"))}</button></div>${obStaffHtml(B, now, t)}`;
}
function act(a: string): void {
  const [k = "", what = "", order = ""] = a.split(":"); if (k !== "ob") return;
  if (what === "sound") S.sound = !S.sound; else if (what === "say") S.said = "again"; else if (what === "new") place();
  else if (order) obdSay(order, what as ObWhat);
  draw();
}
function panel(): void {
  const langs = Object.keys(DATA.i18n);
  $("#panel").innerHTML = panelHtml(["online", "plan", "country", "dark", "lang", "turn"], S, W, C, { tiers: TIERS })
    + `<div class="ctl-extra"><label class="center"><span>${esc(t("obd_second"))}</span> <select data-kctl="second"><option value="">–</option>${langs.map((l) => `<option value="${esc(l)}" ${S.second === l ? "selected" : ""}>${esc(DATA.i18n[l]?.native ?? l)}</option>`).join("")}</select></label></div>` + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["busy", "called", "empty", "not-collected", "two-pages", "between-calls", "till-silent"], (k) => {
    S.silent = false; sample(k === "empty" ? 0 : k === "two-pages" || k === "between-calls" ? 20 : 7, k === "empty" || k === "between-calls" ? 0 : 3); const now = Date.now();
    if (k === "called") { const o = B.orders(now).find((x) => x.state === "preparing"); if (o) obdSay(o.order, "ready", now); }
    if (k === "not-collected") for (let i = 0; i < 2; i++) { const o = place(now - 40 * MIN); obdSay(o, "ready", now - (25 + i) * MIN); }
    if (k === "between-calls") for (let i = 0; i < 6; i++) { const o = place(now - 20 * MIN), m = i ? 10 : 25; obdSay(o, "ready", now - m * MIN); obdSay(o, "call", now - (m - 3) * MIN); obdSay(o, "call", now - (m - 6) * MIN); }
    if (k === "till-silent") { S.silent = true; }
    draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  sample(7, 3); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement & HTMLSelectElement;
    if (el.dataset["kctl"] === "second") { S.second = el.value; draw(); return; }
    if (DEV.change(el)) return;
    if (panelChange(el, S, DATA, { tiers: TIERS })) panel(); draw();
  });
  document.addEventListener("keydown", (e) => { if (DEV.key(e)) return; });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (S.ticks % 20 === 0 && !document.activeElement?.closest("#screen, #till")) draw(); }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
