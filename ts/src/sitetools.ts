/** The website's free tools that nobody waits for (LITE UPDATE 96): the barcode maker, the picture resizer, the logo maker and the shop policy
 *  maker travel in the page's later part and are drawn when one of their pages opens. What a person types or opens stays on this page. */
import { BAR_MAX, barMake, barSvg } from "./barmake.js";
import { noticeHtml } from "./errorbox.js";
import type { ToolId } from "./freetools.js";
import { LogoMaker } from "./logomaker.js";
import { deliverOutput, outputsHtml, type OutDoc, type OutputKind } from "./outputs.js";
import { showPictures } from "./placeholder.js";
import { POLICY_FIELDS, policyDoc, policyMissing, type PolicyField, type PolicyIn } from "./shoppolicy.js";
import { SitePhoto } from "./sitephoto.js";
type T = (k: string, v?: Record<string, string | number>) => string;
const stEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const stNum = (n: number, locale: string): string => { try { return new Intl.NumberFormat(locale).format(n); } catch { return String(n); } };
export const LATE_TOOLS: readonly string[] = ["barcode", "photo", "logo", "policy"];
export class SiteTools {
  private photo: SitePhoto; private logo: LogoMaker; private bar = { v: "", asked: "", tried: false }; private pol: { v: PolicyIn; tried: boolean; doc: OutDoc | null } = { v: {}, tried: false, doc: null };
  constructor(redraw: () => void, root: () => HTMLElement) { this.photo = new SitePhoto(redraw); this.logo = new LogoMaker(root); }
  html(id: ToolId, t: T, locale: string): string { return id === "photo" ? this.photo.html(t, locale) : id === "logo" ? this.logo.html(t) : id === "policy" ? this.policy(t, locale) : this.barcode(t, locale); }
  private barcode(t: T, locale: string): string {
    const B = this.bar, b = B.tried ? barMake(B.asked) : null, bad = B.tried && (!b || b === "check"); let out = "";
    if (b && b !== "check") { const svg = barSvg(b, `${t("ws_tl_barcode_nav")}: ${b.text}`, stEsc); out = `<div class="ws-tlqr ws-tlbar" role="status">${svg}<a class="ws-ghost" download="barcode-${stEsc(b.text.replace(/[^A-Za-z0-9]+/g, "-"))}.svg" href="data:image/svg+xml,${encodeURIComponent(svg)}">${stEsc(t("ws_tl_photo_save"))}</a>${b.kind === "product" ? `<p>${stEsc(t("ws_tl_gs1"))}</p>` : ""}</div>`; }
    return `<div class="ws-tlfields"><label class="field" for="wsTool_digits"><span>${stEsc(t("ws_tl_digits"))}</span><input type="text" id="wsTool_digits" dir="ltr" data-in="site:bar" value="${stEsc(B.v)}" placeholder="400638133393" autocomplete="off"${bad ? ' aria-invalid="true"' : ""}></label></div>${bad ? noticeHtml(t, { level: "error", field: "wsTool_digits", text: `${t("ws_tl_digits")}: ${t("ws_tl_bad")}`, how: t("ws_tl_digits_how", { max: stNum(BAR_MAX, locale) }) }) : ""}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:bar">${stEsc(t("ws_tl_make"))}</button></p>${out}`;
  }
  /** The shop policy maker: six boxes, then the policy on paper with print and files. */
  private policy(t: T, locale: string): string {
    const P = this.pol, bad = P.tried ? policyMissing(P.v) : [], eg: Record<PolicyField, string> = { shop: t("ws_tp_eg_shop"), days: "14", payer: "", money: "7", delivery: "3", reach: "hello@example.com" };
    const label = (k: PolicyField): string => t(`ws_po_${k}`);
    const box = (k: PolicyField): string => k === "payer" ? `<label class="field" for="wsPol_payer"><span>${stEsc(label(k))}</span><select id="wsPol_payer" data-policy="payer">${["shop", "customer"].map((x) => `<option value="${x}"${(P.v.payer ?? "shop") === x ? " selected" : ""}>${stEsc(t(`ws_po_payer_${x}`))}</option>`).join("")}</select></label>`
      : `<label class="field" for="wsPol_${k}"><span>${stEsc(label(k))}</span><input type="text" id="wsPol_${k}" data-in="site:policy:${k}"${k === "shop" || k === "reach" ? ' dir="auto"' : ' inputmode="numeric" dir="ltr"'} value="${stEsc(P.v[k] ?? "")}" placeholder="${stEsc(eg[k])}" autocomplete="off"${bad.includes(k) ? ' aria-invalid="true"' : ""}></label>`;
    const say = bad.map((k) => noticeHtml(t, { level: "error", field: `wsPol_${k}`, text: `${label(k)}: ${t("ws_tl_bad")}`, how: k === "shop" || k === "reach" ? t("fd_must_type") : t("ws_tl_range", { min: stNum(k === "days" ? 0 : 1, locale), max: stNum(365, locale) }) })).join("");
    const paper = !P.doc ? "" : `<div class="ws-paper ws-policy" role="status"><h2>${stEsc(P.doc.title)}</h2>${P.doc.about.map((x) => `<p dir="auto">${stEsc(x)}</p>`).join("")}${P.doc.sections.map((s) => `<h3>${stEsc(s.heading)}</h3>${(s.lines ?? []).map((x) => `<p dir="auto">${stEsc(x)}</p>`).join("")}`).join("")}</div>${outputsHtml(t, stEsc, "site:policyout", "ws-ghost")}<p class="ws-pfnote">${stEsc(t("ws_po_law"))}</p>`;
    return `<div class="ws-tlfields">${POLICY_FIELDS.map(box).join("")}</div>${say}<p class="ws-ctas"><button type="button" class="ws-primary" data-act="site:policy">${stEsc(t("ws_po_make"))}</button></p>${paper}`;
  }
  private logoOut(t: T): void { const box = document.getElementById("wsLogoOut"); if (box) { box.innerHTML = this.logo.out(t); showPictures(box); } }
  /** Typing: kept here; the logo alone is drawn again. */
  input(el: HTMLInputElement, t: T): boolean {
    const k = el.dataset["in"] ?? ""; if (k === "site:bar") this.bar.v = el.value; else if (k.startsWith("site:logo:")) { this.logo.set(k.slice(10), el.value); this.logoOut(t); }
    else if (k.startsWith("site:policy:")) this.pol.v = { ...this.pol.v, [k.slice(12)]: el.value }; else if (el.dataset["photoWidth"] !== undefined) this.photo.width = el.value; else return false; return true;
  }
  change(el: HTMLInputElement, t: T): boolean {
    const d = el.dataset; if (d["photo"] !== undefined) this.photo.pick(el.files?.[0]); else if (d["photoUse"] !== undefined) this.photo.set(el.value); else if (d["photoWidth"] !== undefined) { this.photo.width = el.value; this.photo.make(); }
    else if (d["logo"] !== undefined) { this.logo.set(d["logo"], el.value); this.logoOut(t); } else if (d["policy"] !== undefined) this.pol.v = { ...this.pol.v, payer: el.value }; else return false; return true;
  }
  /** One press; "out" when a file left and nothing needs drawing. */
  act(a: string, t: T, o: { lang: string; dir: "ltr" | "rtl"; locale: string }): "draw" | "out" | "" {
    if (a === "site:bar") { this.bar.tried = true; this.bar.asked = this.bar.v; return "draw"; }
    if (a === "site:policy") { this.pol.tried = true; this.pol.doc = policyDoc(this.pol.v, t, { lang: o.lang, dir: o.dir, num: (n) => stNum(n, o.locale) }); return "draw"; }
    if (a.startsWith("site:policyout:")) { if (this.pol.doc) deliverOutput(this.pol.doc, a.split(":")[2] as OutputKind); return "out"; }
    return "";
  }
}
