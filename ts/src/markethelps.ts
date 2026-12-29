/** The smaller helps of LynkMarket: words suggested while typing and what goes well together. The same rules as core/market_helps.py;
 *  contract/vectors/market.v1.json (helps) proves both agree. Nothing typed is kept. */
import { mkFit, mkJoined, mkShown, mkWords } from "./market.js";
import type { MkListing } from "./market.js";
import { MARKET } from "./market.generated.js";
import { moTakesPart } from "./marketoffers.js";

const MX_RULES = MARKET.helps;
export interface MxHint { kind: "category" | "item"; id: string; text: string }
/** What a person may mean while typing: only from what is on sale and in stock now. */
export function mxSuggest(listings: readonly MkListing[], typed: string, labels: Record<string, string> = {}): MxHint[] {
  const asked = mkWords([...typed].slice(0, MARKET.find.longest_query).join("")).slice(0, MARKET.find.most_words), n = asked.reduce((a, w) => a + [...w].length, 0);
  if (!asked.length || (n < MX_RULES.suggest_from_letters && !asked.some(mkJoined))) return [];
  const on = listings.filter((x) => mkShown(x) && x.in_stock), low = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  const out: MxHint[] = [...new Set(on.map((x) => x.category))].filter((c) => Object.hasOwn(labels, c)).map((c) => ({ c, f: mkFit(labels[c]!, asked) })).filter((x) => x.f).sort((a, b) => b.f - a.f || low(a.c, b.c)).slice(0, MX_RULES.suggest_categories).map(({ c }) => ({ kind: "category", id: c, text: labels[c]! }));
  const had = new Set<string>();
  for (const { x, text } of on.map((x) => { const text = x.title || x.name; return { x, text, f: mkFit(text, asked) }; }).filter((y) => y.f).sort((a, b) => b.f - a.f || b.x.listed - a.x.listed || low(a.x.id, b.x.id))) {
    const key = mkWords(text).join(" "); if (had.has(key)) continue;                 // two shops with the same item: said once
    had.add(key); out.push({ kind: "item", id: x.id, text }); if (out.length === MX_RULES.suggest_most) break;
  }
  return out;
}
export type MxBad = "unknown" | "same" | "most" | "not_these";
/** Why a shop may not say these go with an item, or null. `listings` are the shop's own. */
export function mxGoesProblem(listings: readonly Pick<MkListing, "id" | "group" | "category">[], item: string, ids: readonly string[]): MxBad | null {
  const own = new Map(listings.map((x) => [x.id, x])), x = own.get(item); if (!x || ids.some((i) => !own.has(i))) return "unknown";
  if (ids.length > MX_RULES.goes_most) return "most";
  if (new Set(ids).size !== ids.length || ids.some((i) => i === item || (x.group && own.get(i)!.group === x.group))) return "same";
  return [item, ...ids].every((i) => moTakesPart(own.get(i)!)) ? null : "not_these";
}
/** What goes with an item and can be bought now, in the shop's order. */
export function mxGoes(listings: readonly MkListing[], item: string): string[] {
  const x = listings.find((y) => y.id === item); return (x?.goes ?? []).filter((i) => listings.some((y) => y.id === i && y.shop === x!.shop && mkShown(y) && y.in_stock));
}
