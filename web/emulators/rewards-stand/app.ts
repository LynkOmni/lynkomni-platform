/** The LynkRewards stand (build section 14; emulator rewards.stand): a small customer-facing screen on the counter. A member's own phone reads
 *  its code and says yes there, then points, stamps and rewards show for a short time, never a name; a person with no phone takes a paper card
 *  (ts/src/rewardstand.ts). It has no staff side, so it has no PIN. The box beside it plays a phone and a card. Sample data only. */
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, randomBelow, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { turnDevice } from "../../../ts/src/turn.js";
import { brandMark } from "../../../ts/src/brand.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { qrSvg } from "../../../ts/src/qr.js";
import { noticeHtml } from "../../../ts/src/errorbox.js";
import { watchNames } from "../../../ts/src/names.js";
import { fromDayNumber } from "../../../ts/src/books.js";
import { rwAddDays } from "../../../ts/src/rewardslive.js";
import { rwDay, rwSample, rwSay } from "../../../ts/src/myrewards.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import { LiveRewardStand, RS_READ_AT } from "../../../ts/src/rewardstand.js";

declare const DATA: Build;
const S: PanelState & { ticks: number } = { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", ticks: 0 };
/** What this visitor chose, for this visit only: a language, the step they are at, a message, the reward they look at, and a printed card. */
let visit = "", step: "" | "card" | "sure" | "ready" = "", note = "", chosen = "", ready = "", printed = "";
const lang = (): string => visit || S.lang, W = new Words(DATA.i18n, lang), t = W.t, OWN = new Words(DATA.i18n, () => S.lang);
const C = new Country(DATA, () => S.country, lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(OWN.t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, OWN.t("no_events")); });
const now = (): number => Math.floor(Date.now() / 1000), today = (): string => fromDayNumber(Math.floor(Date.now() / 86_400_000)), rand = (n: number): string => Array.from({ length: n }, () => "ABCDEFGHJKMNPQRSTVWXYZ23456789"[randomBelow(30)]).join("");
const make = (): LiveRewardStand => { const s = rwSample(today(), 100)[0]!; return new LiveRewardStand(s.R, now, today, rand, () => S.online, (a, b, c) => s.O!.redeem(a, b, c)); };
let R = make();
const btn = (a: string, word: string, main = false, name = ""): string => `<button type="button"${main ? ' class="primary"' : ""} data-act="${a}"${name ? ` aria-label="${esc(`${t(word)}: ${name}`)}"` : ""}>${esc(t(word))}</button>`;
const WHY: Record<string, [string, string]> = { card: ["rs_e_card", "rs_card_hold"], locked: ["rs_e_locked", "rs_at_counter"], cards: ["rs_e_cards", "rs_at_counter"], full: ["rs_e_cards", "rs_at_counter"], code: ["rs_e_code", "rs_scan"], few: ["rw_why_few", "rs_end"], none_left: ["rw_why_none_left", "rs_end"], level: ["rw_why_level", "rs_end"], each: ["rw_why_each", "rs_end"], offline: ["rs_offline", "rs_at_counter"] };
const said = (): string => { const w = WHY[note]; return w ? (note === "offline" ? noticeHtml(t, { level: "info", text: t(w[0]) }) : noticeHtml(t, { level: "error", text: t(w[0]), how: t(w[1]) })) : ""; };

function langHtml(): string { return `<label class="qslang"><span>${esc(t("language"))}</span><select data-in="rslang" data-own-from="languages">${Object.entries(DATA.i18n).map(([k, p]) => `<option value="${esc(k)}" lang="${esc(k)}"${k === lang() ? " selected" : ""}>${esc(p.native)}</option>`).join("")}</select></label>`; }
function welcome(): string {
  const mark = `${brandMark(DATA.brand.places, "customer-welcome", S.dark, "cmark")}<h2>${esc(t("rw_s_shop"))}</h2>`;
  if (step === "card") return `<div class="qs">${mark}${said()}<p>${esc(t("rs_card_hold"))}</p>${btn("home", "rs_no")}</div>`;
  const code = S.online ? `<div class="qsqr">${qrSvg(`https://${RS_READ_AT}#${R.code()}`, t("rs_scan"), esc)}</div><p>${esc(t("rs_scan"))}</p><p class="sub">${esc(t("rs_scan_why"))}</p>` : `<p>${esc(t("rs_offline"))}</p>`;
  return `<div class="qs" data-wait-area data-shape="text">${mark}<p><strong>${esc(t("rs_see"))}</strong></p>${said()}${code}<div class="two">${btn("have", "rs_have_card")}${btn("new", "rs_new_card")}</div></div>`;
}
function screen(): string {
  const v = R.visit; if (!v) return `${langHtml()}${welcome()}`;
  const d = today(), p = R.R.programme, have = R.R.balance(v.m.person, d), say = (s: string): string => rwSay(t, s), until = (x: string): string => t("rw_until", { day: rwDay(lang(), x) });
  const foot = `<div class="two">${btn("end", "rs_end", true)}</div>`;
  if (step === "sure") { const r = p.rewards!.find((x) => x.id === chosen)!; return `${langHtml()}<div class="qs"><h2>${esc(say(r.name))}</h2><p>${esc(t("rs_sure", { n: r.cost }))}</p><div class="two">${btn("yes", "rs_yes", true)}${btn("no", "rs_no")}</div></div>`; }
  if (step === "ready") { const x = R.R.vouchers.get(ready)!; return `${langHtml()}<div class="qs" role="status"><span class="bigcheck">${icon("ui-check")}</span><h2>${esc(say(x.what))}</h2><p>${esc(t("rs_ready"))}</p><bdi class="vcode qsum">${esc(x.id)}</bdi><p class="sub">${esc(until(x.until))}</p>${btn("end", "rs_end", true)}</div>`; }
  const level = v.m.level >= 0 ? `<p class="sub rshead">${esc(t("rw_level", { level: say(p.levels![v.m.level]!.name) }))}</p>` : "";
  const stamps = (p.stamps ?? []).map((c) => { const k = v.m.stamps[c.id] ?? 0; return `<p>${esc(t("rw_stamps_of", { reward: say(c.reward), n: k, all: c.need }))}</p><div class="dots" aria-hidden="true">${Array.from({ length: c.need }, (_, i) => `<i${i < k ? ' class="on"' : ""}>${i < k ? icon("ui-check") : ""}</i>`).join("")}</div>`; }).join("");
  const mine = R.R.mine(v.m.person, d).map((x) => `<li><span><strong>${esc(say(x.what))}</strong><span class="sub">${esc(until(x.until))}</span></span><bdi class="vcode">${esc(x.id)}</bdi></li>`).join("");
  const rewards = (p.rewards ?? []).map((r) => `<li><span><strong>${esc(say(r.name))}</strong><span class="sub">${esc(t(have >= r.cost ? "rw_costs" : "rw_costs_more", { n: r.cost, more: r.cost - have }))}</span></span>${have >= r.cost ? btn(`take:${r.id}`, "rw_get", false, say(r.name)) : ""}</li>`).join("");
  return `${langHtml()}<div class="qs rs"><div class="rshead"><p class="qsum">${esc(t("rw_points_n", { n: have }))}</p>${level}</div>${said()}${printed ? noticeHtml(t, { level: "success", text: `${t("rs_card_ready")} ${t("rs_card_why")}` }) : ""}${stamps}
    ${mine ? `<h3>${esc(t("rw_vouchers"))}</h3><ul role="list" data-order="fixed" data-why="time_size">${mine}</ul>` : ""}${rewards ? `<h3>${esc(t("rw_rewards"))}</h3><ul role="list" data-order="fixed" data-why="time_size">${rewards}</ul>` : ""}${foot}</div>`;
}
/** A phone and a paper card, played by the tester: what they do reaches the stand as it would through the cloud. */
function box(): string {
  const o = OWN.t, off = S.online ? "" : ` disabled data-why="${esc(o("fd_go_online"))}"`;
  return `<strong>${esc(o("rs_box_phone"))}</strong><button type="button" data-act="phone:amina"${off}>${esc(o("rs_box_read"))}</button><button type="button" data-act="phone:new"${off}>${esc(o("rs_box_new"))}</button><strong>${esc(o("rs_box_card"))}</strong><button type="button" data-act="show">${esc(o("rs_box_show"))}</button><button type="button" data-act="wrong">${esc(o("rs_box_wrong"))}</button>`;
}
/** A stand works by touch or by its buttons alone (arrows, OK and Back). */
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t: OWN.t, icon, screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { act(step === "sure" || step === "ready" ? "no" : R.visit ? "end" : "home"); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
/** The device side of the Emulator Panel (ts/src/emkit.ts, build section 3A). */
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "rewards.stand", "Rewards stand", { short_side: 600, touch: true, speaker: true, camera: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
const KW = wireKit(KIT, { t: OWN.t, icon: (id) => icon(id), online: () => S.online, redraw: () => draw() });
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".qsbody"), screens: [$("#screen")], turn: S.turn, width: 720, sidewaysWidth: 960, shape: { width: 800, height: 1280, device: "tablet" } }, REFIT);
let seen = false;
function draw(): void {
  const el = $("#screen"); DEV.draw(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = (R.visit || step ? VE.html({ t, num: (n) => new Intl.NumberFormat(document.documentElement.lang || "en").format(n), icon, logo: "", touch: DM.touch(), still: true, cards: [] }) : "") || screen(); seen = !!R.visit;
  const bx = $("#box"), pp = $("#paper"); applyRoot(bx, OWN); bx.innerHTML = box(); pp.hidden = !printed; applyRoot(pp, W); pp.innerHTML = printed ? `<span data-names="off">${esc(t("rw_s_shop"))}</span>${qrSvg(printed, t("rs_box_card"), esc)}<b dir="ltr">${esc(printed)}</b><span>${esc(t("rs_card_why"))}</span>` : "";
  turnNow(); KW.after(el);
}
/** The end of a visit: nothing of it stays on the stand, the language included. */
const over = (): void => { R.end(); visit = ""; step = ""; note = ""; chosen = ""; ready = ""; printed = ""; };
/** The visit ends by itself when nobody touches the stand any more (ts/src/visitend.ts); the start stays, because the code on it is for the next person. */
const VE = new VisitEnd({ now: Date.now, place: () => "visit", busy: () => !R.visit && !step, draw: () => draw(), end: () => { over(); draw(); } });
let kept = "";                                                                                       // the last card, in the tester's hand
function did(r: { ok: boolean; why?: string }): void { note = r.ok ? "" : r.why ?? "code"; KIT.press(r.ok ? "confirm" : "error"); }
function act(a: string): void {
  if (VE.act(a)) return; const [k = "", v = ""] = a.split(":"); note = "";
  if (k === "phone") { const p = v === "new" ? `guest-${rand(6)}` : v; over(); did(R.sayYes(p, "", R.code(), true)); }
  else if (k === "have") step = "card"; else if (k === "home") step = "";
  else if (k === "new") { const r = R.newCard(); did(r); if (r.code) printed = kept = r.code; }
  else if (k === "show" || k === "wrong") { const had = k === "show" ? kept || (kept = sampleCard()) : "AAAA-BBBB-CCCC"; over(); did(R.readCard(had)); step = note ? "card" : ""; }
  else if (k === "take") { chosen = v; step = "sure"; R.stay(); } else if (k === "no") { step = ""; R.stay(); }
  else if (k === "yes") { const r = R.take(chosen); did(r); step = r.ok ? "ready" : ""; ready = r.id ?? ""; } else if (k === "end") over();
  draw();
}
/** A card somebody already used: 3 purchases, so there is something on it. */
function sampleCard(): string { const c = R.newCard().code!, who = `card:${c.replace(/-/g, "")}`; for (let i = 0; i < 3; i++) R.R.sale(`C-${rand(6)}`, who, 2_500, rwAddDays(today(), -i)); R.end(); return c; }
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, OWN, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, OWN.t("no_events"));
  stateButtons($("#stateButtons"), ["welcome", "member", "new_member", "sure", "ready", "hold_card", "unknown_card", "locked", "new_card", "still_here", "offline"], (k) => {
    S.online = true; R = make(); kept = ""; over();
    if (["member", "sure", "ready", "still_here"].includes(k)) act("phone:amina"); if (k === "new_member") act("phone:new"); if (k === "sure" || k === "ready") act("take:coffee"); if (k === "ready") act("yes");
    if (k === "hold_card") step = "card"; if (k === "unknown_card") act("wrong"); if (k === "locked") for (let i = 0; i < 6; i++) act("wrong"); if (k === "new_card") act("new"); if (k === "still_here") VE.show("ask"); if (k === "offline") S.online = false; panel(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); VE.touch(); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["in"] === "rslang") { visit = el.value === S.lang ? "" : el.value; draw(); } });
  document.addEventListener("keydown", (e) => { VE.touch(); DEV.key(e); });
  $("#panel").addEventListener("change", (e) => { if (DEV.change(e.target as HTMLElement)) return; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); visit = ""; draw(); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); VE.tick(); if (VE.state === "live") R.stay(); if (seen && !R.visit) { over(); draw(); } }, 500);
  REFIT = fitRig($("#rig"), 720); turnNow();
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
