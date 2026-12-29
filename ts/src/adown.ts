/** What a business brings and sets itself (LynkAds, EVERY OPTION piece 3): the TypeScript twin of core/ad_own.py, checked against
 *  contract/vectors/ad-own.v1.json. Whole cents; what a platform does not say stays unsaid. */
import { AD_BRING } from "./adown.generated.js";
import { adDigits, adFold } from "./adwhere.js";
import { parseAmount } from "./enterprise.js";

export interface AoGood { id: string; name: string; cents: number | null; left: number | null }
export interface AoRule { word: string; least: number | null; most: number | null }
/** The products an ad takes by its rule, and how many fit in all; never a sold-out one. */
export function adPick(goods: readonly AoGood[], rule: AoRule, most: number): [string[], number] {
  const words = adFold(rule.word).split(" ").filter(Boolean), fit = goods.filter((g) => { const name = adFold(g.name), c = g.cents; if ((g.left !== null && g.left <= 0) || words.some((w) => !name.includes(w))) return false; return (rule.least === null && rule.most === null) || (c !== null && c >= (rule.least ?? 0) && (rule.most === null || c <= rule.most)); }).map((g) => g.id);
  return [fit.slice(0, most), fit.length];
}
export function adPickWrong(rule: AoRule): string[] {
  const { least: a, most: b } = rule, out = ([["least", a], ["most", b]] as const).filter(([, v]) => v !== null && (!Number.isInteger(v) || v < 0)).map(([k]) => k as string);
  if (!out.length && a !== null && b !== null && a > b) out.push("order"); if (!rule.word.trim() && a === null && b === null) out.push("empty"); if ([...rule.word].length > AD_BRING.pick.letters) out.push("long"); return out;
}

// ---- a file
export type AoKind = "goods" | "sales";
type AoRow = Record<string, string>;
export type AoBad = [number, string];
function aoColumns(kind: AoKind, first: readonly string[]): Record<string, number> | null {
  const said = first.map(adFold), out = Object.fromEntries(Object.entries(AD_BRING.file.names[kind]).map(([k, v]) => [k, said.findIndex((s) => (v as readonly string[]).includes(s))])); return Object.values(out).filter((i) => i >= 0).length >= 2 ? out : null;
}
/** The rows by column, the number of the first one, how many columns of a person were dropped, and the columns that are missing. */
export function adTable(kind: AoKind, rows: readonly (readonly string[])[]): [AoRow[], number, number, string[]] {
  const found = rows.length ? aoColumns(kind, rows[0]!) : null, at = found ?? Object.fromEntries(Object.keys(AD_BRING.file.names[kind]).map((k, i) => [k, i])), person = found ? rows[0]!.filter((x) => AD_BRING.file.person.some((p) => adFold(x).includes(p))).length : 0;
  return [(found ? rows.slice(1) : rows).map((r) => Object.fromEntries(Object.entries(at).map(([k, i]) => [k, i >= 0 ? (r[i] ?? "").trim() : ""]))), found ? 2 : 1, person, AD_BRING.file.need[kind].filter((k) => at[k]! < 0)];
}
/** What is left: null when it is not said, false when it cannot be read. */
export function adStock(text: string): number | null | false {
  const s = text.toLowerCase().trim().replace(/\s+/g, " "), d = adDigits(s); return !s || (AD_BRING.file.in as readonly string[]).includes(s) ? null : (AD_BRING.file.out as readonly string[]).includes(s) ? 0 : /^\d{1,9}$/.test(d) ? Number(d) : false;
}
export function adGoodsFile(rows: readonly (readonly string[])[], decimals = 2): [AoGood[], AoBad[]] {
  if (rows.length > AD_BRING.file.rows) return [[], [[0, "many"]]]; const [body, n0, , miss] = adTable("goods", rows), good: AoGood[] = [], bad: AoBad[] = [], seen = new Set<string>(); if (miss.length) return [[], [[0, "column"]]];
  body.forEach((r, i) => {
    if (!Object.values(r).some(Boolean)) return; const c = parseAmount(adDigits(r["price"]!), decimals), left = adStock(r["left"]!), id = r["id"]!;
    const why = !id || !r["name"] ? "name" : c === null || c < 0 ? "price" : left === false ? "stock" : seen.has(id) ? "twice" : ""; if (why) { bad.push([n0 + i, why]); return; } seen.add(id); good.push({ id, name: r["name"]!, cents: c, left: left as number | null });
  });
  return [good, bad];
}
function aoDay(text: string, dayFirst: boolean): number | null {
  const s = adDigits(text).trim(), i = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), o = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s); const [y, m, d] = i ? [Number(i[1]), Number(i[2]), Number(i[3])] : o ? [Number(o[3]), Number(o[dayFirst ? 2 : 1]), Number(o[dayFirst ? 1 : 2])] : [0, 0, 0];
  if (!y) return null; const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.getTime() / 86_400_000 : null;
}
export interface AoSale { id: string; day: number; value: number | null; code: string }
export function adSalesFile(rows: readonly (readonly string[])[], codes: Readonly<Record<string, string>>, had: readonly string[], today: number, decimals = 2, dayFirst = true): [AoSale[], AoBad[]] {
  if (rows.length > AD_BRING.file.rows) return [[], [[0, "many"]]]; const [body, n0, , miss] = adTable("sales", rows), good: AoSale[] = [], bad: AoBad[] = [], seen = new Set<string>(), was = new Set(had), by = new Map(Object.entries(codes).map(([k, v]) => [k.toLowerCase().trim(), v])); if (miss.length) return [[], [[0, "column"]]];
  body.forEach((r, i) => {
    if (!Object.values(r).some(Boolean)) return; const d = aoDay(r["day"]!, dayFirst), v = r["value"] ? parseAmount(adDigits(r["value"]), decimals) : null, code = by.get(r["code"]!.toLowerCase()), id = r["id"]!;
    const why = !id ? "number" : d === null ? "day" : d > today || today - d >= AD_BRING.sales.back ? "old" : r["value"] && (v === null || v < 0) ? "amount" : !code ? "code" : was.has(id) ? "had" : seen.has(id) ? "twice" : "";
    if (why) { bad.push([n0 + i, why]); return; } seen.add(id); good.push({ id, day: d!, value: v, code: code! });
  });
  return [good, bad];
}

// ---- a figure of its own
export type AoPart = (typeof AD_BRING.figure.from)[number];
export type AoHow = (typeof AD_BRING.figure.how)[number];
export interface AoFigure { name: string; a: AoPart; how: AoHow; b: AoPart }
export function adMade(a: AoPart, how: AoHow, b: AoPart, x: Readonly<Record<AoPart, number | null>>): number | null {
  const p = x[a], q = x[b]; if (p === null || q === null) return null; if (how === "less") return p - q; if (!q) return null;
  const k = how === "share" || b === "spent" ? 10_000 : a === "spent" ? 1 : 100; return Math.floor((2 * p * k + q) / (2 * q));
}
export const adMadeUnit = (a: AoPart, how: AoHow): "share" | "money" | "hundredth" | "count" => (how === "share" ? "share" : a === "spent" ? "money" : how === "per" ? "hundredth" : "count");
export function adMadeWrong(f: AoFigure, others: readonly string[] = []): "" | "part" | "name" | "twice" | "same" | "mixed" | "many" {
  const from = AD_BRING.figure.from as readonly string[], n = f.name.trim(); if (!from.includes(f.a) || !from.includes(f.b) || !(AD_BRING.figure.how as readonly string[]).includes(f.how)) return "part";
  if (!n || [...n].length > AD_BRING.figure.letters) return "name"; if (others.some((o) => o.toLowerCase() === n.toLowerCase())) return "twice"; if (f.a === f.b) return "same"; if (f.how !== "per" && (f.a === "spent") !== (f.b === "spent")) return "mixed"; return others.length >= AD_BRING.figure.most ? "many" : "";
}

// ---- the invoice
export interface AoBill { name: string; address: string; country: string; tax: string }
export function adBillWrong(b: AoBill, countries: readonly string[]): (keyof AoBill)[] {
  const t = b.tax.trim(), len = (s: string): number => [...s.trim()].length, out: (keyof AoBill)[] = (["name", "address"] as const).filter((k) => !len(b[k]) || len(b[k]) > AD_BRING.bill[k]); if (!countries.includes(b.country)) out.push("country"); if (t && (len(t) > AD_BRING.bill.tax || !/\d/.test(adDigits(t)))) out.push("tax"); return out;
}
