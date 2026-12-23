// The plan finder (catalog/automations.v1.json plan-finder, build section 5): the cheapest plans that cover what a business needs.
// A port of core/plan_finder.py; both must agree with contract/vectors/plan-finder.v1.json. Prices are whole US cents and come only
// from the data handed in (billing, through the page data); nothing is typed here.
export interface PfFamily { tiers: string[]; cents: number[]; kind: string }
export interface PfData { families: Record<string, PfFamily>; bundles: Record<string, string[]>; ops: string[]; kinds: string[];
  includes: { src: string; tier: string; gives: Record<string, string> }[]; yearly_months: number }
export interface PfPick { family: string; tier: string; cents: number }
export interface PfOption { bundle: string; tier: string; total_cents: number; more_cents: number; extra: string[] }
export type PfResult = { ok: false; problems: string[] }
  | { ok: true; currency: string; period: "month" | "year"; picks: PfPick[]; total_cents: number; separate_cents: number; saves_cents: number; options: PfOption[] };

const PF_BUNDLES = ["lynkops", "lynksuite"];
const pfOptions = (): ([string, number] | null)[] => [null, ...PF_BUNDLES.flatMap((b) => [1, 2, 3].map((t) => [b, t] as [string, number]))];
const pfByName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function pfProblems(d: PfData, needs: Record<string, string>): string[] {
  const bad: string[] = [];
  for (const fam of Object.keys(needs).sort(pfByName)) {
    const f = d.families[fam], tier = needs[fam]!;
    if (!f || d.kinds.includes(f.kind)) bad.push(`${fam}: not a product a plan can be found for`);
    else if (!f.tiers.includes(tier)) bad.push(`${fam}: no plan called ${tier}`);
  }
  return bad;
}
function pfMembers(d: PfData, bundle: string): string[] {
  const out = new Set<string>();
  for (const m of d.bundles[bundle] ?? []) for (const x of m === "lynkops" ? d.ops : [m]) out.add(x);
  return [...out].sort(pfByName);
}
function pfTry(d: PfData, need: Record<string, number>, option: [string, number] | null): { picks: PfPick[]; total: number; extra: string[] } {
  const fams = d.families, picks: PfPick[] = [], have: Record<string, number> = {};
  if (option) {
    const [b, t] = option, f = fams[b]!;
    picks.push({ family: b, tier: f.tiers[t]!, cents: f.cents[t]! });
    for (const m of pfMembers(d, b)) have[m] = t;
  }
  const open: Record<string, number> = {};
  for (const [f, n] of Object.entries(need)) if ((have[f] ?? 0) < n) open[f] = n;
  const held: Record<string, number> = { ...have };
  for (const [f, n] of Object.entries(open)) held[f] = Math.max(held[f] ?? 0, n);
  const given: Record<string, number> = {};                       // what a plan already held includes is never bought again
  for (const inc of d.includes) {
    const src = fams[inc.src]!;
    if ((held[inc.src] ?? 0) >= src.tiers.indexOf(inc.tier)) for (const [fam, tier] of Object.entries(inc.gives)) given[fam] = Math.max(given[fam] ?? 0, fams[fam]!.tiers.indexOf(tier));
  }
  for (const f of Object.keys(open).sort(pfByName)) {
    if ((given[f] ?? 0) >= open[f]!) continue;
    picks.push({ family: f, tier: fams[f]!.tiers[open[f]!]!, cents: fams[f]!.cents[open[f]!]! });
  }
  const extra = option ? Object.keys(have).filter((m) => !(m in need)).sort(pfByName) : [];
  return { picks: picks.sort((a, b) => pfByName(a.family, b.family)), total: picks.reduce((a, p) => a + p.cents, 0), extra };
}
/** needs: family to the plan needed (free needs nothing). The cheapest way to buy it, and how each bundle compares. */
export function planFinder(d: PfData, needs: Record<string, string>, yearly = false, currency = "USD"): PfResult {
  const bad = pfProblems(d, needs);
  if (bad.length) return { ok: false, problems: bad };
  const fams = d.families, need: Record<string, number> = {};
  for (const [f, t] of Object.entries(needs)) { const i = fams[f]!.tiers.indexOf(t); if (i > 0) need[f] = i; }
  const times = yearly ? d.yearly_months : 1;
  const ways = pfOptions().map((opt, i) => ({ opt, i, w: pfTry(d, need, opt) }))
    .sort((a, b) => a.w.total - b.w.total || a.w.picks.length - b.w.picks.length || a.i - b.i);
  const best = ways[0]!.w;
  const separate = Object.entries(need).reduce((a, [f, n]) => a + fams[f]!.cents[n]!, 0);
  const options: PfOption[] = ways.filter((x) => x.opt).map((x) => ({ bundle: x.opt![0], tier: fams[x.opt![0]]!.tiers[x.opt![1]]!, total_cents: x.w.total * times,
    more_cents: (x.w.total - best.total) * times, extra: x.w.extra }));
  return { ok: true, currency, period: yearly ? "year" : "month", picks: best.picks.map((p) => ({ ...p, cents: p.cents * times })), total_cents: best.total * times,
    separate_cents: separate * times, saves_cents: (separate - best.total) * times, options };
}
