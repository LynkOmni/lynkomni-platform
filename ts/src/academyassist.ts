/** LynkAssist in LynkAcademy (blueprint 78.19; catalog/academy.v1.json assist): a revision plan from what a learner missed and has not
 *  done yet, draft lessons from a teacher's notes, training suggested for somebody whose colleagues in the same job already have it,
 *  and what to try where learners stop. Everything here only suggests: a person saves, agrees or leaves it. Nothing here gives a mark,
 *  passes or fails anyone, makes a certificate, decides who may learn, or shows a right answer. */
import { ACADEMY_RULES } from "./academy.generated.js";
import { acHelp, acMark, acTidy, acWords } from "./academy.js";
import type { AcPassage } from "./academy.js";
import type { AcEnrol, AcLesson, LiveAcademy } from "./academylive.js";
import { dayNumber, fromDayNumber } from "./books.js";

const AA = ACADEMY_RULES.assist;
export interface AaStep { day: string; lesson: string; why: "missed" | "to_do" }
/** Lessons to look at again, shared out over the coming days: first those behind the questions the learner got wrong in the newest try
 *  of each quiz, then those not done yet, in the course's own order. `say` turns a text into the reader's words. */
export function aaRevision(e: AcEnrol, lessons: readonly AcLesson[], day: string, say: (s: string) => string, text: (l: AcLesson) => string): AaStep[] {
  const read: AcPassage[] = lessons.filter((l) => (AA.reads as readonly string[]).includes(l.kind)).map((l) => ({ lesson: l.id, text: `${say(l.title)}. ${text(l)}` })), missed = new Set<string>();
  for (const l of lessons) {
    const t = e.tries.filter((x) => x.lesson === l.id && x.sent && x.mark && !x.void).pop(); if (!t) continue;
    for (const id of t.paper.ids) {
      const q = t.bank.find((b) => b.id === id); if (!q || q.retired || t.mark!.open.includes(id) || acMark([q], t.answers, ACADEMY_RULES.marks.full, t.by).passed) continue;
      const h = [q.explain, q.text].filter(Boolean).map((x) => acHelp(say(x!), read)).find((x) => x.kind === "found"); if (h?.kind === "found") missed.add(h.lesson); else missed.add(l.id);
    }
  }
  const at = (id: string): number => lessons.findIndex((l) => l.id === id), again = [...missed].sort((a, b) => at(a) - at(b)), rest = lessons.filter((l) => !e.lessons[l.id] && !missed.has(l.id)).map((l) => l.id);
  const all = [...again.map((lesson) => ({ lesson, why: "missed" as const })), ...rest.map((lesson) => ({ lesson, why: "to_do" as const }))], each = Math.max(1, Math.ceil(all.length / AA.plan_days));
  return all.map((x, i) => ({ day: fromDayNumber(dayNumber(day) + Math.floor(i / each)), ...x }));
}
export interface AaDraft { title: string; text: string; minutes: number }
/** Draft lessons from notes: an empty line starts a new part; a short first line without a full stop is its title, otherwise its first words are. */
export function aaLessons(notes: string): AaDraft[] {
  return notes.replace(/\r/g, "").split(/\n[ \t]*\n+/).map((p) => p.split("\n").map((x) => x.replace(/^[\s#*•\-–]+/u, "").trim()).filter(Boolean)).filter((p) => p.length > 0).slice(0, AA.most_lessons).map((p) => {
    const head = p.length > 1 && [...p[0]!].length <= AA.title_letters && !/[.!?。！？।؟።]$/u.test(p[0]!), body = (head ? p.slice(1) : p).join("\n"), first = [...(head ? p[0]! : p[0]!.split(/(?<=[.!?。！？।؟።])\s*/u)[0]!)];
    const title = first.length <= AA.title_letters ? first.join("").replace(/[.。।።]$/u, "") : `${first.slice(0, AA.title_letters).join("").replace(/\s+\S*$/u, "")}…`;
    return { title, text: body, minutes: Math.max(1, Math.ceil(acWords(body).length / AA.words_a_minute)) };
  });
}
export interface AaSuggest { person: string; course: string; have: number; of: number }
/** Training for somebody who has none of it, when at least half of their colleagues in the same job were given it. Only people the asker may give training to; nothing is given until they agree. */
export function aaTraining(A: LiveAcademy, by: string, day: string): AaSuggest[] {
  if (!A.may(by, "assigns")) return []; const people = [...A.people.values()].filter((p) => !p.left && !p.group && p.job && A.sees(by, p.id)), has = new Map(people.map((p) => [p.id, new Set(A.duties(p.id, day).map((d) => d.course))])), out: AaSuggest[] = [];
  for (const p of people) {
    const same = people.filter((x) => x.id !== p.id && acTidy(x.job) === acTidy(p.job)); if (same.length < AA.least_colleagues) continue;
    for (const c of A.courses) { if (c.state !== "published" || has.get(p.id)!.has(c.id) || A.valid(p.id, c.id, day) !== null) continue; const n = same.filter((x) => has.get(x.id)!.has(c.id)).length; if (n * 2 >= same.length && n > 0) out.push({ person: p.id, course: c.id, have: n, of: same.length }); }
  }
  return out;
}
/** What to try where most learners stop: the lesson with the biggest loss, when at least a fifth of those who came that far stop there. */
export function aaTip(A: LiveAcademy, course: string): { lesson: string; tip: "split" | "quiz" | "simple" } | null {
  const rows = A.stops(course), c = A.course(course); if (!rows || !c) return null; const ls = A.version(c)!.lessons; let was = [...A.enrols.values()].flat().filter((e) => e.course === course && e.version === c.versions.length).length, best: string | null = null, top = 0;
  for (const r of rows) { const lost = was - r.reached; if (lost > top && lost * 10000 >= AA.stop_share_bp * was) { top = lost; best = r.lesson; } was = r.reached; }
  const l = ls.find((x) => x.id === best); return l ? { lesson: l.id, tip: l.kind === "quiz" || l.kind === "exam" ? "quiz" : l.minutes > AA.long_minutes ? "split" : "simple" } : null;
}
