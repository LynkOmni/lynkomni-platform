/** LynkTrace's pages Papers and News, and Waiting and Emissions (build section 7B), drawn from ts/src/traceplus.ts only. The host is
 *  ts/src/traceview.ts, which gives its own parts, so every LynkTrace page looks and answers the same. Words: tc_x_ in web/office. */
import { flMilli } from "./fleetlive.js";
import { uploadHtml } from "./placeholder.js";
import { SHIPPING } from "./shipping.generated.js";
import { sha256, shaHex } from "./sha256.js";
import type { LiveTrace, TrLeg, TrShipment } from "./tracelive.js";
import type { TpHost } from "./tracepack.js";
import { LiveTracePlus } from "./traceplus.js";
import type { TxAbout, TxPaperKind, TxWait } from "./traceplus.js";

export const TX_WHY: Record<string, string> = { x_type: "tc_x_why_file", x_too_big: "tc_x_why_file", x_already_there: "tc_x_why_file", x_contact: "tc_x_why_contact", x_name_missing: "crl_why_name", x_about: "tc_x_why_about", x_source: "tc_x_why_source", x_amount: "acl_why_amount", x_currency: "cf_why_currency", x_state: "sd_why_state", x_no_leg: "sd_why_state", x_too_many: "sd_why_state" };
const TX_ABOUT: Record<TxAbout, string> = { problem: "tc_x_problem", late: "tc_x_late", delivered: "tc_x_done" };
const TX_PAPER: Record<TxPaperKind, string> = { waybill: "tc_x_waybill", packing_list: "tc_x_packing", invoice: "of_doc_invoice", certificate: "dv_p_certificate", proof_of_delivery: "mq_e_delivery", other: "ex_cat_other" };
const TX_MODE: Record<TrLeg["mode"], string> = { road: "tc_x_road", rail: "tc_x_rail", sea: "tc_x_sea", air: "tc_x_air" };
const TX_WAIT: Record<TxWait["state"], string> = { free: "tc_x_free", soon: "tc_x_soon", costs: "tc_x_costs" };
const txNum = (s: string | undefined): number => (/^\d{1,6}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN);

export class TracePlusPages {
  readonly X: LiveTracePlus;
  constructor(private h: TpHost, private L: LiveTrace) { this.X = new LiveTracePlus(L); }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private said(r: { ok: boolean; why?: string }): boolean { return this.h.said(r.ok || r.why === "not_allowed" ? r : { ...r, why: `x_${r.why}` }); }
  private ship(): TrShipment | undefined { return this.L.get(this.h.pick("xs", this.L.shipments)); }
  private chooser(): string { return `<div class="acl-form">${this.h.select("txS", "xs", "acl_col_reference", this.L.shipments.map((s) => [s.id, `${s.ref} · ${this.h.way(s)}`]))}</div>`; }
  private kg(g: number): string { return (g / 1000).toFixed(1); }
  papersPage(): string {
    const h = this.h, top = h.top("tc_papers"), s = this.ship(); if (!s) return top + h.none(); const { people, papers } = this.X.of(s);
    const files = `${papers.map((p) => `<p><strong>${h.esc(this.t(TX_PAPER[p.kind]))}</strong> <span class="note">${h.esc(h.when(p.t))}</span></p>${uploadHtml(p.name, 100, "queued", this.h.t)}`).join("") || h.none()}<div class="acl-form">${h.select("txK", "xk", "crl_f_kind", SHIPPING.plus.paper_kinds.map((k) => [k, this.t(TX_PAPER[k])]))}<label class="of-field" for="txF"><span>${h.esc(this.t("tc_x_add"))}</span><input id="txF" type="file" data-file="of:tx:paper" accept=".jpg,.jpeg,.png,.webp,.pdf"></label></div>`;
    const who = people.length ? h.table(["crl_f_name", "tc_x_about", "of_col_state", "of_col_action"], people.map((p) => [`<strong dir="auto">${h.esc(p.name)}</strong>`, h.esc(p.about.map((a) => this.t(TX_ABOUT[a])).join(", ")), h.esc(this.t(p.yes === null ? "tc_x_asked" : "tc_x_yes")), `${p.yes === null && h.sample() ? h.btn(`x:yes:${p.id}`, "tc_x_sample_yes", "link") : ""}${h.btn(`x:drop:${p.id}`, "ex_remove", "link")}`])) : h.none();
    const boxes = (Object.keys(TX_ABOUT) as TxAbout[]).map((a) => `<label class="of-check"><input type="checkbox" data-in="of:tc:f:xa-${a}"${this.on(a) ? " checked" : ""}><span>${h.esc(this.t(TX_ABOUT[a]))}</span></label>`).join("");
    this.X.tell(); const news = this.X.news.filter((n) => n.shipment === s.id).slice(-20).reverse(), told = news.length ? h.section(this.t("tc_x_sent"), h.table(["crl_f_name", "of_col_what", "of_col_date"], news.map((n) => [`<span dir="auto">${h.esc(this.X.people.find((p) => p.id === n.person)?.name ?? "")}</span>`, h.esc(this.t(TX_ABOUT[n.about])), `<bdi class="sch-day">${h.esc(h.when(n.t))}</bdi>`]))) : "";
    return `${top}${this.chooser()}${h.section(this.t("tc_x_papers"), files)}${h.section(this.t("tc_x_people"), `${who}<div class="acl-form">${h.field("txN", "xn", "tc_x_contact", this.t("tc_x_name_eg"))}</div><p class="note" id="txAb">${h.esc(this.t("tc_x_about"))}</p><div class="rm-many" role="group" aria-labelledby="txAb">${boxes}</div><div class="acl-acts">${h.btn("x:invite", "tc_x_invite", "primary")}</div>`)}${told}`;
  }
  private on(a: string): boolean { return ["true", "on"].includes(this.h.f[`xa-${a}`] ?? ""); }
  costsPage(): string {
    const h = this.h, s = this.ship(), X = this.X; if (h.f["xcur"] === undefined) h.f["xcur"] = h.cur(); const w = X.waits(), modes = SHIPPING.modes.map((m): [string, string] => [m, this.t(TX_MODE[m])]);
    const waits = `${w.length ? h.table(["acl_col_reference", "tc_carrier", "of_col_state", "tc_x_until", "tc_x_days", "of_col_amount", "of_col_action"], w.map((x) => [`<strong><bdi>${h.esc(this.L.get(x.shipment)!.ref)}</bdi></strong>`, `<bdi>${h.esc(x.carrier)}</bdi>`, x.state === "free" || x.ended ? h.esc(this.t(x.ended ? "tc_x_ended" : "tc_x_free")) : `<strong>${h.esc(this.t(TX_WAIT[x.state]))}</strong>`, `<bdi class="sch-day">${h.esc(h.when(x.until))}</bdi>`, String(x.over_days), x.cost ? `<bdi>${h.esc(h.money(x.cost, x.currency))}</bdi>` : "–", x.ended ? "–" : h.btn(`x:took:${x.shipment}|${x.leg}`, "tc_x_collect", "link")]), [4, 5]) : h.none()}
      <h3>${h.esc(this.t("tc_x_rate"))}</h3>${X.rates.map((r) => `<p><strong><bdi>${h.esc(r.carrier)}</bdi></strong> · ${h.esc(this.t("tc_x_free_days"))}: ${Math.round(r.free_s / 86_400)} · ${r.steps.map((x) => `<bdi>${h.esc(h.money(x.day, r.currency))}</bdi>`).join(" → ")}</p>`).join("")}<div class="acl-form">${h.field("txC", "xc", "tc_carrier", "SeaCo")}${h.field("txD", "xd", "tc_x_free_days", "5")}${h.field("txP", "xp", "tc_x_first", "75.00")}${h.field("txA", "xaf", "tc_x_after", "4")}${h.field("txQ", "xq", "tc_x_dearer", "120.00")}${h.field("txU", "xcur", "gl_f_currency", "EUR")}</div><div class="acl-acts">${h.btn("x:rate", "acl_save", "primary")}</div>`;
    const e = s ? X.emissions(s.id) : null, legs = s && e ? `${this.chooser()}<p role="status"><strong>${h.esc(this.t(e.whole ? "tc_x_kg" : "tc_x_part", { n: this.kg(e.grams) }))}</strong></p>${h.table(["tc_x_leg", "tc_x_mode", "tc_x_km", "tc_x_co2", "fa_col_source"], e.legs.map((l) => [`<bdi>${h.esc(`${s.legs[l.leg]!.from} → ${s.legs[l.leg]!.to}`)}</bdi>`, h.esc(this.t(TX_MODE[l.mode])), l.km === null ? "–" : String(l.km), l.grams === null ? "–" : h.esc(this.t("tc_x_kg", { n: this.kg(l.grams) })), `<span dir="auto">${h.esc(l.source || "–")}</span>`]))}
      <div class="acl-form">${h.select("txL", "xl", "tc_x_leg", s.legs.map((l, i) => [String(i), `${l.from} → ${l.to}`]))}${h.field("txM", "xkm", "tc_x_km", "480")}</div><div class="acl-acts">${h.btn("x:km", "acl_save")}</div>` : "";
    const co2 = `${legs}<div class="acl-form">${h.select("txO", "xm", "tc_x_mode", modes)}${h.field("txG", "xg", "tc_x_figure", "62.5")}${h.field("txR", "xr", "fa_col_source", this.t("tc_x_source_eg"))}</div><div class="acl-acts">${h.btn("x:factor", "acl_save")}</div>`;
    const by = (["carrier", "road", "month"].includes(h.f["xby"] ?? "") ? h.f["xby"] : "carrier") as "carrier" | "road" | "month", g = X.figures(h.who(), by), figures = g ? h.section(this.t("tc_x_figures"), `<div class="acl-form">${h.select("txB", "xby", "tc_x_by", [["carrier", this.t("tc_carrier")], ["month", this.t("gl_col_month")], ["road", this.t("tc_x_route")]])}</div>${g.length ? h.table([by === "carrier" ? "tc_carrier" : by === "road" ? "tc_x_route" : "gl_col_month", "tc_x_trips", "of_case_on_time", "tc_x_avg"], g.map((x) => [`<strong><bdi>${h.esc(x.key)}</bdi></strong>`, String(x.n), x.on_time_bp === null ? h.esc(this.t("tc_x_few")) : `${Math.floor(x.on_time_bp / 100)}%`, x.late_s === null ? "–" : String(Math.round(x.late_s / 60))]), [1]) : h.none()}`) : "";
    return `${h.top("tc_costs")}${h.section(this.t("tc_x_waits"), `<p class="note">${h.esc(this.t("tc_x_waits_note"))}</p>${waits}`)}${h.section(this.t("tc_x_co2"), `<p class="note">${h.esc(this.t("tc_x_co2_note"))}</p>${co2}`)}${figures}`;
  }
  file(name: string, data: Uint8Array): void { const s = this.ship(); if (s) this.said(this.X.file(this.h.who(), s.id, { kind: (this.h.f["xk"] || SHIPPING.plus.paper_kinds[0]) as TxPaperKind, name, data, sha: shaHex(sha256(data)) })); }
  act(rest: string): void {
    const [k = "", v = ""] = rest.split(":"), h = this.h, f = h.f, X = this.X, by = h.who(), s = this.ship(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    if (k === "invite" && s) { const name = f["xn"] ?? "", about = (Object.keys(TX_ABOUT) as TxAbout[]).filter((a) => this.on(a)); if (this.said(X.invite(by, s.id, { name, contact: name, about }))) clear("xn", ...about.map((a) => `xa-${a}`)); }
    else if (k === "yes" && h.sample()) { const p = X.people.find((x) => x.id === v); if (p) this.said(X.answer(v, p.about)); }
    else if (k === "drop") this.said(X.drop(by, v));
    else if (k === "took") { const [id = "", leg = ""] = v.split("|"); this.said(X.collect(by, id, Number(leg))); }
    else if (k === "rate") { const cur = (f["xcur"] ?? "").trim().toUpperCase(), ok = /^[A-Z]{3}$/.test(cur), m = (x: string | undefined): number => (ok ? h.minor(x ?? "", cur) : null) ?? NaN, later = !!(f["xaf"] ?? "").trim() || !!(f["xq"] ?? "").trim(); if (this.said(X.setRate(by, { carrier: f["xc"] ?? "", free_s: txNum(f["xd"]) * 86_400, currency: cur, steps: [{ after_s: 0, day: m(f["xp"]) }, ...(later ? [{ after_s: txNum(f["xaf"]) * 86_400, day: m(f["xq"]) }] : [])] }))) clear("xc", "xd", "xp", "xaf", "xq"); }
    else if (k === "km" && s) { const i = s.legs[Number(f["xl"] || 0)] ? Number(f["xl"] || 0) : 0; if (this.said(X.setKm(by, s.id, i, txNum(f["xkm"])))) clear("xkm"); }
    else if (k === "factor") { if (this.said(X.setFactor(by, (f["xm"] || SHIPPING.modes[0]) as TrLeg["mode"], flMilli(f["xg"] ?? "") ?? NaN, f["xr"] ?? ""))) clear("xg", "xr"); }
  }
  /** The labelled sample: one shipment with a paper and two people outside, figures for the road, and a carrier that charges for waiting. */
  sample(a: string, b: string): void {
    const X = this.X, by = "grace", came = this.L.shipments.map((s) => s.legs.at(-1)!).find((l) => l.came !== null), jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]); this.h.f["xs"] = a;
    X.file(by, a, { kind: "waybill", name: "waybill-1040.jpg", data: jpg, sha: "sample" }); const p = X.invite(by, a, { name: this.t("tc_x_name_eg"), contact: "sample", about: ["problem", "late"] }).id; if (p) X.answer(p, ["problem", "late"]); X.invite(by, a, { name: this.t("tc_eg_who"), contact: "sample", about: ["delivered"] });
    X.setFactor(by, "road", 62_500, this.t("tc_x_source_eg")); X.setKm(by, a, 0, 480); void b; if (came) X.setRate(by, { carrier: came.carrier, free_s: 0, steps: [{ after_s: 0, day: this.h.minor("75.00", this.h.cur()) ?? 0 }, { after_s: 4 * 86_400, day: this.h.minor("120.00", this.h.cur()) ?? 0 }], currency: this.h.cur() });
  }
}
