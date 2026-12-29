/** One email to many, each with their own name and their own details, each alone in their email. Nobody sees who else got it, everybody can stop it with one tap,
 * and whoever stopped is never written to again this way, whatever list they stand on. */
import { isAddress, plain } from "./address.js";
import { columnsOf } from "./many.js";
import { escapeText, plainText } from "./clean.js";
import { MailError, type Company } from "./company.js";
import { one, pieces, shape, type Row, type Sql } from "./store.js";
import type { Letter } from "./letter.js";

export interface Reader { address: string; name: string; /** What stands in the other columns, by their headings. */ more: Record<string, string> }
export type Wrong = "address_wrong" | "twice" | "stopped" | "own" | /** Had as many offers of this business as anybody gets in a week. */ "full";
export interface Mass { id: string; at: number; who: string; subject: string; state: "going" | "done" | "ended"; all: number; sent: number; left: number; skipped: number; failed: number; answered: number; /** When the next ones go, while some are left. */ next: number }
export const MASS_MOST = 5000, AT_ONCE = 20, PACE = 60_000;
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };
const DAY = 86_400_000, HOLE = /\{\{\s*([^{}|]{1,60}?)\s*(?:\|([^{}]{0,200}))?\}\}/g, key = (s: string): string => s.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const FIRST = ["first name", "firstname", "first"], NAME = ["name", "full name"];
/** What stands in the place of {{name}}: the person's own detail, or the word after | when it is missing. */
const valueOf = (r: Reader, k: string): string => { const at = key(k), own = Object.entries(r.more).find(([h]) => key(h) === at)?.[1]?.trim(); if (own) return own; if (NAME.includes(at)) return r.name; if (FIRST.includes(at)) return r.name.trim().split(/\s+/)[0] ?? ""; return at === "email" ? r.address : ""; };
export const fill = (text: string, r: Reader, page = false): string => text.replace(HOLE, (_x, k: string, other?: string) => { const v = valueOf(r, page ? plainText(k) : k); const word = (other ?? "").trim(); return page && v ? escapeText(v) : v || word; });
/** The places in an email that wait for a detail, once each. */
export const holesIn = (...t: string[]): string[] => [...new Set(t.flatMap((x) => [...x.matchAll(HOLE)].map((m) => plainText(m[1]!))))];
/** Which of the places stay empty for somebody, and for how many. */
export const emptyFor = (l: Pick<Letter, "subject" | "text" | "html">, all: Reader[]): { place: string; n: number }[] => { const other = new Set<string>(); for (const t of [l.subject, l.text, l.html]) for (const m of t.matchAll(HOLE)) if (m[2]?.trim()) other.add(plainText(m[1]!)); return holesIn(l.subject, l.text, l.html).filter((p) => !other.has(p)).map((place) => ({ place, n: all.filter((r) => !valueOf(r, place)).length })).filter((x) => x.n); };
/** People from a table: the columns with the address and the name are found by themselves, every other column can be used in the email by its heading. */
export function readersIn(rows: string[][]): { people: Reader[]; columns: string[] } {
  const { at, from } = columnsOf(rows), head = from ? rows[0]!.map((h, i) => h.trim().slice(0, 60) || `${i + 1}`) : (rows[0] ?? []).map((_c, i) => `${i + 1}`), out: Reader[] = [], cell = (r: string[], k: "address" | "name" | "first" | "last"): string => (r[at.get(k) ?? -1] ?? "").trim();
  for (const r of rows.slice(from)) { if (!r.some((c) => c.trim())) continue; out.push({ address: cell(r, "address").replace(/^mailto:/i, "").toLowerCase(), name: (cell(r, "name") || [cell(r, "first"), cell(r, "last")].filter(Boolean).join(" ")).replace(/\s+/g, " ").slice(0, 200), more: Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim().slice(0, 500)] as const).filter(([, v]) => v).slice(0, 40)) }); }
  return { people: out, columns: from ? head.filter((_h, i) => i !== at.get("address")) : [] };
}
/** Sorts a list into who gets it and who doesn't, with the reason. */
export function sift(l: Reader[], own: string[], stopped: Set<string>, full: Set<string> = new Set()): { good: Reader[]; bad: { address: string; name: string; wrong: Wrong }[] } {
  const good: Reader[] = [], bad: { address: string; name: string; wrong: Wrong }[] = [], had = new Set<string>();
  for (const r of l) { const a = plain(r.address), wrong: Wrong | "" = !a || !isAddress(a) ? "address_wrong" : had.has(a) ? "twice" : own.includes(a) ? "own" : stopped.has(a) ? "stopped" : full.has(a) ? "full" : ""; if (wrong) bad.push({ address: r.address, name: r.name, wrong }); else { had.add(a); good.push({ ...r, address: a }); } } return { good, bad };
}
const SHAPE = [["CREATE TABLE masses (id TEXT PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, subject TEXT NOT NULL, state TEXT NOT NULL, per_day INTEGER, day INTEGER, month INTEGER, words TEXT NOT NULL, next INTEGER NOT NULL)", "CREATE TABLE mass_people (mass TEXT NOT NULL, n INTEGER NOT NULL, address TEXT NOT NULL, data TEXT NOT NULL, link TEXT NOT NULL UNIQUE, state TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, family TEXT NOT NULL DEFAULT '', PRIMARY KEY (mass, n)) WITHOUT ROWID", "CREATE INDEX mass_family ON mass_people (family) WHERE family != ''", "CREATE INDEX mass_at ON mass_people (at) WHERE at > 0"]];
export interface Limited { per_day: number | null; day: number | null; month: number | null }
export interface Going { n: number; link: string; reader: Reader }
/** The lists of a mailbox, and how far each one is. */
export class Masses {
  constructor(private s: Sql) { shape(s, "masses", SHAPE); }
  start(id: string, l: { subject: string; words: { stop: string; why: string }; people: Reader[]; links: string[] }, who: string, lim: Limited, now: number): void {
    need(l.people.length, "nobody"); need(l.people.length <= MASS_MOST, "people_too_many", String(MASS_MOST)); this.s.run("INSERT INTO masses (id, at, who, subject, state, per_day, day, month, words, next) VALUES (?, ?, ?, ?, 'going', ?, ?, ?, ?, ?)", id, now, who, l.subject, lim.per_day, lim.day, lim.month, JSON.stringify(l.words), now);
    l.people.forEach((p, n) => this.s.run("INSERT INTO mass_people (mass, n, address, data, link, state) VALUES (?, ?, ?, ?, ?, 'waiting')", id, n, p.address, JSON.stringify({ name: p.name, more: p.more }), l.links[n]!));
  }
  about(id: string): { state: string; who: string; words: { stop: string; why: string }; lim: Limited } | null { const r = one<Row>(this.s, "SELECT state, who, words, per_day, day, month FROM masses WHERE id = ?", id); return r ? { state: r["state"] as string, who: r["who"] as string, words: JSON.parse(r["words"] as string) as { stop: string; why: string }, lim: { per_day: r["per_day"] as number | null, day: r["day"] as number | null, month: r["month"] as number | null } } : null; }
  today(now: number): number { return one<{ n: number }>(this.s, "SELECT count(*) n FROM mass_people WHERE at >= ? AND state = 'sent'", Math.floor(now / DAY) * DAY)!.n; }
  waiting(id: string, most: number): Going[] { return this.s.all<Row>("SELECT n, address, data, link FROM mass_people WHERE mass = ? AND state = 'waiting' ORDER BY n LIMIT ?", id, most).map((r) => ({ n: r["n"] as number, link: r["link"] as string, reader: { address: r["address"] as string, ...(JSON.parse(r["data"] as string) as { name: string; more: Record<string, string> }) } })); }
  mark(id: string, n: number, state: "sent" | "stopped" | "wrong", now: number): void { this.s.run("UPDATE mass_people SET state = ?, at = ? WHERE mass = ? AND n = ? AND state = 'waiting'", state, state === "sent" ? now : 0, id, n); }
  next(id: string, at: number): void { this.s.run("UPDATE masses SET next = ? WHERE id = ?", at, id); }
  over(id: string, state: "done" | "ended"): void { this.s.run("UPDATE masses SET state = ? WHERE id = ? AND state = 'going'", state, id); if (state === "ended") this.s.run("UPDATE mass_people SET state = 'ended' WHERE mass = ? AND state = 'waiting'", id); }
  /** The letter that was made for one person became this email. */
  became(letter: string, family: string): void { const m = /^(.+)-(\d+)$/.exec(letter); if (m) this.s.run("UPDATE mass_people SET family = ? WHERE mass = ? AND n = ?", family, m[1]!, Number(m[2])); }
  has(family: string): boolean { return one(this.s, "SELECT 1 FROM mass_people WHERE family = ?", family) !== undefined; }
  /** Who a stop link was made for. */
  behind(link: string): string { return one<{ address: string }>(this.s, "SELECT address FROM mass_people WHERE link = ?", link)?.address ?? ""; }
  all(): Mass[] {
    return this.s.all<Row>("SELECT id, at, who, subject, state, next FROM masses ORDER BY at DESC, rowid DESC LIMIT 200").map((m) => {
      const id = m["id"] as string, c = Object.fromEntries(this.s.all<{ state: string; c: number }>("SELECT state, count(*) c FROM mass_people WHERE mass = ? GROUP BY state", id).map((r) => [r.state, r.c])) as Record<string, number>, n = (k: string): number => c[k] ?? 0;
      const failed = one<{ n: number }>(this.s, "SELECT count(*) n FROM mass_people p JOIN trips t ON t.family = p.family AND t.address = p.address AND t.state = 'refused' WHERE p.mass = ?", id)!.n, answered = one<{ n: number }>(this.s, "SELECT count(DISTINCT p.n) n FROM mass_people p JOIN messages m ON m.id = p.family JOIN messages a ON a.thread = m.thread AND a.mine = 0 AND a.n > m.n AND json_extract(a.info, '$.machine') = '' WHERE p.mass = ?", id)!.n;
      return { id, at: m["at"] as number, who: m["who"] as string, subject: m["subject"] as string, state: m["state"] as Mass["state"], all: Object.values(c).reduce((x, y) => x + y, 0), sent: n("sent"), left: n("waiting"), skipped: n("stopped") + n("wrong") + n("ended"), failed, answered, next: m["next"] as number };
    });
  }
}
/** The letter for one person, from the one that was written. */
export const letterFor = (l: Letter, r: Reader, stop: { link: string; why: string; stop: string }): Letter => ({ ...l, to: [{ name: r.name, address: r.address }], cc: [], bcc: [], subject: fill(l.subject, r).slice(0, 500), text: fill(l.text, r), html: fill(l.html, r, true), answers: "", refs: [], stop });
export const stoppedIn = async (co: { stopped(a: string[]): Promise<ReturnType<Company["stopped"]>> }, a: string[]): Promise<Set<string>> => { const out = new Set<string>(); for (const g of pieces(a, 1000)) for (const x of await co.stopped(g)) out.add(x); return out; };
