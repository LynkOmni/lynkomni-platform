/** One-tap tasks in LynkAssist's chat (owner, 25 December 2026; improvement 12): each card is worked out from the business's own records by
 *  ts/src/riantasks.ts, with no model and no wait. A card only shows and drafts: nothing is sent, ordered or changed. No DOM; the chat
 *  (ts/src/rianview.ts) passes on the taps (rn:tk:...) and the typing (rn:tk...). Words: web/rian (rn_tk_). */
import { rtChaseLate, rtPriceChange, rtRentDue, rtTomorrowBookings, rtTomorrowStock, rtWeekSummary } from "./riantasks.js";
import type { RtAmount, RtBooking, RtInvoice, RtItem, RtPrice, RtRent } from "./riantasks.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

/** What a business hands in; a task whose records are missing is not offered as a card. Names stand where the records have identifiers. */
export interface RkRecords {
  /** Who is away between two days, only the people the asker may see in LynkHR, never with the reason; no days when nobody knows the end. */ away?: (from: string, to: string) => readonly { name: string; from: string | null; to: string | null }[];
  /** What each bank account, the cash and the mobile money hold now, by the books. */ cash?: readonly { name: string; amount: number; currency: string }[];
  invoices?: readonly RtInvoice[]; /** Bills of suppliers; held: not approved yet, or held back. */ bills?: readonly { id: string; supplier: string; due: string; left: number; currency: string; held?: boolean }[]; items?: readonly (RtItem & { name: string })[]; sold?: readonly { item: string; day: string; quantity: number }[];
  sales?: readonly RtAmount[]; costs?: readonly RtAmount[]; bookings?: readonly RtBooking[]; /** The bookings from one day to another, in order. */ booked?: (from: string, to: string) => readonly RtBooking[]; rents?: readonly RtRent[]; prices?: readonly { id: string; name: string; currency: string; price: number; cost: number | null }[];
}
export interface RkHost { t: T; icon: Icon; day: () => string; dayText: (day: string) => string; number: (plain: string) => string; copy: (text: string) => void; tasks: { records: () => RkRecords; money: (minor: number, currency: string) => string; minor: (typed: string, currency: string) => number | null } }

const RK_NEEDS: Readonly<Record<string, readonly (keyof RkRecords)[]>> = { chase_late: ["invoices"], tomorrow_stock: ["items", "sold"], week_summary: ["sales", "costs"], tomorrow_bookings: ["bookings"], rent_due: ["rents"], price_change: ["prices"] };
/** True when the records a task needs are there. */
export const rkCan = (kind: string, h: Pick<RkHost, "tasks">): boolean => { const need = RK_NEEDS[kind]; if (!need) return false; const r = h.tasks.records(); return need.every((k) => r[k] !== undefined); };
const RK_SHOWN = 5;

export class RkTask {
  private remind: number | null = null; private find = ""; private item: string | null = null; private typed = ""; private done = false; private copied = false; private readonly r: RkRecords; private readonly today: string;
  constructor(private readonly h: RkHost, readonly kind: string) { this.r = h.tasks.records(); this.today = h.day(); }
  act(a: string): void {
    const [, k, x = ""] = /^(\w+)(?::(.*))?$/s.exec(a) ?? []; this.copied = false;
    if (k === "tellthem") this.remind = this.remind === Number(x) ? null : Number(x);
    else if (k === "copy") { this.h.copy(this.reminder()); this.copied = true; }
    else if (k === "item") { this.item = x; this.typed = ""; this.done = false; }
    else if (k === "confirm") this.done = this.price()?.ok === true;
  }
  /** Every box here changes what stands beside it, so the page draws again. */
  input(name: string, value: string): boolean { if (name === "tkfind") this.find = value; else if (name === "tkprice") { this.typed = value; this.done = false; } else return false; return true; }

  private m(minor: number, currency: string): string { return this.h.tasks.money(minor, currency); }
  /** A quantity in whole thousandths. */
  private q(n: number): string { const a = Math.abs(n), part = String(a % 1000).padStart(3, "0").replace(/0+$/, ""); return this.h.number(`${n < 0 ? "-" : ""}${Math.floor(a / 1000)}${part ? `.${part}` : ""}`); }
  private pct(bp: number): string { const a = Math.round(Math.abs(bp) / 10), part = a % 10; return `${bp < 0 ? "−" : "+"}${this.h.number(`${Math.floor(a / 10)}${part ? `.${part}` : ""}`)}%`; }
  private clock(min: number): string { return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; }
  private b(act: string, word: string, o: { cls?: string; icon?: string; off?: boolean } = {}): string { return `<button type="button" class="${o.cls ?? ""}" data-act="rn:tk:${esc(act)}"${o.off ? " disabled" : ""}>${o.icon ? `<span class="ic" aria-hidden="true">${this.h.icon(o.icon)}</span>` : ""}<span>${esc(this.h.t(word))}</span></button>`; }
  private say(text: string, cls = "", icon = "ui-info"): string { return `<p class="rn-note ${cls}" role="status"><span class="ic" aria-hidden="true">${this.h.icon(icon)}</span><span>${esc(text)}</span></p>`; }
  private row(name: string, value: string, more: string, under = ""): string { return `<li><strong>${esc(name)}</strong><strong>${esc(value)}</strong><span>${esc(more)}</span>${under}</li>`; }
  private list(rows: readonly string[]): string { return rows.length ? `<ul class="rn-figs">${rows.join("")}</ul>` : `<p>${esc(this.h.t("rn_tk_none"))}</p>`; }
  private left(n: number): string { return n ? this.say(this.h.t("rn_tk_left_out", { n: this.h.number(String(n)) })) : ""; }
  private drafts(): ReturnType<typeof rtChaseLate> { return rtChaseLate(this.r.invoices!, this.today); }
  /** The words for the person who owes: the first due day, and what is owed in all. */
  private reminder(): string { const d = this.drafts().drafts[this.remind ?? -1]; return d ? this.h.t("rn_tk_remind_text", { who: d.customer, amount: this.m(d.total, d.currency), day: this.h.dayText(d.invoices[0]!.due) }) : ""; }
  private price(): RtPrice | null { const i = this.r.prices?.find((p) => p.id === this.item), v = i ? this.h.tasks.minor(this.typed, i.currency) : null; return i && v !== null ? rtPriceChange(i.price, v, i.cost) : null; }

  html(): string {
    const t = this.h.t, n = (v: number): string => this.h.number(String(v)); let body = "";
    if (this.kind === "chase_late") {
      const r = this.drafts();
      body = this.list(r.drafts.map((d, i) => this.row(d.customer, this.m(d.total, d.currency), `${t("rn_tk_late", { n: n(d.days) })} · ${d.invoices.map((x) => x.id).join(", ")}`, `${this.remind === i ? `<p class="rn-draft-text" dir="auto">${esc(this.reminder())}</p>` : ""}<div class="rn-row">${this.remind === i ? this.b("copy", "rn_copy", { icon: "ui-copy" }) : ""}${this.b(`tellthem:${i}`, this.remind === i ? "rn_back" : "rn_tk_remind", { cls: "rn-plain" })}</div>`))) + (this.copied ? this.say(t("rn_copied"), "good", "ui-check") : "") + this.left(Object.values(r.left_out).reduce((a, b) => a + b, 0));
    } else if (this.kind === "tomorrow_stock") {
      const r = rtTomorrowStock(this.r.items!, this.r.sold!, this.today), name = (id: string): string => this.r.items!.find((i) => i.id === id)?.name ?? id;
      body = this.list(r.order.map((o) => this.row(name(o.item), t("rn_tk_order", { n: this.q(o.order) }), t("rn_tk_need", { need: this.q(o.need), there: this.q(o.there) })))) + (r.too_new.length ? this.say(t("rn_tk_new", { what: r.too_new.map(name).join(", ") })) : "");
    } else if (this.kind === "week_summary") {
      const r = rtWeekSummary(this.r.sales!, this.r.costs!, this.today);
      body = this.list(r.weeks.flatMap((w) => [this.row(t("rn_tk_sales"), this.m(w.sales, w.currency), [`${t("rn_tk_before")}: ${this.m(w.before, w.currency)}`, ...(w.change_bp === null ? [] : [this.pct(w.change_bp)]), ...(w.best ? [`${t("rn_tk_best")}: ${this.h.dayText(w.best)}`] : [])].join(" · ")), this.row(t("rn_tk_costs"), this.m(w.costs, w.currency), `${t("rn_tk_before")}: ${this.m(w.costs_before, w.currency)}`), this.row(t("rn_tk_left"), this.m(w.left, w.currency), "")])) + this.left(r.left_out);
    } else if (this.kind === "tomorrow_bookings") {
      body = this.list(rtTomorrowBookings(this.r.bookings!, this.today).rows.map((x) => this.row(`${this.clock(x.start)} – ${this.clock(x.end)}`, x.with, [...(x.clash ? [t("rn_tk_clash")] : []), ...(x.to_confirm ? [t("rn_tk_confirm")] : [])].join(" · "))));
    } else if (this.kind === "rent_due") {
      const r = rtRentDue(this.r.rents!, this.today); body = this.list(r.rows.map((x) => this.row(x.tenant, this.m(x.left, x.currency), t(x.days > 0 ? "rn_tk_late" : "rn_tk_days_left", { n: n(Math.abs(x.days)) })))) + this.left(r.left_out);
    } else body = this.priceHtml();
    return `<section class="rn-card" data-task="${esc(this.kind)}"><h3>${esc(t(`rn_task_${this.kind}`))}</h3>${body}<p class="rn-dim">${esc(t("rn_tk_sure"))}</p><div class="rn-row">${this.b("close", "rn_back", { cls: "rn-plain" })}</div></section>`;
  }
  private priceHtml(): string {
    const t = this.h.t, i = this.r.prices!.find((p) => p.id === this.item), box = (id: string, name: string, word: string, hint: string, value: string, mode = ""): string => `<div class="rn-field"><label for="rn-${id}">${esc(t(word))}</label><input id="rn-${id}" data-in="rn:${name}" autocomplete="off" placeholder="${esc(hint)}" value="${esc(value)}"${mode}></div>`;
    if (!i) {
      const want = this.find.trim().toLowerCase(), got = this.r.prices!.filter((p) => p.name.toLowerCase().includes(want)).slice(0, RK_SHOWN);
      return `${box("tkfind", "tkfind", "rn_f_item", t("rn_h_item"), this.find)}${got.length ? `<div class="rn-chips" data-order="alpha">${got.map((p) => `<button type="button" class="rn-chip" data-act="rn:tk:item:${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>` : `<p class="rn-dim">${esc(t("rn_none_found"))}</p>`}`;
    }
    const p = this.price(), rows = [this.row(t("rn_tk_old_price"), this.m(i.price, i.currency), "")];
    if (p?.ok) rows.push(this.row(t("rn_tk_new_price"), this.m(p.new, i.currency), p.change_bp === null ? "" : this.pct(p.change_bp)), ...(p.above_cost === null ? [] : [this.row(t("rn_tk_above"), this.m(p.above_cost, i.currency), "")]));
    return `<strong>${esc(i.name)}</strong>${box("tkprice", "tkprice", "rn_tk_new_price", String(29500), this.typed, ' inputmode="decimal"')}${this.list(rows)}${p?.ok && p.below_cost ? this.say(t("rn_tk_below"), "warn", "ui-warning") : ""}${this.done ? this.say(t("rn_confirmed"), "good", "ui-check") : `<div class="rn-row">${this.b("confirm", "rn_confirm", { cls: "rn-go", off: !p?.ok })}</div>`}`;
  }
}
