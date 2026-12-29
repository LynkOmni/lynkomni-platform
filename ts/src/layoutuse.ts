/** Halls and where their layouts are used (LynkLayout, locked as SEAT, owner 25 December 2026; section 8; blueprint 64.12.12): a confirmed layout is kept as a hall, gets another
 *  layout for some hours with the time to set it up, is locked by its owner, and is given to an organiser who changes only what the owner allows. ts/src/layoutlive.ts keeps the
 *  rules; the pages of a business show this under LynkLayout. Words lu_ (web/office). */
import { LAYOUTS } from "./layouts.generated.js";
import type { LiveLayouts, LlMay, LlRes, LlUse } from "./layoutlive.js";
import { llBuilt } from "./layoutlive.js";
import type { PlacePlan } from "./placeplan.js";
import type { PlanView } from "./planview.js";
import { pdMini } from "./plandraw.js";

export interface LuHost {
  t: (k: string, v?: Record<string, string | number>) => string; e: (s: string) => string; n: (x: number) => string; f: () => Record<string, string>; now: () => number; who: () => string; people: () => readonly (readonly [string, string])[]; manages: () => boolean;
  btn: (act: string, word: string, cls?: string) => string; field: (k: string, label: string, eg: string, more?: string) => string; select: (k: string, label: string, l: readonly [string, string][]) => string; sel: (k: string, l: readonly string[]) => string; when: (t: number) => string; stamp: (s: string | undefined) => number; day: () => string; tell: (ok: boolean, text: string) => void;
}
const LU_WHY: Record<NonNullable<LlRes["why"]>, string> = { not_allowed: "lu_not_allowed", not_confirmed: "lu_not_yet", fixed: "pp_w_fixed", locked: "lu_is_locked", sold: "pp_w_sold", reason: "lu_reason", busy: "lu_busy", none: "pp_u_first", only: "lu_only" };

export class LayoutUse {
  /** The hall whose hours or organiser are asked about, and the hall an organiser works on with what its owner allows. */
  open = "";
  hiring: { ref: string; allow: Set<LlMay> } | null = null;
  private may = new Set<LlMay>(["tables", "things"]);
  constructor(private h: LuHost, private L: LiveLayouts, private V: PlanView) {}
  private halls(): LlUse[] { return [...this.L.uses.values()].filter((u) => u.service === "hall"); }
  private said(r: LlRes, good: string, v: Record<string, string> = {}): boolean { this.h.tell(r.ok, r.ok ? this.h.t(good, v) : this.h.t(LU_WHY[r.why!], { what: [...(this.hiring?.allow ?? this.may)].map((x) => this.h.t(`lu_a_${x}`)).join(", ") })); return r.ok; }
  html(): string {
    const t = this.h.t, e = this.h.e, l = this.halls(), pic = (P: PlacePlan): string => `<div class="ln-pic">${pdMini(P, { t, esc: e, num: this.h.n })}</div>`, P = this.V.P, may_keep = P.ok && !P.fixed && !llBuilt(P) && !l.some((u) => u.name === P.name);
    const hire = this.hiring ? `<section class="of-form"><h2>${e(t("lu_working"))}</h2><p>${e(t("lu_working_how", { what: [...this.hiring.allow].map((x) => t(`lu_a_${x}`)).join(", ") }))}</p><div class="acl-acts">${this.h.btn("lu:done", "lu_done", "primary")}${this.h.btn("lu:stop", "gr_close")}</div></section>` : "";
    const one = (u: LlUse): string => { const at = this.L.at("hall", u.ref, this.h.now())!, by = u.set_by, on = this.open === u.ref; return `<li>${pic(at.plan)}<span><strong data-names="off">${e(u.name)}</strong><br><span class="note">${e([by ? t("lu_locked") : "", u.hours.length ? t("lu_now", { name: at.name }) : ""].filter(Boolean).join(" · "))}</span>${u.hours.map((x) => `<br><span class="note">${e(t("lu_next", { name: x.name, when: this.h.when(x.from), begin: this.h.when(x.from - x.ready) }))}</span>`).join("")}</span><span class="pp-bar">${on ? this.h.btn("lu:open:", "gr_close") : this.h.btn(`lu:open:${u.ref}`, "bo_show")}</span>${on ? `<div class="lu-more">${this.hallHtml(u)}</div>` : ""}</li>`; };
    return `${hire}<section class="of-form pp"><h2>${e(t("lu_h"))}</h2><p class="note">${e(t("lu_how"))}</p>${may_keep ? `<div class="acl-acts">${this.h.btn("lu:keep", "lu_keep", "primary")}</div>` : ""}${l.length ? `<ul class="rows ln-fleet">${l.map(one).join("")}</ul>` : `<p class="note">${e(t("lu_none"))}</p>`}</section>`;
  }
  private hallHtml(u: LlUse): string {
    const t = this.h.t, e = this.h.e, kept = this.V.mine.map((m, i): [string, string] => [String(i), m.name]), people = this.h.people().filter(([i]) => i !== this.h.who());
    return `<div class="acl-acts">${u.set_by ? "" : this.h.btn(`lu:lock:${u.ref}`, "pp_stay")}</div>
<h3>${e(t("lu_hours"))}</h3><div class="acl-form">${this.h.select("lu_plan", "pp_u_layout", kept)}${this.h.field("lu_from", "lu_from", `${this.h.day()} 18:00`)}${this.h.field("lu_to", "lu_to", `${this.h.day()} 23:00`)}${this.h.field("lu_ready", "lu_setup", String(LAYOUTS.in_use.setup_min), ' inputmode="numeric"')}</div><div class="acl-acts">${this.h.btn(`lu:hours:${u.ref}`, "lu_add")}</div>
<h3>${e(t("lu_hire"))}</h3><p class="note">${e(t("lu_always"))}</p><div class="pp-bar" role="group" aria-label="${e(t("lu_allow"))}">${LAYOUTS.in_use.hire.map((x) => `<button type="button" class="secondary" aria-pressed="${this.may.has(x)}" data-act="of:bo:lu:may:${x}">${e(t(`lu_a_${x}`))}</button>`).join("")}</div><div class="acl-acts">${this.h.btn(`lu:hire:${u.ref}`, "lu_start")}</div>
${people.length ? `<h3>${e(t("lu_let"))}</h3><div class="acl-form">${this.h.select("lu_who", "lu_person", people.map(([a, b]): [string, string] => [a, b]))}</div><div class="acl-acts">${this.h.btn(`lu:let:${u.ref}`, "lu_let_do")}</div>${u.may.size ? `<p class="note">${e(t("lu_may", { who: this.h.people().filter(([i]) => u.may.has(i)).map(([, w]) => w).join(", ") }))}</p>` : ""}` : ""}`;
  }
  act(k: string, v: string): void {
    const L = this.L, by = this.h.who(), f = this.h.f(), P = this.V.P; if (k === "open") { this.open = v; return; } if (!this.h.manages()) { this.said({ ok: false, why: "not_allowed" }, ""); return; } const u = L.of("hall", v);
    if (k === "keep") { this.said(L.use("hall", `h${this.halls().length + 1}`, P.name, P, by), "lu_kept", { name: P.name }); return; }
    if (k === "lock") { this.said(L.lock("hall", v, by), "pp_stays_n", { name: u?.name ?? "" }); return; }
    if (k === "let") { const who = this.h.sel("lu_who", this.h.people().filter(([i]) => i !== by).map(([i]) => i)); this.said(L.allow("hall", v, who, by), "lu_let_ok", { name: this.h.people().find(([i]) => i === who)?.[1] ?? "" }); return; }
    if (k === "may") { const x = v as LlMay; if (!this.may.delete(x)) this.may.add(x); return; }
    if (k === "hours") { const m = this.V.mine[Number(this.h.sel("lu_plan", this.V.mine.map((_, i) => String(i))))], a = this.h.stamp(f["lu_from"]), z = this.h.stamp(f["lu_to"]), r = (f["lu_ready"] ?? "").trim(), ready = r ? Number(r) : LAYOUTS.in_use.setup_min; if (Number.isNaN(a) || Number.isNaN(z) || z <= a) { this.h.tell(false, this.h.t("lu_time")); return; } if (!Number.isInteger(ready) || ready < 0 || ready > 10080) { this.h.tell(false, this.h.t("bo_why_number")); return; } if (!m) { this.said({ ok: false, why: "none" }, ""); return; } const plan = this.V.kept(m); plan.b.ok = true; if (this.said(L.plan_for("hall", v, m.name, a, z, plan, by, ready), "lu_added", { name: m.name })) { delete f["lu_from"]; delete f["lu_to"]; } return; }
    if (k === "hire") { const plan = L.hire("hall", v); if (!plan || !u) return; this.hiring = { ref: v, allow: new Set(this.may) }; plan.b.name = this.h.t("lu_copy", { name: u.name }); this.V.work(plan); this.open = ""; return; }
    if (k === "done" && this.hiring) { const r = L.hired("hall", this.hiring.ref, P, this.hiring.allow); if (!this.said(r, "lu_done_ok", { name: P.name })) return; P.confirm(by); this.V.keepIt(); this.hiring = null; return; }
    if (k === "stop") this.hiring = null;
  }
}
