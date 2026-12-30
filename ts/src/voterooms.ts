/** A room, paper and a meeting on the organiser's own device (LynkVote, every option on screen, piece 5), on the rules of voteroom.ts.
 *  services/vote_room.py is the cloud's side. A room's tablet never learns who votes, and a paper ballot is nobody's. */
import type { LiveElections, VgElection } from "./voteorg.js";
import type { LiveRun } from "./voterun.js";
import { vgKey, vgStops } from "./votedesk.js";
import type { Rng } from "./votecrypto.js";
import { realRng } from "./votecrypto.js";
import { VROOM, vzBallotProblem, vzHome, vzLetInProblem, vzMeetingProblem, vzNewCode, vzPaperProblem, vzPileDiffers, vzPileProblem, vzRoomProblem, vzTidy, vzToPaperProblem, vzWait } from "./voteroom.js";
import type { VzPaper, VzUsed } from "./voteroom.js";

export interface VzRoom { id: string; vote: string; name: string; open: boolean; wrong: number; last: number; voted: number; /** the visit going on now: whose place it is, never shown */ visit: string | null }
export interface VzPile { id: string; by: string; rows: VzPaper[] }
type VzNo = { why: string; numbers?: number[] } | null;
export class LiveRooms {
  readonly rooms: VzRoom[] = []; private codes: { room: string; vote: string; ref: string; code: string; until: number }[] = []; private piles = new Map<string, VzPile>(); private meets = new Map<string, string>(); private n = 0;
  constructor(private readonly E: LiveElections, private readonly R: LiveRun, private readonly rng: Rng = realRng()) {}
  private ways(v: VgElection): string[] { return ["online_link", ...(v.room ? [VROOM.way.room] : []), ...(v.paper ? [VROOM.way.paper] : [])]; }
  used(v: VgElection, ref: string): VzUsed { return v.onPaper?.has(ref) ? "paper" : v.voted.has(ref); }
  private who(v: VgElection, ref: string): string | null { return v.roll.find((x) => vgKey(x.ref) === vgKey(ref))?.ref ?? null; }
  private when(v: VgElection, now: number): string { const r = this.E.running(v, now); return r === "over" ? "closed" : r; }
  of(id: string): VzRoom[] { return this.rooms.filter((r) => r.vote === id); }

  openRoom(id: string, role: string, by: string, name: string, now: number): VzNo { const v = this.E.votes.get(id)!; if (!this.R.may(id, role, by, "run")) return { why: "role" }; if (!v.room) return { why: "off" }; if (!vgKey(name)) return { why: "name" }; const n = name.trim().slice(0, 60); this.rooms.push({ id: `r${++this.n}`, vote: id, name: n, open: true, wrong: 0, last: 0, voted: 0, visit: null }); this.R.write(id, by, "room_opened", n, now); return null; }
  closeRoom(id: string, role: string, by: string, room: string, now: number): VzNo { const r = this.rooms.find((x) => x.id === room); if (!this.R.may(id, role, by, "run")) return { why: "role" }; if (!r?.open) return { why: "state" }; r.open = false; r.visit = null; this.codes = this.codes.filter((c) => c.room !== room); this.R.write(id, by, "room_closed", r.name, now); return null; }
  /** A helper knows the person and lets them in: a code that opens the ballot once, on a tablet of this room. Nothing is written down about it. */
  letIn(id: string, role: string, by: string, room: string, ref: string, now: number): { code: string } | { why: string } {
    const v = this.E.votes.get(id)!, r = this.rooms.find((x) => x.id === room), who = this.who(v, ref); if (!this.R.may(id, role, by, "voters")) return { why: "role" }; if (!r?.open) return { why: "room" }; if (!who) return { why: "ref" };
    const bad = vzRoomProblem(v.state, this.ways(v), this.when(v, now)) ?? vzLetInProblem(this.used(v, who), v.again); if (bad) return { why: bad }; const code = vzNewCode(this.rng);
    this.codes = [...this.codes.filter((c) => c.vote !== id || c.ref !== who), { room, vote: id, ref: who, code, until: now + VROOM.code.minutes * 60 }]; return { code };
  }
  /** The voter types the code on the room's tablet; the tablet learns nothing about them. */
  enter(room: string, typed: string, now: number): { why: string; seconds?: number } | null {
    const r = this.rooms.find((x) => x.id === room); if (!r?.open) return { why: "room" }; const wait = vzWait(r.wrong, r.last, now); if (wait) return { why: "wait", seconds: wait }; const c = this.codes.find((x) => x.room === room && x.until > now && x.code === vzTidy(typed)); if (!c) { r.wrong++; r.last = now; return { why: "code" }; }
    this.codes = this.codes.filter((x) => x !== c); r.wrong = 0; const v = this.E.votes.get(c.vote)!, bad = vzRoomProblem(v.state, this.ways(v), this.when(v, now)) ?? vzLetInProblem(this.used(v, c.ref), v.again); if (bad) return { why: bad }; r.visit = c.ref; return null;
  }
  /** After every vote, and when somebody walks away, the tablet has no way back into the ballot. */
  finish(room: string, voted: boolean): string | null { const r = this.rooms.find((x) => x.id === room), ref = r?.visit ?? null; if (r) { r.visit = null; if (voted && ref) r.voted++; } return ref; }

  // ---- paper
  toPaper(id: string, role: string, by: string, ref: string, now: number): VzNo { const v = this.E.votes.get(id)!, who = this.who(v, ref); if (!this.R.may(id, role, by, "voters")) return { why: "role" }; if (!v.paper) return { why: "off" }; if (this.paperProblem(v)) return { why: "paper_only" }; if (!who) return { why: "ref" }; const bad = vzToPaperProblem(this.used(v, who), v.state); if (bad) return { why: bad }; (v.onPaper ??= new Set()).add(who); this.R.write(id, by, "on_paper", "", now); return null; }
  /** Only while no paper is counted: a paper ballot has no name, so afterwards nobody could tell whether theirs was among them. */
  backOnline(id: string, role: string, by: string, ref: string, now: number): VzNo { const v = this.E.votes.get(id)!, s = this.sums(v); if (!this.R.may(id, role, by, "voters")) return { why: "role" }; if (!v.onPaper?.has(ref) || (v.state !== "ready" && v.state !== "open") || s.joined + s.spoilt) return { why: "state" }; v.onPaper.delete(ref); this.R.write(id, by, "on_paper", "-", now); return null; }
  sums(v: VgElection): { asked: number; joined: number; spoilt: number; left: number } { const asked = v.onPaper?.size ?? 0, joined = v.paperIn ?? 0, spoilt = v.paperOut ?? 0; return { asked, joined, spoilt, left: asked - joined - spoilt }; }
  pile(id: string): VzPile | null { return this.piles.get(id) ?? null; }
  /** One person types a pile, then somebody else types the same pile; they learn only the numbers that differ. */
  typePile(id: string, role: string, by: string, rows: readonly VzPaper[], now: number): VzNo | { joined: number; spoilt: number } | { waits: number } {
    const v = this.E.votes.get(id)!, qs = this.E.questions(v), s = this.sums(v), first = this.piles.get(id), second = !!first && vgKey(first.by) !== vgKey(by); if (!this.R.may(id, role, by, "voters")) return { why: "role" }; if (!v.paper) return { why: "off" }; if (v.state !== "open") return { why: "state" };
    const bad = vzPileProblem(s.asked, s.joined + s.spoilt, rows.length); if (bad) return { why: bad }; const wrong = rows.flatMap((r, i) => (r && vzBallotProblem(qs, r.answers) ? [i + 1] : [])); if (wrong.length) return { why: "marks", numbers: wrong };
    if (!second) { this.piles.set(id, { id, by, rows: [...rows] }); return { waits: rows.length }; } const differ = vzPileDiffers(first.rows, rows); if (differ.length) return { why: "differs", numbers: differ };
    this.piles.delete(id); const good = rows.filter((r): r is NonNullable<VzPaper> => r !== null); for (const r of good) this.E.paperBallot(id, r.answers, r.names ?? [], r.comment ?? ""); v.paperOut = (v.paperOut ?? 0) + rows.length - good.length; this.R.write(id, by, "paper_joined", `${good.length} + ${rows.length - good.length}`, now); return { joined: good.length, spoilt: rows.length - good.length };
  }
  dropPile(id: string, role: string, by: string): VzNo { if (!this.R.may(id, role, by, "voters")) return { why: "role" }; this.piles.delete(id); return null; }
  /** Why this vote cannot be on paper at all. */
  paperProblem(v: VgElection): string | null { return vzPaperProblem({ method: v.method, weights: this.E.weighted(v) }, this.E.questions(v)); }

  // ---- a meeting and the organisation's own page
  code(id: string): string { let c = this.meets.get(id); if (!c) { c = vzNewCode(this.rng, VROOM.meeting.length); this.meets.set(id, c); } return c; }
  /** A vote that is ready opens now and closes after so many minutes, at a time everybody can read. */
  openNow(id: string, role: string, by: string, minutes: number, now: number): VzNo {
    const v = this.E.votes.get(id)!, was = [v.opens, v.closes] as const; if (!this.R.may(id, role, by, "run")) return { why: "role" }; if (vzMeetingProblem(minutes)) return { why: "minutes" }; if (v.state !== "ready") return { why: "roll_first" }; v.opens = Math.floor(now); v.closes = v.opens + minutes * 60;
    if (vgStops(this.E.look(id, now)).length) { [v.opens, v.closes] = was; return { why: "not_ready" }; } const bad = this.E.open(id, role, now); if (bad) { [v.opens, v.closes] = was; return { why: bad }; } this.R.write(id, by, "opened", "", now); return null;
  }
  list(id: string, role: string, by: string, on: boolean): VzNo { if (!this.R.may(id, role, by, "run")) return { why: "role" }; this.E.votes.get(id)!.listed = on; return null; }
  home(now: number): [string, "open" | "soon" | "results"][] { return vzHome([...this.E.votes.values()].map((v) => ({ id: v.id, title: v.title, state: v.state, opens: v.opens, closes: v.closes, listed: !!v.listed && !this.R.of(v.id).away, shown: this.R.of(v.id).shown })), now); }
}
