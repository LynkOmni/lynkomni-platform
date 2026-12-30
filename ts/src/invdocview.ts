/** LynkInv's paper and what stands behind it, on screen (claude/lynkomni-options-lynkinv.md piece 1): how invoices look, goods and
 *  services with their usual price, and many invoices from one table. Rules: ts/src/invlive.ts and invdoc.ts. Words ivd_ (web/office).
 *  Acts of:ivd:…, typing data-in of:ivd:…. Drawn only here; New invoice and one invoice's own page are in ts/src/invview.ts. */
import { INV_DECIMALS } from "./invlive.js";
import type { Invoice, IvLine, LiveInvoices, Receipt } from "./invlive.js";
import { IV_LAYOUTS, IV_PER, IV_SHOWN, ivPaperHtml, ivTaxes } from "./invdoc.js";
import type { IvLayout, IvMore, IvPaper, IvPaperKind, IvShown, IvTax } from "./invdoc.js";
import type { TaxBook } from "./taxlive.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { checkPicture, fitBox, pictureProblemsHtml, pictureRulesHtml, smallerSize, trimBox } from "./brandview.js";
import { palette } from "./branding.js";
import { BRANDING } from "./branding.generated.js";
import type { PicProblem } from "./brandview.js";

type IdT = (k: string, v?: Record<string, string | number>) => string;
export const IVD_PAGES = ["inv_look", "inv_items", "inv_many"] as const;
export interface IvdCtx { t: IdT; today: () => string; inv: () => LiveInvoices; codes: () => TaxBook; money: (n: number, cur: string) => string; seller: () => string; /** The words of another language, for a paper in the customer's own. */ wordsIn?: (lang: string) => IdT | null; langs?: () => [string, string][]; who: () => string; people: () => string; /** Shows the list, not one invoice. */ toList: (made: number) => void }
export const ivdEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** An amount as people type it, with the currency's own decimals and none that say nothing. */
export const ivdPlain = (n: number, d: number): string => { const s = String(Math.abs(n)).padStart(d + 1, "0"), t = d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s; return `${n < 0 ? "-" : ""}${d ? t.replace(/0+$/, "").replace(/\.$/, "") : t}`; };
const IVD_PER_WORD: Record<string, string> = { hour: "wh_u_hour", day: "sc_f_day", piece: "tc_piece", kg: "wh_u_kg", litre: "wh_u_l", metre: "wh_u_m", month: "gl_col_month" };
export const ivdPer = (t: IdT, per?: string): string => (per && IVD_PER_WORD[per] ? t(IVD_PER_WORD[per]) : per ?? "");
export const ivdPerOpts = (t: IdT): [string, string][] => [["", "–"], ...IV_PER.map((p) => [p, ivdPer(t, p)] as [string, string])];
export const ivdTaxText = (l: { tax_bp: number; taxes?: IvTax[] }): string => (l.taxes ? l.taxes.map((x) => x.name || ivdPlain(x.bp, 2)).join(" + ") : ivdPlain(l.tax_bp, 2));
/** The columns of an invoice's lines, wherever they are typed. */
export const ivdLineCols = (t: IdT): GridCol[] => [{ key: "text", label: "of_item", kind: "text", hint: "of_hint_item" }, { key: "qty", label: "of_quantity", kind: "text", eg: "5" }, { key: "per", label: "wh_f_unit", kind: "choice", options: ivdPerOpts(t) }, { key: "price", label: "of_price", kind: "text", hint: "iv_hint_amount" }, { key: "off", label: "so_f_disc", kind: "text", eg: "10" }, { key: "tax", label: "iv_f_tax", kind: "text", eg: "18" }];
/** A typed row as a line, or the word that says what to fix. */
export function ivdLine(r: Record<string, string>, d: number, codes: TaxBook | null, day: string): IvLine | string {
  const qty = parseAmount(r["qty"]?.trim() || "1", 3), unit = parseAmount(r["price"] ?? "", d), off = parseAmount(r["off"]?.trim() || "0", 2), taxes = ivTaxes(r["tax"] ?? "", codes, day);
  if (!(r["text"] ?? "").trim()) return "ivd_why_item"; if (qty === null || qty === 0) return "ivd_why_qty"; if (unit === null) return "iv_why_amount"; if (off === null || off < 0 || off >= 10000) return "ivd_why_off"; if (!taxes) return "ivd_why_tax";
  return { text: r["text"]!.trim(), qty, unit, tax_bp: taxes.reduce((s, x) => s + x.bp, 0), ...(r["per"] ? { per: r["per"] } : {}), ...(off ? { off_bp: off } : {}), ...(taxes.length > 1 || taxes.some((x) => x.name) ? { taxes } : {}) };
}

/** The paper of an invoice, or one of the papers made from the same record. */
export function ivdPaper(c: Pick<IvdCtx, "t" | "money" | "inv" | "seller"> & Partial<Pick<IvdCtx, "wordsIn">>, i: Invoice, kind: IvPaperKind, rec?: Receipt): IvPaper {
  const L = c.inv(), K = i.look ?? L.look, own = L.customer(i.customer)?.lang, one = (own && c.wordsIn?.(own)) || c.t, two = K.second && K.second !== own ? c.wordsIn?.(K.second) ?? null : null;
  const t: IdT = (k, v) => { const a = one(k, v), b = two?.(k, v); return b && b !== a ? `${a} / ${b}` : a; }, m: IvMore = i.more ?? {}, early = L.early(i), cur = i.currency, cust = L.customer(i.customer), d = INV_DECIMALS[cur] ?? 2, show = (k: IvShown): boolean => !K.hide.includes(k), $ = (n: number): string => c.money(n, cur);
  const goods = kind === "delivery_note", paid = kind === "receipt", off = i.lines.some((l) => l.off_bp), titles: Record<IvPaperKind, string> = { invoice: K.titles.invoice || t("of_doc_invoice"), credit_note: t("of_doc_credit_note"), pro_forma: t("of_doc_pro_forma"), delivery_note: t("of_doc_delivery_note"), receipt: t("of_doc_receipt") };
  const facts: [string, string][] = [];
  if (paid && rec) facts.push([t("of_col_date"), rec.date], [t("acl_f_way"), t(`acl_way_${rec.way}`)], ...(rec.ref ? [[t("acl_f_ref"), rec.ref] as [string, string]] : []));
  else {
    facts.push([t("of_col_date"), i.issued ?? m.date ?? i.created]); if ((kind === "invoice") && (i.due ?? m.due)) facts.push([t("iv_col_due"), (i.due ?? m.due)!]);
    if (i.of) facts.push([t("iv_col_of"), i.of]); if (i.ref && show("reference") && i.source !== "subscription") facts.push([t("acl_f_ref"), i.ref]); for (const f of m.fields ?? []) facts.push([f.name, f.value]);
  }
  const rows = paid && rec ? rec.alloc.map((a) => [a.inv, $(a.amount)]) : i.lines.map((l) => [l.text, ...(show("quantity") || goods ? [ivdPlain(l.qty, 3)] : []), ...(show("unit") || goods ? [ivdPer(t, l.per)] : []), ...(goods ? [] : [$(l.unit), ...(off ? [l.off_bp ? `${ivdPlain(l.off_bp, 2)}%` : ""] : []), ...(show("tax") ? [l.taxes ? l.taxes.map((x) => (x.name ? `${x.name} ${ivdPlain(x.bp, 2)}%` : `${ivdPlain(x.bp, 2)}%`)).join(" + ") : `${ivdPlain(l.tax_bp, 2)}%`] : []), $(l.net ?? 0)])]);
  const head = paid ? [t("of_doc_invoice"), t("of_col_amount")] : [K.titles.item || t("of_item"), ...(show("quantity") || goods ? [K.titles.quantity || t("of_quantity")] : []), ...(show("unit") || goods ? [t("wh_f_unit")] : []), ...(goods ? [] : [K.titles.price || t("of_price"), ...(off ? [t("so_f_disc")] : []), ...(show("tax") ? [t("of_tax")] : []), t("of_col_amount")])];
  const unitAt = goods || show("unit") ? 1 + (goods || show("quantity") ? 1 : 0) : -1, num = head.map((_, k) => k).filter((k) => k > 0 && k !== unitAt);
  const sums: [string, string][] = paid && rec ? [...(rec.unapplied ? [[t("iv_credit_balances"), $(rec.unapplied)] as [string, string]] : []), [t("of_total"), $(rec.amount)]] : goods ? [] : [...(m.off_bp ? [[t("ivd_whole_off"), `${ivdPlain(m.off_bp, 2)}%`] as [string, string]] : []), [t("of_net"), $(i.net)], [t("of_tax"), $(i.tax)], [t("of_total"), $(i.total)], ...(kind === "invoice" && i.no && L.open(i) !== i.total ? [[t("of_still_owed"), $(L.open(i))] as [string, string]] : [])];
  void d;
  const tint = palette(K.colour); return { kind, layout: K.layout, ...(tint ? { ink: { light: tint.light.ink, dark: tint.dark.ink } } : {}), title: titles[kind], title2: paid ? "" : i.no ?? "", logo: K.logo, seller: [K.name || c.seller(), ...(show("address") ? K.address.split("\n") : []), ...(show("tax_number") && K.taxNumber ? [`${t("so_f_taxno")} ${K.taxNumber}`] : [])],
    buyer: [cust?.name ?? "", ...(i.address ?? cust?.address ?? "").split("\n")], to: m.to ? [t("ivd_f_to"), ...m.to.split("\n")] : [], facts, head, num, rows, sums, note: paid || goods ? "" : [m.note ?? K.note, early && kind === "invoice" && i.state !== "paid" ? t("ivc_early_line", { amount: $(early.pay), date: early.until }) : ""].filter(Boolean).join("\n"), foot: m.foot ?? K.foot,
    pay: (kind === "invoice" || kind === "pro_forma") && show("bank") && K.bank ? [t("bu_field_bank"), ...K.bank.split("\n")] : [], draft: kind === "pro_forma" ? t("ivd_not_invoice") : kind === "invoice" && !i.no ? t("of_state_draft") : "" };
}

/** A picture somebody chooses for a paper: its bytes and what is on it are checked, the fix buttons under a refused one work, and only a
 *  picture with nothing wrong is handed on, made no larger than the paper needs. */
export class IvPicture {
  probs: PicProblem[] | null = null; private pic: CanvasImageSource | null = null; private size: [number, number] = [0, 0];
  constructor(private kind: "logo" | "product_photo", private most: number, private keep: (src: string) => void) {}
  html(t: IdT, act: string, field: string): string { return this.probs ? pictureProblemsHtml(t, this.probs, act, field) : ""; }
  private cut(box: readonly [number, number, number, number], w: number, h: number): HTMLCanvasElement | null { const can = document.createElement("canvas"), g = can.getContext("2d"); if (!g || !this.pic) return null; can.width = Math.max(1, Math.round(w)); can.height = Math.max(1, Math.round(h)); g.drawImage(this.pic, box[0], box[1], box[2], box[3], 0, 0, can.width, can.height); return can; }
  private looked(bytes: Uint8Array): void {
    const [w, h] = this.size, by = Math.max(1, Math.ceil(Math.max(w, h) / BRANDING.pictures.scan.size)), sm = this.pic ? this.cut([0, 0, w, h], Math.floor(w / by), Math.floor(h / by)) : null;
    const bad = checkPicture(this.kind, bytes, w, h, sm ? { w: sm.width, h: sm.height, rgba: sm.getContext("2d")!.getImageData(0, 0, sm.width, sm.height).data } : null); this.probs = bad.length ? bad : null; if (bad.length || !this.pic) return;
    const s = Math.min(1, this.most / Math.max(w, h)), out = this.cut([0, 0, w, h], w * s, h * s); if (out) this.keep(this.kind === "logo" ? out.toDataURL("image/png") : out.toDataURL("image/webp", 0.85));
  }
  /** Cut to shape, cut the edge away, make it smaller; true when the person asked for somebody to look at it instead. */
  mend(how: string): boolean {
    if (how === "ask") { this.probs = null; return true; } if (!this.pic) return false; const [w, h] = this.size;
    const box = how === "fit" ? fitBox(this.kind, w, h) : how === "trim" ? trimBox(this.probs ?? [], w, h) ?? [0, 0, w, h] : [0, 0, w, h] as [number, number, number, number], [x, y] = how === "shrink" ? smallerSize(this.kind, w, h) : [box[2], box[3]], can = this.cut(box, x, y); if (!can) return false;
    this.pic = can; this.size = [can.width, can.height]; const b = atob(can.toDataURL("image/png").split(",")[1]!); this.looked(Uint8Array.from(b, (z) => z.charCodeAt(0))); return false;
  }
  async take(bytes: Uint8Array): Promise<void> {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart])), img = new Image(), ok = await new Promise<boolean>((r) => { img.onload = () => r(true); img.onerror = () => r(false); img.src = url; });
    this.pic = ok ? img : null; this.size = ok ? [img.naturalWidth, img.naturalHeight] : [0, 0]; this.looked(bytes); if (ok) { const kept = this.cut([0, 0, ...this.size], ...this.size); if (kept) this.pic = kept; } URL.revokeObjectURL(url);
  }
}
const IVD_LOOK_TEXT = ["name", "address", "taxNumber", "bank", "note", "foot"] as const, IVD_TITLES = ["invoice", "item", "quantity", "price"] as const;
const IVD_TITLE_WORD: Record<(typeof IVD_TITLES)[number], string> = { invoice: "of_doc_invoice", item: "of_item", quantity: "of_quantity", price: "of_price" };
export class IvdView {
  note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {}; private shown = ""; private gi: DataGrid | null = null; private gm: DataGrid | null = null; private bad: (string | null)[] = []; private badM: (string | null)[] = []; jump: string | null = null;
  private logo = new IvPicture("logo", 480, (src) => { this.c.inv().look.logo = src; this.note = { ok: true, text: this.t("acl_ok_kept") }; });
  constructor(private c: IvdCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:ivd:${ivdEsc(act)}">${ivdEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, hint: string, value: string, mode = "text"): string { return `<label class="of-field" for="ivd_${key}"><span>${ivdEsc(this.t(label))}</span><input id="ivd_${key}" data-in="of:ivd:f:${key}" inputmode="${mode}" autocomplete="off" value="${ivdEsc(this.f[key] ?? value)}" placeholder="${ivdEsc(this.t("of_grid_eg", { x: hint }))}"></label>`; }
  private area(key: string, label: string, hint: string, value: string): string { return `<label class="of-field" for="ivd_${key}"><span>${ivdEsc(this.t(label))}</span><textarea id="ivd_${key}" rows="3" maxlength="500" data-draft="inv-look-${key}" data-in="of:ivd:f:${key}" placeholder="${ivdEsc(this.t("of_grid_eg", { x: hint }))}">${ivdEsc(this.f[key] ?? value)}</textarea></label>`; }
  draw(page: string): string {
    if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; }
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    return `<h1>${ivdEsc(this.t(`of_page_${page}`))}</h1>${this.c.people()}${n}${page === "inv_look" ? this.lookPage() : page === "inv_items" ? this.itemsPage() : this.manyPage()}`;
  }

  // ---- how invoices look ------------------------------------------------------------------------------------------------------------
  /** A made-up invoice so the look can be seen before the first real one. */
  private sample(): Invoice {
    const cur = this.c.inv().base, u = 10 ** (INV_DECIMALS[cur] ?? 2), lines: IvLine[] = [{ text: this.t("of_sample_item_1"), qty: 5000, unit: 50 * u, tax_bp: 1800, per: "hour", net: 250 * u, tax: 45 * u }, { text: this.t("of_sample_item_2"), qty: 2000, unit: 30 * u, tax_bp: 0, per: "piece", net: 60 * u, tax: 0 }];
    return { id: "", no: this.c.inv().peek("INV"), kind: "invoice", customer: "", currency: cur, rate: null, source: "one_off", ref: this.t("iv_hint_ref"), lines, net: 310 * u, tax: 45 * u, total: 355 * u, base: { net: 0, tax: 0, total: 0 }, state: "issued", issued: this.c.today(), due: this.c.today(), term: "", preparedBy: "", approvedBy: null, paid: 0, credited: 0, writtenOff: 0, baseDone: 0, of: null, reason: "", reminders: [], promise: null, disputed: false, plan: null, created: this.c.today(), address: this.t("crl_hint_address") };
  }
  private lookPage(): string {
    const L = this.c.inv(), K = L.look, num = (s: "INV" | "CN"): string => { const x = L.numbering[s], full = L.peek(s), front = x ? x.front : `${s}-`; return `<section class="of-form" aria-label="${ivdEsc(this.t(s === "INV" ? "of_page_inv_list" : "ak_notes_c"))}"><h3>${ivdEsc(this.t(s === "INV" ? "of_page_inv_list" : "ak_notes_c"))}</h3>${this.field(`front${s}`, "ivd_f_front", `${s}-2027-`, front)}${this.field(`next${s}`, "ivd_f_next", "1001", String(Number(full.slice(front.length))), "numeric")}${this.field(`digits${s}`, "ivd_f_digits", "4", String(x?.digits ?? 0), "numeric")}<div class="acl-acts">${this.btn(`num:${s}`, "acl_save")}</div></section>`; };
    const logo = `<h2>${ivdEsc(this.t("ivd_logo"))}</h2><section class="of-form" aria-label="${ivdEsc(this.t("ivd_logo"))}">${pictureRulesHtml(this.t, "logo")}<label class="of-field" for="ivdLogo"><span>${ivdEsc(this.t(K.logo ? "ivd_logo_add" : "ivd_logo_add"))}</span><input id="ivdLogo" type="file" accept="image/png,image/jpeg,image/webp" data-file="of:ivd:logo"></label>${this.logo.html(this.t, "of:ivd:pic", "ivdLogo")}${K.logo ? `<div class="acl-acts">${this.btn("nologo", "ivd_logo_drop")}</div>` : ""}</section>`;
    return `<div class="ivd-two"><div><h2>${ivdEsc(this.t("ivd_you"))}</h2><section class="of-form" aria-label="${ivdEsc(this.t("ivd_you"))}">${this.field("name", "ivd_f_name", this.t("of_sample_customer_1"), K.name || this.c.seller())}${this.area("address", "crl_f_address", this.t("crl_hint_address"), K.address)}${this.field("taxNumber", "so_f_taxno", "123456789", K.taxNumber)}${this.area("bank", "ivd_f_bank", this.t("gl_mk_bank_account"), K.bank)}
      ${this.c.langs ? `<label class="of-field" for="ivd_second"><span>${ivdEsc(this.t("ivc_second"))}</span><select id="ivd_second" data-in="of:ivd:second">${[["", this.t("ivc_second_none")] as [string, string], ...this.c.langs()].map(([v, w]) => `<option value="${ivdEsc(v)}"${v === (K.second ?? "") ? " selected" : ""}>${ivdEsc(w)}</option>`).join("")}</select></label>` : ""}${this.area("note", "acl_f_note", this.t("ivd_eg_note"), K.note)}${this.area("foot", "ivd_f_foot", this.t("ivd_eg_foot"), K.foot)}<label class="of-field" for="ivd_colour"><span>${ivdEsc(this.t("bd_main"))}</span><input class="bd-swatch" id="ivd_colour" type="color" value="${ivdEsc((K.colour ?? "#333333").toLowerCase())}" data-in="of:ivd:colour" placeholder="${ivdEsc(this.t("bd_pick"))}"></label><div class="acl-acts">${K.colour ? this.btn("nocolour", "bd_reset", "link") : ""}${this.btn("look", "acl_save", "primary")}</div></section>${logo}
      <h2>${ivdEsc(this.t("bd_layout"))}</h2><div class="pk-chips" role="group" aria-label="${ivdEsc(this.t("bd_layout"))}">${IV_LAYOUTS.map((l) => `<button class="pk-chip" aria-pressed="${l === K.layout}" data-act="of:ivd:layout:${l}">${ivdEsc(this.t(`ivd_lay_${l}`))}</button>`).join("")}</div>
      <h2>${ivdEsc(this.t("fc_shown"))}</h2><div class="ivd-ticks">${IV_SHOWN.map((k) => `<label class="of-check"><input type="checkbox" data-act="of:ivd:show:${k}"${K.hide.includes(k) ? "" : " checked"}><span>${ivdEsc(this.t(`ivd_s_${k}`))}</span></label>`).join("")}</div>
      <h2>${ivdEsc(this.t("cw_own_words"))}</h2><section class="of-form" aria-label="${ivdEsc(this.t("cw_own_words"))}"><p class="note">${ivdEsc(this.t("ivd_titles_how"))}</p>${IVD_TITLES.map((k) => this.field(`title_${k}`, IVD_TITLE_WORD[k], this.t(IVD_TITLE_WORD[k]), K.titles[k] ?? "")).join("")}<div class="acl-acts">${this.btn("look", "acl_save")}</div></section>
      <h2>${ivdEsc(this.t("ivd_num"))}</h2><p class="note">${ivdEsc(this.t("ivd_num_how"))}</p>${num("INV")}${num("CN")}</div>
      <div class="ivd-see"><h2>${ivdEsc(this.t("vf_sample_source"))}</h2>${ivPaperHtml(ivdPaper(this.c, { ...this.sample(), customer: "" }, "invoice"))}<p class="note">${ivdEsc(this.t("ivd_frozen"))}</p></div></div>`;
  }

  // ---- goods and services -----------------------------------------------------------------------------------------------------------
  private itemGrid(): DataGrid { return this.gi ??= new DataGrid("ivdi", [{ key: "text", label: "of_item", kind: "text", hint: "of_hint_item" }, { key: "price", label: "ivd_f_usual", kind: "text", hint: "iv_hint_amount" }, { key: "per", label: "wh_f_unit", kind: "choice", options: ivdPerOpts(this.t) }, { key: "tax", label: "iv_f_tax", kind: "text", eg: "18" }, { key: "currency", label: "gl_f_currency", kind: "text", eg: this.c.inv().base }], 2); }
  private itemsPage(): string {
    const L = this.c.inv(), rows = L.items.map((x) => `<tr><td data-label="${ivdEsc(this.t("of_item"))}"><bdi>${ivdEsc(x.text)}</bdi></td><td data-label="${ivdEsc(this.t("ivd_f_usual"))}"><span class="of-nowrap">${ivdEsc(this.c.money(x.price, x.currency))}</span>${x.per ? ` · ${ivdEsc(ivdPer(this.t, x.per))}` : ""}</td><td data-label="${ivdEsc(this.t("of_tax"))}">${ivdEsc(x.tax || "–")}</td><td data-label="${ivdEsc(this.t("of_col_action"))}"><button class="link" data-act="of:ivd:drop:${x.id}" aria-label="${ivdEsc(`${this.t("of_grid_remove_short")}: ${x.text}`)}">${ivdEsc(this.t("of_grid_remove_short"))}</button></td></tr>`).join("");
    return `<p class="note">${ivdEsc(this.t("ivd_items_how"))}</p>${L.items.length ? `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${["of_item", "ivd_f_usual", "of_tax", "of_col_action"].map((h) => `<th>${ivdEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="of-empty"><p>${ivdEsc(this.t("fc_none"))}</p></div>`}
      <h2>${ivdEsc(this.t("ivd_items_add"))}</h2>${this.itemGrid().html(this.t, ivdEsc, "of:ivd:grid", this.bad)}<div class="acl-acts">${this.btn("keep", "acl_save", "primary")}</div>`;
  }

  // ---- many at once -----------------------------------------------------------------------------------------------------------------
  private manyGrid(): DataGrid { return this.gm ??= new DataGrid("ivdm", [{ key: "customer", label: "of_customer", kind: "text", hint: "of_hint_customer" }, { key: "ref", label: "acl_f_ref", kind: "text", hint: "iv_hint_ref" }, ...ivdLineCols(this.t).filter((x) => x.key !== "per" && x.key !== "off")], 3); }
  private manyPage(): string {
    return `<p class="note">${ivdEsc(this.t("ivd_many_how"))}</p>${this.manyGrid().html(this.t, ivdEsc, "of:ivd:grid", this.badM)}<div class="acl-acts">${this.btn("many", "ivd_many_make", "primary")}</div>`;
  }
  /** One table to many drafts: rows with the same customer and reference make one invoice. Nothing is kept while a row has a problem. */
  private makeMany(): void {
    const L = this.c.inv(), g = this.manyGrid(), rows = g.filled(), day = this.c.today(), find = (n: string) => L.customers.find((x) => x.name.toLowerCase() === n.trim().toLowerCase());
    if (!rows.length) { this.badM = []; this.note = { ok: false, text: this.t("ex_why_empty") }; return; }
    g.rows = rows; const groups = new Map<string, { customer: string; ref: string; lines: IvLine[] }>();
    this.badM = rows.map((r) => { const c = find(r["customer"] ?? ""); if (!c) return "ivd_why_customer"; if (c.currency !== L.base) return "ivd_why_foreign"; const l = ivdLine(r, INV_DECIMALS[c.currency] ?? 2, this.c.codes(), day); if (typeof l === "string") return l; const k = `${c.id}|${(r["ref"] ?? "").trim()}`; (groups.get(k) ?? groups.set(k, { customer: c.id, ref: (r["ref"] ?? "").trim(), lines: [] }).get(k)!).lines.push(l); return null; });
    if (this.badM.some(Boolean)) { this.note = { ok: false, text: this.t("ivd_why_rows", { n: this.badM.filter(Boolean).length }) }; return; }
    let n = 0; for (const x of groups.values()) if (L.draft(x, this.c.who()).ok) n++;
    this.gm = null; this.badM = []; this.c.toList(n); this.jump = "inv_list";
  }

  // ---- acting ------------------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:ivd:")) return false;
    const p = a.split(":"), k = p[2] ?? "", v = p[3] ?? "", L = this.c.inv(), K = L.look; if (k !== "grid") this.note = null;
    if (k === "grid") { const rest = p.slice(3).join(":"), n = Math.max(this.itemGrid().act(rest), this.manyGrid().act(rest)); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "layout") K.layout = (IV_LAYOUTS as readonly string[]).includes(v) ? v as IvLayout : K.layout;
    else if (k === "show") K.hide = K.hide.includes(v as IvShown) ? K.hide.filter((x) => x !== v) : [...K.hide, v as IvShown];
    else if (k === "look") { for (const x of IVD_LOOK_TEXT) if (this.f[x] !== undefined) K[x] = this.f[x]!.trim(); for (const x of IVD_TITLES) if (this.f[`title_${x}`] !== undefined) K.titles[x] = this.f[`title_${x}`]!.trim().slice(0, 40); this.note = { ok: true, text: this.t("acl_ok_kept") }; }
    else if (k === "nocolour") delete K.colour;
    else if (k === "nologo") { K.logo = null; this.logo.probs = null; }
    else if (k === "pic") { if (this.logo.mend(v)) this.note = { ok: true, text: this.t("bd_asked") }; }
    else if (k === "num") { const s = v === "CN" ? "CN" : "INV", w = (x: string): number => { const y = this.f[`${x}${s}`]; return y !== undefined && /^\d{1,10}$/.test(y.trim()) ? Number(y) : y === undefined ? -2 : -1; }, had = L.numbering[s], full = L.peek(s), front = this.f[`front${s}`] ?? (had ? had.front : `${s}-`), next = w("next"), digits = w("digits"); const r = L.setNumbering(s, { front, next: next === -2 ? Number(/\d+$/.exec(full)?.[0] ?? 1) : next, digits: digits === -2 ? had?.digits ?? 0 : digits }); this.note = r.ok ? { ok: true, text: this.t("ivd_ok_num", { no: r.id! }) } : { ok: false, text: this.t(r.why!) }; if (r.ok) for (const x of ["front", "next", "digits"]) delete this.f[`${x}${s}`]; }
    else if (k === "drop") { L.dropItem(v); this.note = { ok: true, text: this.t("gl_ok_removed") }; }
    else if (k === "keep") {
      const g = this.itemGrid(), rows = g.filled(), left: Record<string, string>[] = []; this.bad = []; let n = 0;
      for (const r of rows) { const cur = (r["currency"] ?? "").trim().toUpperCase() || L.base, price = parseAmount(r["price"] ?? "", INV_DECIMALS[cur] ?? 2), tax = ivTaxes(r["tax"] ?? "", this.c.codes(), this.c.today()), x = !tax ? { ok: false, why: "ivd_why_tax" } : L.keepItem({ text: r["text"] ?? "", price: price ?? -1, currency: cur, per: r["per"] ?? "", tax: (r["tax"] ?? "").trim() }); if (x.ok) n++; else { left.push(r); this.bad.push(x.why ?? null); } }
      if (!rows.length) this.note = { ok: false, text: this.t("ex_why_empty") }; else { if (left.length) g.rows = left; else this.gi = null; this.note = left.length ? { ok: false, text: this.t("ivd_why_rows", { n: left.length }) } : { ok: true, text: this.t("ivd_ok_items", { n }) }; }
    }
    else if (k === "many") this.makeMany();
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:ivd:")) return false; const rest = key.slice(7);
    if (rest.startsWith("grid:")) { const g = rest.slice(5); if (!this.itemGrid().input(g, value)) this.manyGrid().input(g, value); }
    else if (rest === "colour") { if (palette(value)) this.c.inv().look.colour = value; }
    else if (rest === "second") { const L = this.c.inv(); if (value) L.look.second = value; else delete L.look.second; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    return true;
  }
  /** A logo file, checked on the device first; the cloud checks again before anybody else sees it. */
  async fileIn(key: string, bytes: Uint8Array): Promise<boolean> { if (key !== "of:ivd:logo") return false; this.note = null; await this.logo.take(bytes); return true; }
}
