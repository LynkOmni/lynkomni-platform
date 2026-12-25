/** LynkAssist in LynkSchool (section 9B; blueprint 80.16; the actions are in catalog/assist.v1.json). Each skill only reads the school's
 *  own engines and gives back facts, each with the record it came from; the screen puts them into words. Nothing here changes a record.
 *  Never here: a grade, admitting, promoting or disciplining anyone, a safeguarding, counselling or health note, who eats for free, money
 *  a family owes, or anything a guardian's limit keeps from them. */
import type { LiveSchool, ScCard } from "./schoollive.js";
import { scDayOk } from "./schoollive.js";
import type { LiveSchoolCare } from "./schoolcare.js";
import type { LiveTimetable } from "./schooltime.js";

export type SaWhat = "bus_waiting" | "roll_open" | "register_open" | "cover" | "look_at" | "marks_waiting" | "card_waiting" | "loan_late";
export interface SaFact { what: SaWhat; n: number; /** The class, learner, lesson or thing it is about, by its own id. */ about: string; source: string }
const SA_ORDER: readonly SaWhat[] = ["roll_open", "bus_waiting", "register_open", "cover", "look_at", "marks_waiting", "card_waiting", "loan_late"];
/** What needs somebody at school today, the most urgent first, for whoever asks: a teacher their own classes, those who lead the whole
 *  school, a driver only the bus and the roll call. A roll call or a bus with someone on board comes before everything. */
export function saToday(E: LiveSchool, K: LiveSchoolCare, T: LiveTimetable | null, who: string, trip_s = 3_600): SaFact[] {
  const role = E.role(who), day = E.today(), out: SaFact[] = []; if (!role) return out;
  const lead = role === "owner" || role === "head", office = lead || role === "office";
  for (const r of K.rolls) if (!r.ended && K.missing(r.id).length) out.push({ what: "roll_open", n: K.missing(r.id).length, about: r.id, source: r.id });
  if (office || role === "driver") for (const id of K.forgotten(trip_s)) out.push({ what: "bus_waiting", n: K.onBoard(id).length, about: K.trips.find((x) => x.id === id)!.route, source: id });
  const mine = E.classes.filter((c) => office || c.teacher === who || c.subjects.some((s) => s.teacher === who));
  if (E.isSchoolDay(day)) for (const c of mine) if (office || c.teacher === who) { const n = E.open(c.id, day).length; if (n) out.push({ what: "register_open", n, about: c.id, source: `${c.id}/${day}` }); }
  if (lead && T) for (const c of T.covers) if (c.date === day && !c.by) out.push({ what: "cover", n: 1, about: c.lesson.cls, source: c.id });
  const term = E.terms.find((t) => t.from <= day && day <= t.to);
  if (term) {
    for (const f of E.toCheck(term.id)) { const l = E.learner(f.learner)!; if (office || E.cls(l.cls ?? "")?.teacher === who) out.push({ what: "look_at", n: f.n, about: f.learner, source: `${f.learner}/${f.why}` }); }
    for (const w of E.works) if (w.term === term.id && w.by === who) { const n = E.roll(w.cls).filter((l) => E.markOf(w.id, l.id)?.state === "proposed").length; if (n) out.push({ what: "marks_waiting", n, about: w.id, source: w.id }); }
    if (lead) { const wait = E.cards.filter((c) => c.term === term.id && c.state === "draft" && c.by !== who); if (wait.length) out.push({ what: "card_waiting", n: wait.length, about: term.id, source: wait[0]!.id }); }
  }
  if (office) for (const x of K.late()) out.push({ what: "loan_late", n: Math.round((Date.parse(day) - Date.parse(x.due)) / 86_400_000), about: x.item, source: x.id });
  return out.sort((a, b) => SA_ORDER.indexOf(a.what) - SA_ORDER.indexOf(b.what) || b.n - a.n || (a.source < b.source ? -1 : 1));
}

export interface SaCard { best: string | null; grow: string | null; up: { subject: string; bp: number }[]; down: { subject: string; bp: number }[]; here_bp: number | null; comment: string; source: string }
/** A report card in plain parts, for someone who may see it: the best subject, the one with most room, what moved since the card before by
 *  at least `least` basis points, and how often the learner came. Nothing about why, and never compared with another learner. Null when
 *  this person may not see the card or there is none; the look is written down by the engine. */
export function saCard(E: LiveSchool, who: string, learner: string, term: string, least = 500): SaCard | null {
  const v = E.view(who, learner), order = E.terms.map((t) => t.id), c = v?.cards.find((x) => x.term === term); if (!v || !c) return null;
  const before: ScCard | undefined = v.cards.filter((x) => order.indexOf(x.term) < order.indexOf(term)).sort((a, b) => order.indexOf(b.term) - order.indexOf(a.term))[0];
  const marked = c.subjects.flatMap((s) => (s.bp === null ? [] : [{ subject: s.subject, bp: s.bp }])).sort((a, b) => b.bp - a.bp || (a.subject < b.subject ? -1 : 1));
  const moved = marked.flatMap((s) => { const was = before?.subjects.find((x) => x.subject === s.subject)?.bp; return was === null || was === undefined || Math.abs(s.bp - was) < least ? [] : [{ subject: s.subject, bp: s.bp - was }]; });
  return { best: marked[0]?.subject ?? null, grow: marked.length > 1 ? marked.at(-1)!.subject : null, up: moved.filter((x) => x.bp > 0).sort((a, b) => b.bp - a.bp), down: moved.filter((x) => x.bp < 0).sort((a, b) => a.bp - b.bp), here_bp: c.here_bp, comment: c.comment, source: c.id };
}

export interface SaExam { subject: string; day: string; /** The term's mark so far; null when there is none. */ bp: number | null }
export interface SaStudy { day: string; subject: string; /** The day before that exam. */ last: boolean }
const saNext = (d: string, n: number): string => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** A revision plan: one subject a day from today to the day before the last exam. The day before an exam is that subject's; every other
 *  day goes to the subject still ahead with the most need for the days it already has (a mark under half counts three times, under three
 *  quarters twice, no mark twice, the rest once), the nearest exam first when they are even. The learner moves days as they like; it
 *  promises no mark. Null when an exam's day is not a real day. */
export function saRevision(exams: readonly SaExam[], today: string, rest: readonly number[] = []): SaStudy[] | null {
  if (!scDayOk(today) || exams.some((x) => !scDayOk(x.day) || !x.subject.trim())) return null;
  const ahead = [...exams].filter((x) => x.day > today).sort((a, b) => (a.day === b.day ? (a.subject < b.subject ? -1 : 1) : a.day < b.day ? -1 : 1)), out: SaStudy[] = []; if (!ahead.length) return out;
  const need = (x: SaExam): number => (x.bp === null ? 2 : x.bp < 5_000 ? 3 : x.bp < 7_500 ? 2 : 1), has = (x: SaExam): number => out.filter((y) => y.subject === x.subject).length;
  for (let d = today; d < ahead.at(-1)!.day; d = saNext(d, 1)) {
    const eve = ahead.filter((x) => saNext(d, 1) === x.day);
    if (eve.length) { for (const x of eve) out.push({ day: d, subject: x.subject, last: true }); continue; }
    if (rest.includes((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7) || exams.some((x) => x.day === d)) continue;
    const open = ahead.filter((x) => x.day > d); let best = open[0]!;
    for (const x of open) if ((has(x) + 1) * need(best) < (has(best) + 1) * need(x)) best = x;
    out.push({ day: d, subject: best.subject, last: false });
  }
  return out;
}
