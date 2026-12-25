/** The voter's page (VOTE UPDATE 68.14, build section 7): what a person sees when they open their private link at vote.lynkomni.com, with
 *  no account. The rules are ts/src/votevoter.ts, the pages ts/src/voteview.ts, and the locking is the real one of ts/src/votecrypto.ts: the
 *  choice is locked on this device before anything leaves it. The sample organiser's key is made here so the page works alone; in use it
 *  comes from the vote's trustees. No choice, code or receipt is ever written to the events beside the screen or kept for Back. */
import { anyDeviceHtml } from "../../../ts/src/devicenote.js";
import type { UserState } from "../../../ts/src/pos.js";
import { layoutFor } from "../../../ts/src/interfaces.js";
import { applyLayout, turnedShape } from "../../../ts/src/turn.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, pageWaiting, panelChange, panelHtml, stateButtons, appShortFooter } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { brandMark } from "../../../ts/src/brand.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { loadPrefs } from "../../../ts/src/soundprefs.js";
import { PageWait } from "../../../ts/src/placeholder.js";
import { watchNames } from "../../../ts/src/names.js";
import { DeviceKeyboard } from "../../../ts/src/keyboard.js";
import { jointKey, publicBallot, seededRng, trackingCode, trusteePart } from "../../../ts/src/votecrypto.js";
import type { Contest, LockedContest } from "../../../ts/src/votecrypto.js";
import { VOTER, vvEqual, vvLockedWith, vvLook, vvOpenNumber, vvOrder, vvPrint, vvReadTest, vvSeal, vvSeed, vvTidy } from "../../../ts/src/votevoter.js";
import type { VvBallot, VvLook } from "../../../ts/src/votevoter.js";
import { vtBadgeSvg, vtBallotHtml, vtCheckHtml, vtContestHtml, vtDoneHtml, vtDoorHtml, vtLostHtml, vtPetitionHtml, vtProblemHtml, vtResultsHtml, vtReviewHtml, vtSecondHtml, vtSheetHtml, vtTalkHtml, vtTestAddress, vtTestHtml } from "../../../ts/src/voteview.js";
import type { VtBallotView, VtChoice, VtLook } from "../../../ts/src/voteview.js";

declare const DATA: Build;
const SAMPLES = ["open", "early", "soon", "closed", "voted", "bad_code", "ballot", "ballot_many", "ballot_rank", "ballot_points", "ballot_scores", "review", "review_blank", "test", "second", "done", "sheet", "sheet_wrong", "lost", "lost_sent", "check", "check_no", "talk", "talk_refused", "problem", "results", "results_wait", "petition", "petition_signed", "contest", "contest_paid"] as const;
type Sample = (typeof SAMPLES)[number];
type View = "door" | "ballot" | "review" | "test" | "second" | "done" | "sheet" | "lost" | "check" | "talk" | "problem" | "results" | "petition" | "contest";
const S: PanelState & { sample: Sample; ticks: number } = { online: true, fail: false, type: "no_till", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", sample: "open", ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string, cls = "ic"): string => `<span class="${cls}" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const WAIT = new PageWait();
const ORG = "Hillside Cooperative", HOUR = 3600_000, VOTE_ID = "sample-vote";
const PEOPLE = ["Amina Keza", "Jean Habimana", "Rose Uwase"], STALLS = ["Mama's Kitchen", "Green Basket", "River Crafts"], CODES = ["7KQ2-M9XB", "D4RT-6WHP", "N8CY-3VJF"], NUMBERS = [4071, 2856, 9310], SHEET = "S-0412";
/** What the voter has done on this page; it lives only while the page is open. */
const V = { view: "door" as View, kind: "choose" as VvBallot, when: "open" as "soon" | "early" | "open" | "closed", voted: false, again: true, badCode: false, picked: [] as number[], given: {} as Record<number, number>, tried: false, large: false, seed: "", busy: false, receipt: "", queued: null as null | number[], copied: false, kept: false, number: "", second: "", pass: "" as "" | "asked",
  test: null as null | { id: string; seed: string; ballot: LockedContest[] }, read: null as number[] | null, head: "start", list: [] as string[], used: [] as string[], checkTyped: "", found: null as null | boolean, checkTried: false, sheetTyped: "", sheetBad: false, ref: "", contact: "", lostSent: false, side: "for" as "for" | "against", reason: "", reasonBad: false, reasonSent: false, helped: [] as string[],
  prob: "long_wait", place: "", probSent: false, ready: true, signed: 1187, mine: false, name: false, stall: -1, free: true, pay: "" as "" | "sent" | "confirmed" | "failed", passTyped: "", notified: false };
const FRESH = JSON.stringify(V);
let VOTE_KEY: bigint | null = null;
const key = (): bigint => (VOTE_KEY ??= jointKey([1, 2, 3].map((i) => trusteePart(i, 2, seededRng(`sample-${i}`), VOTE_ID).public)));
const POINTS = 10, TOP = 5;
const voteTitle = (): string => t(V.kind === "points" || V.kind === "scores" || V.kind === "rank" || V.kind === "approve" ? "vp_order" : "vp_chair");
const choices = (): VtChoice[] => V.kind === "choose" ? PEOPLE.map((name, i) => ({ name, about: t(`vp_s${i + 1}`) })) : [1, 2, 3].map((i) => ({ name: t(`vp_s${i}`) }));
const marks = (): readonly number[] | Record<number, number> => (V.kind === "points" || V.kind === "scores" ? V.given : V.picked);
const look = (): VvLook => vvLook(V.kind, 3, marks(), { top: TOP, points: POINTS, blank: true });
const range = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i);
const contest = (): Contest => { const top = V.kind === "scores" ? TOP : V.kind === "points" ? POINTS : V.kind === "rank" ? 3 : 1; return { id: "main", options: 3, values: range(top), totals: V.kind === "choose" ? [0, 1] : V.kind === "points" ? [POINTS] : range(V.kind === "rank" ? 6 : top * 3) }; };
const num = (n: number): string => new Intl.NumberFormat(W.htmlLang()).format(n);
const o = (): VtLook => ({ t, esc, icon, num, online: S.online, when: (at) => `${C.date(at)}, ${C.clock(at)}`, pct: (bp) => new Intl.NumberFormat(W.htmlLang(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10000) });
const ballotView = (): VtBallotView => ({ title: voteTitle(), from: ORG, ballot: V.kind, choices: choices(), order: vvOrder(["a", "b", "c"], V.seed), picked: V.picked, given: V.given, top: TOP, points: POINTS, look: look(), tried: V.tried, large: V.large });
const REASONS = { r1: "vp_r_for", r2: "vp_r_against" } as const;
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);

function load(sample: Sample): void {
  S.sample = sample; Object.assign(V, JSON.parse(FRESH) as typeof V, { seed: vvSeed() });
  if (sample === "early" || sample === "soon" || sample === "closed") V.when = sample;
  if (sample === "voted") V.voted = true; if (sample === "bad_code") V.badCode = true;
  if (sample.startsWith("ballot")) { V.view = "ballot"; V.kind = ({ ballot: "choose", ballot_many: "approve", ballot_rank: "rank", ballot_points: "points", ballot_scores: "scores" } as Record<string, VvBallot>)[sample] ?? "choose"; if (sample === "ballot_points") { V.given = { 0: 6, 1: 3 }; V.tried = true; } if (sample === "ballot_rank") V.picked = [2, 0]; }
  if (sample.startsWith("review")) { V.view = "review"; if (sample === "review") V.picked = [1]; }
  if (sample === "test" || sample === "second") { V.view = sample; V.test = { id: "aB3dE6gH9jKm", seed: "5e".repeat(32), ballot: [] }; V.read = [0, 1, 0]; }
  if (sample === "done") { V.view = "done"; V.voted = true; V.receipt = "3f9a0c2e81bd".repeat(6).slice(0, 64); V.list = [V.receipt]; }
  if (sample.startsWith("sheet")) { V.view = "sheet"; if (sample === "sheet_wrong") { V.sheetTyped = "AAAA-2222"; V.sheetBad = true; } }
  if (sample.startsWith("lost")) { V.view = "lost"; V.lostSent = sample === "lost_sent"; }
  if (sample.startsWith("check")) { V.view = "check"; if (sample === "check_no") { V.checkTyped = "3f9a0c2e"; V.checkTried = true; V.found = false; } }
  if (sample.startsWith("talk")) { V.view = "talk"; if (sample === "talk_refused") { V.reason = "0788 123 456"; V.reasonBad = true; } }
  if (sample === "problem") V.view = "problem"; if (sample.startsWith("results")) { V.view = "results"; V.ready = sample === "results"; }
  if (sample.startsWith("petition")) { V.view = "petition"; if (sample === "petition_signed") { V.mine = true; V.signed = 1188; } }
  if (sample.startsWith("contest")) { V.view = "contest"; if (sample === "contest_paid") { V.stall = 1; V.free = false; V.pay = "confirmed"; } }
}
function body(): string {
  const L = o(), v = V.view, now = Date.now();
  if (v === "door") return vtDoorHtml({ title: voteTitle(), from: ORG, when: V.when, opens: V.when === "soon" ? now + 30 * HOUR : null, closes: now + 53 * HOUR, voted: V.voted, again: V.again, sheet: true, pressure: true, passing: true, pass: V.pass, badCode: V.badCode, second: V.second }, L);
  const back = `<button type="button" class="vt-link vt-back" data-act="vt:go:door">${esc(t("back"))}</button>`;
  const page = v === "ballot" ? vtBallotHtml(ballotView(), L) : v === "review" ? vtReviewHtml(ballotView(), L, V.busy) : v === "test" && V.test ? vtTestHtml(vtTestAddress(V.test.id, V.test.seed), L)
    : v === "second" ? vtSecondHtml({ title: voteTitle(), ballot: V.kind, choices: choices(), read: V.read }, L) : v === "done" ? vtDoneHtml({ title: voteTitle(), receipt: V.receipt, queued: V.queued !== null, copied: V.copied, kept: V.kept, again: V.again, check: V.number, signedIn: true }, L)
    : v === "sheet" ? vtSheetHtml({ title: voteTitle(), typed: V.sheetTyped, bad: V.sheetBad }, L) : v === "lost" ? vtLostHtml({ ref: V.ref, contact: V.contact, sent: V.lostSent }, L) : v === "check" ? vtCheckHtml({ typed: V.checkTyped, found: V.found, tried: V.checkTried }, L)
    : v === "talk" ? vtTalkHtml({ title: t("vp_motion"), sides: sides(), side: V.side, typed: V.reason, bad: V.reasonBad, sent: V.reasonSent, may: true }, L) : v === "problem" ? vtProblemHtml({ kind: V.prob, place: V.place, sent: V.probSent, hint: "Hall 2" }, L)
    : v === "results" ? vtResultsHtml({ title: t("vp_chair"), from: ORG, ready: V.ready, certified: true, rows: [{ name: PEOPLE[1]!, votes: 212, share_bp: 5096, won: true }, { name: PEOPLE[0]!, votes: 131, share_bp: 3149, won: false }, { name: PEOPLE[2]!, votes: 73, share_bp: 1755, won: false }], blank: 9, turnout_bp: 6296, not_counted: 4, groups: [{ name: "A", turnout_bp: 7100 }, { name: "B", turnout_bp: 5820 }], hidden: 2 }, L)
    : v === "petition" ? vtPetitionHtml({ title: t("vp_pet"), text: t("vp_pet_text"), signed: V.signed, goal: 1500, mine: V.mine, name: V.name, open: true }, L)
    : vtContestHtml({ title: t("vp_con"), choices: STALLS.map((name) => ({ name })), picked: V.stall, free: V.free, count: 10, price: C.money(500), pay: V.pay, soon: ready() ? "" : V.notified ? noticeHtml(t, { level: "success", text: t("notify_me") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:votes" } }) }, L);
  return `${V.busy ? "" : back}${page}`;
}
function sides(): Record<"for" | "against", { id: string; text: string; helped: boolean }[]> {
  const eq = vvEqual({ for: ["r1"], against: ["r2"] }, String(Math.floor(Date.now() / HOUR))), make = (ids: string[] = []) => ids.map((id) => ({ id, text: t(REASONS[id as keyof typeof REASONS]), helped: V.helped.includes(id) }));
  return { for: make(eq["for"]), against: make(eq["against"]) };
}
const PATH: Partial<Record<View, string>> = { check: VOTER.address.check, second: VOTER.address.check, results: VOTER.address.results, petition: VOTER.address.petitions, contest: VOTER.address.contest, talk: VOTER.address.talk, problem: VOTER.address.problem };
const address = (): string => `${VOTER.address.host}${PATH[V.view] ?? VOTER.address.ballot}`;
function page(): string {
  return `<div class="urlbar">${icon("ui-lock")}<span class="u">${esc(address())}</span></div><div class="pbody"><div>${brandMark(DATA.brand.places, "web-header", S.dark, "plogo", 96)}</div>
    <div class="pwait" data-wait-area data-shape="form">${body()}</div>${appShortFooter(C)}</div>`;
}
let shown = "";
function draw(): void {
  const el = $("#screen"), was = el.querySelector(".pbody")?.scrollTop ?? 0; el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W); el.innerHTML = page();
  const box = el.querySelector(".pbody"); if (box) box.scrollTop = shown === V.view ? was : 0; shown = V.view;
  const turned = S.turn ?? "upright"; document.querySelector(".phone")?.setAttribute("data-turn", turned);   // TURN UPDATE 76.8
  applyLayout(el, layoutFor(DEVICES, turnedShape(turned, { interface: "phone.touch", width: 390, height: 844 })));
  const a = document.getElementById("address"); if (a) a.textContent = address();
  wireNotices(el); pageWaiting(WAIT, S, el, t, draw);                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
}
/** The cloud's part, played here: the ballot joins the public list and its receipt comes back. */
function arrive(ballot: LockedContest[], number = ""): void {
  if (V.used.includes(vvPrint(ballot))) return;
  V.receipt = trackingCode(V.head, VOTE_ID, ballot); V.head = V.receipt; V.list.push(V.receipt); V.voted = true; V.number = number; V.queued = null; V.copied = V.kept = false; V.view = "done"; LOG.emit("BallotCast", { vote_id: VOTE_ID, way: "online_link" }, "server");
}
function lock(then: (ballot: LockedContest[], seed: string) => void): void {
  const values = look().values; if (!values || V.busy) return; V.busy = true; draw();
  window.setTimeout(() => { const seed = vvSeed(), b = publicBallot(vvLockedWith(seed, key(), VOTE_ID, [contest()], [values])); V.busy = false; then(b, seed); draw(); }, 60);
}
function readOut(): void {
  const s = window.speechSynthesis as SpeechSynthesis | undefined; if (!s) return; const was = s.speaking; s.cancel(); if (was) return;   // the same button stops it
  const v = ballotView(), u = new SpeechSynthesisUtterance([v.title, document.getElementById("vtLead")?.textContent ?? "", ...v.order.map((i) => `${v.choices[i]!.name}. ${v.choices[i]!.about ?? ""}`)].join(". ")); u.lang = W.htmlLang(); u.volume = { low: 0.4, medium: 0.7, high: 1 }[loadPrefs().volume]; s.speak(u);
}
function saveBadge(): void {
  const css = getComputedStyle($("#screen")), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([vtBadgeSvg(t("vt_i_voted"), { bg: css.getPropertyValue("--brand-primary").trim(), ink: css.getPropertyValue("--on-brand").trim() }, esc)], { type: "image/svg+xml" })); a.download = "i-voted.svg"; document.body.appendChild(a); a.click(); a.remove();
}
const NETWORK = new Set(["test", "keep", "check", "lost", "sheet", "argue", "report", "sign", "unsign", "free", "buy", "pass", "unpass", "second"]);
function act(a: string): void {
  const [k = "", v = "", x = ""] = a.split(":"); if (k === "notify") { V.notified = true; draw(); return; }
  if (k !== "vt" || V.busy || (NETWORK.has(v) && !S.online)) return; const i = Number(x);
  if (v === "go") { const to = x as View; if (to === "review") { V.tried = true; if (look().stop) { draw(); return; } } if (to === "ballot" && V.view !== "review") { V.picked = []; V.given = {}; V.tried = false; } V.view = to; }
  if (v === "pick") V.picked = V.kind === "choose" ? [i] : V.picked.includes(i) ? V.picked.filter((p) => p !== i) : [...V.picked, i];
  if (v === "more" || v === "less") { const used = Object.values(V.given).reduce((p, q) => p + q, 0), n = V.given[i] ?? (v === "more" && V.kind === "scores" ? -1 : 0); if (v === "less" && n > 0) V.given = { ...V.given, [i]: n - 1 }; if (v === "more" && (V.kind === "scores" ? n < TOP : used < POINTS)) V.given = { ...V.given, [i]: n + 1 }; }
  if (v === "large") V.large = !V.large; if (v === "read") { readOut(); return; }
  if (v === "cast") { if (S.online) { lock((b) => { arrive(b); }); return; } V.queued = [1]; lock((b) => { waiting = b; V.view = "done"; }); return; }
  if (v === "test") { lock((b, seed) => { V.used.push(vvPrint(b)); V.test = { id: newId().replace(/-/g, "").slice(0, 12), seed, ballot: b }; V.read = vvReadTest(seed, key(), [contest()], b)?.[0] ?? null; V.view = "test"; LOG.emit("BallotChallenged", { vote_id: VOTE_ID }, "server"); }); return; }
  if (v === "fresh") { V.test = null; V.read = null; V.view = "ballot"; }
  if (v === "copy") { V.copied = true; void navigator.clipboard?.writeText(V.receipt).catch(() => undefined); } if (v === "keep") V.kept = true; if (v === "badge") { saveBadge(); return; }
  if (v === "check") { V.checkTried = true; V.found = V.list.includes(V.checkTyped.replace(/\s/g, "").toLowerCase()); }
  if (v === "sheet") { const at = CODES.findIndex((c) => vvTidy(c) === vvTidy(V.sheetTyped)); V.sheetBad = at < 0; if (at >= 0) { V.kind = "choose"; V.picked = [at]; const n = vvOpenNumber(VOTE_ID, SHEET, CODES[at]!, vvSeal(VOTE_ID, SHEET, CODES[at]!, NUMBERS[at]!)); lock((b) => { arrive(b, n); }); return; } }
  if (v === "lost") { V.lostSent = true; V.ref = V.contact = ""; }
  if (v === "second") V.second = Array.from({ length: 4 }, () => vvSeed().slice(0, 4)).join("-"); if (v === "pass" && V.passTyped.trim()) V.pass = "asked"; if (v === "unpass") V.pass = "";
  if (v === "side") V.side = x === "against" ? "against" : "for"; if (v === "helped") V.helped = V.helped.includes(x) ? V.helped : [...V.helped, x];
  if (v === "argue" && V.reason.trim()) { V.reasonBad = V.reason.includes("@") || (V.reason.match(/\d/g) ?? []).length >= 7; if (!V.reasonBad) { V.reasonSent = true; V.reason = ""; } }
  if (v === "report") { V.probSent = true; V.place = ""; }
  if (v === "name") V.name = !V.name; if (v === "sign") { V.mine = true; V.signed += 1; } if (v === "unsign") { V.mine = false; V.signed -= 1; }
  if (v === "stall") V.stall = i; if (v === "free" && V.stall >= 0) V.free = false;
  if (v === "buy" && V.stall >= 0 && ready() && V.pay !== "sent") { V.pay = "sent"; window.setTimeout(() => { if (V.pay === "sent") { V.pay = S.fail ? "failed" : "confirmed"; draw(); } }, 1200); }     // only the provider's answer counts
  draw();
}
let waiting: LockedContest[] | null = null;
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + `<p class="hint" data-names="off">${esc(t("vt_sheet"))}: <bdi>${CODES.map((c, i) => `${esc(PEOPLE[i]!)} ${c} (${NUMBERS[i]})`).join(" · ")}</bdi></p>` + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; load("open"); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["act"]) act(el.dataset["act"]); if (el.dataset["in"] === "vt:vtKind") V.prob = el.value; });
  $("#screen").addEventListener("input", (e) => {                                                             // typing never redraws: nothing typed is lost
    const el = e.target as HTMLInputElement, f = ({ "vt:vtReceipt": "checkTyped", "vt:vtSheet": "sheetTyped", "vt:vtRef": "ref", "vt:vtContact": "contact", "vt:vtReason": "reason", "vt:vtPlace": "place", "vt:vtPass": "passTyped" } as const)[el.dataset["in"] as "vt:vtRef"]; if (f) V[f] = el.value;
  });
  $("#panel").addEventListener("change", (e) => { if (panelChange(e.target as HTMLSelectElement, S, DATA)) { panel(); load(S.sample); } if (S.online && waiting && V.queued) { arrive(waiting); waiting = null; } draw(); fitToWidth($("#rig"), S.turn === "sideways" ? 800 : Number($("#rig").dataset["width"]) || 400); });
  window.setInterval(() => { S.ticks += 1; LOG.tick(S.online, false, S.ticks, () => undefined); }, 400);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 400);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
/** The device's own on-screen keyboard (owner, 2026-11-27): typing opens the keyboard drawn inside the device screen, never the tester's own. */
new DeviceKeyboard(() => document.getElementById("screen"), (k) => t(k));
