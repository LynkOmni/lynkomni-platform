/** How all channels work together (LynkAds; build section 12): the TypeScript twin of core/ad_mix.py, on contract/vectors/ad-mix.v1.json. Weekly totals
 *  only, always an estimate; where the weeks cannot tell two channels apart it names no winner. */
export const AD_MIX_WEEKS = 78;
const ADM_KEEP = [0, 0.25, 0.5, 0.75], ADM_ALIKE = 0.9, ADM_SURE = 2;
export interface AdMixRow { state: "ok" | "unsure" | "flat"; back: [number, number, number] | null; keep: number | null }
export interface AdMix { state: "ok" | "few"; channels: Record<string, AdMixRow>; alike: [string, string][]; alone: number | null }
type Fit = [number, number[], number[]] | null;
const admSum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0);
const admDot = (a: readonly number[], b: readonly number[]): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };
const admStill = (x: readonly number[], keep: number): number[] => { let last = 0; return x.map((v) => (last = v + keep * last)); };

function admFit(cols: readonly number[][], y: readonly number[]): Fit {
  const size = cols.map((c) => Math.max(1e-9, ...c.map(Math.abs))), z = cols.map((c, i) => c.map((v) => v / size[i]!)), n = z.length;
  const m = z.map((r, i) => [...z.map((c) => admDot(r, c)), admDot(r, y), ...z.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    if (Math.abs(m[p]![c]!) < 1e-9) return null;
    [m[c], m[p]] = [m[p]!, m[c]!]; const d = m[c]![c]!; m[c] = m[c]!.map((v) => v / d);
    for (let r = 0; r < n; r++) if (r !== c && m[r]![c]) { const f = m[r]![c]!; m[r] = m[r]!.map((v, k) => v - f * m[c]![k]!); }
  }
  const b = m.map((r) => r[n]!), miss = y.map((v, t) => v - admSum(b.map((x, i) => x * z[i]![t]!))), off = admDot(miss, miss), v = off / Math.max(1, y.length - n);
  return [off, b.map((x, i) => x / size[i]!), m.map((r, i) => Math.sqrt(Math.max(0, v * r[n + 1 + i]!)) / size[i]!)];
}
function admAlike(a: readonly number[], b: readonly number[]): number {
  const p = admSum(a) / a.length, q = admSum(b) / a.length, u = admSum(a.map((x, i) => (x - p) * (b[i]! - q))), v = Math.sqrt(admSum(a.map((x) => (x - p) ** 2)) * admSum(b.map((x) => (x - q) ** 2))); return v ? u / v : 1;
}

export function adMix(spent: Readonly<Record<string, readonly number[]>>, sold: readonly number[]): AdMix {
  const names = Object.keys(spent).sort(), n = sold.length; if (n < AD_MIX_WEEKS || names.some((k) => spent[k]!.length !== n)) return { state: "few", channels: {}, alike: [], alone: null };
  const flat = names.filter((k) => new Set(spent[k]).size < 3), use = names.filter((k) => !flat.includes(k)), alike = use.flatMap((a, i) => use.slice(i + 1).filter((b) => Math.abs(admAlike(spent[a]!, spent[b]!)) >= ADM_ALIKE).map((b): [string, string] => [a, b]));
  const base = [sold.map(() => 1), sold.map((_, t) => Math.sin((2 * Math.PI * t) / 52)), sold.map((_, t) => Math.cos((2 * Math.PI * t) / 52))], go = (kp: Record<string, number>): Fit => admFit([...base, ...use.map((k) => admStill(spent[k]!, kp[k]!))], sold);
  let keep = Object.fromEntries(use.map((k) => [k, 0.25])), best = go(keep);
  for (let i = 0; i < 4; i++) {
    const was = JSON.stringify(keep);
    for (const k of use) for (const v of ADM_KEEP) { const next = { ...keep, [k]: v }, f = go(next); if (f && (!best || f[0] < best[0] - 1e-9)) { best = f; keep = next; } }
    if (JSON.stringify(keep) === was) break;
  }
  if (!best) return { state: "few", channels: {}, alike, alone: null };
  const out: Record<string, AdMixRow> = Object.fromEntries(flat.map((k) => [k, { state: "flat", back: null, keep: null }])), twins = new Set(alike.flat());
  use.forEach((k, i) => { const whole = 100 / (1 - keep[k]!), b = best![1][3 + i]! * whole, e = best![2][3 + i]! * whole * ADM_SURE, r: [number, number, number] = [Math.floor(b - e), Math.round(b), Math.ceil(b + e)]; out[k] = { state: twins.has(k) || r[0] <= 0 ? "unsure" : "ok", back: r, keep: Math.round(keep[k]! * 100) }; });
  return { state: "ok", channels: out, alike, alone: Math.round(best[1][0]!) };
}
