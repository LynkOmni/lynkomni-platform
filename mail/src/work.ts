/** An email becomes work: an order, a bill, a booking, a ticket or a task in another service of the business. The email is read here with plain rules, a person looks at every field and says yes, and the same email makes the same kind of work only once, whoever presses and however often. */
import { MailError } from "./company.js"; import { isAddress, plain, type Person } from "./address.js"; import { dayIn, freshWords } from "./promise.js";
export const WORKS = ["order", "invoice", "booking", "ticket", "task"] as const; export type Work = (typeof WORKS)[number];
export interface WorkDraft { kind: Work; /** Who it is for, as the email says it. */ name: string; address: string; title: string; note: string; /** The start of that day on the wall. */ day: number | null; /** Minutes after midnight. */ time: number | null; /** Whole smallest units of the currency. */ amount: number | null; currency: string }
export interface Sum { minor: number; /** One code, or every currency the sign can mean. */ codes: string[]; /** As it stands in the email. */ said: string; /** Beside a word such as total. */ total: boolean }
export interface WorkMade { kind: Work; number: string; link: string; at: number; who: string }
/** The other service. It makes one record for one key, however often it is asked. */
export interface WorkHouse { kinds(company: string): Promise<{ kinds: Work[]; /** What the business counts in. */ currency: string }>; make(m: { key: string; company: string; mailbox: string; by: Person; at: number; draft: WorkDraft }): Promise<{ number: string; link: string }> }
const need = (ok: unknown, code: string, x = ""): void => { if (!ok) throw new MailError(code, x); };

// ---- money as people write it ---------------------------------------------------------------------------------------------------------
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

// ---- what the email says about it -----------------------------------------------------------------------------------------------------
const TIME = /(?<![\d:.,])([01]?\d|2[0-3])(?:(?::|h| ?h )([0-5]\d)(?: ?([ap])\.?m\.?)?| ?([ap])\.?m\.?)(?![\p{L}\d:])/iu;
export function timeIn(text: string): { time: number; said: string } | null { const m = TIME.exec(text); if (!m) return null; const half = (m[3] ?? m[4])?.toLowerCase(); let h = Number(m[1]); if (half) { if (h < 1 || h > 12) return null; h = h % 12 + (half === "p" ? 12 : 0); } return { time: h * 60 + Number(m[2] ?? 0), said: m[0].trim() }; }
export interface WorkRead { draft: WorkDraft; sums: Sum[]; /** The words of the email that name the day, and the hour. */ daySaid: string; timeSaid: string }
/** What a draft starts with. Everything stands in the email; what doesn't is left empty for the person. `wall` is when the email was written, on the reader's clock. */
export function readWork(kind: Work, m: { subject: string; text: string; from: Person }, wall: number, currency: string): WorkRead {
  const text = freshWords(m.text).slice(0, 50_000), lines = [m.subject, ...(text.match(/[^\n!?]+?(?:[!?]+|\.(?=\s|$)|\n|$)/gu) ?? [])].map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean).slice(0, 300), sums = sumsIn(`${m.subject}\n${text}`, currency), sum = theSum(sums), said = lines.find((l) => l.length <= 400 && dayIn(l, wall) !== null) ?? "", t = timeIn(said) ?? timeIn(lines.join("\n"));
  const code = !sum ? "" : sum.codes.length === 1 ? sum.codes[0]! : sum.codes.includes(currency) ? currency : "";
  return { draft: { kind, name: m.from.name.trim().slice(0, 200), address: plain(m.from.address), title: m.subject.replace(/^\s*(?:(?:re|fwd?|aw|wg|tr|rv|enc|ref)\s*:\s*)+/i, "").trim().slice(0, 200), note: text.trim().slice(0, 2000), day: said ? dayIn(said, wall) : null, time: said && t ? t.time : null, amount: sum && (code || sum.codes.length === 1) ? sum.minor : sum?.minor ?? null, currency: sum ? code : currency }, sums, daySaid: said.slice(0, 200), timeSaid: said && t ? t.said : "" };
}
/** What a person confirmed, checked once more before it leaves. */
export function checked(d: Partial<WorkDraft>): WorkDraft {
  const text = (x: unknown, most: number): string => typeof x === "string" ? x.replace(/\r\n?/g, "\n").replace(/[\x00-\x09\x0b-\x1f\x7f]/g, " ").trim().slice(0, most) : "", whole = (x: unknown, most: number): number | null => { if (x === null || x === undefined) return null; need(Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) <= most, "asked_wrong", "draft"); return x as number; };
  const o: WorkDraft = { kind: d.kind as Work, name: text(d.name, 200).replace(/\n/g, " "), address: plain(text(d.address, 320)), title: text(d.title, 200).replace(/\n/g, " "), note: text(d.note, 5000), day: whole(d.day, 4e12), time: whole(d.time, 1439), amount: whole(d.amount, Number.MAX_SAFE_INTEGER), currency: text(d.currency, 3).toUpperCase() };
  need(WORKS.includes(o.kind), "asked_wrong", "kind"); need(o.title, "work_title_missing"); need(!text(d.address, 320) || isAddress(o.address), "address_wrong", text(d.address, 320)); need(o.kind !== "invoice" || o.amount, "work_amount_missing"); need(o.kind !== "booking" || o.day !== null, "work_day_missing"); if (o.amount) need(decimals(o.currency) >= 0, "work_currency_missing"); else { o.amount = null; o.currency = ""; } if (o.day === null) o.time = null; return o;
}
