/** Proof of sending: a sealed record of what a mailbox sent, to whom and when. A line is only ever added, and each one carries a seal over itself and
 * over the line before it, so a line that was changed, taken out or put in between shows. The newest seal goes into the company's record of actions
 * every day, which lies in another database, so nobody can quietly write the whole record anew either. The words of an email are never in it, only
 * their print: whoever holds a copy of the email can check that it is the same one. */
import { blake2b } from "./argon2.js";
import { hex, randomName, sha256Hex, utf8 } from "./bytes.js";
import { one, shape, type Sql } from "./store.js";
import type { Person } from "./address.js";
import type { Mail } from "./mime.js";
import type { Trip } from "./letter.js";

export interface SentFacts { mid: string; from: Person; subject: string; to: Person[]; cc: Person[]; hidden: Person[]; print: string; files: { name: string; size: number }[]; /** What travelled differs from person to person, so a copy that arrived has another print: a notice about a locked email, or a poll with links of its own. */ apart?: "lock" | "poll" }
export interface SentStep { address: string; what: Trip["state"] | "seen" | "back"; code: number; words: string; at: number; line?: boolean }
/** What anybody may see who was given the link: hidden people are only a number there. */
export interface ProofSeen extends Omit<SentFacts, "hidden"> { hidden: number | Person[]; at: number; number: number; seal: string; steps: SentStep[]; /** Every line and seal of this record fits. */ whole: boolean }
interface Line { n: number; at: number; family: string; kind: "sent" | "step"; body: string; before: string; seal: string }
export const PROOF_YEAR = 365 * 86_400_000;

const even = (s: string): string => s.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+$/gm, "").replace(/\n+$/, "").trim();
/** The print of an email: the same for the sender's own copy and for the copy that arrived, because it leaves out what is added on the way. */
export async function printOf(m: Mail): Promise<string> {
  const files = await Promise.all(m.files.map(async (f) => [f.name, await sha256Hex(f.bytes)]));
  return sha256Hex(utf8(JSON.stringify(["mail-print-1", m.mid, m.from[0]?.address.toLowerCase() ?? "", m.date, m.subject.trim(), even(m.text), even(m.html), files])));
}
const sealOf = (before: string, l: Pick<Line, "n" | "at" | "family" | "kind" | "body">): string => hex(blake2b(utf8(JSON.stringify([before, l.n, l.at, l.family, l.kind, l.body])), 32));

export class SealBook {
  constructor(private s: Sql) { shape(s, "sealed", [["CREATE TABLE sealed (n INTEGER PRIMARY KEY, at INTEGER NOT NULL, family TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, before TEXT NOT NULL, seal TEXT NOT NULL)", "CREATE INDEX sealed_family ON sealed (family, n)", "CREATE TABLE sealed_end (one INTEGER PRIMARY KEY CHECK (one = 1), n INTEGER NOT NULL, seal TEXT NOT NULL)", "INSERT INTO sealed_end (one, n, seal) VALUES (1, 0, '')", "CREATE TABLE sealed_links (id TEXT PRIMARY KEY, family TEXT NOT NULL UNIQUE, made INTEGER NOT NULL, ends INTEGER NOT NULL)"]]); }
  end(): { n: number; seal: string } { const e = one<{ n: number; seal: string }>(this.s, "SELECT n, seal FROM sealed_end")!; return { n: e.n, seal: e.seal }; }
  private add(kind: Line["kind"], family: string, body: object, now: number): void { const e = this.end(), l = { n: e.n + 1, at: now, family, kind, body: JSON.stringify(body) }, seal = sealOf(e.seal, l); this.s.run("INSERT INTO sealed (n, at, family, kind, body, before, seal) VALUES (?, ?, ?, ?, ?, ?, ?)", l.n, l.at, l.family, l.kind, l.body, e.seal, seal); this.s.run("UPDATE sealed_end SET n = ?, seal = ?", l.n, seal); }
  has(family: string): boolean { return one(this.s, "SELECT 1 FROM sealed WHERE family = ? AND kind = 'sent' LIMIT 1", family) !== undefined; }
  sent(family: string, f: SentFacts, now: number): void { if (!this.has(family)) this.add("sent", family, f, now); }
  /** What happened to it afterwards. Only for an email whose sending is in this record. */
  step(family: string, x: Omit<SentStep, "at">, now: number): void { if (this.has(family)) this.add("step", family, x, now); }
  /** Goes through the lines and their seals. `known`: seals that were written down elsewhere, by their number. With `first` and `last` only that part is
   * read, from a seal known elsewhere to the next one, so a record of many years answers at once. `wrong` is the first line that doesn't fit. */
  whole(known: { n: number; seal: string }[] = [], first = 1, last = Infinity): { count: number; wrong: number } {
    const e = this.end(), l = [...known].sort((x, y) => x.n - y.n), from = l.filter((k) => k.n < first).at(-1) ?? { n: 0, seal: "" }, upto = l.find((k) => k.n >= last)?.n ?? e.n, says = new Map(l.map((k) => [k.n, k.seal]));
    let seal = from.seal, at = from.n, count = 0, wrong = 0; while (!wrong && at < upto) { const part = this.s.all<Line>("SELECT * FROM sealed WHERE n > ? AND n <= ? ORDER BY n LIMIT 1000", at, upto); if (!part.length) break; for (const r of part) { if (r.before !== seal || r.n !== at + 1 || sealOf(r.before, r) !== r.seal || says.has(r.n) && says.get(r.n) !== r.seal) { wrong = r.n; break; } seal = r.seal; at = r.n; count++; } }
    if (!wrong && (at < upto || upto === e.n && seal !== e.seal || l.some((k) => k.n > e.n))) wrong = at + 1; return { count, wrong };
  }
  of(family: string, known: { n: number; seal: string }[] = []): (ProofSeen & { hidden: Person[] }) | null {
    const l = this.s.all<Line>("SELECT * FROM sealed WHERE family = ? ORDER BY n", family), first = l.find((x) => x.kind === "sent"); if (!first) return null; const f = JSON.parse(first.body) as SentFacts;
    return { ...f, at: first.at, number: first.n, seal: first.seal, steps: l.filter((x) => x.kind === "step").map((x) => ({ ...JSON.parse(x.body) as Omit<SentStep, "at">, at: x.at })), whole: this.whole(known, l[0]!.n, l.at(-1)!.n).wrong === 0 };
  }
  // ---- a link for somebody who has to check it
  link(family: string, now: number): { id: string; ends: number } | null { const r = one<{ id: string; ends: number }>(this.s, "SELECT id, ends FROM sealed_links WHERE family = ? AND ends > ?", family, now); return r ? { id: r.id, ends: r.ends } : null; }
  open(family: string, now: number): { id: string; ends: number } { const old = this.link(family, now); if (old) return old; const id = randomName(16), ends = now + PROOF_YEAR; this.s.run("INSERT INTO sealed_links (id, family, made, ends) VALUES (?, ?, ?, ?) ON CONFLICT (family) DO UPDATE SET id = excluded.id, made = excluded.made, ends = excluded.ends", id, family, now, ends); return { id, ends }; }
  shut(family: string): void { this.s.run("DELETE FROM sealed_links WHERE family = ?", family); }
  behind(id: string, now: number): string { return one<{ family: string }>(this.s, "SELECT family FROM sealed_links WHERE id = ? AND ends > ?", id, now)?.family ?? ""; }
}
/** What somebody outside sees: how many hidden people there were, never who, and nothing about them in the steps. */
export function outsideOf(p: ProofSeen & { hidden: Person[] }): ProofSeen { const out = new Set(p.hidden.map((x) => x.address.toLowerCase())); return { ...p, hidden: p.hidden.length, steps: p.steps.filter((s) => !out.has(s.address.toLowerCase())) }; }
