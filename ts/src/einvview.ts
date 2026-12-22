/** LynkInv's e-invoices on screen (enterprise step 11; catalog/invoices.v1.json e_invoice.sending; Johnny's INV-01B): each issued
 *  invoice and credit note with its e-invoice state, why it waits, sending, sending again after a failure, and the seller's tax
 *  number. Drawn only here from ts/src/einvlive.ts. Words live in web/office (prefix ei_). The host binds data-act and data-in
 *  (of:ei:...). Until a country's pack is validated and its network signed, only the labelled sample shows the network's answers. */
import { LiveEInvoices, SandboxEInvoiceNet, eiPackFrom } from "./einvlive.js";
import type { EiPack } from "./einvlive.js";
import type { LiveInvoices, Invoice } from "./invlive.js";
import { INV_DECIMALS } from "./invlive.js";
import type { Pack } from "./invoices.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";

type EiChip = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export interface EiCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; chip: (state: EiChip) => string; today: string;
  inv: () => LiveInvoices; /** Loads LynkInv's own labelled sample when it has no invoices yet. */ sampleInvoices: () => void; country?: () => string; /** The business's own country pack. */ pack?: () => Pack | null; /** The network is signed there. */ signed?: () => boolean }
export const EI_PAGES = ["inv_einvoice"] as const;
/** The sample's senior accountant sends e-invoices; staff do not. */
const eiPeople = (people: readonly { id: string; role: string }[]): { id: string; role: string }[] => people.map((p) => ({ id: p.id, role: ACC_PEOPLE.some((a) => a.id === p.id && a.title === "acl_title_senior_accountant") ? "accountant" : p.role }));
const eiEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EI_REASON: Record<string, string> = { seller_tax_number_missing: "ei_r_seller", buyer_tax_number_invalid: "ei_r_buyer", totals_do_not_add_up: "ei_r_totals" };
/** The made-up country of the sample: its rules are "confirmed" only so the page can show every state. */
const EI_SAMPLE: EiPack = { country: "", required: true, format: "SAMPLE", validated: true };

export class EiView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; sampleOn = false; tax = ""; jump: string | null = null;
  private net = new SandboxEInvoiceNet(); private E: LiveEInvoices | null = null; private of: LiveInvoices | null = null;
  constructor(private c: EiCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  get X(): LiveEInvoices {
    const L = this.c.inv();
    if (!this.E || this.of !== L) {
      this.of = L;
      const shim = Object.create(L) as LiveInvoices; Object.defineProperty(shim, "people", { get: () => eiPeople(L.people) });
      this.E = new LiveEInvoices(shim, this.net, () => this.c.today, () => (this.sampleOn ? EI_SAMPLE : eiPackFrom(this.c.country?.() ?? "", this.c.pack?.() ?? null)), () => this.sampleOn || !!this.c.signed?.());
    }
    return this.E;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:ei:${eiEsc(act)}">${eiEsc(this.t(word))}</button>`; }
  private money(n: number, ccy: string): string { const d = INV_DECIMALS[ccy] ?? 2, per = 10 ** d, a = Math.abs(n); return `<bdi class="of-nowrap">${eiEsc(`${n < 0 ? "-" : ""}${ccy} ${Math.trunc(a / per).toLocaleString("en")}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`)}</bdi>`; }
  private stateCell(i: Invoice): string {
    const s = this.X.shown(i.no!);
    if (s.state === "none") return eiEsc(this.t("ei_none"));
    const more = s.state === "queued" ? this.t(s.wait === "pack" ? "ei_wait_pack" : "ei_wait_network") : s.state === "failed" ? this.t(EI_REASON[s.reason] ?? "ei_r_other") : s.state === "sent" ? this.t("ei_not_yet") : "";
    return `${this.c.chip(s.state)}${s.attempt > 1 ? ` <span class="note">${eiEsc(this.t("ei_attempt", { n: s.attempt }))}</span>` : ""}${more ? `<br><span class="note">${eiEsc(more)}</span>` : ""}`;
  }
  private acts(i: Invoice): string {
    const s = this.X.shown(i.no!), sub = this.X.latest(i.no!), a: string[] = [];
    if (s.state === "none") a.push(this.btn(`send:${i.no}`, "ei_send", "primary"));
    if (s.state === "failed") a.push(this.btn(`send:${i.no}`, "ei_send_again", "primary"));
    if (this.sampleOn && sub?.ref && s.state === "sent") a.push(this.btn(`ans:${sub.ref}:accepted`, "ei_sample_accept"), this.btn(`ans:${sub.ref}:failed`, "ei_sample_fail"));
    if (this.sampleOn && sub?.ref && s.state === "accepted") a.push(this.btn(`ans:${sub.ref}:confirmed`, "ei_sample_confirm"));
    return a.length ? `<span class="acl-acts">${a.join("")}</span>` : "";
  }

  draw(page: string): string {
    const X = this.X, L = this.c.inv(), wait = X.waitReason(), docs = L.invoices.filter((i) => i.no && i.issued).slice().reverse().slice(0, 25);
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    const top = `<h1>${eiEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${eiEsc(this.t("ei_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="eiWho"><span>${eiEsc(this.t("acl_working_as"))}</span><select id="eiWho" data-in="of:ei:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${eiEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}`;
    const off = wait ? `<p>${this.c.chip("queued")} ${eiEsc(this.t("of_einvoice_off"))}</p>` : "";
    const rule = `<p class="note">${eiEsc(this.t("of_einvoice_rule"))}</p>`;
    if (!docs.length) return `${top}${off}${rule}<div class="of-empty"><p>${eiEsc(this.t("ei_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${this.btn("go:inv_new", "of_page_inv_new")}</div></div>`;
    const head = ["of_col_document", "of_customer", "of_col_amount", "ei_col_einvoice", "of_col_action"];
    const rows = docs.map((i) => [`<bdi class="of-nowrap">${eiEsc(i.no)}</bdi>`, eiEsc(L.customer(i.customer)?.name ?? ""), this.money(i.total, i.currency), this.stateCell(i), this.acts(i)]);
    const seller = `<section class="of-form" aria-label="${eiEsc(this.t("so_f_taxno"))}"><label class="of-field" for="eiTax"><span>${eiEsc(this.t("ei_seller_tax"))}</span><input id="eiTax" data-in="of:ei:tax" autocomplete="off" value="${eiEsc(this.tax || X.sellerTax)}" placeholder="${eiEsc(this.t("of_grid_eg", { x: this.t("so_hint_taxno") }))}"></label><div class="acl-acts">${this.btn("seller", "acl_save")}</div></section>`;
    return `${top}${off}${rule}${seller}
      <div class="dg-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${head.map((h, k) => `<th${k === 2 ? ' class="of-num"' : ""}>${eiEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, k) => `<td${k === 2 ? ' class="of-num"' : ""} data-label="${eiEsc(this.t(head[k]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="acl-acts">${!this.sampleOn && wait ? this.btn("sample", "bu_load_sample") : ""}${this.btn("go:inv_list", "of_page_inv_list")}</div>`;
  }
  /** The sample: LynkInv's own sample invoices in a made-up country, one e-invoice in each state. Everything is labelled. */
  private loadSample(): void {
    if (!this.c.inv().invoices.some((i) => i.no)) this.c.sampleInvoices();
    this.sampleOn = true; this.E = null;
    const L = this.c.inv(), c = L.customers[0];
    // Two more sample invoices, so the list holds one e-invoice in each state and one not sent yet.
    if (c && L.invoices.filter((i) => i.no).length < 5) for (const [word, qty, unit] of [["of_sample_item_1", 2000, 5000], ["of_sample_item_3", 1000, 20_000]] as const) { const d = L.draft({ customer: c.id, lines: [{ text: this.t(word), qty, unit, tax_bp: 1800 }] }, "u-amina"); if (d.ok) L.issue(d.id!, "u-amina"); }
    const X = this.X, docs = this.c.inv().invoices.filter((i) => i.no && i.issued).slice().reverse(), by = "u-owner";
    X.setSeller("SAMPLE-0001", by);
    const go = (k: number, ...answers: string[]): void => { const i = docs[k]; if (!i || !X.send(i.no!, by).ok) return; const ref = X.latest(i.no!)?.ref; for (const a of answers) if (ref) X.answer(ref, { state: a, ...(a === "failed" ? { reason: "buyer_tax_number_invalid" } : {}) }); };
    go(4, "accepted", "confirmed"); go(3, "accepted"); go(2, "failed"); go(1);
  }

  act(a: string): boolean {
    if (!a.startsWith("of:ei:")) return false;
    const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.X; this.note = null;
    if (k === "sample") { if (!this.sampleOn) this.loadSample(); }
    else if (k === "go") this.jump = v;
    else if (k === "seller") { const r = X.setSeller(this.tax || X.sellerTax, this.who); this.note = r.ok ? { ok: true, text: this.t("ei_ok_seller") } : { ok: false, text: this.t(r.why ?? "ei_why_tax") }; if (r.ok) this.tax = ""; }
    else if (k === "send") { const r = X.send(v, this.who), s = X.shown(v); this.note = !r.ok ? { ok: false, text: this.t(r.why ?? "fa_why_state") } : s.state === "queued" ? { ok: true, text: this.t("ei_ok_queued") } : s.state === "failed" ? { ok: false, text: this.t(EI_REASON[s.reason] ?? "ei_r_other") } : { ok: true, text: this.t("ei_ok_sent") }; }
    else if (k === "ans") { if (this.sampleOn) { const [ref = "", state = ""] = v.split(":"); X.answer(ref, { state, ...(state === "failed" ? { reason: "buyer_tax_number_invalid" } : {}) }); } }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:ei:")) return false;
    if (key === "of:ei:who" && ACC_PEOPLE.some((p) => p.id === value)) this.who = value;
    else if (key === "of:ei:tax") this.tax = value.slice(0, 40);
    return true;
  }
}
