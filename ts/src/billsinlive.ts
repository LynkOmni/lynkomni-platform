/** Bills that arrive by e-invoice or as a photo of paper (enterprise step 11; catalog/p2p.v1.json bills_in; Johnny's ERP-02B, AP-002).
 *  Either becomes a draft a person checks. Nothing reaches the books before a person confirms, and a confirmed draft goes through
 *  LiveAP's own duplicate check, three-way match and approval, exactly like a bill typed by hand. An e-invoice's figures are never
 *  changed here; what the reader read from a photo is a suggestion kept beside what the person confirmed. The same e-invoice or the
 *  same file is taken once. services/document_reading_partners.py and services/einvoice.py are the Python references. */
import { P2P } from "./p2p.generated.js";
import type { BillLine } from "./acclive.js";
import type { LiveAP } from "./aplive.js";
import type { LiveSuppliers } from "./suplive.js";
import { fileHash } from "./glbank.js";
import { sniffType } from "./drivers.js";
import { mulDiv } from "./books.js";

const BI = (P2P as unknown as { bills_in: { sources: string[]; states: string[]; photo_types: string[]; photo_max_bytes: number; fields: string[]; e_invoice_fixed: string[]; sure_from_bp: number; refuse_reasons: string[]; log: string[] } }).bills_in;
export const BILLS_IN = BI;
export type BiField = "supplier" | "number" | "date" | "currency" | "net" | "tax_bp" | "total";
/** A bill's figures as they stand on the document: whole minor units, the tax rate in basis points. */
export interface BiFields { supplier?: string; number?: string; date?: string; currency?: string; net?: number; tax_bp?: number; total?: number }
/** A supplier's e-invoice as the network hands it over. The supplier is named by its tax number. */
export interface BiEDoc { id: string; supplier_tax_id: string; number: string; date: string; currency: string; net: number; tax_bp: number; total: number; lines?: { item: string; po: string; qty: number; price: number }[] }
/** The network's inbox for this business (provider ledger e_invoice_network). */
export interface EInvoiceInbox { receive(): BiEDoc[] }
export class SandboxEInvoiceInbox implements EInvoiceInbox { waiting: BiEDoc[] = []; receive(): BiEDoc[] { const out = this.waiting; this.waiting = []; return out; } }
/** The document reading partner (provider ledger document_reading): suggested fields, each with how sure it is in basis points. */
export interface DocReader { read(bytes: Uint8Array): { ok: boolean; fields?: BiFields; sure?: Partial<Record<BiField, number>>; reason?: string } }
/** SANDBOX: gives back only what a test or the labelled sample put in for that exact file; any other file is unreadable. */
export class SandboxDocReader implements DocReader {
  private answers = new Map<string, { fields: BiFields; sure: Partial<Record<BiField, number>> }>();
  put(bytes: Uint8Array, fields: BiFields, sure: Partial<Record<BiField, number>>): void { this.answers.set(fileHash(bytes), { fields: { ...fields }, sure: { ...sure } }); }
  read(bytes: Uint8Array): { ok: boolean; fields?: BiFields; sure?: Partial<Record<BiField, number>>; reason?: string } {
    const a = this.answers.get(fileHash(bytes)); return a ? { ok: true, fields: { ...a.fields }, sure: { ...a.sure } } : { ok: false, reason: "unreadable" };
  }
}
export interface BiDraft { id: string; source: "e_invoice" | "photo"; doc: string; /** What arrived or was read, never changed afterwards. */ read: BiFields; /** What the person will confirm. */ fields: BiFields;
  sure: Partial<Record<BiField, number>>; lines: BillLine[]; /** Fields a person has typed or confirmed themselves. */ checked: BiField[]; state: "to_check" | "confirmed" | "refused"; why: string; by: string; bill: string | null; held: boolean; day: string }
export interface BiRes { ok: boolean; why?: string; id?: string; held?: boolean }
export interface BiLog { day: string; kind: string; draft: string; by: string; note: string }
const biWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

export class LiveBillsIn {
  drafts: BiDraft[] = []; log: BiLog[] = []; private seen = new Set<string>(); private n = 0;
  constructor(public people: readonly { id: string; role: string }[], private ap: LiveAP, private sups: LiveSuppliers, private reader: DocReader, private inbox: EInvoiceInbox, private today: () => string, public readerOn: () => boolean = () => false) {}   // readerOn: the reader is signed in this country
  private known(by: string): boolean { return this.people.some((p) => p.id === by); }
  private note(kind: string, draft: string, by: string, note = ""): void { this.log.push({ day: this.today(), kind, draft, by, note }); }
  private make(source: "e_invoice" | "photo", doc: string, read: BiFields, sure: Partial<Record<BiField, number>>, lines: BillLine[]): BiDraft {
    const d: BiDraft = { id: `BIN-${1000 + ++this.n}`, source, doc, read: { ...read }, fields: { ...read }, sure, lines, checked: [], state: "to_check", why: "", by: "", bill: null, held: false, day: this.today() };
    this.drafts.push(d); return d;
  }
  draft = (id: string): BiDraft | undefined => this.drafts.find((d) => d.id === id);
  /** Takes the e-invoices waiting at the network. Each becomes a draft; one that already came is not taken again. */
  collect(): { taken: string[]; twice: number } {
    const taken: string[] = []; let twice = 0;
    for (const e of this.inbox.receive()) {
      const key = `e:${e.id}`, fp = `f:${fileHash(new TextEncoder().encode(JSON.stringify([e.supplier_tax_id, e.number, e.date, e.currency, e.net, e.tax_bp, e.total])))}`;
      if (this.seen.has(key) || this.seen.has(fp)) { twice++; this.note("twice", "", "network", e.number); continue; }
      this.seen.add(key); this.seen.add(fp);
      const sup = this.sups.suppliers.find((s) => s.tax_id.replace(/[\s.-]/g, "").toUpperCase() === e.supplier_tax_id.replace(/[\s.-]/g, "").toUpperCase());
      const d = this.make("e_invoice", fp.slice(2), { supplier: sup?.name ?? "", number: e.number, date: e.date, currency: e.currency, net: e.net, tax_bp: e.tax_bp, total: e.total }, {},
        (e.lines ?? []).map((l) => ({ item: l.item, po: l.po, qty: l.qty, price: l.price, account: "" })));
      if (!sup) d.why = "bi_why_supplier";
      taken.push(d.id); this.note("received", d.id, "network", e.number);
    }
    return { taken, twice };
  }
  /** A photo or PDF of a paper bill. Its type comes from its bytes; the same file is taken once; the reader only suggests. */
  photo(bytes: Uint8Array, by: string): BiRes {
    if (!this.known(by)) return { ok: false, why: "fa_why_role" };
    if (!BI.photo_types.includes(sniffType(bytes))) return { ok: false, why: "bi_why_type" };
    if (bytes.length > BI.photo_max_bytes) return { ok: false, why: "bi_why_size" };
    const hash = fileHash(bytes);
    if (this.seen.has(`p:${hash}`)) { this.note("twice", "", by, hash.slice(0, 12)); return { ok: false, why: "bi_why_twice" }; }
    this.seen.add(`p:${hash}`);
    const r = this.readerOn() ? this.reader.read(bytes) : { ok: false, reason: "off" };
    const fields: BiFields = {}, sure: Partial<Record<BiField, number>> = {};
    // An amount that is not a whole number of minor units is dropped, never rounded: the person types it from the paper.
    if (r.ok) for (const k of BI.fields as BiField[]) { const v = r.fields?.[k]; if (v === undefined || v === "" || (["net", "tax_bp", "total"].includes(k) && !biWhole(v))) continue; (fields as Record<string, unknown>)[k] = v; sure[k] = r.sure?.[k] ?? 0; }
    const d = this.make("photo", hash, fields, sure, []);
    this.note(r.ok ? "read" : "unreadable", d.id, by, r.ok ? "" : r.reason ?? "");
    return { ok: true, id: d.id };
  }
  /** The fields a person should look at closely: missing ones, and ones the reader was not sure of. An e-invoice has none. */
  toCheck(id: string): BiField[] {
    const d = this.draft(id); if (!d || d.source === "e_invoice") return [];
    return (BI.fields as BiField[]).filter((k) => d.fields[k] === undefined || d.fields[k] === "" || (!d.checked.includes(k) && (d.sure[k] ?? 0) < BI.sure_from_bp));
  }
  /** A person says a field the reader was unsure of is right as read. */
  agree(id: string, field: BiField, by: string): BiRes {
    const d = this.draft(id); if (!d || d.state !== "to_check" || d.source !== "photo" || !this.known(by) || d.fields[field] === undefined) return { ok: false, why: "acl_why_state" };
    if (!d.checked.includes(field)) d.checked.push(field); this.note("changed", d.id, by, `${field}=`); return { ok: true, id: d.id };
  }
  /** A person corrects a field of a photographed bill. An e-invoice's own figures are never changed here. */
  set(id: string, field: BiField, value: string | number, by: string): BiRes {
    const d = this.draft(id);
    if (!d || d.state !== "to_check") return { ok: false, why: "acl_why_state" };
    if (!this.known(by)) return { ok: false, why: "fa_why_role" };
    if (d.source === "e_invoice" && BI.e_invoice_fixed.includes(field)) return { ok: false, why: "bi_why_fixed" };
    if (!(BI.fields as string[]).includes(field)) return { ok: false, why: "acl_why_state" };
    const num = ["net", "tax_bp", "total"].includes(field);
    if (num ? !(biWhole(value) && value >= 0) : !(typeof value === "string" && value.trim())) return { ok: false, why: "bi_why_fill" };
    (d.fields as Record<string, unknown>)[field] = num ? value : String(value).trim(); if (!d.checked.includes(field)) d.checked.push(field);
    this.note("changed", d.id, by, field); return { ok: true, id: d.id };
  }
  /** The order lines a bill is matched against (three-way match), set by the person who checks it. */
  setLines(id: string, lines: BillLine[], by: string): BiRes {
    const d = this.draft(id); if (!d || d.state !== "to_check" || !this.known(by)) return { ok: false, why: "acl_why_state" };
    if (d.source === "e_invoice" && d.lines.length) return { ok: false, why: "bi_why_fixed" };
    d.lines = lines.map((l) => ({ ...l })); return { ok: true, id: d.id };
  }
  /** What stops a draft from being confirmed, if anything. The total must be the net plus tax at the stated rate, to the unit. */
  problem(d: BiDraft): string | null {
    const f = d.fields;
    if (!f.supplier) return d.source === "e_invoice" ? "bi_why_supplier" : "bi_why_fill";
    if (!f.number || !f.date || !f.currency || !biWhole(f.net) || !biWhole(f.tax_bp) || !biWhole(f.total)) return "bi_why_fill";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return "acl_why_date";
    if (f.net + mulDiv(f.net, f.tax_bp, 10000) !== f.total) return "bi_why_totals";
    if (d.lines.length && d.lines.reduce((s, l) => s + Math.round((l.qty * l.price) / 1000), 0) !== f.net) return "bi_why_totals";
    return null;
  }
  /** A person confirms the draft: only now does it become a bill, through LiveAP (duplicate check, match, then approval by another). */
  confirm(id: string, account: string, by: string): BiRes {
    const d = this.draft(id);
    if (!d || d.state !== "to_check") return { ok: false, why: "acl_why_state" };
    if (!this.known(by)) return { ok: false, why: "fa_why_role" };
    const p = this.problem(d); if (p) return { ok: false, why: p };
    if (this.toCheck(id).length) return { ok: false, why: "bi_why_check" };
    const f = d.fields as Required<BiFields>, lines = d.lines.map((l) => ({ ...l, account: l.account || account }));
    const r = this.ap.enterBill({ supplier: f.supplier, number: f.number, date: f.date, account, taxBp: f.tax_bp, currency: f.currency, file: d.doc, ...(lines.length ? { lines } : { net: f.net }) }, by);
    if (!r.ok) {
      if (r.why === "ap_why_duplicate") { d.state = "refused"; d.why = "duplicate"; d.by = by; this.note("refused", d.id, by, "duplicate"); }
      return { ok: false, why: r.why ?? "acl_why_state" };
    }
    d.state = "confirmed"; d.by = by; d.bill = r.id!; d.held = !!r.held;
    this.note("confirmed", d.id, by, r.id!); if (r.held) this.note("held", d.id, by, r.id!);
    return { ok: true, id: r.id!, held: !!r.held };
  }
  /** A person refuses the draft with a reason; nothing reaches the books. */
  refuse(id: string, reason: string, by: string): BiRes {
    const d = this.draft(id);
    if (!d || d.state !== "to_check") return { ok: false, why: "acl_why_state" };
    if (!this.known(by)) return { ok: false, why: "fa_why_role" };
    if (!BI.refuse_reasons.includes(reason)) return { ok: false, why: "ct_why_reason" };
    d.state = "refused"; d.why = reason; d.by = by; this.note("refused", d.id, by, reason); return { ok: true, id: d.id };
  }
  waiting(): BiDraft[] { return this.drafts.filter((d) => d.state === "to_check"); }
}
