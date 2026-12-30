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
import { jointKey, publicBallot, seededRng, trackingCode, trusteePart, textNumber } from "../../../ts/src/votecrypto.js";
import type { Contest, LockedContest } from "../../../ts/src/votecrypto.js";
import { setBrandPlaceholders } from "../../../ts/src/avatar.js";
import { wireOutLinks } from "../../../ts/src/outlink.js";
import { printPage } from "../../../ts/src/outputs.js";
import { vbComment, vbContest, vbStanding } from "../../../ts/src/voteballot.js";
import type { VbQuestion } from "../../../ts/src/voteballot.js";
import { VOTE } from "../../../ts/src/vote.generated.js";
import { VOTER, vvCost, vvEqual, vvLockedWith, vvLook, vvOpenNumber, vvOrder, vvPrint, vvReadTest, vvReadWords, vvSeal, vvSeed, vvTidy } from "../../../ts/src/votevoter.js";
import type { VvBallot, VvLook } from "../../../ts/src/votevoter.js";
import { wnAllowedProblem, wnCommentBlocks, wnCommentProblem, wnNameBlock, wnNameProblem, wnReadComment, wnReadName, wnTidy } from "../../../ts/src/votewritten.js";
import { vtBadgeSvg, vtBallotHtml, vtCheckHtml, vtContestHtml, vtDoneHtml, vtDoorHtml, vtHomeHtml, vtLostHtml, vtMeetHtml, vtPetitionHtml, vtProblemHtml, vtReceiptPage, vtResultsHtml, vtReviewHtml, vtSecondHtml, vtSheetHtml, vtTalkHtml, vtTestAddress, vtTestHtml } from "../../../ts/src/voteview.js";
import { VnAnswer, vnPutHtml } from "../../../ts/src/voteforwardview.js";
import { vfAnswerProblem, vfKey, vfPutProblem, vfWhen } from "../../../ts/src/voteforward.js";
import type { VfPlan, VfState } from "../../../ts/src/voteforward.js";
import type { VtBallotView, VtChoice, VtLook, VtPaper } from "../../../ts/src/voteview.js";

declare const DATA: Build;
const SAMPLES = ["open", "early", "soon", "closed", "voted", "bad_code", "ballot", "ballot_many", "ballot_rank", "ballot_points", "ballot_scores", "ballot_credits", "ballot_several", "ballot_several_2", "ballot_several_3", "review_several", "review", "review_blank", "test", "second", "done", "sheet", "sheet_wrong", "lost", "lost_sent", "check", "check_no", "talk", "talk_refused", "problem", "results", "results_wait", "results_taken", "results_lists", "sign_in", "passed", "passed_yes", "ballot_passed", "ballot_gone", "ballot_lists", "ballot_written", "ballot_written_wrong", "ballot_written_many", "ballot_written_order", "review_written", "second_written", "results_written", "on_paper", "meeting", "meeting_sent", "home", "home_none", "petition", "petition_signed", "contest", "contest_paid", "names", "names_mine", "names_wrong", "names_soon", "my_name", "my_name_form", "my_name_wrong", "my_name_yes", "my_name_no", "my_name_listed", "my_name_refused"] as const;
type Sample = (typeof SAMPLES)[number];
type View = "door" | "ballot" | "review" | "test" | "second" | "done" | "sheet" | "lost" | "check" | "talk" | "problem" | "results" | "petition" | "contest" | "names" | "my_name" | "meet" | "home";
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
const V = { view: "door" as View, kind: "choose" as VvBallot, when: "open" as "soon" | "early" | "open" | "closed", voted: false, again: true, badCode: false, several: false, at: 0, /** what is marked on each question of the ballot */ marks: [] as { picked: number[]; given: Record<number, number>; wrote: string[] }[], /** names typed on this question, whether this vote has room for them, and the comment */ wrote: [] as string[], writes: false, comment: "", commentBad: false, readWords: null as null | Record<string, Uint8Array[]>, picked: [] as number[], given: {} as Record<number, number>, tried: false, large: false, seed: "", busy: false, receipt: "", queued: null as null | number[], kept: false, number: "", second: "", pass: "" as "" | "asked",
  test: null as null | { id: string; seed: string; ballot: LockedContest[] }, read: null as number[][] | null, head: "start", list: [] as string[], used: [] as string[], checkTyped: "", found: null as null | boolean, checkTried: false, sheetTyped: "", sheetBad: false, ref: "", contact: "", lostSent: false, side: "for" as "for" | "against", reason: "", reasonBad: false, reasonSent: false, helped: [] as string[],
  prob: "long_wait", place: "", probSent: false, ready: true, signed: 1187, mine: false, name: false, stall: -1, free: true, pay: "" as "" | "sent" | "confirmed" | "failed", passTyped: "", notified: false, signIn: false, passed: [] as { id: number; from: string; state: "asked" | "accepted" | "voted" }[], forWho: 0, onPaper: false, homeNone: false, gone: false, lists: false, taken: false };
/** Putting people forward: what this voter did, and the person's own answer. The organiser's list and who is on it stay in the cloud. */
const N = { mine: [] as { id: number; q: string; name: string; asked: boolean }[], typed: {} as Record<string, { name: string; ref: string }>, bad: null as null | { q: string; why: string }, arrived: "", state: "asked" as VfState, n: 0 };
let ME = new VnAnswer();
const FRESH = JSON.stringify(V);
let VOTE_KEY: bigint | null = null;
const key = (): bigint => (VOTE_KEY ??= jointKey([1, 2, 3].map((i) => trusteePart(i, 2, seededRng(`sample-${i}`), VOTE_ID).public)));
const POINTS = 10, TOP = 5, WISH = 3;
const voteTitle = (): string => t(V.several ? "vp_big" : V.kind === "points" || V.kind === "scores" || V.kind === "credits" || V.kind === "rank" || V.kind === "approve" ? "vp_order" : "vp_chair");
setBrandPlaceholders({ person: DATA.icons["ui-user"] ?? "", business: "", cover: "", edit: "" });
/** A sample photo drawn here (never a real person), and a sample paper: a real PDF of one page. */
const photo = (n: number): string => { const c = (k: string): string => getComputedStyle($("#screen")).getPropertyValue(k).trim(), [bg, ink] = [["--brand-subtle", "--brand-primary"], ["--bg-subtle", "--text-secondary"], ["--status-success-bg", "--status-success-text"]][n % 3]!; return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="${c(bg!)}"/><circle cx="48" cy="38" r="${15 + n}" fill="${c(ink!)}"/><path d="M14 96c0-22 15-32 34-32s34 10 34 32z" fill="${c(ink!)}"/></svg>`)}`; };
const hall = (): string => { const c = (k: string): string => getComputedStyle($("#screen")).getPropertyValue(k).trim(); return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="${c("--brand-subtle")}"/><path d="M60 90l100-54 100 54v70H60z" fill="${c("--brand-primary")}"/><path d="M140 160v-40h40v40zM86 104h30v24H86zM204 104h30v24h-30z" fill="${c("--on-brand")}"/><path d="M0 160h320v20H0z" fill="${c("--border-input")}"/></svg>`)}`; };
/** The sample organisation's own logo, drawn here. */
const crest = (): string => { const c = (k: string): string => getComputedStyle($("#screen")).getPropertyValue(k).trim(); return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="${c("--status-success-bg")}"/><path d="M8 74l26-40 16 22 12-16 26 34z" fill="${c("--status-success-text")}"/></svg>`)}`; };
const paper = (name: string, as: string): VtPaper => { const text = "BT /F1 24 Tf 72 720 Td (Hillside Cooperative) Tj ET", parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>", `<</Length ${text.length}>>stream\n${text}\nendstream`]; let out = "%PDF-1.4\n"; const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj${p}endobj\n`; return n; }), x = out.length; out += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`; return { name, as, file: `data:application/pdf;base64,${btoa(out)}` }; };
/** One question of the ballot as the organiser set it: its own title, words, picture and papers, how many may be chosen, how the names stand. */
interface Ask extends Omit<VbQuestion, "candidates"> { kind: VvBallot; names: VtChoice[]; title: string; words?: string; photo?: string; note?: string; papers?: VtPaper[]; way?: string }
/** Two lists, each with its people in their own order. */
const LISTS = [{ name: "vp_list1", people: ["Amina Keza", "Jean Habimana", "Rose Uwase"] }, { name: "vp_list2", people: ["Paul Mugisha", "Grace Ineza", "Eric Nshuti"] }];
const METHOD: Partial<Record<VvBallot, string>> = { choose: "plurality", approve: "approval", rank: "irv", points: "cumulative", scores: "score", credits: "quadratic" };
const asks = (): Ask[] => plainAsks().map((a) => (V.writes && wnAllowedProblem({ method: a.method, candidates: [], written: 1 }) === null ? { ...a, written: a.kind === "choose" ? 1 : 2 } : a));
const plainAsks = (): Ask[] => {
  const works = [1, 2, 3].map((i) => ({ name: t(`vp_s${i}`) })), people = PEOPLE.map((name, i) => ({ name, about: t(`vp_s${i + 1}`) }));
  if (!V.several) return [{ id: "main", kind: V.kind, method: METHOD[V.kind]!, title: "", blank: true, top: V.kind === "credits" ? WISH : TOP, points: POINTS, names: V.lists ? LISTS.map((l) => ({ ...l, name: t(l.name) })) : V.kind === "choose" ? people.map((p, i) => (V.gone && i === 2 ? { ...p, gone: true } : p)) : works }];
  return [{ id: "main", kind: "choose", method: "plurality", title: t("vp_chair"), blank: true, names: people.map((p, i) => ({ ...p, photo: photo(i), paper: paper(t("vp_plan"), `plan-${i + 1}.pdf`), video: `https://video.example.org/hillside-${i + 1}` })) },
    { id: "q2", kind: "choose", method: "yes_no", title: t("vp_fee"), words: t("vp_fee_w"), photo: hall(), papers: [paper(t("vp_report"), "report.pdf")], note: t("vp_note"), blank: true, way: "fixed", names: [{ name: t("vp_yes") }, { name: t("vp_no") }] },
    { id: "q3", kind: "approve", method: "approval", title: t("vp_order"), least: 1, most: 2, way: "alphabet", names: works }];
};
const markedAt = (k: number): { picked: number[]; given: Record<number, number>; wrote: string[] } => (k === V.at ? { picked: V.picked, given: V.given, wrote: V.wrote } : V.marks[k] ?? { picked: [], given: {}, wrote: [] });
/** Why each written place cannot be cast as it stands; nothing for a place that is not chosen. */
const wrongAt = (a: Ask, k: number): string[] => { const m = markedAt(k), n = a.names.length, on = Array.from({ length: a.written ?? 0 }, (_, j) => m.picked.includes(n + j)); return on.map((x, j) => (x ? wnNameProblem(m.wrote[j] ?? "", a.names.map((y) => y.name), m.wrote.filter((_, i) => i < j && on[i])) ?? "" : "")); };
const lookAt = (a: Ask, k: number): VvLook => { const m = markedAt(k); return vvLook(a.kind, a.names.length + (a.written ?? 0), a.kind === "points" || a.kind === "scores" || a.kind === "credits" ? m.given : m.picked, { top: a.top ?? TOP, points: POINTS, blank: a.blank, least: a.least, most: a.most }); };
const look = (): VvLook => lookAt(asks()[V.at]!, V.at);
const contests = (): Contest[] => asks().map((a) => vbContest({ ...a, candidates: a.names.map((n) => n.name) }, a.id)).concat(V.writes ? [vbComment()] : []);
const goAt = (k: number): void => { V.marks[V.at] = { picked: V.picked, given: V.given, wrote: V.wrote }; const m = V.marks[k] ?? { picked: [], given: {}, wrote: [] }; V.at = k; V.picked = m.picked; V.given = m.given; V.wrote = m.wrote; V.tried = false; };
const num = (n: number): string => new Intl.NumberFormat(W.htmlLang()).format(n);
const o = (): VtLook => ({ t, esc, icon, num, online: S.online, when: (at) => `${C.date(at)}, ${C.clock(at)}`, pct: (bp) => new Intl.NumberFormat(W.htmlLang(), { style: "percent", maximumFractionDigits: 1 }).format(bp / 10000) });
const views = (): VtBallotView[] => { const all = asks(); return all.map((a, k) => ({ title: voteTitle(), from: ORG, ballot: a.kind, choices: [...a.names, ...wrongAt(a, k).map((why, j) => { const typed = markedAt(k).wrote[j] ?? ""; return { name: wnTidy(typed) || t("vt_other"), write: { typed, why } }; })], order: [...vbStanding(a.names.map((n) => n.name), a.way, `${V.seed}${k || ""}`, (_n, seed) => vvOrder(a.names.map((_, i) => `n${i}`), seed)), ...Array.from({ length: a.written ?? 0 }, (_, j) => a.names.length + j)], picked: markedAt(k).picked, given: markedAt(k).given, top: a.top ?? TOP, points: POINTS, look: lookAt(a, k), tried: V.tried, large: V.large, at: k, of: all.length, question: a.title, words: a.words, photo: a.photo, note: a.note, papers: a.papers, least: a.least, most: a.most, way: a.way, forWho: V.passed.find((p) => p.id === V.forWho)?.from })); };
const REASONS = { r1: "vp_r_for", r2: "vp_r_against" } as const;
const ready = (): boolean => !S.realUser || (C.pack().ready["paylinks"]?.ok ?? false);

const plan = (): VfPlan => { const now = Math.floor(Date.now() / 1000), early = S.sample === "names_soon"; return { starts: now + (early ? 1 : -1) * 86400, ends: now + 4 * 86400, answer_by: now + 6 * 86400, asks_for: ["main", "q2"], each: 2, needs: 2, own: true, asks: ["about", "photo", "video", "paper"] }; };
function load(sample: Sample): void {
  S.sample = sample; Object.assign(V, JSON.parse(FRESH) as typeof V, { seed: vvSeed() });
  Object.assign(N, { mine: [], typed: {}, bad: null, arrived: "", state: "asked", n: 0 }); ME = new VnAnswer();
  if (sample.startsWith("names")) { V.view = "names"; if (sample !== "names") N.mine = [{ id: 1, q: "main", name: PEOPLE[1]!, asked: true }, { id: 2, q: "main", name: PEOPLE[2]!, asked: false }]; if (sample === "names_mine") N.arrived = "main"; if (sample === "names_wrong") N.bad = { q: "q2", why: "name" }; }
  if (sample.startsWith("my_name")) { V.view = "my_name"; const s = sample.slice(8); if (s === "form" || s === "wrong" || s === "yes") { ME.about = t("vp_s2"); ME.photo = photo(1); ME.paper = { name: t("vp_plan"), file: "data:," }; } if (s === "wrong") { ME.video = "example"; ME.tried = true; ME.paperBad = true; } if (s === "form" || s === "wrong") ME.open = true; else if (s) N.state = s as VfState; }
  if (sample === "on_paper") V.onPaper = true; if (sample.startsWith("meeting")) { V.view = "meet"; V.lostSent = sample === "meeting_sent"; } if (sample.startsWith("home")) { V.view = "home"; V.homeNone = sample === "home_none"; }
  if (sample === "sign_in") V.signIn = true; if (sample.startsWith("passed") || sample === "ballot_passed") V.passed = [{ id: 1, from: "Rose Uwase", state: sample === "passed" ? "asked" : "accepted" }]; if (sample === "ballot_passed") V.forWho = 1; V.gone = sample === "ballot_gone"; V.lists = sample.endsWith("_lists"); V.taken = sample === "results_taken";
  if (sample === "early" || sample === "soon" || sample === "closed") V.when = sample;
  if (sample === "voted") V.voted = true; if (sample === "bad_code") V.badCode = true;
  if (sample.startsWith("ballot")) { V.view = "ballot"; V.several = sample.startsWith("ballot_several"); if (V.several) { V.marks = [{ picked: [1], given: {}, wrote: [] }, { picked: [0], given: {}, wrote: [] }]; const k = Number(sample.slice(-1)) - 1 || 0; V.at = k; V.picked = V.marks[k]?.picked ?? []; } V.kind = ({ ballot: "choose", ballot_many: "approve", ballot_rank: "rank", ballot_points: "points", ballot_scores: "scores", ballot_credits: "credits" } as Record<string, VvBallot>)[sample] ?? "choose"; if (sample === "ballot_points") { V.given = { 0: 6, 1: 3 }; V.tried = true; } if (sample === "ballot_rank") V.picked = [2, 0]; if (sample === "ballot_credits") V.given = { 0: 2, 1: 1 }; }
  if (sample.startsWith("review")) { V.view = "review"; if (sample === "review") V.picked = [1]; if (sample === "review_several") { V.several = true; V.marks = [{ picked: [1], given: {}, wrote: [] }, { picked: [], given: {}, wrote: [] }]; V.at = 2; V.picked = [0, 2]; } }
  if (sample.endsWith("_written") || sample.startsWith("ballot_written")) { V.writes = true; V.wrote = ["Grace Ineza"]; if (sample !== "ballot_written") V.picked = [3]; if (sample === "ballot_written_wrong") { V.wrote = ["rose  uwase"]; V.tried = true; } if (sample === "ballot_written_many") { V.kind = "approve"; V.picked = [0, 3, 4]; V.wrote = [t("vp_s2_other"), t("vp_s2_other")]; V.tried = true; } if (sample === "ballot_written_order") { V.kind = "rank"; V.picked = [3, 1]; V.wrote = [t("vp_s2_other")]; } if (sample !== "ballot_written") V.comment = t("vt_comment_h"); }
  if (sample === "second_written") { V.view = "second"; V.read = [[0, 0, 0, 1]]; V.readWords = { main: [wnNameBlock("Grace Ineza")], comment: wnCommentBlocks(V.comment) }; }
  if (sample === "test" || sample === "second") { V.view = sample; V.test = { id: "aB3dE6gH9jKm", seed: "5e".repeat(32), ballot: [] }; V.read = [[0, 1, 0]]; }
  if (sample === "done") { V.view = "done"; V.voted = true; V.receipt = "3f9a0c2e81bd".repeat(6).slice(0, 64); V.list = [V.receipt]; }
  if (sample.startsWith("sheet")) { V.view = "sheet"; if (sample === "sheet_wrong") { V.sheetTyped = "AAAA-2222"; V.sheetBad = true; } }
  if (sample.startsWith("lost")) { V.view = "lost"; V.lostSent = sample === "lost_sent"; }
  if (sample.startsWith("check")) { V.view = "check"; if (sample === "check_no") { V.checkTyped = "3f9a0c2e"; V.checkTried = true; V.found = false; } }
  if (sample.startsWith("talk")) { V.view = "talk"; if (sample === "talk_refused") { V.reason = "0788 123 456"; V.reasonBad = true; } }
  if (sample === "problem") V.view = "problem"; if (sample.startsWith("results")) { V.view = "results"; V.ready = sample !== "results_wait"; }
  if (sample.startsWith("petition")) { V.view = "petition"; if (sample === "petition_signed") { V.mine = true; V.signed = 1188; } }
  if (sample.startsWith("contest")) { V.view = "contest"; if (sample === "contest_paid") { V.stall = 1; V.free = false; V.pay = "confirmed"; } }
}
/** What the second device shows: the written names as they were really locked, not as they were typed. */
const readViews = (): VtBallotView[] => views().map((v, k) => ({ ...v, choices: v.choices.map((c, i) => { const w = c.write ? V.readWords?.[asks()[k]!.id]?.[i - asks()[k]!.names.length] : undefined; return c.write ? { name: (w && wnReadName(textNumber(w))) || t("vt_other") } : c; }) }));
function body(): string {
  const L = o(), v = V.view, now = Date.now();
  if (v === "door") return vtDoorHtml({ title: voteTitle(), from: ORG, logo: crest(), when: V.when, opens: V.when === "soon" ? now + 30 * HOUR : null, closes: now + 53 * HOUR, voted: V.voted, again: V.again, sheet: true, pressure: true, passing: true, pass: V.pass, badCode: V.badCode, second: V.second, names: V.when === "soon", signIn: V.signIn, onPaper: V.onPaper, passed: V.passed }, L);
  if (v === "meet") return vtMeetHtml({ title: t("vp_chair"), from: ORG, closes: now + 9 * 60_000, ref: V.ref, contact: V.contact, sent: V.lostSent }, L);
  if (v === "home") return vtHomeHtml({ from: ORG, logo: crest(), votes: V.homeNone ? [] : [{ id: "a", title: t("vp_chair"), is: "open", opens: 0, closes: now + 53 * HOUR }, { id: "b", title: t("vp_order"), is: "soon", opens: now + 30 * HOUR, closes: now + 90 * HOUR }, { id: "c", title: t("vp_fee"), is: "results", opens: 0, closes: now - 90 * HOUR }] }, L);
  if (v === "my_name") return ME.html({ title: t("vp_chair"), from: ORG, question: "", supporters: 3, state: N.state, answer_by: plan().answer_by * 1000, over: false, asks: plan().asks, reason: t("vp_why") }, L);
  const back = `<button type="button" class="vt-link vt-back" data-act="vt:go:door">${esc(t("back"))}</button>`;
  const page = v === "ballot" ? vtBallotHtml(views()[V.at]!, L) : v === "review" ? vtReviewHtml(views(), L, V.busy, V.writes ? { typed: V.comment, bad: V.commentBad } : null) : v === "test" && V.test ? vtTestHtml(vtTestAddress(V.test.id, V.test.seed), L)
    : v === "second" ? vtSecondHtml({ title: voteTitle(), asked: readViews(), read: V.read, comment: V.readWords?.["comment"] ? wnReadComment(V.readWords["comment"].map(textNumber)) : "" }, L) : v === "done" ? vtDoneHtml({ title: voteTitle(), receipt: V.receipt, queued: V.queued !== null, kept: V.kept, again: V.again, check: V.number, signedIn: true }, L)
    : v === "sheet" ? vtSheetHtml({ title: voteTitle(), typed: V.sheetTyped, bad: V.sheetBad }, L) : v === "lost" ? vtLostHtml({ ref: V.ref, contact: V.contact, sent: V.lostSent }, L) : v === "check" ? vtCheckHtml({ typed: V.checkTyped, found: V.found, tried: V.checkTried }, L)
    : v === "talk" ? vtTalkHtml({ title: t("vp_motion"), sides: sides(), side: V.side, typed: V.reason, bad: V.reasonBad, sent: V.reasonSent, may: true }, L) : v === "problem" ? vtProblemHtml({ kind: V.prob, place: V.place, sent: V.probSent, hint: "Hall 2" }, L)
    : v === "names" ? vnPutHtml({ title: t("vp_big"), from: ORG, when: vfWhen(plan(), Date.now() / 1000), starts: plan().starts * 1000, ends: plan().ends * 1000, each: plan().each, needs: plan().needs, questions: [{ id: "main", title: t("vp_chair") }, { id: "q2", title: t("vp_board") }], mine: N.mine, typed: N.typed, bad: N.bad, arrived: N.arrived }, L)
    : v === "results" ? vtResultsHtml({ title: t("vp_chair"), from: ORG, logo: crest(), ready: V.ready, taken: V.taken ? t("vp_taken") : undefined, certified: true, rows: V.lists ? [{ name: t("vp_list1"), votes: 260, share_bp: 6250, won: true, people: LISTS[0]!.people.slice(0, 2) }, { name: t("vp_list2"), votes: 156, share_bp: 3750, won: true, people: LISTS[1]!.people.slice(0, 1) }] : V.writes ? [{ name: "Grace Ineza", votes: 171, share_bp: 4171, won: true }, { name: PEOPLE[1]!, votes: 152, share_bp: 3707, won: false }, { name: PEOPLE[0]!, votes: 78, share_bp: 1902, won: false }] : [{ name: PEOPLE[1]!, votes: 212, share_bp: 5096, won: true }, { name: PEOPLE[0]!, votes: 131, share_bp: 3149, won: false }, { name: PEOPLE[2]!, votes: 73, share_bp: 1755, won: false }], blank: 9, other: V.writes ? 9 : 0, turnout_bp: 6296, not_counted: 4, groups: [{ name: "A", turnout_bp: 7100 }, { name: "B", turnout_bp: 5820 }], hidden: 2 }, L)
    : v === "petition" ? vtPetitionHtml({ title: t("vp_pet"), text: t("vp_pet_text"), signed: V.signed, goal: 1500, mine: V.mine, name: V.name, open: true }, L)
    : vtContestHtml({ title: t("vp_con"), choices: STALLS.map((name) => ({ name })), picked: V.stall, free: V.free, count: 10, price: C.money(500), pay: V.pay, soon: ready() ? "" : V.notified ? noticeHtml(t, { level: "success", text: t("notify_me") }) : noticeHtml(t, { level: "info", text: t("coming_soon"), fix: { label: t("notify_me"), act: "notify:votes" } }) }, L);
  return `${V.busy ? "" : back}${page}`;
}
function sides(): Record<"for" | "against", { id: string; text: string; helped: boolean }[]> {
  const eq = vvEqual({ for: ["r1"], against: ["r2"] }, String(Math.floor(Date.now() / HOUR))), make = (ids: string[] = []) => ids.map((id) => ({ id, text: t(REASONS[id as keyof typeof REASONS]), helped: V.helped.includes(id) }));
  return { for: make(eq["for"]), against: make(eq["against"]) };
}
const PATH: Partial<Record<View, string>> = { names: VOTE.forward.address.put, meet: "/meet", home: "/hillside", my_name: VOTE.forward.address.answer, check: VOTER.address.check, second: VOTER.address.check, results: VOTER.address.results, petition: VOTER.address.petitions, contest: VOTER.address.contest, talk: VOTER.address.talk, problem: VOTER.address.problem };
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
  wireNotices(el); wireOutLinks(el, { t: () => t, icon: (id) => DATA.icons[id] ?? "" }); pageWaiting(WAIT, S, el, t, draw);                  // PLACEHOLDER UPDATE 83: the page waits well on a first open
}
/** The cloud's part, played here: the ballot joins the public list and its receipt comes back. */
function arrive(ballot: LockedContest[], number = ""): void {
  if (V.used.includes(vvPrint(ballot))) return;
  V.receipt = trackingCode(V.head, VOTE_ID, ballot); V.head = V.receipt; V.list.push(V.receipt); if (V.forWho) V.passed = V.passed.map((p) => (p.id === V.forWho ? { ...p, state: "voted" } : p)); else V.voted = true; V.forWho = 0; V.number = number; V.queued = null; V.kept = false; V.view = "done"; LOG.emit("BallotCast", { vote_id: VOTE_ID, way: "online_link" }, "server");
}
function lock(then: (ballot: LockedContest[], seed: string) => void): void {
  const values = asks().map((a, k) => lookAt(a, k).values); V.commentBad = V.writes && wnCommentProblem(V.comment) !== null; if (V.commentBad) { draw(); return; } if (values.some((x) => !x) || V.busy || asks().some((a, k) => wrongAt(a, k).some(Boolean))) return; const texts: Record<string, Uint8Array[]> = V.writes ? { comment: wnCommentBlocks(V.comment) } : {}; asks().forEach((a, k) => { if (a.written) texts[a.id] = Array.from({ length: a.written }, (_, j) => (markedAt(k).picked.includes(a.names.length + j) ? wnNameBlock(markedAt(k).wrote[j]) : new Uint8Array(0))); }); V.busy = true; draw();
  window.setTimeout(() => { const seed = vvSeed(), b = publicBallot(vvLockedWith(seed, key(), VOTE_ID, contests(), V.writes ? [...(values as number[][]), []] : (values as number[][]), texts)); V.busy = false; then(b, seed); draw(); }, 60);
}
function readOut(): void {
  const s = window.speechSynthesis as SpeechSynthesis | undefined; if (!s) return; const was = s.speaking; s.cancel(); if (was) return;   // the same button stops it
  const v = views()[V.at]!, u = new SpeechSynthesisUtterance([v.title, v.note ?? "", v.question ?? "", v.words ?? "", document.getElementById("vtLead")?.textContent ?? "", ...v.order.map((i) => `${v.choices[i]!.name}. ${v.choices[i]!.about ?? ""}`)].join(". ")); u.lang = W.htmlLang(); u.volume = { low: 0.4, medium: 0.7, high: 1 }[loadPrefs().volume]; s.speak(u);
}
function saveBadge(): void {
  const css = getComputedStyle($("#screen")), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([vtBadgeSvg(t("vt_i_voted"), { bg: css.getPropertyValue("--brand-primary").trim(), ink: css.getPropertyValue("--on-brand").trim() }, esc)], { type: "image/svg+xml" })); a.download = "i-voted.svg"; document.body.appendChild(a); a.click(); a.remove();
}
const NETWORK = new Set(["signin", "passyes", "passno", "test", "keep", "check", "lost", "sheet", "argue", "report", "sign", "unsign", "free", "buy", "pass", "unpass", "second"]);
/** Putting a name forward and answering for oneself, as the cloud answers: the voter is told the same whoever the name is. */
function forward(v: string, x: string): void {
  if (V.view === "my_name" && ME.act(v, x, draw)) return; const now = Date.now() / 1000;
  if (v === "back" && S.online) N.mine = N.mine.filter((m) => m.id !== Number(x));
  if (v === "put" && S.online) {
    const w = N.typed[x] ?? { name: "", ref: "" }, mine = N.mine.filter((m) => m.q === x), who = w.name.trim() || w.ref.trim(), bad = !who ? "name" : vfPutProblem(plan(), now, x, false, mine.length, mine.some((m) => vfKey(m.name) === vfKey(who))); N.arrived = ""; N.bad = bad ? { q: x, why: bad } : null;
    if (!bad) { N.mine.push({ id: 10 + ++N.n, q: x, name: who, asked: false }); delete N.typed[x]; N.arrived = x; }
  }
  if (v === "yes") { ME.open = true; ME.tried = false; }
  if ((v === "no" || v === "send") && S.online) { ME.tried = v === "send"; if (vfAnswerProblem(plan(), now, N.state, v === "send", v === "send" ? ME.shown() : null)) { draw(); return; } N.state = v === "send" ? "yes" : N.state === "listed" ? "withdrawn" : "no"; ME.open = false; LOG.emit("VoteNameAnswered", { vote_id: VOTE_ID, yes: v === "send" }, "server"); }
  draw();
}
function act(a: string): void {
  const [k = "", v = "", x = ""] = a.split(":"); if (k === "vn") { forward(v, x); return; } if (k === "notify") { V.notified = true; draw(); return; }
  if (k !== "vt" || V.busy || (NETWORK.has(v) && !S.online)) return; const i = Number(x), kind = asks()[V.at]!.kind;
  if (v === "go") { const to = x as View; if (to === "review") { V.tried = true; if (look().stop || wrongAt(asks()[V.at]!, V.at).some(Boolean)) { draw(); return; } if (V.at < asks().length - 1) { goAt(V.at + 1); draw(); atQuestion(); return; } } if (to === "door") V.forWho = 0; if (to === "ballot" && V.view !== "review") { V.marks = []; V.at = 0; V.picked = []; V.given = {}; V.wrote = []; V.tried = false; } V.view = to; }
  if (v === "at") { goAt(i); V.view = "ballot"; draw(); atQuestion(); return; }
  if (v === "pick") V.picked = kind === "choose" ? [i] : V.picked.includes(i) ? V.picked.filter((p) => p !== i) : [...V.picked, i];
  if (v === "more" || v === "less") { const used = Object.values(V.given).reduce((p, q) => p + q, 0), n = V.given[i] ?? (v === "more" && kind === "scores" ? -1 : 0); if (v === "less" && n > 0) V.given = { ...V.given, [i]: n - 1 }; if (v === "more" && (kind === "scores" ? n < TOP : kind === "credits" ? n < WISH && vvCost(Object.values({ ...V.given, [i]: n + 1 })) <= WISH ** 2 : used < POINTS)) V.given = { ...V.given, [i]: n + 1 }; }
  if (v === "print") { printPage(vtReceiptPage({ title: voteTitle(), from: ORG, receipt: V.receipt, lang: W.htmlLang(), dir: $("#screen").getAttribute("dir") ?? "ltr" }, o())); return; }
  if (v === "large") V.large = !V.large; if (v === "read") { readOut(); return; }
  if (v === "cast") { if (S.online) { lock((b) => { arrive(b); }); return; } V.queued = [1]; lock((b) => { waiting = b; V.view = "done"; }); return; }
  if (v === "test") { lock((b, seed) => { V.used.push(vvPrint(b)); V.test = { id: newId().replace(/-/g, "").slice(0, 12), seed, ballot: b }; V.read = vvReadTest(seed, key(), contests(), b)?.slice(0, asks().length) ?? null; V.readWords = vvReadWords(seed, key(), contests(), b); V.view = "test"; LOG.emit("BallotChallenged", { vote_id: VOTE_ID }, "server"); }); return; }
  if (v === "fresh") { V.test = null; V.read = null; V.marks = []; V.at = 0; V.picked = []; V.given = {}; V.tried = false; V.wrote = []; V.comment = ""; V.view = "ballot"; }
  if (v === "keep") V.kept = true; if (v === "badge") { saveBadge(); return; }
  if (v === "check") { V.checkTried = true; V.found = V.list.includes(V.checkTyped.replace(/\s/g, "").toLowerCase()); }
  if (v === "sheet") { const at = CODES.findIndex((c) => vvTidy(c) === vvTidy(V.sheetTyped)); V.sheetBad = at < 0; if (at >= 0) { V.several = false; V.kind = "choose"; V.at = 0; V.picked = [at]; const n = vvOpenNumber(VOTE_ID, SHEET, CODES[at]!, vvSeal(VOTE_ID, SHEET, CODES[at]!, NUMBERS[at]!)); lock((b) => { arrive(b, n); }); return; } }
  if (v === "signin" && S.online) V.signIn = false;
  if (v === "passyes" && S.online) V.passed = V.passed.map((p) => (p.id === i ? { ...p, state: "accepted" } : p)); if (v === "passno" && S.online) V.passed = V.passed.filter((p) => p.id !== i); if (v === "passcast") { V.forWho = i; V.marks = []; V.at = 0; V.picked = []; V.given = {}; V.wrote = []; V.tried = false; V.view = "ballot"; }
  if (v === "ask") { V.ref = V.contact = ""; V.lostSent = false; V.view = "meet"; }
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
/** The next question starts at its own top, and a screen reader hears its title. */
function atQuestion(): void { const box = $("#screen").querySelector(".pbody"); if (box) box.scrollTop = 0; $("#screen").querySelector<HTMLElement>(".vt-q")?.focus({ preventScroll: true }); }
let waiting: LockedContest[] | null = null;
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "fail", "real", "country", "dark", "lang", "turn"], S, W, C) + `<p class="hint" data-names="off">${esc(t("vt_sheet"))}: <bdi>${CODES.map((c, i) => `${esc(PEOPLE[i]!)} ${c} (${NUMBERS[i]})`).join(" · ")}</bdi></p>` + anyDeviceHtml(t);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), SAMPLES, (k) => { load(k as Sample); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; load("open"); panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled") && b.tagName !== "INPUT") act(b.dataset["act"] ?? ""); });
  $("#screen").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["file"] && el.files?.[0]) { ME.file(el.dataset["file"].slice(3), el.files[0], draw); return; } if (el.dataset["act"]) act(el.dataset["act"]); if (el.dataset["in"] === "vt:vtKind") V.prob = el.value; });
  $("#screen").addEventListener("input", (e) => {                                                             // typing never redraws: nothing typed is lost
    const el = e.target as HTMLInputElement, f = ({ "vt:vtReceipt": "checkTyped", "vt:vtSheet": "sheetTyped", "vt:vtRef": "ref", "vt:vtContact": "contact", "vt:vtReason": "reason", "vt:vtPlace": "place", "vt:vtPass": "passTyped" } as const)[el.dataset["in"] as "vt:vtRef"]; if (f) V[f] = el.value; if ((el.dataset["in"] ?? "").startsWith("vt:vtWrote")) V.wrote[Number(el.dataset["in"]!.slice(10)) - asks()[V.at]!.names.length] = el.value; if (el.dataset["in"] === "vt:vtComment") V.comment = el.value; const n = el.dataset["in"] ?? ""; if (n.startsWith("vn:vnName-") || n.startsWith("vn:vnRef-")) { const [w, q = ""] = n.slice(3).split("-"), was = N.typed[q] ?? { name: "", ref: "" }; N.typed[q] = w === "vnName" ? { ...was, name: el.value } : { ...was, ref: el.value }; } else if (n.startsWith("vn:")) ME.input(n.slice(3), el.value);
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
