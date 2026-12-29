/** LynkSaver's sum (SAVER), the port of core/saver.py: the same figures on every device, online and offline
 *  (contract/vectors/saver.v1.json). The price is the highest of all ways of counting: the step for that number on the things
 *  counted at the discount, the least share on the others. Whole minor units only; rounded once; the lines always add up. */
import { SAVER_REGISTER } from "./saver.generated.js";

const SV_U = 10_000;
const SVR_MOST = Math.floor(Math.floor(Number.MAX_SAFE_INTEGER / SV_U) / 2);
export type SvSteps = readonly (readonly [number, number])[];
export interface SvItem { id: string; price: number; counts?: boolean; min?: number; deal?: number }
export interface SvRule { id?: string; off: readonly string[]; with: readonly string[]; others: number; bps: number; kinds?: Readonly<Record<string, string>> }
export interface SvPrice { count: number; normal: number; without_saver: number; pay: number; lines: number[]; saved: number; saved_bps: number; by_saver: number; beyond_dearest: number; next: { more: number; up_to_bps: number } | null }
export type SvGroup = "goods" | "regular";
export type SvTier = "free" | "plus" | "pro" | "max";

export function svStep(steps: SvSteps, n: number): number { let d = 0; for (const [at, bps] of steps) if (n >= at) d = bps; return d; }
/** Why a seller's steps cannot be used; empty when they are fine. */
export function svProblems(steps: SvSteps, least: number = SAVER_REGISTER.least_share_bps): string[] {
  const out: string[] = []; let n = 1, d = 0;
  if (!steps.length) out.push("no_steps");
  for (const [at, bps] of steps) { if (!Number.isInteger(at) || !Number.isInteger(bps) || at <= n || bps <= d) { out.push("steps_must_rise"); break; } n = at; d = bps; }
  if (!Number.isInteger(least) || least < SAVER_REGISTER.least_share_bps || least > SV_U) out.push("least_share_out_of_range");
  else if (steps.length && Math.max(...steps.map((s) => s[1])) + least > SV_U) out.push("step_and_least_share_above_one");
  return out;
}
const svText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** The bigger discount an item gets from another deal inside this group. */
export function svDeal(rules: readonly SvRule[], item: SvItem, group: readonly SvItem[]): number {
  let best = 0;
  for (const r of rules) {
    if (r.bps <= best || !r.off.includes(item.id)) continue;
    const kinds = r.kinds; let n = 0;
    if (kinds) {
      const seen = new Set<string>(); let dearer = false;
      for (const x of group) if (x !== item && r.with.includes(x.id) && kinds[x.id] !== kinds[item.id]) { seen.add(kinds[x.id]!); if (x.price > item.price || (x.price === item.price && svText(x.id, item.id) > 0)) dearer = true; }
      if (!dearer) continue;
      n = seen.size;
    } else for (const x of group) if (x !== item && r.with.includes(x.id)) n++;
    if (n >= r.others) best = r.bps;
  }
  return best;
}

/** What a set costs. counts false: sold at its own price and not counted; min: the lowest price; deal: a discount it has anyway. */
export function svPrice(items: readonly SvItem[], steps: SvSteps, least: number = SAVER_REGISTER.least_share_bps, rules: readonly SvRule[] = [], coin = 1): SvPrice {
  let normal = 0;
  for (const x of items) { if (!Number.isSafeInteger(x.price) || x.price < 0) throw new Error("a price is whole minor units"); normal += x.price; }
  if (normal > SVR_MOST) throw new Error("too large to work out exactly");
  const own = items.map((x) => x.price * (SV_U - (x.deal ?? 0))), line = own.slice();
  const E: number[] = []; items.forEach((x, i) => { if (x.counts !== false && x.price > 0) E.push(i); });
  const held = E.map((i) => items[i]!), n = held.length;
  const full = (j: number, d: number, g: number): number => { const x = held[j]!, e = Math.max(g, x.deal ?? 0); return Math.min(x.price * (SV_U - e), Math.max((x.min ?? 0) * SV_U, x.price * (SV_U - Math.max(d, e)))); };
  if (n) {
    const low = held.map((x, j) => Math.min(own[E[j]!]!, Math.max((x.min ?? 0) * SV_U, x.price * Math.min(least, SV_U - (x.deal ?? 0)))));
    const base = low.reduce((a, b) => a + b, 0);
    const tied: number[] = [], loose: number[] = [];
    held.forEach((x, j) => (rules.some((r) => r.off.includes(x.id) || r.with.includes(x.id)) ? tied : loose).push(j));
    let best = -1, took: { d: number; T: number[]; F: number[] } = { d: 0, T: [], F: [] };
    const marks = [1, ...steps.map((s) => s[0])];
    const last = svStep(steps, n), plain = rules.every((r) => r.bps <= last), sea = plain ? held.reduce((a, _, j) => a + full(j, last, 0), 0) : -1;   // what everything together gives: a safe line
    for (let l = 0; l < marks.length; l++) {
      const top = l + 1 < marks.length ? marks[l + 1]! - 1 : n, cap = Math.min(top, n), d = svStep(steps, marks[l]!);
      const gain = held.map((_, j) => full(j, d, 0) - low[j]!), by = (a: number, b: number): number => gain[b]! - gain[a]! || a - b;
      const order = loose.slice().sort(by), ts = tied.slice().sort(by), pre = [0]; for (const j of order) pre.push(pre[pre.length - 1]! + gain[j]!);
      if (plain && d === last && cap >= n) { if (sea > best) { best = sea; took = { d, T: ts, F: order }; } break; }   // everything counts and nothing else is bigger
      const rest = new Array<number>(ts.length + 1).fill(0); for (let j = ts.length - 1; j >= 0; j--) rest[j] = rest[j + 1]! + gain[ts[j]!]!;
      const look = (from: number, T: number[]): void => {
        const group = T.map((j) => held[j]!); let v = base; for (const j of T) v += full(j, d, svDeal(rules, held[j]!, group)) - low[j]!;
        const room = cap - T.length, more = pre[Math.min(room, order.length)]!;
        const most = v + rest[from]! - rest[Math.min(ts.length, from + room)]! + more; if (most <= best || most < sea) return;
        if (v + more > best) { best = v + more; took = { d, T, F: order.slice(0, room) }; }
        if (room === 0) return;
        for (let q = from; q < ts.length; q++) look(q + 1, [...T, ts[q]!]);
      };
      look(0, []);
      if (top >= n) break;
    }
    const group = took.T.map((j) => held[j]!), out = low.slice();
    for (const j of took.T) out[j] = full(j, took.d, svDeal(rules, held[j]!, group));
    for (const j of took.F) out[j] = full(j, took.d, 0);
    out.forEach((v, j) => { line[E[j]!] = v; });
  }
  const unit = coin * SV_U, round = (v: number): number => Math.floor((v + Math.floor(unit / 2)) / unit) * coin;
  let run = 0, done = 0; const lines = line.map((v) => { run += v; const now = round(run), r = now - done; done = now; return r; });
  let other = 0; own.forEach((v, i) => { const j = E.indexOf(i); other += j < 0 ? v : held[j]!.price * (SV_U - Math.max(svDeal(rules, held[j]!, held), held[j]!.deal ?? 0)); });
  const before = Math.max(done, round(other));
  let topAt = -1, sum = 0; E.forEach((i) => { sum += lines[i]!; if (topAt < 0 || items[i]!.price > items[topAt]!.price) topAt = i; });
  const nx = steps.find(([at]) => at > n);
  return { count: n, normal, without_saver: before, pay: done, lines, saved: normal - done, saved_bps: normal ? Math.floor(((normal - done) * SV_U) / normal) : 0, by_saver: before - done, beyond_dearest: topAt < 0 ? 0 : sum - lines[topAt]!, next: nx ? { more: nx[0] - n, up_to_bps: nx[1] } : null };
}

export interface SvPlan { id: string; tier: string; tiers: Readonly<Record<string, number>>; deal?: number }
export type SvIncludes = readonly { plan: string; tier: string; gives: Readonly<Record<string, string>> }[];
/** What a set of plans costs when one plan carries another inside it: a plan fully inside costs nothing and is not counted, one held
 *  above that tier pays only what is above it, and the set never costs more than its own prices. */
export function svPlans(asked: readonly SvPlan[], steps: SvSteps, least: number = SAVER_REGISTER.least_share_bps, rules: readonly SvRule[] = [], includes: SvIncludes = [], coin = 1): SvPrice & { prices: number[] } {
  const held = asked.slice().sort((a, b) => svText(a.id, b.id)), own = (x: SvPlan): number => x.tiers[x.tier] ?? 0, inside: Record<string, number> = {}, carried: string[] = [];
  for (const x of held) for (const [q, t] of Object.entries(includes.find((i) => i.plan === x.id && i.tier === x.tier)?.gives ?? {})) {
    const y = held.find((h) => h.id === q); if (!y) continue;
    const part = Math.min(own(y), y.tiers[t] ?? 0); inside[q] = Math.max(inside[q] ?? 0, part); if (part < own(y) && !carried.includes(x.id)) carried.push(x.id);
  }
  const items = held.map((x) => ({ id: x.id, price: own(x) - (inside[x.id] ?? 0), deal: x.deal ?? 0 })), r = svPrice(items, steps, least, rules, coin);
  if (carried.length > 4) {                                                   // several companies together (ts/src/planclock.ts join): the port of core/saver.py _together
    const top = steps[steps.length - 1]!; if (items.filter((x) => x.price > 0).length - carried.length < top[0] || rules.some((q) => q.bps > top[1])) throw new Error("too many plans inside each other to work out exactly");
    for (const p of carried.sort(svText)) {
      const me = held.find((x) => x.id === p)!, gives = includes.find((i) => i.plan === p && i.tier === me.tier)!.gives, some = held.filter((x) => x.id === p || x.id in gives), one = svPlans(some, [[1, top[1]]], least, rules, includes, coin);
      some.forEach((x, k) => { const i = items.findIndex((y) => y.id === x.id); r.pay += one.lines[k]! - r.lines[i]!; r.lines[i] = one.lines[k]!; });
    }
  } else for (const p of carried.sort(svText)) {
    const me = held.find((x) => x.id === p)!, rest = svPlans(held.filter((x) => x.id !== p), steps, least, rules, includes, coin).pay;
    const want = Math.min(r.normal, rest + Math.floor((own(me) * least) / (SV_U * coin)) * coin);
    const order = items.map((_, i) => i).sort((a, b) => Number(items[a]!.id !== p) - Number(items[b]!.id !== p) || a - b);
    for (const i of order) { const up = Math.min(Math.max(0, want - r.pay), items[i]!.price - r.lines[i]!); r.lines[i]! += up; r.pay += up; }
  }
  const at = (id: string): number => items.findIndex((x) => x.id === id), saved = r.normal - r.pay;
  return { ...r, saved, saved_bps: r.normal ? Math.floor((saved * SV_U) / r.normal) : 0, by_saver: Math.max(0, r.without_saver - r.pay), without_saver: Math.max(r.without_saver, r.pay), lines: asked.map((x) => r.lines[at(x.id)]!), prices: asked.map((x) => items[at(x.id)]!.price) };
}

/** An amount shared by whole weights (branches, departments, projects): rounded once along the running total, so the parts always add up. */
export function svSplit(amount: number, weights: readonly number[], coin = 1): number[] {
  const whole = weights.reduce((a, b) => a + b, 0); if (!whole || amount % coin || weights.some((w) => !Number.isInteger(w) || w < 0)) throw new Error("give whole shares, at least one above nothing");
  let run = 0, done = 0; return weights.map((w) => { run += w; const now = Number((2n * BigInt(amount / coin) * BigInt(run) + BigInt(whole)) / (2n * BigInt(whole))) * coin, out = now - done; done = now; return out; });
}

/** Extra units of one kind: each unit from a line on gets that line's discount, the units below keep theirs. */
export function svUnits(n: number, each: number, steps: SvSteps, coin = 1): { count: number; normal: number; pay: number; saved: number } {
  if (!Number.isInteger(n) || !Number.isInteger(each) || n < 0 || each < 0 || n * each > SVR_MOST) throw new Error("too large to work out exactly");
  const marks: [number, number][] = [[1, 0], ...steps.map((s): [number, number] => [s[0], s[1]])]; let v = 0;
  marks.forEach(([at, bps], j) => { const end = j + 1 < marks.length ? marks[j + 1]![0] - 1 : n; v += Math.max(0, Math.min(end, n) - at + 1) * each * (SV_U - bps); });
  const pay = Math.floor((v + Math.floor((coin * SV_U) / 2)) / (coin * SV_U)) * coin;
  return { count: n, normal: n * each, pay, saved: n * each - pay };
}
/** The refund when things come back: what was paid minus the price of what is kept. */
export const svGiveBack = (paid: number, kept: SvPrice): number => paid - kept.pay;
/** LynkOmni's cut on what another seller sold with LynkSaver, rounded down; after a return it stays or goes down. */
export function svCut(p: SvPrice, group: SvGroup, tier: SvTier, ceiling: number, before?: number): number {
  const c = p.by_saver <= 0 ? 0 : Math.min(Math.floor((p.beyond_dearest * SAVER_REGISTER.cut.rates_bps[group][tier]) / SV_U), ceiling);
  return before === undefined ? c : Math.min(before, c);
}
/** The whole percent a screen may show: what this customer really saves, rounded down. */
export const svPercent = (p: SvPrice): number => Math.floor(p.saved_bps / 100);
