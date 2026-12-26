/** LynkSurvey beside others in the same field: the port of core/benchmarks.py (contract/vectors/benchmarks.v1.json holds both to the same answers).
 *  Rules: catalog/feedback.v1.json benchmarks. Only the middle and the half around it, from ten other businesses up; never one of them. */
import { FEEDBACK } from "./feedback.generated.js";
import { fbValue, type FbMetric } from "./feedlive.js";

export interface FnRow { id: string; field: string; country: string; metric: FbMetric; good: number; bad: number; n: number }
export type FnSeen = { state: "waits" } | { state: "few"; needs: number } | { state: "shown"; where: "country" | "world"; businesses: number; low: number; mid: number; high: number; mine: number; stands: "above" | "among" | "below" };
const FN = FEEDBACK.benchmarks;
function fnPart(v: readonly number[], quarter: number): number { const at = quarter * (v.length - 1), i = Math.floor(at / 4), rest = at % 4; if (!rest) return v[i]!; const top = v[i]! * (4 - rest) + v[i + 1]! * rest, q = Math.floor((2 * Math.abs(top) + 4) / 8); return top >= 0 ? q : -q || 0; }
export function fnBeside(rows: readonly FnRow[], me: string, metric: FbMetric, field: string, country: string): FnSeen {
  const own = rows.find((r) => r.id === me && r.metric === metric); if (!own) return { state: "waits" }; const others = rows.filter((r) => r.id !== me && r.metric === metric && r.field === field);
  for (const [where, L] of [["country", others.filter((r) => r.country === country)], ["world", others]] as const) if (L.length >= FN.businesses_min) {
    const v = L.map((r) => fbValue(metric, r.good, r.bad, r.n)).sort((a, b) => a - b), mine = fbValue(metric, own.good, own.bad, own.n), [low, mid, high] = [1, 2, 3].map((q) => fnPart(v, q)) as [number, number, number];
    return { state: "shown", where, businesses: Math.floor(L.length / 10) * 10, low, mid, high, mine, stands: mine > high ? "above" : mine < low ? "below" : "among" };
  } return { state: "few", needs: FN.businesses_min };
}
