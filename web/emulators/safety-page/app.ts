/** The safety page (build section 6, LynkSafety): lynkomni.com/safety, for anyone, signed in or not. Report anything unsafe, false or
 *  unfair, follow your own reports, and read decisions about you with a way to ask for another look. Everything comes from the working
 *  engine (ts/src/safetylive.ts) and is drawn by the shared view (ts/src/safetyview.ts) with the one report form every other screen uses (ts/src/reportform.ts). */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { LiveSafety } from "../../../ts/src/safetylive.js";
import type { SaTarget } from "../../../ts/src/safetylive.js";
import { newSfForm, reportOnline } from "../../../ts/src/reportform.js";
import { safetyArticleText, safetyAct, safetyInput, safetyPageHtml } from "../../../ts/src/safetyview.js";
import { szYearHtml } from "../../../ts/src/safetyyear.js";
import type { SzYear } from "../../../ts/src/safetydesk.js";
import type { SfLook } from "../../../ts/src/reportform.js";
import type { SfState } from "../../../ts/src/safetyview.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { easyAct, ReadAloud } from "../../../ts/src/readaloud.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
const STAGES = ["visitor", "from_an_offer", "danger", "sent", "by_number", "my_reports", "on_hold", "decision", "asking_again", "looked_again", "account_closed", "staying_safe", "yearly_report"] as const;
type Stage = (typeof STAGES)[number];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "visitor", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const NOW = Math.floor(Date.now() / 86_400_000) * 1440 + 600;                      // today, 10:00 UTC
/** The country's emergency numbers, only from its pack and only when read from an official source (tools/country_safety.py). */
const emergency = (): { country: string; numbers: readonly string[] } => { const p = C.pack(); let name = p.name; try { name = new Intl.DisplayNames([W.htmlLang()], { type: "region" }).of(p.code) ?? p.name; } catch { /* the pack's own name */ } return { country: name, numbers: p.em ?? [] }; };
const look = (): SfLook => ({ t, esc, emergency: emergency(), lang: W.htmlLang(), when: (at) => new Intl.DateTimeFormat(C.locale(), at - V.now > 14 * 1440 ? { day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at * 60_000) });
/** Sample numbers in the real format's shape; real ones come only from the cloud. */
let minted = 0;
const make = (): LiveSafety => { minted = 0; return new LiveSafety([{ id: "ines", desk: "safety" }, { id: "omar", desk: "safety" }, { id: "li", desk: "safety" }, { id: "sam", desk: "security" }], () => `LORPT-SAMPLE-${++minted}`, (code) => `LO${code}-`); };
let H = make();
const V: SfState = { account: "", now: NOW, online: true, form: newSfForm(), appeal: "", why: "", missing: false, waiting: [], check: "", checked: "", helpOpen: "", aloud: new ReadAloud(() => draw()) };
/** LynkOmni's yearly reports that two people approved (sample figures; the staff desk makes them, ts/src/safetydesk.ts). */
let YEARS: SzYear[] = [];
const yearSample = (): SzYear => ({ year: new Date(NOW * 60_000).getUTCFullYear() - 1, edition: 1, reason: "", yes: ["a", "b"], day: Math.floor(NOW / 1440) - 200, totals: { reports: 412, byReason: { scam: 121, fake: 74, counterfeit: 63, spam: 58, untrue: 41 }, decisions: { no_action: 158, warn: 61, hide: 47, remove: 112, limit: 19, close_account: 8 }, medianHours: 19, appeals: 37, restored: 11 } });
const yearHtml = (): string => YEARS.length ? `<section class="sfr-sec sfr-year"><h2>${esc(t("sz_year"))}</h2><p class="sfr-note">${esc(t("sfr_sample"))}</p>${szYearHtml({ t, esc, lang: C.locale() }, YEARS[0]!)}</section>` : "";
const item = (owner: string): SaTarget => ({ kind: "offer", ref: "LOLST-SAMPLE-1", label: t("sfr_x_item"), owner, lang: S.lang });

function page(): string {
  V.online = S.online; reportOnline(H, V); const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96);
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">lynkomni.com/safety</span></div><div class="tbody">
    <div class="thead">${logo}</div><h1>${esc(t("sfr_heading"))}</h1>
    <div class="twait" data-wait-area data-shape="form">${safetyPageHtml(H, look(), V)}${yearHtml()}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = "lynkomni.com/safety";
  const again = el.querySelector(".tbody"); if (again) again.scrollTop = top;
  wireNotices(el);
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83
}
/** A state of the page for review, made by the engine's own steps. */
function stage(k: Stage): void {
  S.stage = k; H = make(); V.aloud!.stop(); Object.assign(V, { account: k === "visitor" || k === "danger" || k === "by_number" ? "" : "ama", form: newSfForm(), appeal: "", why: "", missing: false, waiting: [], check: "", checked: "", helpOpen: k === "staying_safe" ? "meet_buyer" : "" });
  const at = NOW - 600;
  if (k === "from_an_offer" || k === "sent") V.form = newSfForm(item("kofi"));
  YEARS = k === "yearly_report" ? [yearSample()] : [];
  if (k === "danger") V.form.reason = "danger";
  if (k === "sent") { V.form.reason = "counterfeit"; safetyAct(H, V, "sfr:send"); }
  if (k === "by_number") { V.check = V.checked = H.report({ reporter: "", target: item("kofi"), reason: "scam", text: "", at }).id ?? ""; H.take("sam", "case1", at + 30); }
  if (k === "my_reports") {
    H.report({ reporter: "ama", target: item("kofi"), reason: "counterfeit", text: "", at }); H.take("ines", "case1", at + 5); H.decide("ines", "case1", { decision: "remove", rule: "counterfeit", facts: t("sfr_x_facts") }, at + 60);
    H.report({ reporter: "ama", target: { ...item("obi"), ref: "LOLST-SAMPLE-2" }, reason: "scam", text: "", at: at + 200 }); H.take("sam", "case2", at + 210);
    H.report({ reporter: "ama", target: { ...item("obi"), ref: "LOLST-SAMPLE-3" }, reason: "untrue", text: "", at: at + 300 });
  }
  if (k === "on_hold" || k === "decision" || k === "asking_again" || k === "looked_again" || k === "account_closed") {
    H.report({ reporter: "", target: item("ama"), reason: k === "on_hold" ? "illegal" : "counterfeit", text: "", at }); H.take("ines", "case1", at + 5);
    if (k === "on_hold") H.hold("ines", "case1", "hide_from_search", at + 6);
    else if (k === "account_closed") { H.decide("ines", "case1", { decision: "close_account", rule: "counterfeit", facts: t("sfr_x_facts") }, at + 60); H.second("omar", "case1", true, at + 90); }
    else H.decide("ines", "case1", { decision: "remove", rule: "counterfeit", facts: t("sfr_x_facts") }, at + 60);
    if (k === "asking_again") V.appeal = "case1";
    if (k === "looked_again") { H.appeal("ama", "case1", t("sfr_appeal_hint"), at + 100); H.answerAppeal("li", "case1", true, t("sfr_x_restored"), at + 300); }
  }
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "visitor"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); stage("visitor");
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; const a = b.dataset["act"] ?? "";
    if (easyAct(a)) { draw(); return; }
    if (a.startsWith("ra:")) V.aloud!.press(a.slice(3), safetyArticleText(t, a.slice(3)), W.htmlLang()); else if (safetyAct(H, V, a)) draw(); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  const kept = (e: Event): void => { const i = e.target as HTMLInputElement, k = i.dataset?.["in"] ?? ""; if (k.startsWith("sfr:") && safetyInput(V, k, i.value, i.checked)) draw(); };
  document.addEventListener("input", (e) => { if ((e.target as HTMLElement).matches("input:not([type=checkbox]), textarea")) kept(e); });
  document.addEventListener("change", (e) => { if ((e.target as HTMLElement).matches("select, input[type=checkbox]")) kept(e); });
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
