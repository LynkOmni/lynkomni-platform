/** LynkAcc's reports a business asks for every month (claude/lynkomni-options-lynkacc.md piece 2), without a screen: money really received
 *  and paid (cash basis), periods side by side, a report a person puts together, key figures, everything about one customer or supplier, and
 *  the year's total for each supplier. Reads LiveBooks and writes nothing; whole minor units only; a figure that cannot be worked out is null. */
import type { LiveBooks, Posted } from "./acclive.js";
import { statements } from "./books.js";
import type { OwnReport } from "./glreport.js";

export type AkSide = "customers" | "suppliers";
export type AkBasis = "books" | "cash";
const akDay = (d: string): number => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86400000), akIso = (n: number): string => new Date(n * 86400000).toISOString().slice(0, 10);
/** n / d rounded half away from zero, in whole numbers. */
export const akDiv = (n: number, d: number): number => { if (!d) return 0; const neg = (n < 0) !== (d < 0), a = BigInt(Math.abs(n)), b = BigInt(Math.abs(d)), q = Number((a * 2n + b) / (b * 2n)); return neg ? -q || 0 : q; };
const akPart = (x: number, n: number, d: number): number => { const neg = (x < 0) !== (n < 0), q = Number((BigInt(Math.abs(x)) * BigInt(Math.abs(n)) * 2n + BigInt(d)) / (BigInt(d) * 2n)); return neg ? -q || 0 : q; };
const akAcct = (s: AkSide): string => (s === "customers" ? "1100" : "2000");
const akTax: readonly string[] = ["2100", "1400", "2110", "1410"];

export interface AkSettle { entry: string; party: string; date: string; amount: number; by: string; from: string }
/** What settled what, in the order it happened: the invoices a payment names first, then the oldest that was already there; money that came
 *  before its invoice settles it on the invoice's day. A pair of an entry and its reversal settles nothing. */
export function akSettlements(B: LiveBooks, side: AkSide): AkSettle[] {
  const acct = akAcct(side), sign = side === "customers" ? 1 : -1, base = (a: string): string => B.own.find((o) => o.code === a)?.parent ?? a, out: AkSettle[] = [];
  interface It { key: string; entry: string; party: string; date: string; due: string; open: number }
  interface Cr { entry: string; party: string; date: string; left: number; alloc: { item: string; amount: number }[] }
  const items: It[] = [], pool: Cr[] = [], later = new Map<string, { c: Cr; amount: number }[]>();
  const settle = (it: It, c: Cr, max: number, date: string): void => { const n = Math.min(max, it.open, c.left); if (n <= 0) return; it.open -= n; c.left -= n; out.push({ entry: it.entry, party: it.party, date, amount: n, by: c.entry, from: it.date }); };
  for (const e of [...B.entries].filter((x) => B.inLedger(x) && !x.reversedBy && !x.reverses).sort((a, b) => (a.date === b.date ? a.no - b.no : a.date < b.date ? -1 : 1))) {
    let credit = 0; const fresh: It[] = [];
    e.lines.forEach(([a, d, c], i) => { const who = e.lp?.[i] || e.party; if (!who || base(a) !== acct) return; const v = sign * (d - c); if (v > 0) fresh.push({ key: `${e.id}#${i}`, entry: e.id, party: who, date: e.date, due: e.inv?.[i]?.due || e.due || e.date, open: v }); else credit -= v; });
    for (const it of fresh) { items.push(it); for (const w of later.get(it.key) ?? []) settle(it, w.c, w.amount, it.date); for (const c of pool) if (c.party === it.party) settle(it, c, c.left, it.date); }
    if (credit > 0) {
      const c: Cr = { entry: e.id, party: e.lp?.find(Boolean) || e.party, date: e.date, left: credit, alloc: e.alloc ?? [] };
      for (const x of c.alloc) { const it = items.find((y) => y.key === x.item); if (it) { if (it.party === c.party) settle(it, c, x.amount, e.date); } else later.set(x.item, [...(later.get(x.item) ?? []), { c, amount: x.amount }]); }
      for (const it of items.filter((y) => y.party === c.party && y.open > 0).sort((p, q) => p.due.localeCompare(q.due) || p.date.localeCompare(q.date))) settle(it, c, c.left, e.date);
      if (c.left > 0) pool.push(c);
    }
  }
  return out;
}

export interface AkMove { date: string; code: string; amount: number; side: AkSide | "" }
const akIncomeCost = (B: LiveBooks) => { const ch = B.chart(); return { ch, pl: (c: string): boolean => ch[c]?.type === "income" || ch[c]?.type === "expense", value: (c: string, d: number, k: number): number => (ch[c]?.type === "income" ? k - d : d - k) }; };
/** Income and costs counted when the money moved. Only what customers and suppliers owe is turned round: an invoice or a bill counts bit by
 *  bit as it is paid, and adds up exactly once it is paid in full. Everything else stays on its own day. */
export function akCashMoves(B: LiveBooks): { moves: AkMove[]; held: { date: string; side: AkSide; amount: number }[] } {
  const { ch, pl, value } = akIncomeCost(B), held: { date: string; side: AkSide; amount: number }[] = [], plus = (c: string): number => (ch[c]?.type === "income" ? 1 : -1), base = (a: string): string => B.own.find((o) => o.code === a)?.parent ?? a, out: AkMove[] = [], paid = new Map<string, { date: string; amount: number }[]>();
  for (const s of ["customers", "suppliers"] as const) for (const x of akSettlements(B, s)) for (const id of [x.entry, x.by]) { const k = `${s}:${id}`; paid.set(k, [...(paid.get(k) ?? []), { date: x.date, amount: x.amount }]); }
  for (const e of B.entries) {
    if (!B.inLedger(e) || e.kind === "adj_year_end" || !e.lines.some(([a]) => pl(a))) continue;
    const net = (acct: string): number => e.lines.reduce((s, [a, d, c]) => (base(a) === acct ? s + d - c : s), 0), cust = net("1100"), sup = net("2000"), side: AkSide | "" = cust ? "customers" : sup ? "suppliers" : "", ctl = cust || sup;
    if (side && (e.reversedBy || e.reverses)) { held.push({ date: e.date, side, amount: e.lines.reduce((s, [a, d, c]) => (pl(a) ? s + c - d : s), 0) }); continue; }
    const other = e.lines.reduce((s, [a, d, c]) => (pl(a) || akTax.includes(base(a)) ? s + Math.max(0, ctl > 0 ? c - d : d - c) : s), 0);
    for (const [a, d, c] of e.lines) {
      if (!pl(a)) continue; const v = value(a, d, c), wait = !!side && (ctl > 0 ? c > d : d > c); if (!wait) { out.push({ date: e.date, code: a, amount: v, side: "" }); continue; }
      const T = Math.abs(ctl), back = akPart(v, Math.min(T, other), other); if (v - back) out.push({ date: e.date, code: a, amount: v - back, side: "" }); held.push({ date: e.date, side: side as AkSide, amount: plus(a) * back });
      let got = 0, was = 0; for (const p of (paid.get(`${side}:${e.id}`) ?? []).sort((x, y) => x.date.localeCompare(y.date))) { got += p.amount; const now = akPart(back, Math.min(got, T), T); if (now !== was) out.push({ date: p.date < e.date ? e.date : p.date, code: a, amount: now - was, side }); was = now; }
    }
  }
  return { moves: out, held };
}

export interface AkPeriod { from: string; to: string }
/** The last n periods of one, three or twelve months, ending with the one that holds the day. */
export function akPeriods(day: string, step: number, n: number): AkPeriod[] {
  const m = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1, last = m - (m % step) + step, iso = (x: number): string => `${String(Math.floor(x / 12)).padStart(4, "0")}-${String((x % 12) + 1).padStart(2, "0")}-01`;
  return Array.from({ length: n }, (_, i) => { const s = last - step * (n - i); return { from: iso(s), to: akIso(akDay(iso(s + step)) - 1) }; });
}
export interface AkRow { code: string; type: string; vals: number[]; total: number }
export interface AkTable { periods: AkPeriod[]; rows: AkRow[]; income: number[]; cost: number[]; profit: number[]; wait: { customers: number[]; suppliers: number[] }; assets: number[]; owes: number[]; equity: number[] }
type AkGet = (code: string, p: AkPeriod) => number;
/** One reader for every report here: what an account did in a period (income, costs) or stood at on its last day (all others). */
function akReader(B: LiveBooks, basis: AkBasis): { get: AkGet; wait: (s: AkSide, from: string, to: string) => number; codes: string[] } {
  const { ch, pl, value } = akIncomeCost(B), day = new Map<string, { date: string; amount: number }[]>(), put = (c: string, date: string, amount: number): void => { const L = day.get(c); if (L) L.push({ date, amount }); else day.set(c, [{ date, amount }]); };
  const cash = basis === "cash" ? akCashMoves(B) : { moves: [], held: [] }, booked: { date: string; side: AkSide; amount: number }[] = [...cash.held];
  for (const e of B.entries) { if (!B.inLedger(e)) continue; const close = e.kind === "adj_year_end"; for (const [a, d, c] of e.lines) { if (pl(a)) { if (basis === "books" && !close) put(a, e.date, value(a, d, c)); } else put(a, e.date, ch[a]?.type === "asset" ? d - c : c - d); } }
  for (const m of cash.moves) { put(m.code, m.date, m.amount); if (m.side) booked.push({ date: m.date, side: m.side, amount: ch[m.code]?.type === "income" ? -m.amount : m.amount }); }
  return { codes: [...day.keys()].sort(), wait: (s, from, to) => booked.reduce((x, m) => (m.side === s && m.date >= from && m.date <= to ? x + m.amount : x), 0), get: (code, p) => (day.get(code) ?? []).reduce((s, m) => (m.date <= p.to && (!pl(code) || m.date >= p.from) ? s + m.amount : s), 0) };
}
/** Income and costs, or what the business owns and owes, for several periods beside each other. */
export function akTable(B: LiveBooks, o: { kind: "profit" | "balance"; basis: AkBasis; periods: AkPeriod[] }): AkTable {
  const R = akReader(B, o.basis), ch = B.chart(), P = o.periods, want = o.kind === "profit" ? ["income", "expense"] : ["asset", "liability", "equity"], sum = (L: AkRow[], t: string): number[] => P.map((_, i) => L.filter((x) => x.type === t).reduce((s, x) => s + x.vals[i]!, 0));
  const wait = { customers: P.map((p) => R.wait("customers", o.kind === "profit" ? p.from : "", p.to)), suppliers: P.map((p) => R.wait("suppliers", o.kind === "profit" ? p.from : "", p.to)) };
  const vals = (c: string): number[] => P.map((p, i) => R.get(c, p) - (o.basis === "cash" && c === "1100" ? wait.customers[i]! : 0) + (o.basis === "cash" && c === "2000" ? wait.suppliers[i]! : 0));
  const rows = R.codes.filter((c) => want.includes(ch[c]?.type ?? "")).map((c) => { const v = vals(c); return { code: c, type: ch[c]!.type, vals: v, total: o.kind === "profit" ? v.reduce((s, x) => s + x, 0) : v[v.length - 1] ?? 0 }; }).filter((x) => x.vals.some(Boolean));
  const all = R.codes.filter((c) => ch[c]?.type === "income" || ch[c]?.type === "expense"), profit = P.map((p) => all.reduce((s, c) => s + (ch[c]!.type === "income" ? 1 : -1) * R.get(c, o.kind === "profit" ? p : { from: "", to: p.to }), 0));
  return { periods: P, rows, income: sum(rows, "income"), cost: sum(rows, "expense"), profit, wait, assets: sum(rows, "asset"), owes: sum(rows, "liability"), equity: sum(rows, "equity") };
}

/** A person's own report: lines of accounts, sums, and one line as a share of another. */
export function akOwn(B: LiveBooks, r: OwnReport, day: string): { periods: AkPeriod[]; rows: { label: string; kind: OwnReport["rows"][number]["kind"]; vals: (number | null)[] }[] } {
  const P = akPeriods(day, r.step, r.n), R = akReader(B, r.basis), ch = B.chart(), plus = (t: string): number => (t === "income" || t === "asset" ? 1 : -1), signed: number[][] = [], out: { label: string; kind: OwnReport["rows"][number]["kind"]; vals: (number | null)[] }[] = [];
  r.rows.forEach((x) => {
    const zero = P.map(() => 0);
    if (x.kind === "head") { signed.push(zero); out.push({ label: x.label, kind: x.kind, vals: P.map(() => null) }); return; }
    if (x.kind === "accounts") { const v = P.map((p) => (x.codes ?? []).reduce((s, c) => s + plus(ch[c]?.type ?? "") * R.get(c, p), 0)), flip = (x.codes ?? []).length > 0 && (x.codes ?? []).every((c) => plus(ch[c]?.type ?? "") < 0); signed.push(v); out.push({ label: x.label, kind: x.kind, vals: flip ? v.map((n) => -n || 0) : v }); return; }
    if (x.kind === "share") { const a = signed[x.a ?? -1], b = signed[x.b ?? -1]; signed.push(zero); out.push({ label: x.label, kind: x.kind, vals: P.map((_, i) => (a && b && b[i] ? akDiv(Math.abs(a[i]!) * 10000 * ((a[i]! < 0) === (b[i]! < 0) || r.rows[x.a!]!.kind === "accounts" ? 1 : -1), Math.abs(b[i]!)) : null)) }); return; }
    let from = 0; if (x.kind === "sum") for (let i = out.length - 1; i >= 0; i--) if (out[i]!.kind === "head" || out[i]!.kind === "sum") { from = i + 1; break; }
    const v = P.map((_, i) => signed.reduce((s, L, k) => (k >= from && r.rows[k]!.kind === "accounts" ? s + L[i]! : s), 0)); signed.push(v); const all = r.rows.slice(from, signed.length - 1).filter((y) => y.kind === "accounts"), flip = x.kind === "sum" && all.length > 0 && all.every((y) => (y.codes ?? []).every((c) => plus(ch[c]?.type ?? "") < 0)); out.push({ label: x.label, kind: x.kind, vals: flip ? v.map((n) => -n || 0) : v });
  });
  return { periods: P, rows: out };
}

export interface AkFigure { id: string; unit: "bp" | "days" | "months10" | "x100" | "money"; value: number | null; parts: { word: string; amount: number }[]; page: string }
/** The key figures of a period, each with the amounts it is worked out from. Nothing here says good or bad: that is for the person's own aim. */
export function akFigures(B: LiveBooks, p: AkPeriod): AkFigure[] {
  const ch = B.chart(), days = akDay(p.to) - akDay(p.from) + 1, months = Math.max(1, Math.round(days / 30.4)), flow = (from: string, to: string) => { const tb: Record<string, number> = {}; for (const e of B.entries) if (B.inLedger(e) && e.kind !== "adj_year_end" && e.date >= from && e.date <= to) for (const [a, d, c] of e.lines) { const t = ch[a], deb = (t?.type === "asset" || t?.type === "expense") !== !!t?.contra; tb[a] = (tb[a] ?? 0) + (deb ? d - c : c - d); } return statements(ch, tb); };
  const F = flow(p.from, p.to), last = flow(akYearBack(p.from), akYearBack(p.to)), at = statements(ch, B.rawTb(p.to)), open = (s: AkSide): number => B.openItems(s, p.to).items.reduce((x, i) => x + i.open, 0), owedIn = open("customers"), owedOut = open("suppliers");
  const own = (a: string): string => B.own.find((o) => o.code === a)?.parent ?? a, side = (acct: string, deb: boolean): number => B.entries.filter((e) => B.inLedger(e) && !e.reversedBy && !e.reverses && e.date >= p.from && e.date <= p.to).reduce((s, e) => s + e.lines.reduce((x, [a, d, c]) => (own(a) === acct ? x + (deb ? d : c) : x), 0), 0), sold = side("1100", true), bought = side("2000", false);
  const stock = B.rawTb(p.to), stockNow = Object.entries(stock).reduce((s, [a, v]) => (own(a) === "1200" ? s + v : s), 0), cashThen = statements(ch, B.rawTb(akIso(akDay(p.from) - 1))).cash, spent = cashThen - at.cash;
  const by = new Map<string, number>(); for (const e of B.entries) if (B.inLedger(e) && e.date >= p.from && e.date <= p.to && e.party && e.lines.some(([a]) => own(a) === "1100")) by.set(e.party, (by.get(e.party) ?? 0) + e.lines.reduce((s, [a, d, c]) => (ch[a]?.type === "income" ? s + c - d : s), 0)); const big = Math.max(0, ...by.values());
  const n = (id: string, unit: AkFigure["unit"], value: number | null, page: string, ...parts: [string, number][]): AkFigure => ({ id, unit, value, page, parts: parts.map(([word, amount]) => ({ word, amount })) });
  return [
    n("gross", "bp", F.income ? akDiv(F.gross * 10000, F.income) : null, "acc_months", ["ak_p_gross", F.gross], ["ak_p_income", F.income]),
    n("profit", "bp", F.income ? akDiv(F.profit * 10000, F.income) : null, "acc_months", ["ak_p_profit", F.profit], ["ak_p_income", F.income]),
    n("growth", "bp", last.income > 0 ? akDiv((F.income - last.income) * 10000, last.income) : null, "acc_months", ["ak_p_income", F.income], ["ak_p_income_last", last.income]),
    n("current", "x100", at.current_liabilities > 0 ? akDiv((at.cash + at.current_assets) * 100, at.current_liabilities) : null, "acc_months", ["ak_p_soon_in", at.cash + at.current_assets], ["ak_p_soon_out", at.current_liabilities]),
    n("quick", "x100", at.current_liabilities > 0 ? akDiv((at.cash + owedIn) * 100, at.current_liabilities) : null, "acc_months", ["ak_p_cash", at.cash], ["ak_p_owed_in", owedIn], ["ak_p_soon_out", at.current_liabilities]),
    n("days_in", "days", sold ? akDiv(owedIn * days, sold) : null, "acc_receivables", ["ak_p_owed_in", owedIn], ["ak_p_sold_later", sold]),
    n("days_out", "days", bought ? akDiv(owedOut * days, bought) : null, "acc_bills", ["ak_p_owed_out", owedOut], ["ak_p_bought_later", bought]),
    n("days_stock", "days", F.cost_of_sales > 0 && stockNow > 0 ? akDiv(stockNow * days, F.cost_of_sales) : null, "st_value", ["ak_p_stock", stockNow], ["ak_p_cost_sales", F.cost_of_sales]),
    n("runway", "months10", spent > 0 && at.cash > 0 ? akDiv(at.cash * 10 * months, spent) : null, "acc_cash_forecast", ["ak_p_cash", at.cash], spent > 0 ? ["ak_p_spent", spent] : ["ak_p_up", -spent || 0]),
    n("debt", "bp", at.assets > 0 ? akDiv(at.liabilities * 10000, at.assets) : null, "acc_months", ["ak_owes", at.liabilities], ["of_assets", at.assets]),
    n("biggest", "bp", F.income > 0 && big > 0 ? akDiv(big * 10000, F.income) : null, "acc_party", ["ak_p_biggest", big], ["ak_p_income", F.income]),
  ];
}
const akYearBack = (d: string): string => { const t = `${String(Number(d.slice(0, 4)) - 1).padStart(4, "0")}${d.slice(4)}`; return d.slice(5) === "02-29" ? `${t.slice(0, 5)}02-28` : t; };

export interface AkParty { party: string; side: AkSide; open: ReturnType<LiveBooks["openItems"]>["items"]; owed: number; late: number; early: number; years: { year: string; net: number; tax: number; settled: number }[]; moves: { id: string; no: number; date: string; kind: string; ref: string; amount: number; balance: number }[]; days: number | null; accounts: { code: string; amount: number }[]; other: number }
/** Everything the books hold about one customer or supplier, up to a day. */
export function akParty(B: LiveBooks, side: AkSide, party: string, today: string): AkParty {
  const acct = akAcct(side), sign = side === "customers" ? 1 : -1, ch = B.chart(), base = (a: string): string => B.own.find((o) => o.code === a)?.parent ?? a, mine = B.entries.filter((e) => e.date <= today && B.inLedger(e) && e.lines.some(([a], i) => base(a) === acct && (e.lp?.[i] || e.party) === party)).sort((a, b) => (a.date === b.date ? a.no - b.no : a.date < b.date ? -1 : 1));
  const net = (e: Posted, a2: string, p: string): number => e.lines.reduce((s, [a, d, c], i) => (base(a) === a2 && (e.lp?.[i] || e.party) === p ? s + d - c : s), 0), only = (e: Posted): boolean => new Set(e.lines.map(([a], i) => (base(a) === acct ? e.lp?.[i] || e.party : "")).filter(Boolean)).size === 1;
  let run = 0; const moves = mine.map((e) => { const n = sign * net(e, acct, party); run += n; return { id: e.id, no: e.no, date: e.date, kind: e.kind, ref: e.ref, amount: n, balance: run }; });
  const years = new Map<string, { year: string; net: number; tax: number; settled: number }>(), acc = new Map<string, number>();
  for (const e of mine) { const y = years.get(e.date.slice(0, 4)) ?? { year: e.date.slice(0, 4), net: 0, tax: 0, settled: 0 }; years.set(y.year, y); if (only(e)) for (const [a, d, c] of e.lines) { const v = sign * (c - d); if (akTax.includes(base(a))) y.tax += v; else if (["income", "expense"].includes(ch[a]?.type ?? "") || (side === "suppliers" && !["1000", "1010", "1020", "1030", "2000"].includes(base(a)) && ch[a]?.group !== "cash" && ch[a]?.type === "asset")) { y.net += v; acc.set(a, (acc.get(a) ?? 0) + v); } } y.settled += akPaid(B, e, side, party).total; }
  const S = akSettlements(B, side).filter((x) => x.party === party && x.date <= today && akPaid(B, B.entries.find((e) => e.id === x.by)!, side, party).total > 0), w = S.reduce((s, x) => s + x.amount, 0), o = B.openItems(side, today, party);
  return { party, side, open: o.items, owed: o.items.reduce((s, i) => s + i.open, 0), late: o.items.reduce((s, i) => (i.late > 0 ? s + i.open : s), 0), early: o.onAccount[party] ?? 0, years: [...years.values()].reverse(), moves, days: w ? akDiv(S.reduce((s, x) => s + x.amount * (akDay(x.date) - akDay(x.from)), 0), w) : null,
    accounts: [...acc].map(([code, amount]) => ({ code, amount })).filter((x) => x.amount).sort((a, b) => b.amount - a.amount), other: B.openItems(side === "customers" ? "suppliers" : "customers", today, party).items.reduce((s, i) => s + i.open, 0) };
}
/** Everybody who stands on the customers' or the suppliers' account, by name. */
export function akParties(B: LiveBooks, side: AkSide): string[] { const acct = akAcct(side), s = new Set<string>(); for (const e of B.entries) e.lines.forEach(([a], i) => { if ((B.own.find((o) => o.code === a)?.parent ?? a) === acct) { const w = e.lp?.[i] || e.party; if (w) s.add(w); } }); return [...s].sort((a, b) => a.localeCompare(b)); }

export type AkWay = "cash" | "bank" | "mobile" | "electronic";
/** Money that really went from (or came to) the business in one entry for one name, and by which way. */
function akPaid(B: LiveBooks, e: Posted, side: AkSide, party: string): { total: number; way: AkWay | null } {
  const ch = B.chart(), acct = akAcct(side), base = (a: string): string => B.own.find((o) => o.code === a)?.parent ?? a, sign = side === "customers" ? 1 : -1; if (e.reversedBy || e.reverses) return { total: 0, way: null };
  const cash = e.lines.filter(([a, d, c]) => ch[a]?.group === "cash" && sign * (d - c) > 0), money = cash.reduce((s, [, d, c]) => s + Math.abs(d - c), 0), on = e.lines.reduce((s, [a, d, c], i) => (base(a) === acct && (e.lp?.[i] || e.party) === party ? s - sign * (d - c) : s), 0), all = e.lines.reduce((s, [a, d, c]) => (base(a) === acct ? s - sign * (d - c) : s), 0);
  if (!money || on <= 0 || all <= 0) return { total: 0, way: null }; const top = [...cash].sort((x, y) => Math.abs(y[1] - y[2]) - Math.abs(x[1] - x[2]))[0]![0], code = base(top);
  return { total: akPart(Math.min(money, all), on, all), way: code === "1000" ? "cash" : code === "1030" ? "mobile" : code === "1010" ? "electronic" : "bank" };
}
export interface AkYear { party: string; net: number; tax: number; notes: number; paid: number; ways: Record<AkWay, number>; owed: number; over: boolean; out: boolean }
/** The year's total for each supplier. The limit is the business's own (what the tax office asks differs by country and is never guessed). */
export function akYear(B: LiveBooks, from: string, to: string, limit: number | null, out: readonly string[], count: "paid" | "billed"): AkYear[] {
  const base = (a: string): string => B.own.find((o) => o.code === a)?.parent ?? a, m = new Map<string, AkYear>(), open = new Map<string, number>(); for (const i of B.openItems("suppliers", to).items) open.set(i.party, (open.get(i.party) ?? 0) + i.open);
  for (const e of B.entries) {
    if (e.date < from || e.date > to || !B.inLedger(e) || e.kind === "opening") continue; const L = new Map<string, number>(); e.lines.forEach(([a, d, c], i) => { if (base(a) === "2000") { const w = e.lp?.[i] || e.party; if (w) L.set(w, (L.get(w) ?? 0) + c - d); } }); if (!L.size) continue;
    const tax = e.lines.reduce((s, [a, d, c]) => (akTax.includes(base(a)) ? s + d - c : s), 0), all = [...L.values()].reduce((s, v) => s + v, 0);
    for (const [party, v] of L) { const y = m.get(party) ?? { party, net: 0, tax: 0, notes: 0, paid: 0, ways: { cash: 0, bank: 0, mobile: 0, electronic: 0 }, owed: 0, over: false, out: false }; m.set(party, y); const p = akPaid(B, e, "suppliers", party); if (p.way) { y.paid += p.total; y.ways[p.way] += p.total; continue; } if (["prepay_used", "retention_held"].includes(e.kind)) continue; const t = all ? akPart(tax, Math.abs(v), Math.abs(all)) : 0; if (v > 0) { y.net += v - t; y.tax += t; } else y.notes += -v; }
  }
  return [...m.values()].map((y) => ({ ...y, owed: open.get(y.party) ?? 0, over: limit !== null && (count === "paid" ? y.paid : y.net + y.tax - y.notes) >= limit, out: out.includes(y.party) })).sort((a, b) => b.paid - a.paid || a.party.localeCompare(b.party));
}
