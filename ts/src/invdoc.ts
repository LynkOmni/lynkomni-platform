/** The invoice itself in LynkInv (every option the leaders have, piece 1): what one line comes to (discount, one or two taxes, a
 *  price that already holds its tax), what an invoice may carry beside its lines, the goods and services a business keeps with their
 *  usual price, how the paper looks, and the papers made from the same record: invoice, pro forma, delivery note and receipt.
 *  Whole minor units only. A sent invoice never changes, and neither does its paper: the look is frozen on it when it is sent. */
import { mulDiv } from "./books.js";
import { pictureHtml, printPictures } from "./placeholder.js";
import type { TaxBook } from "./taxlive.js";

/** One tax of a line; account is where LynkAcc posts it when it comes from a tax code. */
export interface IvTax { name: string; bp: number; on_top?: boolean; account?: string }
export interface IvSumLine { qty: number; unit: number; tax_bp: number; off_bp?: number; taxes?: IvTax[] }
/** What an invoice carries beside its lines. Every field is frozen once the invoice is sent. */
export interface IvMore {
  date?: string; due?: string; off_bp?: number; included?: boolean; note?: string; foot?: string; to?: string;
  fields?: { name: string; value: string }[]; files?: { name: string; type: string; size: number }[]; early?: { bp: number; days: number }; /** Costs of ours that this invoice passes on, each once. */ costs?: string[];
}
export interface IvItem { id: string; text: string; price: number; currency: string; per: string; tax: string }
export const IV_LAYOUTS = ["clear", "classic", "compact"] as const;
export type IvLayout = (typeof IV_LAYOUTS)[number];
export const IV_SHOWN = ["reference", "unit", "quantity", "tax", "tax_number", "bank", "address"] as const;
export type IvShown = (typeof IV_SHOWN)[number];
export interface IvLook {
  layout: IvLayout; hide: IvShown[]; titles: Partial<Record<"invoice" | "item" | "quantity" | "price", string>>;
  name: string; address: string; taxNumber: string; bank: string; note: string; foot: string; logo: string | null; /** A second language beside the customer's own. */ second?: string; /** The business's own colour, as #RRGGBB. */ colour?: string;
}
export const ivLookStart = (): IvLook => ({ layout: "clear", hide: [], titles: {}, name: "", address: "", taxNumber: "", bank: "", note: "", foot: "", logo: null });
export const IV_PER = ["hour", "day", "piece", "kg", "litre", "metre", "month"] as const;

/** One line: the amount before tax and each tax on it. A tax on top of another is worked on the net plus the taxes before it. */
export function ivLine(l: IvSumLine, more: IvMore = {}): { net: number; tax: number; each: number[] } {
  let amount = mulDiv(l.qty, l.unit, 1000);
  amount -= mulDiv(amount, l.off_bp ?? 0, 10000); amount -= mulDiv(amount, more.off_bp ?? 0, 10000);
  const taxes: readonly IvTax[] = l.taxes ?? (l.tax_bp ? [{ name: "", bp: l.tax_bp }] : []);
  const on = (net: number): number[] => { let base = net; return taxes.map((t) => { const n = mulDiv(t.on_top ? base : net, t.bp, 10000); base += n; return n; }); };
  const sum = (a: number[]): number => a.reduce((s, n) => s + n, 0);
  if (!more.included || !taxes.length) { const each = on(amount); return { net: amount, tax: sum(each), each }; }
  let factor = 10000; for (const t of taxes) factor += t.on_top ? mulDiv(factor, t.bp, 10000) : t.bp;
  const each = on(mulDiv(amount, 10000, factor)); return { net: amount - sum(each), tax: sum(each), each };   // the net takes the last unit: together exactly the price
}
/** A tax as people type it: "18", "18 + 2", a tax code of the business, or two codes joined by a plus. Null when it cannot be read. */
export function ivTaxes(text: string, book: TaxBook | null, day: string): IvTax[] | null {
  const parts = text.split("+").map((x) => x.trim()).filter(Boolean), out: IvTax[] = [];
  if (parts.length > 2) return null;
  for (const p of parts) {
    const m = /^(\d{1,3})(?:[.,](\d{1,2}))?\s*%?$/.exec(p);
    if (m) { const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")); if (bp > 10000) return null; out.push({ name: "", bp }); continue; }
    const c = book?.code(p.toUpperCase()), bp = c ? book!.rateOn(c.code, day) : null;
    if (!c || bp === null) return null;
    out.push({ name: c.code, bp, ...(c.compound ? { on_top: true } : {}), ...(c.account ? { account: c.account } : {}) });
  }
  return out;
}

export type IvPaperKind = "invoice" | "credit_note" | "pro_forma" | "delivery_note" | "receipt";
export interface IvPaper {
  kind: IvPaperKind; layout: IvLayout; title: string; title2: string; logo: string | null; seller: string[]; buyer: string[]; to: string[];
  facts: [string, string][]; head: string[]; num: number[]; rows: string[][]; sums: [string, string][]; note: string; foot: string; pay: string[]; draft: string; /** The colour of the title and the total, readable in both themes. */ ink?: { light: string; dark: string };
}
const ivPaperEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The paper as a page part; the same drawing for the preview and for print. */
export function ivPaperHtml(p: IvPaper): string {
  const e = ivPaperEsc, lines = (a: string[]): string => a.filter(Boolean).map((x, n) => `<span${n ? "" : ' class="ivp-first"'}><bdi>${e(x)}</bdi></span>`).join("");
  const num = (i: number): string => (p.num.includes(i) ? ' class="n"' : "");
  return `<article class="ivp ivp-${p.layout}" data-names="off"${p.ink ? ` style="--ivp-l:${e(p.ink.light)};--ivp-d:${e(p.ink.dark)}"` : ""}>${p.draft ? `<p class="ivp-draft">${e(p.draft)}</p>` : ""}
    <header class="ivp-top"><div class="ivp-seller">${p.logo ? pictureHtml(p.logo, p.seller[0] ?? "", "3 / 1") : ""}${lines(p.seller)}</div>
      <div class="ivp-title"><strong>${e(p.title)}</strong>${p.title2 ? `<span>${e(p.title2)}</span>` : ""}</div></header>
    <div class="ivp-who"><div>${lines(p.buyer)}</div>${p.to.length ? `<div>${lines(p.to)}</div>` : ""}<dl>${p.facts.map(([k, v]) => `<div><dt>${e(k)}</dt><dd><bdi>${e(v)}</bdi></dd></div>`).join("")}</dl></div>
    <table class="ivp-lines"><thead><tr>${p.head.map((h, i) => `<th${num(i)}>${e(h)}</th>`).join("")}</tr></thead><tbody>${p.rows.map((r) => `<tr>${r.map((c, i) => `<td${num(i)}><bdi>${e(c)}</bdi></td>`).join("")}</tr>`).join("")}</tbody></table>
    ${p.sums.length ? `<dl class="ivp-sums">${p.sums.map(([k, v], i) => `<div${i === p.sums.length - 1 ? ' class="ivp-last"' : ""}><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join("")}</dl>` : ""}
    ${p.note ? `${p.note.split("\n").map((x) => `<p class="ivp-note"><bdi>${e(x)}</bdi></p>`).join("")}` : ""}${p.pay.length ? `<div class="ivp-pay">${lines(p.pay)}</div>` : ""}${p.foot ? `<footer class="ivp-foot"><bdi>${e(p.foot)}</bdi></footer>` : ""}</article>`;
}
/** The rules the paper is drawn with when it is printed (on screen the same names are styled in web/shell/office.css). */
const IVP_PRINT = `@page{size:A4;margin:16mm}body{font:10.5pt/1.45 var(--font-body,sans-serif);color:#000;margin:0}.ivp-top,.ivp-who{display:flex;justify-content:space-between;gap:12mm;margin-block-end:8mm}.ivp-seller span,.ivp-who div>span,.ivp-pay span{display:block}.ivp-seller img{display:block;max-block-size:18mm;max-inline-size:55mm;margin-block-end:3mm}.ivp-first{font-weight:700}.ivp-title{text-align:end}.ivp-note{margin:0 0 4mm}.ivc-part{margin-block-end:6mm;break-inside:avoid}.ivc-part h3{font-size:13pt;margin:0 0 2mm}.ivc-part p{margin:0 0 3mm;white-space:pre-line}.ivc-part img{display:block;max-inline-size:100%;max-block-size:80mm}.ivp-title strong{display:block;font-size:20pt;color:var(--ivp-l,#000)}.ivp-title span{color:#333}dl{margin:0}dl>div{display:flex;justify-content:space-between;gap:8mm}dd{margin:0;font-variant-numeric:tabular-nums}table{border-collapse:collapse;inline-size:100%}thead{display:table-header-group}tr{break-inside:avoid}th,td{text-align:start;padding:2mm;border-block-end:.3pt solid #999}.n{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}.ivp-sums{margin-block:4mm;margin-inline-start:auto;inline-size:80mm;break-inside:avoid}.ivp-last{font-weight:700;font-size:12.5pt;border-block-start:1pt solid #000;padding-block-start:2mm;margin-block-start:2mm}.ivp-draft{font-weight:700;border:1pt solid #000;padding:2mm;text-align:center}.ivp-foot{margin-block-start:10mm;color:#333;border-block-start:.3pt solid #999;padding-block-start:3mm}.ivp-classic .ivp-title strong{letter-spacing:0;font-weight:400}.ivp-classic th{border-block:1pt solid #000}.ivp-classic td{border:0}.ivp-compact{font-size:9pt;line-height:1.3}.ivp-compact .ivp-top,.ivp-compact .ivp-who{margin-block-end:4mm}.ivp-compact th,.ivp-compact td{padding:1mm}`;
export function ivPaperPrint(ps: readonly IvPaper[], lang: string, dir: "ltr" | "rtl"): string {
  return `<!DOCTYPE html><html lang="${ivPaperEsc(lang)}" dir="${dir}"><head><meta charset="utf-8"><title>${ivPaperEsc([ps[0]?.title, ps[0]?.title2].filter(Boolean).join(" "))}</title><style>${IVP_PRINT}.ivp+.ivp{break-before:page}</style></head><body>${printPictures(ps.map(ivPaperHtml).join(""))}</body></html>`;
}
