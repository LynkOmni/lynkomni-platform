/** Amounts of money as people write them. It runs on the server and in the app alike, in whole smallest units, and says nothing where a number can be read two ways. */
export interface Sum { minor: number; /** One code, or every currency the sign can mean. */ codes: string[]; /** As it stands in the email. */ said: string; /** Beside a word such as total. */ total: boolean }
let signs: { of: Map<string, string[]>; re: RegExp } | null = null; const digits = new Map<string, number>();
/** How many decimals a currency has; -1 for a code that is none. */
export function decimals(code: string): number { let d = digits.get(code); if (d === undefined) { try { d = /^[A-Z]{3}$/.test(code) && known().has(code) ? new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2 : -1; } catch { d = -1; } digits.set(code, d); } return d; }
let codes: Set<string> | null = null; const known = (): Set<string> => codes ??= new Set((Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("currency"));
/** Every sign of money this machine knows, and what each can mean. */
function marksOf(): NonNullable<typeof signs> {
  if (signs) return signs; const of = new Map<string, string[]>(); for (const c of known()) for (const how of ["narrowSymbol", "symbol"] as const) { const s = new Intl.NumberFormat("en", { style: "currency", currency: c, currencyDisplay: how }).formatToParts(1).find((p) => p.type === "currency")!.value.replace(/\s/g, " "); if (s !== c && !/^[A-Z]{3}$/.test(s) && !(of.get(s) ?? []).includes(c)) of.set(s, [...(of.get(s) ?? []), c]); }
  const all = [...of.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[ \\u00a0\\u202f]?")), mark = `${all.join("|")}|[A-Z]{3}`, num = "\\d{1,3}(?:[ \\u00a0\\u202f.,'’]\\d{3})+(?:[.,]\\d{1,3})?|\\d+(?:[.,]\\d{1,3})?", gap = "[ \\u00a0\\u202f]?";
  return signs = { of, re: new RegExp(`(?<![\\p{L}\\p{N}])(${mark})${gap}(${num})(?![\\p{L}\\p{N}%]|[.,]\\d)|(?<![\\p{L}\\p{N}.,])(${num})${gap}(${mark})(?![\\p{L}\\p{N}])`, "gu") };
}
/** A written number in whole smallest units, or null when it can be read two ways or doesn't fit the currency. */
export function minorOf(said: string, dec: number): number | null {
  const s = said.replace(/[ \u00a0\u202f'’]/g, ""), last = Math.max(s.lastIndexOf("."), s.lastIndexOf(",")); let whole = s, part = "";
  if (last >= 0) { const c = s[last]!, tail = s.slice(last + 1), more = s.indexOf(c) !== last, both = s.includes(c === "." ? "," : "."); if (more && !both) whole = s; else if (both || tail.length !== 3) { if (more) return null; whole = s.slice(0, last); part = tail; } else if (dec === 3 && said === s) return null; else whole = s; }
  whole = whole.replace(/[.,]/g, ""); if (part.length > dec) { if (/[^0]/.test(part.slice(dec))) return null; part = part.slice(0, dec); } const n = Number(whole + part.padEnd(dec, "0")); return /^\d{1,15}$/.test(whole + part.padEnd(dec, "0")) && Number.isSafeInteger(n) ? n : null;
}
const TOTAL = /(?<!\p{L})(?:grand total|total(?:e|es)?|amount due|balance due|to pay|montant|à payer|solde|gesamt\p{L}*|summe|betrag|importe|valor|saldo|importo|da pagare|totaal|te betalen|bedrag)(?!\p{L})/iu;
/** The amounts in a text, each once, in the order they stand. A sign that many currencies share is read as the business's own when it can mean that one. */
export function sumsIn(text: string, own = ""): Sum[] {
  const { of, re } = marksOf(), out = new Map<string, Sum>(); for (const line of text.slice(0, 100_000).split("\n")) for (const m of line.matchAll(re)) {
    const sign = (m[1] ?? m[4])!.replace(/[\u00a0\u202f]/g, " "), l = of.get(sign) ?? [...of].find(([k]) => k.replace(/ /g, "") === sign.replace(/ /g, ""))?.[1] ?? (decimals(sign) >= 0 ? [sign] : []); if (!l.length) continue;
    const by = new Map<number, string[]>(); for (const c of l) { const n = minorOf((m[2] ?? m[3])!, decimals(c)); if (n !== null && n > 0) by.set(n, [...(by.get(n) ?? []), c]); }
    const best = [...by].sort((a, b) => Number(b[1].includes(own)) - Number(a[1].includes(own)) || b[1].length - a[1].length)[0]; if (best) { const [minor, c] = best, k = `${minor}:${c.join()}`, total = TOTAL.test(line.slice(Math.max(0, m.index - 60), m.index)); if (out.has(k)) { if (total) out.get(k)!.total = true; } else if (out.size < 20) out.set(k, { minor, codes: c, said: m[0].trim(), total }); }
  }
  return [...out.values()];
}
/** The one amount that is meant: the last total, or the only one there is. Otherwise a person chooses. */
export function theSum(l: Sum[]): Sum | null { const t = l.filter((s) => s.total); return t.at(-1) ?? (l.length === 1 ? l[0]! : null); }

