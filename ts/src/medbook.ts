/** Is this member covered today, through the cloud (MED, blueprint section 121; services/health.py cover_put, cover_list, cover_check).
 *  The insurer's desk gives its plans and members, numbers and days only, never a name; its other computers follow. A health place asks for
 *  one member at a time and keeps the last answer, with its day, for when there is no internet. Nothing here decides about cover. */
import type { LiveCoverDesk } from "./medcover.js";
import type { MedCoverMemberRow, MedCoverPlanRow, MedDoor } from "./meddoor.js";
import type { MedAnswer, MedMember, MedPlan } from "./medlink.js";
import { MP_NO } from "./medalert.js";

export type MedBookDoor = Pick<MedDoor, "coverPut" | "coverList">;
export type MedAskDoor = Pick<MedDoor, "coverCheck">;
export interface MedBookKept { at: number; known: [string, { n: number; text: string }][]; wait: [string, string][] }
const planRow = (p: MedPlan): MedCoverPlanRow => ({ id: p.id, pays_bp: { ...p.pays_bp }, needs_yes: [...p.needs_yes], wait_days: { ...(p.wait_days ?? {}) }, limit_cents: p.limit_cents ?? null });
const memberRow = (m: MedMember): MedCoverMemberRow => ({ member: m.member, plan: m.plan, from: m.from, paid_to: m.paid_to, grace: m.grace, ended: m.ended ?? null, employer: m.employer ?? null });
const bkText = (x: unknown): string => JSON.stringify(x, (_k, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const bkRows = (D: LiveCoverDesk, insurer: string): Map<string, MedCoverPlanRow | MedCoverMemberRow> => { const r = new Map<string, MedCoverPlanRow | MedCoverMemberRow>(); for (const p of D.L.plans.values()) if (p.insurer === insurer) r.set(`plan/${p.id}`, planRow(p)); for (const m of D.L.members.values()) if (m.insurer === insurer) r.set(`member/${m.member}`, memberRow(m)); return r; };
const AT_ONCE = 400;

/** The insurer's side: what its desk changed goes up under the name of who changed it, and what its other computers changed comes in. */
export class MedCoverBook {
  private at: number; private readonly known: Map<string, { n: number; text: string }>; private readonly wait: Map<string, string>; private busy = false;
  /** What another computer changed first, or the cloud did not take: the desk shows what the cloud has. */
  readonly lost: string[] = [];
  constructor(readonly D: LiveCoverDesk, readonly insurer: string, private readonly door: MedBookDoor, private readonly online: () => boolean, kept: MedBookKept = { at: 0, known: [], wait: [] }) { this.at = kept.at; this.known = new Map(kept.known); this.wait = new Map(kept.wait); }
  keep(): MedBookKept { return structuredClone({ at: this.at, known: [...this.known], wait: [...this.wait] }); }
  private rows(): Map<string, MedCoverPlanRow | MedCoverMemberRow> { return bkRows(this.D, this.insurer); }
  /** After every step of a person: what is different from the cloud waits under that person's name. */
  mark(by: string): number { for (const [k, x] of this.rows()) if (this.known.get(k)?.text !== bkText(x)) { if (!this.wait.has(k)) this.wait.set(k, by); } else this.wait.delete(k); return this.wait.size; }
  waiting(): string[] { return [...this.wait.keys()]; }
  private adopt(kind: "plan" | "member", x: MedCoverPlanRow | MedCoverMemberRow): void {
    if (kind === "plan") { const p = x as MedCoverPlanRow; this.D.L.adoptPlan({ insurer: this.insurer, id: p.id, pays_bp: { ...p.pays_bp }, needs_yes: [...p.needs_yes], ...(Object.keys(p.wait_days).length ? { wait_days: { ...p.wait_days } } : {}), ...(p.limit_cents === null ? {} : { limit_cents: p.limit_cents }) }); }
    else { const m = x as MedCoverMemberRow; this.D.L.adoptMember({ insurer: this.insurer, member: m.member, plan: m.plan, from: m.from, paid_to: m.paid_to, grace: m.grace, ...(m.ended === null ? {} : { ended: m.ended }), ...(m.employer === null ? {} : { employer: m.employer }) }); }
  }
  /** True when anything changed here. No internet: everything stays and goes later. */
  async round(by: string): Promise<boolean> {
    if (this.busy || !this.online()) return false; this.busy = true; let moved = false;
    try {
      for (const who of new Set(this.wait.values())) {
        const all = this.rows(), mine = [...this.wait].filter(([, b]) => b === who).map(([k]) => k).sort((a, b) => Number(b.startsWith("plan/")) - Number(a.startsWith("plan/"))).slice(0, AT_ONCE), sent = new Map(mine.map((k) => [k, all.get(k)!]));
        const part = (kind: string): { was: number; x: never }[] => mine.filter((k) => k.startsWith(kind)).map((k) => ({ was: this.known.get(k)?.n ?? 0, x: sent.get(k) as never }));
        try {
          const r = await this.door.coverPut(who, part("plan/"), part("member/")); moved = true;
          for (const [k, n] of Object.entries(r.kept)) { this.known.set(k, { n, text: bkText(sent.get(k)) }); this.wait.delete(k); } for (const k of r.changed) { this.wait.delete(k); this.lost.push(k); this.at = 0; }
        } catch (e) { if (!MP_NO.has(e instanceof Error ? e.message : "")) return moved; for (const k of mine) { this.wait.delete(k); this.lost.push(k); } this.at = 0; moved = true; }   // the cloud's own no: its version comes back
      }
      for (;;) {
        const r = await this.door.coverList(by, this.at);
        for (const y of r.rows) { const k = `${y.kind}/${y.kind === "plan" ? y.x.id : y.x.member}`; if (this.wait.has(k)) continue; this.known.set(k, { n: y.n, text: bkText(y.x) }); const now = this.rows().get(k); if (!now || bkText(now) !== bkText(y.x)) { this.adopt(y.kind, y.x); moved = true; } }
        if (!r.rows.length || r.at === this.at) break; this.at = r.at;
      }
    } catch { /* the next round */ } finally { this.busy = false; }
    return moved;
  }
}

/** The health place's side. */
export class MedCoverAsk {
  readonly kept: Map<string, MedAnswer>;
  private readonly fresh = new Map<string, number>(); private readonly no = new Map<string, string>();
  constructor(private readonly door: MedAskDoor, private readonly online: () => boolean, private readonly now: () => number, kept: readonly [string, MedAnswer][] = []) { this.kept = new Map(kept); }
  private key(insurer: string, member: string, code: string): string { return `${insurer}/${member}/${code}`; }
  /** True when what the page shows has changed. An answer counts as fresh for five minutes. */
  async ask(by: string, insurer: string, member: string, code: string): Promise<boolean> {
    const k = this.key(insurer, member, code); if (!this.online() || this.isFresh(k)) return false; const was = JSON.stringify([this.kept.get(k), this.no.get(k)]);
    try { this.kept.set(k, await this.door.coverCheck(by, insurer, member, code)); this.fresh.set(k, this.now()); this.no.delete(k); } catch (e) { const w = e instanceof Error ? e.message : ""; if (w === "wait" || MP_NO.has(w)) { this.no.set(k, w); this.fresh.set(k, this.now()); } }
    return was !== JSON.stringify([this.kept.get(k), this.no.get(k)]);
  }
  private isFresh(k: string): boolean { return this.now() - (this.fresh.get(k) ?? -Infinity) < 300; }
  /** `why`: the cloud did not answer this one: too many tries, the insurer is not connected, or this person's role may not ask. */
  check(insurer: string, member: string, code: string): { answer: MedAnswer | null; fresh: boolean; why: string | null } { const k = this.key(insurer, member, code); return { answer: this.kept.get(k) ?? null, fresh: this.online() && this.isFresh(k) && !this.no.has(k), why: this.no.get(k) ?? null }; }
  /** After a decision of the insurer the next look asks again. */
  stale(insurer: string, member: string): void { for (const k of this.fresh.keys()) if (k.startsWith(`${insurer}/${member}/`)) this.fresh.delete(k); }
  /** The price before care, from the answer that is kept. Always an estimate until the insurer decides. */
  price(insurer: string, member: string, code: string, cents: number): { insurer: number; person: number } | null { const a = this.check(insurer, member, code).answer; if (!a) return null; const c = Math.min(Math.floor((cents * a.pays_bp) / 10_000), a.left_cents ?? cents); return { insurer: c, person: cents - c }; }
}

/** A stand-in for the cloud in demos and tests: the same answers as services/health.py, in memory only. */
export class MedSandBook implements MedBookDoor, MedAskDoor {
  private readonly m = new Map<string, { kind: "plan" | "member"; n: number; x: MedCoverPlanRow | MedCoverMemberRow }>(); private n = 0;
  constructor(private readonly online: () => boolean, private readonly cover: LiveCoverDesk) {}
  /** The sample desk of a demo, as if it had given everything already. */
  start(insurer: string): MedBookKept { for (const [k, x] of bkRows(this.cover, insurer)) this.m.set(k, { kind: "id" in x ? "plan" : "member", n: ++this.n, x: structuredClone(x) }); return { at: this.n, known: [...this.m].map(([k, y]) => [k, { n: y.n, text: bkText(y.x) }]), wait: [] }; }
  async coverPut(_by: string, plans: readonly { was: number; x: MedCoverPlanRow }[], members: readonly { was: number; x: MedCoverMemberRow }[]) {
    if (!this.online()) throw new Error("offline"); const kept: Record<string, number> = {}, changed: string[] = [];
    for (const [kind, l] of [["plan", plans], ["member", members]] as const) for (const y of l) { const k = `${kind}/${"id" in y.x ? y.x.id : y.x.member}`, o = this.m.get(k); if (o && bkText(o.x) === bkText(y.x)) kept[k] = o.n; else if ((o?.n ?? 0) !== y.was) changed.push(k); else { this.m.set(k, { kind, n: ++this.n, x: structuredClone(y.x) }); kept[k] = this.n; } }
    return { kept, changed };
  }
  async coverList(_by: string, after: number) { if (!this.online()) throw new Error("offline"); const rows = [...this.m.values()].filter((y) => y.n > after).sort((a, b) => a.n - b.n) as Awaited<ReturnType<MedBookDoor["coverList"]>>["rows"]; return { rows: structuredClone(rows), at: rows.at(-1)?.n ?? after }; }
  async coverCheck(_by: string, insurer: string, member: string, code: string): Promise<MedAnswer> { if (!this.online()) throw new Error("offline"); return this.cover.L.check(insurer, member, code); }
}
