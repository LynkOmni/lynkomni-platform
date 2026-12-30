/** LynkGate lane sign (build section 9; GATE UPDATE, master blueprint section 90, emulator gate.sign), on any TV with a browser or
 *  display board. It only follows the gate: Welcome, Go, what to pay, Please wait, Full, or Closed with the lane to use instead, how
 *  many spaces are left and the prices before anyone drives in. Always a word and a shape, never a colour alone, and never a plate or
 *  a name. The buttons beside it play what happens at the lane. The real engine is ts/src/gatelive.ts LiveGate. Sample data only. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { watchNames } from "../../../ts/src/names.js";
import { gvSign } from "../../../ts/src/gateview.js";
import { LiveGate } from "../../../ts/src/gatelive.js";

declare const DATA: Build;
const S: PanelState & { ticks: number; lane: "in" | "out" } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: true, lang: "en", ticks: 0, lane: "in" };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });

// ---- the real engine, with a sample car park of two ways in and one way out
const H = 3600, PRICE = { free_s: 900, steps: [{ up_to_s: H, price: 200 }, { up_to_s: 3 * H, price: 500 }], block_s: H, block: 100, day_max: 1500 };
let SHIFT = 0, CARS = 0;
const now = (): number => Math.floor(Date.now() / 1000) + SHIFT;
let P = new LiveGate([{ id: "m1", role: "manager" }], "sample", now), SITE = "", LANES = { in: "", two: "", out: "" };
function seed(): void {
  P = new LiveGate([{ id: "m1", role: "manager" }], "sample", now); CARS = 0;
  SITE = P.addSite({ name: "Sample", kind: "parking", currency: C.pack().currency, spaces: 12, parking: PRICE }, "m1").id!; P.site(SITE)!.say = t("ga_st_say_eg");
  const add = (name: string, dir: "in" | "out"): string => P.addLane({ site: SITE, name, dir, types: ["plate", "manual"] }, "m1").id!;
  LANES = { in: add("1", "in"), two: add("2", "in"), out: add("3", "out") };
  SHIFT = -5 * H; for (let i = 0; i < 4; i++) goIn(); SHIFT = 0;
}
function goIn(lane = LANES.in): boolean { const r = P.arrive(lane, { plate: `S ${++CARS}` }); if (!("answer" in r) || r.answer !== "open") return false; const o = P.open(lane); P.through(o.id!, 1); return true; }
const at = (): string => (S.lane === "in" ? LANES.in : LANES.out);
let HERE = "";
/** Long, as people say it: 15 minutes, 1 hour, 3 hours, in the reader's language. */
const span = (s: number): string => new Intl.NumberFormat(C.locale(), { style: "unit", unit: s % H ? "minute" : "hour", unitDisplay: "long" }).format(s % H ? s / 60 : s / H);
function prices(): string {
  const rows = PRICE.steps.map((x) => [span(x.up_to_s), C.money(x.price)]);
  return `<section class="sprices" aria-labelledby="sP"><h3 id="sP">${esc(t("ga_s_prices"))}</h3><p>${esc(t("ga_s_free", { time: span(PRICE.free_s) }))}</p><dl>${[...rows, [t("ga_s_day"), C.money(PRICE.day_max)]].map(([a, b]) => `<div><dt>${esc(a!)}</dt><dd>${esc(b!)}</dd></div>`).join("")}</dl></section>`;
}
function signHtml(): string {
  const l = P.lane(at())!, s = P.sign(l.id), other = P.other(l.id), left = P.spacesLeft(SITE), d = P.waitingAt(l.id);
  const { word, icon: shape, tone } = gvSign(s, { due: d, urgent: !!l.urgent, dir: l.dir }, t, (n) => C.money(n));
  return `<div class="sgrid"><section class="smain ${tone}" aria-live="polite">${icon(shape, "ic sbig")}<p class="sword">${esc(word)}</p>${s === "closed" && other ? `<p class="ssub">${esc(t("ga_s_use", { n: P.lane(other)!.name }))}</p>` : ""}</section>
    <div class="sside"><h2>${esc(t(l.dir === "in" ? "ga_lane_in" : "ga_lane_out", { n: l.name }))}</h2>${l.dir === "in" ? `<p class="sleft">${esc(left ? t("ga_spaces", { n: left }) : t("ga_w_full"))}</p>` : ""}${l.dir === "in" && P.site(SITE)?.say ? `<p class="ssay"><bdi>${esc(P.site(SITE)!.say!)}</bdi></p>` : ""}${prices()}</div></div>`;
}
const DM = new DeviceMode(DEVICES, "queue-display");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => undefined, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "gate.sign", "Lane sign", { short_side: 1080, keys: true }, "tv"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tv"), screens: [$("#screen")], turn: S.turn, width: 724, sidewaysWidth: 460, shape: { width: 1920, height: 1080, device: "queue-display" } }, REFIT);
function draw(): void { drawScreen(); turnNow(); KW.after($("#screen")); }
function drawScreen(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.dataset["alone"] = ""; el.innerHTML = signHtml();
  const tl = $("#till"), l = P.lane(at())!; applyRoot(tl, W);
  const b = (a: string, k: string, off = false): string => `<button type="button" data-act="${a}"${off ? " disabled" : ""}>${esc(t(k))}</button>`;
  tl.innerHTML = `<h3>${esc(t("ga_s_play"))}</h3><div class="tbtns">${(["in", "out"] as const).map((x) => `<button type="button" data-act="lane:${x}" aria-pressed="${S.lane === x}">${esc(t(x === "in" ? "ga_lane_in" : "ga_lane_out", { n: x === "in" ? "1" : "3" }))}</button>`).join("")}</div>
    <div class="tbtns">${b("car", "ga_s_car", !P.isOpen(l.id) || !!HERE)}${b("open", "ga_s_opens", !HERE)}${b(l.shut ? "again" : "close", l.shut ? "ga_s_again" : "ga_s_close", !!HERE)}${b("fill", "ga_s_fill")}${b(l.urgent ? "calm" : "urgent", l.urgent ? "ga_urgent_end" : "ga_urgent")}</div>`;
}
function act(a: string): void {
  const [k = "", v = ""] = a.split(":"), l = P.lane(at())!;
  if (k === "lane") { leave(); S.lane = v === "out" ? "out" : "in"; }
  else if (k === "car") { const inside = P.stays.find((q) => q.left === null); P.arrive(l.id, S.lane === "in" ? { plate: `S ${++CARS}` } : inside ? { ticket: inside.id } : {}); HERE = l.id; }
  else if (k === "open" && HERE) { const r = P.open(HERE, "m1", "Played from the panel"); if (r.ok) P.through(r.id!, 1); HERE = ""; }
  else if (k === "close") P.shut(l.id, now(), now() + 7200, "Repairs", "m1");
  else if (k === "again") l.shut = null;
  else if (k === "fill") { leave(); for (let i = 0; i < 20 && P.spacesLeft(SITE); i++) if (!goIn(P.isOpen(LANES.in) ? LANES.in : LANES.two)) break; }
  else if (k === "urgent") { leave(); P.urgent([l.id], "ambulance"); }
  else if (k === "calm") P.endUrgent(l.id, "m1");
  draw();
}
function leave(): void { if (HERE) { P.turnBack(HERE, "m1"); HERE = ""; } }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["welcome", "go", "pay", "full", "closed", "please_wait", "emergency", "way_out"], (k) => {
    HERE = ""; seed(); S.lane = ["pay", "please_wait", "way_out"].includes(k) ? "out" : "in";
    if (k === "go" || k === "pay") act("car"); if (k === "full") act("fill"); if (k === "closed") act("close"); if (k === "emergency") act("urgent");
    if (k === "please_wait") { P.arrive(LANES.out, { plate: "NO TICKET" }); HERE = LANES.out; } draw();
  });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; seed(); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement & HTMLSelectElement; if (DEV.change(el)) return; if (panelChange(el, S, DATA)) panel(); draw(); });
  document.addEventListener("keydown", (e) => { DEV.key(e); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  REFIT = fitRig($("#rig"), 724); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
