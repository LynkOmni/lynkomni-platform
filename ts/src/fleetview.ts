/** LynkMotion's vehicles, fuel and costs, and questions about the fleet, in the browser and the Business app (section 7B;
 *  catalog/motion.v1.json fleet). ts/src/coachview.ts holds the one LynkMotion engine, who is signed in and the notices, and hands
 *  its pages here. Figures come only from ts/src/motionlive.ts and ts/src/fleetlive.ts. No position is shown. Words live in
 *  web/office (prefix dv_); acts are of:dv:fv:... and inputs of:dv:fv:... */
import { noticeHtml } from "./errorbox.js";
import { FN_KINDS, LiveFleetIn } from "./fleetmovein.js";
import type { FnKind } from "./fleetmovein.js";
import type { CheckError } from "./enterprise.js";
import { MOTION } from "./motion.generated.js";
import type { LiveMotion, MoCheckItem, MoCostKind, MoDocKind, MoEnergy, MoRes, MoUnit } from "./motionlive.js";
import { LiveFleet, flMilli } from "./fleetlive.js";
import type { FlAnswer, FlAsk, FlBooks, FlLine, FlSpan } from "./fleetlive.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { maLand } from "./moveassist.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export const FLEET_PAGES = ["dv_fleet", "dv_costs", "dv_ask"] as const;
/** What the page that holds LynkMotion hands over. */
export interface FvHost {
  t: Tf; motion(): LiveMotion; who(): string; boss(): boolean; now(): number; offset(): number; books: FlBooks;
  /** Money in its own currency as text, and a typed amount as whole minor units or null. */
  money(n: number, cur: string): string; minor(text: string, cur: string): number | null;
  top(page: string): string; said(r: MoRes, word?: string): boolean; tell(ok: boolean, text: string): void; addDriver(name: string): string;
}
const fvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A name or a figure kept together beside words of the other writing direction. */
const fvApart = (s: string): string => `\u2068${s}\u2069`;
const FV_KIND: Record<MoCostKind, string> = { fuel: "ex_cat_fuel", repair: "fa_mk_repair", service: "fa_mk_service", toll: "dv_c_toll", parking: "dv_c_parking", insurance: "of_acct_6120", tax: "dv_c_tax", fine: "dv_c_fine", other: "ex_cat_other" };
const FV_DOC: Record<Exclude<MoDocKind, "driver_licence">, string> = { insurance: "of_acct_6120", registration: "dv_p_registration", inspection: "fa_mk_inspection", permit: "dv_p_permit", certificate: "dv_p_certificate" };
const FV_IN: Record<FnKind, readonly [string, string]> = { vehicles: ["of_page_dv_fleet", "ref, name, energy, tank, reading km"], service_plans: ["fa_mk_service", "vehicle ref, name, every km, every days, last done on, last km"], vehicle_papers: ["dv_papers", "vehicle ref, kind, ends on"], vehicle_costs: ["fa_col_costs", "vehicle ref, paid on, kind, amount, currency, reference"] };
const FV_SIZE = [["h_cm", "dv_height", "260"], ["w_cm", "dv_width", "205"], ["l_cm", "dv_length", "590"], ["kg", "dv_weight", "3500"]] as const;
const FV_CHECK = { over_tank: "dv_ck_over_tank", far_from_unit: "dv_ck_far", high_use: "dv_ck_high" } as const;
const FV_STATE = { here: "dv_not_sent", waiting: "of_state_awaiting_approval", posted: "rv_in_books", there: "dv_already_there", other_currency: "dv_not_sent" } as const;
const FV_WHY: Record<string, string> = { name_missing: "dv_why_name", name_taken: "dv_why_name", amount: "acl_why_amount", not_whole: "acl_why_amount", currency: "cf_why_currency", day: "acl_why_date", ref_missing: "acl_why_ref", already_there: "dv_why_twice", no_unit: "sd_why_state", unsafe: "dv_why_unsafe", expired_needs_reason: "dv_why_expired", goes_back: "gd_why_odometer", interval_missing: "dv_why_interval", same_person: "so_why_own", litres: "dv_why_litres", size: "dv_why_size", nothing_to_send: "sd_none" };

export class FleetView {
  readonly F: LiveFleet; f: Record<string, string> = {}; private reply: FlAnswer | null = null;
  private grids: Record<"units" | "costs", DataGrid> = { units: new DataGrid("fu", [], 0), costs: new DataGrid("fc", [], 0) }; private bad: Record<"units" | "costs", (string | null)[]> = { units: [], costs: [] };
  constructor(private h: FvHost) { this.F = new LiveFleet(h.motion, () => h.books, () => h.offset()); }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  fresh(): void { this.reply = null; this.report = null; this.f = {}; this.grids.units.reset(2); this.grids.costs.reset(2); this.bad = { units: [], costs: [] }; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dv:fv:${fvEsc(act)}">${fvEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, eg: string): string { return `<label class="of-field" for="fv${key}"><span>${fvEsc(this.t(label))}</span><input id="fv${key}" data-in="of:dv:fv:f:${key}" autocomplete="off" value="${fvEsc(this.f[key] ?? "")}" placeholder="${fvEsc(this.t("of_grid_eg", { x: fvApart(eg) }))}"></label>`; }
  private select(key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.pick(key, opts);
    return `<label class="of-field" for="fv${key}"><span>${fvEsc(this.t(label))}</span><select id="fv${key}" data-in="of:dv:fv:f:${key}">${opts.map(([a, b]) => `<option value="${fvEsc(a)}"${a === v ? " selected" : ""}>${fvEsc(b)}</option>`).join("")}</select></label>`;
  }
  private pick(key: string, opts: readonly [string, string][]): string { return opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; }
  private table(head: string[], rows: string[][]): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x) => `<th>${fvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${fvEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string): string { return `<section class="of-form"><h2>${fvEsc(title)}</h2>${body}</section>`; }
  private none(): string { return `<p class="note">${fvEsc(this.t("sd_none"))}</p>`; }
  private units(): readonly [string, string][] { return this.h.motion().units.map((u) => [u.id, u.name] as [string, string]); }
  private km(m: number): string { return fvApart(this.t("dv_n_km", { n: Math.round(m / 1000) })); }
  /** Thousandths as text: 9400 as 9.4. */
  private milli(n: number): string { return String(n / 1000).replace(/^(\d+\.\d)\d*$/, "$1"); }
  private fuel(n: number, e: string): string { return fvApart(this.t(e === "electric" ? "dv_n_kwh" : "dv_n_l", { n: this.milli(n) })); }
  private left(days: number): string { return this.t(days < 0 ? "dv_days_over" : "dv_days_left", { n: Math.abs(days) }); }
  private period(): FlSpan { return this.F.span(this.f["period"] === "last_month" ? "last_month" : "this_month"); }
  private periodBox(): string { return `<div class="acl-form">${this.select("period", "gl_col_period", MOTION.fleet.periods.map((p) => [p, this.t(`dv_${p}`)]))}</div>`; }
  private empty(): string { return `<div class="of-empty"><p>${fvEsc(this.t("sd_none"))}</p><div class="acl-acts"><button class="primary" data-act="of:dv:sample">${fvEsc(this.t("so_load_sample"))}</button></div></div>`; }

  draw(page: string): string {
    const top = this.h.top(page), any = this.h.motion().units.length > 0;
    if (page === "dv_fleet") return `${top}${any ? this.fleet() : this.empty()}${this.h.boss() ? this.addUnits() + this.moveIn() : ""}`;
    if (!any) return top + this.empty();
    return page === "dv_costs" ? top + this.costs() : page === "dv_ask" ? top + this.askPart() : "";
  }

  // ---- several rows at once ----------------------------------------------------------------------------------------------------
  private cols(which: "units" | "costs"): GridCol[] {
    return which === "units" ? [{ key: "name", label: "crl_f_name", kind: "text", hint: "gd_ty_van" }, { key: "runs", label: "dv_runs_on", kind: "choice", options: [["liquid", this.t("ex_cat_fuel")], ["electric", this.t("dv_electricity")]] }, { key: "tank", label: "dv_tank", kind: "amount" }, { key: "km", label: "gd_odometer", kind: "amount" }]
      : [{ key: "day", label: "sc_f_day", kind: "date" }, { key: "unit", label: "ex_f_vehicle", kind: "choice", options: this.units() }, { key: "kind", label: "crl_f_kind", kind: "choice", options: (Object.keys(FV_KIND) as MoCostKind[]).filter((k) => k !== "fuel").map((k) => [k, this.t(FV_KIND[k])] as [string, string]) }, { key: "amount", label: "of_col_amount", kind: "amount" }, { key: "cur", label: "gl_f_currency", kind: "text" }, { key: "ref", label: "acl_f_ref", kind: "text" }];
  }
  private grid(which: "units" | "costs"): DataGrid {
    const was = this.grids[which], cols = this.cols(which), g = new DataGrid(which === "units" ? "fu" : "fc", cols, 0), blank = Object.fromEntries(cols.map((c) => [c.key, c.key === "cur" ? this.h.books.currency() : ""]));
    const empty = (r: Record<string, string>): boolean => cols.every((c) => c.kind === "choice" || !(r[c.key] ?? "").trim());
    g.rows = was.rows.length ? was.rows.map((r) => (empty(r) ? { ...blank, ...Object.fromEntries(cols.filter((c) => c.kind === "choice").map((c) => [c.key, r[c.key] ?? ""])) } : r)) : [{ ...blank }, { ...blank }];
    (g as unknown as { pasted: string }).pasted = (was as unknown as { pasted: string }).pasted ?? "";
    this.grids[which] = g; return g;
  }
  private save(which: "units" | "costs"): void {
    const g = this.grid(which), M = this.h.motion(), rows = g.filled().filter((r) => which === "units" || ["day", "amount", "ref"].some((k) => (r[k] ?? "").trim())), keep: Record<string, string>[] = [], why: string[] = [], by = this.h.who();
    let good = 0;
    for (const r of rows) {
      const v = (k: string): string => (r[k] ?? "").trim();
      let res: MoRes;
      if (which === "units") {
        const tank = v("tank") ? flMilli(v("tank")) : 0, km = v("km") ? flMilli(v("km")) : 0;
        res = tank === null ? { ok: false, why: "litres" } : km === null ? { ok: false, why: "goes_back" } : M.addUnit({ name: v("name"), kind: "vehicle", energy: v("runs") as MoEnergy, tank, reading_m: km, by });
      } else {
        const cur = (v("cur") || this.h.books.currency()).toUpperCase(), amount = /^[A-Z]{3}$/.test(cur) ? this.h.minor(v("amount"), cur) : 0;
        res = !/^[A-Z]{3}$/.test(cur) ? { ok: false, why: "currency" } : amount === null ? { ok: false, why: "amount" } : M.addCost({ unit: v("unit"), day: v("day"), kind: v("kind") as MoCostKind, amount, currency: cur, ref: v("ref"), by });
      }
      if (res.ok) good++; else { keep.push(r); why.push(FV_WHY[res.why ?? ""] ?? "sd_why_state"); }
    }
    g.rows = keep; if (!keep.length) g.rows = [];
    this.bad[which] = why;
    if (!rows.length) this.h.tell(false, this.t(which === "units" ? "dv_why_name" : "acl_why_amount"));
    else if (why.length) this.h.tell(false, `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}`);
    else this.h.tell(true, this.t("acl_rows_saved", { n: good }));
  }

  // ---- vehicles ----------------------------------------------------------------------------------------------------------------
  private addUnits(): string { return this.section(this.t("dv_add_vehicles"), `${this.grid("units").html(this.h.t, fvEsc, "of:dv:fv:grid", this.bad.units)}<div class="acl-acts">${this.btn("saveunits", "acl_save")}</div>`); }
  /** A fleet from another system, one file at a time: the report first, and nothing joins while a row has a mistake. */
  private moving: { m: LiveMotion; x: LiveFleetIn } | null = null; private report: CheckError[] | null = null;
  private get I(): LiveFleetIn { const m = this.h.motion(); if (this.moving?.m !== m) this.moving = { m, x: new LiveFleetIn(m, (c) => Math.max(0, String(this.h.minor("1", c) ?? 100).length - 1), () => this.today()) }; return this.moving!.x; }
  private moveIn(): string {
    const kinds: [string, string][] = FN_KINDS.map((k) => [k, this.t(FV_IN[k][0])]), k = this.pick("mkind", kinds) as FnKind, bad = this.report;
    const said = !bad ? "" : bad.length ? this.table(["of_col_row", "of_col_column", "of_col_problem"], bad.slice(0, 20).map((e) => [String(e.row), `<span dir="ltr">${fvEsc(e.column.replace(/_/g, " "))}</span>`, fvEsc(this.t(`of_issue_${e.issue}`))])) : noticeHtml(this.h.t, { level: "success", text: this.t("sch_file_ok") });
    const file = `<label class="of-field" for="fvmfile"><span>${fvEsc(this.t("sch_paste"))}</span><textarea class="of-note" id="fvmfile" rows="4" dir="ltr" data-draft data-in="of:dv:fv:f:mfile" placeholder="${fvEsc(this.t("of_grid_eg", { x: FV_IN[k][1] }))}">${fvEsc(this.f["mfile"] ?? "")}</textarea></label>`;
    return this.section(this.t("of_page_ent_movein"), `<p class="note">${fvEsc(this.t("sch_movein_rule"))}</p><div class="acl-form">${this.select("mkind", "crl_f_kind", kinds)}${this.select("mdate", "of_col_date", [["iso", "2026-03-31"], ["day_first", "31/03/2026"], ["month_first", "03/31/2026"]])}</div>${file}${said}<div class="acl-acts">${this.btn("mcheck", "fc_check")}${this.btn("mmove", "of_page_ent_movein", "primary")}</div>`);
  }
  private moveAct(join: boolean): void {
    const L = (this.f["mfile"] ?? "").replace(/\r/g, "").split("\n").filter((x) => x.trim()).map((x) => (x.includes("\t") ? x.split("\t") : x.split(",")).map((c) => c.trim())), head = (L[0] ?? []).map((x) => x.toLowerCase().replace(/\s+/g, "_")), rows = L.slice(1);
    const k = this.pick("mkind", FN_KINDS.map((x) => [x, x])) as FnKind, d = this.f["mdate"] || "iso"; this.report = null;
    if (!rows.length) { this.h.tell(false, this.t("sch_paste")); return; }
    if (!join) { this.report = this.I.check(k, head, rows, d).errors; return; }
    const r = this.I.moveIn(this.h.who(), k, head, rows, d); this.report = r.errors ?? null;
    if (r.ok) { this.f["mfile"] = ""; this.h.tell(true, this.t("acl_rows_saved", { n: r.n! })); } else this.h.tell(false, r.errors ? this.t("crl_rows_to_fix", { n: r.errors.length }) : this.t(FV_WHY[r.why ?? ""] ?? "sd_why_state"));
  }
  private fleet(): string {
    const M = this.h.motion(), boss = this.h.boss(), now = this.h.now(), due = M.due();
    const rows = M.units.map((u) => {
      const s = due.find((d) => d.unit === u.id), stop = M.blocks(u.id, "");
      const say = stop.unsafe.length ? this.t("dv_unsafe") : stop.expired.length ? this.t("dv_paper_over") : s && s.state !== "ok" ? this.t(s.state === "due" ? "dv_service_due" : "dv_service_soon") : this.t("dv_all_good");
      return `<li><span><div><strong>${fvEsc(u.name)}</strong><br><span class="note">${fvEsc(fvApart(M.driverAt(u.id, now) ?? this.t("dv_nobody")))} · ${fvEsc(this.km(M.odometer(u.id)))}</span></div></span><span>${fvEsc(say)}</span></li>`;
    });
    const list = `<ul class="rows">${rows.join("")}</ul>`;
    const u = M.unit(this.pick("unit", this.units())); if (!u || !boss) return list;
    const need = maLand(M, this.today()).slice(0, 8).map((f) => `<li><span><strong>${fvEsc(fvApart(f.about))}</strong> · ${fvEsc(f.what === "paper" ? `${this.t(FV_DOC[f.detail as keyof typeof FV_DOC])}: ${this.left(f.days!)}` : `${this.t(`dv_${f.what}`)}: ${f.detail}`)}</span></li>`);
    const say = need.length ? this.section(this.t("of_page_acc_assist"), `<ul class="rows">${need.join("")}</ul><p class="note">${fvEsc(this.t("la_never_motion"))}</p>`) : "";
    return `${list}${say}<div class="acl-form">${this.select("unit", "ex_f_vehicle", this.units())}</div>${this.one(u)}`;
  }
  private one(u: MoUnit): string {
    const M = this.h.motion(), today = this.today(), has = M.driverAt(u.id, this.h.now());
    const give = has ? `<p>${fvEsc(has)}</p><div class="acl-acts">${this.btn(`back:${u.id}`, "dv_take_back")}</div>` : `<div class="acl-form">${this.field("driver", "gd_driver", "Paul")}${M.blocks(u.id, "").expired.length ? this.field("reason", "acl_f_reason", this.t("ct_hint_reason")) : ""}</div><div class="acl-acts">${this.btn(`give:${u.id}`, "dv_give", "primary")}</div>`;
    const due = M.due(u.id), plans = due.length ? `<ul class="rows">${due.map((d) => `<li><span><div><strong>${fvEsc(d.name)}</strong><br><span class="note">${[d.left_m === null ? "" : this.t(d.left_m < 0 ? "dv_km_over" : "dv_km_left", { n: Math.round(Math.abs(d.left_m) / 1000) }), d.left_days === null ? "" : this.left(d.left_days)].filter(Boolean).map(fvEsc).join(" · ")}</span></div></span><span class="acl-acts">${this.btn(`serviced:${d.plan}`, "pl_mark_done")}</span></li>`).join("")}</ul>` : "";
    const addPlan = `<div class="acl-form">${this.field("plan", "fa_mk_service", this.t("dv_eg_service"))}${this.field("everykm", "dv_every_km", "10000")}${this.field("everydays", "dv_every_days", "180")}</div><div class="acl-acts">${this.btn(`plan:${u.id}`, "ex_add_line")}</div>`;
    const docs = M.docs.filter((d) => d.of === u.id && !M.docs.some((n) => n !== d && n.of === d.of && n.kind === d.kind && n.ends > d.ends)).sort((a, b) => (a.ends < b.ends ? -1 : 1));
    const papers = docs.length ? `<ul class="rows">${docs.map((d) => `<li><span>${fvEsc(this.t(FV_DOC[d.kind as keyof typeof FV_DOC]))}</span><span class="note">${fvEsc(d.ends)} · ${fvEsc(this.left(Math.round((Date.parse(d.ends) - Date.parse(today)) / 86_400_000)))}</span></li>`).join("")}</ul>` : "";
    const addDoc = `<div class="acl-form">${this.select("doc", "crl_f_kind", Object.entries(FV_DOC).map(([k, w]) => [k, this.t(w)]))}${this.field("ends", "sc_f_expires", `${Number(today.slice(0, 4)) + 1}-01-31`)}</div><div class="acl-acts">${this.btn(`doc:${u.id}`, "ex_add_line")}</div>`;
    const faults = M.checks.filter((c) => c.unit === u.id).flatMap((c) => c.faults.filter((x) => x.fault === "unsafe" && !x.cleared_by).map((x) => `<li><span><div><strong>${fvEsc(x.note)}</strong><br><span class="note">${fvEsc(c.by)}</span></div></span><span class="acl-acts">${x.fixed_by ? this.btn(`clear:${c.id}:${x.item}`, "dv_safe_again") : this.btn(`fixed:${c.id}:${x.item}`, "fb_outcome_fixed")}</span></li>`));
    return `${this.section(this.t("gd_driver"), give)}${faults.length ? this.section(this.t("dv_unsafe"), `<ul class="rows">${faults.join("")}</ul>`) : ""}${this.section(this.t("fa_mk_service"), plans + addPlan)}${this.section(this.t("dv_papers"), papers + addDoc)}${this.section(this.t("dv_size"), `${u.size ? `<p>${this.sizes(u).map(fvEsc).join(" · ")}</p>` : ""}<p class="note">${fvEsc(this.t("dv_size_rule"))}</p><div class="acl-form">${FV_SIZE.map(([k, w, eg]) => this.field(k, w, eg)).join("")}</div><div class="acl-acts">${this.btn(`size:${u.id}`, "acl_save")}</div>`)}`;
  }
  private sizes(u: MoUnit): string[] { return FV_SIZE.filter(([k]) => u.size?.[k] !== undefined).map(([k, w]) => `${this.t(w)}: ${u.size![k]}`); }
  private today(): string { return new Date((this.h.now() + this.h.offset()) * 1000).toISOString().slice(0, 10); }

  // ---- fuel and costs ----------------------------------------------------------------------------------------------------------
  private costs(): string {
    const M = this.h.motion(), s = this.period(), rows = this.F.table(s, this.h.who());
    const fill = this.section(this.t("dv_add_fill"), `<div class="acl-form">${this.select("funit", "ex_f_vehicle", this.units())}${this.field("famount", "dv_litres", "42.5")}${this.field("fcost", "acl_col_cost", "65.00")}${this.field("fkm", "gd_odometer", "48200")}${this.select("ffull", "dv_full", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}</div><div class="acl-acts">${this.btn("fill", "acl_save", rows ? "secondary" : "primary")}</div>`);
    if (!rows) return fill;
    const head = this.table(["ex_f_vehicle", "ex_f_km", "acl_col_cost", "dv_cost_km", "dv_for_100"], rows.map((r) => [`<strong>${fvEsc(r.name)}</strong>`, fvEsc(this.km(r.metres)), r.costs.map((c) => fvEsc(this.h.money(c.total, c.currency))).join("<br>") || "–", r.costs.map((c) => (c.per_km === null ? "–" : fvEsc(this.h.money(c.per_km, c.currency)))).join("<br>") || "–", r.use === null ? "–" : fvEsc(this.fuel(r.use, M.unit(r.unit)!.energy))]));
    const odd = M.fills.filter((x) => x.check.length && this.dayOf(x.t) >= s.from && this.dayOf(x.t) <= s.to).reverse();
    const check = odd.length ? this.section(this.t("dv_to_check"), `<ul class="rows">${odd.map((x) => `<li><span>${fvEsc(fvApart(M.unit(x.unit)!.name))} · ${fvEsc(this.fuel(x.amount, M.unit(x.unit)!.energy))} · ${x.check.map((c) => fvEsc(this.t(FV_CHECK[c]))).join(" · ")}</span><span class="note">${fvEsc(this.dayOf(x.t))}</span></li>`).join("")}</ul>`) : "";
    const list = M.costs.filter((c) => c.day >= s.from && c.day <= s.to).sort((a, b) => (a.day === b.day ? 0 : a.day < b.day ? 1 : -1)), month = s.from.slice(0, 7), send = this.F.toSend(month, this.h.who());
    const costs = this.section(this.t("fa_col_costs"), `${list.length ? `<ul class="rows">${list.map((c) => { const st = this.F.stateOf(c); return `<li><span><div><strong>${fvEsc(M.unit(c.unit)!.name)}</strong> · ${fvEsc(this.t(FV_KIND[c.kind]))} · ${fvEsc(this.h.money(c.amount, c.currency))}<br><span class="note">${fvEsc(c.day)} · ${fvEsc(this.t(FV_STATE[st]))}${st === "there" ? ` · <span dir="ltr">${fvEsc(this.F.there[c.id])}</span>` : ""}</span></div></span>${st === "here" || st === "other_currency" ? `<span>${this.btn(`there:${c.id}`, "dv_already_there", "link")}</span>` : ""}</li>`; }).join("")}</ul>` : this.none()}${this.f["thereof"] ? `<div class="acl-form">${this.field("thereref", "acl_f_ref", "B-1024")}</div><div class="acl-acts">${this.btn("thereok", "acl_save", "primary")}</div>` : ""}${send.length ? `<div class="acl-acts">${this.btn(`send:${month}`, "ex_send_books", "primary")}</div>` : ""}`);
    const add = this.h.boss() ? this.section(this.t("dv_add_costs"), `${this.grid("costs").html(this.h.t, fvEsc, "of:dv:fv:grid", this.bad.costs)}<div class="acl-acts">${this.btn("savecosts", "acl_save")}</div>`) : "";
    return `${this.periodBox()}${head}${check}${costs}${fill}${add}`;
  }
  private dayOf(t: number): string { return new Date((t + this.h.offset()) * 1000).toISOString().slice(0, 10); }
  private fill(): void {
    const f = this.f, M = this.h.motion(), by = this.h.who(), unit = this.pick("funit", this.units()), cur = this.h.books.currency(), amount = flMilli(f["famount"] ?? ""), cost = this.h.minor(f["fcost"] ?? "", cur), km = (f["fkm"] ?? "").trim() ? flMilli(f["fkm"]!) : null;
    const u = M.unit(unit), r: MoRes = !u ? { ok: false, why: "no_unit" } : !amount ? { ok: false, why: "litres" } : cost === null ? { ok: false, why: "amount" } : (f["fkm"] ?? "").trim() && (km === null || km < u.reading_m) ? { ok: false, why: "goes_back" } : { ok: true };
    if (!r.ok) { this.tell(r); return; }
    if (km !== null) M.setReading(unit, km, by);
    const done = M.addFill({ unit, amount: amount!, cost: cost!, currency: cur, full: f["ffull"] !== "no", by });
    if (!this.tell(done)) return;
    for (const k of ["famount", "fcost", "fkm"]) f[k] = "";
    if (done.check?.length) this.h.tell(true, `${this.t("acl_ok_kept")} ${done.check.map((c) => this.t(FV_CHECK[c])).join(" · ")}`);
  }
  private tell(r: MoRes, word?: string): boolean { if (!r.ok && FV_WHY[r.why ?? ""]) { this.h.tell(false, this.t(FV_WHY[r.why!]!)); return false; } return this.h.said(r, word); }

  // ---- ask about the fleet -----------------------------------------------------------------------------------------------------
  private word = (q: FlAsk): string => this.t(`dv_q_${q}`);
  private value(l: FlLine): string {
    if (l.of === "money" || l.of === "money_km") return this.h.money(l.value, l.currency!);
    if (l.of === "use") return this.fuel(l.value, l.note!);
    if (l.of === "fill") { const [day, e, c] = l.note!.split("|"); return `${this.fuel(l.value, e!)} · ${c!.split(",").map((x) => this.t(FV_CHECK[x as keyof typeof FV_CHECK])).join(" · ")} · ${day}`; }
    if (l.of === "days_left") return `${l.doc ? this.t(FV_DOC[l.doc as keyof typeof FV_DOC]) : l.note} · ${this.left(l.value)}`;
    if (l.of === "metres_left") return `${l.note} · ${this.t(l.value < 0 ? "dv_km_over" : "dv_km_left", { n: Math.round(Math.abs(l.value) / 1000) })}`;
    return l.of === "fault" ? l.note! : l.of === "still" ? this.t("so_days", { n: l.value }) : this.km(l.value);
  }
  private askPart(): string {
    const r = this.reply, list = (qs: readonly FlAsk[]): string => `<div class="acl-acts">${qs.map((q) => `<button class="secondary" data-act="of:dv:fv:q:${q}">${fvEsc(this.word(q))}</button>`).join("")}</div>`;
    const said = !r ? "" : r.ok ? this.section(this.word(r.ask), `${r.lines.length ? `<ul class="rows">${r.lines.map((l) => `<li><span><strong>${fvEsc(l.name)}</strong> · ${fvEsc(this.value(l))}</span><span class="note">${fvEsc(this.t("dv_from_records", { n: l.records }))}</span></li>`).join("")}</ul>` : this.none()}<div class="acl-acts">${((p) => `<button class="link" data-act="of:page:${p}">${fvEsc(this.t(`of_page_${p}`))}</button>`)(["cost_most", "cost_km", "fuel_high", "check_fills"].includes(r.ask) ? "dv_costs" : "dv_fleet")}</div>`)
      : `<section class="of-form"><p>${fvEsc(this.t(r.why === "about_a_driver" ? "dv_about_driver" : r.why === "not_allowed" ? "sd_why_state" : "dv_not_understood"))}</p>${r.near.length ? list(r.near) : ""}</section>`;
    return `${this.periodBox()}<div class="acl-form">${this.field("q", "bd_ask_title", this.word("cost_most"))}</div><div class="acl-acts">${this.btn("ask", "bd_ask", "primary")}</div>${said}${this.section(this.t("pl_col_questions"), list(MOTION.fleet.questions))}`;
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(p: readonly string[]): boolean {
    const k = p[0] ?? "", v = p[1] ?? "", f = this.f, M = this.h.motion(), by = this.h.who(), clear = (...ks: string[]): void => { for (const x of ks) f[x] = ""; };
    const whole = (x: string): number | undefined => (/^\d{1,7}$/.test((f[x] ?? "").trim()) ? Number(f[x]) : (f[x] ?? "").trim() ? NaN : undefined);
    if (k === "saveunits") this.save("units");
    else if (k === "savecosts") this.save("costs");
    else if (k === "grid") { const n = this.grid(p[1] === "fu" ? "units" : "costs").act(p.slice(1).join(":")); if (n > 0) this.h.tell(true, this.t("of_grid_added", { n })); }
    else if (k === "give") {
      const name = (f["driver"] ?? "").trim();
      if (!name) this.h.tell(false, this.t("gd_why_driver"));
      else if (this.h.boss() && this.tell(M.give(v, this.h.addDriver(name), by, f["reason"] ?? ""))) clear("driver", "reason");
    }
    else if (k === "back") this.tell(M.takeBack(v, by));
    else if (k === "plan") { const km = whole("everykm"), days = whole("everydays"); if (this.tell(M.addPlan({ unit: v, name: f["plan"] ?? "", ...(km === undefined ? {} : { metres: km * 1000 }), ...(days === undefined ? {} : { days }), by }))) clear("plan", "everykm", "everydays"); }
    else if (k === "serviced") this.tell(M.serviced(v, by));
    else if (k === "doc") { if (this.tell(M.addDoc({ of: v, kind: this.pick("doc", Object.keys(FV_DOC).map((x) => [x, x])) as MoDocKind, ends: (f["ends"] ?? "").trim(), by }))) clear("ends"); }
    else if (k === "size") { const s = Object.fromEntries(FV_SIZE.map(([q]) => [q, whole(q)]).filter(([, x]) => x !== undefined)); if (this.tell(M.setSize(v, { ...M.unit(v)?.size, ...s }, by))) clear(...FV_SIZE.map(([q]) => q)); }
    else if (k === "fixed") this.tell(M.fixed(v, p[2] as MoCheckItem, by));
    else if (k === "clear") this.tell(M.clear(v, p[2] as MoCheckItem, by));
    else if (k === "fill") this.fill();
    else if (k === "there") f["thereof"] = v;
    else if (k === "thereok") { if (this.tell(this.F.alreadyThere(f["thereof"] ?? "", f["thereref"] ?? "", by))) clear("thereof", "thereref"); }
    else if (k === "send") this.tell(this.F.send(v, by), "ts_ok_sent");
    else if (k === "mcheck" || k === "mmove") this.moveAct(k === "mmove");
    else if (k === "ask") this.reply = this.F.ask(f["q"] ?? "", this.word, this.period(), by);
    else if (k === "q") this.reply = this.F.answer(v as FlAsk, this.period(), by);
    else return false;
    return true;
  }
  input(k: string, value: string): boolean {
    if (k.startsWith("grid:")) { const g = k.slice(5); this.grid(g.startsWith("fu") ? "units" : "costs").input(g, value); return false; }
    if (!k.startsWith("f:")) return false;
    this.f[k.slice(2)] = value;
    if (k === "f:period" && this.reply?.ok) this.reply = this.F.answer(this.reply.ask, this.period(), this.h.who(), this.reply.about);
    if (k === "f:mkind" || k === "f:mfile") this.report = null;
    return k === "f:period" || k === "f:unit" || k === "f:mkind";
  }

  /** The sample's fills, costs, services, papers and one fault, on the vehicles LynkMotion's sample already has. */
  sample(day0: number, set: (t: number) => void): void {
    const M = this.h.motion(), U = M.units, cur = this.h.books.currency(), at = (d: number): void => set(day0 - d * 86_400 + 9 * 3600), iso = (d: number): string => new Date((day0 + this.h.offset() - d * 86_400) * 1000).toISOString().slice(0, 10);
    const each = Math.max(1, this.h.minor("1.5", cur) ?? 2), one = (n: number): number => Math.round((n / 1000) * each);
    U.forEach((u, i) => { u.tank = 60_000; u.reading_m = (48_000 + 3100 * i) * 1000; u.reading_t = day0 - 20 * 86_400; });
    for (const [d, l] of [[15, 40_000], [8, 21_000], [0, 24_000]] as const) for (const u of U.slice(0, 3)) { at(d); const amount = l + (u === U[1] ? 9000 : 0); M.addFill({ unit: u.id, amount, cost: one(amount), currency: cur, full: true, by: "Paul" }); }
    at(1); M.addFill({ unit: U[2]!.id, amount: 68_000, cost: one(68_000), currency: cur, full: false, by: "Rose" });
    set(day0 + 9 * 3600);
    for (const [u, kind, n, d, ref] of [[0, "toll", 12, 4, "T-318"], [1, "repair", 180, 3, "G-88"], [2, "parking", 6, 2, "P-07"]] as const) M.addCost({ unit: U[u]!.id, day: iso(d), kind, amount: Math.round(n * each / 1.5), currency: cur, ref, by: "grace" });
    M.addPlan({ unit: U[0]!.id, name: this.t("dv_eg_service"), metres: 10_000_000, days: 180, by: "grace" }); M.addPlan({ unit: U[1]!.id, name: this.t("dv_eg_service"), days: 9, by: "grace" });
    M.addDoc({ of: U[0]!.id, kind: "insurance", ends: iso(-12), by: "grace" }); M.addDoc({ of: U[2]!.id, kind: "inspection", ends: iso(-200), by: "grace" });
    M.check(U[3]!.id, "Samuel", [{ item: "brakes", fault: "unsafe", note: this.t("dv_eg_fault") }]);
    M.give(U[0]!.id, "Paul", "grace"); M.give(U[1]!.id, "Chantal", "grace");
  }
}
