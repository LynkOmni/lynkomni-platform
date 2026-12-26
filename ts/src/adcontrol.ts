/** Who may do what with adverts, a second person for big money, and a business's own rules (LynkAds; build section 12): the TypeScript twin of
 *  core/ad_control.py, checked against contract/vectors/ad-control.v1.json. Whole US cents. */
import { AD_FORMATS } from "./adformats.generated.js";
import { adtAt } from "./adresults.js";
import type { AdDays } from "./adresults.js";

export const AD_CONTROL = AD_FORMATS.control;
export interface AdRule { if: string; over: number; days: number; then: string }
export function adMay(role: string, act: string): "yes" | "ask" | "no" {
  if (!(AD_CONTROL.roles as readonly string[]).includes(role) || role === "reader") return "no";
  if (act === "pause" || act === "stop" || act === "draft") return "yes";
  if (role === "maker") return act === "start" || act === "budget" ? "ask" : "no";
  return act === "settings" && role !== "owner" ? "no" : "yes";
}
export const adNeeds = (role: string, more: number, line: number | null): boolean => more > 0 && (adMay(role, "budget") === "ask" || (line !== null && more > line));
export const adMayDecide = (role: string, asker: string, who: string): boolean => who !== asker && (role === "owner" || role === "manager");
export function adRuleWrong(r: AdRule): string[] {
  const out: string[] = []; if (!(AD_CONTROL.if as readonly string[]).includes(r.if)) out.push("if"); if (!(AD_CONTROL.then as readonly string[]).includes(r.then)) out.push("then");
  if (!Number.isInteger(r.over) || r.over < 1) out.push("over"); if (!Number.isInteger(r.days) || r.days < AD_CONTROL.days[0]! || r.days > AD_CONTROL.days[1]!) out.push("days"); return out;
}
export function adRuleHits(rule: AdRule, days: AdDays, first: number, today: number): boolean {
  const a = today - rule.days; if (a < first) return false; let s = 0, n = 0;
  for (const k of new Set(Object.values(days).flatMap((v) => Object.keys(v)))) { const x = adtAt(days, k, today - 1), y = adtAt(days, k, a - 1); s += x[0] - y[0]; n += x[1] - y[1]; }
  return rule.if === "cost" ? s > rule.over * Math.max(1, n) : rule.if === "day" ? s > rule.over * rule.days : n <= 0 && s >= rule.over;
}
export function adLowered(total: number, spent: number, least: number): number | null { const left = Math.floor(((total - spent) * (100 - AD_CONTROL.lower_pct)) / 100); return left < least || spent + left >= total ? null : spent + left; }
