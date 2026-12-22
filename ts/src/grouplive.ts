/** LynkAcc's group accounts in several currencies (enterprise step 10, Johnny's ERP-10; requirements GRP-001, GRP-002 and GRP-003;
 *  rules in catalog/group.v1.json, read through ts/src/group.generated.ts): dated holdings with their consolidation method, each
 *  company's own trial balance in its own currency (one that does not balance is held, never forced), rates as whole fractions with
 *  their source, what group companies report about each other with matching, disputes and cash on its way, and the consolidation:
 *  translation, eliminations, unrealised profit, goodwill, associates and the non-controlling interest. Nothing here ever writes to
 *  a company's books. Signed amounts are debits above zero and credits below; money is whole minor units. */
import { GROUP } from "./group.generated.js";
import { mulDiv, statements } from "./books.js";
import type { Account } from "./books.js";
import { convert, glDayOk, isCurrency } from "./glcore.js";
import type { Rate } from "./glcore.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const G = GROUP;
export type GcMethod = (typeof G.structure.methods)[number];
export type GcKind = keyof typeof G.between.kinds;
export type GcRateKind = (typeof G.rates.kinds)[number];
export type GcItemState = (typeof G.between.states)[number];
export type GcFindingKind = (typeof G.runs.findings)[number];
export interface GcRes { ok: boolean; why?: string; id?: string; names?: string[]; value?: number }
export interface GcPerson { id: string; role: string }
export interface GcCompany { code: string; name: string; ccy: string }
export interface GcHolding { id: string; company: string; owner: string; bp: number; control: boolean; method: GcMethod; from: string; why: string; by: string; approvedBy: string | null }
export interface GcRate { ccy: string; kind: GcRateKind; day: string; num: number; den: number; source: string; by: string }
export interface GcPack { id: string; company: string; asOf: string; from: string; tb: Record<string, number>; debits: number; credits: number; state: (typeof G.packs.states)[number]; by: string; approvedBy: string | null }
/** What was taken over: the cost in the owner's currency, the equity and any fair value adjustment in the company's own. */
export interface GcTakeover { company: string; day: string; cost: number; equity: Record<string, number>; fva: number; fvaAccount: string; nciMethod: (typeof G.goodwill.nci_methods)[number]; nciFair: number; by: string }
/** Equity that arose after the takeover, in the company's currency and as it was translated then. */
export interface GcHistory { company: string; day: string; local: number; group: number; nciBp: number; source: string; by: string }
export interface GcSide { amount: number; booked: number; open: number; openBooked: number; transit: number; evidence: string; by: string }
export interface GcItem { id: string; kind: GcKind; ref: string; earner: string; payer: string; ccy: string; sides: { earner: GcSide | null; payer: GcSide | null }; dispute: { reason: string; owner: string; by: string } | null }
export interface GcStockProfit { seller: string; holder: string; stock: number; marginBp: number; by: string }
export interface GcJournal { key: string; companies: string[]; lines: [string, number][] }
export interface GcColumn { company: string; ccy: string; method: GcMethod; bp: number; tb: Record<string, number>; translation: number; proof: number; tolerance: number; profitLocal: number; profit: number }
export interface GcMinority { company: string; bp: number; start: number; since: number; profit: number; closing: number }
export interface GcFinding { kind: GcFindingKind; company: string; amount: number; ref?: string }
export interface GcRun {
  id: string; asOf: string; state: (typeof G.runs.states)[number]; by: string; approvedBy: string | null; columns: GcColumn[]; journals: GcJournal[]; tb: Record<string, number>; minority: GcMinority[];
  goodwill: { company: string; local: number; atStart: number; closing: number }[]; stockProfit: { seller: string; amount: number }[]; findings: GcFinding[]; profit: number; profitOwners: number; profitMinority: number; translation: number; equityOwners: number; minorityTotal: number; assets: number; fingerprint: string; rolled: boolean;
}
export interface GcLog { at: string; what: string; ref: string; by: string }

const gcWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
const gcNo = (why: string, names?: string[]): GcRes => ({ ok: false, why, ...(names ? { names } : {}) });
const gcYear = (day: string): string => day.slice(0, 4);
const gcAdd = (m: Record<string, number>, a: string, v: number): void => { if (v) { m[a] = (m[a] ?? 0) + v; if (!m[a]) delete m[a]; } };

export class LiveGroup {
  companies: GcCompany[] = []; holdings: GcHolding[] = []; rates: GcRate[] = []; packs: GcPack[] = []; takeovers: GcTakeover[] = []; history: GcHistory[] = [];
  items: GcItem[] = []; stockProfits: GcStockProfit[] = []; runs: GcRun[] = []; log: GcLog[] = [];
  /** Unrealised profit at the last year end that comes back this year, by the company that sold the goods. */
  broughtBack: { year: string; seller: string; amount: number }[] = [];
  private n = 0;
  readonly chart: Record<string, Account>;
  /** The company the group belongs to and its currency, in which the group reports. */
  constructor(public people: readonly GcPerson[], companyChart: Readonly<Record<string, Account>>, public top: GcCompany, private today: () => string) {
    const own = [G.accounts.associate, G.accounts.translation, G.accounts.associate_profit];
    this.chart = { ...companyChart, ...Object.fromEntries(own.map((a) => [a.code, { name: a.name, type: a.type, group: a.group }])) };
    this.companies = [top];
  }
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private prepares = (who: string): boolean => (G.roles.prepare as readonly string[]).includes(this.role(who));
  private approves = (who: string): boolean => (G.roles.approve as readonly string[]).includes(this.role(who));
  private id = (p: string): string => `${p}-${1000 + ++this.n}`;
  private note(what: string, ref: string, by: string): void { this.log.push({ at: this.today(), what, ref, by }); }
  company = (code: string): GcCompany | null => this.companies.find((c) => c.code === code) ?? null;

  // ---- who owns what (GRP-001) --------------------------------------------------------------------------------------------------
  addCompany(c: GcCompany, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!/^[A-Z0-9][A-Z0-9-]{1,11}$/.test(c.code) || !c.name.trim()) return gcNo("fa_why_name");
    if (this.company(c.code)) return gcNo("fa_why_code_taken");
    if (!isCurrency(c.ccy)) return gcNo("gl_why_currency");
    this.companies.push({ ...c, name: c.name.trim() }); this.note("company", c.code, by); return { ok: true, id: c.code };
  }
  static methodFor = (bp: number, control: boolean): GcMethod => control ? "full" : bp >= G.structure.equity_from_bp ? "equity" : "none";
  hold(h: { company: string; owner: string; bp: number; control: boolean; from: string; method?: GcMethod; why?: string }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!this.company(h.company) || !this.company(h.owner) || h.company === h.owner || h.company === this.top.code) return gcNo("gc_why_company");
    if (!gcWhole(h.bp) || h.bp < 0 || h.bp > 10_000 || (h.control && !h.bp)) return gcNo("gc_why_share");
    if (!glDayOk(h.from) || !h.from.endsWith("-01")) return gcNo("fa_why_start");
    const usual = LiveGroup.methodFor(h.bp, h.control), method = h.method ?? usual;
    if (method !== usual && !(h.why ?? "").trim()) return gcNo("so_why_reason");
    for (let up: string | null = h.owner, d = 0; up && up !== this.top.code; up = this.holdingOn(up, h.from)?.owner ?? null) if (up === h.company || ++d >= G.structure.max_depth) return gcNo("gc_why_circle");
    const row: GcHolding = { id: this.id("OWN"), company: h.company, owner: h.owner, bp: h.bp, control: h.control, method, from: h.from, why: (h.why ?? "").trim(), by, approvedBy: null };
    this.holdings.push(row); this.note("holding", row.id, by); return { ok: true, id: row.id };
  }
  approveHolding(id: string, by: string): GcRes {
    const h = this.holdings.find((x) => x.id === id);
    if (!h || h.approvedBy) return gcNo("fa_why_state");
    if (!this.approves(by)) return gcNo("so_why_role");
    if (h.by === by) return gcNo("acl_why_own");
    h.approvedBy = by; this.note("holding_approved", id, by); return { ok: true, id };
  }
  /** The holding in force on a day: the newest approved row that had started. */
  holdingOn(company: string, day: string): GcHolding | null {
    return this.holdings.filter((h) => h.company === company && h.approvedBy && h.from <= day).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0).at(-1) ?? null;
  }
  /** The group on a day: every company with its method and the share that reaches the top company through its owners. */
  structure(day: string): { company: GcCompany; owner: string | null; direct: number; bp: number; method: GcMethod }[] {
    const out: { company: GcCompany; owner: string | null; direct: number; bp: number; method: GcMethod }[] = [];
    for (const c of this.companies) {
      if (c.code === this.top.code) { out.push({ company: c, owner: null, direct: 10_000, bp: 10_000, method: "full" }); continue; }
      const h = this.holdingOn(c.code, day); if (!h) continue;
      let bp = h.bp, up = h.owner, reached = true;
      for (let d = 0; up !== this.top.code; d++) { const u = this.holdingOn(up, day); if (!u || u.method !== "full" || d > G.structure.max_depth) { reached = false; break; } bp = mulDiv(bp, u.bp, 10_000); up = u.owner; }
      out.push({ company: c, owner: h.owner, direct: h.bp, bp: reached ? bp : 0, method: reached ? h.method : "none" });
    }
    return out;
  }

  // ---- rates ----------------------------------------------------------------------------------------------------------------------
  setRate(r: { ccy: string; kind: GcRateKind; day: string; num: number; den: number; source: string }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!isCurrency(r.ccy) || r.ccy === this.top.ccy) return gcNo("gl_why_currency");
    if (!glDayOk(r.day)) return gcNo("fa_why_date");
    if (!gcWhole(r.num) || !gcWhole(r.den) || r.num <= 0 || r.den <= 0) return gcNo("co_why_rate");
    if (!r.source.trim()) return gcNo("fc_why_source");
    if (this.rate(r.ccy, r.kind, r.day) && this.runs.some((x) => x.state === "approved" && (x.asOf === r.day || this.takeovers.some((t) => t.day === r.day)))) return gcNo("gc_why_used");
    this.rates = this.rates.filter((x) => !(x.ccy === r.ccy && x.kind === r.kind && x.day === r.day));
    this.rates.push({ ...r, source: r.source.trim(), by }); this.note("rate", `${r.ccy} ${r.kind} ${r.day}`, by); return { ok: true };
  }
  rate(ccy: string, kind: GcRateKind, day: string): Rate | null {
    if (ccy === this.top.ccy) return { num: 1, den: 1, source: "", date: day };
    const r = this.rates.find((x) => x.ccy === ccy && x.kind === kind && x.day === day);
    return r ? { num: r.num, den: r.den, source: r.source, date: r.day } : null;
  }

  // ---- each company's own trial balance -----------------------------------------------------------------------------------------
  /** Lines are [account, debit, credit] in the company's currency. One that does not balance is kept as held, with its difference. */
  send(p: { company: string; asOf: string; from: string; lines: readonly (readonly [string, number, number])[] }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!this.company(p.company)) return gcNo("gc_why_company");
    if (!glDayOk(p.asOf) || !glDayOk(p.from) || p.from > p.asOf) return gcNo("fa_why_date");
    if (!p.lines.length) return gcNo("fa_why_nothing");
    const tb: Record<string, number> = {}; let dr = 0, cr = 0;
    for (const [a, d, c] of p.lines) {
      if (!this.chart[a] || (G.accounts.associate.code === a || G.accounts.translation.code === a || G.accounts.associate_profit.code === a)) return gcNo("gc_why_account", [a]);
      if (!gcWhole(d) || !gcWhole(c) || d < 0 || c < 0 || (d && c)) return gcNo("so_why_amount");
      dr += d; cr += c; gcAdd(tb, a, d - c);
    }
    if (this.runs.some((r) => r.state === "approved" && r.asOf === p.asOf)) return gcNo("gc_why_used");
    for (const o of this.packs) if (o.company === p.company && o.asOf === p.asOf && o.state !== "replaced") o.state = "replaced";
    const pack: GcPack = { id: this.id("TB"), company: p.company, asOf: p.asOf, from: p.from, tb, debits: dr, credits: cr, state: dr === cr ? "waiting" : "held", by, approvedBy: null };
    this.packs.push(pack); this.note(pack.state === "held" ? "pack_held" : "pack", pack.id, by);
    return pack.state === "held" ? { ok: false, why: "gc_why_held", id: pack.id, value: dr - cr, names: [p.company] } : { ok: true, id: pack.id };
  }
  pack = (company: string, asOf: string): GcPack | null => this.packs.find((p) => p.company === company && p.asOf === asOf && p.state !== "replaced") ?? null;
  approvePack(id: string, by: string): GcRes {
    const p = this.packs.find((x) => x.id === id);
    if (!p) return gcNo("fa_why_state");
    if (p.state === "held") return { ok: false, why: "gc_why_held", value: p.debits - p.credits, names: [p.company] };
    if (p.state !== "waiting") return gcNo("fa_why_state");
    if (!this.approves(by)) return gcNo("so_why_role");
    if (p.by === by) return gcNo("acl_why_own");
    p.state = "approved"; p.approvedBy = by; this.note("pack_approved", id, by); return { ok: true, id };
  }

  // ---- what was taken over, and equity since -----------------------------------------------------------------------------------
  takeover(t: { company: string; cost: number; equity: Record<string, number>; fva?: number; fvaAccount?: string; nciMethod?: GcTakeover["nciMethod"]; nciFair?: number }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    const first = this.holdings.filter((h) => h.company === t.company && h.approvedBy && h.method !== "none").sort((a, b) => a.from < b.from ? -1 : 1)[0];
    if (!first) return gcNo("gc_why_company");
    if (!gcWhole(t.cost) || t.cost < 0 || !Object.values(t.equity).every(gcWhole) || !gcWhole(t.fva ?? 0) || !gcWhole(t.nciFair ?? 0) || (t.nciFair ?? 0) < 0) return gcNo("so_why_amount");
    if (!Object.keys(t.equity).length || Object.keys(t.equity).some((a) => this.chart[a]?.group !== "equity")) return gcNo("gc_why_account");
    if (t.nciMethod === "fair_value" && !t.nciFair) return gcNo("so_why_amount");
    if (this.runs.some((r) => r.state === "approved" && r.asOf >= first.from && r.columns.some((c) => c.company === t.company))) return gcNo("gc_why_used");
    this.takeovers = this.takeovers.filter((x) => x.company !== t.company);
    this.takeovers.push({ company: t.company, day: first.from, cost: t.cost, equity: { ...t.equity }, fva: t.fva ?? 0, fvaAccount: t.fvaAccount ?? "1500", nciMethod: t.nciMethod ?? "proportionate", nciFair: t.nciFair ?? 0, by });
    this.note("takeover", t.company, by); return { ok: true, id: t.company };
  }
  /** Equity from years before these group accounts began, or a dividend paid (below zero), as it was translated on its day. */
  addHistory(h: { company: string; day: string; local: number; group: number; source: string }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!this.company(h.company) || h.company === this.top.code) return gcNo("gc_why_company");
    if (!glDayOk(h.day)) return gcNo("fa_why_date");
    if (!gcWhole(h.local) || !gcWhole(h.group) || !h.local) return gcNo("so_why_amount");
    if (!h.source.trim()) return gcNo("fc_why_source");
    const s = this.structure(h.day).find((x) => x.company.code === h.company);
    this.history.push({ company: h.company, day: h.day, local: h.local, group: h.group, nciBp: 10_000 - (s?.bp ?? 10_000), source: h.source.trim(), by }); this.note("history", h.company, by); return { ok: true };
  }

  // ---- between group companies (GRP-002) ----------------------------------------------------------------------------------------
  /** One side reports a document from its own books. `booked` and `openBooked` are in that company's currency, `amount`, `open` and
   *  `transit` in the document's. Reporting again corrects that side and ends a dispute. */
  report(r: { kind: GcKind; ref: string; earner: string; payer: string; ccy: string; side: "earner" | "payer"; amount: number; booked: number; open: number; openBooked: number; transit?: number; evidence?: string }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!(r.kind in G.between.kinds) || !r.ref.trim()) return gcNo("gc_why_ref");
    if (!this.company(r.earner) || !this.company(r.payer) || r.earner === r.payer) return gcNo("gc_why_company");
    if (!isCurrency(r.ccy)) return gcNo("gl_why_currency");
    if (![r.amount, r.booked, r.open, r.openBooked, r.transit ?? 0].every((x) => gcWhole(x) && x >= 0) || !r.amount || r.open > r.amount || (r.transit ?? 0) > r.amount) return gcNo("so_why_amount");
    const ref = r.ref.trim(); let it = this.items.find((x) => x.kind === r.kind && x.ref === ref && x.earner === r.earner && x.payer === r.payer);
    if (it && it.ccy !== r.ccy) return gcNo("gl_why_currency");
    if (!it) this.items.push(it = { id: this.id("IC"), kind: r.kind, ref, earner: r.earner, payer: r.payer, ccy: r.ccy, sides: { earner: null, payer: null }, dispute: null });
    it.sides[r.side] = { amount: r.amount, booked: r.booked, open: r.open, openBooked: r.openBooked, transit: r.transit ?? 0, evidence: (r.evidence ?? "").trim(), by };
    if (it.dispute) { it.dispute = null; this.note("dispute_answered", it.id, by); }
    this.note("between", it.id, by); return { ok: true, id: it.id };
  }
  /** Missing until both sides report; the cash the payer sent and the earner has not received is on its way. */
  stateOf(it: GcItem): GcItemState {
    if (it.dispute) return "disputed";
    const e = it.sides.earner, p = it.sides.payer;
    if (!e || !p) return "missing";
    if (e.amount !== p.amount) return "different";
    return e.open === p.open ? "matched" : e.open - p.transit === p.open && p.transit > 0 ? "transit" : "different";
  }
  dispute(id: string, d: { reason: string; owner: string }, by: string): GcRes {
    const it = this.items.find((x) => x.id === id);
    if (!it) return gcNo("fa_why_state");
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!["different", "missing", "transit"].includes(this.stateOf(it))) return gcNo("fa_why_state");
    if (!d.reason.trim()) return gcNo("so_why_reason");
    if (!this.people.some((p) => p.id === d.owner)) return gcNo("co_why_owner");
    it.dispute = { reason: d.reason.trim(), owner: d.owner, by }; this.note("dispute", id, by); return { ok: true, id };
  }
  /** Goods bought inside the group and still in stock: their value in the holder's currency and the seller's margin on it. */
  setStockProfit(s: { seller: string; holder: string; stock: number; marginBp: number }, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!this.company(s.seller) || !this.company(s.holder) || s.seller === s.holder) return gcNo("gc_why_company");
    if (!gcWhole(s.stock) || s.stock < 0) return gcNo("so_why_amount");
    if (!gcWhole(s.marginBp) || s.marginBp < 0 || s.marginBp > 10_000) return gcNo("gc_why_share");
    this.stockProfits = this.stockProfits.filter((x) => !(x.seller === s.seller && x.holder === s.holder));
    if (s.stock) this.stockProfits.push({ ...s, by });
    this.note("stock_profit", `${s.seller} ${s.holder}`, by); return { ok: true };
  }

  // ---- the consolidation (GRP-003) ------------------------------------------------------------------------------------------------
  /** What stops the group accounts at a day: companies whose trial balance is missing, held or not approved, and missing rates. */
  missing(asOf: string): { packs: string[]; held: string[]; rates: string[] } {
    const packs: string[] = [], held: string[] = [], rates: string[] = [];
    const need = (ccy: string, kind: GcRateKind, day: string): void => { const k = `${ccy} ${kind} ${day}`; if (!this.rate(ccy, kind, day) && !rates.includes(k)) rates.push(k); };
    for (const s of this.structure(asOf)) {
      if (s.method === "none") continue;
      const p = this.pack(s.company.code, asOf);
      if (p?.state === "held") held.push(s.company.code); else if (p?.state !== "approved") packs.push(s.company.code);
      need(s.company.ccy, "closing", asOf); need(s.company.ccy, "average", asOf);
      const t = this.takeovers.find((x) => x.company === s.company.code);
      if (t) { need(s.company.ccy, "day", t.day); const o = this.company(s.owner!); if (o) need(o.ccy, "day", t.day); }
    }
    return { packs, held, rates };
  }
  consolidate(asOf: string, by: string): GcRes {
    if (!this.prepares(by)) return gcNo("fa_why_role");
    if (!glDayOk(asOf)) return gcNo("fa_why_date");
    if (this.runs.some((r) => r.asOf === asOf && r.state === "approved")) return gcNo("gc_why_used");
    const m = this.missing(asOf);
    if (m.held.length) return gcNo("gc_why_held", m.held);
    if (m.packs.length) return gcNo("gc_why_packs", m.packs);
    if (m.rates.length) return gcNo("gc_why_rates", m.rates);
    const run = this.work(asOf, by);
    for (const r of this.runs) if (r.asOf === asOf && r.state !== "replaced") r.state = "replaced";
    this.runs.push(run); this.note("run", run.id, by); return { ok: true, id: run.id };
  }
  private work(asOf: string, by: string): GcRun {
    const A = G.accounts, B = G.between, home = this.top.ccy, ch = this.chart, year = gcYear(asOf);
    const isPL = (a: string): boolean => ch[a]!.type === "income" || ch[a]!.type === "expense", isEq = (a: string): boolean => ch[a]!.group === "equity";
    const structure = this.structure(asOf).filter((s) => s.method !== "none"), full = structure.filter((s) => s.method === "full");
    const to = (v: number, ccy: string, kind: GcRateKind, day = asOf): number => convert(v, ccy, home, this.rate(ccy, kind, day)!)!;
    const packOf = (c: string): Record<string, number> => this.pack(c, asOf)!.tb;
    const tb: Record<string, number> = {}, journals: GcJournal[] = [], columns: GcColumn[] = [], minority: GcMinority[] = [], findings: GcFinding[] = [], goodwill: GcRun["goodwill"] = [];
    const journal = (key: string, companies: string[], lines: [string, number][]): void => { const keep = lines.filter(([, v]) => v); if (keep.length) { journals.push({ key, companies, lines: keep }); for (const [a, v] of keep) gcAdd(tb, a, v); } };
    // unrealised profit first, because it changes the seller's profit and so the others' share of it
    const stockProfit: GcRun["stockProfit"] = [], sellerCut: Record<string, number> = {}, back: Record<string, number> = {};
    for (const s of this.stockProfits) if (full.some((f) => f.company.code === s.seller) && full.some((f) => f.company.code === s.holder)) {
      const v = mulDiv(to(s.stock, this.company(s.holder)!.ccy, "closing"), s.marginBp, 10_000);
      journal("stock_profit", [s.seller, s.holder], [[A.cost_of_sales, v], [A.stock, -v]]); stockProfit.push({ seller: s.seller, amount: v }); sellerCut[s.seller] = (sellerCut[s.seller] ?? 0) + v;
    }
    for (const b of this.broughtBack) if (b.year === year) { journal("stock_profit_back", [b.seller], [[A.retained, b.amount], [A.cost_of_sales, -b.amount]]); back[b.seller] = (back[b.seller] ?? 0) + b.amount; }

    const ownedCost: Record<string, number> = {};
    for (const s of structure) {
      const c = s.company, own = packOf(c.code), tr: Record<string, number> = {}, top = c.code === this.top.code, T = this.takeovers.find((x) => x.company === c.code);
      const past = this.history.filter((h) => h.company === c.code && h.day < asOf && (!T || h.day >= T.day)), pastLocal = past.reduce((n, h) => n + h.local, 0), pastGroup = past.reduce((n, h) => n + h.group, 0);
      if (own["1900"] || own["3900"]) findings.push({ kind: "suspense", company: c.code, amount: Math.abs((own["1900"] ?? 0) + (own["3900"] ?? 0)) });
      let equityLocal = 0;
      for (const [a, v] of Object.entries(own)) if (isEq(a)) equityLocal -= v; else gcAdd(tr, a, to(v, c.ccy, isPL(a) ? "average" : "closing"));
      const profitLocal = -Object.entries(own).filter(([a]) => isPL(a)).reduce((n, [, v]) => n + v, 0), profit = -Object.entries(tr).filter(([a]) => isPL(a)).reduce((n, [, v]) => n + v, 0);
      let translation = 0, proof = 0;
      if (top) { for (const [a, v] of Object.entries(own)) if (isEq(a)) gcAdd(tr, a, v); }
      else {
        if (!T) findings.push({ kind: "no_acquisition", company: c.code, amount: 0 });
        const day = T?.day ?? asOf, startLocal = T ? Object.values(T.equity).reduce((n, v) => n + v, 0) : 0;
        if (T) for (const [a, v] of Object.entries(T.equity)) gcAdd(tr, a, -to(v, c.ccy, "day", day));
        const gap = equityLocal - startLocal - pastLocal;
        if (gap) findings.push({ kind: "history", company: c.code, amount: gap });
        gcAdd(tr, A.retained, -(pastGroup + (gap ? to(gap, c.ccy, "average") : 0)));
        translation = Object.values(tr).reduce((n, v) => n + v, 0);           // what is left over is the translation difference
        if (T && !gap) proof = to(startLocal, c.ccy, "closing") - to(startLocal, c.ccy, "day", day) + to(pastLocal, c.ccy, "closing") - pastGroup + to(profitLocal, c.ccy, "closing") - to(profitLocal, c.ccy, "average");
        else proof = translation;
        gcAdd(tr, A.translation.code, -translation);
      }
      columns.push({ company: c.code, ccy: c.ccy, method: s.method, bp: s.bp, tb: tr, translation, proof, tolerance: Object.keys(own).length + 6, profitLocal, profit });
      if (s.method === "equity") {
        // an associate is one line: what was paid, in its own currency, plus our share of what it earned since
        if (!T) continue;
        const owner = this.company(s.owner!)!, costThen = to(T.cost, owner.ccy, "day", T.day), costNow = to(T.cost, owner.ccy, "closing"), r = this.rate(c.ccy, "day", T.day)!;
        const costLocal = convert(costThen, home, c.ccy, { num: r.den, den: r.num, source: r.source, date: r.date })!, shareLocal = mulDiv(pastLocal + profitLocal, s.bp, 10_000);
        const now = to(costLocal + shareLocal, c.ccy, "closing"), earned = mulDiv(profit, s.bp, 10_000), before = mulDiv(pastGroup, s.bp, 10_000);
        journal("associate", [s.owner!, c.code], [[A.associate.code, now], [A.investment, -costNow], [A.associate_profit.code, -earned], [A.retained, -before], [A.translation.code, -(now - costNow - earned - before)]]);
        ownedCost[s.owner!] = (ownedCost[s.owner!] ?? 0) + T.cost; continue;
      }
      for (const [a, v] of Object.entries(tr)) gcAdd(tb, a, v);
      if (top || !T) continue;
      const owner = this.company(s.owner!)!, r = this.rate(c.ccy, "day", T.day)!, outside = 10_000 - s.bp, direct = 10_000 - (this.holdings.filter((h) => h.company === c.code && h.approvedBy && h.from === T.day).at(-1)?.bp ?? s.direct);
      const eqThen = Object.values(T.equity).reduce((n, v) => n + to(v, c.ccy, "day", T.day), 0), fvaThen = to(T.fva, c.ccy, "day", T.day), fvaNow = to(T.fva, c.ccy, "closing"), costThen = to(T.cost, owner.ccy, "day", T.day), costNow = to(T.cost, owner.ccy, "closing");
      const start = T.nciMethod === "fair_value" ? to(T.nciFair, c.ccy, "day", T.day) : mulDiv(eqThen + fvaThen, direct, 10_000), extra = costThen + start - eqThen - fvaThen;
      const gwLocal = extra > 0 ? convert(extra, home, c.ccy, { num: r.den, den: r.num, source: r.source, date: r.date })! : 0, gwNow = extra > 0 ? to(gwLocal, c.ccy, "closing") : 0, bargain = extra < 0 ? -extra : 0;
      ownedCost[s.owner!] = (ownedCost[s.owner!] ?? 0) + T.cost;
      const lines: [string, number][] = [...Object.entries(T.equity).map(([a, v]) => [a, to(v, c.ccy, "day", T.day)] as [string, number]), [T.fvaAccount, fvaNow], [A.goodwill, gwNow], [A.investment, -costNow], [A.nci, -start], [gcYear(T.day) === year ? A.bargain : A.retained, -bargain]];
      const moved = lines.reduce((n, [, v]) => n + v, 0);          // goodwill and fair values moved with the rate
      journal("investment", [s.owner!, c.code], [...lines, [A.translation.code, -moved]]);
      goodwill.push({ company: c.code, local: gwLocal, atStart: Math.max(extra, 0), closing: gwNow });
      const ownerOutside = 10_000 - (structure.find((x) => x.company.code === s.owner)?.bp ?? 10_000), gwMoved = gwNow - Math.max(extra, 0), gwShare = T.nciMethod === "fair_value" ? outside : ownerOutside;
      const pastShare = past.reduce((n, h) => n + mulDiv(h.group, h.nciBp, 10_000), 0) - mulDiv(back[c.code] ?? 0, outside, 10_000);
      const moves = mulDiv(translation + fvaNow - fvaThen, outside, 10_000) + mulDiv(gwMoved, gwShare, 10_000), since = pastShare + moves;
      journal("minority", [c.code], [[A.retained, pastShare], [A.translation.code, moves], [A.nci, -since]]);
      const share = mulDiv(profit - (sellerCut[c.code] ?? 0) + (back[c.code] ?? 0), outside, 10_000);
      if (outside || start) minority.push({ company: c.code, bp: outside, start, since, profit: share, closing: start + since + share });
    }
    for (const s of full) { const left = (packOf(s.company.code)[A.investment] ?? 0) - (ownedCost[s.company.code] ?? 0); if (left) findings.push({ kind: "investment", company: s.company.code, amount: left }); }

    // between group companies: only what both sides agree on, and cash proven to be on its way, is taken out
    const reported: Record<string, Record<string, number>> = {}, inGroup = (c: string): boolean => full.some((f) => f.company.code === c), rep = (c: string, a: string, v: number): void => { gcAdd(reported[c] ??= {}, a, v); };
    for (const it of this.items) {
      if (!inGroup(it.earner) || !inGroup(it.payer)) continue;
      const e = it.sides.earner, p = it.sides.payer, k = B.kinds[it.kind], eC = this.company(it.earner)!.ccy, pC = this.company(it.payer)!.ccy, st = this.stateOf(it);
      if (e) { if (k.income) rep(it.earner, k.income, -e.booked); rep(it.earner, B.receivable, e.openBooked); }
      if (p) { if (k.cost) rep(it.payer, k.cost, p.booked); rep(it.payer, B.payable, -p.openBooked); }
      if (!e || !p || !(st === "matched" || (st === "transit" && p.evidence))) { findings.push({ kind: "unmatched", company: it.payer, amount: Math.abs((e?.amount ?? 0) - (p?.amount ?? 0)) || p?.transit || 0, ref: it.ref }); continue; }
      const parts: [string, number][] = [], cashOnWay = st === "transit" ? mulDiv(to(e.openBooked, eC, "closing"), p.transit, e.open) : 0;
      if (k.income && k.cost) { const i = to(e.booked, eC, "average"), x = to(p.booked, pC, "average"); parts.push([k.income, i], [k.cost, -x], [i > x ? A.gain : A.loss, x - i]); }
      const owed = to(e.openBooked, eC, "closing"), owes = to(p.openBooked, pC, "closing"), diff = owed - owes - cashOnWay;
      parts.push([B.payable, owes], [B.transit, cashOnWay], [B.receivable, -owed], [diff > 0 ? A.loss : A.gain, diff]);
      if (Math.abs(diff) > B.rounding_max) findings.push({ kind: "between", company: it.payer, amount: diff, ref: it.ref });
      journal(it.kind, [it.earner, it.payer], parts);
    }
    for (const f of full) for (const a of new Set([B.receivable, B.payable, B.kinds.goods.income, B.kinds.goods.cost])) {
      const gap = (packOf(f.company.code)[a] ?? 0) - (reported[f.company.code]?.[a] ?? 0);
      if (gap) findings.push({ kind: "between", company: f.company.code, amount: Math.abs(gap), ref: a });
    }

    // the statements; the whole must balance because every journal does
    const st = statements(ch, this.shown(tb)), profitMinority = minority.reduce((n, x) => n + x.profit, 0), minorityTotal = minority.reduce((n, x) => n + x.closing, 0);
    const basis = JSON.stringify([asOf, structure.map((s) => [s.company.code, s.owner, s.bp, s.method]), structure.map((s) => this.pack(s.company.code, asOf)!.id), this.rates.filter((r) => r.day <= asOf), Object.keys(tb).sort().map((k) => [k, tb[k]])]);
    return { id: this.id("GRP"), asOf, state: findings.length ? "provisional" : "waiting", by, approvedBy: null, columns, journals, tb, minority, goodwill, stockProfit, findings, profit: st.profit, profitOwners: st.profit - profitMinority, profitMinority,
      translation: -(tb[A.translation.code] ?? 0), equityOwners: st.equity_with_profit - minorityTotal, minorityTotal, assets: st.assets, fingerprint: shaHex(sha256(shaUtf8(basis))), rolled: false };
  }
  /** A signed trial balance on each account's own side, as statements read it. */
  shown(tb: Record<string, number>): Record<string, number> {
    return Object.fromEntries(Object.keys(tb).sort().map((a) => { const c = this.chart[a]!, dn = (c.type === "asset" || c.type === "expense") !== !!c.contra; return [a, dn ? tb[a]! : -tb[a]!]; }));
  }
  run = (id: string): GcRun | null => this.runs.find((r) => r.id === id) ?? null;
  approveRun(id: string, by: string): GcRes {
    const r = this.run(id);
    if (!r) return gcNo("fa_why_state");
    if (r.state === "provisional") return gcNo("gc_why_findings");
    if (r.state !== "waiting") return gcNo("fa_why_state");
    if (!this.approves(by)) return gcNo("so_why_role");
    if (r.by === by) return gcNo("acl_why_own");
    r.state = "approved"; r.approvedBy = by; this.note("run_approved", id, by); return { ok: true, id };
  }
  /** At a year end: each company's profit joins its equity at the amount it was translated at, and unrealised profit comes back. */
  rollYear(id: string, by: string): GcRes {
    const r = this.run(id);
    if (!r || r.state !== "approved" || r.rolled || !r.asOf.endsWith("-12-31")) return gcNo("fa_why_state");
    if (!this.prepares(by)) return gcNo("fa_why_role");
    for (const c of r.columns) if (c.company !== this.top.code && c.profitLocal) this.history.push({ company: c.company, day: r.asOf, local: c.profitLocal, group: c.profit, nciBp: 10_000 - c.bp, source: r.id, by });
    const next = String(Number(gcYear(r.asOf)) + 1);
    for (const s of r.stockProfit) if (s.amount) this.broughtBack.push({ year: next, seller: s.seller, amount: s.amount });
    r.rolled = true; this.note("year_rolled", id, by); return { ok: true, id };
  }
}
