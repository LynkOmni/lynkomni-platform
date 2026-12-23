/** LynkAcc's tax returns (enterprise step 11, Johnny's ERP-12B, requirement TAX-003; rules in catalog/gl.v1.json tax_returns): a
 *  return prepared from the books, agreed with the tax accounts, reviewed by a second person and filed only through the country's
 *  signed tax filing connection. The business registers for a tax in a country with its own tax accounts, tax codes and the boxes of
 *  its return; no country, rate, box or authority is written here. Every journal that touches a registration's tax accounts gets tax
 *  lines that add up to its tax to the minor unit, so the boxes always trace to journals. Only the authority's answer, written by
 *  the cloud, moves a filed return on. The filing connection is a door (TaxFiling; ledger item tax_filing). */
import { GL } from "./gl.generated.js";
import type { LiveBooks, Posted } from "./acclive.js";
import type { Line } from "./books.js";
import type { TaxBook } from "./taxlive.js";
import { mulDiv } from "./books.js";
import { glDayOk } from "./glcore.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const TXR = GL.tax_returns;
export type TrState = (typeof TXR.states)[number];
export type TrSide = (typeof TXR.sides)[number];
export interface TrRes { ok: boolean; why?: string; id?: string }
export interface TrBox { id: string; name: string; takes: (typeof TXR.takes)[number]; side: TrSide; codes: string[] }
/** A total adds boxes and earlier totals, each with its sign. */
export interface TrTotal { id: string; name: string; sum: [string, 1 | -1][] }
export interface TrReg { id: string; country: string; number: string; period: (typeof TXR.periods)[number]; start: string; out: string[]; inp: string[]; owed: string; codes: string[];
  plainSale: string; plainBuy: string; boxes: TrBox[]; totals: TrTotal[]; due: string; by: string }
/** One tax line of a journal: signed (a credit note is negative). self names the output account a self-assessed purchase also posts to. */
export interface TrLine { id: string; reg: string; entry: string; side: TrSide; day: string; doc: string; code: string; net: number; tax: number; account: string; self: string; src: "document" | "plain" | "person"; by: string }
export interface TrRecon { account: string; ledger: number; lines: number; diff: number }
export interface TrFigures { lines: string[]; boxes: Record<string, number>; totals: Record<string, number>; recon: TrRecon[]; uncoded: string[]; late: number; hash: string }
export interface TrReturn extends TrFigures { id: string; reg: string; from: string; to: string; version: number; state: TrState; layout: { boxes: TrBox[]; totals: TrTotal[]; due: string };
  preparedBy: string; reviewedBy: string | null; filedBy: string | null; submission: string; receipt: string; failed: string; back: string; outsideRef: string; settled: string | null }
export interface TrLog { at: string; what: (typeof TXR.log)[number]; ref: string; by: string }
export interface TrPayload { id: string; country: string; number: string; from: string; to: string; boxes: { id: string; amount: number }[] }
/** The tax filing connection. It answers "pending"; the authority's real answer reaches the cloud as a signed notice. */
export interface TaxFiling { submit(p: TrPayload): { ok: boolean; state?: string } }
/** SANDBOX: takes a return for the countries put in it and never claims the authority accepted anything. */
export class SandboxTaxFiling implements TaxFiling {
  countries: string[] = []; got: TrPayload[] = [];
  submit(p: TrPayload): { ok: boolean; state?: string } {
    if (!p.id || !p.number || !this.countries.includes(p.country) || p.boxes.some((b) => !Number.isSafeInteger(b.amount))) return { ok: false };
    this.got.push(JSON.parse(JSON.stringify(p)) as TrPayload); return { ok: true, state: "pending" };
  }
}
const trKey = (id: string): string => `tax:${id}`;
/** The last day of a period that starts on the first of a month. */
export const trPeriodEnd = (from: string, period: string): string => new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1 + (period === "month" ? 1 : period === "quarter" ? 3 : 12), 0)).toISOString().slice(0, 10);
const trNextDay = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const trId = (s: string): boolean => /^[A-Za-z0-9_.-]{1,12}$/.test(s);

export class LiveTaxReturns {
  regs: TrReg[] = []; lines: TrLine[] = []; returns: TrReturn[] = []; log: TrLog[] = [];
  /** Sales without tax that belong in no return, each with its reason. */
  skipped: Record<string, { reason: string; by: string }> = {};
  private n = 0;
  /** `available` says whether a tax filing connection is signed in that country; `today` is the business's day. */
  constructor(private books: LiveBooks, private tax: TaxBook, private people: readonly { id: string; role: string }[], private door: TaxFiling, private today: () => string, public available: (country: string) => boolean = () => true) {}
  private role = (who: string): string => this.people.find((p) => p.id === who)?.role ?? "";
  private may = (who: string, roles: readonly string[]): boolean => roles.includes(this.role(who));
  private note(what: TrLog["what"], ref: string, by: string): void { this.log.push({ at: this.today(), what, ref, by }); }
  reg = (id: string): TrReg | undefined => this.regs.find((r) => r.id === id);
  ret = (id: string): TrReturn | undefined => this.returns.find((r) => r.id === id);
  private regOfCode = (code: string): TrReg | undefined => this.regs.find((r) => r.codes.includes(code));
  private closed = (r: TrReturn): boolean => (TXR.closed as readonly string[]).includes(r.state);
  /** The open return of a registration (anything not closed), if there is one. */
  open = (reg: string): TrReturn | undefined => this.returns.find((r) => r.reg === reg && !this.closed(r));

  // ---- registrations --------------------------------------------------------------------------------------------------------
  /** Registers for a tax in a country: the tax number, how often it files, its tax accounts, the account owed to the authority and
   *  its tax codes. An account or a code belongs to one registration only. */
  register(o: { id: string; country: string; number: string; period: string; start: string; out: string[]; inp: string[]; owed: string; codes: string[]; plainSale?: string; plainBuy?: string }, by: string): TrRes {
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    if (!/^[A-Z0-9-]{2,12}$/.test(o.id) || this.reg(o.id) || !/^[A-Z]{2}$/.test(o.country) || !o.number.trim()) return { ok: false, why: "vr_why_registration" };
    if (!(TXR.periods as readonly string[]).includes(o.period) || !glDayOk(o.start) || !o.start.endsWith("-01")) return { ok: false, why: "vr_why_registration" };
    const accts = [...o.out, ...o.inp, o.owed];
    if (!o.out.length || new Set(accts).size !== accts.length || accts.some((a) => !this.books.isAccount(a))) return { ok: false, why: "acl_why_account" };
    if (accts.some((a) => this.regs.some((r) => [...r.out, ...r.inp, r.owed].includes(a))) || o.codes.some((c) => this.regOfCode(c))) return { ok: false, why: "vr_why_taken" };
    if (!o.codes.length || new Set(o.codes).size !== o.codes.length) return { ok: false, why: "tx_why_code" };
    for (const c of o.codes) {
      const k = this.tax.code(c);
      if (!k) return { ok: false, why: "tx_why_code" };
      if ((k.kind === "standard" || k.kind === "reduced") && !o.out.includes(k.account) && !o.inp.includes(k.account)) return { ok: false, why: "acl_why_account" };
    }
    const ps = o.plainSale ?? "", pb = o.plainBuy ?? "";
    if ((ps && !(o.codes.includes(ps) && o.out.includes(this.tax.code(ps)!.account))) || (pb && !(o.codes.includes(pb) && o.inp.includes(this.tax.code(pb)!.account)))) return { ok: false, why: "tx_why_code" };
    this.regs.push({ id: o.id, country: o.country, number: o.number.trim(), period: o.period as TrReg["period"], start: o.start, out: [...o.out], inp: [...o.inp], owed: o.owed, codes: [...o.codes], plainSale: ps, plainBuy: pb, boxes: [], totals: [], due: "", by });
    this.note("registered", o.id, by); return { ok: true, id: o.id };
  }
  /** The boxes of the return: each takes the net or the tax of the codes it names, on sales or on purchases; totals add boxes up,
   *  and one total is the amount owed. Not changed while a return is past draft. */
  setLayout(regId: string, boxes: TrBox[], totals: TrTotal[], due: string, by: string): TrRes {
    const g = this.reg(regId);
    if (!g) return { ok: false, why: "vr_why_registration" };
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    const o = this.open(regId);
    if (o && o.state !== "draft") return { ok: false, why: "vr_why_open" };
    const ids = [...boxes.map((b) => b.id), ...totals.map((t) => t.id)];
    if (!boxes.length || boxes.length > TXR.max_boxes || new Set(ids).size !== ids.length || ids.some((i) => !trId(i)) || [...boxes, ...totals].some((x) => !x.name.trim())) return { ok: false, why: "vr_why_layout" };
    if (boxes.some((b) => !(TXR.takes as readonly string[]).includes(b.takes) || !(TXR.sides as readonly string[]).includes(b.side) || !b.codes.length || b.codes.some((c) => !g.codes.includes(c)))) return { ok: false, why: "vr_why_layout" };
    const known = new Set(boxes.map((b) => b.id));
    for (const t of totals) { if (!t.sum.length || t.sum.some(([i, s]) => !known.has(i) || (s !== 1 && s !== -1))) return { ok: false, why: "vr_why_layout" }; known.add(t.id); }
    if (!totals.some((t) => t.id === due)) return { ok: false, why: "vr_why_layout" };
    g.boxes = JSON.parse(JSON.stringify(boxes)) as TrBox[]; g.totals = JSON.parse(JSON.stringify(totals)) as TrTotal[]; g.due = due;
    this.note("layout", regId, by); return { ok: true, id: regId };
  }

  // ---- tax lines ------------------------------------------------------------------------------------------------------------
  /** What a journal moved on a tax account: output accounts count credits, input accounts debits. */
  private moved(e: Posted, account: string, out: boolean): number { return e.lines.reduce((s, [a, d, c]) => (a === account ? s + (out ? c - d : d - c) : s), 0); }
  private touches = (e: Posted, g: TrReg): boolean => e.lines.some(([a]) => g.out.includes(a) || g.inp.includes(a));
  /** A journal that settles a return is never part of one. */
  private settles = (e: Posted): boolean => this.returns.some((r) => this.books.gl.posted(trKey(r.id)) === e.id);
  /** Lines fit a journal when, on every tax account of the registration, they add up to exactly what the journal moved. */
  private fits(e: Posted, g: TrReg, ls: readonly TrLine[]): boolean {
    return g.out.every((a) => ls.reduce((s, l) => s + ((l.side === "sale" && l.account === a) || l.self === a ? l.tax : 0), 0) === this.moved(e, a, true))
      && g.inp.every((a) => ls.reduce((s, l) => s + (l.side === "purchase" && l.account === a ? l.tax : 0), 0) === this.moved(e, a, false));
  }
  linesOf = (entry: string, reg?: string): TrLine[] => this.lines.filter((l) => l.entry === entry && (!reg || l.reg === reg));
  /** Lines already in a return that is past draft never change. */
  private locked = (entry: string, reg: string): boolean => this.returns.some((r) => r.reg === reg && r.state !== "draft" && r.lines.some((id) => this.lines.find((l) => l.id === id)?.entry === entry));
  private put(e: Posted, g: TrReg, side: TrSide, items: readonly { code: string; net: number; tax: number; self?: string }[], src: TrLine["src"], by: string): TrRes {
    if (this.locked(e.id, g.id)) return { ok: false, why: "vr_why_closed" };
    const ls: TrLine[] = [];
    for (const i of items) {
      const k = this.tax.code(i.code), charges = !!k && (k.kind === "standard" || k.kind === "reduced");
      if (!k || !g.codes.includes(i.code) || !Number.isSafeInteger(i.net) || !Number.isSafeInteger(i.tax) || !i.net) return { ok: false, why: "tx_why_code" };
      if (charges && (side === "sale" ? !g.out.includes(k.account) : !g.inp.includes(k.account))) return { ok: false, why: "vr_why_side" };
      if (i.self && (side !== "purchase" || !g.out.includes(i.self))) return { ok: false, why: "vr_why_side" };
      ls.push({ id: `TL-${1000 + ++this.n}`, reg: g.id, entry: e.id, side, day: e.date, doc: e.ref || `#${e.no}`, code: i.code, net: i.net, tax: charges ? i.tax : 0, account: charges ? k.account : "", self: i.self ?? "", src, by });
    }
    if (!ls.length || !this.fits(e, g, ls)) return { ok: false, why: "vr_why_differs" };
    this.lines = [...this.lines.filter((l) => !(l.entry === e.id && l.reg === g.id)), ...ls]; delete this.skipped[e.id];
    return { ok: true, id: e.id };
  }
  private entry = (idOrRef: string): Posted | undefined => this.books.entries.find((e) => e.id === idOrRef) ?? this.books.entries.find((e) => e.ref === idOrRef && !this.linesOf(e.id).length);
  /** Tax lines handed over with a selling or buying document (its own codes, nets and taxes, signed). */
  take(idOrRef: string, side: TrSide, parts: readonly { code: string; net: number; tax: number }[]): TrRes {
    const e = this.entry(idOrRef), g = parts[0] ? this.regOfCode(parts[0].code) : undefined;
    if (!e || !g || parts.some((p) => !g.codes.includes(p.code))) return { ok: false, why: "tx_why_code" };
    return this.put(e, g, side, parts, "document", "documents");
  }
  /** A person names the codes of a journal: the tax is worked out from each net at the rate in force on the journal's day and must
   *  be the journal's own tax. A purchase the buyer accounts for (self) counts on the output account too. */
  code(entryId: string, side: TrSide, items: readonly { code: string; net: number; self?: string }[], by: string): TrRes {
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    const e = this.books.entries.find((x) => x.id === entryId), g = items[0] ? this.regOfCode(items[0].code) : undefined;
    if (!e || !g) return { ok: false, why: "tx_why_code" };
    const worked: { code: string; net: number; tax: number; self?: string }[] = [];
    for (const i of items) {
      if (!Number.isSafeInteger(i.net) || !i.net) return { ok: false, why: "tx_why_code" };
      const r = this.tax.line(Math.abs(i.net), [i.code], e.date);
      if (r.why || !r.parts[0]) return { ok: false, why: r.why ?? "tx_why_code" };
      worked.push({ code: i.code, net: i.net, tax: Math.sign(i.net) * r.parts[0].tax, ...(i.self ? { self: i.self } : {}) });
    }
    const r = this.put(e, g, side, worked, "person", by);
    if (r.ok) this.note("coded", e.id, by);
    return r;
  }
  /** Takes a person's or the usual code off a journal again (never once its return is past draft). */
  uncode(entryId: string, by: string): TrRes {
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    const ls = this.linesOf(entryId);
    if (!ls.length || ls.some((l) => l.src === "document")) return { ok: false, why: "fa_why_state" };
    if (ls.some((l) => this.locked(entryId, l.reg))) return { ok: false, why: "vr_why_closed" };
    this.lines = this.lines.filter((l) => l.entry !== entryId); this.asked.add(entryId); this.note("uncoded", entryId, by); return { ok: true, id: entryId };
  }
  /** Journals a person took the usual code off: the usual code is not put back by itself. */
  private asked = new Set<string>();
  /** A sale without tax that belongs in no return (outside the tax altogether), with the reason. */
  outside(entryId: string, reason: string, by: string): TrRes {
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    if (!reason.trim()) return { ok: false, why: "fa_why_reason" };
    const e = this.books.entries.find((x) => x.id === entryId);
    if (!e || this.linesOf(entryId).length || this.regs.some((g) => this.touches(e, g))) return { ok: false, why: "fa_why_state" };
    this.skipped[entryId] = { reason: reason.trim(), by }; this.note("outside_tax", entryId, by); return { ok: true, id: entryId };
  }
  /** Gives journals their lines where it can be told without a person: a reversal mirrors what it reverses, and a simple document
   *  with one tax line takes the registration's usual code when its tax is exactly that code's tax on its net. */
  scan(): void {
    for (const e of this.books.entries) {
      if (!this.books.inLedger(e) || this.settles(e)) continue;
      for (const g of this.regs) {
        if (!this.touches(e, g) || this.linesOf(e.id, g.id).length || this.asked.has(e.id)) continue;
        const was = e.reverses ? this.linesOf(e.reverses, g.id) : [];
        if (was.length) { this.put(e, g, was[0]!.side, was.map((l) => ({ code: l.code, net: -l.net, tax: -l.tax, ...(l.self ? { self: l.self } : {}) })), "document", "documents"); continue; }
        const out = g.out.filter((a) => this.moved(e, a, true)), inp = g.inp.filter((a) => this.moved(e, a, false));
        const side: TrSide | null = out.length === 1 && !inp.length ? "sale" : inp.length === 1 && !out.length ? "purchase" : null, plain = side === "sale" ? g.plainSale : side === "purchase" ? g.plainBuy : "";
        if (!side || !plain || this.tax.code(plain)!.account !== (side === "sale" ? out[0] : inp[0])) continue;
        const t = this.moved(e, side === "sale" ? out[0]! : inp[0]!, side === "sale"), gross = e.lines.reduce((s, [, d]) => s + d, 0), net = gross - Math.abs(t), rate = this.tax.rateOn(plain, e.date);
        if (rate !== null && net > 0 && mulDiv(net, rate, 10000) === Math.abs(t)) this.put(e, g, side, [{ code: plain, net: Math.sign(t) * net, tax: t }], "plain", "documents");
      }
    }
  }
  /** Sales without tax, dated up to a day, that nobody has coded or marked as outside the tax. */
  untaxedSales(to: string): Posted[] {
    const first = this.regs.map((g) => g.start).sort()[0];
    if (!first) return [];
    const income = (e: Posted): boolean => e.lines.some(([a]) => this.books.chart()[a]?.type === "income");
    return this.books.entries.filter((e) => e.date >= first && e.date <= to && this.books.inLedger(e) && (TXR.sale_kinds as readonly string[]).includes(e.kind) && income(e)
      && !this.regs.some((g) => this.touches(e, g)) && !this.linesOf(e.id).length && !this.skipped[e.id]);
  }

  // ---- returns --------------------------------------------------------------------------------------------------------------
  /** The figures of a return as the books stand now. */
  private work(r: { id: string; reg: string; from: string; to: string }, layout: TrReturn["layout"]): TrFigures {
    this.scan();
    const g = this.reg(r.reg)!, elsewhere = new Set(this.returns.filter((x) => x.reg === r.reg && x.id !== r.id).flatMap((x) => x.lines));
    const ls = this.lines.filter((l) => l.reg === g.id && l.day <= r.to && !elsewhere.has(l.id)).sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
    const covered = new Set(this.lines.filter((l) => elsewhere.has(l.id)).map((l) => l.entry));
    const inScope = this.books.entries.filter((e) => e.date <= r.to && this.books.inLedger(e) && !this.settles(e) && this.touches(e, g) && !covered.has(e.id));
    // a journal and its reversal, both in the period's reach and neither coded, cancel: together they moved nothing
    const twin = (e: Posted): Posted | undefined => { const o = e.reversedBy ?? e.reverses; return o ? inScope.find((x) => x.id === o) : undefined; };
    const mine = inScope.filter((e) => { const o = twin(e); return !(o && !this.linesOf(e.id, g.id).length && !this.linesOf(o.id, g.id).length); });
    const boxes: Record<string, number> = {}, totals: Record<string, number> = {};
    for (const b of layout.boxes) boxes[b.id] = ls.reduce((s, l) => s + (l.side === b.side && b.codes.includes(l.code) ? (b.takes === "net" ? l.net : l.tax) : 0), 0);
    for (const t of layout.totals) totals[t.id] = t.sum.reduce((s, [i, sign]) => s + sign * (boxes[i] ?? totals[i] ?? 0), 0);
    const recon: TrRecon[] = [...g.out.map((a) => [a, true] as const), ...g.inp.map((a) => [a, false] as const)].map(([a, out]) => {
      const ledger = mine.reduce((s, e) => s + this.moved(e, a, out), 0);
      const lines = ls.reduce((s, l) => s + ((out ? (l.side === "sale" && l.account === a) || l.self === a : l.side === "purchase" && l.account === a) ? l.tax : 0), 0);
      return { account: a, ledger, lines, diff: ledger - lines };
    });
    const uncoded = [...mine.filter((e) => !this.linesOf(e.id, g.id).length), ...this.untaxedSales(r.to)].map((e) => e.id);
    const hash = shaHex(sha256(shaUtf8(JSON.stringify({ reg: g.id, number: g.number, from: r.from, to: r.to, boxes, totals, recon, uncoded, lines: ls.map((l) => [l.id, l.code, l.net, l.tax]) }))));
    return { lines: ls.map((l) => l.id), boxes, totals, recon, uncoded, late: ls.filter((l) => l.day < r.from).length, hash };
  }
  /** The next period of a registration: straight after the last return, or from its start. */
  nextPeriod(regId: string): { from: string; to: string } | null {
    const g = this.reg(regId); if (!g) return null;
    const last = this.returns.filter((r) => r.reg === regId).at(-1), from = last ? trNextDay(last.to) : g.start;
    return { from, to: trPeriodEnd(from, g.period) };
  }
  /** Prepares the next return of a registration, only once its period has ended and no other return of it is open. */
  prepare(regId: string, by: string): TrRes {
    const g = this.reg(regId), p = this.nextPeriod(regId);
    if (!g || !p) return { ok: false, why: "vr_why_registration" };
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    if (!g.boxes.length) return { ok: false, why: "vr_why_layout" };
    if (this.open(regId)) return { ok: false, why: "vr_why_open" };
    if (p.to >= this.today()) return { ok: false, why: "vr_why_not_ended" };
    const id = `TR-${1000 + ++this.n}`, layout = JSON.parse(JSON.stringify({ boxes: g.boxes, totals: g.totals, due: g.due })) as TrReturn["layout"];
    this.returns.push({ id, reg: regId, ...p, version: 1, state: "draft", layout, ...this.work({ id, reg: regId, ...p }, layout), preparedBy: by, reviewedBy: null, filedBy: null, submission: "", receipt: "", failed: "", back: "", outsideRef: "", settled: null });
    this.note("prepared", id, by); return { ok: true, id };
  }
  /** Works a draft out again from the books as they stand (and with the registration's boxes as they are now). */
  refresh(id: string): TrRes {
    const r = this.ret(id), g = r && this.reg(r.reg);
    if (!r || !g || r.state !== "draft") return { ok: false, why: "fa_why_state" };
    r.layout = JSON.parse(JSON.stringify({ boxes: g.boxes, totals: g.totals, due: g.due })) as TrReturn["layout"];
    Object.assign(r, this.work(r, r.layout)); return { ok: true, id };
  }
  /** What stops a draft from going for review: journals still to code, or tax accounts that do not agree. */
  problem(id: string): string | null {
    const r = this.ret(id);
    return !r ? "fa_why_state" : r.uncoded.length ? "vr_why_uncoded" : r.recon.some((x) => x.diff) ? "vr_why_differs" : null;
  }
  sendForReview(id: string, by: string): TrRes {
    const r = this.ret(id);
    if (!r || r.state !== "draft") return { ok: false, why: "fa_why_state" };
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    this.refresh(id);
    const bad = this.problem(id);
    if (bad) return { ok: false, why: bad };
    r.state = "in_review"; r.preparedBy = by; r.back = ""; this.note("sent_for_review", id, by); return { ok: true, id };
  }
  /** The review, by someone who did not prepare it. If the books changed since it was sent, it goes back to draft. */
  review(id: string, ok: boolean, by: string, reason = ""): TrRes {
    const r = this.ret(id);
    if (!r || r.state !== "in_review") return { ok: false, why: "fa_why_state" };
    if (!this.may(by, TXR.review_roles)) return { ok: false, why: "fa_why_role" };
    if (by === r.preparedBy) return { ok: false, why: "acl_why_own" };
    if (!ok) { if (!reason.trim()) return { ok: false, why: "fa_why_reason" }; r.state = "draft"; r.back = reason.trim(); this.note("sent_back", id, by); return { ok: true, id }; }
    if (this.work(r, r.layout).hash !== r.hash) { r.state = "draft"; this.refresh(id); this.note("sent_back", id, "books"); return { ok: false, why: "vr_why_changed" }; }
    r.state = "approved"; r.reviewedBy = by; this.note("approved", id, by); return { ok: true, id };
  }
  private payload(r: TrReturn): TrPayload {
    const g = this.reg(r.reg)!;
    return { id: `${r.id}.${r.version}`, country: g.country, number: g.number, from: r.from, to: r.to, boxes: [...r.layout.boxes.map((b) => ({ id: b.id, amount: r.boxes[b.id] ?? 0 })), ...r.layout.totals.map((t) => ({ id: t.id, amount: r.totals[t.id] ?? 0 }))] };
  }
  /** A person files an approved return through the country's tax filing connection. Refused where none is signed. */
  file(id: string, by: string): TrRes {
    const r = this.ret(id), g = r && this.reg(r.reg);
    if (!r || !g || r.state !== "approved") return { ok: false, why: "fa_why_state" };
    if (!this.may(by, TXR.file_roles)) return { ok: false, why: "fa_why_role" };
    const p = this.payload(r);
    if (!this.available(g.country) || !this.door.submit(p).ok) { this.note("file_refused", id, by); return { ok: false, why: "vr_soon" }; }
    r.state = "sent"; r.filedBy = by; r.submission = p.id; this.note("filed", id, by); return { ok: true, id };
  }
  /** The authority's answer, written by the cloud alone. The state only moves forward; a repeat changes nothing. */
  answer(id: string, a: { state: string; receipt?: string; reason?: string }): TrRes {
    const r = this.ret(id), order = ["sent", "accepted", "confirmed"];
    if (!r || !(TXR.answers as readonly string[]).includes(a.state)) return { ok: false, why: "fa_why_state" };
    if (r.state === a.state) return { ok: true, id };
    if (!(r.state === "sent" || r.state === "accepted")) return { ok: false, why: "fa_why_state" };
    if (a.state === "failed") { r.state = "failed"; r.failed = (a.reason ?? "").trim(); }
    else {
      if (order.indexOf(a.state) < order.indexOf(r.state) || (a.state === "confirmed" && !(a.receipt ?? "").trim())) return { ok: false, why: "fa_why_state" };
      r.state = a.state as TrState; if (a.receipt) r.receipt = a.receipt.trim();
    }
    this.note("answered", id, "cloud"); return { ok: true, id };
  }
  /** Where no connection is signed the business files the approved return itself and records the authority's reference. It is
   *  shown as recorded by the business, never as filed by LynkOmni. */
  recordOutside(id: string, ref: string, by: string): TrRes {
    const r = this.ret(id), g = r && this.reg(r.reg);
    if (!r || !g || r.state !== "approved") return { ok: false, why: "fa_why_state" };
    if (!this.may(by, TXR.file_roles)) return { ok: false, why: "fa_why_role" };
    if (!ref.trim()) return { ok: false, why: "vr_why_ref" };
    r.state = "outside"; r.outsideRef = ref.trim(); r.filedBy = by; this.note("recorded_outside", id, by); return { ok: true, id };
  }
  /** A return the authority refused is prepared again as a new version and goes through review again. */
  again(id: string, reason: string, by: string): TrRes {
    const r = this.ret(id);
    if (!r || r.state !== "failed") return { ok: false, why: "fa_why_state" };
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    if (!reason.trim()) return { ok: false, why: "fa_why_reason" };
    r.state = "draft"; r.version += 1; r.back = reason.trim(); r.reviewedBy = null; r.filedBy = null; r.submission = ""; this.refresh(id);
    this.note("prepared_again", id, by); return { ok: true, id };
  }
  /** Moves a closed return's tax to the account owed to the authority: one journal, once, for a second person to approve. */
  settle(id: string, by: string): TrRes {
    const r = this.ret(id), g = r && this.reg(r.reg);
    if (!r || !g || !this.closed(r) || r.settled) return { ok: false, why: "fa_why_state" };
    if (!this.may(by, TXR.prepare_roles)) return { ok: false, why: "fa_why_role" };
    const ls: Line[] = []; let owed = 0;
    for (const x of r.recon) {
      if (!x.lines) continue;
      const out = g.out.includes(x.account), debit = out ? x.lines : -x.lines;
      ls.push(debit > 0 ? [x.account, debit, 0] : [x.account, 0, -debit]); owed += debit;
    }
    if (!ls.length) return { ok: false, why: "fa_why_state" };
    if (owed) ls.push(owed > 0 ? [g.owed, 0, owed] : [g.owed, -owed, 0]);
    const p = this.books.sendKeyed({ date: this.today(), lines: ls, ref: `${g.id} ${r.from} ${r.to}`, by, key: trKey(r.id), src: "tax_return" });
    if (!p.ok) return { ok: false, why: p.why ?? "fa_why_state" };
    r.settled = p.id ?? ""; this.note("settled", id, by); return { ok: true, id: p.id ?? id };
  }
}
/** The sales engine's door: every invoice of LynkAcc's order to cash hands its own tax parts over (handed in, never imported). */
export function trFromSales(x: LiveTaxReturns, invoices: readonly { no: string; entry: string; lines: readonly { parts: readonly { code: string; net: number; tax: number }[] }[] }[]): number {
  let n = 0;
  for (const i of invoices) {
    if (x.linesOf(i.entry).length) continue;
    const parts = i.lines.flatMap((l) => l.parts.map((p) => ({ code: p.code, net: p.net, tax: p.tax }))).filter((p) => p.net);
    if (parts.length && x.take(i.entry || i.no, "sale", parts).ok) n++;
  }
  return n;
}
