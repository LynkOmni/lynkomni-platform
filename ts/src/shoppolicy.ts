/** The shop policy maker of the website's free tools: five answers become a returns and delivery policy in the reader's language, to print
 *  or take along. A first text, never called legal advice; a faulty or wrong item is always replaced or paid back, whatever is chosen. */
import { plainDigits } from "./freetools.js";
import type { OutDoc } from "./outputs.js";
type T = (k: string, v?: Record<string, string | number>) => string;
export const POLICY_FIELDS = ["shop", "days", "payer", "money", "delivery", "reach"] as const;
export type PolicyField = (typeof POLICY_FIELDS)[number];
const POLICY_MAX = 365;
export type PolicyIn = Partial<Record<PolicyField, string>>;
/** Whole days, or null; `least` is 0 where none is allowed. */
const policyDays = (s: string | undefined, least: number): number | null => { const d = plainDigits(s ?? "").trim(), n = /^\d{1,3}$/.test(d) ? Number(d) : -1; return n >= least && n <= POLICY_MAX ? n : null; };
/** The boxes that still need something. */
export const policyMissing = (v: PolicyIn): PolicyField[] => POLICY_FIELDS.filter((k) => (k === "shop" || k === "reach" ? !v[k]?.trim() : k === "payer" ? false : policyDays(v[k], k === "days" ? 0 : 1) === null));
export function policyDoc(v: PolicyIn, t: T, o: { lang: string; dir: "ltr" | "rtl"; num: (n: number) => string }): OutDoc | null {
  if (policyMissing(v).length) return null;
  const n = (k: PolicyField): string => o.num(policyDays(v[k], 0)!), back = policyDays(v.days, 0)! > 0;
  return { title: t("ws_po_title"), about: [v.shop!.trim()], lang: o.lang, dir: o.dir, file: `${v.shop!.trim()} ${t("ws_po_title")}`,
    sections: [{ heading: t("ws_po_returns"), lines: [back ? t("ws_po_yes", { n: n("days") }) : t("ws_po_none"), t("ws_po_faulty"), t(v.payer === "customer" ? "ws_po_customer_pays" : "ws_po_shop_pays"), t("ws_po_back", { n: n("money") })] },
      { heading: t("ws_po_h_delivery"), lines: [t("ws_po_takes", { n: n("delivery") })] }, { heading: t("ws_po_reach"), lines: [v.reach!.trim()] }] };
}
