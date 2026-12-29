/** Buying from a shop in another country (rules: ts/src/marketabroad.ts; the cloud: services/market_abroad.py): where it comes from, how
 *  long it takes, and every cost before paying, the import costs included. Words: web/market (mko_a_). */
import { noticeHtml } from "./errorbox.js";
import type { MabCosts } from "./marketabroad.js";

/** The cloud's answer for this basket: the shop's fee and the partner's guaranteed costs, or why it cannot be sent. from and to are names. */
export interface MavAbroad { from: string; to: string; days: readonly [number, number]; fee: number; costs: MabCosts | null; why: "not_there" | "not_these" | "coming_soon" | "no_answer" | null }
export interface MavwLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; money: (n: number, c: string) => string }
export function mabwHtml(a: MavAbroad, o: MavwLook): string {
  const { t, esc } = o;
  if (a.why) return noticeHtml(t, a.why === "coming_soon" || a.why === "no_answer" ? { level: "info", text: t("mko_a_soon") } : { level: "info", text: t("mko_a_no", { country: a.to }) });
  return `<div class="mk-abroad"><p><strong>${esc(t("mko_a_from", { country: a.from }))}</strong></p><p>${esc(t("mko_a_days", { n: o.num(a.days[0]), m: o.num(a.days[1]) }))}</p><p class="mk-sub">${esc(t("mko_a_all"))}</p></div>`;
}
/** The import costs as lines of the sum, each with its name. */
export const mabwSums = (a: MavAbroad, currency: string, o: MavwLook): string => (a.costs ? ([["mko_a_duty", a.costs.duty], ["mko_a_tax", a.costs.tax], ["mko_a_clear", a.costs.clearance]] as const).map(([w, n]) => `<div><dt>${o.esc(o.t(w))}</dt><dd>${o.esc(o.money(n, currency))}</dd></div>`).join("") : "");
