/** LynkAcc's everyday tools without a screen (claude/lynkomni-options-lynkacc.md piece 1): finding entries by words, amount, day, account
 *  and who wrote them, and the list of accounts with what stands on each. Reads LiveBooks and changes nothing. */
import type { LiveBooks, Posted } from "./acclive.js";

export interface AdSearch { words: string; min: number | null; max: number | null; from: string; to: string; account: string; by: string }
export const adNone = (): AdSearch => ({ words: "", min: null, max: null, from: "", to: "", account: "", by: "" });
export const adTotal = (e: Posted): number => e.lines.reduce((s, [, d]) => s + d, 0);
/** Entries that fit everything asked, newest first. Words are looked for in the reference, the names, the number, the kind, the account
 *  names and the notes; the amount fits the whole entry or one of its lines. */
export function adFind(B: LiveBooks, q: AdSearch, say: { kind: (k: string) => string; acct: (code: string) => string }): Posted[] {
  const W = q.words.trim().toLowerCase().split(/\s+/).filter(Boolean), money = (n: number): boolean => (q.min === null || n >= q.min) && (q.max === null || n <= q.max);
  return B.entries.filter((e) => (!q.from || e.date >= q.from) && (!q.to || e.date <= q.to) && (!q.account || e.lines.some(([a]) => a === q.account)) && (!q.by || e.by === q.by || e.approvedBy === q.by)
    && ((q.min === null && q.max === null) || money(adTotal(e)) || e.lines.some(([a, d, c]) => (!q.account || a === q.account) && money(d || c)))
    && (!W.length || ((t) => W.every((w) => t.includes(w)))([e.ref, e.party, ...(e.lp ?? []), String(e.no), say.kind(e.kind), e.date, ...e.lines.map(([a]) => `${a} ${say.acct(a)}`), ...(B.notes[e.id] ?? []).map((n) => n.text)].join(" ").toLowerCase())))
    .sort((a, b) => (a.date === b.date ? b.no - a.no : a.date < b.date ? 1 : -1));
}
export interface AdAccount { code: string; own: boolean; type: string; balance: number; uses: number; last: string; closed: boolean; kept: boolean }
/** Every account that is used, own or closed; the rest of the chart only when asked for. */
export function adAccounts(B: LiveBooks, all: boolean): AdAccount[] {
  const use = new Map<string, { n: number; last: string }>(); for (const e of B.entries) for (const a of new Set(e.lines.map(([x]) => x))) { const u = use.get(a) ?? { n: 0, last: "" }; u.n++; if (e.date > u.last) u.last = e.date; use.set(a, u); }
  const ch = B.chart(); return Object.keys(ch).sort().map((code) => ({ code, own: B.own.some((o) => o.code === code), type: ch[code]!.type, balance: B.balance(code), uses: use.get(code)?.n ?? 0, last: use.get(code)?.last ?? "", closed: B.closedAccts.includes(code), kept: B.keptAccount(code) })).filter((x) => all || x.own || x.uses > 0 || x.closed);
}
