/** What a seller sets on a payment link and what a buyer tells the shop (LynkCart options, piece 1): the port of core/checkout_link.py on
 *  catalog/checkout.v1.json setup; contract/vectors/checkout.v1.json (link_*) proves both agree. Whole minor units only. */
import { CHECKOUT } from "./checkout.generated.js";
import { caOff } from "./cart.js";
import type { CaPromo } from "./cart.js";
import { ckLinkDays, ckWhole } from "./checkout.js";
import { EMAIL_DOMAINS } from "./phone.generated.js";
import { emailCheck } from "./emailfield.js";

const CL = CHECKOUT.setup, CLQ = CL.questions, clT = (x: unknown): string => String(x ?? "").trim(), CL_BIG = 1e15;
const clInt = (n: unknown, least: number, most: number): n is number => ckWhole(n, least) && n <= most;
export type ClAsk = (typeof CL.asks)[number]; export type ClWay = (typeof CL.ask_ways)[number]; export type ClButton = (typeof CL.button_words)[number];
export interface ClGood { ref: string; name: string; price: number; least: number; most: number; /** set by hand in other currencies */ prices?: Readonly<Record<string, number>> }
export interface ClQuestion { text: string; kind: string; must?: boolean; choices?: readonly string[] }
export interface ClSetup { times?: number | null; days?: number | null; goods?: readonly ClGood[]; least?: number | null; most?: number | null; first?: number | null; asks?: Partial<Record<string, string>>; questions?: readonly ClQuestion[]; agree?: boolean; after?: string; closed?: string; page?: string; button?: ClButton | null; receive?: readonly ClReceive[]; ways?: readonly string[]; code?: string; bill?: boolean; prices?: Readonly<Record<string, number>> }
export interface ClReceive { name: string; kind: string; fee: number; first: number; last: number }
export interface ClAnswers { email?: string; name?: string; company?: string; tax?: string; phone?: string; phone_ok?: boolean; address?: string; country?: string; answers?: readonly string[]; agreed?: boolean }
export type ClProblem = [string, string];

/** Digits of any script as plain ones: a number typed on any keyboard is read the same way. */
export const clDigits = (text: string): string => text.replace(/\p{Nd}/gu, (c) => { const cp = c.codePointAt(0)!; let z = cp; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && cp - z < 9) z -= 1; return String(cp - z); });
const clLuhn = (d: string): boolean => [...d].reverse().reduce((s, c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); return s + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
/** A card number is in it: it is never taken as an answer. */
export const clPrivate = (text: unknown): boolean => (clDigits(clT(text)).match(/(?<![0-9])[0-9](?:[ -]?[0-9]){12,18}(?![0-9])/g) ?? []).some((x) => clLuhn(x.replace(/[^0-9]/g, "")));

export function clGoodsProblem(goods: readonly ClGood[]): string | null {
  if (!goods.length) return "empty"; if (goods.length > CL.most_goods || new Set(goods.map((g) => g.ref)).size !== goods.length) return "many";
  for (const g of goods) { if (!clInt(g.price, 1, CL_BIG)) return "price"; if (!clInt(g.least, 0, CL.most_of_one) || !clInt(g.most, 1, CL.most_of_one) || g.least > g.most) return "number"; }
  return null;
}
/** The seller's own page after paying: a plain https address on a named host, or null. */
export function clPage(text: unknown): string | null {
  const t = clT(text), m = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::443)?(\/[^\s<>"'\\]*)?$/i.exec(t); return m && t.length <= 500 && !/^[\d.]+$/.test(m[1]!) ? t : null;
}
export function clSetupProblems(kind: string, x: ClSetup): ClProblem[] {
  const out: ClProblem[] = [], many = (CHECKOUT.kinds as Record<string, { payers: string }>)[kind]!.payers === "many", n0 = (v: unknown): boolean => v !== null && v !== undefined;
  if (n0(x.times) && !(many && clInt(x.times, 1, CL.most_times))) out.push(["times", "number"]);
  if (n0(x.days) && ckLinkDays(x.days) === null) out.push(["days", "number"]);
  if (kind === "sale") { const bad = clGoodsProblem(x.goods ?? []); if (bad) out.push(["goods", bad]); }
  if (kind === "donation") {
    for (const k of ["least", "most", "first"] as const) if (n0(x[k]) && !clInt(x[k], 1, CL_BIG)) out.push([k, "amount"]);
    if (!out.length && n0(x.least) && n0(x.most) && x.least! > x.most!) out.push(["most", "below"]);
    if (!out.length && n0(x.first) && ((n0(x.least) && x.first! < x.least!) || (n0(x.most) && x.first! > x.most!))) out.push(["first", "outside"]);
  }
  for (const [k, way] of Object.entries(x.asks ?? {})) if (!(CL.asks as readonly string[]).includes(k) || !(CL.ask_ways as readonly string[]).includes(way ?? "")) out.push([`ask:${k}`, "kind"]);
  const qs = x.questions ?? []; if (qs.length > CLQ.most) out.push(["questions", "many"]);
  qs.forEach((q, n) => {
    const at = `q:${n}`; if (!(CLQ.kinds as readonly string[]).includes(q.kind)) out.push([at, "kind"]); else if (!clT(q.text)) out.push([at, "empty"]); else if ([...clT(q.text)].length > CLQ.longest) out.push([at, "long"]);
    else if (q.kind === "choice") { const c = (q.choices ?? []).map(clT).filter(Boolean); if (c.length < CLQ.fewest_choices || c.length > CLQ.most_choices || new Set(c).size !== c.length || c.some((v) => [...v].length > CLQ.longest_choice)) out.push([at, "choices"]); }
  });
  for (const k of ["after", "closed"] as const) if ([...clT(x[k])].length > CL.longest[k]) out.push([k, "long"]);
  if (clT(x.page) && !clPage(x.page)) out.push(["page", "address"]);
  out.push(...clPriceProblems(kind, x)); out.push(...clReceiveProblems(kind, x.receive ?? []));
  if (n0(x.button) && !(CL.button_words as readonly string[]).includes(x.button!)) out.push(["button", "kind"]);
  return out;
}
export function clReceiveProblems(kind: string, rows: readonly ClReceive[]): ClProblem[] {
  const R = CL.receive; if (!rows.length) return []; if (kind !== "sale") return [["receive", "kind"]];
  const out: ClProblem[] = rows.length > R.most || new Set(rows.map((r) => clT(r.name))).size !== rows.length ? [["receive", "many"]] : [];
  rows.forEach((r, n) => { const at = `r:${n}`; if (!(R.kinds as readonly string[]).includes(r.kind)) out.push([at, "kind"]); else if (!clT(r.name) || [...clT(r.name)].length > R.longest_name) out.push([at, "name"]); else if (!clInt(r.fee, 0, CL_BIG)) out.push([at, "fee"]); else if (!clInt(r.first, 0, R.longest_days) || !clInt(r.last, r.first, R.longest_days)) out.push([at, "days"]); });
  return out;
}
export interface ClOrder { goods: number; discount: number; delivery: number; total: number; lines: ClTotal["lines"] }
/** The goods, less what a code takes off them, and then the way to receive them. */
/** Prices set by hand in other currencies, on a payment request or on every item of a link. */
export function clPriceProblems(kind: string, x: ClSetup): ClProblem[] {
  const sets = kind === "sale" ? (x.goods ?? []).map((g) => g.prices ?? {}) : [x.prices ?? {}], names = (s: Readonly<Record<string, number>>): string => Object.keys(s).sort().join();
  if (kind !== "sale" && kind !== "pay_link" && names(sets[0]!)) return [["prices", "kind"]];
  if (sets.some((s) => Object.entries(s).some(([c, v]) => !/^[A-Z]{3}$/.test(c) || !clInt(v, 1, 10 ** 15)))) return [["prices", "amount"]];
  if (sets.some((s) => names(s) !== names(sets[0]!))) return [["prices", "every_item"]]; return sets.length && Object.keys(sets[0]!).length > CL.own_prices.most ? [["prices", "many"]] : [];
}
/** The seller's own price in the buyer's currency for exactly this, or null: then the dated rate is used, never a guess. */
export function clHandPrice(kind: string, x: ClSetup, currency: string, total: number | null = null, paid = 0, amount: number | null = null, picked: Readonly<Record<string, number>> | null = null, promo: CaPromo | null = null, receive: Pick<ClReceive, "fee"> | null = null): number | null {
  if (kind === "pay_link") return total !== null && !paid && amount === total ? (x.prices ?? {})[currency] ?? null : null;
  if (kind !== "sale" || receive?.fee || (promo && !promo.off_bp)) return null; const goods = x.goods ?? [], s = clSaleTotal(goods, picked ?? {}); if (!s) return null;
  let all = 0; for (const l of s.lines) { const p = goods.find((g) => g.ref === l.ref)?.prices?.[currency]; if (p === undefined) return null; all += p * l.n; } return all - caOff(all, promo);
}
export function clOrderTotal(goods: readonly ClGood[], picked: Readonly<Record<string, number>>, promo: CaPromo | null = null, receive: Pick<ClReceive, "fee"> | null = null): ClOrder | null {
  const s = clSaleTotal(goods, picked); if (!s) return null; const discount = caOff(s.total, promo), delivery = receive?.fee ?? 0; return { goods: s.total, discount, delivery, total: s.total - discount + delivery, lines: s.lines };
}
export const clChangeProblems = (_kind: string, oldAmount: number | null, amount: number | null, paid: boolean, used: number, times: number | null): ClProblem[] => [...(amount !== oldAmount && paid ? [["amount", "paid_already"] as ClProblem] : []), ...(times !== null && times < used ? [["times", "below_used"] as ClProblem] : [])];
export const clMayRestart = (state: string): boolean => state === "stopped" || state === "ended";
/** A name for one more copy of the link: only the seller sees it. */
export function clCopyProblem(name: string, held: readonly string[]): "empty" | "long" | "same" | "many" | null {
  const n = clT(name); if (!n) return "empty"; if ([...n].length > CL.copies.longest) return "long"; if (held.some((h) => clT(h).toLowerCase() === n.toLowerCase())) return "same"; return held.length >= CL.copies.most ? "many" : null;
}
export const clRemindDue = (askedAt: number, told: boolean, now: number): boolean => !told && now - askedAt >= CL.remind.after_hours * 3600;
export interface ClPolicies { terms?: string; returns?: string; reach?: string }
export const clPoliciesProblems = (p: ClPolicies): ClProblem[] => (["terms", "returns", "reach"] as const).filter((k) => [...clT(p[k])].length > CL.longest[k]).map((k): ClProblem => [k, "long"]);
export const clButton = (kind: string, x: ClSetup): ClButton => x.button ?? (CL.buttons as Record<string, ClButton>)[kind]!;
/** Paid as often as the seller allowed; one that waits for the provider holds its place. */
export const clFull = (times: number | null | undefined, paid: number, waiting: number): boolean => times !== null && times !== undefined && paid + waiting >= times;
export interface ClTotal { total: number; lines: { ref: string; n: number; amount: number }[] }
export function clSaleTotal(goods: readonly ClGood[], picked: Readonly<Record<string, number>>): ClTotal | null {
  if (Object.keys(picked).some((r) => !goods.some((g) => g.ref === r))) return null; const lines: ClTotal["lines"] = [];
  for (const g of goods) { const n = picked[g.ref] ?? 0; if (!clInt(n, g.least, g.most)) return null; if (n) lines.push({ ref: g.ref, n, amount: n * g.price }); }
  const total = lines.reduce((a, x) => a + x.amount, 0); return total ? { total, lines } : null;
}
/** The least of each, and one when there is only one kind of item: never more than the buyer must take. */
export const clFirst = (goods: readonly ClGood[]): Record<string, number> => Object.fromEntries(goods.map((g) => [g.ref, Math.max(g.least, goods.length === 1 ? 1 : 0)]));
export const clRange = (amount: number, least?: number | null, most?: number | null): "too_little" | "too_much" | null => (least !== null && least !== undefined && amount < least ? "too_little" : most !== null && most !== undefined && amount > most ? "too_much" : null);
/** What this buyer is asked: whoever picks the order up is never asked for a delivery address. */
export const clAsked = (x: ClSetup, receive: string): ClSetup => ((x.receive ?? []).find((r) => r.name === receive)?.kind === "pickup" ? { ...x, asks: { ...(x.asks ?? {}), address: "off" } } : x);
export function clAnswerProblems(x: ClSetup, a: ClAnswers, terms = false, countries: readonly string[] | null = null): ClProblem[] {
  const out: ClProblem[] = [], asks = x.asks ?? {}, len = (v: string): number => [...v].length;
  for (const k of CL.asks) {
    const way = asks[k] ?? "off"; if (way === "off") continue; const v = clT(a[k]);
    if (!v) { if (way === "must") out.push([k, "missing"]); } else if (k === "email") { if (emailCheck(EMAIL_DOMAINS, v).state !== "ok") out.push([k, "format"]); } else if (k === "phone") { if (!a.phone_ok) out.push([k, "format"]); }
    else if (len(v) > CL.longest[k]) out.push([k, "long"]); else if (clPrivate(v)) out.push([k, "private"]);
  }
  if ((asks["address"] ?? "off") !== "off" && clT(a.address) && countries !== null && !countries.includes(a.country ?? "")) out.push(["country", "not_there"]);
  if ((asks["company"] ?? "off") !== "off" && len(clT(a.tax)) > CL.longest.tax) out.push(["tax", "long"]);
  (x.questions ?? []).forEach((q, n) => {
    const at = `q:${n}`, v = clT(a.answers?.[n]); if (!v) { if (q.must) out.push([at, "missing"]); } else if (len(v) > CLQ.longest_answer) out.push([at, "long"]); else if (q.kind === "number" && !/^\d{1,15}$/.test(clDigits(v))) out.push([at, "number"]);
    else if (q.kind === "choice" && !(q.choices ?? []).map(clT).includes(v)) out.push([at, "choice"]); else if (clPrivate(v)) out.push([at, "private"]);
  });
  if (terms && x.agree && a.agreed !== true) out.push(["agree", "missing"]); return out;
}
/** Only what was asked is kept, never anything else the page holds. */
export function clKept(x: ClSetup, a: ClAnswers): Record<string, string | [string, string][]> {
  const asks = x.asks ?? {}, out: Record<string, string | [string, string][]> = {};
  for (const k of CL.asks) if ((asks[k] ?? "off") !== "off" && clT(a[k])) out[k] = clT(a[k]);
  if (out["company"] && clT(a.tax)) out["tax"] = clT(a.tax); if (out["address"] && a.country) out["country"] = a.country;
  const rows = (x.questions ?? []).map((q, n): [string, string] => [clT(q.text), clT(a.answers?.[n])]).filter((r) => r[1]); if (rows.length) out["answers"] = rows; return out;
}
export const clShareFree = (members: readonly string[], paid: readonly string[], waiting: readonly string[]): string | null => members.find((m) => !paid.includes(m) && !waiting.includes(m)) ?? null;
