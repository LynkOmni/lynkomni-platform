/** LynkVote where people come to vote and to watch (build section 13, row 68.14; rules in catalog/vote.v1.json station): the pass for a booth,
 *  the result sheet its agents sign, a chamber that votes from its seats, results night and the key ceremony. Counting itself stays in
 *  ts/src/votecount.ts and the cloud. Nothing here joins a voter to a ballot, and no event carries a name, a pass or a choice. */
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { VOTE } from "./vote.generated.js";
import { yesNo } from "./votecount.js";

const VSR = VOTE.station;
export interface VsRes { ok: boolean; why?: string; id?: string }
const vsNo = (why: string): VsRes => ({ ok: false, why });
const vsPrint = (...x: string[]): string => shaHex(sha256(shaUtf8(x.join("\n"))));

// ---- a polling place ----
export interface VsTeam { helpers: readonly string[]; head: string }
interface VsPass { print: string; until: number }
export class LivePollingPlace {
  /** Who was let in, by their number in the roll, and who let them in: never what they did in the booth. */
  letIn = new Map<string, { by: string; t: number; again: { by: string; reason: string }[] }>();
  cast = 0; aside = 0; closed = false;
  private passes: VsPass[] = []; private used = 0; private wrong = { n: 0, until: 0 }; private n = 0;
  constructor(public place: string, private roll: readonly string[], private team: VsTeam, private now: () => number, private pick: (below: number) => number, private salt: string) {}
  private staff(by: string): boolean { return by === this.team.head || this.team.helpers.includes(by); }
  private pass(): string { const top = 10 ** VSR.pass_digits; let c = ""; do c = String(this.pick(top)).padStart(VSR.pass_digits, "0"); while (/^(\d)\1+$/.test(c) || this.passes.some((p) => p.print === vsPrint(this.salt, c))); this.passes.push({ print: vsPrint(this.salt, c), until: this.now() + VSR.pass_minutes * 60_000 }); return c; }
  /** The helper found the voter in the roll: a pass for the booth, shown once. */
  admit(by: string, ref: string): VsRes & { pass?: string } {
    if (!this.staff(by)) return vsNo("not_allowed"); if (this.closed) return vsNo("closed"); if (!this.roll.includes(ref)) return vsNo("not_in_roll"); if (this.letIn.has(ref)) return vsNo("already");
    this.letIn.set(ref, { by, t: this.now(), again: [] }); return { ok: true, id: ref, pass: this.pass() };
  }
  /** Passes given out and not used yet, still good or not. */
  unused(): number { return this.letIn.size - this.used; }
  /** A pass that ended unused: another helper than the first gives a new one, with the reason. Only while a pass really is unused. */
  again(by: string, ref: string, reason: string): VsRes & { pass?: string } {
    const x = this.letIn.get(ref); if (!this.staff(by)) return vsNo("not_allowed"); if (this.closed) return vsNo("closed"); if (!x) return vsNo("not_in_roll"); if (x.by === by) return vsNo("own_work"); if (!reason.trim() || [...reason].length > VSR.reason_max) return vsNo("reason");
    const live = this.passes.filter((p) => p.until > this.now()).length; if (this.unused() <= live) return vsNo("not_ended");
    this.passes = this.passes.filter((p) => p.until > this.now()); x.again.push({ by, reason: reason.trim() }); return { ok: true, id: ref, pass: this.pass() };
  }
  waits(): number { return this.wrong.until > this.now() ? Math.ceil((this.wrong.until - this.now()) / 1000) : 0; }
  /** The booth: the pass is forgotten the moment it opens it. The answer names nobody. */
  enter(code: string): VsRes {
    if (this.closed) return vsNo("closed"); if (this.waits()) return vsNo("wait"); const print = vsPrint(this.salt, code.replace(/\D/g, "")), i = this.passes.findIndex((p) => p.print === print && p.until > this.now());
    if (i < 0) { const n = this.wrong.until ? 1 : this.wrong.n + 1; this.wrong = { n, until: n >= VSR.tries ? this.now() + VSR.wait_seconds * 1000 : 0 }; return vsNo(n >= VSR.tries ? "wait" : "code"); }
    this.passes.splice(i, 1); this.wrong = { n: 0, until: 0 }; this.used += 1; return { ok: true, id: `b${++this.n}` };
  }
  /** One ballot left the booth, or was opened to test the device and never counts. */
  done(kind: "cast" | "aside"): void { if (kind === "cast") this.cast += 1; else this.aside += 1; }
  close(by: string): VsRes { if (by !== this.team.head) return vsNo("not_allowed"); this.closed = true; this.passes = []; return { ok: true }; }
}

// ---- the result sheet ----
export interface VsSheet { id: string; place: string; version: number; letIn: number; cast: number; rows: { name: string; votes: number }[]; blank: number; aside: number; why: string; print: string; signs: { who: string; party: string; ok: boolean; reason: string; t: number }[]; head: { who: string; t: number } | null; replaces: string; replacedBy: string }
export interface VsAgent { id: string; party: string }
export class LiveSheets {
  sheets: VsSheet[] = []; private n = 0;
  constructor(private agents: readonly VsAgent[], private head: string, private now: () => number) {}
  /** The figures of the place. They add up exactly, and a difference to the voters let in has its reason. */
  write(by: string, d: { place: string; letIn: number; cast: number; rows: readonly { name: string; votes: number }[]; blank: number; aside: number; why?: string }, replaces = "", reason = ""): VsRes {
    if (by !== this.head) return vsNo("not_allowed"); const nums = [d.letIn, d.cast, d.blank, d.aside, ...d.rows.map((r) => r.votes)], why = (d.why ?? "").trim(); if (nums.some((n) => !Number.isSafeInteger(n) || n < 0) || !d.rows.length || new Set(d.rows.map((r) => r.name)).size !== d.rows.length) return vsNo("figures");
    if (d.rows.reduce((n, r) => n + r.votes, 0) + d.blank + d.aside !== d.cast) return vsNo("adds_up"); if (d.cast > d.letIn && !why) return vsNo("more_than_let_in"); if (d.cast !== d.letIn && !why) return vsNo("difference");
    const old = this.sheets.find((s) => s.id === replaces), live = this.sheets.find((s) => s.place === d.place && !s.replacedBy); if (replaces ? !old || old !== live || !old.head || !reason.trim() : live) return vsNo(replaces ? "reason" : "already");
    const s: VsSheet = { id: `s${++this.n}`, place: d.place, version: (old?.version ?? 0) + 1, letIn: d.letIn, cast: d.cast, rows: d.rows.map((r) => ({ ...r })), blank: d.blank, aside: d.aside, why: [why, reason.trim()].filter(Boolean).join(" · "), print: "", signs: [], head: null, replaces, replacedBy: "" };
    s.print = this.mark(s); if (old) old.replacedBy = s.id; this.sheets.push(s); return { ok: true, id: s.id };
  }
  private mark(s: VsSheet): string { return vsPrint(JSON.stringify([s.place, s.version, s.letIn, s.cast, s.rows.map((r) => [r.name, r.votes]), s.blank, s.aside, s.why, s.replaces])); }
  whole(s: VsSheet): boolean { return s.print === this.mark(s); }
  /** An agent signs what they see, or says why not. One answer each; the head of the place has not signed yet. */
  sign(who: string, id: string, print: string, ok: boolean, reason = ""): VsRes {
    const s = this.sheets.find((x) => x.id === id), a = this.agents.find((x) => x.id === who); if (!a) return vsNo("not_allowed"); if (!s || s.replacedBy || s.head) return vsNo("state"); if (s.print !== print || !this.whole(s)) return vsNo("changed");
    if (s.signs.some((x) => x.who === who)) return vsNo("already"); if (!ok && (!reason.trim() || [...reason].length > VSR.reason_max)) return vsNo("reason"); s.signs.push({ who, party: a.party, ok, reason: ok ? "" : reason.trim(), t: this.now() }); return { ok: true, id };
  }
  /** Agents who gave no answer. */
  missing(id: string): VsAgent[] { const s = this.sheets.find((x) => x.id === id); return this.agents.filter((a) => !s?.signs.some((x) => x.who === a.id)); }
  /** The head of the place signs last. An agent who did not answer stays named as missing on the sheet. */
  finish(by: string, id: string): VsRes { const s = this.sheets.find((x) => x.id === id); if (by !== this.head) return vsNo("not_allowed"); if (!s || s.head || s.replacedBy) return vsNo("state"); if (!this.whole(s)) return vsNo("changed"); s.head = { who: by, t: this.now() }; return { ok: true, id }; }
}

// ---- a chamber votes from its seats ----
export type VsSay = "yes" | "no" | "abstain";
export type VsMajority = "simple" | "absolute" | "two_thirds";
export interface VsMotion { id: string; title: string; majority: VsMajority; named: boolean; until: number; closed: boolean; result: ReturnType<typeof yesNo> | null }
export class LiveChamber {
  motions: VsMotion[] = []; here = new Set<string>(); private says = new Map<string, Map<string, VsSay>>(); private n = 0;
  constructor(public members: readonly { id: string; name: string }[], private chair: string, public quorum: number, private now: () => number) {}
  seat(who: string, on: boolean): VsRes { if (!this.members.some((m) => m.id === who)) return vsNo("not_allowed"); if (on) this.here.add(who); else this.here.delete(who); return { ok: true }; }
  live(): VsMotion | null { const m = this.motions.at(-1); if (!m) return null; if (!m.closed && this.now() >= m.until) this.shut(m); return m; }
  open(by: string, title: string, majority: VsMajority, seconds: number, named = false): VsRes {
    if (by !== this.chair) return vsNo("not_allowed"); const l = this.live(); if (l && !l.closed) return vsNo("already"); if (!title.trim()) return vsNo("title"); if (!Number.isInteger(seconds) || seconds < VSR.clock_least_s || seconds > VSR.clock_most_s) return vsNo("clock"); if (this.here.size < this.quorum) return vsNo("quorum");
    const m: VsMotion = { id: `m${++this.n}`, title: title.trim(), majority, named, until: this.now() + seconds * 1000, closed: false, result: null }; this.motions.push(m); this.says.set(m.id, new Map()); return { ok: true, id: m.id };
  }
  /** A member's choice, changed as often as they like until the time ends. */
  say(who: string, what: VsSay): VsRes { const m = this.live(); if (!this.here.has(who)) return vsNo("not_here"); if (!m || m.closed) return vsNo("closed"); this.says.get(m.id)!.set(who, what); return { ok: true, id: m.id }; }
  mine(who: string): VsSay | null { const m = this.live(); return m ? this.says.get(m.id)!.get(who) ?? null : null; }
  /** Until the time ends, only how many have voted. */
  voted(): number { const m = this.live(); return m ? this.says.get(m.id)!.size : 0; }
  private shut(m: VsMotion): void { m.closed = true; const all = this.says.get(m.id)!; m.result = yesNo([...all.values()], m.majority, this.members.length, this.quorum); if (!m.named) all.clear(); }
  close(by: string): VsRes { const m = this.live(); if (by !== this.chair) return vsNo("not_allowed"); if (!m || m.closed) return vsNo("closed"); this.shut(m); return { ok: true, id: m.id }; }
  /** Who voted how: only after a vote that was opened as a vote by name. */
  byName(): { name: string; say: VsSay }[] | null { const m = this.live(); if (!m?.closed || !m.named) return null; const all = this.says.get(m.id)!; return this.members.filter((x) => all.has(x.id)).map((x) => ({ name: x.name, say: all.get(x.id)! })); }
}

// ---- results night ----
export interface VsNight { places: number; in: number; cast: number; rows: { name: string; votes: number; bp: number }[]; blank: number; small: number; at: number | null }
/** The sum of the finished sheets, the newest of each place. A place with too few ballots counts in the sum and is never shown alone. */
export function vsNight(sheets: readonly VsSheet[], places: number): VsNight {
  const done = sheets.filter((s) => s.head && !s.replacedBy), sum = new Map<string, number>(); for (const s of done) for (const r of s.rows) sum.set(r.name, (sum.get(r.name) ?? 0) + r.votes);
  const all = [...sum.values()].reduce((a, b) => a + b, 0); return { places, in: done.length, cast: done.reduce((n, s) => n + s.cast, 0), rows: [...sum].map(([name, votes]) => ({ name, votes, bp: all ? Math.floor((votes * 20_000 + all) / (2 * all)) : 0 })).sort((a, b) => b.votes - a.votes || (a.name < b.name ? -1 : 1)), blank: done.reduce((n, s) => n + s.blank, 0), small: done.filter((s) => s.cast < VOTE.small_group_min).length, at: done.reduce<number | null>((t, s) => Math.max(t ?? 0, s.head!.t), null) };
}

// ---- the key ceremony on a screen ----
export interface VsKeys { all: number; needed: number; done: { name: string; ok: boolean }[]; ready: boolean }
/** Who gave their part. checks: the part's own proof, as the cloud found it; a part itself is never here. */
export function vsKeys(trustees: readonly { name: string; checks: boolean | null }[], needed: number): VsKeys { return { all: trustees.length, needed, done: trustees.map((x) => ({ name: x.name, ok: x.checks === true })), ready: trustees.length >= VOTE.trustees.min && trustees.every((x) => x.checks === true) }; }
