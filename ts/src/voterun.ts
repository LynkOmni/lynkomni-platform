/** Running a vote on the organiser's own device (LynkVote, every option on screen, piece 3), on the rules of voterunning.ts: messages with own
 *  words and days, voters corrected or added after the start by two people, a name that steps back, the vote's own book, people with less
 *  rights, results shown and taken back, old votes put away. services/vote_running.py is the cloud's side. Nothing here knows a choice. */
import { voBallot } from "./voteorg.js";
import type { LiveElections, VgElection } from "./voteorg.js";
import { vgKey } from "./votedesk.js";
import { VRUN, vrAgree, vrBookWrong, vrChangeProblem, vrDayProblem, vrDays, vrGoneProblem, vrMay, vrPeopleProblem, vrPrint, vrReason, vrShowProblem, vrToWhom, vrWordsProblem } from "./voterunning.js";
import type { VrChange, VrLine, VrPerson, VrTask } from "./voterunning.js";

export interface VrMessage { id: number; kind: string; at: number; subject: string; words: string; to: string; group: string; state: "waiting" | "sent" | "stopped"; people: number; no_address: number }
export interface VrAsk extends VrChange { id: number; by: string }
export interface VrBook { msgs: VrMessage[]; failed: Set<string>; asks: VrAsk[]; step: { by: string; q: string; name: string; reason: string } | null; people: { name: string; right: string }[]; shown: boolean; why: string; away: boolean; lines: VrLine[] }
type VrNo = string | null;
export class LiveRun {
  private readonly all = new Map<string, VrBook>(); private n = 0;
  constructor(private readonly E: LiveElections) {}
  of(id: string): VrBook { let x = this.all.get(id); if (!x) { x = { msgs: [], failed: new Set(), asks: [], step: null, people: [], shown: false, why: "", away: false, lines: [] }; this.all.set(id, x); } return x; }
  /** What this person may do in this vote: the role in the business, or what was given for this vote alone. */
  right(id: string, role: string, by: string): string { return role === "owner" || role === "manager" ? role : this.of(id).people.find((x) => vgKey(x.name) === vgKey(by))?.right ?? "staff"; }
  may(id: string, role: string, by: string, what: VrTask): boolean { return vrMay(this.right(id, role, by), what); }
  /** One more line of the book, tied to the one before it. */
  write(id: string, by: string, kind: string, words: string, now: number): void { const l = this.of(id).lines, n = l.length + 1, at = Math.trunc(now); l.push({ n, at, by, kind, words, print: vrPrint(l[n - 2]?.print ?? "", n, at, by, kind, words) }); }
  wrong(id: string): number { return vrBookWrong(this.of(id).lines); }
  give(id: string, role: string, by: string, name: string, right: string, now: number): VrNo { const x = this.of(id); if (!this.may(id, role, by, "people")) return "role"; const bad = vrPeopleProblem(name, right, x.people.map((p) => p.name)); if (bad) return bad; x.people.push({ name: name.trim(), right }); this.write(id, by, "people", `${name.trim()} +${right}`, now); return null; }
  take(id: string, role: string, by: string, name: string, now: number): VrNo { const x = this.of(id); if (!this.may(id, role, by, "people")) return "role"; x.people = x.people.filter((p) => p.name !== name); this.write(id, by, "people", `${name} -`, now); return null; }

  // ---- messages
  private persons(v: VgElection): VrPerson[] { const f = this.of(v.id).failed; return v.roll.map((x) => ({ ref: x.ref, group: x.group, voted: v.voted.has(x.ref) || !!v.onPaper?.has(x.ref), contact: x.contact, failed: f.has(x.ref) })); }
  reach(id: string, kind: string, to: string, group: string): { send: string[]; no_address: number } { return vrToWhom(kind, to, group, this.persons(this.E.votes.get(id)!)); }
  plan(id: string, role: string, by: string, m: { kind: string; at: number; subject: string; words: string; to: string; group: string }, now: number): VrNo {
    const v = this.E.votes.get(id)!, x = this.of(id); if (!this.may(id, role, by, "messages")) return "role"; if (v.state === "set_up") return "roll_first"; if (m.kind !== "results" && v.state !== "ready" && v.state !== "open") return "state"; if (m.kind === "results" && x.shown) return "state";
    const others = m.kind === "reminder" ? x.msgs.filter((y) => y.kind === "reminder" && y.state !== "stopped").map((y) => y.at) : [], bad = vrWordsProblem(m.subject, m.words) ?? vrDayProblem(m.kind, m.at, now, v.opens, v.closes, others); if (bad) return bad;
    if (m.to === "group" && !v.roll.some((y) => y.group && vgKey(y.group) === vgKey(m.group))) return "group"; if (m.kind !== "reminder" && x.msgs.some((y) => y.kind === m.kind && y.state === "waiting" && y.to === m.to && y.group === m.group)) return "twice";
    x.msgs.push({ ...m, subject: m.subject.trim(), words: m.words.trim(), id: ++this.n, state: "waiting", people: 0, no_address: 0 }); this.write(id, by, "message", `${m.kind} ${m.at}`, now); return null;
  }
  stop(id: string, role: string, by: string, msg: number, now: number): VrNo { const m = this.of(id).msgs.find((x) => x.id === msg); if (!this.may(id, role, by, "messages")) return "role"; if (m?.state !== "waiting") return "state"; m.state = "stopped"; this.write(id, by, "message", `${m.kind} -`, now); return null; }
  /** Messages whose time has come go; one whose vote is over is stopped, never sent late. */
  tick(now: number): void { for (const v of this.E.votes.values()) for (const m of this.of(v.id).msgs) if (m.state === "waiting" && m.kind !== "results" && m.at <= now) { if (now >= v.closes || (v.state !== "ready" && v.state !== "open")) m.state = "stopped"; else this.send(v.id, m); } }
  private send(id: string, m: VrMessage): void { const g = this.reach(id, m.kind, m.to, m.group); m.state = "sent"; m.people = g.send.length; m.no_address = g.no_address; }
  /** The message engine says that a message did not reach a voter's address. */
  bounced(id: string, ref: string): void { this.of(id).failed.add(ref); }
  notReached(id: string): string[] { const v = this.E.votes.get(id)!; return this.persons(v).filter((x) => x.failed || !x.contact?.trim()).map((x) => x.ref); }

  // ---- the voter list after it was locked
  askChange(id: string, role: string, by: string, c: VrChange, now: number): VrNo {
    const v = this.E.votes.get(id)!, x = this.of(id); if (!this.may(id, role, by, "voters")) return "role"; if (v.state !== "ready" && v.state !== "open") return "locked"; const bad = vrChangeProblem(c, v.roll.map((y) => y.ref)); if (bad) return bad; if (c.kind === "add" && this.E.plan !== null && v.roll.length >= this.E.plan) return "over_plan";
    const ref = v.roll.find((y) => vgKey(y.ref) === vgKey(c.ref))?.ref ?? c.ref.trim(); x.asks.push({ ...c, ref, reason: c.reason.trim(), id: ++this.n, by }); this.write(id, by, "asked", `${c.kind} ${ref}: ${c.reason}`, now); return null;
  }
  answerChange(id: string, role: string, by: string, ask: number, ok: boolean, now: number): VrNo {
    const v = this.E.votes.get(id)!, x = this.of(id), a = x.asks.find((y) => y.id === ask); if (!this.may(id, role, by, "run")) return "role"; if (!a) return "state"; if (ok) { const bad = vrAgree(a.by, by) ?? (v.state === "ready" || v.state === "open" ? null : "locked"); if (bad) return bad; }
    x.asks = x.asks.filter((y) => y !== a); if (ok) { if (a.kind === "add") { if (v.roll.some((y) => vgKey(y.ref) === vgKey(a.ref))) return "same_ref"; v.roll.push({ ref: a.ref, name: a.name!.trim(), contact: (a.contact ?? "").trim(), group: (a.group ?? "").trim(), weight: 1 }); } else { const p = v.roll.find((y) => y.ref === a.ref)!; if (a.kind === "name") p.name = a.name!.trim(); else { p.contact = a.contact!.trim(); x.failed.delete(a.ref); } } }
    this.write(id, by, ok ? (a.kind === "add" ? "voter_added" : "voter_corrected") : "agreed", ok ? a.ref : `${a.ref} -`, now); return null;
  }

  // ---- a name that steps back
  /** The questions somebody can step back from, with the names that are still there. */
  names(v: VgElection): { id: string; names: string[] }[] { return this.E.questions(v).filter((q) => !(VRUN.steps_back.never as readonly string[]).includes(q.method)).map((q) => ({ id: q.id, names: q.candidates.filter((c) => !v.gone?.[q.id]?.includes(c)) })); }
  askStep(id: string, role: string, by: string, q: string, name: string, reason: string, now: number): VrNo {
    const v = this.E.votes.get(id)!, x = this.of(id), one = this.E.questions(v).find((y) => y.id === q); if (!this.may(id, role, by, "run")) return "role"; if (v.state !== "open" || !one) return "state"; if (x.step) return "asked"; const bad = vrGoneProblem(one.method, one.candidates, v.gone?.[q] ?? [], name, reason); if (bad) return bad;
    x.step = { by, q, name, reason: reason.trim() }; this.write(id, by, "asked", `${name}: ${reason}`, now); return null;
  }
  answerStep(id: string, role: string, by: string, ok: boolean, now: number): VrNo {
    const v = this.E.votes.get(id)!, x = this.of(id), s = x.step; if (!this.may(id, role, by, "run")) return "role"; if (!s || v.state !== "open") return "state"; if (ok && vrAgree(s.by, by)) return "two_people"; x.step = null;
    if (ok) v.gone = { ...v.gone, [s.q]: [...(v.gone?.[s.q] ?? []), s.name] }; this.write(id, by, ok ? "stepped_back" : "agreed", ok ? s.name : `${s.name} -`, now); return null;
  }
  /** In the ways that put names in order the votes go on to each voter's next name. */
  movesUp(method: string): boolean { return voBallot(method) === "rank"; }

  // ---- the days, results, old votes
  days(v: VgElection): { days: [number, number][]; hidden: number } { return vrDays(v.days ?? {}); }
  show(id: string, role: string, by: string, on: boolean, reason: string, now: number): VrNo {
    const v = this.E.votes.get(id)!, x = this.of(id); if (!this.may(id, role, by, "results")) return "role"; const bad = vrShowProblem(v.state, x.shown, on, reason); if (bad) return bad; x.shown = on; x.why = on ? "" : reason.trim();
    if (on) for (const m of x.msgs) if (m.kind === "results" && m.state === "waiting") { m.at = Math.trunc(now); this.send(id, m); } this.write(id, by, on ? "shown" : "taken_back", x.why, now); return null;
  }
  putAway(id: string, role: string, by: string, on: boolean, now: number): VrNo { const v = this.E.votes.get(id)!, x = this.of(id); if (!this.may(id, role, by, "run")) return "role"; if (![...(VRUN.away as readonly string[])].includes(v.state) || x.away === on) return "away_open"; x.away = on; this.write(id, by, on ? "put_away" : "brought_back", "", now); return null; }
  static reason(r: string): VrNo { return vrReason(r); }
}
