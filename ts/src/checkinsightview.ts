/** LynkCheck's three pages that help a person decide (CHECK UPDATE, blueprint 117.4, 117.5 and 117.7): who is in control of a business, shown
 *  as a tree; checks of the same business that share a device, number or face; and the figures, as counts only. Drawn only here from
 *  ts/src/checkinsight.ts for the browser and the Business app. Words live in web/check (prefix kw_); acts and inputs are of:kd:in:... */
import { CHECKS_REG } from "./checks.generated.js";
import type { KdCase, KdSaid } from "./checklive.js";
import { KW_FIGURES_LEAST, KW_LEAST_BP, KW_PATTERN, kwBadCompany, kwFigures, kwInControl, kwShare, kwTogether } from "./checkinsight.js";
import type { KwHoldings } from "./checkinsight.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { planPreviewHtml } from "./placeholder.js";
import { formatMoney } from "./pos.js";

export interface KwLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; tier?: () => string }
const kwEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KW_SAMPLE: readonly [string, string, string][] = [["Clear Pharma", "Hill Holdings", "60"], ["Clear Pharma", "Ana K.", "30"], ["Clear Pharma", "Dan T.", "10"], ["Hill Holdings", "Ben O.", "70"], ["Hill Holdings", "Cat M.", "30"]];   // invented names, never translated

/** A check's state as the business reads it: the person's own page says "You said no", this one says who did. */
export const kwState = (state: string): string => (["asked", "refused", "stopped"].includes(state) ? `kd_st_${state}` : `mc_st_${state}`);
export class KwDesk {
  note: KdSaid | null = null; private top = ""; private shown: { top: string; h: KwHoldings } | null = null; private bad: (string | null)[] = []; private over = "";
  private grid = new DataGrid("kwg", [{ key: "company", label: "acl_company", kind: "text", hint: "acl_company" }, { key: "holder", label: "wf_col_holder", kind: "text", hint: "crl_f_name" }, { key: "share", label: "kw_share", kind: "amount", hint: "kw_eg" }], 2);
  constructor(private readonly l: KwLook, private readonly ask: (person: string, business: string) => KdSaid) {}
  reset(): void { this.note = null; }
  private lang = (): string => (/^[a-z]{2,3}(-|$)/.test(this.l.lang()) && !/^xx/.test(this.l.lang()) ? this.l.lang() : "en");
  private pct = (bp: number): string => new Intl.NumberFormat(this.lang(), { style: "percent", maximumFractionDigits: 2 }).format(bp / 10_000);
  private num = (n: number): string => new Intl.NumberFormat(this.lang()).format(n);
  private time(min: number | null): string { if (min === null) return "—"; const [v, unit] = min < 120 ? [min, "minute"] : min < 2880 ? [min / 60, "hour"] : [min / 1440, "day"]; return new Intl.NumberFormat(this.lang(), { style: "unit", unit: unit as string, unitDisplay: "long", maximumFractionDigits: 1 }).format(v as number); }
  private b(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="of:kd:in:${act}">${kwEsc(this.l.t(word))}</button>`; }

  /** Who owns the business, layer by layer, and everyone in control of it. */
  owners(): string {
    const { t } = this.l, n = this.note, s = this.shown;
    const told = !n ? "" : n.ok ? noticeHtml(t, { level: "success", text: t(n.word) }) : noticeHtml(t, { level: "error", text: t(n.why, { company: this.over }), how: t(n.why === "kd_err_role" ? "fd_ask_manager" : "acl_fix_and_save") });
    const layer = (c: string, path: readonly string[]): string => `<ul>${(s!.h[c] ?? []).map(([who, bp]) => `<li>${this.l.icon(who in s!.h ? "ui-grid" : "ui-user")}<span><bdi>${kwEsc(who)}</bdi> <strong>${kwEsc(this.pct(bp))}</strong>${path.includes(who) ? ` <span class="note">${kwEsc(t("kw_circle"))}</span>` : ""}</span>${who in s!.h && !path.includes(who) ? layer(who, [...path, who]) : ""}</li>`).join("")}</ul>`;
    let out = "";
    if (s) {
      const got = kwInControl(s.top, s.h);
      out = `<section class="of-form"><h2>${kwEsc(t("kw_tree"))}</h2><div class="kw-tree"><p><strong><bdi>${kwEsc(s.top)}</bdi></strong></p>${layer(s.top, [s.top])}</div></section>
        <section class="of-form"><h2>${kwEsc(t("kw_control"))}</h2>${got.length ? `<ul class="kt-marks">${got.map((x) => `<li>${this.l.icon("ui-user")}<span><strong><bdi>${kwEsc(x.who)}</bdi></strong> ${kwEsc(this.pct(x.share_bp))}${x.why === "control" ? `<span class="kt-when">${kwEsc(t("kw_by_half"))}</span>` : ""}</span></li>`).join("")}</ul><div class="acl-acts">${this.b("askeach", "kw_ask_each", "primary")}</div>` : `<p>${kwEsc(t("kw_nobody"))}</p>`}</section>`;
    }
    return `${told}<p class="note">${kwEsc(t("kw_rule", { share: this.pct(KW_LEAST_BP) }))}</p><section class="of-form"><div class="acl-form"><label class="of-field" for="kwTop"><span>${kwEsc(t("kw_top"))}</span><input id="kwTop" data-in="of:kd:in:top" data-draft autocomplete="off" value="${kwEsc(this.top)}" placeholder="${kwEsc(t("of_grid_eg", { x: "Clear Pharma" }))}"></label></div>
      ${this.grid.html((k, v) => (k === "kw_eg" ? this.num(25) : t(k, v)), kwEsc, "of:kd:in", this.bad)}<div class="acl-acts">${this.b("show", "kw_show", "primary")}${s || this.grid.filled().length ? "" : this.b("sample", "so_load_sample")}</div></section>${out}`;
  }
  /** Checks of this business that share something, for a person to look at. */
  links(cases: readonly KdCase[], state: (c: KdCase) => string): string {
    const { t } = this.l; if (!(CHECKS_REG.plans as Record<string, { links: boolean }>)[this.l.tier?.() ?? "free"]?.links) return planPreviewHtml(t, "kw_links_plan", "kw_links_what");
    const groups = kwTogether(Object.fromEntries(cases.map((c) => [c.id, c.marks]))), by = new Map(cases.map((c) => [c.id, c]));
    return `<p class="note">${kwEsc(t("kw_links_rule", { n: KW_PATTERN }))}</p>${groups.length ? groups.map((g) => `<section class="of-form" data-item="connected"><h2>${kwEsc(g.shared.map((x) => t(`kd_sg_shared_${x}`)).join(" · "))}</h2><ul class="kt-marks">${g.cases.map((id) => { const c = by.get(id)!; return `<li>${this.l.icon("ui-user")}<span><strong><bdi>${kwEsc(c.person)}</bdi></strong><span class="kt-when">${kwEsc([...Object.keys(c.marks).filter((k) => g.shared.includes(k)).map((k) => t(`kd_sg_shared_${k}`)), state(c)].join(" · "))}</span></span></li>`; }).join("")}</ul></section>`).join("") : `<div class="of-empty"><p>${kwEsc(t("kw_links_none"))}</p></div>`}`;
  }
  /** Counts only: how many pass, how long it takes, where people stop, what it cost and each flow beside the others. */
  figures(cases: readonly KdCase[], flow: (c: KdCase) => string): string {
    const { t } = this.l, f = kwFigures(cases.map((c) => ({ flow: flow(c), state: c.state, at: c.at, moved: c.moved, agreed: c.agreed, waiting: c.steps.filter((s) => s.result === "waiting").map((s) => s.step), fee: c.fee })));
    if (!f.cases) return `<div class="of-empty"><p>${kwEsc(t("kd_empty"))}</p></div>`;
    const table = (heads: string[], rows: string[][]): string => `<div class="dg-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${heads.map((h) => `<th>${kwEsc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${kwEsc(heads[i]!)}">${kwEsc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    const states = Object.entries(f.states).filter(([, n]) => n).map(([s, n]) => [t(kwState(s)), this.num(n)]);
    const sum: [string, string][] = [[t("kw_rate"), f.passed_bp === null ? "—" : this.pct(f.passed_bp)], [t("kw_time"), this.time(f.minutes)], [t("kw_cost"), formatMoney(f.fee_cents, CHECKS_REG.fee_currency, this.lang())]];
    const stops = [...(f.before_yes ? [[t("kw_before_yes"), this.num(f.before_yes)]] : []), ...Object.entries(f.stops).map(([s, n]) => [t(`mc_s_${s}`), this.num(n)])];
    const facts = (rows: readonly (readonly string[])[]): string => `<dl class="kc-facts">${rows.map(([k, v]) => `<div><dt>${kwEsc(k)}</dt><dd>${kwEsc(v)}</dd></div>`).join("")}</dl>`;
    return `<section class="of-form">${facts(sum)}</section><section class="of-form"><h2>${kwEsc(t("of_page_ck_all"))}: ${kwEsc(this.num(f.cases))}</h2>${facts(states)}</section>
      ${stops.length ? `<section class="of-form"><h2>${kwEsc(t("kw_stops"))}</h2>${facts(stops as string[][])}</section>` : ""}
      <h2>${kwEsc(t("kw_compare"))}</h2>${table([t("kd_f_flow"), t("of_page_ck_all"), t("kw_rate"), t("kw_time")], f.flows.map((x) => x.shown ? [x.flow, this.num(x.cases), x.passed_bp === null ? "—" : this.pct(x.passed_bp), this.time(x.minutes)] : [x.flow, this.num(x.cases), t("kw_few", { n: KW_FIGURES_LEAST }), "—"]))}`;
  }
  private read(): void {
    const rows = this.grid.rows, h: KwHoldings = {}; this.bad = rows.map((r) => { const typed = Object.values(r).some((v) => v.trim()); return !typed || (r["company"]!.trim() && r["holder"]!.trim() && kwShare(r["share"]!) !== null) ? null : "kw_err_row"; });
    this.shown = null; const used = this.grid.filled(), top = this.top.trim() || used[0]?.["company"]?.trim() || ""; if (!used.length || this.bad.some(Boolean)) { this.note = { ok: false, why: "kw_err_row" }; return; }
    for (const r of used) (h[r["company"]!.trim()] ??= []).push([r["holder"]!.trim(), kwShare(r["share"]!)!]);
    const over = kwBadCompany(h); if (over !== null) { this.over = over; this.note = { ok: false, why: "kw_err_sum" }; return; }
    this.top = top; this.shown = { top, h };
  }
  act(a: string): void {
    this.note = null; if (this.grid.act(a) >= 0) { this.bad = []; return; }
    if (a === "show") this.read();
    else if (a === "sample" || a === "samplebad") { this.top = "Clear Pharma"; this.grid.rows = KW_SAMPLE.map(([company, holder, share]) => ({ company, holder, share })); if (a === "samplebad") this.grid.rows[1]!["share"] = "x"; this.read(); }
    else if (a === "askeach" && this.shown) for (const x of kwInControl(this.shown.top, this.shown.h)) { this.note = this.ask(x.who, this.shown.top); if (!this.note.ok) return; }
  }
  input(k: string, v: string): void { if (k === "top") this.top = v; else this.grid.input(k, v); }
}
