/** Cases before a court or an authority: while one is open, nothing it speaks about leaves the store, whoever deletes it, and only the
 * people the owner names may look for something in it. The company keeps the cases; every night each mailbox asks what it must hold.
 * What a person deletes is written down in the mailbox anyway until that night, so a case holds from the moment it is opened. */
import { mustBe as need } from "./deeds.js";
import { one, shape, type Row, type Sql, type Value } from "./store.js";

export const CASE_DAYS = 7, CASES_OPEN = 200; const DAY = 86_400_000;
/** From when to when emails came or went, in milliseconds; null: without an end on this side. */
export interface Span { first: number | null; last: number | null }
export interface CaseAsk extends Span { id: string; name: string; /** Its number at the court, or what else tells it apart. */ number: string; note: string; /** Only these mailboxes; empty: all, also those that come later. */ boxes: string[] }
export interface Case extends CaseAsk { /** Who may look for something in it. */ people: string[]; at: number; by: string; /** When it was ended; null while it is open. What it held leaves a week later. */ over: number | null; over_by: string; why: string }
/** What a trusted person looks for. */
export interface Hunt { words: string; from: string; to: string; since: number | null; until: number | null; files: boolean }
export const CASE_STEP = ["CREATE TABLE cases (id TEXT PRIMARY KEY, name TEXT NOT NULL, number TEXT NOT NULL, note TEXT NOT NULL, boxes TEXT NOT NULL, first INTEGER, last INTEGER, people TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL, by TEXT NOT NULL, over INTEGER, over_by TEXT NOT NULL DEFAULT '', why TEXT NOT NULL DEFAULT '')", "CREATE TABLE case_tickets (id TEXT PRIMARY KEY, who TEXT NOT NULL, ends INTEGER NOT NULL, data TEXT NOT NULL)"];

export class Cases {
  constructor(private s: Sql) { shape(s, "cases", [CASE_STEP]); }
  private as = (r: Row): Case => ({ id: r["id"] as string, name: r["name"] as string, number: r["number"] as string, note: r["note"] as string, boxes: JSON.parse(r["boxes"] as string) as string[], first: r["first"] as number | null, last: r["last"] as number | null, people: JSON.parse(r["people"] as string) as string[], at: r["at"] as number, by: r["by"] as string, over: r["over"] as number | null, over_by: r["over_by"] as string, why: r["why"] as string });
  /** Open ones first, the newest on top. A case is never deleted: that there was one is part of the record. */
  all(): Case[] { return this.s.all("SELECT * FROM cases ORDER BY over IS NOT NULL, at DESC, id").map(this.as); }
  get(id: string): Case { const r = one<Row>(this.s, "SELECT * FROM cases WHERE id = ?", id); need(r, "case_unknown", id); return this.as(r!); }
  /** A case can only take in more. To hold less, it is ended and another one opened, so nobody makes something disappear by moving a day. */
  save(c: CaseAsk, by: string, now: number): void {
    need(/^[a-z0-9]{4,40}$/.test(c.id), "id_wrong", c.id); const t = (s: string, most: number): string => s.replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, " ").trim().slice(0, most), name = t(c.name, 120), boxes = [...new Set(c.boxes)].sort(); need(name, "name_missing"); need(c.first === null || c.last === null || c.first < c.last, "case_days"); need(boxes.length <= 5000, "asked_wrong", "boxes");
    const old = one<Row>(this.s, "SELECT * FROM cases WHERE id = ?", c.id), was = old && this.as(old);
    if (was) { need(was.over === null, "case_over"); need((!boxes.length || was.boxes.length > 0 && was.boxes.every((b) => boxes.includes(b))) && (c.first === null || was.first !== null && c.first <= was.first) && (c.last === null || was.last !== null && c.last >= was.last), "case_narrower"); this.s.run("UPDATE cases SET name = ?, number = ?, note = ?, boxes = ?, first = ?, last = ? WHERE id = ?", name, t(c.number, 80), t(c.note, 2000), JSON.stringify(boxes), c.first, c.last, c.id); return; }
    need(one<{ n: number }>(this.s, "SELECT count(*) n FROM cases WHERE over IS NULL")!.n < CASES_OPEN, "cases_full"); this.s.run("INSERT INTO cases (id, name, number, note, boxes, first, last, at, by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", c.id, name, t(c.number, 80), t(c.note, 2000), JSON.stringify(boxes), c.first, c.last, now, by);
  }
  trust(id: string, people: string[]): void { need(this.get(id).over === null, "case_over"); this.s.run("UPDATE cases SET people = ? WHERE id = ?", JSON.stringify([...new Set(people)].slice(0, 50)), id); }
  end(id: string, by: string, why: string, now: number): void { const w = why.replace(/\s+/g, " ").trim().slice(0, 500); need(w, "case_why"); need(this.get(id).over === null, "case_over"); this.s.run("UPDATE cases SET over = ?, over_by = ?, why = ? WHERE id = ?", now, by, w, id); this.s.run("DELETE FROM case_tickets WHERE id LIKE ?", `${id}:%`); }
  /** Ended by mistake: everything is still there for a week. */
  back(id: string, now: number): void { const c = this.get(id); need(c.over !== null && now < c.over + CASE_DAYS * DAY, "undo_late"); this.s.run("UPDATE cases SET over = NULL, over_by = '', why = '' WHERE id = ?", id); }
  /** What a mailbox must hold now. */
  heldFor(mailbox: string, now: number): Span[] { return this.all().filter((c) => (c.over === null || now < c.over + CASE_DAYS * DAY) && (!c.boxes.length || c.boxes.includes(mailbox))).map((c) => ({ first: c.first, last: c.last })); }
  any(now: number): boolean { return one(this.s, "SELECT 1 FROM cases WHERE over IS NULL OR over > ? LIMIT 1", now - CASE_DAYS * DAY) !== undefined; }
  /** The open cases this person was trusted with. */
  of(person: string): Case[] { return this.all().filter((c) => c.over === null && c.people.includes(person)); }
  /** The case, for somebody who looks into it: only while it is open, and only for whom the owner named. */
  into(id: string, person: string): Case { const c = this.get(id); need(c.people.includes(person), "not_yours"); need(c.over === null, "case_over"); return c; }
  /** One saved search, to be fetched for a day by the one who made it. */
  ticket(id: string, who: string, digest: string, ends: number, hunt: Hunt): void { this.s.run("DELETE FROM case_tickets WHERE ends < ?", ends - 2 * DAY); this.s.run("INSERT INTO case_tickets (id, who, ends, data) VALUES (?, ?, ?, ?)", `${id}:${digest}`, who, ends, JSON.stringify(hunt)); }
  ticketOf(id: string, who: string, digest: string, now: number): Hunt | null { const r = one<{ data: string }>(this.s, "SELECT data FROM case_tickets WHERE id = ? AND who = ? AND ends > ?", `${id}:${digest}`, who, now); return r ? JSON.parse(r.data) as Hunt : null; }
  left(person: string): void { for (const c of this.all()) if (c.people.includes(person)) this.s.run("UPDATE cases SET people = ? WHERE id = ?", JSON.stringify(c.people.filter((p) => p !== person)), c.id); }
}
/** The part of a question that leaves out what is held. `n` is the column that says when it came. */
export const notHeld = (held: Span[], n = "n"): { sql: string; v: Value[] } => ({ sql: held.map(() => ` AND NOT (${n} >= ? AND ${n} < ?)`).join(""), v: held.flatMap((h) => [h.first ?? 0, h.last ?? Number.MAX_SAFE_INTEGER]) });
/** One email somebody found in a case. */
export interface Found { n: number; id: string; at: number; from: { name: string; address: string }; to: string; subject: string; preview: string; size: number; files: number; mine: boolean; /** Where it lies; "gone": the person deleted it for good, and the case kept it. */ place: string; raw: string }
