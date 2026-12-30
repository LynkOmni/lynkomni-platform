/** The LynkVote room tablet (LynkVote, every option on screen, piece 5): a tablet in a hall, a school or an office, for one voter after
 *  another. A helper opens it with their own PIN, knows each person and lets them in: with a code the voter types here, or by handing the
 *  tablet over. The voter sees the same ballot as on their own phone (ts/src/voteview.ts), the choice is locked on the tablet with the real
 *  rules (ts/src/votecrypto.ts), and after each vote, or when somebody walks away, the tablet forgets everything. It never learns who votes.
 *  Voting needs the internet; the helper's side works without it. */
import { deviceTrail, type ScreenTrail } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitRig, panelChange, panelHtml, stateButtons, reducedMotion } from "../../../ts/src/emulator.js";
import { turnDevice } from "../../../ts/src/turn.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import type { UserState } from "../../../ts/src/pos.js";
import { DeviceMode, wireDevice } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { EmKit, kitFor, wireKit } from "../../../ts/src/emkit.js";
import { EMULATOR_REGISTER } from "../../../ts/src/emulators.generated.js";
import { VisitEnd } from "../../../ts/src/visitend.js";
import { watchNames } from "../../../ts/src/names.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { printPage } from "../../../ts/src/outputs.js";
import { VOTE } from "../../../ts/src/vote.generated.js";
import { jointKey, publicBallot, realRng, seededRng, trackingCode, trusteePart } from "../../../ts/src/votecrypto.js";
import { vvLockedWith, vvLook, vvOrder, vvSeed } from "../../../ts/src/votevoter.js";
import type { VvLook } from "../../../ts/src/votevoter.js";
import { vbContest, vbStanding } from "../../../ts/src/voteballot.js";
import { vzNewCode, vzShow, vzTidy, vzWait } from "../../../ts/src/voteroom.js";
import { vtBallotHtml, vtReceiptPage, vtReviewHtml, vtRoomCodeHtml, vtRoomDoneHtml } from "../../../ts/src/voteview.js";
import type { VtBallotView, VtLook } from "../../../ts/src/voteview.js";
void PageWait;   // the waiting part (catalog/placeholders.v1.json) travels with the kit; its words come with it

declare const DATA: Build;
type View = "helper" | "code" | "ballot" | "review" | "done";
const S: PanelState & { view: View; self: boolean; picked: number[]; tried: boolean; large: boolean; busy: boolean; typed: string; why: "" | "code" | "wait"; wrong: number; last: number; receipt: string; seed: string; ref: string; refWhy: "" | "ref" | "voted" | "paper"; shown: string; ticks: number } =
  { online: true, fail: false, type: "shop", tier: "plus", country: "", realUser: false, practice: false, dark: false, lang: "en", view: "helper", self: false, picked: [], tried: false, large: false, busy: false, typed: "", why: "", wrong: 0, last: 0, receipt: "", seed: "", ref: "", refWhy: "", shown: "", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <E extends HTMLElement>(sel: string): E => document.querySelector(sel) as E;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const VR_ORG = "Hillside Cooperative", VOTE_ID = "sample-vote", VR_NAMES = ["Amina Keza", "Jean Habimana", "Rose Uwase"], VR_CON = vbContest({ method: "plurality", candidates: VR_NAMES, blank: true });
/** SANDBOX: who is on the voter list of this practice vote, who voted already and who votes on paper; a real tablet asks the cloud and never keeps the list. */
const VR_ROLL = new Set(Array.from({ length: 30 }, (_, i) => `M${i + 1}`)), VR_VOTED = new Set(["M1", "M2"]), VR_PAPER = new Set(["M3"]);
let VR_CODES: { code: string; ref: string; until: number }[] = [], VR_HERE = 0, VR_HEAD = "start", VR_VISIT = "";
let VR_KEY: bigint | null = null;
const key = (): bigint => (VR_KEY ??= jointKey([1, 2, 3].map((i) => trusteePart(i, 2, seededRng(`sample-${i}`), VOTE_ID).public)));
const now = (): number => Math.floor(Date.now() / 1000);
const num = (n: number): string => new Intl.NumberFormat(W.htmlLang()).format(n);
const DM = new DeviceMode(DEVICES, "tablet");
const DEV = wireDevice(DM, { t, icon: (id) => icon(id), screen: () => document.getElementById("screen"), pad: () => document.getElementById("pad"), back: () => { back(); draw(); }, redraw: () => draw(), rtl: () => document.getElementById("screen")?.dir === "rtl" });
const KIT = new EmKit(EMULATOR_REGISTER, kitFor(EMULATOR_REGISTER, "vote.room_tablet", "Room tablet", { short_side: 768, keys: false, speaker: true }, "android"), (type, payload, origin) => { LOG.emit(type, payload, origin); });
KIT.role = () => GATE.role() || null;   // PERMISSIONS UPDATE: only the owner or a manager changes this device's access
const KW = wireKit(KIT, { t, icon: (id, cls) => icon(id, cls), online: () => S.online, redraw: () => draw() });
/** The helpers who use this tablet (samples only: a real tablet keeps a slow salted hash in its encrypted database). */
const STAFF = new StaffLock([
  { person: "c1", name: "Aline", role: "cashier", pin: "4826", duress: "6284" },
  { person: "m1", name: "Eric", role: "manager", pin: "2580" },
  { person: "o1", name: "Grace", role: "owner", pin: "4719" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "vote-room", online: () => S.online, redraw: () => draw(), emit: (type, payload, origin) => { LOG.emit(type, payload, origin); } });
const staffSide = (): boolean => S.view === "helper";
/** Nothing of a voter stays: what was marked, typed and received, the language of the visit, and the way back. */
function forget(): void { Object.assign(S, { picked: [], tried: false, large: false, busy: false, typed: "", why: "", receipt: "", seed: "" }); VR_VISIT = ""; TRAIL?.clear("visit_end"); }
/** After a visit: the next code where voters type their own, or locked for the helper's PIN where the tablet is handed over. */
function next(): void { forget(); if (S.self) S.view = "code"; else { S.view = "helper"; GATE.lockNow(); } }
function toHelper(): void { forget(); S.self = false; S.view = "helper"; GATE.lockNow(); }
function back(): void { if (S.view === "review") S.view = "ballot"; else if (S.view === "ballot" || S.view === "done") next(); }
/** The voter's visit (ts/src/visitend.ts, catalog/shared-screens.v1.json): somebody who walks away leaves nothing behind. */
const VE = new VisitEnd({ now: Date.now, place: () => (S.view === "done" ? "finished" : S.view === "code" ? "start" : "visit"), busy: () => !GATE.open || staffSide() || S.busy, draw: () => draw(), end: () => { next(); draw(); } });
const visitHtml = (): string => (GATE.open && (S.view === "ballot" || S.view === "review" || S.view === "done") ? VE.html({ t, num, icon: (id) => icon(id), logo: "", touch: true, still: reducedMotion(), cards: [] }) : "");
const o = (): VtLook => ({ t, esc, icon, num, online: S.online, when: (at) => `${C.date(at)}, ${C.clock(at)}`, pct: (bp) => new Intl.NumberFormat(W.htmlLang(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10000) });
const look = (): VvLook => vvLook("choose", VR_NAMES.length, S.picked, { blank: true });
const ballot = (): VtBallotView => ({ title: t("vm_vote"), from: VR_ORG, ballot: "choose", choices: VR_NAMES.map((name) => ({ name })), order: vbStanding(VR_NAMES, "each", S.seed, (_n, seed) => vvOrder(VR_NAMES, seed)), picked: S.picked, given: {}, top: 5, points: 10, look: look(), tried: S.tried, large: S.large });

function helper(): string {
  const err = S.refWhy ? noticeHtml(t, { level: "error", text: t(S.refWhy === "voted" ? "vt_rm_voted" : S.refWhy === "paper" ? "vm_paper" : "vt_rm_unknown"), field: "vmRef", how: t(S.refWhy === "ref" ? "fd_type_again" : "fd_ask_manager") }) : "";
  return `<h2>${esc(t("vm_vote"))}</h2><p class="sub"><bdi data-names="off">${esc(t("vm_room"))}</bdi>${VR_HERE >= VOTE.small_group_min && !GATE.limited ? ` · ${esc(t("vt_rm_here", { n: num(VR_HERE) }))}` : ""}</p>
    <label class="field" for="vmRef"><span>${esc(t("vt_ref"))}</span><input id="vmRef" data-in="vm:ref" data-must value="${esc(S.ref)}" autocomplete="off" placeholder="M7"></label>${err}
    ${S.shown ? `<div class="vt-card vm-code"><p class="vt-code" dir="ltr">${esc(vzShow(S.shown))}</p><p class="vt-note"><span>${esc(t("vm_code", { n: num(VOTE.room.code.minutes) }))}</span></p></div>` : ""}
    <div class="acts"><button type="button" class="primary" data-act="vm:hand"${S.online ? "" : ` disabled data-why="${esc(t("vt_offline"))}"`}>${esc(t("vt_rm_hand"))}</button><button type="button" class="secondary" data-act="vm:code">${esc(t("vm_make"))}</button><button type="button" class="secondary" data-act="vm:self">${esc(t("vt_rm_self"))}</button></div>`;
}
function screen(): string {
  const L = o(), out = `<div class="rm-top"><button type="button" class="secondary" data-act="vm:staff">${icon("ui-lock")} ${esc(t("vm_staff"))}</button></div>`, leave = `<div class="acts"><button type="button" class="secondary" data-act="vm:leave">${esc(t("vt_rm_leave"))}</button></div>`;
  if (S.view === "helper") return helper();
  if (S.view === "code") return `${vtRoomCodeHtml({ title: t("vm_vote"), from: VR_ORG, room: t("vm_room"), typed: S.typed, why: S.why }, L)}${out}`;
  if (S.view === "ballot") return `${vtBallotHtml(ballot(), L)}${leave}`;
  if (S.view === "review") return `${vtReviewHtml(ballot(), L, S.busy).replace(/<button[^>]*data-act="vt:test"[\s\S]*?<\/button>/, "")}${S.busy ? "" : leave}`;
  return vtRoomDoneHtml({ title: t("vm_vote"), receipt: S.receipt }, L);
}
let REFIT: (() => void) | undefined;
const turnNow = (): void => turnDevice(DEVICES, { rig: $("#rig"), body: document.querySelector(".tab"), screens: [$("#screen")], turn: S.turn, width: 760, sidewaysWidth: 540, shape: { width: 1280, height: 800, device: "tablet" } }, REFIT);
/** Back and Forward (NAVIGATION UPDATE 102): the ballot and its review are the steps of a vote; once cast, or when the visit ends, they leave
 *  history, so Back never opens somebody else's ballot. */
let TRAIL: ScreenTrail<Partial<typeof S>> | null = null;
function startTrail(): void {
  TRAIL = deviceTrail(HISTORY_RULES, { where: () => (!GATE.open ? null : { id: S.view, path: "/voting", step: S.view === "helper" ? undefined : S.view }),
    state: S, keys: ["view"], draw: () => draw(), flows: { "/voting?step=ballot": "vote", "/voting?step=review": "vote" }, device: "tablet" });
}
function draw(): void { turnNow();
  const el = $("#screen"); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); DEV.draw(el); applyRoot(el, W);
  el.innerHTML = !GATE.open && staffSide() ? `<div class="tbody">${GATE.view()}</div>` : visitHtml() ? `<div class="tbody">${visitHtml()}</div>` : `<div class="tbody" data-wait-area data-shape="form">${staffSide() ? GATE.whoRow() : ""}${screen()}</div>`; $("#mark").innerHTML = DATA.brand.body;
  wireNotices(el); KW.after(el); if (!GATE.open) TRAIL?.clear("staff_lock"); else TRAIL?.seen();
}
/** In the quiet duress view the tablet looks the same, but no number is found, no code works and nobody is let in. */
/** The helper knows this person: they are on the list and have not voted. */
function known(): string | null { const ref = [...VR_ROLL].find((r) => r.toLowerCase() === S.ref.trim().toLowerCase()) ?? ""; S.refWhy = !ref || GATE.limited ? "ref" : VR_VOTED.has(ref) ? "voted" : VR_PAPER.has(ref) ? "paper" : ""; return S.refWhy ? null : ref; }
function begin(ref: string): void { S.seed = vvSeed(); S.picked = []; S.tried = false; S.view = "ballot"; VR_VISIT = ref; VE.state = "live"; }
function enter(): void {
  const wait = vzWait(S.wrong, S.last, now()); if (wait) { S.why = "wait"; return; } const hit = GATE.limited ? undefined : VR_CODES.find((c) => c.until > now() && c.code === vzTidy(S.typed)); if (!hit) { S.wrong++; S.last = now(); S.why = vzWait(S.wrong, S.last, now()) ? "wait" : "code"; return; }
  VR_CODES = VR_CODES.filter((c) => c !== hit); S.wrong = 0; S.why = ""; S.typed = ""; begin(hit.ref);
}
function cast(): void {
  const values = look().values; if (!values || S.busy || !S.online) return; S.busy = true; draw();
  window.setTimeout(() => { const b = publicBallot(vvLockedWith(S.seed, key(), VOTE_ID, [VR_CON], [values])); S.receipt = trackingCode(VR_HEAD, VOTE_ID, b); VR_HEAD = S.receipt; VR_VOTED.add(VR_VISIT); VR_VISIT = ""; VR_HERE++; S.busy = false; S.picked = []; S.view = "done"; LOG.emit("BallotCast", { vote_id: VOTE_ID, way: VOTE.room.way.room }, "server"); draw(); }, 60);
}
function readOut(): void {
  const s = window.speechSynthesis as SpeechSynthesis | undefined; if (!s) return; const was = s.speaking; s.cancel(); if (was) return; const b = ballot(), u = new SpeechSynthesisUtterance([b.title, document.getElementById("vtLead")?.textContent ?? "", ...b.order.map((i) => b.choices[i]!.name)].join(". ")); u.lang = W.htmlLang(); s.speak(u);
}
function act(a: string): void {
  if (VE.act(a)) return; const [k = "", v = "", x = ""] = a.split(":");
  if (k === "vm") {
    if (v === "hand" && S.online) { const ref = known(); if (ref) { S.ref = ""; S.shown = ""; S.self = false; begin(ref); } }
    if (v === "code") { const ref = known(); S.shown = ""; if (ref) { const code = vzNewCode(realRng()); VR_CODES = [...VR_CODES.filter((c) => c.ref !== ref), { code, ref, until: now() + VOTE.room.code.minutes * 60 }]; S.shown = code; S.ref = ""; } }
    if (v === "self") { S.self = true; S.shown = ""; S.refWhy = ""; forget(); S.view = "code"; } if (v === "staff") toHelper(); if (v === "leave" && !S.busy) next();
  }
  if (k === "vt" && !S.busy) {
    if (v === "room" && S.online) enter(); if (v === "pick") S.picked = [Number(x)]; if (v === "large") S.large = !S.large; if (v === "read") { readOut(); return; }
    if (v === "go") { S.tried = x === "review"; if (x === "review" && look().stop) { draw(); return; } S.view = x === "review" ? "review" : "ballot"; } if (v === "cast") { cast(); return; } if (v === "next") next();
    if (v === "print") { printPage(vtReceiptPage({ title: t("vm_vote"), from: VR_ORG, receipt: S.receipt, lang: W.htmlLang(), dir: $("#screen").getAttribute("dir") ?? "ltr" }, o())); return; }
  }
  draw();
}
const SAMPLES = ["helper", "helper_code", "helper_voted", "helper_paper", "code", "code_wrong", "code_wait", "ballot", "review_blank", "review", "done", "offline", "still-there"] as const;
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "country", "dark", "lang", "turn"], S, W, C) + DEV.control();
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => GATE.goAfterPin(() => {
    forget(); VE.state = "live"; Object.assign(S, { online: k !== "offline", self: k.startsWith("code") || k === "offline", ref: k === "helper_voted" ? "M1" : k === "helper_paper" ? "M3" : "", refWhy: k === "helper_voted" ? "voted" : k === "helper_paper" ? "paper" : "", shown: k === "helper_code" ? "K7Q2M9" : "", wrong: 0, last: 0 });
    if (k.startsWith("helper")) S.view = "helper"; else if (k.startsWith("code") || k === "offline") { S.view = "code"; if (k === "code_wrong") { S.typed = "AAAA22"; S.why = "code"; } if (k === "code_wait") { S.wrong = VOTE.room.code.wrong; S.last = now(); S.why = "wait"; } }
    else { begin("M9"); if (k === "review_blank") S.view = "review"; if (k === "review" || k === "still-there") { S.picked = [1]; S.view = "review"; } if (k === "done") { S.receipt = "3f9a0c2e81bd".repeat(6).slice(0, 64); VR_VISIT = ""; S.view = "done"; } if (k === "still-there") { VE.show("ask"); } }
    panel(); draw();
  }));
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  for (const k of ["pointerdown", "keydown", "wheel"] as const) document.addEventListener(k, (e) => { if (e.isTrusted && !(e.target as HTMLElement).closest?.("#panel, #stateButtons")) VE.touch(); }, { capture: true, passive: true });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && DEV.act(b.dataset["act"] ?? "")) return; if (b && staffSide() && GATE.act(b.dataset["act"] ?? "")) return; if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["act"]) act(el.dataset["act"]); });
  document.addEventListener("input", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["in"] === "vm:ref") S.ref = el.value.slice(0, 40); if (el.dataset["in"] === "vt:vtRoom") S.typed = el.value.slice(0, 12); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLSelectElement; if (DEV.change(el)) return; if (panelChange(el, S, DATA)) panel(); draw(); });
  document.addEventListener("keydown", (e) => { if (staffSide() && GATE.key(e)) return; if (DEV.key(e)) return; });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); if (staffSide() && GATE.tick()) draw(); if (S.view === "code" && S.why === "wait" && !vzWait(S.wrong, S.last, now())) { S.why = ""; draw(); } VE.tick(); }, 400);
  REFIT = fitRig($("#rig"), 760); turnNow();
}
main(); startTrail();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
