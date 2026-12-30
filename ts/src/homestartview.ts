/** What a new tenant sets up, points for rent and viewings by video in the office (build section 9B), drawn from ts/src/homestart.ts and
 *  ts/src/propertyahead.ts with the parts of ts/src/propertyview.ts. What a tenant ticked is never shown here. */
import { PROPERTY } from "./property.generated.js";
import { hsPointsFrom, LiveHomeStart } from "./homestart.js";
import type { HsService, HsWay } from "./homestart.js";
import { pqEsc } from "./propertyview.js";
import type { PropertyView } from "./propertyview.js";
import { viewRoomHtml } from "./viewroom.js";

const HV_SERVICE: Record<HsService, string> = { power: "prp_power", water: "prp_water", gas: "prp_gas", internet: "prp_h_internet" };
export class HomeStartView {
  private kept: LiveHomeStart | null = null;
  constructor(private v: PropertyView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  /** Always on the records of the moment: the sample and a business's own never mix. */
  get S(): LiveHomeStart { const v = this.v, c = v.c; return this.kept?.h === v.H ? this.kept : (this.kept = new LiveHomeStart(v.H, c.points ? hsPointsFrom(c.points, () => v.H.today(), c.currency) : null)); }
  sample(place: string): void { const S = this.S; S.set("mia", place, { service: "water", way: "in_rent" }); S.set("mia", place, { service: "power", way: "yours", company: "Volta", note: this.t("prp_st_eg") }); }
  startBox(): string {
    const v = this.v, rows = (this.S.lines[v.P.id] ?? []).map((x) => [pqEsc(this.t(HV_SERVICE[x.service])), v.two(this.t(x.way === "in_rent" ? "prp_st_in_rent" : "prp_st_tenant"), [x.company, x.note].filter(Boolean).join(" · ")), v.btn(`hsdrop:${x.service}`, "gl_remove", "link")]);
    return v.section(this.t("prp_st_title"), `<p class="note">${pqEsc(this.t("prp_st_note"))}</p>${v.table(["of_col_what", "prp_st_who", "of_col_action"], rows)}${v.form(v.select("hsw", "of_col_what", PROPERTY.start.services.map((x) => [x, this.t(HV_SERVICE[x])] as const).sort((a, b) => a[1].localeCompare(b[1]))) + v.select("hsway", "prp_st_who", [["yours", this.t("prp_st_tenant")], ["in_rent", this.t("prp_st_in_rent")]]) + v.field("hsco", "acl_f_company", "Volta") + v.field("hsnote", "prp_st_first", this.t("prp_st_eg")), v.btn("hsset", "acl_save"))}`);
  }
  pointsBox(): string {
    const v = this.v, on = !!this.S.on[v.P.id]; this.S.carry();
    return v.section(this.t("prp_pt_title"), `<p class="note">${pqEsc(this.t("prp_pt_office"))}</p>${on ? `<p role="status">${pqEsc(this.t("prp_pt_is_on"))}</p>` : ""}<div class="acl-acts">${v.btn(on ? "hpoff" : "hpon", on ? "prp_pt_off" : "prp_pt_on")}</div>`);
  }
  /** Under the viewings: the room of each one by video that is open now. */
  rooms(): string {
    const v = this.v, A = v.A, now = v.now(); return A.views.filter((x) => x.video && x.person && x.to > now && v.H.unit(x.unit)!.place === v.P.id).map((x) => { const open = A.mayEnter(x.id, v.who), mine = x.room?.staff === v.who; return `<h3>${pqEsc(`${this.t("prp_vd_by")}: ${v.H.unit(x.unit)!.name} · ${x.person}`)}</h3>${mine ? viewRoomHtml(v.t, x, "staff", { home: v.H.unit(x.unit)!.name, visitor: x.person! }) : ""}${open ? `<div class="acl-acts">${v.btn(`${mine ? "hvout" : "hvin"}:${x.id}`, mine ? "prp_vd_out" : "prp_vd_in")}</div>` : `<p class="note">${pqEsc(this.t("prp_vd_shut"))}</p>`}`; }).join("");
  }
  offer(): string { const v = this.v, on = v.f["vvideo"] === "true" || v.f["vvideo"] === "on"; return v.A.video() ? `<label class="of-check"><input type="checkbox" data-in="of:prp:f:vvideo"${on ? " checked" : ""}><span>${pqEsc(this.t("prp_vd_by"))}</span></label>` : `<p class="note">${pqEsc(`${this.t("prp_vd_by")}: ${this.t("dp_x_coming_soon")}`)}</p>`; }
  act(rest: string): boolean {
    const v = this.v, S = this.S, f = v.f, P = v.P.id, [k = "", x = ""] = rest.split(":"); if (!["hsset", "hsdrop", "hpon", "hpoff", "hvin", "hvout"].includes(k)) return false; v.note = null;
    if (k === "hsset") { if (v.said(S.set(v.who, P, { service: f["hsw"] as HsService, way: f["hsway"] as HsWay, company: f["hsco"] ?? "", note: f["hsnote"] ?? "" }))) v.clear("hsco", "hsnote"); }
    else if (k === "hsdrop") v.said(S.drop(v.who, P, x as HsService)); else if (k === "hpon" || k === "hpoff") v.said(S.offer(v.who, P, k === "hpon"));
    else if (k === "hvin") { const r = v.A.enter(x, v.who); if (!r.ok) v.said(r); } else v.A.leaveRoom(x, v.who);
    return true;
  }
}
