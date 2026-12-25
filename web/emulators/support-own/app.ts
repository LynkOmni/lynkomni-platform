/** LynkSupport as a business's own help desk (SUPPORT, 2026-12-25): app.lynkomni.com/support-desk on the owner's phone. Your look, the plan and
 *  the page customers see come from the working engine (ts/src/supportplan.ts) and are drawn only by ts/src/supportownview.ts. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import type { SpLook, SpTier } from "../../../ts/src/supportplan.js";
import { newSowState, supportOwnAct, supportOwnHtml, supportOwnInput } from "../../../ts/src/supportownview.js";
import { visitorAct } from "../../../ts/src/supportvisit.js";
import { wireEmails } from "../../../ts/src/emailfield.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const STAGES = ["look_free", "look_plus", "name_taken", "unreadable_colour", "plan_free", "plan_near_limit", "plan_over", "plan_moving_down", "customer_page", "visitor_answered", "visitor_account"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "look_free", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const sample = (): SpLook => ({ brand: "main", name: "Kivu Fresh Market", colour: "#0F766E", welcome: { [W.htmlLang()]: t("sow_welcome_hint") }, footer: [], address: "", powered: true, assistant: "" });
let V = newSowState("free", { brand: "main", name: "Kivu Fresh Market", colour: "#0F766E", welcome: {}, footer: [], address: "", powered: true, assistant: "" });

function page(): string {
  V.online = S.online; const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96), num = new Intl.NumberFormat(C.locale());
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">app.lynkomni.com/support-desk</span></div><div class="tbody">
    <div class="thead">${logo}</div><h1>${esc(t("sow_heading"))}</h1>
    <div class="twait" data-wait-area data-shape="form">${supportOwnHtml({ t, esc, lang: W.htmlLang(), num: (n) => num.format(n) }, V)}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = "app.lynkomni.com/support-desk";
  const again = el.querySelector(".tbody"); if (again) again.scrollTop = top;
  wireNotices(el); wireEmails(el, { t, onEmail: (_id, v) => { V.ask.email = v; } });
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83
}
/** A state of the page for review, made by the engine's own steps. */
function stage(k: Stage): void {
  S.stage = k; const tier: SpTier = k === "look_free" || k === "plan_free" ? "free" : k === "plan_moving_down" ? "max" : "plus"; V = newSowState(tier, sample());
  V.used = { helpers: 2, tickets_a_month: 41, assistant_solves_a_month: 12, teams: 1, ready_answers: 8, articles: 6, brands: 1 };
  if (k.startsWith("look") || k === "name_taken" || k === "unreadable_colour") {
    if (k === "name_taken") { V.now.name = "LynkSupport"; supportOwnAct(V, "sow:save"); }
    if (k === "unreadable_colour") V.now.colour = "#FFF59D";
    if (k === "look_plus") { V.now.powered = false; V.now.footer = [t("sow_footer_hint")]; V.now.assistant = "Kivu Guide"; supportOwnAct(V, "sow:save"); }
  } else V.tab = k.startsWith("plan") ? "plan" : "page";
  if (k === "plan_near_limit") Object.assign(V.used, { helpers: 5, tickets_a_month: 1720 });
  if (k === "plan_over") Object.assign(V.used, { helpers: 5, tickets_a_month: 2140 });
  if (k === "plan_moving_down") { Object.assign(V.used, { helpers: 80, tickets_a_month: 2500, teams: 12, brands: 3 }); V.open = 900; V.other = "plus"; }
  if (k === "visitor_answered" || k === "visitor_account") { V.ask.text = k === "visitor_account" ? "LOCASE-2101-7710-0042" : t("sup_text_hint"); V.ask.email = { text: "name@example.com", valid: true }; visitorAct(V.ask, "sv:send"); }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "look_free"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); stage("look_free");
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && (visitorAct(V.ask, b.dataset["act"] ?? "") || supportOwnAct(V, b.dataset["act"] ?? ""))) draw(); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.dataset["in"] === "sv:text") V.ask.text = i.value; else if (i.matches("input:not([type=checkbox]), textarea")) supportOwnInput(V, W.htmlLang(), i.dataset["in"] ?? "", i.value); });
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (i.matches("select, input[type=checkbox]") ? supportOwnInput(V, W.htmlLang(), k, i.value, i.checked) === "chosen" : /^sow:(name|code|welcome|footer|assist)$/.test(k)) draw(); });
  $("#panel").addEventListener("change", (e) => {
    const lang = S.lang; if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel();
    if (S.lang !== lang) stage(S.stage); else draw();                               // the sample is made again in the new language
    fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400);
  });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
