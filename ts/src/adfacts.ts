/** What an ad that answers people may say (ADS piece 10): the TypeScript twin of core/ad_facts.py, checked against contract/vectors/ad-facts.v1.json. */
const ADF_PRICE = /\{price:([^{}\s]{1,80})\}/g, ADF_CUR = "usd|eur|gbp|xaf|xof|rwf|kes|ugx|tzs|ngn|ghs|zar|inr|cfa|fcfa|frw|ksh|ush|tsh", ADF_SIGN = "$€£¥₦₹₵₱₩₫฿", ADF_MONEY = new RegExp(`(?:[${ADF_SIGN}]|\\b(?:${ADF_CUR})\\b)\\s*\\d|\\d\\s*(?:[${ADF_SIGN}%]|\\b(?:${ADF_CUR})\\b)`, "i");
/** The products whose price a fact names. */
export const adFactPriced = (fact: string): string[] => [...fact.matchAll(ADF_PRICE)].map((m) => m[1]!);
/** An amount of money or a per cent typed by hand: it could be wrong tomorrow, so it is not taken. */
export const adFactLoose = (fact: string): boolean => ADF_MONEY.test(fact.replace(ADF_PRICE, " "));
function adfWords(text: string): Set<string> {
  const out = new Set<string>(); let run: string[] = [];
  for (const ch of `${text.normalize("NFC").toLowerCase()} `) {
    if (/[\p{L}\p{N}\p{M}]/u.test(ch)) { run.push(ch); continue; }
    if (run.some((c) => { const n = c.codePointAt(0)!; return n > 0x2e7f || (n >= 0xe00 && n < 0xe80); })) for (let n = 0; n < Math.max(1, run.length - 1); n++) out.add(run.slice(n, n + 2).join("")); else if (run.length > 2) out.add(run.join("")); run = [];
  }
  return out;
}
/** The fact that shares the most words with the question, with its prices read now, or null: then the ad says that it does not know. */
export function adFactAnswer(facts: readonly string[], question: string, price: (id: string) => string | null): string | null {
  const q = adfWords(question), own = facts.map((f) => adfWords(f.replace(ADF_PRICE, " "))), rare = (x: string): boolean => own.filter((o) => o.has(x)).length * 2 <= own.length; let best: string | null = null, most = 0;
  facts.forEach((f, i) => { const both = [...q].filter((x) => own[i]!.has(x)), n = both.reduce((s, x) => s + (rare(x) ? 2 : 1), 0); if (both.some(rare) && n > most && adFactPriced(f).every((p) => price(p))) { best = f; most = n; } });
  return best === null ? null : (best as string).replace(ADF_PRICE, (_, id: string) => price(id)!);
}
