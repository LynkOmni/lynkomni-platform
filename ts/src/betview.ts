/** LynkBet's office pages (blueprint 86; build section 9): the day, every bet, the operators' statements beside the shop's own records, a
 *  network's shops side by side, and the shop's own rules with a look for an inspector. Drawn only here on ts/src/betshop.ts, in the browser
 *  and in the Business app. No odds, no offer and no prompt to bet is ever shown. Words: web/betting (prefix bx_). Acts: of:bx:... */
import { bsSample } from "./betshop.js";
import type { BsBet, BsFigures, BsLook, BsState, LiveBets } from "./betshop.js";
import { ckParseAmount } from "./checkout.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface BxCtx { t: Tf; icon: (id: string) => string; today: string; lang: () => string; decimals: () => number; money: (n: number) => string; role: () => string }
export const BX_PAGES = ["bx_day", "bx_list", "bx_statements", "bx_shops", "bx_rules"] as const;
type BxPage = (typeof BX_PAGES)[number];
const bxEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), BX_DAY = 86400;
const BX_STATE: Record<BsState, string> = { sent: "bx_s_open", open: "bx_s_open", paid: "bx_s_paid", lost: "bx_s_lost", failed: "bx_refused", cancelled: "bx_cancelled", referred: "bx_s_referred" };
const BX_FLAG: Record<BsLook["flag"], string> = { repeat_scans: "bx_f_repeat", many_big_payouts: "bx_f_big", stake_splitting: "bx_f_split", cash_churn: "bx_f_churn" };
const BX_SHOW: readonly ("" | BsState)[] = ["", "open", "paid", "failed", "cancelled"];

export class BxView {
  private made: LiveBets | null = null; private shop = "s1"; private show: "" | BsState = ""; private page: BxPage = "bx_day"; private amount = ""; private hours = "2"; private told: { level: "success" | "warning"; text: string } | null = null;
  constructor(private readonly c: BxCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private now = (): number => Date.parse(`${this.c.today}T16:00:00Z`) / 1000;
  private get k(): LiveBets { return (this.made ??= bsSample(this.now, 10 ** this.c.decimals() * (this.c.decimals() ? 1 : 100))); }
  private get from(): number { return Math.floor(this.now() / BX_DAY) * BX_DAY; }
  private m = (n: number): string => bxEsc(this.c.money(n));
  private btn = (a: string, w: string, cls = "secondary"): string => `<button type="button" class="${cls}" data-act="of:bx:${bxEsc(a)}">${bxEsc(this.t(w))}</button>`;
  private sums = (rows: readonly (readonly [string, string])[]): string => `<dl class="es-sums">${rows.map(([a, b]) => `<div><dt>${bxEsc(this.t(a))}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
  private card = (id: string, title: string, body: string, wide = false): string => `<section class="of-form${wide ? " acl-wide" : ""}" data-item="${id}"><h2>${bxEsc(title)}</h2>${body}</section>`;
  private table(head: readonly string[], rows: readonly (readonly string[])[]): string {
    const h = head.map((w) => this.t(w)); return `<div class="acl-scroll"><table class="of-table"><thead><tr>${h.map((x) => `<th scope="col">${bxEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${bxEsc(h[i])}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private name = (id: string): string => this.k.operators.find((o) => o.id === id)?.name ?? "";
  private figs = (f: BsFigures): (readonly [string, string])[] => [["bx_bets", String(f.bets)], ["bx_stakes", this.m(f.stakes)], ["bx_payouts", this.m(f.payouts)], ["bx_kept", this.m(f.kept)], ["bx_refused", String(f.refused)], ["bx_cancelled", String(f.cancelled)]];
  private pick(): string { return `<label class="of-field"><span>${bxEsc(this.t("bx_shop"))}</span><select data-in="of:bx:shop">${this.k.shops.map((s) => `<option value="${s.id}"${s.id === this.shop ? " selected" : ""}>${bxEsc(s.name)}</option>`).join("")}</select></label>`; }

  draw(page: string): string {
    if (page !== this.page) { this.page = page as BxPage; this.told = null; }
    const body = page === "bx_list" ? this.listHtml() : page === "bx_statements" ? this.statementsHtml() : page === "bx_shops" ? this.shopsHtml() : page === "bx_rules" ? this.rulesHtml() : this.dayHtml();
    return `<h1>${bxEsc(this.t(`of_page_${this.page}`))}</h1><p class="of-sample">${this.c.icon("ui-info")}<span>${bxEsc(this.t("bx_sample"))}</span></p>${this.told ? noticeHtml(this.t, this.told) : ""}${body}`;
  }
  private dayHtml(): string {
    const to = this.from + BX_DAY, look = this.k.look(this.shop, this.from), said = look.map((x) => noticeHtml(this.t, { level: "warning", text: this.t(BX_FLAG[x.flag], { n: x.n, code: x.flag === "repeat_scans" ? x.code : "" }) })).join("");
    return `${this.pick()}${this.card("bx_today", this.t("of_page_bx_day"), this.sums(this.figs(this.k.figures(this.from, to, this.shop))))}${this.card("bx_look", this.t("bx_look"), look.length ? `${said}<p class="note">${bxEsc(this.t("bx_look_note"))}</p>` : `<p>${bxEsc(this.t("bx_none"))}</p>`)}
      ${this.card("bx_ops", this.t("bx_by_operator"), this.table(["bx_operator", "bx_bets", "bx_stakes", "bx_payouts", "bx_kept"], this.k.operators.map((o) => { const f = this.k.figures(this.from, to, this.shop, o.id); return [bxEsc(o.name), String(f.bets), this.m(f.stakes), this.m(f.payouts), this.m(f.kept)]; })), true)}<p class="note">${bxEsc(this.t("bx_decides"))}</p>${this.outs()}`;
  }
  private rows(): BsBet[] { return this.k.bets.filter((b) => b.shop === this.shop && (!this.show || b.state === this.show)).sort((a, b) => b.at - a.at); }
  private when = (at: number): string => new Intl.DateTimeFormat(this.c.lang(), { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(at * 1000);
  private listHtml(): string {
    const rows = this.rows(), chips = BX_SHOW.map((s) => `<button type="button" class="secondary${this.show === s ? " on" : ""}" aria-pressed="${this.show === s}" data-act="of:bx:show:${s}">${bxEsc(this.t(s ? BX_STATE[s] : "bx_every"))}</button>`).join("");
    return `${this.pick()}<div class="kd-pick" role="group" aria-label="${bxEsc(this.t("bx_state"))}" data-order="fixed" data-why="steps">${chips}</div>
      ${rows.length ? this.table(["bx_time", "bx_ticket", "bx_operator", "bx_stakes", "bx_state", "bx_payouts"], rows.map((b) => [`${bxEsc(this.when(b.at))}<br><small>${bxEsc(this.t("bx_served"))}: <bdi data-names="off">${bxEsc(b.by)}</bdi></small>`, `<bdi dir="ltr">${bxEsc(b.ticket ?? "—")}</bdi>`, bxEsc(this.name(b.operator)), this.m(b.stake), `${bxEsc(this.t(BX_STATE[b.state]))}${b.slip ? ` · ${bxEsc(this.t("bx_offline"))}` : ""}`, b.paid ? this.m(b.paid) : "—"])) : `<p>${bxEsc(this.t("bx_empty"))}</p>`}${this.outs()}`;
  }
  private statementsHtml(): string {
    return this.k.statements.map((s) => {
      const d = this.k.differs(s), net = s.net > 0 ? this.t("bx_owe", { amount: this.c.money(s.net) }) : s.net < 0 ? this.t("bx_owed", { amount: this.c.money(-s.net) }) : this.t("bx_even");
      return this.card(`bx_${s.id}`, `${this.name(s.operator)}, ${this.k.shops.find((x) => x.id === s.shop)!.name}`, `${this.table(["bx_state", "bx_ours", "bx_theirs", "bx_diff"].map((x, i) => (i ? x : "bx_what")), (["stakes", "payouts"] as const).map((w) => [bxEsc(this.t(w === "stakes" ? "bx_stakes" : "bx_payouts")), this.m(s.ours[w]), this.m(s[w]), this.m(s[w] - s.ours[w])]))}
        ${this.sums([["bx_commission", this.m(s.commission)]])}<p><strong>${bxEsc(net)}</strong></p>${noticeHtml(this.t, d ? { level: "warning", text: this.t("bx_differs") } : { level: "success", text: this.t("bx_agree") })}${d ? (s.asked ? `<p class="note">${bxEsc(this.t("bx_asked"))}</p>` : `<div class="acl-acts">${this.btn(`ask:${s.id}`, "bx_ask", "primary")}</div>`) : ""}`, true);
    }).join("") + this.outs();
  }
  private shopsHtml(): string {
    const to = this.from + BX_DAY, row = (n: string, f: BsFigures): string[] => [n, String(f.bets), this.m(f.stakes), this.m(f.payouts), this.m(f.kept)];
    return `${this.table(["bx_shop", "bx_bets", "bx_stakes", "bx_payouts", "bx_kept"], [...this.k.shops.map((s) => row(bxEsc(s.name), this.k.figures(this.from, to, s.id))), row(`<strong>${bxEsc(this.t("bx_total"))}</strong>`, this.k.figures(this.from, to))])}<p class="note">${bxEsc(this.t("bx_figures_only"))}</p>${this.outs()}`;
  }
  private rulesHtml(): string {
    const i = this.k.inside ? this.k.inspector! : null, box = (id: string, word: string, name: string, value: string, hint: string): string => `<label class="of-field" for="${id}"><span>${bxEsc(this.t(word))}</span><input id="${id}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-in="of:bx:${name}" value="${bxEsc(value)}" placeholder="${bxEsc(hint)}"></label>`;
    return `${this.card("bx_second", this.t("of_page_bx_rules"), `${box("bxSecond", "bx_second", "amount", this.amount, new Intl.NumberFormat(this.c.lang()).format(this.k.second / 10 ** this.c.decimals()))}<div class="acl-acts">${this.btn("second", "bx_save", "primary")}</div>`)}
      ${this.card("bx_inspector", this.t("bx_inspector"), `<p>${bxEsc(this.t("bx_inspector_how"))}</p>${i ? `<p><strong>${bxEsc(this.t("bx_code"))}</strong> <output dir="ltr">${bxEsc(i.code)}</output></p><p>${bxEsc(this.t("bx_ends", { time: this.when(i.until) }))}</p><div class="acl-acts">${this.btn("end", "bx_end_now")}</div>` : `<label class="of-field"><span>${bxEsc(this.t("bx_hours"))}</span><select data-in="of:bx:hours" data-order="fixed" data-why="time_size">${["1", "2", "4", "8", "24"].map((h) => `<option value="${h}"${h === this.hours ? " selected" : ""}>${bxEsc(new Intl.NumberFormat(this.c.lang(), { style: "unit", unit: "hour", unitDisplay: "long" }).format(Number(h)))}</option>`).join("")}</select></label><div class="acl-acts">${this.btn("letin", "bx_let_in", "primary")}</div>`}`)}
      ${this.card("bx_licences", this.t("bx_licences"), `<dl class="es-sums">${this.k.operators.map((o) => `<div><dt>${bxEsc(o.name)}</dt><dd><bdi dir="ltr">${bxEsc(o.licence)}</bdi></dd></div>`).join("")}</dl><p class="note">${bxEsc(this.t("bx_decides"))}</p>`)}`;
  }
  private outs(): string { return outputsHtml(this.c.t, bxEsc, "of:bx:out"); }
  private doc(): OutDoc {
    const to = this.from + BX_DAY, cash = (n: number): { text: string; minor: number; decimals: number } => ({ text: this.c.money(n), minor: n, decimals: this.c.decimals() }), T = (w: string): string => this.t(w), fig = (n: string, f: BsFigures) => [n, String(f.bets), cash(f.stakes), cash(f.payouts), cash(f.kept)];
    const table = this.page === "bx_list" ? { head: ["bx_time", "bx_ticket", "bx_operator", "bx_stakes", "bx_state", "bx_payouts"].map(T), num: [3, 5], rows: this.rows().map((b) => [this.when(b.at), b.ticket ?? "", this.name(b.operator), cash(b.stake), T(BX_STATE[b.state]), cash(b.paid)]) }
      : this.page === "bx_statements" ? { head: ["bx_operator", "bx_shop", "bx_stakes", "bx_payouts", "bx_commission", "bx_diff"].map(T), num: [2, 3, 4, 5], rows: this.k.statements.map((s) => [this.name(s.operator), this.k.shops.find((x) => x.id === s.shop)!.name, cash(s.stakes), cash(s.payouts), cash(s.commission), cash(s.stakes - s.ours.stakes + s.payouts - s.ours.payouts)]) }
      : { head: [this.page === "bx_shops" ? "bx_shop" : "bx_operator", "bx_bets", "bx_stakes", "bx_payouts", "bx_kept"].map(T), num: [2, 3, 4], rows: this.page === "bx_shops" ? this.k.shops.map((s) => fig(s.name, this.k.figures(this.from, to, s.id))) : this.k.operators.map((o) => fig(o.name, this.k.figures(this.from, to, this.shop, o.id))) };
    return { title: T(`of_page_${this.page}`), about: [this.c.today], lang: this.c.lang(), dir: typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: "betting", sections: [{ heading: T(`of_page_${this.page}`), table }] };
  }
  act(a: string): boolean {
    if (!a.startsWith("of:bx:")) return false; const [w = "", x = ""] = a.slice(6).split(":"); this.told = null;
    if (w === "show") this.show = x as "" | BsState;
    else if (w === "ask") this.k.ask(x);
    else if (w === "second") { const n = ckParseAmount(this.amount, this.c.decimals()); if (!n) this.told = { level: "warning", text: this.t("bx_second_how") }; else { this.k.setSecond(this.c.role(), n); this.amount = ""; this.told = { level: "success", text: this.t("bx_saved") }; } }
    else if (w === "letin") this.k.letIn(this.c.role(), Number(this.hours));
    else if (w === "end") this.k.endInspector();
    else if (w === "out") deliverOutput(this.doc(), x as OutputKind);
    return true;
  }
  /** Typing and choosing. True when it was for this part. */
  input(name: string, value: string): boolean { if (!name.startsWith("of:bx:")) return false; const w = name.slice(6); if (w === "shop") this.shop = value; else if (w === "hours") this.hours = value; else if (w === "amount") this.amount = value; return true; }
}
