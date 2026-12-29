/** The pages for several homes at once (build section 9B; ts/src/propertymany.ts), beside ts/src/propertyview.ts: a new year offered to
 *  many tenants, agreement texts for re-use, and the week of whoever repairs. Words: web/office (prp_). */
import { PROPERTY } from "./property.generated.js";
import type { LetTerms } from "./propertylive.js";
import { LivePropertyMany, PM_GAPS } from "./propertymany.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc, pqInt } from "./propertyview.js";

export class PropertyManyView {
  private kept: LivePropertyMany | null = null;
  constructor(private v: PropertyView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  get M(): LivePropertyMany { const v = this.v; return this.kept?.h === v.H && this.kept.care === v.K ? this.kept : (this.kept = new LivePropertyMany(v.H, v.K)); }
  private name(id: string | null): string { return id ? this.v.H.staff.find((s) => s.id === id)?.name ?? this.v.K.workers.find((w) => w.id === id)?.name ?? id : "–"; }
  sample(): void { const id = this.M.setText("mia", { name: this.t("prp_t_eg_name"), kind: "home", words: this.t("prp_t_eg"), lawyer: "" }).id; if (id) this.M.okText(id, "olu"); }

  yearBox(): string {
    const v = this.v, M = this.M, H = v.H, can = M.ending(v.P.id, PROPERTY.many.ahead_days), ys = M.years.filter((y) => y.place === v.P.id);
    const lists = ys.map((y) => { const g = M.signed(y.id); return `<h3>${pqEsc(`${this.t("fa_term_months", { n: y.months })} · ${v.c.share(y.bp)}`)}</h3>${v.table(["prp_tenant", "acl_f_from", "so_f_promo_to", "bu_hint_prefix", "of_col_state"], y.list.map((x) => { const l = H.lease(x.lease)!, p = x.page === null ? null : l.pages[x.page]!; return [pqEsc(v.leaseName(l)), pqEsc(x.from), pqEsc(x.to), pqEsc(v.m(x.rent)), pqEsc(this.t(!y.ok ? "of_claim_submitted" : x.why ? "prp_y_left" : p && l.tenants.every((n) => p.signed[n]) ? "ct_h_signed" : "ct_waits_sign"))]; }), [3])}${y.ok ? `<p class="note">${pqEsc(this.t("prp_y_signed", { n: g.yes, all: g.of }))}</p>` : `<div class="acl-acts">${v.btn(`myok:${y.id}`, "prp_approve_send", "primary")}${v.btn(`mydrop:${y.id}`, "gl_remove")}</div>`}`; }).join("");
    const pick = can.map((x) => `<label class="of-check"><input type="checkbox" data-in="of:prp:f:my_${x.lease.id}"${v.f[`my_${x.lease.id}`] === "true" || v.f[`my_${x.lease.id}`] === "on" ? " checked" : ""}><span>${pqEsc(`${v.leaseName(x.lease)} · ${x.ends} · ${v.m(H.rentOn(x.lease, x.ends))}`)}</span></label>`).join("");
    return v.section(this.t("prp_y_title"), `<p class="note">${pqEsc(this.t("prp_y_rule"))}</p>${lists}${can.length ? v.form(`<div class="prp-picks">${pick}</div>${v.field("mymonths", "gl_f_months", "12", "numeric")}${v.field("mybp", "prp_rise_percent", "3", "decimal")}${v.field("mywords", "sd_col_text", this.t("prp_y_eg"))}`, v.btn("myset", "prp_y_do")) : `<p class="note">${pqEsc(this.t("prp_y_none", { n: PROPERTY.many.ahead_days }))}</p>`}`);
  }
  textBox(): string {
    const v = this.v, M = this.M, rows = [...M.texts].reverse().map((x) => [v.two(x.name, `${this.t("gl_version_n", { n: x.version })} · ${x.lawyer ? this.t("prp_t_lawyer", { name: x.lawyer }) : this.t("prp_t_no_lawyer")}`), `<span dir="auto">${pqEsc(x.words)}</span>`, x.ok ? pqEsc(this.name(x.ok)) : v.btn(`mtok:${x.id}`, "of_do_approve", "link")]);
    return v.section(this.t("prp_t_title"), `<p class="note">${pqEsc(this.t("prp_t_rule", { list: PM_GAPS.map((g) => `{${g}}`).join(" ") }))}</p>${rows.length ? v.table(["crl_f_name", "sd_col_text", "gl_col_approved_by"], rows) : ""}${v.form(v.field("mtname", "crl_f_name", this.t("prp_t_eg_name")) + `<label class="of-field" for="prp_mtwords"><span>${pqEsc(this.t("sd_col_text"))}</span><textarea id="prp_mtwords" data-in="of:prp:f:mtwords" data-draft="prp:text" rows="4" placeholder="${pqEsc(this.t("of_grid_eg", { x: this.t("prp_t_eg") }))}">${pqEsc(v.f["mtwords"] ?? "")}</textarea></label>` + v.field("mtlaw", "prp_t_who", "Law Office Ama"), v.btn("mtset", "acl_save"))}`);
  }
  /** The chooser for a new agreement, and its words with every gap filled from the same form. */
  pickText(): string { const l = this.M.ready("home"); return l.length ? this.v.select("ltext", "prp_t_title", [["", this.t("prp_t_empty")], ...l.map((x) => [x.id, x.name] as [string, string])]) : ""; }
  words(d: Pick<LetTerms, "unit" | "tenants" | "from" | "rent" | "notice_days">): string { const v = this.v, id = v.f["ltext"] ?? ""; return !id ? "" : this.M.fill(id, { home: v.H.unit(d.unit)?.name ?? "", tenants: d.tenants.join(", "), rent: Number.isFinite(d.rent) ? v.m(d.rent) : "", from: d.from, notice: String(d.notice_days) }) ?? ""; }
  weekBox(): string {
    const v = this.v, start = Math.floor(v.now() / 86_400) * 86_400 + 604_800 * Number(v.f["mweek"] || 0), w = this.M.week(v.who, v.P.id, start), where = (j: { unit: string | null }): string => (j.unit ? v.H.unit(j.unit)!.name : this.t("prp_shared_area"));
    const rows = w.visits.map((x) => [v.two(v.c.time(x.from), `– ${v.c.time(x.to)}`), v.two(x.job.what, where(x.job)), pqEsc(this.name(x.who)), `${pqEsc(this.t(x.yes ? "prp_w_yes" : "prp_w_wait"))}${x.clash ? `<br><strong>${pqEsc(this.t("prp_w_clash"))}</strong>` : ""}`]);
    return v.section(this.t("prp_w_title"), `<div class="acl-acts">${Number(v.f["mweek"] || 0) > 0 ? v.btn("mweek:-1", "prp_w_before") : ""}${v.btn("mweek:1", "prp_w_next")}</div>${rows.length ? v.table(["prp_date_time", "of_col_what", "of_col_who", "prp_tenant"], rows) : `<p class="note">${pqEsc(this.t("prp_w_none"))}</p>`}${w.none.length ? `<h3>${pqEsc(this.t("prp_w_no_time"))}</h3>${v.table(["of_col_what", "prp_how_urgent", "of_col_action"], w.none.map((j) => [v.two(j.what, where(j)), pqEsc(this.t({ urgent: "of_prio_urgent", soon: "prp_soon", normal: "of_prio_normal" }[j.haste])), v.btn(`open:${j.id}`, "sc_show", "link")]))}` : ""}`);
  }
  act(rest: string): boolean {
    const v = this.v, M = this.M, f = v.f, w = v.who, [k = "", id = ""] = rest.split(":"); if (!["myok", "mydrop", "myset", "mtok", "mtset", "mweek"].includes(k)) return false; v.note = null;
    if (k === "mweek") f["mweek"] = String(Math.max(0, Number(f["mweek"] || 0) + Number(id)));
    else if (k === "myset") { const ls = M.ending(v.P.id, PROPERTY.many.ahead_days).map((x) => x.lease.id).filter((x) => f[`my_${x}`] === "true" || f[`my_${x}`] === "on"), p = /^\d{1,2}(?:[.,]\d{1,2})?$/.exec((f["mybp"] ?? "").trim() || "0"); if (v.said(M.prepare(w, { place: v.P.id, leases: ls, months: pqInt(f["mymonths"] || "12"), bp: p ? Math.round(Number(p[0].replace(",", ".")) * 100) : NaN, words: (f["mywords"] ?? "").trim() || this.t("prp_y_eg") }))) v.clear("mymonths", "mybp", "mywords", ...ls.map((x) => `my_${x}`)); }
    else if (k === "myok") { const r = M.approve(id, w); v.said(r, "prp_y_made", { n: r.made, left: r.left }); } else if (k === "mydrop") v.said(M.drop(id, w));
    else if (k === "mtok") v.said(M.okText(id, w)); else if (v.said(M.setText(w, { name: f["mtname"] ?? "", kind: "home", words: f["mtwords"] ?? "", lawyer: f["mtlaw"] ?? "" }))) v.clear("mtname", "mtwords", "mtlaw");
    return true;
  }
}
