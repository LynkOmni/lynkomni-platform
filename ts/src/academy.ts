/** LynkAcademy's rules for one learner and one question (build section 7, blueprint 78; catalog/academy.v1.json through
 *  ts/src/academy.generated.ts): marking, the paper drawn for one person, exam time, when a lesson opens, renewals, cards to
 *  remember, the study helper that answers only in the course's own words, practice talks written by the teacher, and a lesson by
 *  text on a basic phone. Pure functions: nothing here is kept, and nothing here decides about a person. Marks are whole
 *  ten-thousandths rounded down once; a pass is always worked on the exact points. */
import { ACADEMY_RULES } from "./academy.generated.js";
import { addMonths, dayNumber, fromDayNumber } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const AC = ACADEMY_RULES;
export type AcQKind = (typeof AC.questions.kinds)[number];
export type AcLevel = (typeof AC.questions.levels)[number];
/** A question. right: the option numbers (one, many, yes_no: 0 is yes), the accepted words (short), the number and how far off is still right (number),
 *  the options in their right order (order), or for each left item the option that belongs to it (match). */
export interface AcQuestion {
  id: string; bank: string; kind: AcQKind; level: AcLevel; points: number; text: string; options?: readonly string[]; left?: readonly string[];
  right?: readonly number[]; words?: readonly string[]; number?: { is: string; within: string }; explain?: string; retired?: boolean;
}
export type AcAnswer = number | readonly number[] | string | null;
export interface AcPick { bank: string; level: AcLevel | null; n: number }
export interface AcMark { bp: number; earned: [number, number]; passed: boolean; open: string[] }

export const acPrint = (...x: readonly unknown[]): string => shaHex(sha256(shaUtf8(JSON.stringify(x))));
export const acTidy = (s: unknown): string => String(s ?? "").normalize("NFKC").toLowerCase().replace(/[\s\u00a0]+/g, " ").replace(/^[\s.,;:!?'"“”‘’()]+|[\s.,;:!?'"“”‘’()]+$/g, "").trim();

/** A typed number as an exact fraction of whole numbers: digits of any script, the reader's own decimal sign, spaces and grouping left out. null when it is not a number. */
export function acNumber(text: unknown, decimal: "." | "," = "."): [bigint, bigint] | null {
  let s = String(text ?? "").normalize("NFKC").replace(/[\s\u00a0\u202f'’]/g, "").replace(/\u2212/g, "-").replace(/\u066b/g, decimal).replace(/\u066c/g, "");
  s = [...s].map((c) => { if (!/\p{Nd}/u.test(c) || /[0-9]/.test(c)) return c; let z = c.codePointAt(0)!, n = 0; while (n < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) { z -= 1; n += 1; } return String(n); }).join("");
  s = s.replaceAll(decimal === "." ? "," : ".", "").replace(decimal, ".");
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (!m[2] && !m[3])) return null;
  const f = m[3] ?? "", top = BigInt((m[2] || "0") + f);
  return [m[1] === "-" ? -top : top, 10n ** BigInt(f.length)];
}
const acAbs = (x: bigint): bigint => (x < 0n ? -x : x);

/** One answer's share of its points as an exact fraction, or null when only a person can mark it. Nothing answered earns nothing, open questions included. */
export function acMarkOne(q: AcQuestion, a: AcAnswer, decimal: "." | "," = "."): [number, number] | null {
  if (a === null || a === undefined || a === "" || (Array.isArray(a) && a.length === 0)) return [0, 1];
  const list = Array.isArray(a) ? (a as readonly number[]) : typeof a === "number" ? [a] : [];
  switch (q.kind) {
    case "open": return null;
    case "one": case "yes_no": return [list.length === 1 && list[0] === q.right?.[0] ? 1 : 0, 1];
    case "many": { const want = new Set(q.right ?? []), got = new Set(list); let n = 0; for (const x of got) n += want.has(x) ? 1 : -1; return [Math.max(0, n), Math.max(1, want.size)]; }
    case "short": return [(q.words ?? []).some((w) => acTidy(w) === acTidy(a)) ? 1 : 0, 1];
    case "number": {
      const g = acNumber(a, decimal), is = acNumber(q.number?.is), w = acNumber(q.number?.within ?? "0");
      return [g && is && w && acAbs(g[0] * is[1] - is[0] * g[1]) * w[1] <= w[0] * g[1] * is[1] ? 1 : 0, 1];
    }
    default: { const want = q.right ?? []; return [want.reduce((n, x, i) => n + (list[i] === x ? 1 : 0), 0), Math.max(1, want.length)]; }
  }
}
/** The mark of a whole paper. by: what a person gave an open question, out of its points. Until every open question has one, open lists them and nobody has passed. */
export function acMark(qs: readonly AcQuestion[], answers: Readonly<Record<string, AcAnswer>>, pass: number = AC.marks.pass_default, by: Readonly<Record<string, number>> = {}, decimal: "." | "," = "."): AcMark {
  let top = 0n, down = 1n, all = 0n; const open: string[] = [];
  for (const q of qs) {
    all += BigInt(q.points);
    let f = acMarkOne(q, answers[q.id] ?? null, decimal);
    if (!f) { if (by[q.id] === undefined) { open.push(q.id); continue; } f = [by[q.id]!, q.points]; }
    top = top * BigInt(f[1]) + BigInt(q.points) * BigInt(f[0]) * down; down *= BigInt(f[1]);
  }
  if (all === 0n) return { bp: 0, earned: [0, 0], passed: false, open };
  const bp = Number((top * BigInt(AC.marks.full)) / (down * all));
  return { bp, earned: [Number(top / down), Number(all)], passed: open.length === 0 && top * BigInt(AC.marks.full) >= BigInt(pass) * down * all, open };
}

/** What stops a bank from giving everybody an equal paper: too few questions, or questions worth different points in one pick. */
export function acPickProblem(bank: readonly AcQuestion[], picks: readonly AcPick[]): "bank_small" | "points_differ" | null {
  const from = (p: AcPick) => bank.filter((q) => !q.retired && q.bank === p.bank && (p.level === null || q.level === p.level));
  for (const p of picks) if (p.n < 1 || from(p).length < p.n) return "bank_small";
  for (const p of picks) if (from(p).length > p.n && new Set(from(p).map((q) => q.points)).size > 1) return "points_differ";
  return null;
}
/** One person's paper: the same rule for everyone, drawn from a seed, with questions they have not seen before first. The order of the options is theirs too. */
export function acPaper(bank: readonly AcQuestion[], picks: readonly AcPick[], seed: string, seen: readonly string[] = []): { ids: string[]; options: Record<string, number[]> } {
  const ids: string[] = [], options: Record<string, number[]> = {}, was = new Set(seen);
  for (const p of picks) {
    const pool = bank.filter((q) => !q.retired && q.bank === p.bank && (p.level === null || q.level === p.level) && !ids.includes(q.id)).map((q) => ({ q, k: acPrint(seed, q.id) }));
    pool.sort((a, b) => Number(was.has(a.q.id)) - Number(was.has(b.q.id)) || (a.k < b.k ? -1 : 1));
    for (const { q } of pool.slice(0, p.n)) {
      ids.push(q.id);
      if (q.options && q.kind !== "yes_no") options[q.id] = q.options.map((_, i) => i).sort((a, b) => (acPrint(seed, q.id, a) < acPrint(seed, q.id, b) ? -1 : 1));
    }
  }
  return { ids, options };
}
/** Minutes for this person: the exam's own time and their extra time on top, rounded up to a whole minute. */
export const acSitMinutes = (minutes: number, extra = 0): number => Math.ceil((minutes * (100 + Math.min(Math.max(0, extra), AC.exam.extra_time_most))) / 100);

export interface AcRelease { kind: (typeof AC.course.releases)[number]; day?: string; days?: number }
/** Whether a lesson is open today, and if not, on which day it opens (null when it waits for the lesson before it). */
export function acOpens(r: AcRelease, started: string, today: string, before: boolean): { open: boolean; day: string | null } {
  if (r.kind === "in_order") return { open: before, day: null };
  const day = r.kind === "on_day" ? r.day ?? today : r.kind === "after_days" ? fromDayNumber(dayNumber(started) + (r.days ?? 0)) : null;
  return { open: day === null || day <= today, day: day !== null && day > today ? day : null };
}
/** Until when training counts. A renewal finished while it is open starts from the old last day; one finished early or late starts from the day it was finished. */
export function acUntil(done: string, months: number | null, was: string | null = null): string | null {
  if (!months) return null;
  const keeps = was !== null && done <= was && dayNumber(was) - dayNumber(done) <= AC.compliance.renew_open_days;
  return addMonths(keeps ? was : done, months);
}
/** A card to remember: known goes to the next, longer wait; not known starts again. */
export function acCard(box: number, known: boolean, today: string): { box: number; due: string } {
  const b = known ? Math.min(box + 1, AC.cards.days.length - 1) : 0;
  return { box: b, due: fromDayNumber(dayNumber(today) + AC.cards.days[b]!) };
}

/** Words of a text in any script: scripts written without spaces are read in pairs of letters. */
export function acWords(text: string): string[] {
  const out: string[] = [];
  for (const w of acTidy(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    for (const part of w.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]+|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]+/gu) ?? []) {
      const c = [...part];
      if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]/u.test(part)) { if (c.length === 1) out.push(part); else for (let i = 0; i + 1 < c.length; i++) out.push(c[i]! + c[i + 1]!); }
      else out.push(part);
    }
  }
  return out;
}
const acSentences = (text: string): string[] => (text.replace(/\s+/g, " ").match(/[^.!?。！？।॥۔؟።]+[.!?。！？।॥۔؟።]*/gu) ?? []).map((s) => s.trim()).filter(Boolean);
export interface AcPassage { lesson: string; text: string }
export type AcHelp = { kind: "found"; lesson: string; text: string } | { kind: "not_covered" } | { kind: "exam_open" } | { kind: "quiz_open"; lesson: string | null };
/** The study helper: the course's own sentences that answer the question, with their lesson, or that the course does not cover it. Two words match when
 *  they are the same or share a long beginning. A question copied from a quiz the learner still has to take gets the lesson, never the answer. */
export function acHelp(question: string, lessons: readonly AcPassage[], o: { exam?: boolean; quiz?: readonly string[] } = {}): AcHelp {
  if (o.exam) return { kind: "exam_open" };
  const rows = lessons.flatMap((l) => acSentences(l.text).map((text) => ({ lesson: l.lesson, text, w: new Set(acWords(text)) }))), ask = [...new Set(acWords(question))];
  const noGaps = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]/u;
  const like = (a: string, b: string): boolean => { const n = Math.min(a.length, b.length), k = Math.max(5, n - 2); return (n >= 3 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a))) || (n >= 5 && a.slice(0, k) === b.slice(0, k)); };
  const has = (w: string, set: ReadonlySet<string>): boolean => set.has(w) || (!noGaps.test(w) && w.length >= 3 && [...set].some((x) => like(w, x)));
  // Short words and words in most sentences say little; a word the course never uses counts against the answer.
  const weigh = new Map(ask.map((w) => {
    const n = rows.filter((r) => has(w, r.w)).length, short = [...w].length <= 3 && !/\p{Nd}/u.test(w) && !noGaps.test(w);
    return [w, short ? 1 : n === 0 ? 2 : n * 2 > rows.length && rows.length > 3 ? 1 : 4];
  }));
  const all = ask.reduce((n, w) => n + weigh.get(w)!, 0);
  let best: (typeof rows)[number] | null = null, top = 0;
  for (const r of rows) { const s = ask.reduce((n, w) => n + (has(w, r.w) ? weigh.get(w)! : 0), 0); if (s > top) { top = s; best = r; } }
  const quiz = (o.quiz ?? []).some((q) => { const w = [...new Set(acWords(q))]; return w.length > 0 && w.filter((x) => ask.includes(x)).length * AC.marks.full >= AC.helper.same_question_bp * w.length; });
  const sure = best !== null && all > 0 && top >= 4 && top * AC.marks.full >= AC.helper.sure_bp * all;
  if (quiz) return { kind: "quiz_open", lesson: sure ? best!.lesson : null };
  return sure ? { kind: "found", lesson: best!.lesson, text: best!.text } : { kind: "not_covered" };
}

/** A practice talk written by the teacher: what the other person says, and what a good answer covers (any of the words). */
export interface AcTurn { say: string; goals: readonly { id: string; words: readonly string[]; tip: string }[] }
export interface AcTalkState { turn: number; tries: number; met: string[]; missed: { id: string; tip: string }[]; over: boolean }
export const acTalkStart = (): AcTalkState => ({ turn: 0, tries: 0, met: [], missed: [], over: false });
export function acTalkSay(turns: readonly AcTurn[], s: AcTalkState, reply: string): AcTalkState {
  if (s.over || !acTidy(reply)) return s;
  const said = ` ${acWords(reply).join(" ")} `, t = turns[s.turn]!;
  const met = [...s.met, ...t.goals.filter((g) => !s.met.includes(g.id) && g.words.some((w) => said.includes(` ${acWords(w).join(" ")} `))).map((g) => g.id)];
  const left = t.goals.filter((g) => !met.includes(g.id)), tries = s.tries + 1;
  if (left.length && tries < AC.talk.most_tries) return { ...s, met, tries };
  const turn = s.turn + 1;
  return { turn, tries: 0, met, missed: [...s.missed, ...left.map((g) => ({ id: g.id, tip: g.tip }))], over: turn >= turns.length };
}

/** A lesson as text messages for a basic phone: whole words, as many letters as one message holds in that script, 9 for more. */
export function acPhonePages(text: string): string[] {
  const s = text.replace(/\s+/g, " ").trim(), most = /^[\x20-\x7e\n]*$/.test(s) ? AC.phone.plain_letters : AC.phone.other_letters, room = most - 6, out: string[] = [];
  let line = "";
  for (const w of s.split(" ")) {
    let word = w;
    while (word.length > room) { if (line) { out.push(line); line = ""; } let cut = room; if (/[\ud800-\udbff]/.test(word[cut - 1]!)) cut -= 1; out.push(word.slice(0, cut)); word = word.slice(cut); }
    if (line && line.length + 1 + word.length > room) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.length > 1 ? out.map((p, i) => (i + 1 < out.length ? `${p}\n9 >` : p)) : out;
}
/** A digit typed on a basic phone, in any script, as an option number from 0; null when it is not one of the choices. */
export function acPhoneChoice(text: string, options: number): number | null { const n = acNumber(text); return n && n[1] === 1n && n[0] >= 1n && n[0] <= BigInt(options) ? Number(n[0]) - 1 : null; }
