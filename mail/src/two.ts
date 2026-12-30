/** Two people for big actions: one asks, another allows. The company chooses which kinds of action need it. Nothing happens before somebody else said yes, nobody allows what they asked for themselves or what is about themselves, and both names stand in the record. */
import { mustBe as need } from "./deeds.js"; import { one, shape, type Row, type Sql } from "./store.js";
/** What belongs to each kind. `when`: only this form of the call is big. */
const CLOSED = (a: Record<string, unknown>): boolean => a["state"] === "closed";
const BIG: Record<string, Record<string, true | ((a: Record<string, unknown>) => boolean)>> = {
  away: { "run.person.left": true, "run.box.state": CLOSED, "run.team.drop": true, "run.domain.drop": true, "bye.ask": true },
  open: { "run.access.give": true, "run.person.reopen": true, "run.admin": true, "run.roles.save": true, "run.roles.give": true },
  ways: { "run.step.add": true, "run.catch_all": true, "run.flows.save": true, "run.record.onward.set": true },
  mails: { "run.pull": true, "run.keeping.save": true, "run.cases.people": true, "run.cases.end": true },
  guard: { "run.leaks.set": true, "run.secrecy.set": true, "run.lines.set": true, "run.full.set": true, "run.fences.set": true, "run.safe.set": true, "run.target.set": true, "run.sso.save": true, "run.sso.list.key": true, "run.sso.list.most": true, "run.region.set": true } };
export type TwoKind = "away" | "open" | "ways" | "mails" | "guard"; export const TWO_KINDS = Object.keys(BIG) as TwoKind[];
/** Changing these very rules always needs two, once they are on. */ export const TWO_SELF = "run.two.set";
export const twoKind = (call: string, args: Record<string, unknown>): TwoKind | "self" | "" => { if (call === TWO_SELF) return "self"; for (const k of TWO_KINDS) { const w = BIG[k]![call]; if (w === true || w && w(args)) return k; } return ""; };
/** Whom a big action is about: they never allow it themselves. */
export const aboutWhom = (r: { args: Record<string, unknown> }): string[] => [r.args["person"], r.args["to"]].filter((x): x is string => typeof x === "string");
/** Calls whose answer is only for whoever asked: a way in, or a secret. */ export const TWO_GIVES = ["run.person.reopen", "run.sso.list.key", "run.record.onward.set"];
export interface TwoRules { on: boolean; kinds: TwoKind[]; /** Who may allow; nobody: every owner and admin. */ who: string[] }
export const TWO_START: TwoRules = { on: false, kinds: [...TWO_KINDS], who: [] };
export type TwoState = "open" | "yes" | "no" | "back" | "over" | "wrong";
export interface TwoAsker { person: string; login: string; device: string; session: string }
export interface TwoAsk { id: string; call: string; args: Record<string, unknown>; by: TwoAsker; /** What it is about, in words for the list. */ about: Record<string, string> }
export interface TwoRow extends TwoAsk { state: TwoState; at: number; ends: number; done: number; who: string; words: string; /** An answer lies ready for whoever asked. */ gives: boolean }
const DAY = 86_400_000, WAIT = 7 * DAY, KEPT = 400 * DAY, MOST = 100;
const STEPS = ["CREATE TABLE two_rules (one INTEGER PRIMARY KEY CHECK (one = 1), data TEXT NOT NULL)", "CREATE TABLE twos (id TEXT PRIMARY KEY, state TEXT NOT NULL, at INTEGER NOT NULL, ends INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, who TEXT NOT NULL DEFAULT '', words TEXT NOT NULL DEFAULT '', data TEXT NOT NULL, answer TEXT NOT NULL DEFAULT '')", "CREATE INDEX twos_open ON twos (ends) WHERE state = 'open'"];
export class Twos {
  constructor(private s: Sql) { shape(s, "twos", [STEPS]); }
  rules(): TwoRules { const r = one<{ data: string }>(this.s, "SELECT data FROM two_rules"); return r ? { ...TWO_START, ...JSON.parse(r.data) as TwoRules } : structuredClone(TWO_START); }
  set(x: TwoRules): TwoRules { need(Array.isArray(x?.kinds) && Array.isArray(x.who), "asked_wrong", "rules"); const r: TwoRules = { on: x.on === true, kinds: TWO_KINDS.filter((k) => x.kinds.includes(k)), who: [...new Set(x.who.map(String))].slice(0, 20) }; need(!r.on || r.kinds.length, "two_kinds"); this.s.run("INSERT INTO two_rules (one, data) VALUES (1, ?) ON CONFLICT (one) DO UPDATE SET data = excluded.data", JSON.stringify(r)); return r; }
  /** Whether this call has to wait for somebody else. */
  wants(call: string, args: Record<string, unknown>): boolean { const r = this.rules(); if (!r.on) return false; const k = twoKind(call, args); return k === "self" || k !== "" && r.kinds.includes(k); }
  private as = (r: Row): TwoRow => ({ ...JSON.parse(r["data"] as string) as TwoAsk, state: r["state"] as TwoState, at: r["at"] as number, ends: r["ends"] as number, done: r["done"] as number, who: r["who"] as string, words: r["words"] as string, gives: r["answer"] !== "" });
  get(id: string): TwoRow | null { const r = one<Row>(this.s, "SELECT * FROM twos WHERE id = ?", id); return r ? this.as(r) : null; }
  /** What nobody answered in seven days is over, and an answer that nobody fetched in a day is gone. */
  tidy(now: number): void { this.hush(this.s.all<{ id: string; data: string }>("SELECT id, data FROM twos WHERE state = 'open' AND ends <= ?", now)); this.s.run("UPDATE twos SET state = 'over', done = ends WHERE state = 'open' AND ends <= ?", now); this.s.run("UPDATE twos SET answer = '' WHERE answer != '' AND done < ?", now - DAY); this.s.run("DELETE FROM twos WHERE state != 'open' AND done < ?", now - KEPT); }
  /** The same thing asked twice by the same person is one question. */
  ask(x: TwoAsk, now: number): { row: TwoRow; fresh: boolean } {
    return this.s.tx(() => { this.tidy(now); const same = this.s.all<Row>("SELECT * FROM twos WHERE state = 'open'").map(this.as); const had = same.find((r) => r.call === x.call && r.by.person === x.by.person && JSON.stringify(r.args) === JSON.stringify(x.args)); if (had) return { row: had, fresh: false }; need(same.length < MOST, "two_many"); this.s.run("INSERT INTO twos (id, state, at, ends, data) VALUES (?, 'open', ?, ?, ?)", x.id, now, now + WAIT, JSON.stringify(x)); return { row: this.get(x.id)!, fresh: true }; });
  }
  /** Taken by one person, once: a second yes at the same moment finds it gone. */
  decide(id: string, state: "yes" | "no" | "back", who: string, words: string, now: number): TwoRow { return this.s.tx(() => { this.tidy(now); const r = this.get(id); need(r, "two_unknown"); need(r!.state === "open", "two_over"); const said = words.replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, " ").trim().slice(0, 1000); need(state !== "no" || said, "two_words"); this.s.run("UPDATE twos SET state = ?, who = ?, words = ?, done = ? WHERE id = ?", state, who, said, now, id); const r2 = this.get(id)!; this.hush(this.s.all<{ id: string; data: string }>("SELECT id, data FROM twos WHERE id = ?", id)); return r2; }); }
  /** A secret that came along with a question is kept only until somebody decides. */
  private hush(l: { id: string; data: string }[]): void { for (const r of l) { const d = JSON.parse(r.data) as TwoAsk; if (d.args["secret"] === undefined) continue; const { secret: _gone, ...args } = d.args; this.s.run("UPDATE twos SET data = ? WHERE id = ?", JSON.stringify({ ...d, args }), r.id); } }
  /** It was allowed, but it could not be done: why. */
  failed(id: string, why: string): void { this.s.run("UPDATE twos SET state = 'wrong', words = ? WHERE id = ?", why.slice(0, 300), id); }
  answer(id: string, v: string): void { this.s.run("UPDATE twos SET answer = ? WHERE id = ?", v, id); }
  /** Shown once, and only to whoever asked. */
  fetch(id: string, person: string): string { return this.s.tx(() => { const r = one<{ answer: string; data: string }>(this.s, "SELECT answer, data FROM twos WHERE id = ?", id); need(r && (JSON.parse(r.data) as TwoAsk).by.person === person && r.answer, "two_gone"); this.s.run("UPDATE twos SET answer = '' WHERE id = ?", id); return r!.answer; }); }
  list(now: number): TwoRow[] { this.tidy(now); return this.s.all<Row>("SELECT * FROM twos ORDER BY state = 'open' DESC, CASE state WHEN 'open' THEN at ELSE done END DESC LIMIT 60").map(this.as); }
}
