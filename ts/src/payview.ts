/** LynkHR's time and pay on screen (enterprise step 5b; catalog/payroll.v1.json; Johnny's ERP-07): pay records from a day with a
 *  second person, allowances and benefits; projects, shifts with rest time and timesheets approved by the manager; payroll runs
 *  worked out by the country payroll engine (the sandbox labelled Sample), approved by a second person, sent to LynkAcc as one
 *  journal, paid on the payment partner's confirmation, with payslips, leavers held until their checklist is ready and the control
 *  check of LynkAcc's payroll accounts. Pages are drawn only here from LynkHR's pay engine (ts/src/paylive.ts) on LynkHR's
 *  working records (ts/src/workforcelive.ts, shared with ts/src/workforceview.ts, whose Working as and sample they use). Pay is
 *  shown only to the person, HR and the owner. Words live in web/work (prefix py_). The host binds data-act (wk:py:...) and data-in
 *  (wk:py:...). */
import { LivePay } from "./paylive.js";
import type { PayRun, Payslip, TimeLine, Suggested, WorkTime, WorkTimeField } from "./paylive.js";
import type { WorkforceView } from "./workforceview.js";
import type { LiveBooks } from "./acclive.js";
import { HR } from "./hr.generated.js";
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml } from "./outputs.js";
import type { DocCell, OutputKind } from "./outputs.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** The decimals of a currency; a code nobody knows keeps two. */
const curDigits = (cur: string): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** An amount in the business's own currency as everywhere else, or in another one with its code and that currency's decimals. */
export function moneyIn(own: (minor: number) => string, n: number, cur: string, ownCur: string): string {
  if (!cur || cur === ownCur) return own(n);
  const d = curDigits(cur);
  const per = 10 ** d, a = Math.abs(n), f = String(a % per).padStart(d, "0"); return `${n < 0 ? "-" : ""}${cur} ${Math.floor(a / per)}${d ? `.${f}` : ""}`;
}
export interface PayCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; wf: WorkforceView; books?: () => LiveBooks }
export const PAY_PAGES = ["hr_comp", "hr_time", "hr_payroll"] as const;
const pyEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pyClock = (m: number): string => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const pyHours = (m: number): string => { const h = Math.floor(m / 60), r = m % 60; return r ? `${h}:${String(r).padStart(2, "0")}` : String(h); };
/** "09:30" as minutes after midnight; null for anything else. */
const pyTime = (s: string | undefined): number | null => { const m = /^(\d{1,2}):(\d{2})$/.exec((s ?? "").trim()); if (!m) return null; const h = +m[1]!, mi = +m[2]!; return h < 24 && mi < 60 ? h * 60 + mi : null; };
/** Hours typed as 7.5 or 7:30, as whole minutes; null when they are not whole minutes. */
const pyMinutes = (s: string | undefined): number | null => {
  const v = (s ?? "").trim(), hm = /^(\d+):(\d{2})$/.exec(v); if (hm) return +hm[2]! < 60 ? +hm[1]! * 60 + +hm[2]! : null;
  const h = parseAmount(v, 2); return h === null || (h * 60) % 100 ? null : (h * 60) / 100;
};
/** "08-12:2, 12-14:3" as the people needed in each of the 24 hours; null when it cannot be read. */
export function pyNeeds(s: string): number[] | null {
  const need = new Array<number>(24).fill(0), parts = s.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return null;
  for (const part of parts) {
    const m = /^(\d{1,2})-(\d{1,2}):(\d{1,3})$/.exec(part); if (!m) return null;
    const a = +m[1]!, b = +m[2]!, n = +m[3]!; if (a >= b || b > 24) return null;
    for (let h = a; h < b; h++) need[h] = n;
  }
  return need;
}
/** A whole number of minutes typed (empty means 0); null for anything else. */
const pyWhole = (s: string | undefined): number | null => { const v = (s ?? "").trim(); return v === "" ? 0 : /^\d{1,5}$/.test(v) ? +v : null; };
const PY_WT: readonly WorkTimeField[] = ["daily_max_minutes", "weekly_max_minutes", "break_after_minutes", "break_minutes"];
const PY_HR = HR as unknown as { checklists: Record<string, { id: string; must: boolean }[]> };

export class PayView {
  note: { ok: boolean; text: string } | null = null; open = ""; run = ""; f: Record<string, string> = {}; sampleOn = false;
  /** The last suggested roster, kept until it is planned or a new one is asked for (never saved). */
  suggestion: { day: string; list: Suggested[]; unmet: number[] } | null = null;
  tg = new DataGrid("pyt", [], 0);
  readonly P: LivePay;
  constructor(private c: PayCtx) { this.P = new LivePay(c.wf.E); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get who(): string { return this.c.wf.who; }
  private get day(): string { return this.c.today; }
  private role(id: string): string { return this.c.wf.E.user(id)?.role ?? "staff"; }
  private seesPay(person?: string): boolean { const r = this.role(this.who); return r === "owner" || r === "hr" || person === this.who; }
  private money(n: number, cur = ""): string { return moneyIn(this.c.money, n, cur, this.c.wf.currency()); }
  private m(n: number, cur = ""): string { return pyEsc(this.money(n, cur)); }
  private name(id: string): string { return this.c.wf.E.person(id)?.name ?? id; }

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private top(page: string, rule: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = this.c.wf.E.users.map((u) => u.id), opts = [...who, ...this.c.wf.E.staff.filter((e) => this.c.wf.E.placed(e.id, this.day)).slice(0, 12).map((e) => e.id)];
    const label = (id: string): string => id === "owner" ? this.t("wf_u_owner") : id === "hr" ? this.t("wf_u_hr") : id === "hr-de" ? this.t("wf_u_hr_de") : this.name(id);
    return `<h1>${pyEsc(this.t(`wk_page_${page}`))}</h1>${this.c.wf.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${pyEsc(this.t("wf_sample_on"))}</span></p>` : ""}
      <div class="acl-form"><label class="of-field" for="pyWho"><span>${pyEsc(this.t("wf_working_as"))}</span><select id="pyWho" data-in="wk:wf:who">${opts.map((id) => `<option value="${pyEsc(id)}"${id === this.who ? " selected" : ""}>${pyEsc(label(id))}</option>`).join("")}</select></label></div>${n}<p class="note">${pyEsc(this.t(rule))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:py:${pyEsc(act)}">${pyEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${pyEsc(this.t(label))}</span><input id="${id}" data-in="wk:py:f:${key}" inputmode="${mode}" autocomplete="off" value="${pyEsc(this.f[key] ?? "")}" placeholder="${pyEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${pyEsc(this.t(label))}</span><select id="${id}" data-in="wk:py:f:${key}">${opts.map(([a, b]) => `<option value="${pyEsc(a)}"${a === v ? " selected" : ""}>${pyEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${pyEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${pyEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private why(word: string): string { return `<span class="of-why">${pyEsc(this.t(word))}</span>`; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${pyEsc(this.t(title))}</h2>${rule ? `<p class="note">${pyEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${pyEsc(this.t("wf_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
  private people(): [string, string][] { return this.c.wf.E.scope(this.who, this.day).map((p) => [p.id, p.name] as [string, string]); }
  private empty(page: string, rule: string): string {
    return `${this.top(page, rule)}<div class="of-empty"><p>${pyEsc(this.t("py_empty"))}</p><p class="note">${pyEsc(this.t("py_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  private grid(): DataGrid {
    const cols: GridCol[] = [{ key: "day", label: "wf_f_day", kind: "date", hint: "of_hint_date" }, { key: "hours", label: "py_f_hours", kind: "amount", hint: "py_hint_hours" },
      { key: "project", label: "py_f_project", kind: "choice", options: [["", this.t("py_no_project")], ...this.P.projects.map((p) => [p.code, `${p.code} · ${p.name}`] as [string, string])] }];
    const g = new DataGrid("pyt", cols, 0); g.rows = this.tg.rows.length ? this.tg.rows : [{ day: "", hours: "", project: "" }]; this.tg = g; return g;
  }

  draw(page: string): string {
    if (!this.c.wf.E.units.length || !this.P.records.length) return this.empty(page, `py_rule_${page}`);
    switch (page) {
      case "hr_comp": return this.compPage();
      case "hr_time": return this.timePage();
      case "hr_payroll": return this.payrollPage();
      default: return "";
    }
  }

  // ---- pay and benefits (HCM-005) --------------------------------------------------------------------------------------------
  private compPage(): string {
    const P = this.P, people = this.people(), mine = new Set(people.map(([id]) => id));
    const recs = P.records.filter((r) => mine.has(r.person) && this.seesPay(r.person)).slice().reverse().map((r) => [pyEsc(this.name(r.person)), pyEsc(r.from), this.m(r.yearly, r.currency), pyEsc(r.currency),
      pyEsc(this.t(`py_rs_${r.state}`)) + (r.refusal ?? r.reason ? `<br><span class="note">${pyEsc(r.refusal ?? r.reason)}</span>` : ""),
      this.acts(r.state === "waiting" ? (r.by === this.who || r.person === this.who ? [this.why("wf_why_own")] : [this.btn(`payyes:${r.id}`, "wf_approve", "primary"), this.btn(`payno:${r.id}`, "wf_refuse", "link")]) : [])]);
    const extras = P.extras.filter((x) => mine.has(x.person) && this.seesPay(x.person)).map((x) => [pyEsc(this.name(x.person)), pyEsc(this.t(`py_x_${x.kind}`)), pyEsc(x.name), this.m(x.monthly, this.P.currencyOn(x.person, x.from)), `<span dir="ltr">${pyEsc(x.from)}${x.to ? ` → ${pyEsc(x.to)}` : ""}</span>`, this.acts(this.seesPay() && x.person !== this.who && !x.to ? [this.btn(`endx:${x.id}`, "ag_stop", "link")] : [])]);
    const hidden = this.seesPay() ? "" : `<p class="note">${pyEsc(this.t("py_pay_hidden"))}</p>`;
    const form = this.seesPay() ? this.section("py_set_pay", `<div class="acl-form">${this.select("pyPayP", "pp", "wf_f_name", people)}${this.field("pyPayFrom", "pfrom", "wf_f_day", "of_hint_date")}${this.field("pyPayAmt", "pamt", "py_f_yearly", "of_hint_price", "decimal")}${this.field("pyPayCur", "pcur", "py_f_currency", "py_hint_currency")}${this.field("pyPayWhy", "pwhy", "wf_f_reason", "wf_hint_reason")}</div><div class="acl-acts">${this.btn("setpay", "acl_save", "primary")}</div>`, "py_pay_rule")
      + this.section("py_add_extra", `<div class="acl-form">${this.select("pyXP", "xp", "wf_f_name", people)}${this.select("pyXK", "xk", "wf_f_kind", [["allowance", this.t("py_x_allowance")], ["benefit", this.t("py_x_benefit")]])}${this.field("pyXN", "xn", "py_f_what", "py_hint_extra")}${this.field("pyXM", "xm", "py_f_monthly", "of_hint_price", "decimal")}${this.field("pyXF", "xf", "wf_f_day", "of_hint_date")}</div><div class="acl-acts">${this.btn("extra", "acl_save", "primary")}</div>`, "py_extra_rule") : "";
    return `${this.top("hr_comp", "py_rule_hr_comp")}${hidden}${this.section("py_records", recs.length ? this.table(["wf_f_name", "wf_f_day", "py_f_yearly", "py_f_currency", "wf_col_state", "of_col_action"], recs, [2]) : this.none())}
      ${this.open.startsWith("payno:") ? this.section("wf_refuse", `${this.field("pyNoWhy", "nowhy", "wf_f_reason", "wf_hint_reason")}<div class="acl-acts">${this.btn(`dopayno:${this.open.slice(6)}`, "wf_refuse", "primary")}${this.btn("close", "crl_cancel")}</div>`) : ""}
      ${this.section("py_extras", extras.length ? this.table(["wf_f_name", "wf_f_kind", "py_f_what", "py_f_monthly", "wf_f_day", "of_col_action"], extras, [3]) : this.none())}${this.open.startsWith("endx:") ? this.section("ag_stop", `<p>${pyEsc(P.extras.find((x) => x.id === this.open.slice(5))?.name ?? "")}</p><label class="of-field" for="pyEndX"><span>${pyEsc(this.t("wf_f_to"))}</span><input id="pyEndX" type="date" placeholder="${pyEsc(this.t("of_hint_date"))}" data-in="wk:py:f:xto" value="${pyEsc(this.f["xto"] ?? "")}"></label><div class="acl-acts">${this.btn(`doendx:${this.open.slice(5)}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div>`) : ""}${form}`;
  }

  // ---- shifts and timesheets (HCM-003) ---------------------------------------------------------------------------------------
  private timePage(): string {
    const P = this.P, mine = new Set(this.people().map(([id]) => id));
    const projects = P.projects.map((p) => [pyEsc(p.code), pyEsc(p.name), pyEsc(pyHours(P.projectCosts().find((x) => x.project === p.code)?.minutes ?? 0)), this.seesPay() ? this.m(P.projectCosts().find((x) => x.project === p.code)?.cost ?? 0) : this.why("py_pay_hidden_short")]);
    const shifts = P.shifts.filter((s) => mine.has(s.person)).slice(-30).reverse().map((s) => [pyEsc(this.name(s.person)), pyEsc(s.day), `<span dir="ltr">${pyEsc(pyClock(s.start))} → ${pyEsc(pyClock(s.end))}</span>`, s.shortRest ? this.why("py_short_rest") : "—"]);
    const sheets = P.sheets.filter((s) => mine.has(s.person)).slice().reverse().map((s) => {
      const total = s.lines.reduce((a, l) => a + l.minutes, 0), onP = s.lines.filter((l) => l.project).reduce((a, l) => a + l.minutes, 0);
      const a = s.state === "submitted" ? (s.person === this.who ? [this.why("wf_why_own")] : [this.btn(`tsyes:${s.id}`, "wf_approve", "primary"), this.btn(`tsno:${s.id}`, "py_return", "link")]) : [];
      return [pyEsc(this.name(s.person)), pyEsc(s.week), pyEsc(pyHours(total)), pyEsc(pyHours(onP)), pyEsc(this.t(`py_ts_${s.state}`)) + (s.why ? `<br><span class="note">${pyEsc(s.why)}</span>` : ""), this.acts(a)];
    });
    const yes: [string, string][] = [["no", this.t("wf_no")], ["yes", this.t("wf_yes")]];
    return `${this.top("hr_time", "py_rule_hr_time")}
      ${this.section("py_timesheets", sheets.length ? this.table(["wf_f_name", "py_f_week", "py_col_hours", "py_col_on_projects", "wf_col_state", "of_col_action"], sheets, [2, 3]) : this.none(), "py_ts_rule")}
      ${this.open.startsWith("tsno:") ? this.section("py_return", `${this.field("pyTsWhy", "tswhy", "wf_f_reason", "wf_hint_reason")}<div class="acl-acts">${this.btn(`dotsno:${this.open.slice(5)}`, "py_return", "primary")}${this.btn("close", "crl_cancel")}</div>`) : ""}
      ${this.section("py_send_timesheet", `<div class="acl-form">${this.select("pyTsP", "tsp", "wf_f_name", this.people())}${this.field("pyTsW", "tsw", "py_f_week", "py_hint_week")}</div>${this.grid().html(this.c.t, pyEsc, "wk:py:grid")}<div class="acl-acts">${this.btn("sheet", "wf_send_request", "primary")}</div>`, "py_week_rule")}
      ${this.section("py_shifts", shifts.length ? this.table(["wf_f_name", "wf_f_day", "py_col_times", "py_col_rest"], shifts) : this.none(), "py_shift_rule")}
      ${this.section("py_plan_shift", `<div class="acl-form">${this.select("pyShP", "shp", "wf_f_name", this.people())}${this.field("pyShD", "shd", "wf_f_day", "of_hint_date")}${this.field("pyShS", "shs", "py_f_start", "py_hint_start")}${this.field("pyShE", "she", "py_f_end", "py_hint_end")}${this.field("pyShB", "shb", "py_f_break", "py_hint_break", "numeric")}${this.select("pyShA", "sha", "py_f_agreed", yes)}</div><div class="acl-acts">${this.btn("shift", "acl_save", "primary")}</div>`)}
      ${this.openShiftsHtml()}${this.swapsHtml()}${this.suggestHtml()}${this.timeRulesHtml()}
      ${this.section("py_projects", `${projects.length ? this.table(["wf_f_code", "wf_f_name", "py_col_hours", "py_col_cost"], projects, [2, 3]) : this.none()}<div class="acl-form">${this.field("pyPjC", "pjc", "wf_f_code", "py_hint_project_code")}${this.field("pyPjN", "pjn", "wf_f_name", "py_hint_project")}</div><div class="acl-acts">${this.btn("project", "py_add_project")}</div>`)}`;
  }

  // ---- open shifts, swaps, suggested rosters and working-time rules (LynkAttend's leader gaps) --------------------------------
  private times(o: { start: number; end: number; breakMinutes: number }): string {
    return `<span dir="ltr">${pyEsc(pyClock(o.start))} → ${pyEsc(pyClock(o.end))}</span>${o.breakMinutes ? `<br><span class="note">${pyEsc(this.t("py_break_of", { n: o.breakMinutes }))}</span>` : ""}`;
  }
  private openShiftsHtml(): string {
    const P = this.P, who = this.who;
    const rows = P.openShifts.filter((o) => o.state !== "withdrawn").slice(-20).reverse().map((o) => {
      const a: string[] = [];
      if (o.state === "open" && this.c.wf.E.placed(who, o.day)) a.push(this.btn(`claim:${o.id}`, "py_claim", "primary"));
      if (o.state === "claimed") a.push(o.claimant === who ? this.why("wf_why_own") : this.btn(`claimyes:${o.id}`, "wf_approve", "primary"), ...(o.claimant === who ? [] : [this.btn(`claimno:${o.id}`, "wf_refuse", "link")]));
      if ((o.state === "open" || o.state === "claimed") && o.by === who) a.push(this.btn(`unpost:${o.id}`, "py_withdraw", "link"));
      return [pyEsc(o.day), this.times(o), pyEsc(this.t(o.state === "open" ? "wf_pos_open" : o.state === "withdrawn" ? "wf_st_withdrawn" : `py_os_${o.state}`)) + (o.claimant ? `<br><span class="note">${pyEsc(this.name(o.claimant))}</span>` : ""), this.acts(a)];
    });
    const form = `<div class="acl-form">${this.field("pyOsD", "osd", "wf_f_day", "of_hint_date")}${this.field("pyOsS", "oss", "py_f_start", "py_hint_start")}${this.field("pyOsE", "ose", "py_f_end", "py_hint_end")}${this.field("pyOsB", "osb", "py_f_break", "py_hint_break", "numeric")}</div><div class="acl-acts">${this.btn("postopen", "py_post_open")}</div>`;
    return this.section("py_open_shifts", `${rows.length ? this.table(["wf_f_day", "py_col_times", "wf_col_state", "of_col_action"], rows) : this.none()}${form}`, "py_open_rule");
  }
  private swapsHtml(): string {
    const P = this.P, who = this.who, mine = P.shifts.filter((x) => x.person === who && x.day >= this.day);
    const rows = P.swaps.slice(-20).reverse().map((w) => {
      const s = P.shifts.find((x) => x.id === w.shift), a: string[] = [];
      if (w.state === "asked" && w.to === who) a.push(this.btn(`swapyes:${w.id}`, "wk_accept", "primary"), this.btn(`swapno:${w.id}`, "wf_refuse", "link"));
      if (w.state === "accepted" && w.from !== who && w.to !== who) a.push(this.btn(`swapok:${w.id}`, "wf_approve", "primary"), this.btn(`swapnot:${w.id}`, "wf_refuse", "link"));
      if ((w.state === "asked" || w.state === "accepted") && w.from === who) a.push(this.btn(`swapback:${w.id}`, "py_withdraw", "link"));
      return [s ? `${pyEsc(s.day)}<br>${this.times(s)}` : "—", pyEsc(this.name(w.from)), pyEsc(this.name(w.to)), pyEsc(this.t(w.state === "withdrawn" ? "wf_st_withdrawn" : `py_sw_${w.state}`)) + (w.why ? `<br><span class="note">${pyEsc(w.why)}</span>` : ""), this.acts(a)];
    });
    const others = this.c.wf.E.staff.filter((e) => e.id !== who && this.c.wf.E.placed(e.id, this.day)).slice(0, 40).map((e) => [e.id, e.name] as [string, string]);
    const form = mine.length && others.length ? `<div class="acl-form">${this.select("pySwS", "sws", "py_f_shift", mine.map((x) => [x.id, `${x.day} ${pyClock(x.start)}–${pyClock(x.end)}`] as [string, string]))}${this.select("pySwT", "swt", "py_f_to", others)}</div><div class="acl-acts">${this.btn("swap", "py_offer_shift")}</div>` : `<p class="note">${pyEsc(this.t("py_no_own_shifts"))}</p>`;
    const refuse = this.open.startsWith("swapnot:") ? `${this.field("pySwWhy", "swwhy", "wf_f_reason", "wf_hint_reason")}<div class="acl-acts">${this.btn(`doswapnot:${this.open.slice(8)}`, "wf_refuse", "primary")}${this.btn("close", "crl_cancel")}</div>` : "";
    return this.section("py_swaps", `${rows.length ? this.table(["py_f_shift", "py_col_from", "py_f_to", "wf_col_state", "of_col_action"], rows) : this.none()}${refuse}${form}`, "py_swap_rule");
  }
  private suggestHtml(): string {
    const sg = this.suggestion;
    const list = sg ? (sg.list.length ? this.table(["wf_f_name", "wf_f_day", "py_col_times", "py_col_why"], sg.list.map((x) => [pyEsc(this.name(x.person)), pyEsc(x.day), this.times(x), pyEsc(this.t(x.why))])) : this.none()) : "";
    const unmet = sg?.unmet.length ? alertNoteHtml(this.t, { word: "please_check", text: this.t("py_unmet", { hours: sg.unmet.map((h) => `${String(h).padStart(2, "0")}:00`).join(", ") }), how: this.t("py_unmet_fix") }) : "";
    const out = sg ? `<h3>${pyEsc(this.t("py_suggestions"))}</h3>${noticeHtml(this.t, { level: "info", text: this.t("py_suggestion_label") })}${list}${unmet}${sg.list.length ? `<div class="acl-acts">${this.btn("plansg", "py_plan_these", "primary")}${this.btn("dropsg", "crl_cancel")}</div>` : ""}` : "";
    return this.section("py_suggest", `<div class="acl-form">${this.field("pySgD", "sgd", "wf_f_day", "of_hint_date")}${this.field("pySgN", "sgn", "py_f_needs", "py_hint_needs")}</div><div class="acl-acts">${this.btn("suggest", "py_do_suggest")}</div>${out}`, "py_suggest_rule");
  }
  private timeRulesHtml(): string {
    const P = this.P, countries = [...new Set(this.people().map(([id]) => this.c.wf.E.placed(id, this.day)?.country ?? "").filter(Boolean))].sort();
    const lim = (v: number | null): string => (v === null ? pyEsc(this.t("py_not_set")) : `<span dir="ltr">${pyEsc(pyHours(v))}</span>`);
    const rows = countries.flatMap((c) => { const { rules, from } = P.timeRules(c), org = P.orgTime[c], pack = P.countryTime[c];
      return PY_WT.map((f) => [pyEsc(c), pyEsc(this.t(`py_wt_${f}`)), lim(org?.[f] ?? null), pack?.confirmed ? lim(pack[f]) : pyEsc(this.t("py_unconfirmed")), `${lim(rules[f])}${from[f] !== "none" ? `<br><span class="note">${pyEsc(this.t(`py_from_${from[f]}`))}</span>` : ""}`]); });
    const boss = this.role(this.who) === "owner" || this.role(this.who) === "hr";
    const form = boss ? `<div class="acl-form">${this.field("pyWtC", "wtc", "wf_f_country", "wf_hint_country")}${PY_WT.map((f) => this.field(`pyWt${f.slice(0, 5)}`, `wt_${f}`, `py_wt_${f}`, "po_hint_minutes", "numeric")).join("")}</div><div class="acl-acts">${this.btn("timerules", "acl_save", "primary")}</div>` : "";
    return this.section("py_time_rules", `${rows.length ? this.table(["wf_f_country", "py_col_rule", "py_col_org", "py_col_country", "py_col_applies"], rows) : this.none()}${form}`, "py_time_rules_rule");
  }

  // ---- payroll runs (HCM-005, PAY-001) ---------------------------------------------------------------------------------------
  private payrollPage(): string {
    const P = this.P, boss = this.role(this.who) === "owner" || this.role(this.who) === "hr";
    const engine = P.engine.sample ? noticeHtml(this.t, { level: "info", text: this.t("py_engine_sample") }) : `<p class="note">${pyEsc(this.t("py_engine_real", { name: P.engine.name, version: P.engine.version }))}</p>`;
    if (!boss) {
      const mineRuns = P.runs.filter((r) => r.slips.some((s) => s.person === this.who));
      return `${this.top("hr_payroll", "py_rule_hr_payroll")}${engine}${this.section("py_my_payslips", mineRuns.length ? mineRuns.map((r) => this.slipHtml(r, P.payslip(r.id, this.who, this.who)!)).join("") : this.none(), "py_self_rule")}`;
    }
    const runs = P.runs.slice().reverse().map((r) => [`<strong>${pyEsc(r.id)}</strong><br><span class="note">${pyEsc(r.period)}${r.engine?.sample ? ` · ${pyEsc(this.t("py_sample_run"))}` : ""}</span>`, pyEsc(this.t(`py_st_${r.state}`)),
      pyEsc(String(r.slips.length)), this.m(r.total.gross, r.currency), this.m(r.total.net, r.currency), this.acts(this.runActs(r))]);
    const cur = P.run(this.run);
    const calc = this.section("py_calculate", `<div class="acl-form">${this.field("pyPer", "per", "py_f_period", "py_hint_period")}</div><div class="acl-acts">${this.btn("calc", "py_do_calculate", "primary")}</div>`, "py_run_rule");
    return `${this.top("hr_payroll", "py_rule_hr_payroll")}${engine}${this.section("py_runs", runs.length ? this.table(["py_col_run", "wf_col_state", "wf_col_people", "py_col_gross", "py_col_net", "of_col_action"], runs, [2, 3, 4]) : this.none())}
      ${cur ? this.runDetail(cur) : ""}${this.owedBackHtml()}${calc}${this.c.books ? this.reconcileHtml() : ""}`;
  }
  private runActs(r: PayRun): string[] {
    const a = [this.btn(`runopen:${r.id}`, this.run === r.id ? "wf_hide" : "acl_open_item", "link")];
    if (r.state === "calculated") a.push(r.by === this.who ? this.why("wf_why_own") : this.btn(`approve:${r.id}`, "wf_approve", "primary"));
    if (r.state === "approved") a.push(this.c.books ? this.btn(`post:${r.id}`, "py_post", "primary") : this.why("py_no_books"));
    if (r.state === "posted" && !r.payRef) a.push(this.btn(`send:${r.id}`, "py_send_payment", "primary"));
    if (r.state === "posted" && r.payRef) a.push(this.btn(`confirm:${r.id}`, "py_partner_confirms", "link"));
    return a;
  }
  private runDetail(r: PayRun): string {
    const cur = r.currency, m = (n: number): string => this.m(n, cur);
    const open = r.slips.find((s) => this.open === `slip:${r.id}:${s.person}`), slips = r.slips.map((s) => [`${pyEsc(s.name)}<br>${this.btn(`slipopen:${r.id}:${s.person}`, open === s ? "wf_hide" : "lr_payslip", "link")}`, m(s.gross), m(s.employeeTax), m(s.employeeSocial), m(s.net), m(s.employerSocial), pyEsc(s.cc || "—")]);
    const held = r.held.map((p) => { const done = this.P.leaving[p] ?? []; return [pyEsc(this.name(p)), this.acts((PY_HR.checklists["leaving"] ?? []).filter((i) => i.must && !done.includes(i.id)).map((i) => this.btn(`leave:${p}:${i.id}`, `wk_step_${i.id}`, "link")))]; });
    const { lines, dims } = this.P.journalLines(r);
    const jl = lines.map(([a, d, c], i) => { const dim = dims[i] ?? {}; return [pyEsc(a), pyEsc([dim["cost_centre"], dim["project"]].filter(Boolean).join(" · ") || "—"), d ? m(d) : "", c ? m(c) : ""]; });
    return this.section("py_run_detail", `<p>${pyEsc(this.t("py_totals", { gross: this.money(r.total.gross, cur), tax: this.money(r.total.tax, cur), social: this.money(r.total.social, cur), net: this.money(r.total.net, cur) }))}</p>
      ${r.held.length ? `<h3>${pyEsc(this.t("py_held"))}</h3><p class="note">${pyEsc(this.t("wk_checklist_rule"))}</p>${this.table(["wf_f_name", "of_col_action"], held)}` : ""}
      ${this.table(["wf_f_name", "py_col_gross", "py_col_tax", "py_col_social", "py_col_net", "py_col_employer", "wf_f_cost_centre"], slips, [1, 2, 3, 4, 5])}${open ? this.slipHtml(r, open) : ""}
      <h3>${pyEsc(this.t("py_journal"))}</h3><p class="note">${pyEsc(this.t("py_journal_rule"))}</p>${this.table(["py_col_account", "py_col_where", "py_col_debit", "py_col_credit"], jl, [2, 3])}`, r.engine?.sample ? "py_engine_sample" : undefined);
  }
  private slipHtml(r: PayRun, s: Payslip): string {
    const m = (n: number): string => this.m(n, r.currency);
    const rows = s.lines.map((l) => [pyEsc(this.t(`py_k_${l.kind}`)), m(l.amount)]);
    rows.push([pyEsc(this.t("py_col_tax")), m(-s.employeeTax)], [pyEsc(this.t("py_col_social")), m(-s.employeeSocial)], [`<strong>${pyEsc(this.t("py_col_net"))}</strong>`, `<strong>${m(s.net)}</strong>`]);
    return `<h3>${pyEsc(this.t("py_payslip_for", { period: r.period }))}${r.engine?.sample ? ` · ${pyEsc(this.t("py_sample_run"))}` : ""}</h3>${this.table(["py_col_line", "py_col_amount"], rows, [1])}${outputsHtml((k) => this.t(k), pyEsc, `wk:py:slip:${r.id}:${s.person}`)}`;
  }
  /** A payslip as paper: the same lines, for the person it belongs to and whoever may see it. */
  private slipOut(run: string, person: string, kind: string): void {
    const r = this.P.run(run), s = this.P.payslip(run, person, this.who); if (!r || !s || !(OUTPUT_KINDS as readonly string[]).includes(kind)) return;
    const el = document.documentElement, dec = curDigits(r.currency), cell = (n: number): DocCell => ({ text: this.money(n, r.currency), minor: n, decimals: dec }), title = this.t("py_payslip_for", { period: r.period });
    const rows: DocCell[][] = [...s.lines.map((l) => [this.t(`py_k_${l.kind}`), cell(l.amount)]), [this.t("py_col_tax"), cell(-s.employeeTax)], [this.t("py_col_social"), cell(-s.employeeSocial)], [this.t("py_col_net"), cell(s.net)]];
    deliverOutput({ title, about: [s.name, ...(r.engine?.sample ? [this.t("py_sample_run")] : [])], sections: [{ heading: s.name, table: { head: [this.t("py_col_line"), this.t("py_col_amount")], rows, num: [1] } }], lang: el.lang || "en", dir: el.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${s.name}` }, kind as OutputKind);
  }
  /** People who left after being paid too much: shown to whoever runs payroll, never taken from anyone by itself. */
  private owedBackHtml(): string {
    const rows = this.P.owedBack(this.who).map((x) => [pyEsc(this.name(x.person)), this.m(x.amount, x.currency)]);
    return rows.length ? this.section("py_owed_back", this.table(["wf_f_name", "py_col_amount"], rows, [1]), "py_owed_back_rule") : "";
  }
  private reconcileHtml(): string {
    const rows = this.P.reconcile(this.c.books!()).map((r) => [pyEsc(r.account), this.m(r.books), this.m(r.runs), r.difference ? `<strong>${this.m(r.difference)}</strong>` : this.m(0)]);
    return this.section("py_control", this.table(["py_col_account", "py_col_in_books", "py_col_in_runs", "py_col_difference"], rows, [1, 2, 3]), "py_control_rule");
  }

  // ---- sample ------------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const wf = this.c.wf, E = wf.E, P = this.P;
    if (!E.units.length) wf.act("wk:wf:sample");
    if (P.records.length) return;
    const y = +this.day.slice(0, 4), id = (ref: string): string => E.person(ref)?.id ?? "";
    const pays: [string, number][] = [["E-DE-LEAD", 9_600_000], ["E-DE-M1", 7_200_000], ["E-DE-S1", 5_400_000], ["E-DE-S2", 5_000_000], ["E-IE-LEAD", 9_000_000], ["E-IE-M1", 6_600_000], ["E-IE-S1", 4_800_000], ["E-IE-S2", 4_500_000]];
    for (const [ref, yearly] of pays) if (id(ref)) P.setPay({ person: id(ref), from: `${y}-01-01`, yearly, currency: this.c.wf.currency(), reason: this.t("wf_late_entry") }, "owner");
    P.addExtra({ person: id("E-DE-S1"), kind: "allowance", name: this.t("py_sample_transport"), monthly: 15_000, from: `${y}-01-01` }, "owner");
    P.addExtra({ person: id("E-IE-M1"), kind: "benefit", name: this.t("py_sample_health"), monthly: 12_000, from: `${y}-01-01` }, "owner");
    P.addProject("P-1001", this.t("py_sample_project"), "owner");
    const mon = (d: string): string => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
    const prevMonth = ((): string => { const [yy, mm] = this.day.split("-").map(Number) as [number, number]; return mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, "0")}`; })();
    const wk = mon(`${prevMonth}-08`), lines: TimeLine[] = [0, 1, 2, 3, 4].map((k) => { const d = new Date(`${wk}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + k); return { day: d.toISOString().slice(0, 10), minutes: 480, project: k < 3 ? "P-1001" : "" }; });
    const ts = P.submitTimesheet({ person: id("E-DE-S1"), week: wk, lines }, id("E-DE-S1")); if (ts.id) P.decideTimesheet(ts.id, true, id("E-DE-M1"));
    P.planShift({ person: id("E-IE-S1"), day: this.day, start: 540, end: 1020 }, id("E-IE-M1"));
    P.postOpenShift({ day: this.day, start: 720, end: 1200, breakMinutes: 30 }, id("E-IE-M1"));
    const r = P.calculate(prevMonth, "hr"); if (r.id) { P.approveRun(r.id, "owner"); this.run = r.id; }
    wf.sampleOn = true;
  }

  // ---- buttons and typing -----------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("wk:py:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", who = this.who, P = this.P, f = this.f;
    if (k !== "grid") this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "close") this.open = "";
    else if (k === "grid") { const n = this.grid().act(parts.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "setpay") { const amt = parseAmount((f["pamt"] ?? "").trim(), 2) ?? -1; if (this.said(P.setPay({ person: f["pp"] ?? this.people()[0]?.[0] ?? "", from: (f["pfrom"] ?? "").trim(), yearly: amt, currency: (f["pcur"] ?? "").trim().toUpperCase(), reason: f["pwhy"] ?? "" }, who), "py_ok_pay")) for (const q of ["pfrom", "pamt", "pwhy"]) f[q] = ""; }
    else if (k === "payyes") this.said(P.approvePay(v, true, who), "wf_ok_saved");
    else if (k === "payno") this.open = `payno:${v}`;
    else if (k === "dopayno") { if (this.said(P.approvePay(v, false, who, f["nowhy"] ?? ""), "wf_ok_saved")) { this.open = ""; f["nowhy"] = ""; } }
    else if (k === "endx") { this.open = `endx:${v}`; f["xto"] = ""; }
    else if (k === "doendx") { if (this.said(P.endExtra(v, f["xto"] ?? "", who), "wf_ok_saved")) this.open = ""; }
    else if (k === "extra") { const amt = parseAmount((f["xm"] ?? "").trim(), 2) ?? -1; if (this.said(P.addExtra({ person: f["xp"] ?? this.people()[0]?.[0] ?? "", kind: (f["xk"] ?? "allowance") as "allowance" | "benefit", name: f["xn"] ?? "", monthly: amt, from: (f["xf"] ?? "").trim() }, who), "wf_ok_saved")) for (const q of ["xn", "xm", "xf"]) f[q] = ""; }
    else if (k === "project") { if (this.said(P.addProject((f["pjc"] ?? "").trim(), f["pjn"] ?? "", who), "wf_ok_saved")) { f["pjc"] = ""; f["pjn"] = ""; } }
    else if (k === "shift") { const s = pyTime(f["shs"]), e = pyTime(f["she"]), b = pyWhole(f["shb"]); const r = s === null || e === null || b === null ? { ok: false, why: "pay_why_times" } : P.planShift({ person: f["shp"] ?? this.people()[0]?.[0] ?? "", day: (f["shd"] ?? "").trim(), start: s, end: e <= s ? e + 1440 : e, agreed: f["sha"] === "yes", breakMinutes: b }, who); this.said(r, "wf_ok_saved"); }
    else if (k === "postopen") { const s = pyTime(f["oss"]), e = pyTime(f["ose"]), b = pyWhole(f["osb"]); const r = s === null || e === null || b === null ? { ok: false, why: "pay_why_times" } : P.postOpenShift({ day: (f["osd"] ?? "").trim(), start: s, end: e <= s ? e + 1440 : e, breakMinutes: b }, who); if (this.said(r, "wf_ok_saved")) for (const q of ["osd", "oss", "ose", "osb"]) f[q] = ""; }
    else if (k === "claim") this.said(P.claimOpenShift(v, who), "py_ok_claimed");
    else if (k === "claimyes") this.said(P.decideClaim(v, true, who), "wf_ok_saved");
    else if (k === "claimno") this.said(P.decideClaim(v, false, who), "wf_ok_saved");
    else if (k === "unpost") this.said(P.withdrawOpenShift(v, who), "wf_ok_saved");
    else if (k === "swap") this.said(P.askSwap(f["sws"] ?? "", f["swt"] ?? "", who), "py_ok_offered");
    else if (k === "swapyes") this.said(P.answerSwap(v, true, who), "wf_ok_saved");
    else if (k === "swapno") this.said(P.answerSwap(v, false, who), "wf_ok_saved");
    else if (k === "swapok") this.said(P.approveSwap(v, true, who), "wf_ok_saved");
    else if (k === "swapnot") this.open = `swapnot:${v}`;
    else if (k === "doswapnot") { if (this.said(P.approveSwap(v, false, who, f["swwhy"] ?? ""), "wf_ok_saved")) { this.open = ""; f["swwhy"] = ""; } }
    else if (k === "swapback") this.said(P.withdrawSwap(v, who), "wf_ok_saved");
    else if (k === "suggest") {
      const need = pyNeeds(f["sgn"] ?? ""), day = (f["sgd"] ?? "").trim();
      const r = need ? P.suggestRoster({ day, need, people: this.people().map(([id]) => id) }, who) : { ok: false, why: "pay_why_needs" };
      if (r.ok && "suggestions" in r) { this.suggestion = { day, list: r.suggestions ?? [], unmet: r.unmet ?? [] }; this.note = null; } else this.said(r, "wf_ok_saved");
    }
    else if (k === "plansg" && this.suggestion) { const r = P.planSuggested(this.suggestion.list, who); this.said(r.failed?.length ? { ok: false, why: r.failed[0]!.why } : r, "py_ok_planned", { n: r.value ?? 0 }); if (!r.failed?.length) this.suggestion = null; }
    else if (k === "dropsg") this.suggestion = null;
    else if (k === "timerules") {
      const vals = PY_WT.map((x) => { const raw = (f[`wt_${x}`] ?? "").trim(); return raw === "" ? null : pyWhole(raw) ?? -1; });
      const w = Object.fromEntries(PY_WT.map((x, i) => [x, vals[i]!])) as unknown as WorkTime;
      this.said(P.setTimeRules((f["wtc"] ?? "").trim().toUpperCase(), w, who), "wf_ok_saved");
    }
    else if (k === "sheet") {
      const rows = this.grid().filled(), lines = rows.map((r) => ({ day: (r["day"] ?? "").trim(), minutes: pyMinutes(r["hours"]) ?? -1, project: r["project"] ?? "" }));
      const res = lines.some((l) => l.minutes < 0) ? { ok: false, why: "pay_why_times" } : P.submitTimesheet({ person: f["tsp"] ?? this.people()[0]?.[0] ?? "", week: (f["tsw"] ?? "").trim(), lines }, who);
      if (this.said(res, "py_ok_sheet")) { this.tg.reset(1); f["tsw"] = ""; }
    }
    else if (k === "tsyes") this.said(P.decideTimesheet(v, true, who), "wf_ok_saved");
    else if (k === "tsno") this.open = `tsno:${v}`;
    else if (k === "dotsno") { if (this.said(P.decideTimesheet(v, false, who, f["tswhy"] ?? ""), "wf_ok_saved")) { this.open = ""; f["tswhy"] = ""; } }
    else if (k === "calc") { const r = P.calculate((f["per"] ?? "").trim(), who); if (this.said(r, "py_ok_calculated", { n: r.value ?? 0 })) { this.run = r.id!; f["per"] = ""; } }
    else if (k === "slipopen") { const o = `slip:${v}:${a.split(":")[4] ?? ""}`; this.open = this.open === o ? "" : o; }
    else if (k === "slip") this.slipOut(v, a.split(":")[4] ?? "", a.split(":")[5] ?? "");
    else if (k === "runopen") this.run = this.run === v ? "" : v;
    else if (k === "approve") this.said(P.approveRun(v, who), "wf_ok_saved");
    else if (k === "post") { const b = this.c.books?.(); this.said(b ? P.post(v, b, who) : { ok: false, why: "py_no_books" }, "py_ok_posted"); }
    else if (k === "send") this.said(P.sendPayment(v, who), "py_ok_sent");
    else if (k === "confirm") { const b = this.c.books?.(); this.said(b ? P.paymentConfirmed(v, b, this.day) : { ok: false, why: "py_no_books" }, "py_ok_paid"); }
    else if (k === "leave") { if (this.said(P.leavingStep(v, x, who), "wf_ok_saved")) { const run = P.run(this.run); if (run && run.state === "calculated" && run.held.length) P.calculate(run.period, run.by); } }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("wk:py:")) return false;
    const rest = key.slice(6);
    if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) this.grid().input(rest.slice(5), value);
    return true;
  }
}
