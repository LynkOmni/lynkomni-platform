/** LynkGuard's page Recalls and Garage, with places nearby (section 7B), drawn from ts/src/guardvisit.ts only. The host is
 *  ts/src/guardview.ts, which gives its own parts. Words: gd_v_ in web/office; recall words shared with LynkMotion (dvn_). */
import { GUARDING } from "./guarding.generated.js";
import type { GdRes, LiveGuard } from "./guardlive.js";
import type { GxHost } from "./guardplusview.js";
import { LiveGuardVisit } from "./guardvisit.js";
import type { GvNear, GvPlace, GvRecall, GvVisit } from "./guardvisit.js";
import type { LocPlace } from "./location.js";
import { tkAt, tkLast } from "./trackmap.js";

export interface GvsHost extends GxHost { sample: () => boolean; offset: () => number; /** Written down before a place is used. */ look: (unit: string) => void; /** LynkMap's places of one kind around a point, when it is there. */ near?: (kind: GvNear, at: LocPlace) => readonly GvPlace[]; motion?: () => readonly Omit<GvRecall, "outside">[] }
export const GVS_WHY: Record<string, string> = { v_recall: "gd_v_why_recall", v_source: "gd_v_why_source", v_recall_there: "dvn_why_there", v_garage: "dvn_why_garage", v_visit_day: "gd_v_why_day", v_visit_what: "gd_v_why_what", v_visit_twice: "gd_v_why_twice" };
const GVS_KIND: Record<GvNear, string> = { fuel: "gd_v_fuel", charger: "gd_v_charger", car_wash: "gd_v_wash", repair: "dvm_garage", parking: "dv_c_parking", hospital: "gd_v_hospital", police: "gd_v_police" };
const GVS_STATE: Record<GvVisit["state"], string> = { asked: "gd_v_asked", other: "gd_v_other", confirmed: "so_o_confirmed", refused: "sc_f_refused", off: "gd_v_off" };
const gvsMin = (s: string | undefined): number => { const m = /^(\d{1,2}):(\d\d)$/.exec((s ?? "").trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const gvsHm = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** Sample places around the sample things: metres north and east in micro-degrees, so the list has something to show before LynkMap is joined. */
const GVS_NEAR: readonly [number, number][] = [[6_300, 2_100], [-11_800, 9_400], [21_500, -14_200]];

export class GuardVisitPage {
  readonly V: LiveGuardVisit; private found: { unit: string; kind: GvNear; rows: { name: string; m: number }[] | null } | null = null;
  constructor(private h: GvsHost, private G: LiveGuard) {
    this.V = new LiveGuardVisit(G, (k, at) => (h.near ? h.near(k, at) : h.sample() ? GVS_NEAR.map(([a, b], i) => ({ name: h.t("gd_v_sample_place", { n: i + 1 }), at: [at[0] + a, at[1] + b] as LocPlace })) : []), () => h.motion?.() ?? [], () => h.offset() * 60);
  }
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private things(): [string, string][] { return this.G.items.filter((i) => i.kind !== "animal").map((i) => [i.unit, i.unit]); }
  private unit(): string { const l = this.things(); return l.some(([u]) => u === this.h.f["vu"]) ? this.h.f["vu"]! : l[0]?.[0] ?? ""; }
  private said(r: GdRes): boolean { return this.h.said(r.ok || !GVS_WHY[`v_${r.why}`] ? r : { ...r, why: `v_${r.why}` }); }
  page(): string {
    const h = this.h, V = this.V, top = h.top("gd_care"), none = `<p class="note">${h.esc(this.t("sd_none"))}</p>`; if (!h.boss() || !this.things().length) return top + none;
    const list = V.recalls(), fixer = list.some((r) => !r.fixed && !r.outside) ? `<div class="acl-form">${h.field("gvF", "vfg", "gd_v_by", this.t("dvm_garage_eg"))}</div>` : "", rec = `<p class="note">${h.esc(this.t("dvn_recall_note"))}</p>${list.length ? h.table(["gd_v_ref", "gd_thing", "of_col_what", "fa_col_source", "of_col_state", "of_col_action"], list.map((r) => { const own = r.outside ? -1 : list.indexOf(r); return [`<strong><bdi>${h.esc(r.ref)}</bdi></strong>`, `<bdi>${h.esc(r.unit)}</bdi>`, `<span dir="auto">${h.esc(r.what)}</span>`, `<span dir="auto">${h.esc(r.source)}</span>`, r.fixed ? `${h.esc(this.t("dvn_fixed"))}<br><span class="note"><bdi>${h.esc(`${r.fixed.day} · ${r.fixed.garage}`)}</bdi></span>` : `<strong>${h.esc(this.t("dvn_waiting"))}</strong>`, r.fixed ? "–" : r.outside ? h.esc(this.t("gd_v_in_motion")) : h.btn(`v:fix:${own}`, "dvn_fixed", "link")]; })) : none}${fixer}
      <div class="acl-form">${h.field("gvR", "vr", "gd_v_ref", "24V-117")}${h.field("gvW", "vw", "of_col_what", this.t("dvn_recall_eg"))}${h.field("gvS", "vs", "fa_col_source", this.t("gd_v_source_eg"))}</div><div class="acl-acts">${h.btn("v:recall", "acl_save", "primary")}</div>`;
    const visits = [...V.visits].reverse(), vis = `${visits.length ? h.table(["gd_thing", "dvm_garage", "of_col_what", "of_col_date", "of_col_state", "of_col_action"], visits.map((v) => [`<strong><bdi>${h.esc(v.unit)}</bdi></strong>`, `<span dir="auto">${h.esc(v.garage)}</span>`, `<span dir="auto">${h.esc(v.what)}</span>`, `<bdi class="sch-day">${h.esc(`${v.day} ${gvsHm(v.min)}`)}</bdi>`, h.esc(this.t(GVS_STATE[v.state])), `${v.state === "other" ? h.btn(`v:agree:${v.id}`, "gd_v_agree", "link") : ""}${v.state === "asked" && h.sample() ? `${h.btn(`v:yes:${v.id}`, "gd_v_sample_yes", "link")}${h.btn(`v:later:${v.id}`, "gd_v_sample_other", "link")}` : ""}${["asked", "other", "confirmed"].includes(v.state) ? h.btn(`v:off:${v.id}`, "gd_v_call_off", "link") : ""}` || "–"])) : none}
      <div class="acl-form">${h.field("gvG", "vg", "dvm_garage", this.t("dvm_garage_eg"))}${h.field("gvT", "vt", "gd_v_what", this.t("fa_mk_service"))}${h.field("gvD", "vd", "of_col_date", V.today())}${h.field("gvH", "vh", "dr_f_time", "09:00")}</div><div class="acl-acts">${h.btn("v:ask", "gd_v_ask", "primary")}</div>`;
    const F = this.found, near = `<div class="acl-form">${h.select("gvK", "vk", "gd_v_kind", GUARDING.visit.kinds_near.map((k): [string, string] => [k, this.t(GVS_KIND[k])]))}</div><div class="acl-acts">${h.btn("v:near", "tc_find", "primary")}</div>${F ? `<div role="status"><h3><bdi>${h.esc(F.unit)}</bdi> · ${h.esc(this.t(GVS_KIND[F.kind]))}</h3>${F.rows === null ? `<p>${h.esc(this.t("gd_v_no_place"))}</p>` : F.rows.length ? h.table(["crl_f_name", "gd_v_far", "of_col_action"], F.rows.map((p, i) => [`<strong dir="auto">${h.esc(p.name)}</strong>`, h.esc(this.t("gd_v_km", { n: (p.m / 1000).toFixed(1) })), F.kind === "repair" ? h.btn(`v:take:${i}`, "gd_v_take", "link") : "–"]), [1]) : `<p>${h.esc(this.t("gd_v_none_near"))}</p>`}</div>` : ""}`;
    return `${top}<div class="acl-form">${h.select("gvU", "vu", "gd_thing", this.things())}</div>${h.section(this.t("dvn_recalls"), rec)}${h.section(this.t("gd_v_visits"), vis)}${h.section(this.t("gd_v_near"), `<p class="note">${h.esc(this.t("gd_v_near_note"))}</p>${near}`)}`;
  }
  act(rest: string): void {
    const [k = "", v = ""] = rest.split(":"), h = this.h, f = h.f, V = this.V, by = h.who(), u = this.unit(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    if (k === "recall") { if (this.said(V.addRecall(by, { ref: f["vr"] ?? "", what: f["vw"] ?? "", source: f["vs"] ?? "", units: [u] }))) clear("vr", "vw", "vs"); }
    else if (k === "fix") { const r = V.recalls()[Number(v)]; if (r && this.said(V.fixRecall(by, r.ref, r.unit, f["vfg"] ?? "", V.today()))) clear("vfg"); }
    else if (k === "ask") { if (this.said(V.ask(by, { unit: u, garage: f["vg"] ?? "", what: f["vt"] ?? "", day: (f["vd"] ?? "").trim(), min: gvsMin(f["vh"]) }))) clear("vg", "vt", "vd", "vh"); }
    else if (k === "agree") this.said(V.agree(by, v));
    else if (k === "off") this.said(V.callOff(by, v));
    else if (k === "yes" && h.sample()) this.said(V.answer(v, { ok: true }));
    else if (k === "later" && h.sample()) { const x = V.visits.find((y) => y.id === v); if (x) this.said(V.answer(v, { day: new Date(Date.parse(`${x.day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10), min: x.min })); }
    else if (k === "near") { const kind = (GUARDING.visit.kinds_near as readonly string[]).includes(f["vk"] ?? "") ? (f["vk"] as GvNear) : GUARDING.visit.kinds_near[0], x = h.boss() ? tkLast(h.kept(u)) : null, at = x ? tkAt(x) : null; if (at) h.look(u); this.found = { unit: u, kind, rows: at ? V.around(by, kind, at) : null }; }
    else if (k === "take") { const p = this.found?.rows?.[Number(v)]; if (p) { f["vg"] = p.name; f["vu"] = this.found!.unit; h.said({ ok: true }, "gd_v_taken"); } }
  }
  /** The labelled sample: one recall still to do and one visit the garage said yes to. */
  sample(): void { const V = this.V, by = "grace"; if (!this.G.item("Van 7")) return; this.h.f["vu"] = "Van 7"; V.addRecall(by, { ref: "24V-117", what: this.t("dvn_recall_eg"), source: this.t("gd_v_source_eg"), units: ["Van 7"] }); const day = new Date(Date.parse(`${V.today()}T00:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10), id = V.ask(by, { unit: "Van 7", garage: this.t("dvm_garage_eg"), what: this.t("fa_mk_service"), day, min: 540 }).id; if (id) V.answer(id, { ok: true }); }
}
