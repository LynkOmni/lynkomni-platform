/** LynkRewards for whoever runs it, on a device (catalog/rewards.v1.json run): the port of services/reward_run.py, proved by
 *  contract/vectors/reward-offers.v1.json run_stories (`python3 tools/rewards_vectors.py` after a change). It works on the same members and
 *  points as ts/src/rewardslive.ts and ts/src/rewardoffers.ts and keeps no second balance. */
import { RW, rwAddDays, rwBalance, rwDayOk, rwWhole } from "./rewardslive.js";
import type { LiveRewards, RwRes } from "./rewardslive.js";
import type { LiveOffers, RoSale } from "./rewardoffers.js";
import { rsJoinCard } from "./rewardstand.js";

const RNQ = RW.run, rnNo = (why: string): RwRes => ({ ok: false, why }), rnYes = (x: Partial<RwRes> = {}): RwRes => ({ ok: true, ...x });
export const rnCard = (text: string): string => text.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
export type RnMonth = { month: string; few: true } | { month: string; few: false; joined: number; came: number; again: number; given: number; used: number; top: [string, number][] };
export type RnBranch = { place: string; few: true } | { place: string; few: false; members: number; sales: number; total: number };

export class LiveRun {
  /** Who goes -> who stays and who said yes. */
  two = new Map<string, { keep: string; yes: Set<string> }>(); old = new Map<string, number>(); quiet = new Set<string>();
  /** Shops together: one that we asked, one that asks us, one that shares with us. */
  shops = new Map<string, "asked" | "asks" | "on">();
  constructor(readonly R: LiveRewards, readonly O: LiveOffers) {}
  private leads = (role: string): boolean => role === "owner" || role === "manager";

  /** The look is written down before anything is shown. */
  look(role: string, staff: string, member: string, day: string): RwRes { const m = this.R.members.get(member); if (!this.leads(role)) return rnNo("role"); if (!m) return rnNo("to"); (m.looks ??= []).push({ by: staff, day }); m.looks.splice(0, m.looks.length - RNQ.looks_most); return rnYes(); }
  hand(role: string, staff: string, member: string, level: number | null, until: string, why: string, day: string): RwRes {
    const m = this.R.members.get(member); if (!this.leads(role)) return rnNo("role"); if (!m) return rnNo("to"); if (m.person === staff) return rnNo("own"); if (level === null) { delete m.hand; return rnYes(); }
    if (!Number.isInteger(level) || level < 0 || level >= (this.R.programme.levels ?? []).length) return rnNo("levels"); if (!rwDayOk(until) || until < day || until > rwAddDays(day, RNQ.hand_days)) return rnNo("until"); if (!why || why.length > RNQ.reason_most) return rnNo("say_why"); m.hand = { level, until, why, by: staff }; return rnYes();
  }
  leaveOut(role: string, member: string, kind: string | null, day: string): RwRes { const m = this.R.members.get(member); if (!this.leads(role)) return rnNo("role"); if (!m) return rnNo("to"); if (kind === null) { delete m.out; return rnYes(); } if (!(RNQ.out as readonly string[]).includes(kind)) return rnNo("say_why"); m.out = { kind, day }; return rnYes(); }

  // ---- two memberships of one person
  askTwo(role: string, keep: string, gone: string): RwRes { if (!this.leads(role)) return rnNo("role"); if (keep === gone || !this.R.members.has(keep) || !this.R.members.has(gone)) return rnNo("to"); this.two.set(gone, { keep, yes: new Set() }); return rnYes(); }
  askedTwo(member: string): { keep: string; gone: string } | null { for (const [gone, q] of this.two) if (gone === member || q.keep === member) return { keep: q.keep, gone }; return null; }
  /** Each of the two says it for themselves; with both, everything goes to the one that stays. */
  sayTwo(member: string, yes: boolean, day: string): RwRes {
    const q = this.askedTwo(member); if (!q) return rnNo("state"); if (yes !== true) { this.two.delete(q.gone); return rnYes(); } const y = this.two.get(q.gone)!.yes; y.add(member); if (y.size < 2) return rnYes(); this.two.delete(q.gone); this.merge(q.keep, q.gone, day); return rnYes({ id: q.keep });
  }
  private merge(keep: string, gone: string, day: string): void {
    const R = this.R, a = R.members.get(keep)!, b = R.members.get(gone)!; R.leaveFamily(b.person); R.asks.delete(gone); const j = rsJoinCard(a, b, R.programme, day); a.lots = j.lots; a.stamps = j.stamps; a.debt = j.debt;
    a.log = [...(a.log ?? []), ...(b.log ?? [])].map((x, i) => [x, i] as const).sort(([x, i], [y, k]) => (x.day < y.day ? -1 : x.day > y.day ? 1 : i - k)).map(([x]) => x).slice(-RW.log.most); a.reached = [...(a.reached ?? []), ...(b.reached ?? [])]; a.looks = [...(a.looks ?? []), ...(b.looks ?? [])].slice(-RNQ.looks_most);
    if (b.since < a.since) a.since = b.since; a.birthday ??= b.birthday; if (b.hello) a.hello = true; const g = (a.level_gifts ??= {}); for (const [i, d] of Object.entries(b.level_gifts ?? {})) if (!g[Number(i)] || g[Number(i)]! < d) g[Number(i)] = d; for (const [k, n] of Object.entries(b.stamped)) a.stamped[k] = Math.max(a.stamped[k] ?? 0, n);
    if (b.level > a.level) { a.level = b.level; a.level_until = b.level_until; } if (b.club && (!a.club || b.club.until > a.club.until)) a.club = b.club; a.hand ??= b.hand; a.out ??= b.out; if (!a.hand) delete a.hand; if (!a.out) delete a.out;
    for (const v of [...R.vouchers.values(), ...R.sales.values(), ...R.checks, ...R.pays.values()]) if (v.member === gone) v.member = keep; this.O.merge(keep, gone); for (const what of j.full) R.voucher(a, what, "stamps", rwAddDays(day, RW.stamps.reward_days)); R.members.delete(gone); for (const [g, q] of [...this.two]) if (g === gone || q.keep === gone) this.two.delete(g);
  }

  // ---- points from an older programme
  /** A list of old cards and their points; a bad line refuses the whole list, and nobody becomes a member by it. */
  bringOld(role: string, rows: readonly { card: string; points: number }[]): RwRes & { row?: number } {
    if (!this.leads(role)) return rnNo("role"); const add = new Map<string, number>(); for (const [i, r] of rows.entries()) { const c = rnCard(r.card); if (!c || add.has(c) || this.old.has(c)) return { ...rnNo("old"), row: i }; if (!rwWhole(r.points) || !r.points || r.points > RNQ.old_points_most) return { ...rnNo("number"), row: i }; add.set(c, r.points); }
    if (!add.size) return rnNo("empty"); if (add.size + this.old.size > RNQ.old_most) return rnNo("most"); for (const [c, n] of add) this.old.set(c, n); return rnYes({ n: add.size });
  }
  takeOld(staff: string, member: string, card: string, day: string): RwRes { const m = this.R.members.get(member), c = rnCard(card), n = this.old.get(c); if (!m) return rnNo("to"); if (m.person === staff) return rnNo("own"); if (n === undefined) return rnNo("old"); this.old.delete(c); return rnYes({ n: this.R.lot(m, 0, n, day, "old") }); }
  oldWaiting(): { cards: number; points: number } { return { cards: this.old.size, points: [...this.old.values()].reduce((a, b) => a + b, 0) }; }

  // ---- shops together, and messages
  askShop(role: string, shop: string): RwRes { if (!this.leads(role)) return rnNo("role"); if (!shop || this.shops.has(shop)) return rnNo("shop"); if (this.shops.size + 1 >= RW.shared.most_shops) return rnNo("most"); this.shops.set(shop, "asked"); return rnYes(); }
  answerShop(role: string, shop: string, yes: boolean): RwRes { if (!this.leads(role)) return rnNo("role"); if (this.shops.get(shop) !== "asks") return rnNo("state"); if (yes) this.shops.set(shop, "on"); else this.shops.delete(shop); return rnYes(); }
  stopShop(role: string, shop: string): RwRes { if (!this.leads(role)) return rnNo("role"); return this.shops.delete(shop) ? rnYes() : rnNo("state"); }
  setMessages(role: string, off: readonly string[]): RwRes { if (!this.leads(role)) return rnNo("role"); if (off.some((k) => !(RNQ.messages as readonly string[]).includes(k))) return rnNo("state"); this.quiet = new Set(off); return rnYes(); }

  // ---- figures
  private sales(): RoSale[] { return [...this.O.sales.values()].filter((v) => this.R.members.has(v.member)); }
  months(day: string): RnMonth[] {
    const out: RnMonth[] = [], xs = [...this.R.members.values()], rows = this.sales(), y = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
    for (let i = 0; i < RNQ.months; i++) {
      const k = `${String(Math.floor((y - i) / 12)).padStart(4, "0")}-${String(((y - i) % 12) + 1).padStart(2, "0")}`, here = rows.filter((v) => v.day.startsWith(k)), came = new Set(here.map((v) => v.member)), log = xs.flatMap((x) => (x.log ?? []).filter((l) => l.day.startsWith(k))), joined = xs.filter((x) => x.since.startsWith(k)).length;
      if (!here.length && !log.length && !joined) continue; if (came.size < RNQ.smallest_group) { out.push({ month: k, few: true }); continue; }
      const top = new Map<string, number>(); for (const l of log) if (l.what === "reward" && l.name) top.set(l.name, (top.get(l.name) ?? 0) + 1); const sum = (f: (l: { n: number; what: string }) => boolean): number => log.reduce((n, l) => n + (f(l) ? l.n : 0), 0);
      out.push({ month: k, few: false, joined, came: came.size, again: [...came].filter((q) => rows.some((v) => v.member === q && v.day.slice(0, 7) < k)).length, given: sum((l) => l.n > 0 && l.what !== "gift"), used: Math.abs(sum((l) => l.what === "reward" || l.what === "cause")), top: [...top].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3) });
    } return out;
  }
  branches(first: string, last: string): RnBranch[] {
    const out = new Map<string, { members: Set<string>; sales: number; total: number }>(); for (const v of this.sales()) if (v.day >= first && v.day <= last) { const q = out.get(v.place) ?? { members: new Set<string>(), sales: 0, total: 0 }; q.members.add(v.member); q.sales += 1; q.total += v.total - v.back; out.set(v.place, q); }
    return [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([place, q]) => (q.members.size < RNQ.smallest_group ? { place, few: true } : { place, few: false, members: q.members.size, sales: q.sales, total: q.total }));
  }
  /** The average purchase of members beside everybody else's; null where either side has fewer than five purchases. */
  beside(first: string, last: string, allSales: number, allTotal: number): { members: number; others: number } | null | "number" {
    const v = this.sales().filter((q) => q.day >= first && q.day <= last && q.total > q.back), n = v.length, t = v.reduce((a, q) => a + q.total - q.back, 0); if (!rwWhole(allSales) || !rwWhole(allTotal) || allSales < n || allTotal < t) return "number";
    return n < RNQ.smallest_group || allSales - n < RNQ.smallest_group ? null : { members: Math.floor(t / n), others: Math.floor((allTotal - t) / (allSales - n)) };
  }
}
