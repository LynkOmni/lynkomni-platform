/** The record of actions of one company: who did what, and when. A line is only ever added. Each one carries a seal over itself and over
 * the line before it, so a line that was changed, taken out or put in between shows. It names people, mailboxes and settings, and never
 * holds a word of an email, a password or a code. */
import { blake2b } from "./argon2.js";
import { hex, utf8 } from "./bytes.js";
import { MailError } from "./company.js";
import { one, shape, type Sql } from "./store.js";

export interface Doneness { /** The person, or "" for what the clock did by itself. */ who: string; what: string; /** Short facts: which person, mailbox, address or setting. */ about: Record<string, string>; /** The device it was done on. */ device: string }
export interface Deed extends Doneness { n: number; at: number; name: string; seal: string }
export interface DeedAsk { who?: string; what?: string[]; from?: number; to?: number; q?: string; /** Only lines before this one: the next page. */ before?: number; limit?: number }
/** Where the lines are handed on to: the company's own security system. */
export interface Onward { url: string; on: boolean; sent: number; waiting: number; last: number; wrong: string }
export interface SealAt { n: number; seal: string }
export interface Whole { count: number; first: number; last: number; wrong: number; all: number[]; again: [number, number] | null; seal: string }
const DAY = 86_400_000;
/** What an action may leave behind in the record. Everything else that was sent with it stays out. */
const FACTS = ["allowed", "found", "mark", "must", "person", "mailbox", "box", "address", "login", "domain", "name", "state", "kind", "id", "to", "from", "may", "cal", "when", "role", "until", "days", "what", "other", "url", "on", "call", "count", "code", "only", "areas", "members", "find", "why", "number", "people", "boxes"];
export function factsOf(args: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}; for (const k of FACTS) { const v = args[k]; if (v === undefined || v === null || v === "") continue; const s = typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) && v.every((x) => typeof x === "string") ? `${v.slice(0, 5).join(", ")}${v.length > 5 ? ` +${v.length - 5}` : ""}` : ""; if (s) out[k] = s.replace(/[\x00-\x1f\x7f]+/g, " ").slice(0, 200); } return out;
}
const sealOf = (before: string, d: { n: number; at: number; who: string; what: string; about: string; device: string }): string => hex(blake2b(utf8(JSON.stringify([before, d.n, d.at, d.who, d.what, d.about, d.device])), 32));
interface Line { n: number; at: number; who: string; what: string; about: string; device: string; before: string; seal: string }

export class Deeds {
  constructor(private s: Sql) {
    shape(s, "deeds", [["CREATE TABLE deeds (n INTEGER PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, about TEXT NOT NULL, device TEXT NOT NULL, before TEXT NOT NULL, seal TEXT NOT NULL)", "CREATE INDEX deeds_at ON deeds (at)", "CREATE INDEX deeds_who ON deeds (who, n)", "CREATE TABLE deeds_end (one INTEGER PRIMARY KEY CHECK (one = 1), n INTEGER NOT NULL, seal TEXT NOT NULL)", "INSERT INTO deeds_end (one, n, seal) VALUES (1, 0, '')",
      "CREATE TABLE onward (one INTEGER PRIMARY KEY CHECK (one = 1), url TEXT NOT NULL, secret TEXT NOT NULL, upto INTEGER NOT NULL, last INTEGER NOT NULL DEFAULT 0, rest INTEGER NOT NULL DEFAULT 0, wrong TEXT NOT NULL DEFAULT '')"]]);
  }
  private end(): { n: number; seal: string } { return one<{ n: number; seal: string }>(this.s, "SELECT n, seal FROM deeds_end")!; }
  note(d: Doneness, now: number): number {
    return this.s.tx(() => {
      const e = this.end(), l = { n: e.n + 1, at: now, who: d.who, what: d.what.slice(0, 60), about: JSON.stringify(factsOf(d.about)), device: d.device.replace(/[\x00-\x1f]+/g, " ").slice(0, 120) }, seal = sealOf(e.seal, l);
      this.s.run("INSERT INTO deeds (n, at, who, what, about, device, before, seal) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", l.n, l.at, l.who, l.what, l.about, l.device, e.seal, seal); this.s.run("UPDATE deeds_end SET n = ?, seal = ?", l.n, seal); return l.n;
    });
  }
  list(o: DeedAsk, names: (person: string) => string): { rows: Deed[]; next: number } {
    const most = Math.min(o.limit ?? 50, 1000), w: string[] = ["1 = 1"], v: (string | number)[] = [];
    if (o.who !== undefined) { w.push("who = ?"); v.push(o.who); } if (o.what?.length) { const l = o.what.slice(0, 100); w.push(`what IN (${l.map(() => "?").join(", ")})`); v.push(...l); }
    if (o.from !== undefined) { w.push("at >= ?"); v.push(o.from); } if (o.to !== undefined) { w.push("at < ?"); v.push(o.to); } if (o.before) { w.push("n < ?"); v.push(o.before); }
    const q = (o.q ?? "").slice(0, 100).toLowerCase(), look = (after: number, n: number): Line[] => this.s.all<Line>(`SELECT * FROM deeds WHERE ${w.join(" AND ")} AND n < ? ORDER BY n DESC LIMIT ?`, ...v, after, n), rows: Line[] = [];
    if (!q) rows.push(...look(Number.MAX_SAFE_INTEGER, most + 1)); else for (let at = Number.MAX_SAFE_INTEGER; rows.length <= most;) { const l = look(at, 500); for (const r of l) if (r.about.toLowerCase().includes(q) && rows.length <= most) rows.push(r); if (l.length < 500) break; at = l.at(-1)!.n; } /* what a line is about is locked, so the words are looked for here */
    const more = rows.length > most; if (more) rows.pop();
    return { rows: rows.map((r) => ({ n: r.n, at: r.at, who: r.who, name: r.who ? names(r.who) : "", what: r.what, about: JSON.parse(r.about) as Record<string, string>, device: r.device, seal: r.seal })), next: more ? rows.at(-1)!.n : 0 };
  }
  /** The seals another record of this mailbox left here, by their number: whoever changes that one has to change this one too. */
  sealsOf(mailbox: string): { n: number; seal: string }[] { return this.s.all<{ about: string }>("SELECT about FROM deeds WHERE what = 'proof.sealed' ORDER BY n").map((r) => JSON.parse(r.about) as { mailbox: string; number: string; code: string }).filter((a) => a.mailbox === mailbox).map((a) => ({ n: Number(a.number), seal: a.code })); }
  /** The end of the record tonight, for the place that keeps it apart from the record itself. */
  last(): SealAt { return this.end(); }
  /** Goes through every line and its seal. `wrong` is the first number that doesn't fit, 0 when all of them do; `all` are the numbers of every line that was changed, put in or taken out, a hundred at most.
   *  `known` are the seals another place kept on earlier days: whoever writes the whole record again, seal by seal, can't change those. `again` is the stretch that was written again. */
  whole(known: SealAt[] = []): Whole {
    const e = this.end(), all: number[] = [], out = (n: number): void => { if (all.length < 100 && all.at(-1) !== n) all.push(n); }, at0 = new Map(known.map((k) => [k.n, k.seal])); let count = 0, first = 0, last = 0, begun = 0, seal: string | null = null, at = 0, good = 0, again: [number, number] | null = null;
    for (;;) { const l = this.s.all<Line>("SELECT * FROM deeds WHERE n > ? ORDER BY n LIMIT 1000", at); if (!l.length) break; for (const r of l) {
      if (!first) { first = r.at; begun = r.n; } else if (r.n !== at + 1) for (let n = at + 1; n < r.n && all.length < 100; n++) out(n); else if (r.before !== seal) out(at);
      if (sealOf(r.before, r) !== r.seal) out(r.n); const k = at0.get(r.n); if (k !== undefined) { if (k === r.seal) good = r.n; else again = [again?.[0] ?? Math.max(begun, good + 1), r.n]; } seal = r.seal; at = r.n; last = r.at; count++; } }
    if (count) { const end = Math.max(e.n, ...known.map((k) => k.n)); for (let n = at + 1; n <= end && all.length < 100; n++) out(n); if (at === e.n && seal !== e.seal) out(at); }
    const wrong = Math.min(all[0] ?? Infinity, again?.[0] ?? Infinity); return { count, first, last, wrong: wrong === Infinity ? 0 : wrong, all: [...new Set(all)].sort((a, b) => a - b), again, seal: e.seal };
  }
  /** Lines older than the plan keeps go, the oldest first; the seals of the rest still hold. */
  tidy(days: number | null, now: number): number { return days === null ? 0 : this.s.run("DELETE FROM deeds WHERE at < ? AND n < (SELECT n FROM deeds_end)", now - days * DAY); }

  // ---- handed on to a security system
  setOnward(url: string, secret: string): void { if (!url) { this.s.run("DELETE FROM onward"); return; } this.s.run("INSERT INTO onward (one, url, secret, upto) VALUES (1, ?, ?, ?) ON CONFLICT (one) DO UPDATE SET url = excluded.url, secret = excluded.secret, rest = 0, wrong = ''", url, secret, this.end().n); }
  onward(): Onward { const r = one<{ url: string; upto: number; last: number; wrong: string }>(this.s, "SELECT url, upto, last, wrong FROM onward"); return r ? { url: r.url, on: true, sent: r.upto, waiting: one<{ n: number }>(this.s, "SELECT count(*) n FROM deeds WHERE n > ?", r.upto)!.n, last: r.last, wrong: r.wrong } : { url: "", on: false, sent: 0, waiting: 0, last: 0, wrong: "" }; }
  /** The lines that still have to be handed on, or null when there are none or the other side rests after an error. */
  toHand(now: number, names: (person: string) => string): { url: string; secret: string; upto: number; body: string } | null {
    const r = one<{ url: string; secret: string; upto: number; rest: number }>(this.s, "SELECT url, secret, upto, rest FROM onward"); if (!r || r.rest > now) return null; const l = this.s.all<Line>("SELECT * FROM deeds WHERE n > ? ORDER BY n LIMIT 200", r.upto); if (!l.length) return null;
    return { url: r.url, secret: r.secret, upto: l.at(-1)!.n, body: JSON.stringify({ sent: new Date(now).toISOString(), actions: l.map((x) => ({ number: x.n, at: new Date(x.at).toISOString(), person: x.who, name: x.who ? names(x.who) : "", action: x.what, about: JSON.parse(x.about) as unknown, device: x.device, seal: x.seal })) }) };
  }
  handed(upto: number, ok: boolean, wrong: string, now: number): void { if (ok) this.s.run("UPDATE onward SET upto = max(upto, ?), last = ?, rest = 0, wrong = ''", upto, now); else this.s.run("UPDATE onward SET rest = ?, wrong = ?", now + 300_000, wrong.slice(0, 60)); }
}
/** The seal of what is handed on: the other side works it out the same way and knows that it came from here, unchanged. */
export async function signedWith(secret: string, body: string): Promise<string> { const k = await crypto.subtle.importKey("raw", utf8(secret) as Uint8Array<ArrayBuffer>, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return hex(new Uint8Array(await crypto.subtle.sign("HMAC", k, utf8(body) as Uint8Array<ArrayBuffer>))); }
export const mustBe = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
/** The seals of every company's record, kept apart from the records: one for each of the last eight nights, and the first of each month for two years. */
export class SealsApart {
  constructor(private s: Sql) { shape(s, "seals_apart", [["CREATE TABLE seals_apart (company TEXT NOT NULL, day INTEGER NOT NULL, month TEXT NOT NULL, n INTEGER NOT NULL, seal TEXT NOT NULL, PRIMARY KEY (company, day)) WITHOUT ROWID"]]); }
  /** What was kept once is never written over, also when the same night comes twice. */
  keep(company: string, e: SealAt, now: number): void {
    if (!e.n) return; const day = Math.floor(now / DAY), first = "SELECT min(day) FROM seals_apart WHERE company = ? GROUP BY month"; this.s.run("INSERT INTO seals_apart (company, day, month, n, seal) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", company, day, new Date(now).toISOString().slice(0, 7), e.n, e.seal);
    this.s.run(`DELETE FROM seals_apart WHERE company = ? AND (day < ? OR day < ? AND day NOT IN (${first}))`, company, day - 731, day - 8, company);
  }
  of(company: string): SealAt[] { return this.s.all<{ n: number; seal: string }>("SELECT n, seal FROM seals_apart WHERE company = ? ORDER BY day", company); }
}
