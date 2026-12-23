/** The help page (build section 6, LynkFAQ): what anyone sees at lynkomni.com/faq. A search box, an answer made only of the article's
 *  own sentences with the article named, and every question this reader may see, A to Z, each opened in place with Was this helpful?
 *  and Still stuck. Everything comes from the working engine (ts/src/helplive.ts) and is drawn by the shared view
 *  (ts/src/helpview.ts); the page holds no rule of its own. A visitor never sees a title meant for signed-in people or business
 *  staff. Offline, the page shows the articles saved on the device and says the day they were saved. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { LiveHelp } from "../../../ts/src/helplive.js";
import type { HlpAudience, HlpKind, HlpReader } from "../../../ts/src/helplive.js";
import { helpAct, helpPageHtml } from "../../../ts/src/helpview.js";
import type { HpLook, HpState } from "../../../ts/src/helpview.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";

declare const DATA: Build;
type Stage = "visitor" | "signed_in" | "staff" | "found" | "nothing" | "opened" | "what_was_wrong" | "stuck";
const STAGES: readonly Stage[] = ["visitor", "signed_in", "staff", "found", "nothing", "opened", "what_was_wrong", "stuck"];
/** Every article: its kind, who may read it and how many paragraphs its body has. Its words are hp_a_<id>_t, _s and _b1, _b2. */
const ARTICLES: readonly { id: string; kind: HlpKind; audience: HlpAudience; body: number }[] = [
  { id: "what_is", kind: "about", audience: "everyone", body: 2 }, { id: "offline", kind: "how_to", audience: "everyone", body: 1 },
  { id: "states", kind: "how_to", audience: "everyone", body: 1 }, { id: "money", kind: "money", audience: "everyone", body: 1 },
  { id: "device_keeps", kind: "account", audience: "everyone", body: 1 }, { id: "legal_name_why", kind: "account", audience: "everyone", body: 1 },
  { id: "legal_name_where", kind: "account", audience: "signed_in", body: 1 }, { id: "outside_sign_in", kind: "account", audience: "everyone", body: 1 },
  { id: "cant_sign_in", kind: "account", audience: "everyone", body: 1 }, { id: "lite", kind: "how_to", audience: "everyone", body: 1 },
  { id: "names", kind: "names", audience: "everyone", body: 1 }, { id: "report", kind: "safety", audience: "everyone", body: 1 },
  { id: "status_where", kind: "how_to", audience: "everyone", body: 1 }, { id: "reach_person", kind: "how_to", audience: "everyone", body: 1 },
  { id: "staff_pin", kind: "account", audience: "business_staff", body: 1 },
];
const S: PanelState & { stage: Stage; ticks: number } = { online: true, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", stage: "visitor", ticks: 0 };
const VISITOR: HlpReader = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
const V: HpState = { reader: VISITOR, q: "", asked: "", open: "", saying: "", stuck: "", online: true, packDay: "" };
const VOTES: { reader: HlpReader; id: string; yes: boolean; reason: string }[] = [];     // kept while the sample is rebuilt in another language
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const TODAY = new Date().toISOString().slice(0, 10);
const look = (): HpLook => ({ t, esc, lang: W.htmlLang(), today: TODAY,
  date: (d) => { try { return new Intl.DateTimeFormat(C.locale(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T12:00:00Z`)); } catch { return d; } } });

/** The articles in the reader's language, taken through the engine's own steps by sample staff (written, reviewed by an editor and,
 *  for money and safety, the claims reviewer, then published). The number of languages is a fact read from the build, never typed. */
function sample(): LiveHelp {
  const h = new LiveHelp({ wren: "writer", eda: "editor", cal: "claims_reviewer" }, { languages: String(Math.max(1, Object.keys(DATA.i18n).length - 1)) });
  for (const a of ARTICLES) {
    const body: string[] = []; for (let i = 1; i <= a.body; i += 1) body.push(t(`hp_a_${a.id}_b${i}`));
    h.write("wren", { id: a.id, kind: a.kind, service: "", audience: a.audience, title: t(`hp_a_${a.id}_t`), summary: t(`hp_a_${a.id}_s`), body });
    h.submit("wren", a.id); h.approve("eda", a.id); h.approve("cal", a.id); h.publish("eda", a.id, TODAY);
  }
  for (const v of VOTES) h.helpful(v.reader, v.id, v.yes, v.reason, TODAY);
  return h;
}
function page(): string {
  V.online = S.online; if (S.online || V.packDay === "") V.packDay = TODAY;
  const logo = brandMark(DATA.brand.places, "web-header", S.dark, "tlogo", 96);
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">lynkomni.com/faq</span></div><div class="tbody">
    <div class="thead">${logo}</div><h1>${esc(t("hp_heading"))}</h1>
    <div class="twait" data-wait-area data-shape="list">${helpPageHtml(sample(), look(), V)}</div>${appShortFooter(C)}</div>`;
}
function draw(): void {
  const el = $("#screen"), body = el.querySelector(".tbody"), top = body ? body.scrollTop : 0;
  el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = "lynkomni.com/faq";
  const again = el.querySelector(".tbody"); if (again) again.scrollTop = top;      // opening a question keeps the reader's place
  wireNotices(el);
  pageWaiting(WAIT, S, el, t, draw);                                               // PLACEHOLDER UPDATE 83
}
function act(a: string): void {
  if (!a.startsWith("hp:")) return;
  const h = sample(), parts = a.split(":");
  if (parts[1] === "yes") VOTES.push({ reader: V.reader, id: parts[2] ?? "", yes: true, reason: "" });
  if (parts[1] === "no") VOTES.push({ reader: V.reader, id: parts[3] ?? "", yes: false, reason: parts[2] ?? "" });
  if (helpAct(h, V, look(), a)) draw();
}
/** A state of the page for review: who is reading, and where they are in it. */
function stage(k: Stage): void {
  S.stage = k;
  const ana: HlpReader = { account: "ana", signedIn: true, businessStaff: false, partner: false, staff: false };
  V.reader = k === "visitor" || k === "nothing" ? VISITOR : k === "staff" ? { ...ana, account: "ben", businessStaff: true } : ana;
  V.q = ""; V.asked = ""; V.open = ""; V.saying = ""; V.stuck = "";
  if (k === "found") { V.q = t("hp_hint_search"); V.asked = V.q; }
  if (k === "nothing") { V.q = "zzzz qqqq"; V.asked = V.q; }
  if (k === "opened" || k === "what_was_wrong" || k === "stuck") V.open = "offline";
  if (k === "what_was_wrong") V.saying = "offline";
  if (k === "stuck") V.stuck = "offline";
  draw();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang", "turn"], S, W, C) + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), STAGES, (k) => stage((STAGES as readonly string[]).includes(k) ? (k as Stage) : "visitor"));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? "";
  panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  // typing is kept where the box is drawn from, and the page is never drawn again while a box is being typed in
  document.addEventListener("input", (e) => { const i = e.target as HTMLInputElement; if (i.dataset?.["in"] === "hp:q") V.q = i.value; });
  document.addEventListener("keydown", (e) => { const i = e.target as HTMLInputElement; if (e.key === "Enter" && i.dataset?.["in"] === "hp:q") { e.preventDefault(); V.q = i.value; act("hp:search"); } });
  document.addEventListener("submit", (e) => { e.preventDefault(); });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) panel(); draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);

/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
