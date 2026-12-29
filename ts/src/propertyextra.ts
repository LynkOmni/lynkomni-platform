/** More of the office's side of what tenants, people who look for a home and outside workers do for themselves (build section 9B), beside
 *  ts/src/propertyview.ts: events of a building, insurance that tenants showed, rooms to scale, questions about a home, the outside
 *  worker's link, and who changed what. Words: web/office (prp_). */
import { copyFieldHtml } from "./copyfield.js";
import { haPlanHtml } from "./homeads.js";
import type { HaRoom } from "./homeads.js";
import type { LcJob } from "./propertycare.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc } from "./propertyview.js";
import { LiveWorkLinks } from "./propertywork.js";
import type { PwDid } from "./propertywork.js";

const PX_DID: Record<PwDid, string> = { add: "acl_mv_add", ok: "of_claim_approved", change: "fw_log_edited", end: "dp_ended" };
const PX_AREA: Record<string, string> = { places: "of_page_prp_places", leases: "of_page_prp_leases", rent: "of_page_prp_rent", deposits: "of_page_prp_deposits", owners: "of_page_prp_owners", repairs: "of_page_prp_repairs", keys: "of_page_prp_keys", upkeep: "of_page_prp_upkeep", apply: "of_page_prp_apply" };
export class PropertyExtra {
  private kept: LiveWorkLinks | null = null; private code: { job: string; code: string } | null = null;
  constructor(private v: PropertyView) {}
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  get W(): LiveWorkLinks { const v = this.v; return this.kept?.care === v.K ? this.kept : (this.code = null, this.kept = new LiveWorkLinks(v.K, () => v.now())); }
  private hour(day: string, h: string): number { const v = this.v, d = (v.f[day] ?? "").trim(), n = (v.f[h] ?? "").trim(); return /^\d{4}-\d\d-\d\d$/.test(d) && /^\d{1,2}$/.test(n) && Number(n) <= 24 ? Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000) + Number(n) * 3600 - v.c.offset() : NaN; }

  sample(place: string, tenant: string, lease: string): void {
    const v = this.v, T = v.tell.T, at = Math.floor(v.now() / 86_400) * 86_400 + 5 * 86_400 + 15 * 3600; const e = T.addEvent("mia", { place, title: this.t("prp_e_eg"), text: this.t("prp_e_eg_text"), from: at, to: at + 7200 }).id; if (e) { T.okEvent(e, "olu"); T.come(tenant, e, 2); } T.showProof(tenant, lease, `${this.t("fa_f_insurer")} A`, `${Number(v.H.today().slice(0, 4)) + 1}-01-31`);
    const ad = v.join.L.adverts.find((a) => a.state === "up"); if (ad) { v.look.A.setPlan("leo", ad.unit, [{ name: this.t("sch_room"), w: 500, l: 400 }, { name: `${this.t("sch_room")} 2`, w: 300, l: 320 }]); v.look.A.ask("Omar", { home: () => ad }, ad.id, this.t("prp_q_eg")); }
  }
  eventBox(): string {
    const v = this.v, T = v.tell.T, now = v.now(), rows = T.events.filter((x) => x.place === v.P.id && x.to > now).sort((a, b) => a.from - b.from).map((x) => [v.two(x.title, x.text), v.two(v.c.time(x.from), `– ${v.c.time(x.to)}`), pqEsc(x.ok ? this.t("prp_e_n", { n: T.people(x.id) }) : this.t("of_claim_submitted")), `<div class="acl-acts">${x.ok ? "" : v.btn(`xeok:${x.id}`, "of_do_approve", "link")}${v.btn(`xeend:${x.id}`, "gl_remove", "link")}</div>`]);
    const here = new Set(v.leases().map((l) => l.id)), shown = T.proofs.filter((p) => here.has(p.lease)).map((p) => [pqEsc(p.person), pqEsc(p.insurer), pqEsc(p.until)]);
    return `${v.section(this.t("bo_f_event"), `${rows.length ? v.table(["of_col_what", "prp_date_time", "of_col_state", "of_col_action"], rows) : ""}${v.form(v.field("xet", "ct_f_title", this.t("prp_e_eg")) + v.field("xew", "sd_col_text", this.t("prp_e_eg_text")) + v.field("xed", "sc_f_day", v.H.today(), "numeric") + v.field("xef", "prp_hour_0_23", "15", "numeric") + v.field("xeh", "acl_f_to", "17", "numeric"), v.btn("xeadd", "of_send_open"))}`)}${shown.length ? v.section(this.t("prp_pr_title"), v.table(["prp_tenant", "fa_f_insurer", "gl_f_until"], shown)) : ""}`;
  }
  /** Rooms to scale and the questions that wait, for the home chosen on the page of people who apply. */
  homeBox(): string {
    const v = this.v, u = v.f["aunit"] ?? "", x = v.H.unit(u); if (!x) return ""; const A = v.look.A, plan = A.plans[u] ?? []; if (v.f["xpfor"] !== u) { v.f["xpfor"] = u; v.f["xplan"] = plan.map((r) => `${r.name}, ${r.w / 100}, ${r.l / 100}`).join("\n"); }
    const waits = A.toAnswer(v.who, u, v.join.L).map((q) => `<div class="mask"><p><strong dir="auto">${pqEsc(q.text)}</strong></p><p class="note">${pqEsc(q.day)}</p>${v.form(v.field(`xq_${q.id}`, "sd_col_text", this.t("acl_yes")), v.btn(`xqa:${q.id}`, "of_send_open"))}</div>`).join("");
    return `${v.section(`${this.t("prp_pl_title")}: ${x.name}`, `${haPlanHtml(plan, this.t("prp_pl_title"), (r) => `<span dir="auto">${pqEsc(r.name)}</span> <bdi>${r.w / 100} × ${r.l / 100} m</bdi>`, pqEsc)}<p class="note">${pqEsc(this.t("prp_pl_rule"))}</p>${v.form(`<label class="of-field" for="prp_xplan"><span>${pqEsc(this.t("sch_rooms"))}</span><textarea id="prp_xplan" data-in="of:prp:f:xplan" data-draft="prp:plan" rows="4" placeholder="${pqEsc(this.t("of_grid_eg", { x: this.t("prp_pl_eg") }))}">${pqEsc(v.f["xplan"] ?? "")}</textarea></label>`, v.btn("xpset", "acl_save"))}`)}${v.section(`${this.t("pl_col_questions")}: ${x.name}`, `${waits ? `<p class="note">${pqEsc(this.t("prp_q_rule"))}</p>${waits}` : `<p class="note">${pqEsc(this.t("prp_q_none"))}</p>`}`)}`;
  }
  /** On a repair given to an outside worker: their link, shown once, and the number of their bill. */
  jobBox(j: LcJob): string {
    const v = this.v, bill = this.W.bills[j.id], out = v.K.workers.some((w) => w.id === j.worker), who = v.c.handle?.() ?? (v.sampleOn ? "harbour.homes" : ""); if (!out || !who || j.state === "closed") return bill ? v.facts([["bi_f_number", bill]]) : ""; const l = this.W.open(j.id), mine = this.code?.job === j.id ? this.code.code : "";
    return `${bill ? v.facts([["bi_f_number", bill]]) : ""}<h3>${pqEsc(this.t("prp_l_title"))}</h3><p class="note">${pqEsc(this.t("prp_l_rule"))}</p>${l && mine ? copyFieldHtml((k, y) => this.t(k, y), { name: this.t("gl_col_link"), value: `https://shop.lynkomni.com/${who}/homes?step=job#${mine}`, ltr: true }) : ""}${l ? `<p>${pqEsc(this.t("prp_l_on", { day: v.c.time(l.until) }))}</p>` : ""}<div class="acl-acts">${v.btn(`xlgo:${j.id}`, "pp_n_fam_go")}${l ? v.btn(`xlend:${j.id}`, "pp_n_fam_stop") : ""}</div>`;
  }
  trailBox(): string {
    const v = this.v, all = v.trail.lines, who = [...new Set(all.map((x) => x.who))], name = (id: string): string => v.H.staff.find((s) => s.id === id)?.name ?? id; if (!all.length) return ""; const pick = v.select("xwho", "gl_col_person", [["", this.t("cc_any")], ...who.map((x) => [x, name(x)] as [string, string])]);
    return v.section(this.t("prp_v_title"), `<p class="note">${pqEsc(this.t("prp_v_rule"))}</p><div class="acl-form">${pick}</div>${v.table(["prp_date_time", "gl_col_person", "of_col_what"], [...all].reverse().filter((x) => !v.f["xwho"] || x.who === v.f["xwho"]).slice(0, 20).map((x) => [pqEsc(v.c.time(x.t)), pqEsc(name(x.who)), v.two(`${this.t(PX_AREA[x.area]!)}: ${this.t(PX_DID[x.did])}`, x.about)]))}`);
  }
  act(rest: string): boolean {
    const v = this.v, f = v.f, w = v.who, T = v.tell.T, [k = "", id = ""] = rest.split(":"); if (!["xeok", "xeend", "xeadd", "xpset", "xqa", "xlgo", "xlend"].includes(k)) return false; v.note = null;
    if (k === "xeok") v.said(T.okEvent(id, w)); else if (k === "xeend") v.said(T.dropEvent(id, w));
    else if (k === "xeadd") { if (v.said(T.addEvent(w, { place: v.P.id, title: f["xet"] ?? "", text: f["xew"] ?? "", from: this.hour("xed", "xef"), to: this.hour("xed", "xeh") }))) v.clear("xet", "xew", "xed", "xef", "xeh"); }
    else if (k === "xpset") { const rooms: HaRoom[] = (f["xplan"] ?? "").split("\n").filter((x) => x.trim()).map((x) => { const m = /^(.*?)[,;،、，]\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*[,;،、，x×]\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*$/u.exec(x), n = (y: string): number => Math.round(Number(y.replace(",", ".")) * 100); return m ? { name: m[1]!, w: n(m[2]!), l: n(m[3]!) } : { name: "", w: 0, l: 0 }; }); if (v.said(v.look.A.setPlan(w, f["aunit"] ?? "", rooms))) f["xpfor"] = ""; }
    else if (k === "xqa") { if (v.said(v.look.A.answerAsk(w, id, f[`xq_${id}`] ?? ""))) v.clear(`xq_${id}`); }
    else if (k === "xlgo") { const r = this.W.make(w, id); if (v.said(r)) this.code = { job: id, code: r.code! }; } else { this.code = null; v.said(this.W.end(w, id)); }
    return true;
  }
}
