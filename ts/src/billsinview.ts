/** Bills received by e-invoice or as a photo, on screen (enterprise step 11; catalog/p2p.v1.json bills_in; Johnny's ERP-02B): the
 *  drafts to check, one draft with what was read beside what will be confirmed, confirming and refusing. Drawn only here from
 *  ts/src/billsinlive.ts. Words live in web/office (prefix bi_). The host binds data-act, data-in and data-file (of:bn:...). */
import { LiveBillsIn, SandboxDocReader, SandboxEInvoiceInbox, BILLS_IN } from "./billsinlive.js";
import type { BiDraft, BiEDoc, BiField, BiFields } from "./billsinlive.js";
import type { LiveAP } from "./aplive.js";
import type { LiveSuppliers } from "./suplive.js";
import type { LiveBooks } from "./acclive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";
import { uploadHtml } from "./placeholder.js";
import { INV_DECIMALS } from "./invlive.js";
import { rfRead } from "./riandocs.js";
import { rpBill, rpRows } from "./rianphoto.js";
import type { RpPiece } from "./rianphoto.js";
import { sniffType } from "./drivers.js";

export interface BnCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; ap: () => LiveAP; sups: () => LiveSuppliers;
  /** Loads LynkAcc's own buying sample (suppliers, an order, a receipt) when there are no suppliers yet. */ sampleBuying: () => void; /** Invoices suppliers sent from their own account in LynkStock (ts/src/supacclive.ts); they need no network. */ supplierBills?: () => BiEDoc[]; /** The e-invoice network is signed in the business's country. */ netOn?: () => boolean; /** The document reader is. */ readerOn?: () => boolean;
  /** The shop's own computer or LynkOmni's server reads a picture (services/rian_reader.py); null while neither is there. */ photo?: () => ((bytes: Uint8Array) => Promise<RpPiece[][] | null>) | null }
export const BN_PAGES = ["ap_bills_in"] as const;
const bnEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const BN_LABEL: Record<BiField, string> = { supplier: "acl_f_supplier", number: "bi_f_number", date: "acl_f_date", currency: "gl_f_currency", net: "bi_f_net", tax_bp: "acl_f_tax", total: "bi_f_total" };
const BN_HINT: Record<BiField, string> = { supplier: "bu_hint_supplier", number: "bu_hint_bill_no", date: "", currency: "bu_hint_currency", net: "bi_hint_amount", tax_bp: "iv_hint_tax", total: "bi_hint_amount" };
const BN_REASON: Record<string, string> = { not_ours: "bi_r_not_ours", wrong_figures: "bi_r_wrong_figures", duplicate: "bi_r_duplicate", unreadable: "bi_r_unreadable" };
const bnPng = (text: string): Uint8Array => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode(text)]);

export class BnView {
  who = "u-amina"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = ""; f: Record<string, string> = {}; jump: string | null = null;
  private reader = new SandboxDocReader(); private inbox = new SandboxEInvoiceInbox(); private E: LiveBillsIn | null = null; private of: LiveAP | null = null; private shots = 0; /** This file was read here, or by the shop's own computer. */ private ready = false; /** The file each photographed draft came from, by draft id. */ private names = new Map<string, string>();
  constructor(private c: BnCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  get X(): LiveBillsIn {
    const ap = this.c.ap();
    if (!this.E || this.of !== ap) { this.of = ap; this.E = new LiveBillsIn(ACC_PEOPLE, ap, this.c.sups(), this.reader, { receive: () => [...this.inbox.receive(), ...(this.c.supplierBills?.() ?? [])] }, () => this.c.today, () => this.sampleOn || this.ready || !!this.c.readerOn?.()); }
    return this.E;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:bn:${bnEsc(act)}">${bnEsc(this.t(word))}</button>`; }
  private dec(ccy: string | undefined): number { return glDecimals(ccy ?? this.c.books().gl.entity?.currency ?? "") ?? 2; }
  private plain(n: number, d: number): string { const per = 10 ** d, a = Math.abs(n); return `${n < 0 ? "-" : ""}${Math.trunc(a / per)}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`; }
  private money(n: number | undefined, ccy: string | undefined): string { return n === undefined ? "" : `<bdi class="of-nowrap">${bnEsc(`${ccy ?? ""} ${this.plain(n, this.dec(ccy))}`.trim())}</bdi>`; }
  /** A field's value as text a person reads and types: money in the bill's currency, the tax rate in percent. */
  private text(d: BiDraft, k: BiField, from: "fields" | "read" = "fields"): string {
    const v = d[from][k]; if (v === undefined) return "";
    return k === "net" || k === "total" ? this.plain(v as number, this.dec(d.fields.currency)) : k === "tax_bp" ? this.plain(v as number, 2).replace(/\.?0+$/, "") || "0" : String(v);
  }
  private stateWord(d: BiDraft): string {
    return d.state === "to_check" ? this.t("bi_st_to_check") : d.state === "confirmed" ? this.t("bi_st_confirmed", { no: this.c.ap().bill(d.bill ?? "")?.number ?? "" }) : this.t("bi_st_refused", { why: this.t(BN_REASON[d.why] ?? "bi_r_wrong_figures") });
  }
  private top(page: string): string {
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    return `<h1>${bnEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${bnEsc(this.t("bi_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="bnWho"><span>${bnEsc(this.t("acl_working_as"))}</span><select id="bnWho" data-in="of:bn:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${bnEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}`;
  }

  draw(page: string): string {
    const X = this.X, d = this.open ? X.draft(this.open) : undefined;
    if (d) return this.one(page, d);
    if (this.c.supplierBills) X.collect();   // what suppliers sent from their own account waits here at once, each taken once
    const netOn = this.sampleOn || !!this.c.netOn?.(), readerOn = X.readerOn();
    const ways = `<section class="of-form" aria-label="${bnEsc(this.t("of_page_ap_bills_in"))}">
      ${netOn ? `<div class="acl-acts">${this.btn("fetch", "bi_fetch", "primary")}</div>` : `<p class="note">${bnEsc(this.t("bi_net_soon"))}</p>`}
      <label class="of-field" for="bnPhoto"><span>${bnEsc(this.t("bi_photo"))}</span><input id="bnPhoto" type="file" data-file="of:bn:photo" accept=".png,.jpg,.jpeg,.webp,.pdf"></label>
      ${readerOn ? "" : `<p class="note">${bnEsc(this.t("bi_reader_soon"))}</p>`}${this.sampleOn ? `<div class="acl-acts">${this.btn("shot", "bi_sample_photo")}</div>` : ""}</section>`;
    const rule = `<p class="note">${bnEsc(this.t("bi_rule"))}</p>`;
    if (!X.drafts.length) return `${this.top(page)}${rule}${ways}<div class="of-empty"><p>${bnEsc(this.t("bi_first"))}</p><div class="acl-acts">${this.sampleOn ? "" : this.btn("sample", "bu_load_sample", "primary")}${this.btn("go:acc_bills", "of_page_acc_bills")}</div></div>`;
    const head = ["bi_col_source", "acl_f_supplier", "bi_f_number", "bi_f_total", "of_col_state", "of_col_action"];
    const rows = X.drafts.slice().reverse().map((x) => [bnEsc(this.t(x.source === "photo" ? "bi_src_photo" : "bi_src_e_invoice")), bnEsc(x.fields.supplier ?? ""), `<bdi>${bnEsc(x.fields.number ?? "")}</bdi>`, this.money(x.fields.total, x.fields.currency), bnEsc(this.stateWord(x)), x.state === "to_check" ? this.btn(`open:${x.id}`, "bi_check", "primary") : ""]);
    return `${this.top(page)}${rule}${ways}
      <div class="dg-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${head.map((h, k) => `<th${k === 3 ? ' class="of-num"' : ""}>${bnEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, k) => `<td${k === 3 ? ' class="of-num"' : ""} data-label="${bnEsc(this.t(head[k]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="acl-acts">${this.btn("go:acc_bills", "of_page_acc_bills")}</div>`;
  }
  /** One draft: each field with what was read beside it, the marked ones first to look at, then Confirm or Refuse. */
  private one(page: string, d: BiDraft): string {
    const X = this.X, marks = X.toCheck(d.id), fixed = d.source === "e_invoice";
    const field = (k: BiField): string => {
      const id = `bnF_${k}`, typed = this.f[k] ?? this.text(d, k), was = this.text(d, k, "read"), hint = BN_HINT[k] ? this.t(BN_HINT[k]) : this.c.today;
      const body = fixed ? `<output id="${id}" class="of-nowrap">${bnEsc(typed)}</output>` : `<input id="${id}" data-in="of:bn:f:${k}" autocomplete="off" inputmode="${k === "net" || k === "total" || k === "tax_bp" ? "decimal" : "text"}" value="${bnEsc(typed)}" placeholder="${bnEsc(this.t("of_grid_eg", { x: hint }))}">`;
      const mark = marks.includes(k) ? `<span class="note">${this.c.icon("ui-info")} ${bnEsc(this.t("bi_mark"))}</span>${d.fields[k] !== undefined ? this.btn(`agree:${k}`, "bi_agree") : ""}` : "";
      const read = !fixed && was && was !== typed ? `<span class="note">${bnEsc(this.t("bi_read_was", { x: was }))}</span>` : "";
      return `<label class="of-field" for="${id}"><span>${bnEsc(this.t(BN_LABEL[k]))}</span>${body}${read}${mark}</label>`;
    };
    const acct = `<label class="of-field" for="bnAcct"><span>${bnEsc(this.t("acl_f_account"))}</span><input id="bnAcct" data-in="of:bn:f:account" autocomplete="off" inputmode="numeric" value="${bnEsc(this.f["account"] ?? (d.lines.length ? "1200" : "6000"))}" placeholder="${bnEsc(this.t("of_grid_eg", { x: this.t("bu_hint_account_code") }))}"></label>`;
    const why = `<label class="of-field" for="bnWhy"><span>${bnEsc(this.t("acl_f_reason"))}</span><select id="bnWhy" data-in="of:bn:f:reason">${BILLS_IN.refuse_reasons.map((r) => `<option value="${r}"${r === (this.f["reason"] ?? "") ? " selected" : ""}>${bnEsc(this.t(BN_REASON[r] ?? "bi_r_wrong_figures"))}</option>`).join("")}</select></label>`;
    return `<div class="acl-acts">${this.btn("back", "of_back_to_list", "link")}</div>${this.top(page)}
      <p><span class="of-tag">${bnEsc(this.t(fixed ? "bi_src_e_invoice" : "bi_src_photo"))}</span> ${bnEsc(this.stateWord(d))}</p>${fixed ? `<p class="note">${bnEsc(this.t("bi_fixed_note"))}</p>` : this.names.has(d.id) ? `<p>${uploadHtml(this.names.get(d.id)!, 100, "queued", this.t)}</p>` : ""}
      <section class="of-form" aria-label="${bnEsc(this.t("bi_check"))}">${(BILLS_IN.fields as BiField[]).map(field).join("")}${acct}
      <div class="acl-acts">${this.btn("confirm", "bi_confirm", "primary")}</div></section>
      <section class="of-form" aria-label="${bnEsc(this.t("bi_refuse"))}">${why}<div class="acl-acts">${this.btn("refuse", "bi_refuse")}</div></section>`;
  }
  /** What a person typed into the open draft goes onto it (a photo only; an e-invoice has nothing to type). */
  private apply(d: BiDraft): string | null {
    if (d.source !== "photo") return null;
    for (const k of BILLS_IN.fields as BiField[]) {
      const typed = this.f[k]; if (typed === undefined || typed.trim() === this.text(d, k)) continue;
      const v: string | number | null = k === "net" || k === "total" ? parseAmount(typed.trim(), this.dec(this.f["currency"] ?? d.fields.currency)) : k === "tax_bp" ? parseAmount(typed.trim(), 2) : k === "currency" ? typed.trim().toUpperCase() : typed.trim();
      const r = v === null ? { ok: false, why: "bi_why_fill" } : this.X.set(d.id, k, v, this.who);
      if (!r.ok) return r.why ?? "bi_why_fill";
    }
    return null;
  }
  /** The sample: LynkAcc's buying sample, then two e-invoices at the network (one from an unknown tax number). All labelled. */
  private loadSample(): void {
    if (!this.c.sups().suppliers.length) this.c.sampleBuying();
    this.sampleOn = true; this.E = null;
    const ccy = this.c.books().gl.entity?.currency ?? "", day = this.c.today, po = "PO-1001";
    this.inbox.waiting.push({ id: "SAMPLE-1", supplier_tax_id: "GB123456789", number: "INV-9001", date: day, currency: ccy, net: 144_000, tax_bp: 0, total: 144_000, lines: [{ item: "DOCK-1", po, qty: 12_000, price: 12_000 }] },
      { id: "SAMPLE-2", supplier_tax_id: "ZZ000000000", number: "X-1", date: day, currency: ccy, net: 50_000, tax_bp: 0, total: 50_000 });
    this.X.collect(); this.shot();
  }
  /** A sample photo: the reader is sure of everything but the total. */
  private shot(): void {
    const n = ++this.shots, ccy = this.c.books().gl.entity?.currency ?? "", bytes = bnPng(`sample-${n}`);
    this.reader.put(bytes, { supplier: "Fabrikam Services", number: `FS-${219 + n}`, date: this.c.today, currency: ccy, net: 250_000, tax_bp: 1000, total: 275_000 }, { supplier: 9900, number: 9500, date: 9700, currency: 9900, net: 9800, tax_bp: 9600, total: 7000 });
    const r = this.X.photo(bytes, this.who); if (r.ok) this.names.set(r.id!, `sample-bill-${n}.png`);
  }
  /** A PDF that holds real text is read on this very device, offline and without any AI; a picture only where a reader is. Both only suggest. */
  private async readHere(bytes: Uint8Array): Promise<boolean> {
    if (!BILLS_IN.photo_types.includes(sniffType(bytes)) || bytes.length > BILLS_IN.photo_max_bytes) return false;
    const file = sniffType(bytes) === "pdf" ? await rfRead(bytes) : null, rows = file?.ok ? rpRows(file.text) : await this.c.photo?.()?.(bytes); if (!rows?.length) return false;
    const got = rpBill(rows, INV_DECIMALS); this.reader.put(bytes, got.fields as BiFields, got.sure); return Object.keys(got.fields).length > 0;
  }
  /** A photo or PDF chosen by the person. */
  async fileIn(key: string, bytes: Uint8Array, name = ""): Promise<boolean> {
    if (key !== "of:bn:photo") return false;
    this.ready = await this.readHere(bytes).catch(() => false);
    const r = this.X.photo(bytes, this.who); this.ready = false; this.note = r.ok ? { ok: true, text: this.t("bi_ok_photo") } : { ok: false, text: this.t(r.why ?? "bi_why_type") };
    if (r.ok) { this.open = r.id!; this.f = {}; if (name) this.names.set(r.id!, name.slice(0, 80)); }
    return true;
  }

  act(a: string): boolean {
    if (!a.startsWith("of:bn:")) return false;
    const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.X, d = this.open ? X.draft(this.open) : undefined; this.note = null;
    if (k === "sample") { if (!this.sampleOn) this.loadSample(); }
    else if (k === "go") this.jump = v;
    else if (k === "fetch") { const r = X.collect(); this.note = { ok: true, text: this.t("bi_ok_fetched", { n: r.taken.length, twice: r.twice }) }; }
    else if (k === "shot") { if (this.sampleOn) this.shot(); }
    else if (k === "open") { if (X.draft(v)) { this.open = v; this.f = {}; } }
    else if (k === "back") { this.open = ""; this.f = {}; }
    else if (k === "agree" && d) { const why = this.apply(d); const r = why ? { ok: false, why } : X.agree(d.id, v as BiField, this.who); if (!r.ok) this.note = { ok: false, text: this.t(r.why ?? "bi_why_fill") }; else delete this.f[v]; }
    else if (k === "confirm" && d) {
      const why = this.apply(d), r = why ? { ok: false, why } : X.confirm(d.id, (this.f["account"] ?? (d.lines.length ? "1200" : "6000")).trim(), this.who);
      this.note = r.ok ? { ok: true, text: this.t((r as { held?: boolean }).held ? "bi_ok_held" : "bi_ok_confirmed") } : { ok: false, text: this.t(r.why ?? "bi_why_fill") };
      if (r.ok || d.state !== "to_check") { this.open = ""; this.f = {}; }
    }
    else if (k === "refuse" && d) { const r = X.refuse(d.id, this.f["reason"] ?? BILLS_IN.refuse_reasons[0]!, this.who); this.note = r.ok ? { ok: true, text: this.t("bi_ok_refused") } : { ok: false, text: this.t(r.why ?? "bi_why_fill") }; if (r.ok) { this.open = ""; this.f = {}; } }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:bn:")) return false;
    if (key === "of:bn:who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (key.startsWith("of:bn:f:")) this.f[key.slice(8)] = value.slice(0, 80);
    return true;
  }
}
