// LynkRian's word lists by trade (improvement 11): the port of core/rian_trades.py on catalog/rian-trades.v1.json. The assistant calls things by
// the same names as LynkOmni's own screens; the words rn_w_* are copied from those screens by tools/rian_trades.py, never typed.
import { RIAN_TRADES } from "./riantrades.generated.js";
/** What is added to a model's instructions, or "" in English and for a trade without a list. */
export function rwTell(trade: string, lang: string, say: (term: string) => string): string {
  if (lang.split("-")[0] === "en") return ""; const terms = (RIAN_TRADES.trades as Readonly<Record<string, readonly string[]>>)[trade] ?? [];
  return terms.length ? RIAN_TRADES.tell.replace("{{words}}", () => terms.slice(0, RIAN_TRADES.words_max).map((x) => `${x.replace(/_/g, " ")} = ${say(x)}`).join("; ")) : "";
}
