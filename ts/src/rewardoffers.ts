/** LynkRewards for the shop that wants more, on a device (catalog/rewards.v1.json offers to causes; section 14): the port of
 *  core/reward_offers.py and services/reward_offers.py, proved by contract/vectors/reward-offers.v1.json (`python3 tools/rewards_vectors.py`
 *  after a change). It follows the same members and points as ts/src/rewardslive.ts and never keeps a second balance. */
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { dayNumber } from "./books.js";
import { LiveRewards, RW, rwAddDays, rwAddMonths, rwBalance, rwEarned, rwLevelOf, rwPoints, rwProblem, rwTake, rwWhole } from "./rewardslive.js";
import type { RwGave, RwMember, RwProgramme, RwRes } from "./rewardslive.js";

const RO_FULL = 10_000, RO_LEADS: readonly string[] = ["owner", "manager"];
export type RoKind = "times" | "extra" | "voucher";
export interface RoOffer { id: string; name: string; kind: RoKind; value?: number; reward?: string; from: string; to: string; weekdays?: number[]; hours?: [number, number]; least?: number; items?: string[]; places?: string[]; levels?: number[]; first?: boolean; each?: number; pot?: number; hold_bp?: number; ended?: boolean }
export interface RoChallenge { id: string; name: string; kind: "sales" | "spend" | "items" | "places" | "weeks"; need: number; from: string; to: string; least?: number; items?: string[]; points?: number; reward?: string; steps?: RoStep[]; monthly?: boolean }
/** One step of a challenge with its need and its prize. */
export interface RoStep { need: number; points?: number; reward?: string }
export interface RoSale { id: string; member: string; day: string; hour: number; total: number; items: Record<string, number>; parts?: Record<string, number>; place: string; back: number; offer: string | null; extra: number; taken: number }
export interface RoCare { id: string; member: string; points: number; reason: string; by: string; second: string | null; day: string; state: "waiting" | "done" }
export interface RoFriend { by: string; sale: string | null; day: string; state: "joined" | "waiting" | "given" | "please_check"; paid: string; present?: string }
export interface RoClose { member: string; what: "level" | "reward" | "challenge"; name: string; left: number; need: number }
const roNo = (why: string): RwRes => ({ ok: false, why }), roYes = (x: Partial<RwRes> = {}): RwRes => ({ ok: true, ...x }), roMul = (a: number, b: number, c: number): number => Number((BigInt(a) * BigInt(b)) / BigInt(c));
const roDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && new Date(`${x}T00:00:00Z`).getTime() > 0 && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;
/** Monday is 0, as in the register. */
export const roWeekday = (day: string): number => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

export function roOfferProblem(o: Partial<RoOffer>): string | null {
  const q = RW.offers; if (!(q.kinds as readonly string[]).includes(o.kind ?? "") || !o.id || !o.name) return "kind";
  if (o.kind === "times" && !(rwWhole(o.value) && o.value >= q.times[0] && o.value <= q.times[1])) return "value"; if (o.kind === "extra" && !(rwWhole(o.value) && o.value > 0 && o.value <= q.most_extra)) return "value"; if (o.kind === "voucher" && !o.reward) return "value";
  if (!roDay(o.from) || !roDay(o.to) || o.to < o.from || (o.weekdays ?? []).some((x) => !Number.isInteger(x) || x < 0 || x > 6) || (o.hours && !(o.hours[0] >= 0 && o.hours[0] < o.hours[1] && o.hours[1] <= 24))) return "days";
  if (!rwWhole(o.least ?? 0) || !rwWhole(o.pot ?? 0) || (o.kind !== "voucher" && !o.pot)) return "pot"; if (!rwWhole(o.hold_bp ?? 0) || (o.hold_bp ?? 0) > q.most_hold_bp) return "hold"; return o.each !== undefined && (!rwWhole(o.each) || !o.each) ? "each" : null;
}
/** Whether chance put this member in the group that goes without: always the same answer, and nothing about the person decides it. */
export const roHeld = (o: Pick<RoOffer, "id" | "hold_bp">, member: string): boolean => Number(BigInt(`0x${shaHex(sha256(shaUtf8(`${o.id}|${member}`))).slice(0, 16)}`) % BigInt(RO_FULL)) < (o.hold_bp ?? 0);
type RoAsk = Pick<RoSale, "day" | "hour" | "total" | "items" | "place">;
export function roFits(o: RoOffer, s: RoAsk, level: number, first = false): boolean {
  return s.day >= o.from && s.day <= o.to && s.total >= (o.least ?? 0) && (!o.weekdays?.length || o.weekdays.includes(roWeekday(s.day))) && (!o.hours || (s.hour >= o.hours[0] && s.hour < o.hours[1])) && (!o.items?.length || o.items.some((x) => x in s.items)) && (!o.places?.length || o.places.includes(s.place)) && (!o.levels?.length || o.levels.includes(level)) && (!o.first || first);
}
export function roBest(offers: readonly RoOffer[], s: RoAsk, member: string, level: number, base: number, used: ReadonlyMap<string, number>, given: ReadonlyMap<string, number>, first = false): { offer: RoOffer; n: number } | null {
  const out: { offer: RoOffer; n: number }[] = [], v = (o: RoOffer): number => Number(o.kind === "voucher");
  for (const o of offers) {
    if (o.ended || !roFits(o, s, level, first) || roHeld(o, member) || (o.each && (used.get(o.id) ?? 0) >= o.each)) continue; const gave = given.get(o.id) ?? 0; let n = o.kind === "times" ? base * (o.value! - 1) : v(o) ? 0 : o.value!;
    if (!v(o)) { n = Math.min(n, o.pot! - gave); if (n <= 0) continue; } else if (o.pot && gave >= o.pot) continue; out.push({ offer: o, n });
  }
  return out.sort((a, b) => b.n - a.n || v(b.offer) - v(a.offer) || (a.offer.id < b.offer.id ? 1 : -1))[0] ?? null;
}
export function roChallengeProblem(c: Partial<RoChallenge>): string | null {
  const q = RW.challenges; if (!(q.kinds as readonly string[]).includes(c.kind ?? "") || !c.id || !c.name) return "kind"; if (!rwWhole(c.need) || !c.need || (c.kind !== "spend" && c.need > q.most_need)) return "need"; if (!roDay(c.from) || !roDay(c.to) || c.to < c.from) return "days";
  if (!!c.points === !!c.reward || !rwWhole(c.points ?? 0)) return "prize"; const st = c.steps ?? [], all = [...st, { need: c.need }]; if (st.length > q.most_steps || st.some((x, i) => !rwWhole(x.need) || !x.need || !!x.points === !!x.reward || !rwWhole(x.points ?? 0) || all[i + 1]!.need <= x.need) || (c.monthly && c.kind === "weeks")) return "steps"; return c.kind === "weeks" && dayNumber(c.to) - dayNumber(c.from) < c.need * 7 - 1 ? "days" : null;
}
/** Every step of a challenge; the last one is the goal. */
export const roSteps = (c: RoChallenge): RoStep[] => [...(c.steps ?? []), { need: c.need, ...(c.points ? { points: c.points } : {}), ...(c.reward ? { reward: c.reward } : {}) }];
/** The days that count for a challenge on this day: all of its days, or those of the month for a monthly one. */
export function roWindow(c: RoChallenge, day: string): [string, string] { if (!c.monthly) return [c.from, c.to]; const first = `${day.slice(0, 8)}01`, last = rwAddDays(rwAddMonths(first, 1), -1); return [c.from > first ? c.from : first, c.to < last ? c.to : last]; }
/** What a won step is kept under: the goal by the challenge's own id, a step on the way by its number, a monthly one with its month. */
export const roKey = (c: RoChallenge, i: number, day: string): string => `${c.id}${i < (c.steps?.length ?? 0) ? `#${i}` : ""}${c.monthly ? `@${day.slice(0, 7)}` : ""}`;
const roWeek = (day: string): string => rwAddDays(day, -roWeekday(day));
export function roProgress(c: RoChallenge, sales: readonly RoAsk[], today: string): number {
  const [first, last] = roWindow(c, today), end = last < today ? last : today, mine = sales.filter((s) => s.day >= first && s.day <= end && s.total >= (c.least ?? 0));
  if (c.kind === "sales") return mine.length; if (c.kind === "spend") return mine.reduce((n, s) => n + s.total, 0); if (c.kind === "items") return mine.reduce((n, s) => n + Object.entries(s.items).reduce((a, [k, x]) => a + (!c.items?.length || c.items.includes(k) ? x : 0), 0), 0); if (c.kind === "places") return new Set(mine.map((s) => s.place).filter(Boolean)).size;
  const weeks = new Set(mine.map((s) => roWeek(s.day))); let w = roWeek(today), n = 0; if (!weeks.has(w)) w = rwAddDays(w, -7); while (weeks.has(w)) { n += 1; w = rwAddDays(w, -7); } return n;
}
export const roWorth = (points: number, per100: number): number => roMul(points, per100, 100);
export function roLiability(left: number, used: number, gone: number, per100: number): { points: number; worth: number; used_share_bp: number; expected: number; too_little_history: boolean } {
  const seen = used + gone, few = seen < RW.liability.min_history, share = few ? RO_FULL : roMul(used, RO_FULL, seen), worth = roWorth(left, per100); return { points: left, worth, used_share_bp: share, expected: roMul(worth, share, RO_FULL), too_little_history: few };
}
export interface RoTrialSide { points: number; worth: number; store_credit: number; members: number }
export function roTrial(now: RwProgramme, next: RwProgramme, sales: readonly (Pick<RoSale, "id" | "member" | "day" | "total"> & Partial<Pick<RoSale, "items" | "parts">>)[], per100: number): { now: RoTrialSide; new: RoTrialSide; sales: number; cost_now_bp: number; cost_new_bp: number } {
  const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0), run = (p: RwProgramme): RoTrialSide => {
    const lots = new Map<string, { id: string; day: string; base: number; left: number; until: null; source: string }[]>(), got = new Set<string>(), came = new Set<string>(); let points = 0, credit = 0;
    for (const s of [...sales].sort((a, b) => cmp(a.day, b.day) || cmp(a.id, b.id))) { const mine = lots.get(s.member) ?? [], k = `${s.member}|${s.day}`, base = rwPoints(p, s.total, s.items, s.parts, !came.has(k)), at = rwLevelOf(p.levels ?? [], rwEarned(mine, s.day)), n = base + (at >= 0 ? Math.floor((base * p.levels![at]!.bonus_bp) / RO_FULL) : 0); came.add(k); mine.push({ id: s.id, day: s.day, base, left: 0, until: null, source: "" }); lots.set(s.member, mine); points += n; credit += roMul(s.total, p.cashback_bp ?? 0, RO_FULL); if (n) got.add(s.member); }
    return { points, worth: roWorth(points, per100), store_credit: credit, members: got.size };
  }, a = run(now), b = run(next), took = sales.reduce((n, s) => n + s.total, 0), cost = (x: RoTrialSide): number => (took ? roMul(x.worth + x.store_credit, RO_FULL, took) : 0); return { now: a, new: b, sales: took, cost_now_bp: cost(a), cost_new_bp: cost(b) };
}
export function roProof(o: RoOffer, spent: ReadonlyMap<string, number>): { with: number; without: number; with_n: number; without_n: number; difference: number } | null {
  const out: number[] = [], got: number[] = []; for (const [k, v] of spent) (roHeld(o, k) ? out : got).push(v); if (Math.min(out.length, got.length) < RW.proof.smallest_group) return null;
  const avg = (x: number[]): number => Math.floor(x.reduce((a, b) => a + b, 0) / x.length), a = avg(got), b = avg(out); return { with: a, without: b, with_n: got.length, without_n: out.length, difference: a - b };
}

/** The shop's own side, on its LynkRewards engine. Days are ISO dates; the cloud writes what others must confirm. */
export class LiveOffers {
  offers = new Map<string, RoOffer>(); challenges = new Map<string, RoChallenge>(); referral: { mine: number; friend: number; least: number; present?: string } | null = null; actions: Record<string, number> = {}; causes = new Map<string, { name: string; per_100: number; points: number }>(); worth = 0;
  sales = new Map<string, RoSale>(); given = new Map<string, number>(); joined = new Map<string, Set<string>>(); friends = new Map<string, RoFriend>(); careLog: RoCare[] = []; stock = new Map<string, { left: number | null; level: number | null; each: number | null; had: Map<string, number> }>(); spent = 0;
  private used = new Map<string, number>(); private won = new Set<string>(); private did = new Map<string, string>(); private codes = new Map<string, { by: string; until: string }>(); private open = new Map<string, { sale: string; total: number; day: string; hour: number; items: Record<string, number>; used: boolean }>(); private claims = new Map<string, number>(); private nudged = new Map<string, string>(); private n = 0;
  constructor(readonly R: LiveRewards, readonly home = "here") {}
  private leads = (role: string): boolean => RO_LEADS.includes(role);
  private points(m: RwMember, n: number, day: string, source: string): number { return this.R.lot(m, 0, n, day, source); }                                   // never counts towards a level: only buying does

  setOffer(role: string, o: RoOffer): RwRes { if (!this.leads(role)) return roNo("role"); const bad = roOfferProblem(o); if (bad) return roNo(bad); if (!this.offers.has(o.id) && this.offers.size >= RW.offers.most) return roNo("most"); if (this.given.get(o.id)) return roNo("started"); this.offers.set(o.id, { ...o }); return roYes(); }
  endOffer(role: string, id: string): RwRes { const o = this.offers.get(id); if (!this.leads(role) || !o) return roNo("role"); o.ended = true; return roYes(); }
  /** The till's sale: the programme's own points first, then the one best offer. The same sale never gives twice. */
  sale(id: string, person: string, total: number, day: string, x: { hour?: number; items?: Record<string, number>; parts?: Record<string, number>; place?: string; servedBy?: string | null } = {}): (RwGave & { offer?: string }) | null {
    const R = this.R, had = R.sales.get(id); if (had) return had.gave; const m = R.of(person); if (!m) return null; const first = ![...R.sales.values()].some((v) => v.member === m.id), gave: RwGave & { offer?: string } | null = R.sale(id, person, total, day, x.servedBy ?? null, x); if (!gave) return null;
    const row: RoSale = { id, member: m.id, day, hour: x.hour ?? 12, total, items: { ...(x.items ?? {}) }, parts: { ...(x.parts ?? {}) }, place: x.place ?? this.home, back: 0, offer: null, extra: 0, taken: 0 }, mine = new Map([...this.used].filter(([k]) => k.startsWith(`${m.id}|`)).map(([k, v]) => [k.slice(m.id.length + 1), v] as const)), best = !R.gives(m, day, x.place) ? null : roBest([...this.offers.values()], row, m.id, R.levelOf(m, day), R.sales.get(id)!.base, mine, this.given, first);
    if (best) {
      const { offer: o, n } = best; this.used.set(`${m.id}|${o.id}`, (mine.get(o.id) ?? 0) + 1); this.given.set(o.id, (this.given.get(o.id) ?? 0) + (n || 1)); row.offer = o.id; row.extra = n; gave.offer = o.name;
      if (n) { this.points(m, n, day, `offer:${id}`); gave.points += n; } else gave.vouchers = [...gave.vouchers, R.voucher(m, o.reward!, "offer", rwAddDays(day, RW.rewards.voucher_days))];
    }
    this.sales.set(id, row); if (R.gives(m, day, x.place)) this.check(m, day); const f = this.friends.get(m.id); if (f && f.sale === null && total >= (this.referral?.least ?? 0)) { f.sale = id; f.day = day; f.state = "waiting"; if (this.referral?.present) f.present = R.voucher(m, this.referral.present, "friend", rwAddDays(day, RW.rewards.voucher_days)); } return gave;
  }
  private takeBack(m: RwMember, n: number, day: string): void { const have = Math.min(n, rwBalance(m.lots, day)); if (have) rwTake(m.lots, have, day); m.debt += n - have; this.R.log(m, -n, "refund", day); }
  refund(id: string, amount: number, day: string): number {
    const row = this.sales.get(id), due = this.R.refund(id, amount, day); if (!row || !rwWhole(amount) || !amount) return due; row.back = Math.min(row.total, row.back + amount); let back = roMul(row.extra, row.back, row.total) - row.taken; row.taken += back; const m = this.R.members.get(row.member);
    if (back) this.given.set(row.offer!, this.given.get(row.offer!)! - back); if (!m) return due; if (back) this.takeBack(m, back, day);
    for (const c of this.challenges.values()) {
      if (c.kind === "weeks") continue; const at = c.monthly ? row.day : day, last = roWindow(c, at)[1], have = roProgress(c, this.net(m), day < last ? day : last);
      for (const [i, st] of roSteps(c).entries()) {
        const k = roKey(c, i, at); if (!this.won.has(`${m.id}|${k}`) || have >= st.need) continue; this.won.delete(`${m.id}|${k}`); this.R.unreach(m, k); if (st.points) { this.takeBack(m, st.points, day); back += st.points; continue; }
        const v = [...this.R.vouchers.values()].find((x) => x.member === m.id && x.source === "challenge" && x.what === st.reward); if (v && !v.used) this.R.vouchers.delete(v.id); else if (v) this.R.checks.push({ member: m.id, why: "used_then_refunded", sale: id, settled: false });
      }
    }
    const f = this.friends.get(m.id); if (f?.present && f.sale === id && row.total - row.back < Math.max(1, this.referral?.least ?? 0)) { const v = this.R.vouchers.get(f.present); delete f.present; if (v && !v.used && v.member === m.id) this.R.vouchers.delete(v.id); }
    return due + back;
  }

  setChallenge(role: string, c: RoChallenge): RwRes { if (!this.leads(role)) return roNo("role"); const bad = roChallengeProblem(c); if (bad) return roNo(bad); if (this.joined.get(c.id)?.size) return roNo("started"); if (!this.challenges.has(c.id) && this.challenges.size >= RW.challenges.most) return roNo("most"); this.challenges.set(c.id, { ...c }); return roYes(); }
  joinChallenge(person: string, id: string, day: string): RwRes { const m = this.R.of(person), c = this.challenges.get(id); if (!m || !c) return roNo("state"); if (day > c.to) return roNo("over"); this.joined.set(id, (this.joined.get(id) ?? new Set()).add(m.id)); this.check(m, day); return roYes(); }
  private net(m: RwMember): RoSale[] { return [...this.sales.values()].filter((r) => r.member === m.id && r.back < r.total).map((r) => ({ ...r, total: r.total - r.back })); }
  private check(m: RwMember, day: string): void { for (const [id, c] of this.challenges) {
    if (!this.joined.get(id)?.has(m.id) || day < c.from) continue; const have = roProgress(c, this.net(m), day);
    for (const [i, st] of roSteps(c).entries()) { const k = roKey(c, i, day); if (this.won.has(`${m.id}|${k}`) || have < st.need) continue; this.won.add(`${m.id}|${k}`); this.R.reach(m, "challenge", c.name, day, k, st.need); if (st.points) this.points(m, st.points, day, `challenge:${id}`); else this.R.voucher(m, st.reward!, "challenge", rwAddDays(day, RW.rewards.voucher_days)); }
  } }
  standing(person: string, day: string): { id: string; name: string; kind: RoChallenge["kind"]; have: number; need: number; to: string; points: number; reward: string; won: boolean; in: boolean; steps: (RoStep & { won: boolean })[]; monthly: boolean }[] { const m = this.R.of(person); return !m ? [] : [...this.challenges.values()].filter((c) => day <= c.to).map((c) => ({ id: c.id, name: c.name, kind: c.kind, have: Math.min(c.need, roProgress(c, this.net(m), day)), need: c.need, to: c.to, points: c.points ?? 0, reward: c.reward ?? "", won: this.won.has(`${m.id}|${roKey(c, c.steps?.length ?? 0, day)}`), steps: (c.steps ?? []).map((x, i) => ({ ...x, won: this.won.has(`${m.id}|${roKey(c, i, day)}`) })), monthly: !!c.monthly, in: !!this.joined.get(c.id)?.has(m.id) })); }

  setReferral(role: string, mine: number, friend: number, least = 0, present = ""): RwRes { if (!this.leads(role)) return roNo("role"); if (![mine, friend, least].every(rwWhole) || !(mine || friend || present) || (friend && present)) return roNo("points"); this.referral = { mine, friend, least, ...(present ? { present } : {}) }; return roYes(); }
  /** The branches known here: those that take part, those an offer names and those that sold. */
  placeList(): string[] { return [...new Set([...(this.R.programme.places ?? []), ...[...this.offers.values()].flatMap((o) => o.places ?? []), ...[...this.sales.values()].map((v) => v.place)])].filter((x) => x !== "here"); }
  /** Everything kept for one membership goes to another (ts/src/rewardrun.ts). */
  merge(keep: string, gone: string): void {
    for (const [k, n] of [...this.used]) if (k.startsWith(`${gone}|`)) { const x = keep + k.slice(gone.length); this.used.set(x, (this.used.get(x) ?? 0) + n); this.used.delete(k); }
    for (const k of [...this.won]) if (k.startsWith(`${gone}|`)) { this.won.add(keep + k.slice(gone.length)); this.won.delete(k); }
    for (const j of this.joined.values()) if (j.delete(gone)) j.add(keep); for (const q of this.stock.values()) if (q.had.has(gone)) { q.had.set(keep, (q.had.get(keep) ?? 0) + q.had.get(gone)!); q.had.delete(gone); }
    this.friends.delete(gone); for (const f of this.friends.values()) if (f.by === gone) f.by = keep; for (const v of [...this.sales.values(), ...this.careLog]) if (v.member === gone) v.member = keep;
  }
  /** The code comes from the cloud; the device keeps who made it and until when. */
  invite(person: string, day: string, code: string): RwRes { const m = this.R.of(person); if (!m || !this.referral) return roNo("state"); this.codes.set(code, { by: m.id, until: rwAddDays(day, RW.referral.code_days) }); return roYes({ id: code }); }
  knows(code: string): boolean { return this.codes.has(code.toUpperCase().replace(/[^A-Z0-9]/g, "")); }
  brought(person: string, name: string, code: string, yes: boolean, day: string): RwRes { const c = this.codes.get(code.toUpperCase().replace(/[^A-Z0-9]/g, "")); if (!c || day >= c.until) return roNo("code"); if (this.R.of(person)) return roNo("member_already"); const r = this.R.join(person, name, yes, day); if (r.ok) this.friends.set(r.id!, { by: c.by, sale: null, day: "", state: "joined", paid: "" }); return r; }
  referralsDue(day: string): number {
    let n = 0; const q = RW.referral, r = this.referral; if (!r) return 0;
    for (const [i, f] of this.friends) {
      if (f.state !== "waiting" || day < rwAddDays(f.day, q.wait_days)) continue; const row = this.sales.get(f.sale!)!, a = this.R.members.get(f.by), b = this.R.members.get(i); if (row.total - row.back < Math.max(1, r.least) || !a || !b) { f.state = "joined"; f.sale = null; continue; }
      if ([...this.friends.values()].filter((g) => g.by === f.by && g.paid.slice(0, 7) === day.slice(0, 7)).length >= q.most_a_month) { f.state = "please_check"; this.R.checks.push({ member: a.id, why: "many_friends", sale: row.id, settled: false }); continue; }
      f.state = "given"; f.paid = day; n += 1; if (r.mine) this.points(a, r.mine, day, "referral"); if (r.friend) this.points(b, r.friend, day, "referral");
    } return n;
  }
  setActions(role: string, points: Record<string, number>): RwRes { if (!this.leads(role)) return roNo("role"); if (Object.entries(points).some(([k, n]) => !(RW.actions.kinds as readonly string[]).includes(k) || !rwWhole(n) || !n)) return roNo("points"); this.actions = { ...points }; return roYes(); }
  /** Called when the service that owns it says it happened, never from what a person says they did. */
  happened(person: string, kind: string, ref: string, day: string): number { const m = this.R.of(person), n = this.actions[kind] ?? 0, k = `${m?.id}|${kind}|${ref}`; if (!m || !n || this.did.has(k) || [...this.did].filter(([x, d]) => x.startsWith(`${m.id}|`) && d === day).length >= RW.actions.most_a_day) return 0; this.did.set(k, day); this.points(m, n, day, `${kind}:${ref}`); return n; }
  receipt(sale: string, code: string, total: number, day: string, items: Record<string, number> = {}, hour = 12): void { this.open.set(code, { sale, total, day, hour, items, used: false }); }
  claim(person: string, code: string, day: string): RwRes { const m = this.R.of(person), r = this.open.get(code.trim().toUpperCase()), k = `${m?.id}|${day.slice(0, 7)}`; if (!m) return roNo("to"); if ((this.claims.get(k) ?? 0) >= RW.claim.most_a_month) return roNo("claims"); if (!r || r.used || this.R.sales.has(r.sale)) return roNo("code"); if (day >= rwAddDays(r.day, RW.claim.days)) return roNo("over"); r.used = true; this.claims.set(k, (this.claims.get(k) ?? 0) + 1); return roYes({ n: this.sale(r.sale, person, r.total, r.day, { items: r.items, hour: r.hour })!.points }); }
  setCause(role: string, id: string, name: string, per100: number): RwRes { if (!this.leads(role)) return roNo("role"); if (!name || !rwWhole(per100) || !per100 || (!this.causes.has(id) && this.causes.size >= RW.causes.most)) return roNo("points"); this.causes.set(id, { name, per_100: per100, points: this.causes.get(id)?.points ?? 0 }); return roYes(); }
  toCause(person: string, id: string, n: number, day: string): RwRes { const m = this.R.of(person), c = this.causes.get(id); if (!m || !c) return roNo("state"); if (!rwTake(m.lots, n, day)) return roNo("few"); c.points += n; this.spent += n; this.R.log(m, -n, "cause", day, c.name); return roYes({ n }); }

  setStock(role: string, reward: string, left: number | null, level: number | null = null, each: number | null = null): RwRes { if (!this.leads(role)) return roNo("role"); this.stock.set(reward, { left, level, each, had: new Map() }); return roYes(); }
  redeem(person: string, reward: string, day: string): RwRes {
    const m = this.R.of(person), q = this.stock.get(reward); if (m && q) { if (q.left !== null && q.left <= 0) return roNo("none_left"); if (q.level !== null && this.R.levelOf(m, day) < q.level) return roNo("level"); if (q.each !== null && (q.had.get(m.id) ?? 0) >= q.each) return roNo("each"); }
    const r = this.R.redeem(person, reward, day); if (r.ok) { this.spent += this.R.programme.rewards!.find((x) => x.id === reward)!.cost; if (q) { if (q.left !== null) q.left -= 1; q.had.set(m!.id, (q.had.get(m!.id) ?? 0) + 1); } } return r;
  }
  /** Points put right by staff: alone up to the limit, above it a second person who did not ask; nobody changes their own. */
  care(staff: string, role: string, member: string, n: number, reason: string, day: string): RwRes {
    const m = this.R.members.get(member), q = RW.care; if (![...RO_LEADS, "cashier", "support"].includes(role)) return roNo("role"); if (!m || !Number.isSafeInteger(n) || !n || !(q.reasons as readonly string[]).includes(reason)) return roNo("number"); if (m.person === staff) return roNo("own");
    const row: RoCare = { id: `C${String(++this.n).padStart(4, "0")}`, member, points: n, reason, by: staff, second: null, day, state: "waiting" }; this.careLog.push(row); if (Math.abs(n) <= q.alone) this.put(row, day); return roYes({ id: row.id });
  }
  careYes(id: string, staff: string, role: string, day: string): RwRes { const row = this.careLog.find((x) => x.id === id); if (!this.leads(role) || !row) return roNo("role"); if (row.state !== "waiting") return roYes(); if (staff === row.by || this.R.members.get(row.member)?.person === staff) return roNo("second"); row.second = staff; this.put(row, day); return roYes(); }
  private put(row: RoCare, day: string): void { const m = this.R.members.get(row.member); if (m) { if (row.points > 0) this.points(m, row.points, day, `care:${row.id}`); else { const have = Math.min(-row.points, rwBalance(m.lots, day)); if (have) rwTake(m.lots, have, day); this.R.log(m, -have, "care", day); row.points = have ? -have : 0; } } row.state = "done"; }

  setWorth(role: string, per100: number): RwRes { if (!this.leads(role)) return roNo("role"); if (!rwWhole(per100) || !per100) return roNo("amount"); this.worth = per100; return roYes(); }
  liability(day: string): ReturnType<typeof roLiability> { const ms = [...this.R.members.values()]; return roLiability(ms.reduce((n, m) => n + rwBalance(m.lots, day), 0), this.spent, ms.reduce((n, m) => n + m.lots.reduce((a, l) => a + (l.until !== null && l.until < day ? l.left : 0), 0), 0), this.worth); }
  trial(role: string, p: RwProgramme, days: number, day: string): ReturnType<typeof roTrial> | null { if (!this.leads(role) || rwProblem(p) || days < 1 || days > RW.trial.most_days) return null; const since = rwAddDays(day, -days); return roTrial(this.R.programme, p, [...this.sales.values()].filter((r) => r.day > since), this.worth); }
  proof(role: string, id: string): ReturnType<typeof roProof> { const o = this.offers.get(id); if (!this.leads(role) || !o) return null; const spent = new Map([...this.R.members.values()].filter((m) => m.since <= o.from).map((m) => [m.id, 0] as [string, number])); for (const r of this.sales.values()) if (r.day >= o.from && r.day <= o.to && spent.has(r.member)) spent.set(r.member, spent.get(r.member)! + r.total - r.back); return roProof(o, spent); }
  /** Members really close to something, each at most once in thirty days. */
  closeBy(day: string, tell = true): RoClose[] {
    const q = RW.nudges, p = this.R.programme, out: RoClose[] = [];
    for (const m of this.R.members.values()) {
      if (day < (this.nudged.get(m.id) ?? "")) continue; const e = rwEarned(m.lots, day), have = rwBalance(m.lots, day), near = (a: number, b: number): boolean => a < b && a * RO_FULL >= b * q.near_bp, up = p.levels?.find((l) => l.from > e), rw = [...(p.rewards ?? [])].sort((a, b) => a.cost - b.cost).find((r) => near(have, r.cost)), ch = this.standing(m.person, day).find((c) => c.in && !c.won && near(c.have, c.need));
      const best: RoClose | null = up && near(e, up.from) ? { member: m.id, what: "level", name: up.name, left: up.from - e, need: up.from } : rw ? { member: m.id, what: "reward", name: rw.name, left: rw.cost - have, need: rw.cost } : ch ? { member: m.id, what: "challenge", name: ch.name, left: ch.need - ch.have, need: ch.need } : null; if (best) { if (tell) this.nudged.set(m.id, rwAddDays(day, q.again_days)); out.push(best); }
    } return out;
  }
}
