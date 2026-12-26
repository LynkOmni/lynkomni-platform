/** LynkAssist reads documents and suggests (enterprise step 11, Johnny's AST-01B, requirement AI-001; rules in catalog/agents.v1.json
 *  suggest, read through ts/src/agents.generated.ts). Suggested accounts for bills from the business's own past bills, suggested
 *  invoices for bank lines, contract terms read from a document with the words they came from, forecasts with their range, and figures
 *  that are out of the ordinary. Every look is a tool call of an agent, through all its checks; a suggestion changes nothing until a
 *  person confirms it, and then goes through the service's own engine, checks and approvals. Too little history gives no suggestion,
 *  and the reason. The services are doors handed in (rdBooksDoor and the rest), never brought in as running code. */
import { AGENTS } from "./agents.generated.js";
import { agRight } from "./agentlive.js";
import type { AgDoor, AgRes, AgTool, LiveAgents } from "./agentlive.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveBillsIn } from "./billsinlive.js";
import type { LiveInvoices } from "./invlive.js";
import type { LiveContracts } from "./contractlive.js";
import type { LiveDeals } from "./deallive.js";
import type { LiveStock } from "./stocklive.js";
import type { LivePay } from "./paylive.js";
import type { LivePortfolio } from "./portlive.js";

const RD = AGENTS.suggest;
export type RdKind = (typeof RD.kinds)[number];
export type RdState = (typeof RD.states)[number];
export type RdField = (typeof RD.contract.fields)[number];
export type RdMatchWhy = keyof typeof RD.match.evidence;
export type RdUnit = "money" | "minutes" | "quantity" | "days";
export interface RdRes { ok: boolean; why?: string; id?: string; value?: number }
/** A bill as its service keeps it: the account it went to (a past bill) or none yet (one that waits). */
export interface RdBill { id: string; supplier: string; words: string; net: number; account: string; date: string }
export interface RdLine { id: string; date: string; amount: number; text: string }
export interface RdOpen { no: string; party: string; date: string; open: number; disputed: boolean }
export interface RdSeries { key: string; area: string; label: string; unit: RdUnit; /** How many people a working-time figure covers. */ people?: number; points: { at: string; value: number }[] }
export interface RdMonths { area: string; label: string; months: { month: string; value: number }[] }
/** A service as LynkAssist reads it. Every part is optional: a service used on its own hands in only what it has. */
export interface RdSource {
  area: string;
  pastBills?(): readonly RdBill[]; waitingBills?(): readonly RdBill[]; code?(bill: string, account: string, by: string): RdRes;
  lines?(): readonly RdLine[]; open?(): readonly RdOpen[]; pay?(line: string, party: string, invoices: readonly string[], by: string): RdRes;
  keepContract?(o: RdContract, by: string): RdRes;
  series?(): readonly RdSeries[]; months?(): RdMonths | null;
}
export interface RdContract { title: string; party: string; text: string; terms: Partial<Record<RdField, string | number>> }
/** What the document reading partner gives back (provider ledger document_reading): the text, and fields each with how sure it is in
 *  basis points and the words of the document it was read from. */
export interface RdRead { text: string; title: string; party: string; fields: Partial<Record<RdField, { value: string | number; sure: number; quote: string }>>; /** Sentences that speak of a term nobody could read. */ near?: Partial<Record<RdField, string>> }
export interface RdReader { readContract(bytes: Uint8Array): RdRead | null }
/** SANDBOX: gives back only what the labelled sample or a test put in for that exact file. */
export class RdSandboxReader implements RdReader { private a = new Map<string, RdRead>(); put(b: Uint8Array, r: RdRead): void { this.a.set(b.join(), structuredClone(r)); } readContract(b: Uint8Array): RdRead | null { const r = this.a.get(b.join()); return r ? structuredClone(r) : null; } }

export interface RdChoice { value: string; label: string; score: number; why: string[]; invoices?: string[] }
export interface RdSuggestion {
  id: string; label: "suggestion"; kind: RdKind; area: string; subject: string; title: string; /** What it is based on: counts and words, never a made-up reason. */ basis: { used: number; of: number };
  choices: RdChoice[]; /** The one it proposes; empty when two fit equally well and the person chooses. */ best: string; state: RdState; by: string; why: string; print: string;
  contract?: RdContract; quotes?: Partial<Record<RdField, string>>; near?: Partial<Record<RdField, string>>; unsure?: RdField[]; signs?: string[]; unusual?: { value: number; low: number; high: number; unit: RdUnit; at: string };
}
export interface RdForecast { area: string; label: string; ok: boolean; why: string; method: "recent" | "season"; past: number; rows: { month: string; point: number; low: number; high: number; errors: number }[] }

const rdNorm = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const rdWords = (s: string): string[] => [...new Set(rdNorm(s).split(" ").filter((w) => w.length >= RD.coding.word_min && !/^\d+$/.test(w)))];
const rdRound = (n: number, d: number): number => { const a = Math.abs(n), q = Math.floor(a / d), r = a % d; return Math.sign(n) * (r * 2 >= d ? q + 1 : q) || 0; };
export const rdMonthAfter = (m: string, n: number): string => { const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + n; return `${String(Math.floor(t / 12)).padStart(4, "0")}-${String((t % 12) + 1).padStart(2, "0")}`; };
const rdMedian = (v: readonly number[]): number => { const s = [...v].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h]! : rdRound(s[h - 1]! + s[h]!, 2); };

/** Which account a bill most likely belongs to: the supplier's last bills first, then past bills with the same words. */
export function rdCoding(b: RdBill, past: readonly RdBill[]): { choices: RdChoice[]; used: number; of: number; by: "supplier" | "words" } | null {
  const C = RD.coding, newest = [...past].filter((p) => p.account && p.id !== b.id).sort((p, q) => q.date.localeCompare(p.date) || q.id.localeCompare(p.id));
  const count = (list: readonly RdBill[]): { choices: RdChoice[]; used: number; of: number } | null => {
    if (list.length < C.min) return null;
    const n = new Map<string, number>(); for (const p of list) n.set(p.account, (n.get(p.account) ?? 0) + 1);
    const choices = [...n].map(([value, k]) => ({ value, label: value, score: rdRound(k * 10000, list.length), why: [`${k}/${list.length}`] })).sort((p, q) => q.score - p.score || p.value.localeCompare(q.value));
    return { choices, used: Math.round((choices[0]!.score * list.length) / 10000), of: list.length };
  };
  const mine = count(newest.filter((p) => rdNorm(p.supplier) === rdNorm(b.supplier)).slice(0, C.history)); if (mine) return { ...mine, by: "supplier" };
  const w = rdWords(b.words); if (!w.length) return null;
  const same = count(newest.filter((p) => rdWords(p.words).some((x) => w.includes(x))).slice(0, C.history)); return same ? { ...same, by: "words" } : null;
}
/** Which open invoices a bank line most likely pays: the amount must add up exactly, and the line must name the invoice or the customer. */
export function rdMatches(l: RdLine, open: readonly RdOpen[]): RdChoice[] {
  const W = RD.match.evidence, text = ` ${rdNorm(l.text)} `, out: RdChoice[] = [];
  if (l.amount <= 0) return out;
  const named = (o: RdOpen): boolean => { const n = o.no.toUpperCase().replace(/[^A-Z0-9]/g, ""); return n.length >= 3 && new RegExp(`(?<![A-Z0-9])${[...n].join("[^A-Z0-9]*")}(?![0-9])`).test(l.text.toUpperCase()); };   // INV-100 is not INV-1005
  const byParty = new Map<string, RdOpen[]>(); for (const o of open) if (!o.disputed && o.open > 0 && o.date <= l.date) byParty.set(o.party, [...(byParty.get(o.party) ?? []), o]);
  for (const [party, list] of byParty) {
    const known = rdWords(party).some((w) => text.includes(` ${w} `)), sets: RdOpen[][] = [];
    const walk = (from: number, left: number, picked: RdOpen[]): void => { if (!left) { sets.push(picked); return; } if (picked.length >= RD.match.max_items) return; for (let i = from; i < list.length; i++) if (list[i]!.open <= left) walk(i + 1, left - list[i]!.open, [...picked, list[i]!]); };
    if (known || list.some(named)) walk(0, l.amount, []);
    for (const s of sets) {
      const why: RdMatchWhy[] = []; if (s.every(named)) why.push("reference"); if (known) why.push("name"); if (s.length === 1) why.push("one_invoice");
      const score = why.reduce((n, k) => n + W[k], 0), nos = s.map((o) => o.no).sort();
      if (score >= RD.match.min) out.push({ value: `${party}|${nos.join("+")}`, label: party, score, why, invoices: nos });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.value.localeCompare(b.value));
}
/** The next months with their range. The method (the last three months' mean, or the same month last year) is the one that was closer
 *  before; the range is how far that method was off before, for the same number of months ahead. */
export function rdForecast(m: RdMonths, ahead: number): RdForecast {
  const F = RD.forecast, y = m.months.map((x) => x.value), N = y.length, k = F.mean_months, S = F.season_months;
  const no = (why: string): RdForecast => ({ area: m.area, label: m.label, ok: false, why, method: "recent", past: N, rows: [] });
  for (let i = 1; i < N; i++) if (m.months[i]!.month !== rdMonthAfter(m.months[0]!.month, i)) return no("rd_why_gap");
  const recent = (t: number): number => rdRound(y.slice(t - k + 1, t + 1).reduce((a, b) => a + b, 0), k), season = (t: number, h: number): number | null => (t + h - S >= 0 && t + h - S <= t ? y[t + h - S]! : null);
  const errors = (way: "recent" | "season", h: number): { t: number; e: number }[] => { const out: { t: number; e: number }[] = []; for (let t = k - 1; t + h < N; t++) { const p = way === "recent" ? recent(t) : season(t, h); if (p !== null) out.push({ t, e: y[t + h]! - p }); } return out; };
  if (N < k || errors("recent", 1).length < F.min_errors) return no("rd_why_history");
  const s1 = errors("season", 1), at = new Set(s1.map((x) => x.t)), off = (l: { e: number }[]): number => l.reduce((a, x) => a + Math.abs(x.e), 0);
  const method = s1.length >= F.min_errors && off(s1) < off(errors("recent", 1).filter((x) => at.has(x.t))) ? "season" : "recent", rows: RdForecast["rows"] = [];
  for (let h = 1; h <= Math.min(ahead, F.horizon_max); h++) {
    const e = errors(method, h).map((x) => x.e).sort((a, b) => a - b); if (e.length < F.min_errors) break;   // never a range from too few past errors
    const point = method === "recent" ? recent(N - 1) : season(N - 1, h)!, lo = e[Math.floor((e.length * F.low_bp) / 10000)]!, hi = e[Math.ceil((e.length * F.high_bp) / 10000) - 1]!;
    rows.push({ month: rdMonthAfter(m.months[N - 1]!.month, h), point, low: Math.min(point, point + lo), high: Math.max(point, point + hi), errors: e.length });
  }
  return { area: m.area, label: m.label, ok: true, why: "", method, past: N, rows };
}
/** Whether a series' latest figure is out of the ordinary, against its own past: the middle figure and how far the others lie from it. */
export function rdUnusual(s: RdSeries): { value: number; low: number; high: number; at: string } | null {
  const U = RD.unusual, last = s.points.at(-1); if (!last || s.points.length - 1 < U.min_points || (s.unit === "minutes" && (s.people ?? 0) < U.team_min)) return null;
  const past = s.points.slice(0, -1).map((p) => p.value), mid = rdMedian(past), spread = rdMedian(past.map((v) => Math.abs(v - mid))), room = Math.max(spread * U.spread_times, Math.floor((Math.abs(mid) * U.percent) / 100));
  return Math.abs(last.value - mid) > room ? { value: last.value, low: mid - room, high: mid + room, at: last.at } : null;
}

export class LiveReading {
  suggestions: RdSuggestion[] = []; forecasts: RdForecast[] = []; private refused = new Set<string>(); private n = 0; private bytes: Uint8Array | null = null; private run = "";
  /** userOf turns LynkAssist's person into the same person in the services; readerOn says the reader is signed in this country. */
  constructor(public agents: LiveAgents, public business: string, public sources: readonly RdSource[], public today: () => string, public reader: RdReader = new RdSandboxReader(), public readerOn: () => boolean = () => false, public userOf: (person: string) => string = (p) => p) { agents.addDoor(this.door()); }
  private src(area: string): RdSource[] { return this.sources.filter((s) => s.area === area); }
  get = (id: string): RdSuggestion | undefined => this.suggestions.find((s) => s.id === id);
  open(area = ""): RdSuggestion[] { return this.suggestions.filter((s) => s.state === "open" && (!area || s.area === area)); }

  /** One look: a tool call of the person's own agent, through every one of its checks (rights, tools, level, budget, stop switch). */
  look(run: string, tool: AgTool, day = this.today()): AgRes { this.run = run; return this.agents.call(run, { tool, args: {}, origin: "person" }, day); }
  /** A document: its words are content, flagged when they look like orders, and never obeyed. */
  readDocument(run: string, bytes: Uint8Array, day = this.today()): AgRes {
    if (!this.readerOn()) return { ok: false, why: "rd_why_soon" };
    this.bytes = bytes; const r = this.look(run, "files_read_contract", day); this.bytes = null; return r;
  }
  private door(): AgDoor {
    const tools = Object.values(RD.tools).flat() as AgTool[];
    return { business: this.business, tools, read: () => null, act: (tool, _a, as) => {
      const area = AGENTS.tools[tool].area as string; let n = 0;
      if (tool === "acc_suggest_coding") n = this.lookCoding(as); else if (tool === "acc_suggest_match") n = this.lookMatches(as);
      else if (tool === "files_read_contract") return this.lookContract(as);
      else if ((RD.tools.forecast as readonly string[]).includes(tool)) n = this.lookForecast(area); else n = this.lookUnusual(area, as);
      return { ok: true, value: n };
    } };
  }
  /** A new suggestion, unless the same one is open already or a person refused it before. A changed one replaces the open one. */
  private add(o: Omit<RdSuggestion, "id" | "label" | "state" | "by" | "why" | "print">, print: string): boolean {
    const key = `${o.kind}|${o.subject}`; if (this.refused.has(`${key}|${print}`)) return false;
    const now = this.suggestions.find((s) => s.state === "open" && s.kind === o.kind && s.subject === o.subject);
    if (now?.print === print) return false; if (now) now.state = "stale";
    this.suggestions.push({ ...o, id: `SG-${++this.n}`, label: "suggestion", state: "open", by: "", why: "", print }); return true;
  }
  private codingOf(b: RdBill, s: RdSource): { r: NonNullable<ReturnType<typeof rdCoding>>; best: string; print: string } | null {
    const r = rdCoding(b, s.pastBills?.() ?? []); if (!r) return null;
    const best = r.choices[0]!.score >= RD.coding.share_bp ? r.choices[0]!.value : ""; return { r, best, print: JSON.stringify([b.supplier, b.net, b.words, r.choices.map((c) => [c.value, c.score])]) };
  }
  private lookCoding(_as: string): number {
    let n = 0;
    for (const s of this.src("acc")) for (const b of s.waitingBills?.() ?? []) { const c = this.codingOf(b, s); if (c && this.add({ kind: "coding", area: "acc", subject: b.id, title: b.supplier, basis: { used: c.r.used, of: c.r.of }, choices: c.r.choices, best: c.best }, c.print)) n++; }
    return n;
  }
  private matchOf(l: RdLine, s: RdSource): { choices: RdChoice[]; best: string; print: string } | null {
    const choices = rdMatches(l, s.open?.() ?? []); if (!choices.length) return null;
    return { choices, best: choices.length > 1 && choices[1]!.score === choices[0]!.score ? "" : choices[0]!.value, print: JSON.stringify([l.amount, l.text, choices.map((c) => [c.value, c.score])]) };
  }
  private lookMatches(_as: string): number {
    let n = 0;
    for (const s of this.src("acc")) for (const l of s.lines?.() ?? []) { const m = this.matchOf(l, s); if (m && this.add({ kind: "match", area: "acc", subject: l.id, title: l.text, basis: { used: m.choices.length, of: (s.open?.() ?? []).length }, choices: m.choices, best: m.best }, m.print)) n++; }
    return n;
  }
  private lookContract(_as: string): AgRes {
    const got = this.bytes ? this.reader.readContract(this.bytes) : null; if (!got) return { ok: false, why: "rd_why_unreadable" };
    const signs = this.agents.read(this.run, "document", got.text, this.today()).signs ?? [], body = rdNorm(got.text), terms: RdContract["terms"] = {}, quotes: RdSuggestion["quotes"] = {}, unsure: RdField[] = [];
    for (const f of RD.contract.fields) {
      const v = got.fields[f]; if (!v || !v.quote.trim() || !body.includes(rdNorm(v.quote))) { unsure.push(f); continue; }   // no words behind it: dropped, never guessed
      const whole = ["value", "notice_days", "term_months"].includes(f); if (whole ? !(typeof v.value === "number" && Number.isInteger(v.value) && v.value >= 0) : typeof v.value !== "string" || !v.value.trim()) { unsure.push(f); continue; }
      terms[f] = v.value; quotes[f] = v.quote.trim(); if (v.sure < RD.contract.sure_from_bp) unsure.push(f);
    }
    const used = Object.keys(terms).length; if (!used) return { ok: false, why: "rd_why_unreadable" };
    const ok = this.add({ kind: "contract", area: "files", subject: got.title, title: got.title, basis: { used, of: RD.contract.fields.length }, choices: [{ value: "keep", label: got.party, score: 0, why: [] }], best: "keep", contract: { title: got.title, party: got.party, text: got.text, terms }, quotes, near: Object.fromEntries(Object.entries(got.near ?? {}).filter(([f, q]) => terms[f as RdField] === undefined && q && body.includes(rdNorm(q)))), unsure, signs }, JSON.stringify([got.title, terms]));
    return { ok: true, value: ok ? 1 : 0, id: this.suggestions.at(-1)?.id ?? "" };
  }
  private lookForecast(area: string): number {
    this.forecasts = this.forecasts.filter((f) => f.area !== area); let n = 0;
    for (const s of this.src(area)) { const m = s.months?.(); if (m) { this.forecasts.push(rdForecast(m, RD.forecast.horizon_max)); n++; } } return n;
  }
  private lookUnusual(area: string, _as: string): number {
    let n = 0;
    for (const s of this.src(area)) for (const x of s.series?.() ?? []) { const u = rdUnusual(x); if (u && this.add({ kind: "unusual", area, subject: `${x.key}@${u.at}`, title: x.label, basis: { used: x.points.length - 1, of: x.points.length - 1 }, choices: [], best: "", unusual: { ...u, unit: x.unit } }, String(u.value))) n++; }
    return n;
  }

  // ---- a person decides ---------------------------------------------------------------------------------------------------------------
  private may(who: string, area: string, right: string): boolean { const p = this.agents.person(who); return !!p && p.business === this.business && agRight(p.role, area, right); }
  /** A person corrects or fills in a contract term before confirming; it then counts as theirs. */
  setTerm(id: string, field: RdField, value: string | number, who: string): RdRes {
    const s = this.get(id); if (!s?.contract || s.state !== "open") return { ok: false, why: "fa_why_state" };
    if (!this.may(who, s.area, "prepare")) return { ok: false, why: "rd_why_right" };
    if (typeof value === "number" ? !Number.isInteger(value) || value < 0 : !value.trim()) return { ok: false, why: "rd_why_term" };
    s.contract.terms[field] = value; if (s.quotes) delete s.quotes[field]; s.unsure = (s.unsure ?? []).filter((f) => f !== field); return { ok: true, id };
  }
  /** Only a person confirms, never an agent. The records are read again first; then the service's own engine does the work. */
  confirm(id: string, who: string, choice = ""): RdRes {
    const s = this.get(id); if (!s || s.state !== "open") return { ok: false, why: "fa_why_state" };
    if (!this.may(who, s.area, "prepare")) return { ok: false, why: "rd_why_right" };
    const by = this.userOf(who), pick = choice || s.best; let r: RdRes = { ok: true };
    const old = (): RdRes => { s.state = "stale"; return { ok: false, why: "rd_why_stale" }; };
    if (s.kind !== "unusual" && !s.choices.some((c) => c.value === pick)) return { ok: false, why: "rd_why_choose" };
    if (s.kind === "coding") {
      const src = this.src("acc").find((x) => x.waitingBills?.().some((b) => b.id === s.subject)), b = src?.waitingBills?.().find((x) => x.id === s.subject);
      if (!src || !b || this.codingOf(b, src)?.print !== s.print) return old(); r = src.code?.(s.subject, pick, by) ?? { ok: false, why: "fa_why_state" };
    } else if (s.kind === "match") {
      const src = this.src("acc").find((x) => x.lines?.().some((l) => l.id === s.subject)), l = src?.lines?.().find((x) => x.id === s.subject);
      if (!src || !l || this.matchOf(l, src)?.print !== s.print) return old(); const c = s.choices.find((x) => x.value === pick)!; r = src.pay?.(s.subject, c.label, c.invoices ?? [], by) ?? { ok: false, why: "fa_why_state" };
    } else if (s.kind === "contract") {
      if (s.unsure?.length) return { ok: false, why: "rd_why_unsure" }; const src = this.src("files").find((x) => x.keepContract); r = src?.keepContract?.(s.contract!, by) ?? { ok: false, why: "fa_why_state" };
    }
    if (!r.ok) return r; s.state = "confirmed"; s.by = who; return { ok: true, id: r.id ?? id };
  }
  /** Refused with a reason; the same suggestion is not made again. */
  refuse(id: string, reason: string, who: string): RdRes {
    const s = this.get(id); if (!s || s.state !== "open") return { ok: false, why: "fa_why_state" };
    if (!this.may(who, s.area, "prepare")) return { ok: false, why: "rd_why_right" };
    if (!reason.trim()) return { ok: false, why: "ct_why_reason" };
    s.state = "refused"; s.by = who; s.why = reason.trim(); this.refused.add(`${s.kind}|${s.subject}|${s.print}`); return { ok: true, id };
  }
  /** A term a person agrees with as read. */
  agree(id: string, field: RdField, who: string): RdRes { const s = this.get(id), v = s?.contract?.terms[field]; return v === undefined ? { ok: false, why: "rd_why_term" } : this.setTerm(id, field, v, who); }
}

// ---- the services as doors --------------------------------------------------------------------------------------------------------------
const rdFull = (today: string) => (m: string): boolean => m < today.slice(0, 7);
/** Every month from the first to the last full one, with 0 where nothing happened. */
const rdFill = (by: Map<string, number>, today: string): { month: string; value: number }[] => {
  const keys = [...by.keys()].filter(rdFull(today)).sort(); if (!keys.length) return []; const out: { month: string; value: number }[] = [];
  for (let m = keys[0]!; m < today.slice(0, 7); m = rdMonthAfter(m, 1)) out.push({ month: m, value: by.get(m) ?? 0 }); return out;
};
const rdBy = <T>(list: readonly T[], key: (x: T) => string): Map<string, T[]> => { const m = new Map<string, T[]>(); for (const x of list) { const k = key(x); m.set(k, [...(m.get(k) ?? []), x]); } return m; };
/** LynkAcc: past and waiting bills, bank lines, open invoices, each supplier's bills and the monthly movement of cash and bank. A
 *  confirmed bank match is recorded in LynkInv when the invoice lives there, so both stay in step; an invoice in another currency is
 *  never matched by its amount here. */
export const rdBooksDoor = (books: LiveBooks, today: () => string, labels: { cash: string }, billsIn: LiveBillsIn | null = null, inv: LiveInvoices | null = null): RdSource => ({
  area: "acc",
  pastBills: () => books.bills.filter((b) => b.state !== "rejected" && b.state !== "void" && b.approvedBy).map((b) => ({ id: b.id, supplier: b.supplier, words: b.lines.map((l) => l.item).join(" "), net: b.net, account: b.account, date: b.date })),
  waitingBills: () => (billsIn?.waiting() ?? []).filter((d) => d.fields.supplier && Number.isInteger(d.fields.net)).map((d) => ({ id: d.id, supplier: d.fields.supplier!, words: d.lines.map((l) => l.item).join(" "), net: d.fields.net!, account: "", date: d.fields.date ?? d.day })),
  code: (bill, account, by) => billsIn?.confirm(bill, account, by) ?? { ok: false, why: "fa_why_state" },
  lines: () => { const s = books.suggestions(), taken = new Set([...s.pairs.map(([l]) => l), ...s.groups.flatMap((g) => g.lines)]); return books.bank.filter((l) => books.lineOpen(l) && !taken.has(l.id)).map((l) => ({ id: l.id, date: l.date, amount: l.amount, text: `${l.ref} ${l.desc}`.trim() })); },
  open: () => books.openItems("customers").items.filter((i) => { const v = inv?.inv(i.no); return !v || v.currency === books.gl.entity.currency; }).map((i) => ({ no: i.no, party: i.party, date: i.date, open: i.open, disputed: i.disputed > 0 })),
  pay: (line, party, invoices, by) => {
    const l = books.bank.find((x) => x.id === line); if (!l) return { ok: false, why: "fa_why_state" };
    const mine = invoices.map((n) => inv?.inv(n)).filter((i) => i), before = new Set(books.entries.map((e) => e.id));
    if (inv && mine.length === invoices.length) { const r = inv.receive({ customer: mine[0]!.customer, currency: mine[0]!.currency, amount: l.amount, way: "bank", ref: l.ref || l.desc, invoices: [...invoices] }, by); if (!r.ok) return r; const c = inv.confirmReceipt(r.id!, true, by); if (!c.ok) return c; }
    else { const r = books.received({ date: l.date, amount: l.amount, way: "bank", ref: l.ref || l.desc, by, customer: party, invoices: [...invoices] }); if (!r.ok) return { ok: false, why: r.why ?? "fa_why_state" }; }
    const made = books.entries.filter((e) => !before.has(e.id)).map((e) => e.id), m = books.matchGroup([line], made); return m.ok ? { ok: true, id: made[0]! } : { ok: false, why: m.why ?? "fa_why_state" };
  },
  series: () => [...rdBy(books.bills.filter((b) => b.state !== "rejected" && b.state !== "void"), (b) => b.supplier)].map(([s, l]) => ({ key: `bill:${s}`, area: "acc", label: s, unit: "money" as const, points: [...l].sort((a, b) => a.date.localeCompare(b.date)).map((b) => ({ at: b.id, value: b.net })) })),
  months: () => { const by = new Map<string, number>(); for (const e of books.entries) if (e.kind !== "opening") for (const [a, d, c] of e.lines) if (/^10/.test(a)) by.set(e.date.slice(0, 7), (by.get(e.date.slice(0, 7)) ?? 0) + d - c); const months = rdFill(by, today()); return months.length ? { area: "acc", label: labels.cash, months } : null; },
});
/** LynkInv: how many days each customer took to pay, invoice by invoice. */
export const rdInvoicesDoor = (inv: LiveInvoices): RdSource => ({ area: "inv", series: () => {
  const out = new Map<string, { at: string; value: number; on: string }[]>();
  for (const r of inv.receipts) if (r.state === "confirmed") for (const a of r.alloc) { const i = inv.inv(a.inv); if (i?.issued) out.set(i.customer, [...(out.get(i.customer) ?? []), { at: a.inv, value: Math.round((Date.parse(r.date) - Date.parse(i.issued)) / 864e5), on: r.date }]); }
  return [...out].map(([c, p]) => ({ key: `days:${c}`, area: "inv", label: inv.customer(c)?.name ?? c, unit: "days" as const, points: p.sort((x, y) => x.on.localeCompare(y.on)).map(({ at, value }) => ({ at, value })) }));
} });
/** LynkCRM: the value won each month, in the business's own currency only (another currency is never converted by guess). */
export const rdDealsDoor = (D: LiveDeals, today: () => string, currency: () => string, labels: { sales: string }): RdSource => ({ area: "crm", months: () => {
  const by = new Map<string, number>(); for (const d of D.deals) { const w = d.reviews.find((r) => r.outcome === "won"); if (w && d.stage === "won" && d.currency === currency()) by.set(w.at.slice(0, 7), (by.get(w.at.slice(0, 7)) ?? 0) + d.amount); }
  const months = rdFill(by, today()); return months.length ? { area: "crm", label: labels.sales, months } : null;
} });
/** LynkFiles: a confirmed contract becomes a draft there, with the document's own words as its text. */
export const rdContractsDoor = (C: LiveContracts): RdSource => ({ area: "files", keepContract: (o, by) => {
  const id = `read-${C.contracts.length + 1}`, c = C.saveClause(id, o.title, o.text); if (!c.ok) return c; const t = o.terms;
  return C.draft({ kind: "master", title: o.title, account: o.party, clauses: [id], terms: { start: String(t.start ?? ""), end: String(t.end ?? ""), value: Number(t.value), currency: String(t.currency ?? ""), renewal: t.renewal === "auto" ? "auto" : "manual", notice_days: Number(t.notice_days), term_months: Number(t.term_months) } }, by);
} });
/** LynkStock: how much of each item leaves in a week (whole thousandths of its unit). */
export const rdStockDoor = (S: LiveStock, today: () => string): RdSource => ({ area: "stock", series: () => rdWeekly(S.moves.filter((m) => ["deliver", "sale", "to_production"].includes(m.kind)).map((m) => ({ key: m.sku, day: m.day, value: Math.abs(m.qty) })), today()).map(([sku, points]) => ({ key: `use:${sku}`, area: "stock", label: S.items.find((i) => i.sku === sku)?.name ?? sku, unit: "quantity" as const, points })) });
/** LynkProj: what each project cost in a week. */
export const rdProjectsDoor = (P: LivePortfolio, today: () => string, name: (project: string) => string): RdSource => ({ area: "project", series: () => rdWeekly(P.actuals.map((a) => ({ key: a.project, day: a.day, value: a.amount })), today()).map(([p, points]) => ({ key: `cost:${p}`, area: "project", label: name(p), unit: "money" as const, points })) });
/** LynkHR: the average minutes a person worked in a week, for each team; the engine shows it only for five people or more. */
export const rdTimeDoor = (P: LivePay, team: (person: string) => string): RdSource => ({ area: "hr", series: () => [...rdBy(P.sheets.filter((s) => s.state === "approved"), (s) => team(s.person))].filter(([t]) => t).map(([t, list]) => {
  const weeks = [...rdBy(list, (s) => s.week)].sort(([a], [b]) => a.localeCompare(b)).map(([at, l]) => ({ at, people: new Set(l.map((s) => s.person)).size, value: rdRound(l.reduce((n, s) => n + s.lines.reduce((m, x) => m + x.minutes, 0), 0), new Set(l.map((s) => s.person)).size) }));
  return { key: `time:${t}`, area: "hr", label: t, unit: "minutes" as const, people: Math.min(...weeks.map((w) => w.people)), points: weeks.map(({ at, value }) => ({ at, value })) };
}) });
/** Full weeks (Monday to Sunday) from the first with a movement, 0 where nothing moved; the running week waits. */
function rdWeekly(list: readonly { key: string; day: string; value: number }[], today: string): [string, { at: string; value: number }[]][] {
  const mon = (d: string): string => { const t = Date.parse(`${d}T00:00:00Z`), n = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - n * 864e5).toISOString().slice(0, 10); }, now = mon(today);
  return [...rdBy(list, (x) => x.key)].map(([k, l]) => { const by = new Map<string, number>(); for (const x of l) by.set(mon(x.day), (by.get(mon(x.day)) ?? 0) + x.value); const out: { at: string; value: number }[] = []; for (let w = [...by.keys()].sort()[0]!; w < now; w = mon(new Date(Date.parse(`${w}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10))) out.push({ at: w, value: by.get(w) ?? 0 }); return [k, out]; });
}
