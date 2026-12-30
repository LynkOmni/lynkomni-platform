/** LynkRewards for its members on a device (SERVICES UPDATE 67.4; catalog/rewards.v1.json): the port of core/rewards.py and services/rewards.py,
 *  proved by contract/vectors/rewards.v1.json (`python3 tools/rewards_vectors.py` after a change). Points are whole numbers and never money.
 *  Offline a sale still gives its points; they join the cloud once, by the sale's own id. Only the provider's answer starts a paid club. */
import { REWARDS_RULES } from "./rewards.generated.js";
import { dayNumber, fromDayNumber } from "./books.js";

export const RW = REWARDS_RULES; const RW_FULL = 10000;
export interface RwLevel { name: string; from: number; bonus_bp: number }
export interface RwCard { id: string; need: number; least: number; reward: string }
export interface RwProgramme { points?: { every: number; give: number; months?: number | null }; levels?: RwLevel[]; stamps?: RwCard[]; rewards?: { id: string; name: string; cost: number }[]; cashback_bp?: number; birthday_reward?: string; club?: { month?: number; year?: number } }
export interface RwLot { id: string; day: string; base: number; left: number; until: string | null; source: string }
export interface RwMember { id: string; person: string; name: string; since: string; lots: RwLot[]; debt: number; level: number; level_until: string | null; stamps: Record<string, number>; stamped: Record<string, number>; birthday: { md: string; set: string; on: boolean; given: string | null } | null; gave: Record<string, number>; family: string | null; club: { until: string; renews: boolean } | null }
export interface RwVoucher { id: string; member: string; what: string; source: string; until: string; used: string | null }
export interface RwRes { ok: boolean; why?: string; n?: number; id?: string }
export interface RwGave { points: number; vouchers: string[]; store_credit: number }
const rwYes = (x: Partial<RwRes> = {}): RwRes => ({ ok: true, ...x }), rwNo = (why: string): RwRes => ({ ok: false, why });
export const rwWhole = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
export const rwAddDays = (day: string, n: number): string => fromDayNumber(dayNumber(day) + n);
export function rwAddMonths(day: string, n: number): string { const [y, m, d] = day.split("-").map(Number) as [number, number, number], k = m - 1 + n, yy = y + Math.floor(k / 12), mm = (k % 12) + 1, last = new Date(Date.UTC(yy, mm, 0)).getUTCDate(); return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`; }

/** What is wrong with a shop's own programme, or null. */
export function rwProblem(p: RwProgramme): string | null {
  const pt = p.points; if (pt) { if (!rwWhole(pt.every) || !pt.every || !rwWhole(pt.give) || pt.give < 1 || pt.give > RW.points.most_per_step) return "points"; if (pt.months != null && !(RW.points.expire_months as readonly number[]).includes(pt.months)) return "expire"; }
  const lv = p.levels ?? []; if (lv.length > RW.levels.most || lv.some((x) => !rwWhole(x.from) || !x.from || !x.name || !rwWhole(x.bonus_bp) || x.bonus_bp > RW.levels.most_bonus_bp) || lv.some((b, i) => i > 0 && (b.from <= lv[i - 1]!.from || b.bonus_bp < lv[i - 1]!.bonus_bp))) return "levels";
  const st = p.stamps ?? [], [lo, hi] = RW.stamps.need; if (st.length > RW.stamps.most_cards || new Set(st.map((x) => x.id)).size !== st.length || st.some((x) => !rwWhole(x.need) || x.need < lo || x.need > hi || !rwWhole(x.least) || !x.reward)) return "stamps";
  const rw = p.rewards ?? []; if (rw.length > RW.rewards.most || new Set(rw.map((x) => x.id)).size !== rw.length || rw.some((x) => !rwWhole(x.cost) || !x.cost || !x.name)) return "rewards";
  return !rwWhole(p.cashback_bp ?? 0) || (p.cashback_bp ?? 0) > RW.cashback.most_bp ? "cashback" : null;
}
export const rwPoints = (p: RwProgramme, total: number): number => (p.points && total > 0 ? Math.floor(total / p.points.every) * p.points.give : 0);
export const rwLevelOf = (lv: readonly RwLevel[], earned: number): number => lv.reduce((at, x, i) => (earned >= x.from ? i : at), -1);
export function rwEarned(lots: readonly RwLot[], day: string): number { const since = rwAddDays(day, -RW.levels.window_days); return lots.reduce((n, x) => n + (since < x.day && x.day <= day ? x.base : 0), 0); }
const rwCmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const rwUsable = (lots: readonly RwLot[], day: string): RwLot[] => [...lots].sort((a, b) => rwCmp(a.until ?? "9999", b.until ?? "9999") || rwCmp(a.day, b.day)).filter((x) => x.left > 0 && (x.until === null || day <= x.until));
export const rwBalance = (lots: readonly RwLot[], day: string): number => rwUsable(lots, day).reduce((n, x) => n + x.left, 0);
export function rwTake(lots: RwLot[], n: number, day: string): [string, number][] | null { if (!rwWhole(n) || !n || rwBalance(lots, day) < n) return null; const out: [string, number][] = []; for (const x of rwUsable(lots, day)) { const k = Math.min(n, x.left); x.left -= k; n -= k; out.push([x.id, k]); if (!n) break; } return out; }
export function rwExpiring(lots: readonly RwLot[], day: string): Record<string, number> { const end = rwAddDays(day, RW.points.tell_days), out: Record<string, number> = {}; for (const x of rwUsable(lots, day)) if (x.until !== null && x.until <= end) out[x.until] = (out[x.until] ?? 0) + x.left; return out; }
export const rwBirthdayOk = (md: string): boolean => /^\d\d-\d\d$/.test(md) && (() => { const t = new Date(`2024-${md}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(5, 10) === md; })();
export function rwIsBirthday(md: string, day: string): boolean { const y = Number(day.slice(0, 4)), leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0); return day.slice(5) === (md === "02-29" && !leap ? "02-28" : md); }

export class LiveRewards {
  programme: RwProgramme = {}; members = new Map<string, RwMember>(); sales = new Map<string, { member: string; day: string; total: number; base: number; points: number; back: number; taken: number; gave: RwGave }>(); vouchers = new Map<string, RwVoucher>(); families = new Map<string, { by: string; members: string[] }>(); asks = new Map<string, string>(); checks: { member: string; why: "own_sale" | "many_sales" | "many_friends" | "used_then_refunded"; sale: string; settled: boolean }[] = []; pays = new Map<string, { member: string; period: "month" | "year"; amount: number; state: string }>();
  private n: Record<string, number> = {};
  constructor(readonly most: number | null = null, private readonly told: { level?: (m: RwMember, up: boolean) => void; credit?: (m: RwMember, amount: number) => void } = {}) {}
  private id = (p: string): string => `${p}${String((this.n[p] = (this.n[p] ?? 0) + 1)).padStart(4, "0")}`;
  setProgramme(role: string, p: RwProgramme): RwRes { if (role !== "owner" && role !== "manager") return rwNo("role"); const bad = rwProblem(p); if (bad) return rwNo(bad); this.programme = p; return rwYes(); }
  join(person: string, name: string, yes: boolean, day: string): RwRes {
    if (yes !== true) return rwNo("yes"); const had = this.of(person); if (had) return rwYes({ id: had.id }); if (this.most !== null && this.members.size >= this.most) return rwNo("full");
    const id = this.id("M"); this.members.set(id, { id, person, name, since: day, lots: [], debt: 0, level: -1, level_until: null, stamps: {}, stamped: {}, birthday: null, gave: {}, family: null, club: null }); return rwYes({ id });
  }
  of(person: string): RwMember | undefined { return [...this.members.values()].find((m) => m.person === person); }
  leave(person: string): boolean { const m = this.of(person); if (!m) return false; this.leaveFamily(person); for (const [k, v] of this.vouchers) if (v.member === m.id) this.vouchers.delete(k); for (const [k, v] of this.sales) if (v.member === m.id) this.sales.delete(k); this.members.delete(m.id); return true; }
  lot(m: RwMember, base: number, extra: number, day: string, source: string, until?: string | null): number { const n = base + extra, pay = Math.min(m.debt, n), mo = this.programme.points?.months ?? null; m.debt -= pay; m.lots.push({ id: this.id("L"), day, base, left: n - pay, until: until !== undefined ? until : mo === null ? null : rwAddMonths(day, mo), source }); return n; }
  voucher(m: RwMember, what: string, source: string, until: string): string { const id = this.id("V"); this.vouchers.set(id, { id, member: m.id, what, source, until, used: null }); return id; }

  // ---- buying ------------------------------------------------------------------------------------------------------------------------
  sale(sale: string, person: string, total: number, day: string, servedBy: string | null = null): RwGave | null {
    const was = this.sales.get(sale); if (was) return was.gave; const m = this.of(person); if (!m || !rwWhole(total)) return null; const p = this.programme; this.level(m, day);
    const base = rwPoints(p, total), bp = m.level >= 0 ? p.levels![m.level]!.bonus_bp : 0, n = base ? this.lot(m, base, Math.floor((base * bp) / RW_FULL), day, sale) : 0, full: string[] = [];
    for (const c of p.stamps ?? []) {
      const k = `${c.id}|${day}`; if (total < c.least || (m.stamped[k] ?? 0) >= RW.stamps.most_a_day) continue; m.stamped[k] = (m.stamped[k] ?? 0) + 1; m.stamps[c.id] = (m.stamps[c.id] ?? 0) + 1;
      if (m.stamps[c.id] === c.need) { m.stamps[c.id] = 0; full.push(this.voucher(m, c.reward, "stamps", rwAddDays(day, RW.stamps.reward_days))); }
    }
    const credit = Math.floor((total * (p.cashback_bp ?? 0)) / RW_FULL); if (credit) this.told.credit?.(m, credit);
    const gave = { points: n, vouchers: full, store_credit: credit }; this.sales.set(sale, { member: m.id, day, total, base, points: n, back: 0, taken: 0, gave }); const same = [...this.sales.values()].filter((v) => v.member === m.id && v.day === day).length;
    if (servedBy === person) this.checks.push({ member: m.id, why: "own_sale", sale, settled: false }); else if (same === RW.watch.sales_a_day + 1) this.checks.push({ member: m.id, why: "many_sales", sale, settled: false });
    this.level(m, day); return gave;
  }
  refund(sale: string, amount: number, day: string): number {
    const v = this.sales.get(sale); if (!v || !rwWhole(amount) || !amount) return 0; v.back = Math.min(v.total, v.back + amount); const part = (n: number): number => Number((BigInt(n) * BigInt(v.back)) / BigInt(v.total)), due = part(v.points) - v.taken; v.taken += due;
    const m = this.members.get(v.member)!, lot = m.lots.find((l) => l.source === sale); if (lot) lot.base = v.base - part(v.base); const first = lot ? Math.min(due, lot.left) : 0; if (lot) lot.left -= first; const more = Math.min(due - first, rwBalance(m.lots, day)); if (more) rwTake(m.lots, more, day); m.debt += due - first - more; return due;
  }
  level(m: RwMember, day: string): void {
    const lv = this.programme.levels ?? [], at = rwLevelOf(lv, rwEarned(m.lots, day)), was = m.level; if (at >= was && at >= 0) m.level_until = rwAddDays(day, RW.levels.window_days); else if (m.level_until && day <= m.level_until && was < lv.length) return;
    if (at !== was) { m.level = at; this.told.level?.(m, at > was); }
  }

  // ---- spending ----------------------------------------------------------------------------------------------------------------------
  private pool(m: RwMember): RwMember[] { return m.family ? this.families.get(m.family)!.members.map((i) => this.members.get(i)!) : [m]; }
  balance(person: string, day: string): number { const m = this.of(person); return m ? this.pool(m).reduce((n, x) => n + rwBalance(x.lots, day), 0) : 0; }
  redeem(person: string, reward: string, day: string): RwRes {
    const m = this.of(person), r = this.programme.rewards?.find((x) => x.id === reward); if (!m || !r) return rwNo("reward"); if (this.balance(person, day) < r.cost) return rwNo("few"); let need = r.cost;
    for (const x of this.pool(m).sort((a, b) => Number(a.id !== m.id) - Number(b.id !== m.id))) { const k = Math.min(need, rwBalance(x.lots, day)); if (k) { rwTake(x.lots, k, day); need -= k; } } return rwYes({ id: this.voucher(m, r.name, "points", rwAddDays(day, RW.rewards.voucher_days)) });
  }
  use(voucher: string, sale: string, day: string): "used" | "already_used" | "over" | "unknown" { const v = this.vouchers.get(voucher); if (!v) return "unknown"; if (v.used) return v.used === sale ? "used" : "already_used"; if (v.until < day) return "over"; v.used = sale; return "used"; }
  mine(person: string, day: string): RwVoucher[] { const m = this.of(person); return m ? [...this.vouchers.values()].filter((v) => v.member === m.id && !v.used && v.until >= day) : []; }

  // ---- giving, family, birthday, club -------------------------------------------------------------------------------------------------
  give(person: string, to: string, n: number, day: string): RwRes {
    const m = this.of(person), y = this.members.get(to); if (!m || !y || y === m) return rwNo("to"); if ((m.gave[day] ?? 0) >= RW.give.most_a_day) return rwNo("gifts"); const until = new Map(m.lots.map((l) => [l.id, l.until])), took = rwTake(m.lots, n, day); if (!took) return rwNo("few");
    m.gave = { [day]: (m.gave[day] ?? 0) + 1 }; for (const [l, k] of took) this.lot(y, 0, k, day, "gift", until.get(l) ?? null); return rwYes({ n });
  }
  startFamily(person: string): RwRes { const m = this.of(person); if (!m || m.family) return rwNo("family"); const f = this.id("F"); this.families.set(f, { by: m.id, members: [m.id] }); m.family = f; return rwYes({ id: f }); }
  askFamily(person: string, member: string): RwRes { const m = this.of(person), y = this.members.get(member), f = m?.family ? this.families.get(m.family) : undefined; if (!f || f.by !== m!.id || !y || y.family) return rwNo("to"); this.asks.set(member, m!.family!); return rwYes(); }
  joinFamily(person: string, yes: boolean): RwRes { const m = this.of(person), k = m && this.asks.get(m.id), f = k ? this.families.get(k) : undefined; if (m) this.asks.delete(m.id); if (!m || !k || !f || yes !== true) return rwNo("yes"); if (f.members.length >= RW.family.most) return rwNo("family_full"); f.members.push(m.id); m.family = k; return rwYes(); }
  leaveFamily(person: string): boolean { const m = this.of(person), k = m?.family, f = k ? this.families.get(k) : undefined; if (!m || !k || !f) return false; f.members = f.members.filter((i) => i !== m.id); m.family = null; if (f.by === m.id || !f.members.length) { for (const i of f.members) this.members.get(i)!.family = null; this.families.delete(k); } return true; }
  setBirthday(person: string, md: string, yes: boolean, day: string): RwRes {
    const m = this.of(person); if (!m) return rwNo("to"); const had = m.birthday; if (yes !== true) { if (had) had.on = false; return rwYes(); } if (!rwBirthdayOk(md)) return rwNo("day");
    if (had && had.md !== md && day < rwAddDays(had.set, RW.birthday.change_after_days)) return rwNo("once_a_year"); m.birthday = { md, set: had && had.md === md ? had.set : day, on: true, given: had?.given ?? null }; return rwYes();
  }
  birthdays(day: string): string[] {
    const gift = this.programme.birthday_reward; if (!gift) return []; const out: string[] = [];
    for (const m of this.members.values()) { const b = m.birthday; if (!b?.on || !rwIsBirthday(b.md, day) || day < rwAddDays(b.set, RW.birthday.wait_days) || (b.given && day < rwAddDays(b.given, 360))) continue; b.given = day; this.voucher(m, gift, "birthday", rwAddDays(day, RW.birthday.voucher_days)); out.push(m.id); } return out;
  }
  askClub(person: string, period: "month" | "year"): RwRes { const m = this.of(person), c = this.programme.club?.[period]; if (!m || !c) return rwNo("club"); const id = this.id("P"); this.pays.set(id, { member: m.id, period, amount: c, state: "sent" }); return rwYes({ id, n: c }); }
  /** Written by the cloud from the licensed provider's answer only; a repeated answer changes nothing. */
  answer(pay: string, confirmed: boolean, day: string): string {
    const a = this.pays.get(pay)!; if (a.state !== "sent") return a.state; const m = this.members.get(a.member); a.state = !confirmed ? "failed" : m ? "confirmed" : "refund_due";
    if (confirmed && m) m.club = { until: rwAddMonths(m.club && m.club.until > day ? m.club.until : day, a.period === "month" ? 1 : 12), renews: true }; return a.state;
  }
  inClub(person: string, day: string): boolean { const c = this.of(person)?.club; return !!c && day < c.until; }
}
