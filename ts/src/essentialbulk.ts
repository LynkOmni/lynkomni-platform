/** Buying for many at once (blueprint 85.4; build section 9): a business's list of numbers and amounts, typed, pasted or brought from a
 *  file, every row checked before anybody pays, and paid only after an owner or a manager who did not prepare it says yes. Drawn only here
 *  on ts/src/essentiallive.ts. Words: web/essential (prefix es_). Acts: of:eb:... */
import { ESSENTIAL } from "./essential.generated.js";
import type { EsServiceId } from "./essential.js";
import { LiveEssential, esSample } from "./essentiallive.js";
import type { EsBulk, EsBulkRow } from "./essentiallive.js";
import { ckParseAmount } from "./checkout.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface EbCtx { t: Tf; icon: (id: string) => string; today: string; lang: () => string; currency: () => string; decimals: () => number; money: (n: number) => string; me: () => { id: string; role: string } }
export const EB_PAGES = ["es_many"] as const;
const ebEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EB_KIND: Partial<Record<EsServiceId, string>> = { airtime: "es_s_airtime", power_token: "es_s_power_token", school_fees: "es_s_school_fees" };
const EB_WHY: Record<string, string> = { missing: "es_n_missing", only_digits: "es_n_digits", length: "es_n_length", check_digit: "es_n_check", not_known: "es_n_not_known", amount: "es_n_amount", twice: "es_b_twice", currency: "es_n_amount" };
const EB_FROM: Partial<Record<EsServiceId, string>> = { airtime: "sa", power_token: "sp", school_fees: "ss" };

export class EbView {
  private service: EsServiceId = "airtime"; private grid = new DataGrid("rows", [], 0); private why: (string | null)[] = []; private told: { level: "success" | "warning"; text: string } | null = null; private made: LiveEssential | null = null; sampleOn = false;
  constructor(private readonly c: EbCtx) { this.fresh(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private now = (): number => Date.parse(`${this.c.today}T09:00:00Z`) / 1000;
  private get k(): LiveEssential { return (this.made ??= new LiveEssential(esSample("XX", this.c.currency(), 10 ** this.c.decimals() * (this.c.decimals() ? 1 : 100), Math.floor(this.now() / 86400)), "shop", this.now)); }
  private fresh(): void { this.grid = new DataGrid("rows", [{ key: "detail", label: "es_b_number", kind: "text", example: this.service === "airtime" ? "0780000000" : this.service === "power_token" ? "79927398713" : "S-1042" }, { key: "amount", label: "es_amount", kind: "amount" }, { key: "who", label: "es_whom_is", kind: "text", hint: "es_whom_hint" }], 3); this.why = []; }
  reset(): void { this.told = null; }
  private rows(): EsBulkRow[] { return this.grid.filled().map((r) => ({ detail: (r["detail"] ?? "").trim(), amount: ckParseAmount(r["amount"] ?? "", this.c.decimals()), for: (r["who"] ?? "").trim() })); }
  private btn = (a: string, w: string, cls = "secondary", why = ""): string => `<button type="button" class="${cls}" data-act="of:eb:${ebEsc(a)}"${why ? ` disabled data-why="${ebEsc(why)}"` : ""}>${ebEsc(this.t(w))}</button>`;

  draw(): string {
    const kinds = (Object.keys(EB_KIND) as EsServiceId[]).map((s) => `<button type="button" class="secondary${this.service === s ? " on" : ""}" aria-pressed="${this.service === s}" data-label="${ebEsc(this.t(EB_KIND[s]!))}" data-act="of:eb:kind:${s}">${ebEsc(this.t(EB_KIND[s]!))}</button>`).join("");
    return `<h1>${ebEsc(this.t("of_page_es_many"))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ebEsc(this.t("es_sample"))}</span></p>` : ""}<p class="note">${ebEsc(this.t("es_b_rule", { n: ESSENTIAL.bulk.most_rows }))}</p>${this.told ? noticeHtml(this.t, this.told) : ""}
      <section class="of-form acl-wide" data-item="es_many"><h2>${ebEsc(this.t("es_b_new"))}</h2><div class="kd-pick" role="group" aria-label="${ebEsc(this.t("es_b_new"))}" data-order="alpha">${kinds}</div>${this.grid.html(this.c.t, ebEsc, "of:eb:grid", this.why)}<div class="acl-acts">${this.btn("check", "es_b_send", "primary")}${this.sampleOn ? "" : this.btn("sample", "es_b_sample")}</div></section>
      ${this.k.bulks.map((b) => this.one(b)).join("")}${this.k.bulks.length ? outputsHtml(this.c.t, ebEsc, "of:eb:out") : ""}`;
  }
  private one(b: EsBulk): string {
    const me = this.c.me(), mine = b.by === me.id, may = (ESSENTIAL.bulk.may_approve as readonly string[]).includes(me.role), done = b.purchases.map((id) => this.k.buys.get(id)!), n = (s: string): number => done.filter((x) => x.state === s).length, back = done.filter((x) => ["refund_due", "refund_asked", "refunded"].includes(x.state)).reduce((q, x) => q + x.quote.total, 0);
    const state = b.state === "ready" ? noticeHtml(this.t, { level: "info", text: this.t(mine ? "es_b_other" : "es_b_wait") }) : noticeHtml(this.t, { level: back ? "warning" : "success", text: this.t("es_b_done", { done: n("delivered"), all: b.rows.length, back: this.c.money(back) }) });
    return `<section class="of-form acl-wide" data-item="es_list"><h2>${ebEsc(this.t(EB_KIND[b.service] ?? "es_s_airtime"))}</h2><dl class="es-sums"><div><dt>${ebEsc(this.t("es_b_rows"))}</dt><dd>${b.rows.length}</dd></div><div><dt>${ebEsc(this.t("es_price"))}</dt><dd>${ebEsc(this.c.money(b.total))}</dd></div><div><dt>${ebEsc(this.t("es_fee"))}</dt><dd>${ebEsc(this.c.money(b.fees))}</dd></div><div class="es-total"><dt>${ebEsc(this.t("es_total"))}</dt><dd>${ebEsc(this.c.money(b.total + b.fees))}</dd></div></dl>${state}
      ${b.state === "ready" ? `<div class="acl-acts">${this.btn(`yes:${b.id}`, "es_b_yes", "primary", mine ? this.t("es_b_other") : may ? "" : this.t("es_b_role"))}${this.btn(`drop:${b.id}`, "es_remove")}</div>` : ""}</section>`;
  }
  private doc(): OutDoc {
    return { title: this.t("of_page_es_many"), about: [this.c.today], lang: this.c.lang(), dir: typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr", file: "bought-for-many",
      sections: this.k.bulks.map((b) => ({ heading: this.t(EB_KIND[b.service] ?? "es_s_airtime"), table: { head: [this.t("es_b_number"), this.t("es_amount"), this.t("es_whom_is")], rows: b.rows.map((r) => [r.detail, this.c.money(r.amount ?? 0), r.for]), num: [1] } })) };
  }
  act(a: string): boolean {
    if (!a.startsWith("of:eb:")) return false; const [w = "", x = ""] = a.slice(6).split(":"); this.told = null;
    if (w === "kind") { this.service = x as EsServiceId; this.fresh(); }
    else if (w === "grid") { const n = this.grid.act(a.slice(11)); if (n > 0) this.told = { level: "success", text: this.t("of_grid_added", { n }) }; }
    else if (w === "check") {
      const rows = this.rows(), c = this.k.bulkLook(EB_FROM[this.service]!, this.service, rows), at = this.grid.rows.map((r, i) => (this.grid.filled().includes(r) ? i : -1)).filter((i) => i >= 0); this.why = this.grid.rows.map(() => null);
      if (!rows.length) this.told = { level: "warning", text: this.t("es_b_none") };
      else if (!c.ok) { for (const [n, why] of c.rows) this.why[at[n - 1] ?? 0] = this.t(EB_WHY[why] ?? "es_n_amount"); this.told = { level: "warning", text: this.t("es_b_fix", { n: c.rows.length }) }; }
      else { this.k.bulk(this.c.me().id, EB_FROM[this.service]!, this.service, "XX", rows); this.fresh(); this.told = { level: "success", text: this.t("es_b_sent") }; }
    }
    else if (w === "yes") { try { for (const id of this.k.bulkApprove(x, this.c.me().id, this.c.me().role)) this.k.paid(id, true); } catch { this.told = { level: "warning", text: this.t("es_b_other") }; } }
    else if (w === "drop") this.k.bulkDrop(x);
    else if (w === "sample") { this.sampleOn = true; const u = 10 ** this.c.decimals() * (this.c.decimals() ? 1 : 100); this.k.bulk("sample-staff", "sa", "airtime", "XX", [["0780000001", 5, "Ama"], ["0780000002", 5, "Bako"], ["0780000003", 10, "Chidi"]].map(([d, n, f]) => ({ detail: String(d), amount: Number(n) * u, for: String(f) }))); }
    else if (w === "out") deliverOutput(this.doc(), x as OutputKind);
    return true;
  }
  input(name: string, value: string): boolean { if (!name.startsWith("of:eb:grid:")) return false; this.grid.input(name.slice(11), value); return true; }
}
