/** LynkCheck's rounds that confirm everyone on a list, on the business's screens (CHECK UPDATE, blueprint 117.18; section 9). The rules are
 *  core/checkrounds.py and catalog/checks.v1.json confirm; contract/vectors/checks.v1.json rounds proves the two agree. The cloud
 *  (services/check_rounds.py) decides in real use. A person is a number: no name of the list is ever here. */
import { CHECKS_REG } from "./checks.generated.js";

const CKRN = CHECKS_REG.confirm;
export type RnWay = "phone" | "agent" | "home" | "vouched";
export const RN_WAYS = CKRN.ways as readonly RnWay[], RN_PAPERS = CKRN.agent.papers as readonly string[], RN_KINDS = CKRN.vouch.kinds as readonly string[], RN_DAYS = CKRN.open_days;
const RN_STATE = Object.fromEntries((CKRN.states as readonly string[]).map((x, i) => [x, i])) as Record<"waiting" | RnWay | "please_check" | "not_confirmed", number>;
const RN_DAY = 86400;
export interface RnPlan { people: number; areas: readonly (readonly [string, number])[]; ways: readonly string[]; open_days: number; share_bp: number }
const rnWhole = (n: unknown, a: number, b: number): n is number => Number.isInteger(n) && (n as number) >= a && (n as number) <= b;
/** What is wrong with a round, or null. */
export function rnProblem(x: RnPlan): string | null {
  if (!rnWhole(x.people, 1, CKRN.most_people)) return "people";
  if (x.areas.some(([n, c]) => !n.trim() || !rnWhole(c, 1, CKRN.most_people)) || new Set(x.areas.map(([n]) => n)).size !== x.areas.length || x.areas.reduce((a, [, c]) => a + c, 0) !== x.people) return "areas";
  if (!x.ways.length || x.ways.some((w) => !(CKRN.ways as readonly string[]).includes(w))) return "ways";
  if (x.ways.every((w) => w === "phone") && x.share_bp) return "in_person";
  if (!rnWhole(x.open_days, CKRN.open_days.least, CKRN.open_days.most)) return "open_days";
  return rnWhole(x.share_bp, CKRN.in_person_share_bp.least, CKRN.in_person_share_bp.most) ? null : "share";
}
export interface RnArea { people: number; confirmed: number; open: number }
/** Counts for each area; a count that would point at a few people is left out, and with it the next smallest. */
export function rnByArea(state: ArrayLike<number>, areas: RnPlan["areas"]): { areas: Record<string, RnArea>; hidden: number } {
  const out: [string, RnArea][] = []; let at = 0;
  for (const [name, people] of areas) { let done = 0; for (let i = at; i < at + people; i += 1) if (state[i]! >= RN_STATE.phone && state[i]! <= RN_STATE.vouched) done += 1; at += people; out.push([name, { people, confirmed: done, open: people - done }]); }
  const small = out.map(([n, x]) => [x.people, n] as const).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)); let hide = small.filter(([p]) => p < CKRN.smallest_group).map(([, n]) => n);
  if (hide.length === 1 && small.length > 1) hide = small.slice(0, 2).map(([, n]) => n);
  return { areas: Object.fromEntries(out.filter(([n]) => !hide.includes(n))), hidden: hide.length };
}
export interface RnVoucher { id: string; name: string; kind: string; person: number | null; limit: number; state: "asked" | "trusted" | "stopped"; by: string; for: number[] }
/** Why this trusted person cannot vouch for person `own`, or null. */
export function rnVouchProblem(row: readonly string[], v: Pick<RnVoucher, "id" | "state" | "person">, used: number, limit: number, own: number, others: ReadonlySet<number>): string | null {
  return v.state !== "trusted" ? "not_trusted" : row.includes(v.id) ? "twice" : v.person === own ? "yourself" : others.has(own) ? "each_other" : used >= limit ? "limit" : null;
}
export interface RnAgent { id: string; name: string; kind: "agent" | "home"; limit: number; on: boolean; days: Record<number, number> }
export type RnSaid = { ok: true; word: string; key?: string } | { ok: false; why: string };
export interface RnRound extends RnPlan { name: string; keep: "country" | "region"; opened: number; closes: number; state: Uint8Array; who: Record<number, string>; why: Record<number, string>; vouched: Record<number, string[]>; codes: string[] }
const rnYes = (word: string, key?: string): RnSaid => ({ ok: true, word, ...(key ? { key } : {}) }), rnNo = (why: string): RnSaid => ({ ok: false, why });
const rnNum = (): string => String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");

/** One round of one business on this device. `law`: a lawyer reviewed vouching in the country; `store`: records can stay inside it. */
export class LiveConfirm {
  round: RnRound | null = null; agents: RnAgent[] = []; vouchers: RnVoucher[] = []; views: { key: string; name: string; until: number; on: boolean; looks: number }[] = []; private n = 0;
  constructor(private readonly now: () => number, private readonly role: (who: string) => string, readonly law: () => boolean = () => false, readonly store: () => boolean = () => false) {}
  private may(who: string, what: "run" | "decide" | "see"): boolean { return (CKRN.roles[what] as readonly string[]).includes(this.role(who)); }
  private id(p: string): string { this.n += 1; return `${p}${this.n}`; }
  start(who: string, name: string, plan: RnPlan, keep: "country" | "region"): RnSaid {
    if (!this.may(who, "run")) return rnNo("role"); if (!name.trim() || rnProblem(plan)) return rnNo("missing");
    if (plan.ways.includes("vouched") && !this.law()) return rnNo("law"); if (keep === "country" && !this.store()) return rnNo("store");
    const t = this.now(); this.round = { ...plan, name: name.trim(), keep, opened: t, closes: t + plan.open_days * RN_DAY, state: new Uint8Array(plan.people), who: {}, why: {}, vouched: {}, codes: Array.from({ length: plan.people }, rnNum) }; this.agents = []; this.vouchers = []; this.views = []; return rnYes("ok_started");
  }
  get closed(): boolean { return !!this.round && this.now() >= this.round.closes; }
  /** People in each state. */
  counts(): Record<keyof typeof RN_STATE, number> { const c = Object.fromEntries(Object.keys(RN_STATE).map((k) => [k, 0])) as Record<keyof typeof RN_STATE, number>, names = CKRN.states as readonly (keyof typeof RN_STATE)[]; for (const v of this.round?.state ?? []) c[names[v]!] += 1; return c; }
  areas(): ReturnType<typeof rnByArea> { return rnByArea(this.round!.state, this.round!.areas); }
  private set(n: number, s: keyof typeof RN_STATE, who: string): void { this.round!.state[n - 1] = RN_STATE[s]; this.round!.who[n] = who; }
  private hold(n: number, why: string, who: string): RnSaid { this.set(n, "please_check", who); this.round!.why[n] = why; return rnYes("ok_held"); }
  private stands(n: number): "done" | "held" | null { const s = this.round!.state[n - 1]!; return s === RN_STATE.please_check ? "held" : s >= RN_STATE.phone && s <= RN_STATE.vouched ? "done" : null; }
  private letter(n: number, code: string): RnSaid | null { return !this.round || this.closed ? rnNo("closed") : !rnWhole(n, 1, this.round.people) || this.round.codes[n - 1] !== code.replace(/\s+/g, "") ? rnNo("code") : null; }
  /** At an agent point or a visit: the letter and a paper. Over the day's limit the person is served and a person at the office looks. */
  inPerson(agent: string, n: number, code: string, paper: string): RnSaid {
    const a = this.agents.find((x) => x.id === agent); if (!a?.on || !RN_PAPERS.includes(paper)) return rnNo("agent"); const bad = this.letter(n, code); if (bad) return bad;
    const s = this.round!.state[n - 1]!, st = this.stands(n); if ((s === RN_STATE.agent || s === RN_STATE.home) && this.round!.who[n] !== agent) return this.hold(n, "two_places", agent);
    if (st) return rnYes(st === "held" ? "ok_held" : "ok_confirmed"); const d = Math.floor(this.now() / RN_DAY); a.days[d] = (a.days[d] ?? 0) + 1;
    if (a.days[d]! > a.limit) return this.hold(n, "over_limit", agent); this.set(n, a.kind, agent); return rnYes("ok_confirmed");
  }
  addAgent(who: string, name: string, kind: "agent" | "home", limit: number): RnSaid {
    if (!this.may(who, "run")) return rnNo("role"); if (!this.round || !name.trim() || !this.round.ways.includes(kind) || !rnWhole(limit, CKRN.agent.day_limit.least, CKRN.agent.day_limit.most)) return rnNo("point");
    this.agents.push({ id: this.id("a"), name: name.trim(), kind, limit, on: true, days: {} }); return rnYes("ok_added");
  }
  today(a: RnAgent): number { return a.days[Math.floor(this.now() / RN_DAY)] ?? 0; }
  /** Asked for by one, trusted after another says yes. In real use their own ID check must have passed first. */
  addVoucher(who: string, name: string, kind: string, person: number | null, limit: number): RnSaid {
    if (!this.may(who, "run")) return rnNo("role"); if (!this.round?.ways.includes("vouched") || !name.trim() || !RN_KINDS.includes(kind) || !rnWhole(limit, CKRN.vouch.year_limit.least, CKRN.vouch.year_limit.most)) return rnNo("trusted");
    this.vouchers.push({ id: this.id("v"), name: name.trim(), kind, person, limit, state: "asked", by: who, for: [] }); return rnYes("ok_asked");
  }
  trust(who: string, id: string): RnSaid { const v = this.vouchers.find((x) => x.id === id); if (!this.may(who, "run")) return rnNo("role"); if (!v || v.state !== "asked") return rnNo("trusted"); if (v.by === who) return rnNo("two_people"); v.state = "trusted"; return rnYes("ok_added"); }
  vouch(id: string, n: number, code: string, knows: boolean): RnSaid {
    const v = this.vouchers.find((x) => x.id === id); if (!v) return rnNo("not_trusted"); const bad = this.letter(n, code); if (bad) return bad; if (!knows) return rnNo("knows"); const st = this.stands(n); if (st) return rnYes(st === "held" ? "ok_held" : "ok_confirmed");
    const row = this.round!.vouched[n] ?? [], mine = v.person === null ? [] : this.round!.vouched[v.person] ?? [], why = rnVouchProblem(row, v, v.for.length, v.limit, n, new Set(mine.map((o) => this.vouchers.find((x) => x.id === o)!.person).filter((x): x is number => x !== null)));
    if (why) return rnNo(why); this.round!.vouched[n] = [...row, id]; v.for.push(n); if (row.length + 1 < CKRN.vouch.needed) return rnYes("ok_one_more"); this.set(n, "vouched", id); return rnYes("ok_vouched");
  }
  /** An agent or a trusted person is not trusted any more: everyone they confirmed gets a look, and nobody loses anything by itself. */
  stop(who: string, id: string): RnSaid {
    if (!this.may(who, "run")) return rnNo("role"); const a = this.agents.find((x) => x.id === id), v = this.vouchers.find((x) => x.id === id), R = this.round; if (!R || (!a && !v)) return rnNo("missing");
    if (a) a.on = false; if (v) v.state = "stopped"; const mine = a ? Object.keys(R.who).map(Number).filter((n) => R.who[n] === id && this.stands(n) === "done") : v!.for.filter((n) => R.state[n - 1] === RN_STATE.vouched);
    for (const n of mine) this.hold(n, a ? "agent_stopped" : "voucher_stopped", R.who[n]!); return rnYes("ok_stopped");
  }
  held(): { n: number; why: string }[] { const R = this.round; return R ? Object.keys(R.why).map(Number).filter((n) => R.state[n - 1] === RN_STATE.please_check).map((n) => ({ n, why: R.why[n]! })) : []; }
  /** A person's answer, never by whoever confirmed that number. */
  decide(who: string, name: string, n: number, yes: boolean, reason: string): RnSaid {
    const R = this.round; if (!this.may(who, "decide")) return rnNo("role"); if (!reason.trim()) return rnNo("reason"); if (!R || !(this.stands(n) === "held" || (this.closed && R.state[n - 1] === RN_STATE.waiting))) return rnNo("missing");
    const by = [...this.agents, ...this.vouchers].find((x) => x.id === R.who[n])?.name; if (by && by === name) return rnNo("not_your_own"); this.set(n, yes ? "agent" : "not_confirmed", ""); return rnYes("ok_saved");
  }
  /** A view that only reads and ends by itself; the key shows once. */
  give(who: string, name: string, days: number): RnSaid {
    if (!this.may(who, "run")) return rnNo("role"); if (!this.round || !name.trim() || !rnWhole(days, 1, CKRN.inspector_days)) return rnNo("view");
    const key = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join(""); this.views.push({ key, name: name.trim(), until: this.now() + days * RN_DAY, on: true, looks: 0 }); return rnYes("ok_view", key);
  }
  end(who: string, i: number): RnSaid { if (!this.may(who, "run")) return rnNo("role"); const v = this.views[i]; if (!v) return rnNo("missing"); v.on = false; return rnYes("ok_saved"); }
}
