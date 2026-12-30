/** LynkHR's working records on screen (enterprise step 5a; catalog/workforce.v1.json; Johnny's HR-01): the organisation with its
 *  units, positions and people as of a day; changes that take effect from a day, with the second person and corrections; leave
 *  policies per country, balances, requests, clashes and cancelling; recruitment from the requisition to the hire and the joining
 *  checklist; review cycles with objectives, ratings, calibration and release; skills, courses and training gaps. Pages are drawn
 *  only here from LynkHR's engine (ts/src/workforcelive.ts), held by the work pages (ts/src/workview.ts). Everything shown is the
 *  scope of the person working: never anyone outside it. Words live in web/work (prefix wf_). The host binds data-act (wk:wf:...)
 *  and data-in (wk:wf:...). */
import type { PlaceBook } from "./placebook.js";
import { WorkMap } from "./workmap.js";
import { LiveWorkforce } from "./workforcelive.js";
import type { Accrual, ChangeKind, Placed, UnitKind, WfRes } from "./workforcelive.js";
import { hrTimes } from "./hrpage.js";
import { WORKFORCE } from "./workforce.generated.js";
import { HR } from "./hr.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface WorkforceCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string;
  /** The business's own currency (LynkAcc's books, else its country's): sample and new positions are in it. */
  currency: () => string; /** The place book every office page shares. */ places?: PlaceBook }
export const WORKFORCE_PAGES = ["hr_org", "hr_changes", "hr_balances", "hr_hiring", "hr_cycles", "hr_skills"] as const;
const WFV = WORKFORCE, WFHK = HR as unknown as { workers: string[]; leave: { kinds: string[] }; checklists: Record<string, { id: string; must: boolean }[]> };
const wfEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A full-time share in basis points as a percentage (8,000 → 80%, 6,250 → 62.5%). */
const wfPct = (bp: number): string => `${Math.trunc(bp / 100)}${bp % 100 ? `.${String(bp % 100).padStart(2, "0").replace(/0+$/, "")}` : ""}%`;
/** Days typed (whole or with .5) as half days; null for anything else. */
const wfHalfOf = (s: string | undefined): number | null => { const v = parseAmount((s ?? "").trim(), 1); return v === null || v < 0 || v % 5 !== 0 ? null : v / 5; };
const WF_SAMPLE_USERS = ["owner", "hr", "hr-de"];

export class WorkforceView {
  who = "owner"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = ""; req = ""; cy = ""; f: Record<string, string> = {};
  pg = new DataGrid("wfp", [], 0); hg = new DataGrid("wfh", [], 0);
  private day: string;
  readonly E: LiveWorkforce;
  /** Places of work on LynkMap: a unit's place, never a person's. */
  readonly sites: WorkMap;
  constructor(private c: WorkforceCtx) { this.day = c.today; this.E = new LiveWorkforce(() => this.day); this.E.users = [{ id: "owner", role: "owner" }, { id: "hr", role: "hr" }, { id: "hr-de", role: "hr", countries: ["DE"] }];
    this.sites = new WorkMap({ t: c.t, ns: "wk:wf", slot: "wfMap", ...(c.places ? { places: c.places } : {}), kind: "hr", now: () => Math.floor(Date.now() / 1000), refs: () => { const l = this.scoped(this.day); return this.E.units.map((u) => { const n = l.filter((p) => p.unit === u.id).length; return { id: u.id, name: u.name, n, note: `${this.t("wf_col_people")}: ${n}` }; }); } }); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private asOf(): string { const d = (this.f["asof"] ?? "").trim(); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : this.day; }

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private whoName(id: string): string {
    if (id === "owner") return this.t("wf_u_owner"); if (id === "hr") return this.t("wf_u_hr"); if (id === "hr-de") return this.t("wf_u_hr_de");
    return this.E.person(id)?.name ?? id;
  }
  private whoOpts(): [string, string][] {
    const staff = this.E.staff.filter((e) => this.E.placed(e.id, this.day)).slice(0, 12).map((e) => [e.id, `${e.name} · ${this.E.position(this.E.placed(e.id, this.day)!.position)?.title ?? ""}`] as [string, string]);
    return [...WF_SAMPLE_USERS.map((u) => [u, this.whoName(u)] as [string, string]), ...staff];
  }
  private top(page: string, rule: string, asOf = false): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    return `<h1>${wfEsc(this.t(`wk_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${wfEsc(this.t("wf_sample_on"))}</span></p>` : ""}
      <div class="acl-form">${this.select("wfWho", "who", "wf_working_as", this.whoOpts(), this.who)}${asOf ? this.field("wfAsOf", "asof", "wf_f_as_of", "of_hint_date") : ""}</div>${n}<p class="note">${wfEsc(this.t(rule))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:wf:${wfEsc(act)}">${wfEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${wfEsc(this.t(label))}</span><input id="${id}" data-in="wk:wf:f:${key}" inputmode="${mode}" autocomplete="off" value="${wfEsc(this.f[key] ?? "")}" placeholder="${wfEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][], value?: string): string {
    const v = value ?? this.f[key] ?? opts[0]?.[0] ?? "";
    const k = key === "who" ? "wk:wf:who" : `wk:wf:f:${key}`;
    return `<label class="of-field" for="${id}"><span>${wfEsc(this.t(label))}</span><select id="${id}" data-in="${k}">${opts.map(([a, b]) => `<option value="${wfEsc(a)}"${a === v ? " selected" : ""}>${wfEsc(b)}</option>`).join("")}</select></label>`;
  }
  private val = (key: string, opts: readonly [string, string][]): string => this.f[key] ?? opts[0]?.[0] ?? "";
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${wfEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${wfEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${wfEsc(this.t(title))}</h2>${rule ? `<p class="note">${wfEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private said(r: WfRes, okWord: string, vars: Record<string, string | number> = {}): boolean {
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state", { n: r.value ?? 0 }) }; return r.ok;
  }
  private none(): string { return `<p class="note">${wfEsc(this.t("wf_none"))}</p>`; }
  private empty(page: string, rule: string): string {
    return `${this.top(page, rule)}<div class="of-empty"><p>${wfEsc(this.t("wf_empty"))}</p><p class="note">${wfEsc(this.t("wf_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  private scoped(day = this.asOf()): Placed[] { return this.E.scope(this.who, day); }
  private personOpts(day = this.day): [string, string][] { return this.scoped(day).map((p) => [p.id, p.name] as [string, string]); }
  private posOpts(openOnly: boolean): [string, string][] { return this.E.positions.filter((p) => !openOnly || this.E.positionState(p.id, this.day) === "open").map((p) => [p.id, `${p.id} · ${p.title}`] as [string, string]); }
  private grid(which: "pg" | "hg"): DataGrid {
    const cols = which === "pg" ? this.posCols() : this.hireCols(), old = this[which], g = new DataGrid(old.id, cols, 0);
    g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))]; this[which] = g; return g;
  }
  private gridById(id: string): DataGrid | null { return id === "wfp" ? this.grid("pg") : id === "wfh" ? this.grid("hg") : null; }
  private posCols(): GridCol[] {
    return [{ key: "id", label: "wf_f_position_id", kind: "text", hint: "wf_hint_position_id" }, { key: "title", label: "wf_f_title", kind: "text", hint: "wf_hint_title" },
      { key: "unit", label: "wf_f_unit", kind: "choice", options: this.E.units.map((u) => [u.id, u.name] as [string, string]) },
      { key: "reports", label: "wf_f_reports_to", kind: "choice", options: [["", this.t("wf_nobody")], ...this.E.positions.map((p) => [p.id, `${p.id} · ${p.title}`] as [string, string])] },
      { key: "fte", label: "wf_f_fte", kind: "amount", hint: "wf_hint_fte" }, { key: "budget", label: "wf_f_budget", kind: "amount", hint: "of_hint_price" }];
  }
  private hireCols(): GridCol[] {
    return [{ key: "name", label: "wf_f_name", kind: "text", hint: "wf_hint_name" }, { key: "ref", label: "wf_f_ref", kind: "text", hint: "wf_hint_ref" },
      { key: "kind", label: "wf_f_kind", kind: "choice", options: WFHK.workers.map((k) => [k, this.t(`wk_worker_${k}`)] as [string, string]) },
      { key: "day", label: "wf_f_day", kind: "date", hint: "of_hint_date" }, { key: "position", label: "wf_f_position", kind: "choice", options: this.posOpts(true) },
      { key: "country", label: "wf_f_country", kind: "text", hint: "wf_hint_country" }];
  }

  /** The business's own currency, for the pages that sit beside this one (pay). */
  currency(): string { return this.c.currency(); }

  draw(page: string): string {
    if (!this.E.units.length && page !== "hr_org") return this.empty(page, `wf_rule_${page}`);
    switch (page) {
      case "hr_org": return this.orgPage();
      case "hr_changes": return this.changesPage();
      case "hr_balances": return this.leavePage();
      case "hr_hiring": return this.hiringPage();
      case "hr_cycles": return this.cyclesPage();
      case "hr_skills": return this.skillsPage();
      default: return "";
    }
  }

  // ---- organisation (HCM-001) ------------------------------------------------------------------------------------------------
  private orgPage(): string {
    const E = this.E, day = this.asOf(), people = this.scoped(day), seen = new Set(people.map((p) => p.id));
    if (!E.units.length) return `${this.empty("hr_org", "wf_rule_hr_org")}${this.unitForm()}`;
    const units = E.units.map((u) => [wfEsc(u.name), wfEsc(this.t(`wf_unit_${u.kind}`)), wfEsc(u.parent ? E.unit(u.parent)?.name ?? u.parent : "—"), wfEsc(u.costCentre || "—"), wfEsc(String(people.filter((p) => p.unit === u.id).length))]);
    const holder = new Map(people.map((p) => [p.position, p]));
    const pos = E.positions.map((p) => [`<strong>${wfEsc(p.id)}</strong><br><span class="note">${wfEsc(p.title)}</span>`, wfEsc(E.unit(p.unit)?.name ?? p.unit), wfEsc(p.reportsTo ?? "—"), wfEsc(wfPct(p.fte)), wfEsc(this.c.money(p.budget)),
      wfEsc(this.t(`wf_pos_${E.positionState(p.id, day)}`)), wfEsc(holder.get(p.id)?.name ?? (E.positionState(p.id, day) === "filled" ? this.t("wf_outside_scope") : "—")),
      this.acts(E.positionState(p.id, day) === "open" ? [this.btn(`hold:${p.id}:frozen`, "wf_freeze", "link")] : p.hold ? [this.btn(`hold:${p.id}:none`, "wf_unfreeze", "link")] : [])]);
    const ppl = people.map((p) => [`<strong>${wfEsc(p.name)}</strong><br><span class="note">${wfEsc(p.ref)}</span>`, wfEsc(E.position(p.position)?.title ?? p.position), wfEsc(E.unit(p.unit)?.name ?? p.unit),
      wfEsc(p.manager ? (seen.has(p.manager) || this.who === "owner" ? E.person(p.manager)?.name ?? "" : this.t("wf_outside_scope")) : "—"), wfEsc(p.country), wfEsc(wfPct(p.fte)), wfEsc(this.t(`wk_worker_${p.kind}`)) + (p.away ? ` · ${wfEsc(this.t("wf_away"))}` : "")]);
    return `${this.top("hr_org", "wf_rule_hr_org", true)}<p>${wfEsc(this.t("wf_in_scope", { n: people.length, date: day }))}</p>
      ${this.section("wf_people", ppl.length ? this.table(["wf_f_name", "wf_f_position", "wf_f_unit", "wf_col_manager", "wf_f_country", "wf_f_fte", "wf_f_kind"], ppl) : this.none())}
      ${this.section("wf_positions", this.table(["wf_f_position", "wf_f_unit", "wf_f_reports_to", "wf_f_fte", "wf_f_budget", "wf_col_state", "wf_col_holder", "of_col_action"], pos, [3, 4]))}
      ${this.section("wf_add_positions", `${this.grid("pg").html(this.c.t, wfEsc, "wk:wf:grid")}<div class="acl-acts">${this.btn("savepos", "acl_save", "primary")}</div>`, "wf_positions_rule")}
      ${this.section("wf_units", this.table(["wf_f_name", "wf_f_kind", "wf_f_parent", "wf_f_cost_centre", "wf_col_people"], units, [4]))}${this.unitForm()}${this.sites.html()}`;
  }
  private unitForm(): string {
    const kinds = WFV.org.unit_kinds.map((k) => [k, this.t(`wf_unit_${k}`)] as [string, string]), parents = this.E.units.map((u) => [u.id, u.name] as [string, string]);
    return this.section("wf_add_unit", `<div class="acl-form">${this.field("wfUnitId", "uid", "wf_f_unit_id", "wf_hint_unit_id")}${this.field("wfUnitName", "uname", "wf_f_name", "wf_hint_unit")}
      ${this.select("wfUnitKind", "ukind", "wf_f_kind", kinds)}${parents.length ? this.select("wfUnitParent", "uparent", "wf_f_parent", parents) : ""}${this.field("wfUnitCc", "ucc", "wf_f_cost_centre", "wf_hint_cost_centre")}</div>
      <div class="acl-acts">${this.btn("addunit", "acl_save", "primary")}${this.E.units.length ? "" : this.btn("sample", "wf_load_sample")}</div>`);
  }

  // ---- changes that take effect from a day (HCM-001) -------------------------------------------------------------------------
  private changesPage(): string {
    const E = this.E, mine = new Set(this.scoped(this.day).map((p) => p.id));
    const waiting = E.changes.filter((c) => c.state === "waiting" && (mine.has(c.person) || this.who === "owner")).map((c) => [wfEsc(E.person(c.person)?.name ?? ""), wfEsc(this.t(`wf_ch_${c.kind}`)), wfEsc(c.day), wfEsc(this.detail(c.data)), wfEsc(this.whoName(c.by)),
      this.acts(c.by === this.who || c.person === this.who ? [`<span class="of-why">${wfEsc(this.t("wf_why_own"))}</span>`] : [this.btn(`chyes:${c.id}`, "wf_approve", "primary"), this.btn(`chno:${c.id}`, "wf_refuse", "link")])]);
    const sel = this.val("hp", this.personOpts()), hist = sel ? E.history(sel) : [];
    const histRows = hist.map((c) => [wfEsc(c.day), wfEsc(this.t(`wf_ch_${c.kind}`)), wfEsc(this.detail(c.data)), wfEsc(this.t(`wf_cs_${c.state}`)) + (c.reason ? `<br><span class="note">${wfEsc(c.reason)}</span>` : ""), wfEsc(this.whoName(c.by)) + (c.approvedBy ? ` · ${wfEsc(this.whoName(c.approvedBy))}` : ""),
      this.acts(c.state === "in_force" && c.kind !== "hire" ? [this.btn(`fix:${c.id}`, "wf_correct", "link")] : [])]);
    const fixing = this.open.startsWith("fix:") ? E.changes.find((c) => c.id === this.open.slice(4)) : undefined;
    const fix = fixing ? this.section("wf_correct_change", `<div class="acl-form">${fixing.data.fte !== undefined ? this.field("wfFixFte", "fixfte", "wf_f_fte", "wf_hint_fte", "decimal") : ""}${fixing.data.position ? this.select("wfFixPos", "fixpos", "wf_f_position", this.posOpts(false)) : ""}${this.field("wfFixWhy", "fixwhy", "wf_f_reason", "wf_hint_reason")}</div>
      <div class="acl-acts">${this.btn(`dofix:${fixing.id}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div>`, "wf_correct_rule") : "";
    const kinds = WFV.changes.kinds.filter((k) => k !== "hire").map((k) => [k, this.t(`wf_ch_${k}`)] as [string, string]);
    const form = this.section("wf_new_change", `<div class="acl-form">${this.select("wfChPerson", "cp", "wf_f_name", this.personOpts())}${this.select("wfChKind", "ck", "wf_f_change", kinds)}${this.field("wfChDay", "cd", "wf_f_day", "of_hint_date")}
      ${this.select("wfChPos", "cpos", "wf_f_position", [["", this.t("wf_no_change")], ...this.posOpts(true)])}${this.field("wfChFte", "cfte", "wf_f_fte", "wf_hint_fte", "decimal")}${this.field("wfChWhy", "cwhy", "wf_f_reason", "wf_hint_reason")}</div>
      <div class="acl-acts">${this.btn("change", "acl_save", "primary")}</div>`, "wf_change_rule");
    const hire = this.section("wf_hire_people", `${this.grid("hg").html(this.c.t, wfEsc, "wk:wf:grid")}<div class="acl-acts">${this.btn("hire", "acl_save", "primary")}</div>`, "wf_hire_rule");
    return `${this.top("hr_changes", "wf_rule_hr_changes")}${this.section("wf_waiting", waiting.length ? this.table(["wf_f_name", "wf_f_change", "wf_f_day", "wf_col_detail", "wf_col_by", "of_col_action"], waiting) : this.none())}
      ${this.open.startsWith("refuse:") ? this.section("wf_refuse", `${this.field("wfNoWhy", "nowhy", "wf_f_reason", "wf_hint_reason")}<div class="acl-acts">${this.btn(`dono:${this.open.slice(7)}`, "wf_refuse", "primary")}${this.btn("close", "crl_cancel")}</div>`) : ""}
      ${this.section("wf_history", `${this.select("wfHistPerson", "hp", "wf_f_name", this.personOpts())}${histRows.length ? this.table(["wf_f_day", "wf_f_change", "wf_col_detail", "wf_col_state", "wf_col_by", "of_col_action"], histRows) : this.none()}`)}${fix}${form}${hire}`;
  }
  private detail(d: { position?: string; fte?: number; country?: string; manager?: string | null }): string {
    const out: string[] = [];
    if (d.position) out.push(this.E.position(d.position)?.title ? `${d.position} · ${this.E.position(d.position)!.title}` : d.position);
    if (d.country) out.push(d.country); if (d.fte !== undefined) out.push(wfPct(d.fte)); if (d.manager) out.push(this.E.person(d.manager)?.name ?? "");
    return out.join(" · ") || "—";
  }

  // ---- leave (HCM-003) -------------------------------------------------------------------------------------------------------
  /** More leave after years of service, for each country's annual leave. */
  private longerHtml(): string {
    const pols = this.E.policies.filter((p) => p.kinds["annual"] && p.kinds["annual"].perYear !== null); if (!pols.length || !this.E.user(this.who)) return "";
    const rows = pols.flatMap((p) => (p.kinds["annual"]!.longer ?? []).map((x) => [wfEsc(p.country), wfEsc(String(x.years)), wfEsc(this.t("wk_half_days", { n: x.perYear })), this.btn(`nolonger:${p.country}:${x.years}`, "bd_remove", "link")]));
    return this.section("lr_longer", `${rows.length ? this.table(["wf_f_country", "lr_longer_years", "wf_col_per_year", "of_col_action"], rows, [1]) : ""}<div class="acl-form">${this.select("wfLgCountry", "lgc", "wf_f_country", pols.map((p) => [p.country, p.country] as [string, string]))}${this.field("wfLgYears", "lgy", "lr_longer_years", "wf_hint_months", "numeric")}${this.field("wfLgDays", "lgd", "wf_f_days_year", "wf_hint_days", "decimal")}</div><div class="acl-acts">${this.btn("longer", "acl_save", "primary")}</div>`, "lr_longer_rule");
  }
  private leavePage(): string {
    const E = this.E, day = this.asOf(), people = this.scoped(day);
    const pols = E.policies.map((p) => { const a = p.kinds["annual"]; return [wfEsc(p.country), wfEsc(p.week.map((d) => this.t(`wf_day_${d}`)).join(", ")), wfEsc(String(p.holidays.length)),
      a ? wfEsc(this.t("wk_half_days", { n: a.perYear ?? 0 })) : "—", a ? wfEsc(this.t(`wf_acc_${a.accrual}`)) : "—", a ? wfEsc(this.t("wk_half_days", { n: a.carryCap })) : "—", a ? wfEsc(this.t("wf_months", { n: a.waitingMonths })) : "—"]; });
    const kind = this.val("bk", WFHK.leave.kinds.map((k) => [k, ""] as [string, string]));
    const bal = people.map((p) => { const b = E.balance(p.id, kind, day); return [wfEsc(p.name), ...[b.carried, b.earned, b.taken, b.asked, b.available].map((n) => wfEsc(String(n)))]; });
    const reqs = E.leaveFor(this.who).slice().reverse().slice(0, 40).map((q) => {
      const clash = q.state === "asked" ? E.clashes(q.id) : [], a: string[] = [];
      if (q.state === "asked") a.push(E.mayDecideLeave(q.id, this.who) ? this.btn(`lvyes:${q.id}`, "wf_approve", "primary") + this.btn(`lvno:${q.id}`, "wf_decline", "link") : `<span class="of-why">${wfEsc(this.t(q.person === this.who ? "wf_why_own" : "wf_why_approver"))}</span>`);
      if ((q.state === "asked" || q.state === "approved") && this.day < q.from && (q.person === this.who || E.mayDecideLeave(q.id, this.who))) a.push(this.btn(`lvcancel:${q.id}`, "wf_cancel_leave", "link"));
      return [wfEsc(E.person(q.person)?.name ?? ""), wfEsc(this.t(`wk_leave_${q.kind}`)), `<span dir="ltr">${wfEsc(q.from)} → ${wfEsc(q.to)}</span>`, wfEsc(hrTimes(q) || String(q.half)), wfEsc(this.t(`wf_lv_${q.state}`)) + (clash.length ? `<br><span class="of-why">${wfEsc(this.t("wk_clash", { days: clash.join(", ") }))}</span>` : ""), this.acts(a)];
    });
    const kinds = WFHK.leave.kinds.map((k) => [k, this.t(`wk_leave_${k}`)] as [string, string]), yes: [string, string][] = [["no", this.t("wf_no")], ["yes", this.t("wf_yes")]];
    const ask = this.section("wf_ask_leave", `<div class="acl-form">${this.select("wfLvPerson", "lp", "wf_f_name", this.personOpts())}${this.select("wfLvKind", "lk", "wf_f_leave_kind", kinds)}${this.field("wfLvFrom", "lfrom", "wf_f_from", "of_hint_date")}${this.field("wfLvTo", "lto", "wf_f_to", "of_hint_date")}
      ${this.select("wfLvHs", "lhs", "wf_f_half_start", yes)}${this.select("wfLvHe", "lhe", "wf_f_half_end", yes)}</div><div class="acl-acts">${this.btn("askleave", "wf_send_request", "primary")}</div>`, "wf_ask_rule");
    const accr = WFV.leave.accruals.map((a) => [a, this.t(`wf_acc_${a}`)] as [string, string]);
    const pol = this.section("wf_set_policy", `<div class="acl-form">${this.field("wfPolCountry", "pc", "wf_f_country", "wf_hint_country")}${this.field("wfPolDays", "pdays", "wf_f_days_year", "wf_hint_days", "decimal")}${this.select("wfPolAcc", "pacc", "wf_f_accrual", accr)}
      ${this.field("wfPolCap", "pcap", "wf_f_carry_cap", "wf_hint_days", "decimal")}${this.field("wfPolWait", "pwait", "wf_f_waiting", "wf_hint_months", "numeric")}${this.field("wfPolHol", "phol", "wf_f_holidays", "wf_hint_holidays")}</div>
      <div class="acl-acts">${this.btn("policy", "acl_save", "primary")}</div>`, "wf_policy_rule") + this.longerHtml();
    return `${this.top("hr_balances", "wf_rule_hr_balances", true)}${this.section("wf_policies", E.policies.length ? this.table(["wf_f_country", "wf_col_week", "wf_col_holidays", "wf_col_per_year", "wf_f_accrual", "wf_f_carry_cap", "wf_f_waiting"], pols) : this.none())}
      ${this.section("wf_balances", `${this.select("wfBalKind", "bk", "wf_f_leave_kind", kinds)}<p class="note">${wfEsc(this.t("wf_balance_note"))}</p>${bal.length ? this.table(["wf_f_name", "wf_col_carried", "wf_col_earned", "wf_col_taken", "wf_col_asked", "wf_col_available"], bal.slice(0, 60), [1, 2, 3, 4, 5]) : this.none()}`)}
      ${this.section("wf_requests", reqs.length ? this.table(["wf_f_name", "wf_f_leave_kind", "wf_col_dates", "wf_col_half_days", "wf_col_state", "of_col_action"], reqs, [3]) : this.none())}
      ${this.open.startsWith("lvno:") ? this.section("wf_decline", `${this.field("wfLvWhy", "lwhy", "wf_f_reason", "wf_hint_reason")}<div class="acl-acts">${this.btn(`dolvno:${this.open.slice(5)}`, "wf_decline", "primary")}${this.btn("close", "crl_cancel")}</div>`) : ""}${ask}${pol}`;
  }

  // ---- recruitment to onboarding (HCM-002) -----------------------------------------------------------------------------------
  private hiringPage(): string {
    const E = this.E;
    const reqs = E.reqs.slice().reverse().map((r) => [`<strong>${wfEsc(r.id)}</strong><br><span class="note">${wfEsc(r.position)} · ${wfEsc(E.position(r.position)?.title ?? "")}</span>`, wfEsc(this.whoName(r.by)), wfEsc(r.reason), wfEsc(this.t(`wf_rq_${r.state}`)),
      this.acts(r.state === "asked" ? (r.by === this.who ? [`<span class="of-why">${wfEsc(this.t("wf_why_own"))}</span>`] : [this.btn(`rqyes:${r.id}`, "wf_approve", "primary"), this.btn(`rqno:${r.id}`, "wf_refuse", "link")]) : r.state === "approved" ? [this.btn(`rqopen:${r.id}`, this.req === r.id ? "wf_hide" : "wf_applicants", "link")] : [])]);
    const open = this.posOpts(true);
    const ask = open.length ? this.section("wf_ask_requisition", `<div class="acl-form">${this.select("wfRqPos", "rpos", "wf_f_position", open)}${this.field("wfRqWhy", "rwhy", "wf_f_reason", "wf_hint_reason")}</div><div class="acl-acts">${this.btn("askreq", "wf_send_request", "primary")}</div>`, "wf_requisition_rule") : "";
    const rq = E.reqs.find((r) => r.id === this.req);
    const hires = E.offers.filter((o) => o.hire).map((o) => { const e = E.person(o.hire!)!; const list = WFHK.checklists["joining"] ?? [];
      return [wfEsc(e.name), wfEsc(o.start), wfEsc(this.t("wf_steps_done", { done: list.filter((i) => e.joining.includes(i.id)).length, total: list.length })),
        this.acts(list.filter((i) => !e.joining.includes(i.id)).slice(0, 3).map((i) => this.btn(`join:${e.id}:${i.id}`, `wk_step_${i.id}`, "link")))]; });
    return `${this.top("hr_hiring", "wf_rule_hr_hiring")}${this.section("wf_requisitions", reqs.length ? this.table(["wf_col_requisition", "wf_col_by", "wf_f_reason", "wf_col_state", "of_col_action"], reqs) : this.none())}
      ${rq ? this.applicants(rq.id) : ""}${this.section("wf_joining", hires.length ? this.table(["wf_f_name", "wf_col_start", "wf_col_checklist", "of_col_action"], hires) : this.none(), "wk_checklist_rule")}${ask}`;
  }
  private applicants(req: string): string {
    const E = this.E, f = E.funnel(req);
    const rows = E.apps.filter((a) => a.req === req).map((a) => {
      const s = E.scores(a.id), o = E.offer(a.id), x: string[] = [];
      if (!a.end && a.stage !== "hired") {
        if (a.stage !== "offer") x.push(this.btn(`adv:${a.id}`, "wf_next_stage", "link"));
        if (a.stage === "interview") { x.push(this.btn(`iv:${a.id}`, "wf_add_me", "link")); if (a.interviewers.includes(this.who) && !a.conflicts.includes(this.who)) x.push(this.btn(`scoreopen:${a.id}`, "wf_score", "link"), this.btn(`conflict:${a.id}`, "wf_conflict", "link")); }
        if (a.stage === "offer" && !o) x.push(this.btn(`offeropen:${a.id}`, "wf_make_offer", "link"));
        if (o?.state === "made") x.push(o.by === this.who ? `<span class="of-why">${wfEsc(this.t("wf_why_own"))}</span>` : this.btn(`offerok:${a.id}`, "wf_approve_offer", "primary"));
        if (o?.state === "approved") x.push(this.btn(`accept:${a.id}`, "wf_accepted", "primary"));
        x.push(this.btn(`endopen:${a.id}`, "wf_reject", "link"));
      }
      return [`<strong>${wfEsc(a.purged ? this.t("wf_removed") : a.name)}</strong><br><span class="note">${wfEsc(a.source)}</span>`, wfEsc(this.t(`wf_st_${a.end ?? a.stage}`)) + (a.why ? `<br><span class="note">${wfEsc(a.why === "filled" ? this.t("wf_filled") : a.why)}</span>` : ""),
        wfEsc(a.stage === "interview" || a.stage === "offer" || a.stage === "hired" ? (s === null ? this.t("wf_sealed", { n: Object.keys(a.scores).length, of: a.interviewers.filter((w) => !a.conflicts.includes(w)).length }) : this.t("wf_average", { n: (s / 100).toFixed(2) })) : "—"),
        wfEsc(o ? `${this.c.money(o.amount)} · ${o.start} · ${this.t(`wf_of_${o.state}`)}` : "—"), this.acts(x)];
    });
    const id = this.open.split(":")[1] ?? "";
    const score = this.open.startsWith("scoreopen:") ? this.section("wf_score", `${this.field("wfScore", "sc", "wf_f_scores", "wf_hint_scores")}<div class="acl-acts">${this.btn(`score:${id}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div>`, "wf_score_rule") : "";
    const offer = this.open.startsWith("offeropen:") ? this.section("wf_make_offer", `<div class="acl-form">${this.field("wfOfAmt", "oamt", "wf_f_yearly_pay", "of_hint_price", "decimal")}${this.field("wfOfStart", "ostart", "wf_col_start", "of_hint_date")}</div><div class="acl-acts">${this.btn(`offer:${id}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div>`, "wf_offer_rule") : "";
    const end = this.open.startsWith("endopen:") ? this.section("wf_reject", `${this.field("wfEndWhy", "ewhy", "wf_f_reason", "wf_hint_reason")}<div class="acl-acts">${this.btn(`end:${id}:rejected`, "wf_reject", "primary")}${this.btn(`end:${id}:withdrawn`, "wf_withdrew", "link")}${this.btn("close", "crl_cancel")}</div>`) : "";
    const add = this.section("wf_add_applicant", `<div class="acl-form">${this.field("wfApName", "aname", "wf_f_name", "wf_hint_name")}${this.field("wfApSrc", "asrc", "wf_f_source", "wf_hint_source")}</div><div class="acl-acts">${this.btn(`apply:${req}`, "acl_save", "primary")}</div>`);
    const funnel = `<p class="note">${wfEsc([...WFV.recruiting.stages, ...WFV.recruiting.ends].map((s) => `${this.t(`wf_st_${s}`)} ${f[s] ?? 0}`).join(" · "))}</p>`;
    return this.section("wf_applicants", `${funnel}${rows.length ? this.table(["wf_f_name", "wf_col_stage", "wf_col_scores", "wf_col_offer", "of_col_action"], rows) : this.none()}${score}${offer}${end}${add}`, "wf_recruiting_rule");
  }

  // ---- review cycles (HCM-004) -----------------------------------------------------------------------------------------------
  private cyclesPage(): string {
    const E = this.E;
    const list = E.cycles.slice().reverse().map((c) => [`<strong>${wfEsc(c.name)}</strong>`, `<span dir="ltr">${wfEsc(c.from)} → ${wfEsc(c.to)}</span>`, wfEsc(this.t(`wf_ph_${c.phase}`)), wfEsc(String(c.people.filter((p) => E.inScope(this.who, p, c.from)).length)),
      wfEsc(String(Object.keys(c.mgr).filter((p) => E.inScope(this.who, p, c.from)).length)), this.acts([this.btn(`cyopen:${c.id}`, this.cy === c.id ? "wf_hide" : "acl_open_item", "link"), ...(c.phase !== "closed" ? [this.btn(`phase:${c.id}`, "wf_next_phase", "link")] : [])])]);
    const cy = E.cycle(this.cy);
    const form = this.section("wf_new_cycle", `<div class="acl-form">${this.field("wfCyName", "cyname", "wf_f_name", "wf_hint_cycle")}${this.field("wfCyFrom", "cyfrom", "wf_f_from", "of_hint_date")}${this.field("wfCyTo", "cyto", "wf_f_to", "of_hint_date")}</div><div class="acl-acts">${this.btn("cycle", "acl_save", "primary")}</div>`, "wf_cycle_rule");
    return `${this.top("hr_cycles", "wf_rule_hr_cycles")}${this.section("wf_cycles", list.length ? this.table(["wf_f_name", "wf_col_dates", "wf_col_phase", "wf_col_people", "wf_col_reviewed", "of_col_action"], list, [3, 4]) : this.none())}${cy ? this.cycleDetail(cy.id) : ""}${form}`;
  }
  private cycleDetail(id: string): string {
    const E = this.E, c = E.cycle(id)!, dist = E.distribution(id, this.who), ratings: [string, string][] = Array.from({ length: WFV.reviews.rating_max }, (_, i) => [String(i + 1), String(i + 1)]);
    const people = c.people.filter((p) => E.inScope(this.who, p, c.from)).slice(0, 40).map((p) => {
      const x: string[] = [], m = c.mgr[p], cal = c.calib[p];
      if (c.phase === "self" && p === this.who && c.self[p] === undefined) x.push(this.btn(`self:${p}`, "wf_rate", "link"));
      if (c.phase === "manager" && !m && E.placed(p)?.manager === this.who) x.push(this.btn(`mgr:${p}`, "wf_rate", "link"));
      if (c.phase === "calibration" && m && (this.who === "owner" || this.who.startsWith("hr")) && p !== this.who) x.push(this.btn(`calopen:${p}`, "wf_calibrate", "link"));
      if ((c.phase === "manager" || c.phase === "calibration") && !m && !c.excused[p] && (this.who === "owner" || this.who.startsWith("hr"))) x.push(this.btn(`excuse:${p}`, "wf_excuse", "link"));
      return [wfEsc(E.person(p)?.name ?? p), wfEsc(String((c.objectives[p] ?? []).length)), wfEsc(c.self[p] !== undefined ? String(c.self[p]) : "—"),
        wfEsc(m ? String(m.rating) : c.excused[p] ? this.t("wf_excused") : "—") + (cal ? `<br><span class="note">${wfEsc(this.t("wf_calibrated", { from: cal.from, to: cal.to, why: cal.reason }))}</span>` : ""), this.acts(x)];
    });
    const calp = this.open.startsWith("cal:") ? this.open.slice(4) : "";
    const cal = calp ? this.section("wf_calibrate", `<p>${wfEsc(E.person(calp)?.name ?? "")}</p><div class="acl-form">${this.select("wfCalRating", "calrating", "wf_f_rating", ratings)}${this.field("wfCalWhy", "calwhy", "wf_f_reason", "wf_hint_reason")}</div><div class="acl-acts">${this.btn(`docal:${calp}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div>`, "wf_calibrate_rule") : "";
    const rateBar = `${cal}<div class="acl-form">${this.select("wfRating", "rating", "wf_f_rating", ratings)}</div>`;
    return this.section("wf_cycle_people", `<p>${wfEsc(this.t("wf_distribution", { list: dist.map((n, i) => `${i + 1}: ${n}`).join(" · ") }))}</p><p class="note">${wfEsc(this.t("wf_no_curve"))}</p>${rateBar}
      ${this.table(["wf_f_name", "wf_col_objectives", "wf_col_self", "wf_col_manager_rating", "of_col_action"], people, [1, 2, 3])}`, "wf_reviews_rule");
  }

  // ---- skills and training (HCM-004) -----------------------------------------------------------------------------------------
  private skillsPage(): string {
    const E = this.E, day = this.asOf(), name = (id: string): string => E.person(id)?.name ?? id, course = (id: string): string => E.courses.find((x) => x.id === id)?.name ?? id;
    const gaps = E.gaps(this.who, day).map((g) => [wfEsc(name(g.person)), wfEsc(course(g.course)), wfEsc(g.lapsed ? this.t("wf_lapsed_on", { date: g.lapsed }) : this.t("wf_never_done"))]);
    const soon = E.expiring(this.who, day).map((x) => [wfEsc(name(x.person)), wfEsc(course(x.course)), wfEsc(x.until), wfEsc(this.t("wf_days_before", { n: x.stage }))]);
    const courses = E.courses.map((x) => [wfEsc(x.name), wfEsc(x.months ? this.t("wf_months", { n: x.months }) : this.t("wf_no_end")), wfEsc(String(E.positions.filter((p) => p.courses.includes(x.id)).length))]);
    const mine = new Set(this.scoped(day).map((p) => p.id));
    const levels = E.levels.filter((l) => mine.has(l.person)).map((l) => [wfEsc(name(l.person)), wfEsc(E.skills.find((s) => s.id === l.skill)?.name ?? l.skill), wfEsc(String(l.level)), wfEsc(this.whoName(l.by))]);
    const people = this.personOpts(), skills = E.skills.map((s) => [s.id, s.name] as [string, string]), cs = E.courses.map((x) => [x.id, x.name] as [string, string]);
    return `${this.top("hr_skills", "wf_rule_hr_skills", true)}${this.section("wf_gaps", gaps.length ? this.table(["wf_f_name", "wf_f_course", "wf_col_state"], gaps) : this.none(), "wf_gaps_rule")}
      ${this.section("wf_ending_soon", soon.length ? this.table(["wf_f_name", "wf_f_course", "wf_col_valid_until", "wf_col_reminder"], soon) : this.none())}
      ${this.section("wf_courses", `${courses.length ? this.table(["wf_f_course", "wf_col_lasts", "wf_col_required_by"], courses, [2]) : this.none()}<div class="acl-form">${this.field("wfCoId", "coid", "wf_f_code", "wf_hint_course_code")}${this.field("wfCoName", "coname", "wf_f_name", "wf_hint_course")}${this.field("wfCoMonths", "comonths", "wf_col_lasts", "wf_hint_months", "numeric")}</div><div class="acl-acts">${this.btn("course", "acl_save", "primary")}</div>`)}
      ${cs.length && people.length ? this.section("wf_record_completion", `<div class="acl-form">${this.select("wfDnPerson", "dnp", "wf_f_name", people)}${this.select("wfDnCourse", "dnc", "wf_f_course", cs)}${this.field("wfDnDay", "dnd", "wf_f_day", "of_hint_date")}</div><div class="acl-acts">${this.btn("done", "acl_save", "primary")}</div>`) : ""}
      ${this.section("wf_skills", `${levels.length ? this.table(["wf_f_name", "wf_f_skill", "wf_f_level", "wf_col_by"], levels, [2]) : this.none()}
        ${skills.length && people.length ? `<div class="acl-form">${this.select("wfLvlPerson", "slp", "wf_f_name", people)}${this.select("wfLvlSkill", "sls", "wf_f_skill", skills)}${this.select("wfLvlLevel", "sll", "wf_f_level", Array.from({ length: WFV.skills.levels }, (_, i) => [String(i + 1), String(i + 1)] as [string, string]))}</div><div class="acl-acts">${this.btn("level", "acl_save", "primary")}</div>` : ""}
        <div class="acl-form">${this.field("wfSkId", "skid", "wf_f_code", "wf_hint_skill_code")}${this.field("wfSkName", "skname", "wf_f_name", "wf_hint_skill")}</div><div class="acl-acts">${this.btn("skill", "wf_add_skill")}</div>`, "wf_skills_rule")}`;
  }

  // ---- sample -----------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const E = this.E, keep = this.day, y = +keep.slice(0, 4);
    this.day = `${y - 1}-12-01`;
    E.addUnit({ id: "CO", name: "Sample company", kind: "company", parent: null }, "owner");
    for (const c of ["DE", "IE"]) {
      E.addUnit({ id: c, name: this.t("wf_sample_division", { c }), kind: "division", parent: "CO" }, "owner");
      E.addUnit({ id: `${c}-T1`, name: this.t("wf_sample_team", { c }), kind: "team", parent: c, costCentre: `CC-${c}-1` }, "owner");
      E.addPosition({ id: `${c}-LEAD`, title: this.t("wf_sample_lead"), unit: c, reportsTo: null, budget: 15_000_000, currency: this.c.currency() }, "owner");
      E.addPosition({ id: `${c}-M1`, title: this.t("wf_sample_manager"), unit: `${c}-T1`, reportsTo: `${c}-LEAD`, budget: 9_000_000, currency: this.c.currency(), courses: ["SEC-101"] }, "owner");
      for (let k = 1; k <= 3; k++) E.addPosition({ id: `${c}-S${k}`, title: this.t("wf_sample_engineer"), unit: `${c}-T1`, reportsTo: `${c}-M1`, budget: 6_500_000, currency: this.c.currency() }, "owner");
    }
    this.sites.sample([["DE-T1", "Riverside", [-1_303_200, 36_848_600], null], ["IE-T1", "Northgate", [-1_283_600, 36_823_000], null]], "owner");
    const names: Record<string, string> = { "DE-LEAD": "Lena Fischer", "DE-M1": "Jonas Weber", "DE-S1": "Mia Schulz", "DE-S2": "Paul Wagner", "IE-LEAD": "Aoife Byrne", "IE-M1": "Cian Walsh", "IE-S1": "Niamh Kelly", "IE-S2": "Sean Murphy" };
    for (const [pos, name] of Object.entries(names)) E.hire({ ref: `E-${pos}`, name, kind: "permanent", day: `${y}-01-01`, position: pos, country: pos.slice(0, 2) }, "owner");
    E.setPolicy({ id: "POL-DE", country: "DE", week: ["mon", "tue", "wed", "thu", "fri"], holidays: [`${y}-10-03`, `${y}-12-25`, `${y}-12-26`], kinds: { annual: { perYear: 60, accrual: "upfront", carryCap: 20, waitingMonths: 0 }, sick: { perYear: 20, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
    E.setPolicy({ id: "POL-IE", country: "IE", week: ["mon", "tue", "wed", "thu", "fri"], holidays: [`${y}-03-17`, `${y}-12-25`], kinds: { annual: { perYear: 40, accrual: "monthly", carryCap: 10, waitingMonths: 3 }, sick: { perYear: 20, accrual: "upfront", carryCap: 0, waitingMonths: 0 } } }, "owner");
    E.addCourse({ id: "SEC-101", name: this.t("wf_sample_course"), months: 12 }, "owner");
    E.addSkill("TS", "TypeScript", "owner");
    this.day = `${y}-06-01`;
    const id = (ref: string): string => E.person(ref)!.id;
    const q = E.requestLeave({ person: id("E-DE-S1"), kind: "annual", from: `${y}-08-03`, to: `${y}-08-07` }, id("E-DE-S1")); if (q.id) E.decideLeave(q.id, true, id("E-DE-M1"));
    E.complete(id("E-IE-M1"), "SEC-101", `${y - 1}-11-01`, "owner");
    E.change({ person: id("E-DE-S2"), kind: "end", day: `${y}-06-30`, data: {} }, "hr-de"); E.decideChange(E.changes[E.changes.length - 1]!.id, true, "owner");
    this.day = keep;
    E.requestLeave({ person: id("E-IE-S1"), kind: "annual", from: this.plusDays(keep, 14), to: this.plusDays(keep, 15) }, id("E-IE-S1"));
    const rq = E.askRequisition("DE-S2", this.t("wf_sample_reason"), id("E-DE-M1")); if (rq.id) { E.decideRequisition(rq.id, true, "hr"); E.apply(rq.id, "Sample applicant A", this.t("wf_sample_source")); E.apply(rq.id, "Sample applicant B", this.t("wf_sample_source")); }
    E.addPosition({ id: "IE-S3", title: this.t("wf_sample_engineer"), unit: "IE-T1", reportsTo: "IE-M1", budget: 6_500_000, currency: this.c.currency() }, "owner");
    E.createCycle(this.t("wf_sample_cycle"), `${y}-01-01`, `${y}-12-31`, "hr");
    this.sampleOn = true;
  }
  private plusDays(day: string, n: number): string { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

  // ---- buttons and typing -----------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("wk:wf:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", who = this.who, E = this.E, f = this.f;
    this.day = this.c.today;
    if (k !== "grid") this.note = null;
    const map = this.sites.act(a, who); if (map) { this.note = map.note; return true; }
    if (k === "sample") { if (!E.units.length) this.loadSample(); }
    else if (k === "close") this.open = "";
    else if (k === "grid") { const g = this.gridById(v); if (g) { const n = g.act(parts.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; } }
    else if (k === "addunit") { const kind = (f["ukind"] ?? "company") as UnitKind; const r = E.addUnit({ id: (f["uid"] ?? "").trim(), name: f["uname"] ?? "", kind, parent: E.units.length ? f["uparent"] ?? E.units[0]!.id : null, costCentre: (f["ucc"] ?? "").trim() }, who); if (this.said(r, "wf_ok_saved")) for (const q of ["uid", "uname", "ucc"]) f[q] = ""; }
    else if (k === "savepos") {
      const g = this.grid("pg"), keep: typeof g.rows = []; let n = 0, why = "";
      for (const r of g.filled()) { const fte = (r["fte"] ?? "").trim() ? parseAmount((r["fte"] ?? "").trim(), 2) : WFV.org.fte_full_bp;
        const res = E.addPosition({ id: (r["id"] ?? "").trim(), title: r["title"] ?? "", unit: r["unit"] || E.units[0]?.id || "", reportsTo: r["reports"] || null, fte: fte ?? -1, budget: parseAmount((r["budget"] ?? "").trim(), 2) ?? -1, currency: E.positions[0]?.currency ?? this.c.currency() }, who);
        if (res.ok) n++; else { keep.push(r); why ||= res.why ?? "wf_why_state"; } }
      g.rows = keep; if (!keep.length) g.reset(1); this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
    }
    else if (k === "hold") this.said(E.holdPosition(v, x === "none" ? null : (x as "frozen"), who), "wf_ok_saved");
    else if (k === "hire") {
      const g = this.grid("hg"), keep: typeof g.rows = []; let n = 0, why = "";
      for (const r of g.filled()) { const day = (r["day"] ?? "").trim();
        const res = E.hire({ ref: (r["ref"] ?? "").trim(), name: r["name"] ?? "", kind: r["kind"] || "permanent", day, position: r["position"] || this.posOpts(true)[0]?.[0] || "", country: (r["country"] ?? "").trim().toUpperCase(), reason: day < this.day ? this.t("wf_late_entry") : "" }, who);
        if (res.ok) n++; else { keep.push(r); why ||= res.why ?? "wf_why_state"; } }
      g.rows = keep; if (!keep.length) g.reset(1); this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
    }
    else if (k === "change") {
      const fte = (f["cfte"] ?? "").trim() ? parseAmount((f["cfte"] ?? "").trim(), 2) ?? -1 : undefined, pos = f["cpos"] || undefined;
      const r = E.change({ person: f["cp"] ?? this.personOpts()[0]?.[0] ?? "", kind: (f["ck"] ?? "transfer") as ChangeKind, day: (f["cd"] ?? "").trim(), reason: f["cwhy"] ?? "", data: { ...(pos ? { position: pos } : {}), ...(fte !== undefined ? { fte } : {}) } }, who);
      if (this.said(r, "wf_ok_change")) for (const q of ["cd", "cfte", "cwhy"]) f[q] = "";
    }
    else if (k === "chyes") this.said(E.decideChange(v, true, who), "wf_ok_saved");
    else if (k === "chno") this.open = `refuse:${v}`;
    else if (k === "dono") { if (this.said(E.decideChange(v, false, who, f["nowhy"] ?? ""), "wf_ok_saved")) { this.open = ""; f["nowhy"] = ""; } }
    else if (k === "fix") this.open = `fix:${v}`;
    else if (k === "dofix") { const fte = (f["fixfte"] ?? "").trim() ? parseAmount((f["fixfte"] ?? "").trim(), 2) ?? -1 : undefined; const r = E.correct(v, { ...(fte !== undefined ? { fte } : {}), ...(f["fixpos"] ? { position: f["fixpos"] } : {}) }, f["fixwhy"] ?? "", who); if (this.said(r, E.changes.find((x) => x.id === r.id)?.state === "waiting" ? "wf_ok_requisition" : "wf_ok_corrected")) { this.open = ""; f["fixwhy"] = ""; f["fixfte"] = ""; } }
    else if (k === "policy") {
      const days = wfHalfOf(f["pdays"]), cap = wfHalfOf(f["pcap"]), wait = Number.parseInt((f["pwait"] ?? "0").trim() || "0", 10), country = (f["pc"] ?? "").trim().toUpperCase();
      const old = E.policies.find((p) => p.country === country);
      const r = days === null || cap === null || Number.isNaN(wait) ? { ok: false, why: "wf_why_number" } : E.setPolicy({ id: `POL-${country}`, country, week: old?.week ?? ["mon", "tue", "wed", "thu", "fri"], holidays: (f["phol"] ?? "").split(",").map((s) => s.trim()).filter(Boolean),
        kinds: { ...(old?.kinds ?? {}), annual: { ...(old?.kinds["annual"]?.longer ? { longer: old.kinds["annual"].longer } : {}), perYear: days, accrual: (f["pacc"] ?? "monthly") as Accrual, carryCap: cap, waitingMonths: wait } } }, who);
      if (this.said(r, "wf_ok_saved")) for (const q of ["pc", "pdays", "pcap", "pwait", "phol"]) f[q] = "";
    }
    else if (k === "longer" || k === "nolonger") {
      const pols = E.policies.filter((p) => p.kinds["annual"]), old = pols.find((p) => p.country === (k === "longer" ? f["lgc"] || pols[0]?.country : v)), a = old?.kinds["annual"], years = Number.parseInt((k === "longer" ? f["lgy"] ?? "" : x).trim() || "0", 10), days = k === "longer" ? wfHalfOf(f["lgd"]) : 0;
      const rest = (a?.longer ?? []).filter((q) => q.years !== years), list = k === "longer" ? [...rest, { years, perYear: days ?? -1 }].sort((p, q) => p.years - q.years) : rest;
      const r = !old || !a ? { ok: false, why: "wf_why_no_policy" } : E.setPolicy({ id: old.id, country: old.country, week: old.week, holidays: old.holidays, kinds: { ...old.kinds, annual: { perYear: a.perYear, accrual: a.accrual, carryCap: a.carryCap, waitingMonths: a.waitingMonths, ...(list.length ? { longer: list } : {}) } } }, who);
      if (this.said(r, "wf_ok_saved")) { f["lgy"] = ""; f["lgd"] = ""; }
    }
    else if (k === "askleave") { const r = E.requestLeave({ person: f["lp"] ?? this.personOpts()[0]?.[0] ?? "", kind: f["lk"] ?? "annual", from: (f["lfrom"] ?? "").trim(), to: (f["lto"] ?? "").trim(), halfStart: f["lhs"] === "yes", halfEnd: f["lhe"] === "yes" }, who); if (this.said(r, "wf_ok_leave", { n: r.value ?? 0 })) { f["lfrom"] = ""; f["lto"] = ""; } }
    else if (k === "lvyes") this.said(E.decideLeave(v, true, who), "wf_ok_saved");
    else if (k === "lvno") this.open = `lvno:${v}`;
    else if (k === "dolvno") { if (this.said(E.decideLeave(v, false, who, f["lwhy"] ?? ""), "wf_ok_saved")) { this.open = ""; f["lwhy"] = ""; } }
    else if (k === "lvcancel") this.said(E.cancelLeave(v, who), "wf_ok_cancelled");
    else if (k === "askreq") { const r = E.askRequisition(f["rpos"] ?? this.posOpts(true)[0]?.[0] ?? "", f["rwhy"] ?? "", who); if (this.said(r, "wf_ok_requisition")) f["rwhy"] = ""; }
    else if (k === "rqyes" || k === "rqno") this.said(E.decideRequisition(v, k === "rqyes", who), "wf_ok_saved");
    else if (k === "rqopen") { this.req = this.req === v ? "" : v; this.open = ""; }
    else if (k === "apply") { if (this.said(E.apply(v, f["aname"] ?? "", f["asrc"] ?? ""), "wf_ok_saved")) { f["aname"] = ""; f["asrc"] = ""; } }
    else if (k === "adv") this.said(E.advance(v, who), "wf_ok_saved");
    else if (k === "iv") this.said(E.addInterviewer(v, who), "wf_ok_saved");
    else if (k === "conflict") this.said(E.declareConflict(v, who), "wf_ok_saved");
    else if (k === "scoreopen" || k === "offeropen" || k === "endopen") this.open = `${k}:${v}`;
    else if (k === "score") { const s = (f["sc"] ?? "").split(/[\s,;]+/).filter(Boolean).map((n) => Number.parseInt(n, 10)); if (this.said(E.score(v, who, s), "wf_ok_saved")) { f["sc"] = ""; this.open = ""; } }
    else if (k === "offer") { const amt = parseAmount((f["oamt"] ?? "").trim(), 2) ?? -1; if (this.said(E.makeOffer(v, amt, (f["ostart"] ?? "").trim(), who), "wf_ok_saved")) { f["oamt"] = ""; f["ostart"] = ""; this.open = ""; } }
    else if (k === "offerok") this.said(E.approveOffer(v, who), "wf_ok_saved");
    else if (k === "accept") this.said(E.acceptOffer(v, { kind: "permanent", country: this.countryOf(E.reqs.find((q) => q.id === E.app(v)?.req)?.position ?? "") }, who), "wf_ok_hired");
    else if (k === "end") { if (this.said(E.endApplicant(v, x as "rejected" | "withdrawn", f["ewhy"] ?? ""), "wf_ok_saved")) { f["ewhy"] = ""; this.open = ""; } }
    else if (k === "join") this.said(E.joiningStep(v, x, who), "wf_ok_saved");
    else if (k === "cycle") { const r = E.createCycle(f["cyname"] ?? "", (f["cyfrom"] ?? "").trim(), (f["cyto"] ?? "").trim(), who); if (this.said(r, "wf_ok_cycle", { n: r.value ?? 0 })) { this.cy = r.id!; for (const q of ["cyname", "cyfrom", "cyto"]) f[q] = ""; } }
    else if (k === "cyopen") { this.cy = this.cy === v ? "" : v; this.open = ""; }
    else if (k === "phase") { const r = E.nextPhase(v, who); this.said(r, "wf_ok_saved"); }
    else if (k === "self" || k === "mgr" || k === "excuse" || k === "calopen" || k === "docal") {
      const cy = this.cy, rating = Number.parseInt(f["rating"] ?? "1", 10);
      if (k === "self") this.said(E.selfReview(cy, v, rating, who), "wf_ok_saved");
      else if (k === "mgr") this.said(E.managerReview(cy, v, rating, who), "wf_ok_saved");
      else if (k === "excuse") this.said(E.excuse(cy, v, this.t("wf_excuse_reason"), who), "wf_ok_saved");
      else if (k === "calopen") this.open = `cal:${v}`;
      else if (this.said(E.calibrate(cy, v, Number.parseInt(f["calrating"] ?? "1", 10), f["calwhy"] ?? "", who), "wf_ok_saved")) { this.open = ""; f["calwhy"] = ""; }
    }
    else if (k === "course") { const m = (f["comonths"] ?? "").trim(); if (this.said(E.addCourse({ id: (f["coid"] ?? "").trim(), name: f["coname"] ?? "", months: m ? Number.parseInt(m, 10) : null }, who), "wf_ok_saved")) for (const q of ["coid", "coname", "comonths"]) f[q] = ""; }
    else if (k === "done") { if (this.said(E.complete(f["dnp"] ?? this.personOpts()[0]?.[0] ?? "", f["dnc"] ?? E.courses[0]?.id ?? "", (f["dnd"] ?? "").trim(), who), "wf_ok_saved")) f["dnd"] = ""; }
    else if (k === "skill") { if (this.said(E.addSkill((f["skid"] ?? "").trim(), f["skname"] ?? "", who), "wf_ok_saved")) { f["skid"] = ""; f["skname"] = ""; } }
    else if (k === "level") this.said(E.setLevel(f["slp"] ?? this.personOpts()[0]?.[0] ?? "", f["sls"] ?? E.skills[0]?.id ?? "", Number.parseInt(f["sll"] ?? "1", 10), who), "wf_ok_saved");
    return true;
  }
  /** A position's country: where the person it reports to works, else where anyone in its unit works, else the first policy's. */
  private countryOf(position: string): string {
    const E = this.E, p = E.position(position), all = [...E.placedOn(this.day).values()];
    return all.find((x) => x.position === p?.reportsTo)?.country ?? all.find((x) => x.unit === p?.unit)?.country ?? E.policies[0]?.country ?? "";
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("wk:wf:")) return false; if (this.sites.input(key, value)) return true;
    const rest = key.slice(6);
    if (rest === "who") { if (WF_SAMPLE_USERS.includes(value) || this.E.person(value)) this.who = value; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) this.gridById(rest.split(":")[1] ?? "")?.input(rest.slice(5), value);
    return true;
  }
}
