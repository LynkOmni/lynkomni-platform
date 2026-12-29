/** The shop's own items: the same rules as core/market_items.py; contract/vectors/market.v1.json (items) proves both agree. */
import { MARKET } from "./market.generated.js";
import { mkHalfUp, mkOpenCategories, mkProductCode, mkWays, mkWords } from "./market.js";
import type { MkListing } from "./market.js";

const MIT = MARKET.items;
export interface MitItem { name?: string; category?: string; price?: number | null; text?: string; on_hand_milli?: number | null; unit?: { qty_milli: number; per: string } | null; ways?: readonly string[] | null; code?: string | null }
export interface MitChange { what: string; by?: number | null }
export interface MitGood { id: string; price: number; live: boolean; on_hand_milli: number | null }
const mitWhole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
/** Everything to put right at once; [] when the item may go on sale. */
export function mitProblems(x: MitItem): string[] {
  const out: string[] = [], name = (x.name ?? "").trim(), n = [...name].length, u = x.unit ?? null;
  if (!n) out.push("name"); else if (n > MIT.longest_name) out.push("name_long");
  if (!mkOpenCategories().includes(x.category ?? "")) out.push("category");
  if (!mitWhole(x.price) || !x.price) out.push("price");
  if (x.on_hand_milli !== undefined && x.on_hand_milli !== null && !mitWhole(x.on_hand_milli)) out.push("stock");
  if (u && (!(MARKET.compare.units as readonly string[]).includes(u.per) || !mitWhole(u.qty_milli) || !u.qty_milli)) out.push("unit");
  if (!out.includes("category") && !mkWays({ category: x.category!, open: true, ...(x.ways ? { ways: x.ways } : {}) } as MkListing).length) out.push("ways");
  if (x.code && !mkProductCode(x.code)) out.push("code");
  if ([...(x.text ?? "").trim()].length > MIT.longest_text) out.push("text_long"); return out;
}
/** One reason list for each row; the second row with the same name in one category is a double. */
export function mitRows(rows: readonly MitItem[]): string[][] {
  const seen = new Set<string>(); return rows.map((x) => { const p = mitProblems(x), key = JSON.stringify([mkWords(x.name ?? "").join(" "), x.category ?? ""]); if (!p.length && seen.has(key)) return ["double"]; if (!p.length) seen.add(key); return p; });
}
export function mitChangeProblem(c: MitChange): "what" | "by" | null {
  if (!(MIT.changes as readonly string[]).includes(c.what)) return "what"; const by = c.by, whole = Number.isSafeInteger(by);
  if (c.what === "percent") return whole && by && Math.abs(by) <= MIT.percent_most ? null : "by"; if (c.what === "amount") return whole && by ? null : "by";
  return c.what === "stock" && by !== null && by !== undefined && !mitWhole(by) ? "by" : null;
}
/** What the item would be; null when nothing changes or the price would fall below one. */
export function mitChanged(x: MitGood, c: MitChange): Partial<MitGood> | null {
  if (c.what === "percent" || c.what === "amount") { const by = c.by!, n = x.price + (c.what === "amount" ? by : Math.sign(by) * mkHalfUp(BigInt(x.price) * BigInt(Math.abs(by)), 100n)); return n >= 1 && n !== x.price ? { price: n } : null; }
  if (c.what === "stock") return (c.by ?? null) !== x.on_hand_milli ? { on_hand_milli: c.by ?? null } : null; const live = c.what === "on"; return live !== x.live ? { live } : null;
}
