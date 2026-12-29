/** LynkVCard as a real card (42 J build section 3; CLAUDE.md LynkVCard rules). The four tier faces from visuals/cards.py flip
 *  to their backs. Freeze is the only action that may queue offline, and the card is shown frozen only when the issuer confirms.
 *  Card details are never sent to this screen: after a fresh check they appear only inside the licensed issuer's secure display,
 *  for a short time, and never offline. Cards stay "Coming to your country soon" until an issuer is signed there. */
import { anyDeviceHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import type { UserState } from "../../../ts/src/pos.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, reducedMotion, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { cardFormFields, cardName, cardWord } from "../../../ts/src/devicekit.js";
import { watchNames } from "../../../ts/src/names.js";
import { codeFieldHtml, wireCodes } from "../../../ts/src/codefield.js";
import { wireNotices } from "../../../ts/src/errorbox.js";
import { eyeOnlyHtml, eyeWords } from "../../../ts/src/eye.js";
import { deviceTrail, wireSystemBack, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { stepUpHtml, stepUpOpen, waysAct, waysInput, waysStart, waysTyped, type WaysLook } from "../../../ts/src/waysview.js";

interface Card { face: string; front: string; front_alt: string; back: string; back_alt: string; price_usd: number; limits: Record<string, unknown> }
interface Sample { front: string; front_alt: string; back: string; back_alt: string }
declare const DATA: Build & { cards: Record<string, Card>; nearLimit: { svg: string; alt: string }; samples: Record<string, Sample> };
/** MASTER UPDATE section 3: the card group on the card screens, the twelve sample cards and "Get a card" on the sandbox partners. */
const GROUPS = ["prepaid", "debit", "credit"] as const;
const FACES = ["edge", "hub", "core", "omni"] as const;
const G = { group: "prepaid" as (typeof GROUPS)[number], sample: "" as string, ask: "prepaid" as (typeof GROUPS)[number], sent: "" as "" | "sent" | "confirmed" | "failed" };
const TIERS = ["free", "plus", "pro", "max"] as const;
const DETAILS_S = 30;            // the issuer's secure display hides the details again after a short time
const S: PanelState & { flipped: boolean; freeze: "none" | UserState; frozen: boolean; details: number; near: boolean; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "pro", country: "", realUser: false, practice: false, dark: false, lang: "en", flipped: false, freeze: "none", frozen: false, details: 0, near: false, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
/** Showing the card's details is a crucial action (PASSWORD UPDATE 107): the shared step-up card asks, never a box of this page. */
const nowS = (): number => Math.floor(Date.now() / 1000);
let WY_SEED = 20261222;
const wySample = (k: number): number => { WY_SEED = (WY_SEED * 1103515245 + 12345) % 2147483648; return Math.floor((WY_SEED / 2147483648) * k); };   // sample codes only
const WY = waysStart(nowS(), wySample);
const wyLook = (): WaysLook => ({ lang: S.lang, t, icon, when: () => "", num: (n) => { try { return new Intl.NumberFormat(S.lang).format(n); } catch { return String(n); } },
  btn: { primary: "primary", secondary: "secondary" }, phoneField: () => "", emailField: () => "", codeField: (id, label) => codeFieldHtml({ t, lang: S.lang }, { id, label, value: "" }) });
const closePrivate = (): void => { S.details = 0; WY.step = null; };          // nothing about the card's details stays behind
const card = (): Card => DATA.cards[S.tier] ?? (DATA.cards["free"] as Card);
const issuerReady = (): boolean => !S.realUser;       // no issuer is signed in any country yet (provider ledger: vcard_issuer)

function drawCard(): void {
  if (G.sample) {                                  // a sample card (Get a card, the store): labelled SAMPLE on the picture itself
    const sm = DATA.samples[G.sample]; if (!sm) return;
    $("#front").innerHTML = `<div role="img" aria-label="${esc(sm.front_alt)}">${sm.front}</div>`;
    $("#back").innerHTML = `<div role="img" aria-label="${esc(sm.back_alt)}">${sm.back}</div>`;
    $("#card").classList.toggle("flipped", S.flipped); $("#card").classList.remove("is-frozen"); return;
  }
  const c = card(); const front = S.tier === "pro" && S.near ? DATA.nearLimit : { svg: c.front, alt: c.front_alt };
  $("#front").innerHTML = `<div role="img" aria-label="${esc(front.alt)}">${front.svg}</div>${S.frozen ? `<span class="frozen">${esc(t("frozen"))}</span>` : ""}`;
  $("#back").innerHTML = `<div role="img" aria-label="${esc(c.back_alt)}">${c.back}</div>`;
  $("#card").classList.toggle("flipped", S.flipped); $("#card").classList.toggle("is-frozen", S.frozen);
}
function app(): string {
  if (!issuerReady()) return `<div class="soon"><h2>LynkVCard</h2><p>${esc(t("coming_soon"))}</p><button class="secondary" data-act="notify" ${notified ? "disabled" : ""}>${esc(notified ? t("saved") : t("notify_me"))}</button></div>`;
  const c = card(); const cap = c.limits["monthly_cap_usd"];
  const freezeLine = S.freeze === "none" ? "" : S.freeze === "confirmed" ? "" : `<p class="note">${esc(t("freeze_requested"))} ${chip(S.freeze)}</p>`;
  const details = S.details > 0 ? `<div class="issuer" role="region" aria-label="${esc(t("show_details"))}"><p class="note">${esc(t("details_secure"))}</p><p class="note" id="secs">${S.details}s</p><button class="secondary" data-act="hidedetails">${esc(t("close"))}</button></div>` : "";
  const face = FACES[(TIERS as readonly string[]).indexOf(S.tier)] ?? "edge";
  const gallery = `<h3>${esc(t("vc_twelve"))}</h3><div class="gallery" role="group" aria-label="${esc(t("vc_twelve"))}">${FACES.map((f) => GROUPS.map((g) => { const sm = DATA.samples[`${f}-${g}`]; return sm ? `<button class="thumb${G.sample === `${f}-${g}` ? " on" : ""}" data-act="sample:${f}-${g}" aria-label="${esc(cardName(g, f))}, ${esc(cardWord(g))}"><span aria-hidden="true">${sm.front}</span><span class="tl">${esc(cardName(g, f))}</span></button>` : ""; }).join("")).join("")}</div>`;
  const form = G.sent === "sent" ? `<p class="note">${esc(t("card_sent"))} ${chip("sent")}</p>` : G.sent === "confirmed" ? `<p class="note">${esc(t("card_confirmed"))} ${chip("confirmed")}</p>` : G.sent === "failed" ? `<p class="note">${esc(t("vc_failed"))} ${chip("failed")}</p>`
    : `<label class="fieldrow"><span>${esc(t("card_which"))}</span><select data-act-change="ask">${GROUPS.map((g) => `<option value="${g}" ${G.ask === g ? "selected" : ""}>${esc(cardName(g, face))} · ${esc(cardWord(g))}</option>`).join("")}</select></label>
      <ul class="fields">${cardFormFields(G.ask).filter((f) => f !== "holder" && f !== "form").map((f) => `<li>${esc(t(`card_f_${f}`))}</li>`).join("")}</ul>${G.ask === "credit" ? `<p class="note">${esc(t("card_lender"))}</p>` : ""}
      <button class="primary" data-act="getcard" data-wait ${S.online ? "" : "disabled"}>${esc(t("card_send"))}</button>${S.online ? "" : `<p class="note">${esc(t("online_only"))}</p>`}`;
  const getCard = `<h3>${esc(t("card_get"))}</h3>${form}`;
  if (G.sample) return `<h2>${esc(cardName(G.sample.split("-")[1] ?? "prepaid", G.sample.split("-")[0] ?? "edge"))}</h2><p class="note">${esc(t("vc_sample_note"))}</p><div class="row"><button class="secondary" data-act="flip">↻ ${esc(t("flip_card"))}</button><button class="secondary" data-act="sample:">${esc(t("vc_my_card"))}</button></div>${gallery}${getCard}`;
  return `<h2>${esc(cardName(G.group, face))}</h2><p class="note">${esc(cardWord(G.group))}${G.group === "credit" ? ` · ${esc(t("card_lender"))}` : ""}</p><p class="note">${esc(t("placeholder_limits"))} ${typeof cap === "number" ? esc(t("vc_month", { amount: C.money(cap * 100, "USD") })) : ""}</p>
    <div class="row"><button class="primary" data-act="freeze">${icon("ui-lock")}${esc(t(S.frozen ? "unfreeze_card" : "freeze_card"))}</button><button class="secondary" data-act="flip" aria-label="${esc(t("flip_card"))}">↻ ${esc(t("flip_card"))}</button></div>${freezeLine}
    <div class="secretrow"><span>${esc(t("vc_my_card"))}</span><span class="lo-eyebox lo-eyeval"><span dir="ltr" aria-hidden="true">•••• •••• •••• ••••</span>${eyeOnlyHtml({ id: "card-details", act: S.details > 0 ? "hidedetails" : "details", on: S.details > 0, words: { show: t("show_details"), hide: eyeWords(t, t("vc_my_card")).hide }, ...(S.online ? {} : { off: t("online_only") }) })}</span></div>${S.online ? "" : `<p class="note">${esc(t("online_only"))}</p>`}${details}
    ${WY.step ? stepUpHtml(wyLook(), WY) : ""}${gallery}${getCard}`;
}
const WAIT = new PageWait();
/** Back and Forward (NAVIGATION UPDATE 102): the person's own card and each sample card are places of the card page. The step-up
 *  card and the details are pop-ups, so Back on a phone closes them first, and Forward never brings the details back. */
const PLACE = { get sample() { return G.sample; }, set sample(v) { closePrivate(); G.sample = v; }, get flipped() { return S.flipped; }, set flipped(v) { S.flipped = v; } };
let TRAIL: ScreenTrail<Partial<typeof PLACE>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => ({ id: G.sample || "mine", path: "/cards", ...(G.sample ? { step: G.sample } : {}) }), state: PLACE, keys: ["sample", "flipped"],
    draw: () => draw(), device: "phone", popup: () => (WY.step ? "step_up" : S.details > 0 ? "details" : null), closePopup: () => { closePrivate(); draw(); } });
  wireSystemBack($("#screen"), () => TRAIL?.back());
}
function draw(): void { drawCard(); const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = `<div data-wait-area data-wrap data-shape="record">${app()}</div>`; wireCodes(el, { t, lang: S.lang }); wireNotices(el); pageWaiting(WAIT, S, el, t, draw); TRAIL?.seen(); }
function act(a: string): void {
  if (a.startsWith("wy:")) {
    WY.now = nowS(); WY.online = S.online;
    const r = waysAct(WY, a, wySample);
    if (r.go === "carddetails" && S.online && !G.sample) { S.details = DETAILS_S; LOG.emit("StepUpPassed", { purpose: "card_details" }, "server"); }
    draw(); return;
  }
  if (a === "hidedetails") closePrivate();
  if (a === "flip") S.flipped = !S.flipped;
  if (a.startsWith("sample:")) { G.sample = a.slice(7); S.flipped = false; closePrivate(); }
  if (a === "getcard" && S.online && !G.sent) {         // online only; the card appears only when the licensed partner confirms
    G.sent = "sent"; LOG.emit("CardRequested", { request_id: newId(), group: G.ask, tier: S.tier }, "device", "sent");
    window.setTimeout(() => { G.sent = S.fail ? "failed" : "confirmed"; if (!S.fail) G.group = G.ask; LOG.emit(S.fail ? "CardRequestFailed" : "CardRequestConfirmed", { group: G.ask, by: "partner" }, "server"); draw(); }, reducedMotion() ? 300 : 1400);
  }
  if (a === "freeze") {
    const want = !S.frozen;
    if (!want && !S.online) { S.freeze = "none"; draw(); return; }       // only a freeze may queue offline; unfreezing needs the issuer now
    S.freeze = S.online ? "sent" : "queued";
    if (!S.online && want) LOG.emit("VirtualCardFreezeIntentQueued", { card: CARD, nonce: newId() }, "device", "queued");   // offline: an intent, not a freeze
    const answer = (): void => { if (!S.online) return; S.freeze = S.fail ? "failed" : "confirmed"; if (!S.fail) { S.frozen = want; LOG.emit(want ? "VirtualCardFrozen" : "VirtualCardUnfrozen", { card: CARD }, "server"); } draw(); };
    if (S.online) window.setTimeout(answer, reducedMotion() ? 300 : 1600); else pendingFreeze = answer;
  }
  if (a === "details" && S.online) { S.details = 0; stepUpOpen(WY, "card_details", "go:carddetails"); }
  if (a === "notify") notified = true;
  draw();
}
let pendingFreeze: (() => void) | null = null;
let notified = false;
const CARD = "LOVC-····";      // the card's public id from core/ids.py, masked; the card number never reaches this screen
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "plan", "country", "real", "dark", "lang"], S, W, C, { tiers: TIERS }) + anyDeviceHtml(t) + turnFixedHtml(t, "turn_fixed_card");
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["free", "plus", "pro", "max", "back", "near-limit", "freezing", "frozen", "step-up", "details", "sample", "coming-soon"], (k) => {
    S.flipped = false; S.near = false; closePrivate(); S.realUser = false; G.sample = "";
    if ((TIERS as readonly string[]).includes(k)) S.tier = k as (typeof TIERS)[number];
    if (k === "back") S.flipped = true; if (k === "near-limit") { S.tier = "pro"; S.near = true; }
    if (k === "freezing") { S.freeze = "sent"; S.frozen = false; } if (k === "frozen") { S.freeze = "confirmed"; S.frozen = true; }
    if (k === "step-up") stepUpOpen(WY, "card_details", "go:carddetails"); if (k === "details") S.details = DETAILS_S; if (k === "sample") G.sample = "edge-prepaid"; if (k === "coming-soon") S.realUser = true; panel(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  $("#card").addEventListener("click", () => act("flip"));
  $("#screen").addEventListener("input", (e) => { const el = e.target as HTMLInputElement; const f = el.dataset["in"]; if (f?.startsWith("wy:")) { waysInput(WY, f, el.value, el.checked); waysTyped(document, WY, f, t); } });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (el.dataset["actChange"] === "ask") { G.ask = GROUPS.find((g) => g === el.value) ?? "prepaid"; draw(); } });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA, { tiers: TIERS })) panel(); if (S.online && pendingFreeze) { const f = pendingFreeze; pendingFreeze = null; S.freeze = "sent"; window.setTimeout(f, 800); } if (!S.online || !issuerReady()) closePrivate(); draw(); });
  window.setInterval(() => { S.ticks += 1; if (S.details > 0 && S.ticks % 3 === 0) { S.details = Math.max(0, S.details - 1); const n = document.getElementById("secs"); if (S.details > 0 && n) n.textContent = `${S.details}s`; else draw(); } LOG.tick(S.online, false, S.ticks, () => undefined); }, 333);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 700);
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
