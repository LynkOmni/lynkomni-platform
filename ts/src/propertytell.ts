/** The office's side of what tenants do for themselves (build section 9B; ts/src/tenantlive.ts), beside the pages of
 *  ts/src/propertyview.ts: notices to a building, the times and photos a tenant gave for a repair, and checking a receipt.
 *  Words: web/office (prp_). */
import { PROPERTY } from "./property.generated.js";
import { pictureHtml } from "./placeholder.js";
import { letAdd } from "./propertylive.js";
import type { LcJob } from "./propertycare.js";
import { LiveTenant } from "./tenantlive.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc } from "./propertyview.js";

export class PropertyTell {
  private kept: LiveTenant | null = null; private seen: { real: boolean; day?: string; amount?: number; currency?: string } | null = null;
  constructor(private v: PropertyView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  /** Always on the records of the moment: the sample and a business's own never mix. */
  get T(): LiveTenant { const v = this.v; return this.kept?.h === v.H && this.kept.care === v.K ? this.kept : (this.seen = null, this.kept = new LiveTenant(v.H, v.K, () => v.now())); }
  sample(place: string, unit: string, tenant: string): void {
    const v = this.v, T = this.T, day = v.H.today(); T.post("mia", { place, kind: "ordinary", title: this.t("prp_n_eg_title"), text: this.t("prp_n_eg"), until: letAdd(day, 6) }); T.okNotice(T.notices[0]!.id, "olu"); T.sawNotice(T.notices[0]!.id, tenant); T.post("sam", { place, kind: "ordinary", title: this.t("prp_shared_area"), text: this.t("prp_n_eg"), until: letAdd(day, 9) });
    const j = v.K.jobs.find((x) => x.unit === unit && x.state !== "closed" && x.state !== "done"), at = Math.floor(v.now() / 3600) * 3600 + 86_400; if (j) T.offerTimes(j.id, tenant, [{ from: at, to: at + 7200 }, { from: at + 86_400, to: at + 97_200 }]);
  }
  noticeBox(): string {
    const v = this.v, d = v.H.today(), list = this.T.notices.filter((x) => x.place === v.P.id && x.until >= d);
    const rows = list.map((x) => { const r = this.T.readBy(x.id); return [`${v.two(x.title, x.text)}${x.kind === "urgent" ? `<br><strong>${pqEsc(this.t("of_prio_urgent"))}</strong>` : ""}`, pqEsc(x.until), pqEsc(x.ok ? this.t("prp_n_read", { n: r.homes, all: r.of }) : this.t("of_claim_submitted")), `<div class="acl-acts">${x.ok ? "" : v.btn(`nok:${x.id}`, "of_do_approve", "link")}${v.btn(`nend:${x.id}`, x.ok ? "prp_n_end" : "gl_remove", "link")}</div>`]; });
    return v.section(this.t("of_page_dev_notices"), `<p class="note">${pqEsc(this.t("prp_n_rule"))}</p>${v.table(["sch_m_notice", "gl_f_until", "of_col_state", "of_col_action"], rows)}${v.form(v.select("nkind", "prp_how_urgent", [["ordinary", this.t("of_prio_normal")], ["urgent", this.t("of_prio_urgent")]]) + v.field("ntitle", "ct_f_title", this.t("prp_n_eg_title")) + v.field("ntext", "sd_col_text", this.t("prp_n_eg")) + v.field("nuntil", "gl_f_until", letAdd(d, 7), "numeric"), v.btn("npost", "of_send_open"))}`);
  }
  /** On an open job: what the tenant showed, and the times they gave. Taking one is their yes for that time only. */
  jobBox(j: LcJob): string {
    const v = this.v, o = this.T.times[j.id], shots = j.photos.map((x, i) => `<div class="prp-shot">${pictureHtml(x, this.t("prp_photo_n", { n: i + 1 }), "4 / 3")}</div>`).join("");
    return `${shots}${o && j.state === "given" ? `<h3>${pqEsc(this.t("prp_times"))}</h3><ul data-order="fixed" data-why="time_size">${o.list.map((x, i) => `<li><bdi>${pqEsc(`${v.c.time(x.from)} – ${v.c.time(x.to)}`)}</bdi> ${v.btn(`ntime:${j.id}:${i}`, "prp_times_take", "link")}</li>`).join("")}</ul>` : o ? `<p class="note">${pqEsc(this.t("prp_times_first"))}</p>` : ""}`;
  }
  receiptBox(): string { const v = this.v, r = this.seen; return v.section(this.t("prp_receipt"), `${v.form(v.field("ncode", "sch_code_f", "3F9A-07C1-B2E4"), v.btn("ncheck", "bi_check"))}${r ? `<p role="status"><strong>${pqEsc(r.real ? this.t("prp_receipt_real", { amount: v.c.money(r.amount!, r.currency!), day: r.day! }) : this.t("prp_receipt_none"))}</strong></p>` : ""}`); }
  act(rest: string): boolean {
    const v = this.v, T = this.T, f = v.f, w = v.who, [k = "", id = "", x = ""] = rest.split(":"); if (!["nok", "nend", "npost", "ntime", "ncheck"].includes(k)) return false; v.note = null;
    if (k === "nok") v.said(T.okNotice(id, w)); else if (k === "nend") v.said(T.endNotice(id, w)); else if (k === "ntime") v.said(T.takeTime(id, w, Number(x)));
    else if (k === "ncheck") this.seen = T.checkReceipt(f["ncode"] ?? "");
    else if (v.said(T.post(w, { place: v.P.id, kind: f["nkind"] === "urgent" ? "urgent" : "ordinary", title: f["ntitle"] ?? "", text: f["ntext"] ?? "", until: (f["nuntil"] ?? "").trim() || letAdd(v.H.today(), PROPERTY.tenant.notices.days[0]! * 7) }))) v.clear("ntitle", "ntext", "nuntil");
    return true;
  }
}
