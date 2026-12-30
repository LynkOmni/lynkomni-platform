/** LynkAcc's cash position and 13-week cash forecast (enterprise step 9, Johnny's ERP-11B; requirement BNK-006; rules in
 *  catalog/treasury.v1.json, read through ts/src/treasury.generated.ts). The position shows every bank account in its own
 *  currency with its book balance, its last approved reconciliation and the bank lines not yet in the books. The forecast opens on
 *  the book balances and adds bank lines not yet in the books, customers' open invoices and suppliers' open bills on their due days
 *  (overdue in week 1, disputed amounts held out), payroll (LynkHR's runs not yet paid, or recurring journals on wage accounts),
 *  the other recurring journals that move a bank account and manual lines typed with a reason. Every line traces to its source;
 *  nothing is made up. Scenarios change only their own copy and never write to the books. Snapshots are kept with a fingerprint and
 *  compared later with what the bank accounts actually did. LynkAcc's books are handed in and read only; LynkHR's payroll is a door
 *  (cfPayrollFrom) and the treasury another (tsForecastFrom). Money is whole minor units in each account's own currency; days are YYYY-MM-DD. */
import { TREASURY } from "./treasury.generated.js";
import { mulDiv, dayNumber, fromDayNumber } from "./books.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveBooks } from "./acclive.js";

const TR = TREASURY;
export type CfKind = typeof TR.forecast.kinds[number];
export type CfTrace = typeof TR.forecast.traces[number];
export const CF_WEEKS: number = TR.forecast.weeks;
export const CF_KINDS = TR.forecast.kinds as readonly CfKind[];
export const CF_LEVERS = TR.scenarios.levers as readonly string[];

export interface CfRes { ok: boolean; why?: string; id?: string; value?: number }
/** One forecast line: its kind, currency, day, week (1 to 13; 0 beyond the horizon), signed amount and where it comes from. */
export interface CfLine { kind: CfKind; currency: string; day: string; week: number; amount: number; trace: { type: CfTrace; ref: string }; label: string; overdue?: boolean; estimate?: boolean }
export interface CfWeek { week: number; from: string; to: string; opening: number; inflow: number; outflow: number; closing: number; shortfall: number | null }
export interface CfCurrency { currency: string; opening: number; weeks: CfWeek[]; lowest: number; below: number[]; later: number }
export interface CfForecast { day: string; base: string; lines: CfLine[]; held: { item: string; party: string; no: string; amount: number }[]; unpriced: { ref: string; label: string; day: string; amount: number; account: string }[]; currencies: CfCurrency[] }
export interface CfAccount { code: string; name: string; currency: string; balance: number; baseValue: number; rec: { to: string; closing: number } | null; stale: boolean; notInBooks: { id: string; date: string; amount: number; ref: string }[] }
export interface CfManual { id: string; currency: string; week: number; amount: number; reason: string; by: string; at: string }
export interface CfScenario { id: string; name: string; receipts_delay_days: number; receipts_bp: number; payments_delay_days: number; payments_bp: number; extra: { currency: string; week: number; amount: number; reason: string }[]; by: string }
export interface CfSnapshot { id: string; day: string; by: string; at: string; hash: string; forecast: CfForecast }
/** LynkHR's payroll as LynkAcc's cash forecast needs it: runs not yet paid with their totals (cfPayrollFrom). */
export interface CfPayrollDoor { due(from: string, to: string): { ref: string; day: string; amount: number; label: string; estimate: boolean }[]; currency: string }

const plusDays = (d: string, n: number): string => fromDayNumber(dayNumber(d) + n);
const cfDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const cfWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
const cfMonthEnd = (period: string): string => { const [y, m] = period.split("-").map(Number) as [number, number]; return `${period}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };
const nextMonthDay = (period: string, d: number): string => { const [y, m] = period.split("-").map(Number) as [number, number]; const n = m === 12 ? [y + 1, 1] : [y, m + 1]; return `${String(n[0]).padStart(4, "0")}-${String(n[1]).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };

/** LynkHR's door: each run not yet paid gives its net pay on the run's last day and its tax, social contributions and benefits on
 *  the register's tax day of the next month; a run not yet approved is marked an estimate. Only the run's own figures, never more. */
export function cfPayrollFrom(pay: { runs: readonly { id: string; period: string; state: string; total: { net: number; tax: number; social: number; benefits: number } }[] }, currency: string): CfPayrollDoor {
  return {
    currency,
    due(from, to) {
      const out: { ref: string; day: string; amount: number; label: string; estimate: boolean }[] = [];
      for (const r of pay.runs) {
        if (r.state === "paid" || r.state === "draft") continue;
        const est = r.state === "calculated", net = cfMonthEnd(r.period), dues = nextMonthDay(r.period, TR.forecast.payroll.tax_day);
        if (r.total.net && net >= from && net <= to) out.push({ ref: r.id, day: net, amount: r.total.net, label: `net:${r.period}`, estimate: est });
        const rest = r.total.tax + r.total.social + r.total.benefits;
        if (rest && dues >= from && dues <= to) out.push({ ref: r.id, day: dues, amount: rest, label: `dues:${r.period}`, estimate: est });
      }
      return out;
    },
  };
}

/** What each bank account, the cash and the mobile money hold on a day by the books, for LynkAssist's "How much money do we have?". An account nothing was ever booked on is
 *  left out; name: what the business called it, or null for the chart's own word. */
export function cfMoneyNow(books: LiveBooks, day: string): { code: string; name: string | null; amount: number; currency: string }[] {
  const X = new LiveCash(books, []), used = new Set(books.entries.flatMap((e) => e.lines.map(([a]) => a))), own = books.own.filter((a) => ["1000", "1030"].includes(a.parent)).map((a) => a.code);
  const banks = X.position(day).map((a) => ({ code: a.code, name: a.name === a.code ? null : a.name, amount: a.balance, currency: a.currency }));
  return [...banks, ...["1000", "1030", ...own].map((code) => ({ code, name: books.own.find((a) => a.code === code)?.name ?? null, amount: X.ownBalance(code, day), currency: X.base }))].filter((a) => used.has(a.code));
}

export class LiveCash {
  manual: CfManual[] = []; scenarios: CfScenario[] = []; minimum: Record<string, number> = {}; snapshots: CfSnapshot[] = [];
  log: { n: number; at: string; who: string; what: string; ok: boolean }[] = [];
  payroll: CfPayrollDoor | null = null;
  /** LynkAcc's treasury (ts/src/trslive.ts tsForecastFrom), handed in: interest, coupons, repayments and forward settlements. */
  treasury: { due(from: string, to: string): { ref: string; day: string; currency: string; amount: number; label: string }[] } | null = null;
  private seq = 0;
  constructor(public books: LiveBooks, public people: readonly { id: string; role: string }[], public now: () => string = () => new Date().toISOString().slice(0, 19) + "Z") {}
  private role(who: string): string { return this.people.find((p) => p.id === who)?.role ?? ""; }
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.role(who)); }
  private note(who: string, what: string, ok: boolean): void { this.log.push({ n: this.log.length + 1, at: this.now(), who, what, ok }); }
  private next(p: string): string { return `${p}${++this.seq}`; }
  get base(): string { return this.books.gl.entity.currency; }
  /** Whether a person may read the cash position and forecast; every look is logged, refusals included. */
  view(who: string, what = "view"): boolean { const ok = this.may(who, TR.read); this.note(who, what, ok); return ok; }

  // ---- the cash position --------------------------------------------------------------------------------------------------
  /** A bank account's balance in its own currency on a day, from each journal line on it (a foreign journal's own amounts). */
  ownBalance(code: string, day: string, base = false): number {
    const B = this.books, cur = B.bankCurrency(code);
    let s = 0;
    for (const e of B.entries) {
      if (e.date > day || !B.inLedger(e)) continue;
      e.lines.forEach(([a, d, c], i) => { if (a !== code) return; const tx = !base && e.cur && e.cur.code === cur && e.cur.code !== this.base ? e.cur.tx[i] : null; s += tx ? tx[0] - tx[1] : d - c; });
    }
    return s;
  }
  position(day: string): CfAccount[] {
    const B = this.books;
    return B.banks.codes().map((code) => {
      const acct = B.banks.account(code, this.base), currency = B.bankCurrency(code);
      const recs = B.recs.filter((r) => (r.acct ?? "1020") === code && r.approvedBy && r.to <= day).sort((a, b) => a.to.localeCompare(b.to));
      const last = recs.at(-1) ?? null;
      const notInBooks = B.bank.filter((l) => B.acctOf(l) === code && l.date <= day && !l.reversedWith && !l.matched.length).map((l) => ({ id: l.id, date: l.date, amount: l.amount, ref: l.ref }));
      return { code, name: acct.name || code, currency, balance: this.ownBalance(code, day), baseValue: this.ownBalance(code, day, true), rec: last ? { to: last.to, closing: last.closing } : null,
        stale: !last || dayNumber(day) - dayNumber(last.to) > TR.position.stale_days, notInBooks };
    });
  }

  // ---- the forecast -------------------------------------------------------------------------------------------------------
  private weekOf(day: string, start: string): number { const k = Math.floor((dayNumber(day) - dayNumber(start)) / 7) + 1; return k < 1 ? 1 : k > CF_WEEKS ? 0 : k; }
  /** Every line of the forecast from the day asked, before any scenario. */
  lines(day: string): { lines: CfLine[]; held: CfForecast["held"]; unpriced: CfForecast["unpriced"] } {
    const B = this.books, end = plusDays(day, CF_WEEKS * 7 - 1), out: CfLine[] = [], held: CfForecast["held"] = [], unpriced: CfForecast["unpriced"] = [];
    const push = (l: Omit<CfLine, "week">): void => { out.push({ ...l, week: this.weekOf(l.day, day) }); };
    // money already in the bank and not yet in the books
    for (const a of this.position(day)) for (const l of a.notInBooks) push({ kind: "bank", currency: a.currency, day, amount: l.amount, trace: { type: "bank_line", ref: l.id }, label: l.ref });
    // customers' open invoices and suppliers' open bills on their due days; disputed amounts are held out
    for (const it of B.openItems("customers", day).items) {
      const amount = it.open - it.disputed;
      if (it.disputed) held.push({ item: it.item, party: it.party, no: it.no, amount: it.disputed });
      if (amount > 0) push({ kind: "receipt", currency: this.base, day: it.due < day ? day : it.due, amount, trace: { type: "open_item", ref: it.item }, label: `${it.party} ${it.no}`, ...(it.due < day ? { overdue: true } : {}) });
    }
    for (const it of B.openItems("suppliers", day).items) push({ kind: "payment", currency: this.base, day: it.due < day ? day : it.due, amount: -it.open, trace: { type: "open_item", ref: it.item }, label: `${it.party} ${it.no}`, ...(it.due < day ? { overdue: true } : {}) });
    // LynkHR's payroll, when it is joined
    if (this.payroll) for (const p of this.payroll.due(day, end)) push({ kind: "payroll", currency: this.payroll.currency, day: p.day, amount: -p.amount, trace: { type: "payroll_run", ref: p.ref }, label: p.label, ...(p.estimate ? { estimate: true } : {}) });
    // recurring journals that move a bank account; those on wage accounts are payroll (left to LynkHR when it is joined). A
    // template is kept in the base currency, so one that moves an account in another currency is listed, never converted.
    const banks = new Set(B.banks.codes()), wages = TR.forecast.payroll.wage_accounts as readonly string[];
    for (const { template, day: d } of B.ctl.plan(end)) {
      if (d < day) continue;
      const payroll = template.lines.some(([a]) => wages.includes(a));
      if (payroll && this.payroll) continue;
      const byBank = new Map<string, number>();
      for (const [a, dr, cr] of template.lines) if (banks.has(a)) byBank.set(a, (byBank.get(a) ?? 0) + dr - cr);
      for (const [code, n] of byBank) {
        if (!n) continue;
        const ref = `${template.id}@${d}`;
        if (B.bankCurrency(code) !== this.base) { unpriced.push({ ref, label: template.name, day: d, amount: n, account: code }); continue; }
        push({ kind: payroll ? "payroll" : "recurring", currency: this.base, day: d, amount: n, trace: { type: "journal_template", ref }, label: template.name });
      }
    }
    if (this.treasury) for (const t of this.treasury.due(day, end)) push({ kind: "treasury", currency: t.currency, day: t.day, amount: t.amount, trace: { type: "instrument", ref: t.ref }, label: t.label });
    for (const m of this.manual) if (m.week >= 1 && m.week <= CF_WEEKS) push({ kind: "manual", currency: m.currency, day: plusDays(day, (m.week - 1) * 7), amount: m.amount, trace: { type: "manual", ref: m.id }, label: m.reason });
    return { lines: out, held, unpriced };
  }
  /** The forecast, or a scenario's copy of it: the books are only read, never written. */
  forecast(day: string, scenarioId?: string): CfForecast | null {
    if (!cfDayOk(day)) return null;
    const s = scenarioId ? this.scenarios.find((x) => x.id === scenarioId) : undefined;
    if (scenarioId && !s) return null;
    let { lines, held, unpriced } = this.lines(day);
    if (s) {
      lines = lines.map((l) => {
        if (l.kind === "receipt") { const d = plusDays(l.day, s.receipts_delay_days); return { ...l, day: d, week: this.weekOf(d, day), amount: mulDiv(l.amount, s.receipts_bp, 10000) }; }
        if (l.kind === "payment") { const d = plusDays(l.day, s.payments_delay_days); return { ...l, day: d, week: this.weekOf(d, day), amount: mulDiv(l.amount, s.payments_bp, 10000) }; }
        return l;
      }).filter((l) => l.amount !== 0);
      for (const x of s.extra) lines.push({ kind: "manual", currency: x.currency, day: plusDays(day, (x.week - 1) * 7), week: x.week, amount: x.amount, trace: { type: "manual", ref: s.id }, label: x.reason });
    }
    const pos = this.position(day), currencies = [...new Set([this.base, ...pos.map((a) => a.currency), ...lines.map((l) => l.currency)])];
    const table: CfCurrency[] = currencies.map((cur) => {
      const opening = pos.filter((a) => a.currency === cur).reduce((t, a) => t + a.balance, 0), weeks: CfWeek[] = [];
      let bal = opening;
      for (let k = 1; k <= CF_WEEKS; k++) {
        const these = lines.filter((l) => l.currency === cur && l.week === k), inflow = these.filter((l) => l.amount > 0).reduce((t, l) => t + l.amount, 0), outflow = these.filter((l) => l.amount < 0).reduce((t, l) => t - l.amount, 0);
        const close = bal + inflow - outflow, min = this.minimum[cur];
        weeks.push({ week: k, from: plusDays(day, (k - 1) * 7), to: plusDays(day, k * 7 - 1), opening: bal, inflow, outflow, closing: close, shortfall: min !== undefined && close < min ? min - close : null });
        bal = close;
      }
      return { currency: cur, opening, weeks, lowest: Math.min(...weeks.map((w) => w.closing)), below: weeks.filter((w) => w.shortfall !== null).map((w) => w.week), later: lines.filter((l) => l.currency === cur && l.week === 0).reduce((t, l) => t + l.amount, 0) };
    });
    return { day, base: this.base, lines, held, unpriced, currencies: table };
  }

  // ---- manual lines, scenarios, minimums ---------------------------------------------------------------------------------
  addManual(o: { currency: string; week: number; amount: number; reason: string }, by: string): CfRes {
    if (!this.may(by, TR.manual.add)) return { ok: false, why: "cf_why_role" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "cf_why_currency" };
    if (!cfWhole(o.week) || o.week < 1 || o.week > CF_WEEKS) return { ok: false, why: "cf_why_week" };
    if (!cfWhole(o.amount) || !o.amount) return { ok: false, why: "cf_why_amount" };
    if (!o.reason.trim()) return { ok: false, why: "cf_why_reason" };
    const id = this.next("CFM"); this.manual.push({ id, currency: o.currency, week: o.week, amount: o.amount, reason: o.reason.trim(), by, at: this.now() }); return { ok: true, id };
  }
  removeManual(id: string, by: string): CfRes {
    if (!this.may(by, TR.manual.add)) return { ok: false, why: "cf_why_role" };
    const i = this.manual.findIndex((m) => m.id === id); if (i < 0) return { ok: false, why: "cf_why_state" };
    this.manual.splice(i, 1); return { ok: true };
  }
  addScenario(o: { name: string; receipts_delay_days?: number; receipts_bp?: number; payments_delay_days?: number; payments_bp?: number; extra?: CfScenario["extra"] }, by: string): CfRes {
    if (!this.may(by, TR.scenarios.add)) return { ok: false, why: "cf_why_role" };
    if (!o.name.trim() || this.scenarios.some((s) => s.name === o.name.trim())) return { ok: false, why: "cf_why_name" };
    if (this.scenarios.length >= TR.scenarios.max) return { ok: false, why: "cf_why_scenarios" };
    const s: CfScenario = { id: this.next("CFS"), name: o.name.trim(), receipts_delay_days: o.receipts_delay_days ?? 0, receipts_bp: o.receipts_bp ?? 10000, payments_delay_days: o.payments_delay_days ?? 0, payments_bp: o.payments_bp ?? 10000, extra: (o.extra ?? []).map((x) => ({ ...x, reason: x.reason.trim() })), by };
    for (const d of [s.receipts_delay_days, s.payments_delay_days]) if (!cfWhole(d) || d < 0 || d > TR.scenarios.max_delay_days) return { ok: false, why: "cf_why_delay" };
    for (const bp of [s.receipts_bp, s.payments_bp]) if (!cfWhole(bp) || bp < 0 || bp > 20000) return { ok: false, why: "cf_why_share" };
    for (const x of s.extra) if (!/^[A-Z]{3}$/.test(x.currency) || !cfWhole(x.week) || x.week < 1 || x.week > CF_WEEKS || !cfWhole(x.amount) || !x.amount || !x.reason) return { ok: false, why: "cf_why_extra" };
    this.scenarios.push(s); return { ok: true, id: s.id };
  }
  removeScenario(id: string, by: string): CfRes {
    if (!this.may(by, TR.scenarios.add)) return { ok: false, why: "cf_why_role" };
    const i = this.scenarios.findIndex((s) => s.id === id); if (i < 0) return { ok: false, why: "cf_why_state" };
    this.scenarios.splice(i, 1); return { ok: true };
  }
  setMinimum(currency: string, amount: number | null, by: string): CfRes {
    if (!this.may(by, TR.minimum.set)) return { ok: false, why: "cf_why_role" };
    if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, why: "cf_why_currency" };
    if (amount === null) { delete this.minimum[currency]; return { ok: true }; }
    if (!cfWhole(amount) || amount < 0) return { ok: false, why: "cf_why_amount" };
    this.minimum[currency] = amount; return { ok: true };
  }

  // ---- snapshots and accuracy ---------------------------------------------------------------------------------------------
  keep(day: string, by: string): CfRes {
    if (!this.may(by, TR.read)) { this.note(by, "keep", false); return { ok: false, why: "cf_why_role" }; }
    const f = this.forecast(day); if (!f) return { ok: false, why: "cf_why_day" };
    if (this.snapshots.length >= TR.snapshots.max) this.snapshots.shift();
    const id = this.next("CFK"), snap: CfSnapshot = { id, day, by, at: this.now(), hash: cfHash(f), forecast: f };
    this.snapshots.push(cfFreeze(snap)); this.note(by, "keep", true); return { ok: true, id };
  }
  /** What each bank currency actually did in each week of a kept forecast that has ended by the day asked. */
  accuracy(id: string, today: string): { currency: string; week: number; forecast: number; actual: number; difference: number }[] {
    const s = this.snapshots.find((x) => x.id === id); if (!s) return [];
    const out: { currency: string; week: number; forecast: number; actual: number; difference: number }[] = [];
    for (const c of s.forecast.currencies) for (const w of c.weeks) {
      if (w.to >= today) continue;
      const codes = this.books.banks.codes().filter((code) => this.books.bankCurrency(code) === c.currency);
      const actual = codes.reduce((t, code) => t + this.ownBalance(code, w.to) - this.ownBalance(code, plusDays(w.from, -1)), 0), forecast = w.inflow - w.outflow;
      out.push({ currency: c.currency, week: w.week, forecast, actual, difference: actual - forecast });
    }
    return out;
  }
}

/** The fingerprint of a forecast: every line with its trace and every week (never who kept it or when). */
export const cfHash = (f: CfForecast): string => shaHex(sha256(shaUtf8(JSON.stringify([f.day, f.base, f.lines.map((l) => [l.kind, l.currency, l.day, l.amount, l.trace.type, l.trace.ref]), f.currencies.map((c) => [c.currency, c.opening, c.weeks.map((w) => w.closing)])]))));
function cfFreeze<T>(o: T): T { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o as object)) cfFreeze(v); } return o; }
