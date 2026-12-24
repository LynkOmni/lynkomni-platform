/** LynkQueue ticket rules (LynkQ, NEW UPDATE 4, blueprint section 63): the TypeScript port of core/queue_tickets.py, checked on
 *  contract/vectors/people.v1.json. A ticket number is the section code and a 6-character Lynk Code (LAB-A2K9P2): 1,073,741,824 codes
 *  for each section at each place, never used twice, rude words skipped; a fair order where staff never choose. */
export const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const CODE_LENGTH = 6, SECTION_LENGTH = 3, CAPACITY = ALPHABET.length ** CODE_LENGTH;
export const CALLS_BEFORE_MISSED = 3, PUT_BACK_MINUTES = 15, PUT_BACK_AFTER = 3, RUNNING_LATE_PLACES = 3, PRIORITY_BALANCE = 3;
export const APPOINTMENT_GRACE_MINUTES = 10, PLEASE_COME_AT = 5, BLOCK_SIZE = 1000;
export const BLOCKED = ["FUCK", "FUK", "FCK", "SHT", "CUNT", "DCK", "PUSY", "PUSSY", "SLUT", "WHRE", "RAPE", "NAZ", "KKK", "XXX", "SEX", "ANAL", "ANUS",
  "CUM", "TWAT", "WANK", "FAG", "NGGA", "NGR", "PUTA", "PUTE", "MERDE", "SUCK", "KYS", "STFU", "WTF", "KILL"] as const;

export function code(n: number): string {
  if (!(Number.isInteger(n) && n >= 0 && n < CAPACITY)) throw new Error("no such code");
  let out = "";
  for (let k = 0; k < CODE_LENGTH; k++) { out = ALPHABET[n % ALPHABET.length]! + out; n = Math.floor(n / ALPHABET.length); }
  return out;
}
export const validCode = (c: unknown): c is string => typeof c === "string" && c.length === CODE_LENGTH && [...c].every((ch) => ALPHABET.includes(ch));
export function index(c: string): number {
  if (!validCode(c)) throw new Error(`${c} is not a Lynk Code`);
  return [...c].reduce((n, ch) => n * ALPHABET.length + ALPHABET.indexOf(ch), 0);
}
export const rude = (text: string): boolean => BLOCKED.some((w) => text.includes(w));
export const validSection = (s: unknown): boolean => typeof s === "string" && s.length === SECTION_LENGTH && [...s].every((ch) => ALPHABET.includes(ch)) && !rude(s);
export function nextCode(after: string | null): string | null {
  for (let n = after === null ? 0 : index(after) + 1; n < CAPACITY; n++) { const c = code(n); if (!rude(c)) return c; }
  return null;
}
export const ticketNumber = (section: string, c: string): string => `${section}-${c}`;
export function reserveBlock(after: string | null, size = BLOCK_SIZE): { first: string; last: string } | null {
  const first = nextCode(after);
  return first === null ? null : { first, last: code(Math.min(index(first) + size - 1, CAPACITY - 1)) };
}
export interface Waiting { id: string; seq: number; priority?: boolean; appointment?: number | null; held?: boolean }
export function pickNext(waiting: readonly Waiting[], servedSincePriority: number, nowMinute: number, balance = PRIORITY_BALANCE): string | null {
  const live = waiting.filter((t) => !t.held);
  if (!live.length) return null;
  const appt = (t: Waiting): number | null => t.appointment ?? null;
  const due = live.filter((t) => appt(t) !== null && appt(t)! <= nowMinute + APPOINTMENT_GRACE_MINUTES).sort((a, b) => appt(a)! - appt(b)! || a.seq - b.seq);
  if (due.length) return due[0]!.id;
  const normal = live.filter((t) => !t.priority && appt(t) === null).sort((a, b) => a.seq - b.seq);
  const prio = live.filter((t) => t.priority && appt(t) === null).sort((a, b) => a.seq - b.seq);
  if (prio.length && (servedSincePriority >= balance || !normal.length)) return prio[0]!.id;
  if (normal.length) return normal[0]!.id;
  return [...live].sort((a, b) => (appt(a) ?? 0) - (appt(b) ?? 0) || a.seq - b.seq)[0]!.id;
}
/** The whole line, exactly as pickNext would call it one by one, in a single pass (a full hall is a thousand people). */
export function lineOrder(waiting: readonly Waiting[], servedSincePriority: number, nowMinute: number, balance = PRIORITY_BALANCE): string[] {
  const live = waiting.filter((t) => !t.held), out: string[] = []; let since = servedSincePriority;
  const appt = (t: Waiting): number | null => t.appointment ?? null, bySeq = (a: Waiting, b: Waiting): number => a.seq - b.seq;
  const appts = live.filter((t) => appt(t) !== null).sort((a, b) => appt(a)! - appt(b)! || a.seq - b.seq), due = appts.filter((t) => appt(t)! <= nowMinute + APPOINTMENT_GRACE_MINUTES);
  const normal = live.filter((t) => !t.priority && appt(t) === null).sort(bySeq), prio = live.filter((t) => t.priority && appt(t) === null).sort(bySeq);
  for (const t of due) { out.push(t.id); since = t.priority ? 0 : since + 1; }
  for (let n = 0, p = 0; n < normal.length || p < prio.length;) {
    if (p < prio.length && (since >= balance || n >= normal.length)) { out.push(prio[p++]!.id); since = 0; } else { out.push(normal[n++]!.id); since += 1; }
  }
  return [...out, ...appts.slice(due.length).map((t) => t.id)];
}
export const placeOf = (id: string, order: readonly string[]): number => order.indexOf(id) + 1;
export const waitMinutes = (place: number, avg: number, open: number): number | null => (open < 1 ? null : Math.ceil((place * avg) / open));
/** Minutes until a section closes, or null when it is closed now; it may stay open past midnight, or always (core/queue_tickets.py). */
export function minutesLeft(opens: number, closes: number, minute: number): number | null {
  if (opens % 1440 === closes % 1440) return 1440;
  if (opens < closes) return minute >= opens && minute < closes ? closes - minute : null;
  return minute >= opens ? 1440 - minute + closes : minute < closes ? closes - minute : null;
}
export const LONGEST_SERVICE_MINUTES = 240;
/** The usual serving time after one more person, in hundredths of a minute, so small steps are never rounded away. */
export const learned = (hundredths: number, seconds: number): number => (seconds > 0 && seconds <= LONGEST_SERVICE_MINUTES * 60 ? Math.max(50, Math.floor((hundredths * 9 + Math.floor((seconds * 100) / 60) + 5) / 10)) : hundredths);
export const usualMinutes = (hundredths: number): number => Math.max(1, Math.floor((hundredths + 50) / 100));
/** The arrival number that puts a ticket where the new order has it; priority and appointment tickets (special) do not count. */
export function seqBetween(order: readonly string[], id: string, seqs: Readonly<Record<string, number>>, special: ReadonlySet<string> = new Set()): number {
  const i = order.indexOf(id), before = order.slice(0, i).filter((t) => !special.has(t)), after = order.slice(i + 1).filter((t) => !special.has(t));
  const low = before.length ? seqs[before[before.length - 1]!]! : after.length ? seqs[after[0]!]! - 1 : 0;
  return after.length ? (low + seqs[after[0]!]!) / 2 : low + 0.5;
}
export function putBack(order: readonly string[], id: string, missedMinute: number, nowMinute: number): string[] | null {
  if (nowMinute - missedMinute > PUT_BACK_MINUTES) return null;
  const rest = order.filter((t) => t !== id), at = Math.min(PUT_BACK_AFTER, rest.length);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}
export function runningLate(order: readonly string[], id: string): string[] {
  const rest = order.filter((t) => t !== id), at = Math.min(order.indexOf(id) + RUNNING_LATE_PLACES, rest.length);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

// ---- journeys across sections and places (leader gap journey_analytics, section 6; core/queue_tickets.py journeys) ----------
export const JOURNEY_MIN_GROUP = 5;
export const JOURNEY_OUTCOMES = ["served", "left", "missed", "not_served_today"] as const;
export interface JourneyStep { section: string; at: number; called: number | null; done: number | null; outcome: string | null }
export interface JourneyPlace { place: string; tickets: { steps: JourneyStep[] }[] }
export interface JourneyRow { place: string; tickets: number; served: number; left: number; missed: number; not_served_today: number; journey_minutes: number | null; wait_minutes: number | null;
  serve_minutes: number | null; paths: { path: string; tickets: number; journey_minutes: number | null; slowest: string | null }[]; left_from: [string, number][]; hidden: number }
const jAvg = (total: number, n: number): number | null => (n ? Math.floor((2 * total + n) / (2 * n)) : null);
const jCmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** For each place: outcomes, the usual whole journey, wait and time at the counter, the paths with at least 5 tickets with their
 *  slowest step, where people left (5 or more), and how many tickets sit in groups too small to show; busiest place first. */
export function journeys(places: readonly JourneyPlace[]): JourneyRow[] {
  const out: JourneyRow[] = [];
  for (const p of places) {
    const tickets = p.tickets.filter((t) => t.steps.length);
    const counts: Record<string, number> = { served: 0, left: 0, missed: 0, not_served_today: 0 };
    let jt = 0, jn = 0, wt = 0, wn = 0, st = 0, sn = 0;
    const paths = new Map<string, { n: number; jt: number; jn: number; w: Map<string, [number, number]> }>(), left = new Map<string, number>();
    for (const t of tickets) {
      const steps = t.steps, last = steps[steps.length - 1]!, o = last.outcome ?? "";
      if (o in counts) counts[o]! += 1;
      for (const s of steps) {
        if (s.called !== null) { wt += s.called - s.at; wn += 1; }
        if (s.called !== null && s.done !== null && (s.outcome === "served" || s.outcome === "sent")) { st += s.done - s.called; sn += 1; }
      }
      const key = steps.map((s) => s.section).join(">");
      const g = paths.get(key) ?? { n: 0, jt: 0, jn: 0, w: new Map() }; paths.set(key, g); g.n += 1;
      if (o === "served" && last.done !== null) { const d = last.done - steps[0]!.at; jt += d; jn += 1; g.jt += d; g.jn += 1; }
      for (const s of steps) if (s.called !== null) { const w = g.w.get(s.section) ?? [0, 0]; w[0] += s.called - s.at; w[1] += 1; g.w.set(s.section, w); }
      if (o === "left") left.set(last.section, (left.get(last.section) ?? 0) + 1);
    }
    const shown: JourneyRow["paths"] = []; let hidden = 0;
    for (const key of [...paths.keys()].sort((a, b) => paths.get(b)!.n - paths.get(a)!.n || jCmp(a, b))) {
      const g = paths.get(key)!;
      if (g.n < JOURNEY_MIN_GROUP) { hidden += g.n; continue; }
      const slow = [...g.w.entries()].sort((a, b) => jAvg(b[1][0], b[1][1])! - jAvg(a[1][0], a[1][1])! || jCmp(a[0], b[0]));
      shown.push({ path: key, tickets: g.n, journey_minutes: jAvg(g.jt, g.jn), slowest: slow[0]?.[0] ?? null });
    }
    const leftShown = [...left.entries()].filter(([, n]) => n >= JOURNEY_MIN_GROUP).sort((a, b) => b[1] - a[1] || jCmp(a[0], b[0]));
    out.push({ place: p.place, tickets: tickets.length, served: counts["served"]!, left: counts["left"]!, missed: counts["missed"]!, not_served_today: counts["not_served_today"]!,
      journey_minutes: jAvg(jt, jn), wait_minutes: jAvg(wt, wn), serve_minutes: jAvg(st, sn), paths: shown, left_from: leftShown, hidden });
  }
  return out.sort((a, b) => b.tickets - a.tickets || jCmp(a.place, b.place));
}

// ---- the ticket holder's questions (leader gap ai_assistant, section 6; core/queue_tickets.py ask_answer) -------------------
export const ASK_INTENTS = ["where", "how_long", "counter", "number", "running_late", "leave"] as const;
export type AskIntent = (typeof ASK_INTENTS)[number];
const askClean = (text: string): string => Array.from(text ?? "").map((c) => (/[\p{L}\p{N}]/u.test(c) ? c.toLowerCase() : " ")).join("");
/** The words that carry meaning, four letters or more (core/queue_tickets.py ask_words). */
export const askWords = (text: string): Set<string> => new Set(askClean(text).split(/\s+/).filter((w) => Array.from(w).length > 3));
/** Three-letter pieces across the words (ask_pieces). */
export function askPieces(text: string): Set<string> { const f = Array.from(askClean(text).replace(/\s+/g, "")), out = new Set<string>(); for (let i = 0; i + 2 < f.length; i++) out.add(f.slice(i, i + 3).join("")); return out; }
export const ASK_LONG_WORD = 5;
const askShared = (a: Set<string>, b: Set<string>): string[] => [...a].filter((x) => b.has(x));
/** Which question was asked, typed or said (core/queue_tickets.py ask_intent): a shared word of five letters or more, or half the
 *  question's pieces, makes a match; the most shared wins; null when nothing matches. */
export function askIntent(text: string, phrasings: Partial<Record<AskIntent, readonly string[]>>): AskIntent | null {
  const qw = askWords(text), qp = askPieces(text); let best: AskIntent | null = null, top = 0;
  for (const intent of ASK_INTENTS) {
    for (const p of phrasings[intent] ?? []) {
      const w = askShared(qw, askWords(p)), pc = askShared(qp, askPieces(p)).length;
      if (!(w.some((x) => Array.from(x).length >= ASK_LONG_WORD) || (qp.size > 0 && 2 * pc >= qp.size))) continue;
      const score = 3 * w.length + pc;
      if (score > top) { best = intent; top = score; }
    }
  }
  return best;
}
