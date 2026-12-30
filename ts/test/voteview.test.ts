import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VOTER, vvCost, vvLook } from "../src/votevoter.js";
import type { VvBallot, VvMarks } from "../src/votevoter.js";
import { vtBadgeSvg, vtBallotHtml, vtCheckHtml, vtContestHtml, vtDoneHtml, vtDoorHtml, vtLostHtml, vtPetitionHtml, vtProblemHtml, vtReceiptPage, vtResultsHtml, vtReviewHtml, vtSecondHtml, vtSheetHtml, vtTalkHtml, vtTestAddress, vtTestHtml } from "../src/voteview.js";
import type { VtBallotView, VtDoor, VtLook } from "../src/voteview.js";

const pack = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf8")) as Record<string, string>;
const WORDS: Record<string, string> = { ...pack("shell"), ...pack("fields"), ...pack("vote"), back: pack("pos")["back"]!, change: pack("pos")["change"] ?? "Change" };
/** Every word a page asks for must exist, with every place in it filled. */
const t = (k: string, v: Record<string, string | number> = {}): string => { const w = WORDS[k]; assert.ok(w, `the word ${k} exists`); const s = w.replace(/\{(\w+)\}/g, (_, n: string) => { assert.ok(n in v, `${k} is told ${n}`); return String(v[n]); }); return s; };
const o: VtLook = { t, esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: (id) => `<i data-ic="${id}"></i>`, when: (at) => `day ${at}`, num: String, pct: (bp) => `${bp / 100}%`, online: true };
const off: VtLook = { ...o, online: false };
const door = (d: Partial<VtDoor> = {}): string => vtDoorHtml({ title: "Chair", from: "Co-op", when: "open", opens: 1, closes: 2, voted: false, again: true, sheet: true, pressure: true, passing: true, pass: "", badCode: false, second: "", ...d }, o);
const ballot = (kind: VvBallot, marks: VvMarks, more: Partial<VtBallotView> = {}): VtBallotView => { const list = Array.isArray(marks); return { title: "Chair", from: "Co-op", ballot: kind, choices: [{ name: "Amina <b>" }, { name: "Jean", about: "More classes" }, { name: "Rose" }], order: [2, 0, 1], picked: list ? marks as number[] : [], given: list ? {} : marks as Record<number, number>, top: 5, points: 10, look: vvLook(kind, 3, marks, { top: 5, points: 10, blank: true }), tried: false, large: false, ...more }; };

test("the first page offers only what the person can do now", () => {
  assert.match(door(), /vt:go:ballot/); assert.match(door(), /vt:go:sheet/); assert.match(door(), /vt:second/);
  for (const d of [{ when: "soon" }, { when: "closed" }, { badCode: true }, { voted: true, again: false }] as Partial<VtDoor>[]) { const h = door(d); assert.doesNotMatch(h, /vt:go:ballot|vt:pass|vt:second/); assert.match(h, /vt:go:check/); }
  assert.match(door({ badCode: true }), /vt:go:lost/); assert.match(door({ second: "AB-CD" }), /AB-CD/); assert.match(door({ pass: "asked" }), /vt:unpass/);
});
test("a ballot shows the names in the voter's own order, escapes them, and says exactly why it cannot go on", () => {
  const h = vtBallotHtml(ballot("choose", []), o); assert.ok(h.indexOf("Rose") < h.indexOf("Amina") && h.indexOf("Amina") < h.indexOf("Jean")); assert.doesNotMatch(h, /<b>/);
  const p = vtBallotHtml(ballot("points", { 0: 3, 1: 6 }, { tried: true }), o); assert.match(p, /Left: 1/); assert.match(p, /Use all 10 points/);
  for (const k of ["approve", "rank", "scores"] as VvBallot[]) assert.ok(vtBallotHtml(ballot(k, k === "scores" ? {} : []), o));
});
test("the review shows the choice before anything is locked, warns about a blank one, and the device test needs the internet", () => {
  const r = vtReviewHtml(ballot("choose", [1]), o, false); assert.match(r, /Jean/); assert.doesNotMatch(r, /Rose/); assert.match(vtReviewHtml(ballot("choose", []), o, false), /blank vote/); assert.match(vtReviewHtml(ballot("choose", [1]), off, false), /data-act="vt:test" disabled data-why/); assert.doesNotMatch(vtReviewHtml(ballot("choose", [1]), o, true), /vt:cast/);
});
test("the test's secret travels only after the #, and the second device shows what was locked", () => {
  const a = vtTestAddress("b1", "seed"); assert.ok(a.startsWith(`https://${VOTER.address.host}${VOTER.address.check}#`)); assert.equal(a.split("#")[1], "b1.seed"); assert.doesNotMatch(a.split("#")[0]!, /seed|\?/); assert.match(vtTestHtml(a, o), /<svg class="qr-code"/); assert.doesNotMatch(vtTestHtml(a, o).replace(/<svg[\s\S]*?<\/svg>/, ""), /seed/);
  assert.match(vtSecondHtml({ asked: [ballot("choose", [])], title: "Chair", read: [[0, 1, 0]] }, o), /Jean/); assert.doesNotMatch(vtSecondHtml({ asked: [ballot("choose", [])], title: "Chair", read: null }, o), /Jean/);
});
test("the receipt and the badge never carry a choice, and a vote kept offline is never called done", () => {
  const d = { title: "Chair", receipt: "abcdef0123456789", queued: false, kept: false, again: true, check: "", signedIn: true }, h = vtDoneHtml(d, o); assert.match(h, /abcdef01 23456789/); assert.doesNotMatch(h, /Jean|Rose|Amina/);
  const q = vtDoneHtml({ ...d, queued: true }, off); assert.doesNotMatch(q, /public list|abcdef01/); assert.match(q, /Saved on this device/); assert.doesNotMatch(vtDoneHtml({ ...d, signedIn: false }, o), /vt:keep/); assert.match(vtDoneHtml({ ...d, check: "9310" }, o), /9310/);
  const b = vtBadgeSvg("I voted", { bg: "#fff", ink: "#000" }, o.esc); assert.match(b, /I voted/); assert.doesNotMatch(b, /Jean|abcdef/);
});
test("the other pages: a wrong receipt, a lost code, a code sheet, a reason, a problem", () => {
  assert.match(vtCheckHtml({ typed: "x", found: false, tried: true }, o), /aria-invalid/); assert.doesNotMatch(vtCheckHtml({ typed: "x", found: null, tried: false }, o), /aria-invalid/);
  const sent = vtLostHtml({ ref: "M-1", contact: "a@b.c", sent: true }, o); assert.match(sent, /If these match/); assert.doesNotMatch(sent, /M-1|a@b\.c/, "never says whether the person is on the roll");
  assert.match(vtSheetHtml({ title: "Chair", typed: "", bad: false }, o), /data-secret/); assert.match(vtSheetHtml({ title: "Chair", typed: "AA", bad: true }, o), /not on your sheet/);
  const talk = { title: "Sundays", sides: { for: [{ id: "r1", text: "Free <i>", helped: false }], against: [] }, side: "for" as const, typed: "", bad: false, sent: false, may: true }; assert.doesNotMatch(vtTalkHtml(talk, o), /<i>/); assert.doesNotMatch(vtTalkHtml({ ...talk, may: false }, o), /vtReason/);
  const p = vtProblemHtml({ kind: "long_wait", place: "", sent: false, hint: "Hall 2" }, o); for (const k of VOTER.problem.kinds) assert.match(p, new RegExp(`value="${k}"`)); assert.match(p, /emergency number/);
});
test("results wait for the count and say when small groups are left out; a petition and a contest are honest about what counts", () => {
  const r = { title: "Chair", from: "Co-op", ready: true, certified: true, rows: [{ name: "Jean", votes: 212, share_bp: 5096, won: true }], blank: 9, turnout_bp: 6300, not_counted: 4, groups: [], hidden: 1 }; assert.match(vtResultsHtml(r, o), /212/); assert.match(vtResultsHtml(r, o), /Small groups/); assert.doesNotMatch(vtResultsHtml({ ...r, ready: false }, o), /212|Jean/);
  const p = { title: "Crossing", text: "x", signed: 1500, goal: 1500, mine: false, name: false, open: true }; assert.match(vtPetitionHtml(p, o), /goal is reached/); assert.match(vtPetitionHtml(p, o), /vt:sign/); assert.doesNotMatch(vtPetitionHtml({ ...p, open: false }, o), /vt:sign/); assert.match(vtPetitionHtml({ ...p, mine: true }, o), /vt:unsign/);
  const c = { title: "Stall", choices: [{ name: "A" }], picked: 0, free: true, count: 10, price: "$5.00", pay: "" as const, soon: "" }; assert.match(vtContestHtml(c, o), /not an election/); assert.doesNotMatch(vtContestHtml({ ...c, pay: "sent" }, o), /data-act="vt:buy"/); assert.match(vtContestHtml(c, off), /vt:buy" disabled/); assert.doesNotMatch(vtContestHtml({ ...c, soon: "<p>soon</p>" }, o), /\$5/);
});

test("several questions: which one it is, how many may be chosen, what stands beside the names, and a way back to each", () => {
  const paper = { name: "By-laws <x>", file: "data:application/pdf;base64,AA==", as: "a.pdf" }, names = [{ name: "Amina", photo: "data:image/png;base64,AA==", video: "https://video.example/a", paper }, { name: "Jean" }, { name: "Rose" }];
  const q2 = ballot("approve", [0], { at: 1, of: 3, question: "Which two?", words: "Read first", note: "Next part", papers: [paper], least: 2, most: 2, choices: names, look: vvLook("approve", 3, [0], { least: 2, most: 2 }), tried: true, way: "alphabet" }), h = vtBallotHtml(q2, o);
  assert.match(h, /Question 2 of 3/); assert.match(h, /Which two\?/); assert.match(h, /Choose exactly 2\. Chosen: 1\./); assert.match(h, /alphabetical order/); assert.match(h, /data-act="vt:at:0"/); assert.match(h, /By-laws &#60;x/); assert.match(h, /https:\/\/video\.example\/a/); assert.equal(h.match(/vt-face/g)?.length, 3, "a name with no photo keeps the same room"); assert.match(h, /data-form/);
  const words = (least: number | null, most: number | null): string => vtBallotHtml({ ...q2, tried: false, least, most }, o); assert.match(words(1, 2), /Choose up to 2/); assert.match(words(2, null), /Choose at least 2/); assert.doesNotMatch(words(null, null), /Chosen:/);
  const r = vtReviewHtml([ballot("choose", [1], { question: "Chair", of: 3 }), { ...ballot("choose", []), question: "Fee", at: 1, of: 3 }, q2], o, false); assert.match(r, /vt:at:0/); assert.match(r, /vt:at:2/); assert.match(r, /blank vote/); assert.equal(r.match(/data-act="vt:cast"/g)?.length, 1);
  const p = vtReceiptPage({ title: "Chair", from: "Co-op", receipt: "abcdef0123456789", lang: "en", dir: "ltr" }, o); assert.match(p, /abcdef01 23456789/); assert.doesNotMatch(p, /Jean|Amina|Rose/); assert.match(p, /never how you voted/);
});

test("the organisation's logo stands on the first page and the results, and never on the ballot", () => {
  const pic = "data:image/webp;base64,AA"; assert.ok(door({ logo: pic }).includes(pic)); assert.ok(!door().includes("<img"));
  assert.ok(!/logo/.test(vtBallotHtml.toString()), "a ballot is never given one");
});
test("strong wishes: the voter sees what each vote costs, and can never spend more than the count accepts", () => {
  // 9 points: two votes (4) and one vote (1) leave 4; a third vote for the first would make 9 + 1 = 10
  const at = (given: Record<number, number>): string => vtBallotHtml({ title: "Wishes", from: "Co-op", ballot: "credits", choices: [{ name: "Park" }, { name: "Well" }], order: [0, 1], picked: [], given, top: 3, points: 0, look: vvLook("credits", 2, given, { top: 3, blank: true }), tried: false, large: false } as VtBallotView, o);
  const off = (h: string, i: number): boolean => new RegExp(`data-act="vt:more:${i}"[^>]* disabled`).test(h); assert.deepEqual([off(at({ 0: 2, 1: 1 }), 0), off(at({ 0: 2, 1: 1 }), 1), off(at({ 0: 2 }), 0)], [true, false, false]);
  assert.deepEqual([vvCost([2, 1]), vvLook("credits", 2, { 0: 3, 1: 1 }).stop, vvLook("credits", 2, { 0: 2, 1: 2 }).values], [5, "credits_over", [2, 2]]);
});
