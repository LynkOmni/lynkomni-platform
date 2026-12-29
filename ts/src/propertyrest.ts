/** Small steps of LynkProperty that stand beside the pages of ts/src/propertyview.ts (section 9B): the legal names on an agreement, the
 *  same rent each month for the books, who must be asked first, ending a check code, one month of the running costs, and closing a job
 *  the tenant did not answer. The rules stay in the engines. Words: web/office (np_, prp_). */
import { LiveNamePass, NpDesk } from "./namepass.js";
import { letAdd } from "./propertylive.js";
import type { LetLease } from "./propertylive.js";
import { PROPERTY } from "./property.generated.js";
import type { PropertyView } from "./propertyview.js";
import { pqEsc } from "./propertyview.js";

export class PropertyRest {
  readonly desk: NpDesk;
  constructor(private v: PropertyView) {
    this.desk = new NpDesk(new LiveNamePass(() => v.H.today(), (person) => (v.sampleOn ? `${person} Example` : v.c.legal?.(person) ?? null)), (k, x) => v.t(k, x), "npread", (a, w) => v.btn(a, w, "link"));
  }
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  /** The labelled sample: everyone but the last tenant said yes, and one tenant is asked first about another home. */
  sample(place: string, us: string[]): void {
    const day = this.v.H.today(), on = this.v.H.leases.find((l) => this.v.H.state(l) === "running" && this.v.H.unit(l.unit)?.place === place), next = us.find((u) => u !== on?.unit); if (on && next) this.v.S.addChoice("mia", { lease: on.id, kind: "first_refusal", unit: next, tell_from: day, tell_to: letAdd(day, 60), words: this.t("prp_o_first") });
    const all = this.v.H.leases.flatMap((l) => l.tenants.map((x) => [l.id, x] as const)); for (const [id, x] of all.slice(0, -1)) this.desk.N.give("lease", id, x);
  }
  leaseBox(l: LetLease): string {
    const v = this.v, codes = v.join.L.codes.filter((c) => c.lease === l.id && !c.ended), even = v.H.signedAll(l) ? v.S.even(l.id) : [], flat = even.every((r) => r.billed === r.even);
    return `${l.ok ? this.desk.html("lease", l.id, l.tenants.map((x) => ({ id: x, name: x }))) : ""}
      ${codes.length ? `<h3>${pqEsc(this.t("sch_code_f"))}</h3><ul data-order="fixed" data-why="time_size">${codes.map((c) => `<li><bdi>${pqEsc(c.made)}</bdi> ${v.btn(`codeend:${c.id}`, "prp_code_end", "link")}</li>`).join("")}</ul><div class="acl-form">${v.field("codewhy", "acl_f_reason", this.t("prp_given_back"))}</div>` : ""}
      ${even.length && !flat ? `<h3>${pqEsc(this.t("prp_even"))}</h3>${v.table(["prp_days", "bu_hint_prefix", "prp_even_even"], even.map((r) => [`<bdi>${pqEsc(`${r.from} – ${r.to}`)}</bdi>`, pqEsc(v.m(r.billed)), pqEsc(v.m(r.even))]), [1, 2])}` : ""}`;
  }
  /** Somebody has the right to be asked before a unit is offered to anybody else. */
  firstBox(): string {
    const v = this.v; return v.H.units.filter((u) => u.place === v.P.id).flatMap((u) => v.S.firstAsk(u.id).map((id) => `<p class="note" role="note">${pqEsc(this.t("prp_ask_first", { who: v.H.lease(id)!.tenants.join(", "), unit: u.name }))}</p>`)).join("");
  }
  monthBox(pool: string): string { const v = this.v; return v.form(v.field("pmonth", "gl_col_month", String(Number(v.H.today().slice(5, 7))), "numeric"), v.btn(`pmonth:${pool}`, "prp_month_do")); }
  private quiet(): string[] { const v = this.v; return v.K.jobs.filter((j) => j.place === v.P.id && j.state === "done" && v.now() - j.done!.t >= PROPERTY.upkeep.confirm_days * 86_400).map((j) => j.id); }
  quietBox(): string { const q = this.quiet(); return q.length ? `<p class="note">${pqEsc(this.t("prp_quiet", { n: PROPERTY.upkeep.confirm_days }))} ${pqEsc(q.map((id) => this.v.K.jobs.find((j) => j.id === id)!.what).join(", "))}</p><div class="acl-acts">${this.v.btn("quiet", "prp_quiet_do")}</div>` : ""; }
  act(rest: string): boolean {
    const v = this.v, H = v.H, f = v.f, w = v.who, [k = "", a = "", ...more] = rest.split(":"), who = more.join(":"); if (!["npread", "codeend", "pmonth", "quiet"].includes(k)) { this.desk.close(); return false; } v.note = null;
    if (k === "npread") { const r = this.desk.read("lease", a, who, { id: w, role: H.staff.find((s) => s.id === w)?.role ?? "" }); if (!r.ok) v.said(r); }
    else if (k === "codeend") { if (v.said(v.join.L.endCode(w, a, f["codewhy"] ?? ""))) v.clear("codewhy"); }
    else if (k === "pmonth") { const m = /^\d{1,2}$/.test((f["pmonth"] ?? "").trim()) ? Number(f["pmonth"]) : NaN, r = v.S.onAccount(w, a, m, letAdd(H.today(), 14)); if (v.said(r, "bu_ok_made", { n: r.made.length })) v.clear("pmonth"); }
    else { const mine = new Set(this.quiet()), may = H.can(w, PROPERTY.upkeep.approve), n = may ? v.K.closeQuiet((id) => mine.has(id)).length : 0; v.said(may ? { ok: true } : { ok: false, why: "not_allowed" }, "acl_ok_kept", { n }); }
    return true;
  }
}
