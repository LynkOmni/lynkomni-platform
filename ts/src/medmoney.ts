/** Money at a health place on the staff's own screen (MED, blueprint section 121; rules in ts/src/medbill.ts): the bills of one person with
 *  every line, cash, a code to scan for card or phone, the paper for the person, a wrong bill made invalid; and the page Money with who
 *  still owes, every claim with "send all", and the place's own price list. The person pays the place, never LynkOmni. */
import { DataGrid } from "./datagrid.js";
import type { DocSection, OutDoc } from "./outputs.js";
import { qrSvg } from "./qr.js";
import type { LiveMed } from "./medcare.js";
import { medClaimId, medBillBack, medBillMake, medBillNo, medBillOff, medBills, medOwing, medPriceSet, medPrices, medPricesAdd } from "./medbill.js";
import type { MedBill } from "./medbill.js";

export interface MedMoneyClaim { id: string; name: string; cents: number; day: string; state: string; word: string; more: string }
export interface MedMoneyHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (x: string) => string; num: (n: number) => string; money: (cents: number) => string; date: (minute: number) => string; places: () => number; dir: () => "ltr" | "rtl"; lang: () => string;
  M: () => LiveMed; me: () => string; hidden: () => boolean; online: () => boolean; draw: () => void; f: () => Record<string, string>; plain: (x: string) => string; name: (p: string) => string; place: () => string;
  say: (m: { level: "error" | "success"; text: string; how?: string; field?: string }) => void; print: (d: OutDoc) => void;
  claims: () => MedMoneyClaim[]; unsent: () => number; sendAll: () => void; sent: (claim: string) => boolean; pay: (p: string, bill: string) => Promise<{ url: string; cents: number; ready?: boolean }>;
}
/** What a person typed as an amount, in whole small units; never a guess: "1.5" where there are no small units is not an amount. */
export function medAmount(text: string, places: number): number | null { const m = /^(\d{1,11})(?:[.,](\d+))?$/.exec(text.trim()); return m && (m[2] ?? "").length <= places ? Number(m[1]! + (m[2] ?? "").padEnd(places, "0")) : null; }
/** The amount as it is typed, for the example in the box. */
export const medAmountText = (cents: number, places: number): string => (places ? `${Math.floor(cents / 10 ** places)}.${String(cents % 10 ** places).padStart(places, "0")}` : String(cents));

export class MedMoneyView {
  private lines: DataGrid | null = null; private listed = ""; private prices = this.newPrices(); private bad: (string | null)[] = []; private open = ""; private off = ""; private edit = ""; private state = "all"; private pay: { bill: string; url: string; cents: number; ready: boolean } | null = null; private busy = false; private p = "";
  constructor(private readonly h: MedMoneyHost) {}
  private newPrices(): DataGrid { return new DataGrid("pl", [{ key: "code", label: "mb_code", kind: "text", eg: "C1" }, { key: "what", label: "mb_service", kind: "text", hint: "hc_cv_scan" }, { key: "price", label: "mb_price", kind: "amount", eg: "50" }], 1); }
  /** Gone at Lock and for the next person. */
  clear(): void { this.lines = null; this.prices = this.newPrices(); this.bad = []; this.open = this.off = this.edit = this.p = ""; this.state = "all"; this.pay = null; this.busy = false; }
  private btn(a: string, word: string, main = false): string { return `<button class="${main ? "primary" : "secondary"}" data-act="mb:${this.h.esc(a)}" data-saves>${this.h.esc(this.h.t(word))}</button>`; }
  private box(id: string, word: string, hint: string, amount = false): string { const { esc, t } = this.h; return `<label class="field" for="f_${id}"><span>${esc(t(word))}</span><input id="f_${id}" data-field="${id}" value="${esc(this.h.f()[id] ?? "")}" placeholder="${esc(hint)}" maxlength="${amount ? 14 : 200}"${amount ? ' inputmode="decimal"' : ""} autocomplete="off"></label>`; }
  private card(id: string, title: string, body: string): string { return `<section class="card" aria-labelledby="mb_${id}"><h3 id="mb_${id}">${this.h.esc(title)}</h3>${body}</section>`; }
  private item(a: string, b: string, more: string): string { const { esc } = this.h; return `<li class="row"><div><strong>${esc(a)}</strong>${b ? `<span class="sub">${esc(b)}</span>` : ""}</div>${more}</li>`; }
  private ul(rows: string[], none: string): string { return rows.length ? `<ul data-order="fixed" data-why="time_size">${rows.join("")}</ul>` : `<p class="sub">${this.h.esc(this.h.t(none))}</p>`; }
  private tag(b: MedBill): string { const { t, esc } = this.h; return `<span class="tag">${esc(b.off !== null ? t("hx_off") : b.left > 0 ? t("mb_unpaid") : b.left < 0 ? t("mb_back", { amount: this.h.money(-b.left) }) : t("hc_cv_paid"))}</span>`; }
  private what(b: MedBill): string { return b.lines.map((l) => `${l.what || l.code}${l.n > 1 ? ` × ${this.h.num(l.n)}` : ""}`).join(", "); }
  private grid(): DataGrid | null {
    const l = medPrices(this.h.M()), key = l.map((x) => `${x.code}${x.cents}`).join("|") + this.h.lang(); if (!l.length) return null;
    if (!this.lines || this.listed !== key) { this.listed = key; this.lines = new DataGrid("bl", [{ key: "code", label: "mb_service", kind: "choice", options: l.map((x) => [x.code, `${x.what} · ${this.h.money(x.cents)}`]) }, { key: "n", label: "hc_how_many", kind: "amount" }], 1, { code: l[0]!.code, n: "1" }); }
    return this.lines;
  }

  /** The bills of the person on the screen. */
  patient(p: string): string {
    const { t, esc, money } = this.h, all = medBills(this.h.M(), p), owed = all.reduce((n, b) => n + Math.max(0, b.left), 0), g = this.grid(); if (this.p !== p) { this.p = p; this.open = this.off = ""; this.pay = null; this.lines?.reset(1); } const on = all.some((b) => b.id === this.open) ? this.open : all.find((b) => b.left !== 0)?.id ?? "";
    return this.card("bills", t("mb_bills"), `<p><strong>${esc(t("hc_owed", { amount: money(owed) }))}</strong></p>${this.ul(all.map((b) => (b.id === on ? this.one(b) : this.item(`${medBillNo(b.id)} · ${money(b.cents)}`, `${this.h.date(b.at)} · ${this.what(b)}`, `${this.tag(b)}${this.btn(`open:${b.id}`, "hc_open_visit")}`))), "hc_none")}`)
      + this.card("write", t("mb_write"), g ? `${g.html(t, esc, "mb:g", this.bad)}<div class="acts">${this.btn("make", "mb_write", !owed)}</div>` : `<p class="sub">${esc(t("mb_first"))}</p>`);
  }
  private one(b: MedBill): string {
    const { t, esc, money } = this.h, live = b.off === null && b.left > 0, P = this.pay?.bill === b.id && this.pay.cents === b.left ? this.pay : null, wrong = !b.paid.length && !b.covered && b.off === null && !b.lines.some((_, i) => this.h.sent(medClaimId(b.id, i)));
    const rows: [string, string][] = [...b.lines.map((l): [string, string] => [`${l.what || l.code}${l.n > 1 ? ` × ${this.h.num(l.n)}` : ""}`, money(l.cents)]), ...(b.covered ? [[t("hc_cv_insurer"), money(-b.covered)] as [string, string]] : []), ...b.paid.map((x): [string, string] => [`${t(x.how === "cash" ? "mb_cash" : "mb_el")} · ${this.h.date(x.at)}`, money(-x.cents)]), ...(b.off === null ? [[b.left < 0 ? t("mb_back", { amount: "" }).replace(/[\s:：]+$/, "") : t("mb_due"), money(Math.abs(b.left))] as [string, string]] : [])];
    return `<li class="mb-one"><div class="row"><div><strong>${esc(medBillNo(b.id))}</strong><span class="sub">${esc(this.h.date(b.at))}</span></div>${this.tag(b)}</div><dl class="mb-sum">${rows.map(([a, x]) => `<div><dt>${esc(a)}</dt><dd>${esc(x)}</dd></div>`).join("")}</dl>${b.off ? `<p class="sub">${esc(b.off)}</p>` : ""}
      ${P ? (P.ready ? `<div class="mb-qr">${qrSvg(P.url, t("mb_scan"), esc)}<div><p><strong>${esc(t("mb_scan"))}</strong></p><p>${esc(money(P.cents))}</p><p class="sub" role="status">${esc(t("mb_wait"))}</p><p class="sub">${esc(t("mb_how"))}</p></div></div>` : `<p class="sub" role="status">${esc(t("hc_soon"))}</p>`) : ""}
      ${this.off === b.id ? `<div class="inline">${this.box("mb_why", "mb_reason", t("mb_reason_hint"))}${this.btn(`off:${b.id}`, "hx_cancel")}</div>` : `${live ? `<div class="inline">${this.box("mb_cash", "mb_cash", medAmountText(b.left, this.h.places()), true)}${this.btn(`cash:${b.id}`, "hc_cash_all", !P)}</div>` : ""}<div class="acts">${b.left < 0 ? this.btn(`back:${b.id}`, "mb_give", true) : ""}${live && !P ? this.btn(`pay:${b.id}`, "mb_card") : ""}${this.btn(`print:${b.id}`, "hx_print")}${wrong ? this.btn(`why:${b.id}`, "hx_cancel") : ""}</div>`}</li>`;
  }

  /** The page Money. The insurer's answers and the unpaid bills are for who writes bills; the price list for who sets prices. */
  page(notice: string): string {
    const { t, esc, money, num } = this.h, M = this.h.M(), me = this.h.me(), bills = M.can(me, "bill") && !this.h.hidden(), sets = M.can(me, "prices"), owing = bills ? medOwing(M) : [], claims = bills ? this.h.claims() : [], states = [...new Map(claims.map((c) => [c.state, c.word])).entries()], shown = claims.filter((c) => this.state === "all" || c.state === this.state), n = bills ? this.h.unsent() : 0;
    const due = owing.filter((b) => b.left > 0).reduce((s, b) => s + b.left, 0), list = medPrices(M);
    return `<h2>${esc(t("mb_money"))}</h2>${notice}
      ${bills ? this.card("owing", t("mb_unpaid"), `${owing.length ? `<p><strong>${esc(t("hc_owed", { amount: money(due) }))}</strong></p>` : ""}${this.ul(owing.map((b) => this.item(`${this.h.name(b.p)} · ${b.left < 0 ? t("mb_back", { amount: money(-b.left) }) : money(b.left)}`, `${medBillNo(b.id)} · ${this.h.date(b.at)}`, `<button class="secondary" data-act="open:${esc(b.p)}">${esc(t("hc_open_visit"))}</button>`)), "hc_none")}`)
        + this.card("claims", t("mb_claims"), `${n ? `<div class="acts">${this.btn("send", "mb_all", true)}<span class="tag">${esc(num(n))}</span></div>` : ""}${states.length > 1 ? `<div class="acts" role="group" aria-label="${esc(t("mb_claims"))}">${[["all", t("mb_filter_all")] as [string, string], ...states].map(([k, w]) => `<button class="secondary" data-act="mb:state:${esc(k)}" aria-pressed="${this.state === k}">${esc(w)}</button>`).join("")}</div>` : ""}${this.ul(shown.map((c) => this.item(`${c.name} · ${money(c.cents)}`, [c.day, c.more].filter(Boolean).join(" · "), `<span class="tag">${esc(c.word)}</span>`)), "hc_none")}`) : ""}
      ${sets || list.length ? this.card("prices", t("mb_prices"), `${this.ul(list.map((x) => (sets && this.edit === x.code ? `<li class="mb-one"><p><strong>${esc(`${x.what} · ${x.code}`)}</strong></p><div class="inline">${this.box("mb_new", "mb_price", medAmountText(x.cents, this.h.places()), true)}${this.btn(`set:${x.code}`, "hx_save", true)}${this.btn(`gone:${x.code}`, "hd_remove")}</div></li>` : this.item(x.what, x.code, `<span>${esc(money(x.cents))}</span>${sets ? this.btn(`edit:${x.code}`, "mb_change") : ""}`))), sets ? "mb_first" : "hc_none")}${sets ? `${this.prices.html(t, esc, "mb:g", this.bad.map((x) => (x ? t(this.why(x)) : null)))}<div class="acts">${this.btn("add", "hc_add", true)}</div>` : ""}`) : ""}`;
  }
  private why(x: string): string { return x === "double" ? "mb_double" : x === "amount" ? "mb_amount" : x === "whole_number" ? "hc_need_whole" : "hc_need"; }
  private no(why: string, field?: string): void { this.h.say({ level: "error", text: this.h.t(this.why(why)), how: this.h.t(why === "double" ? "mb_code" : field === "f_mb_cash" ? "mb_cash" : why === "amount" ? "mb_price" : why === "whole_number" ? "hc_how_many" : field ? "mb_reason" : "mb_service"), ...(field ? { field } : {}) }); }
  private done(): void { for (const k of ["mb_why", "mb_cash", "mb_new"]) delete this.h.f()[k]; this.bad = []; this.off = this.edit = ""; this.h.say({ level: "success", text: this.h.t("hc_saved") }); }

  /** Typing in one of the tables; false when it was not one of them. */
  input(rest: string, value: string): boolean { return rest.startsWith("mb:g:") && [this.lines, this.prices].some((g) => g?.input(rest.slice(5), value)); }
  /** This part's own buttons; false when the button was not one of them. */
  act(a: string): boolean {
    if (!a.startsWith("mb:")) return false;
    const h = this.h, M = h.M(), me = h.me(), [, k = "", ...rest] = a.split(":"), x = rest.join(":"), p = this.p, b = medBills(M).find((y) => y.id === x);
    if (k === "g") for (const g of [this.lines, this.prices]) g?.act(x);
    else if (k === "open") { this.open = x; this.off = ""; this.pay = null; }
    else if (k === "why") this.off = x; else if (k === "edit") this.edit = x; else if (k === "state") this.state = x;
    else if (k === "make") { const want = (this.lines?.rows ?? []).map((r) => ({ code: r["code"] ?? "", n: /^\d{1,3}$/.test(h.plain(r["n"] ?? "")) ? Number(h.plain(r["n"]!)) : 0 })), r = medBillMake(M, me, p, want); if (r.ok) { this.lines = null; this.open = r.id; this.done(); } else { this.no(r.why === "whole_number" ? "whole_number" : "empty"); } }
    else if (k === "cash" && b) { const typed = h.f()["mb_cash"]?.trim(), c = typed ? medAmount(h.plain(typed), h.places()) : b.left; if (!c || c > b.left) this.no("amount", "f_mb_cash"); else if (M.cash(me, b.id, c).ok) { this.pay = null; this.done(); } }
    else if (k === "off" && b) { const r = medBillOff(M, me, x, h.f()["mb_why"] ?? "", h.sent); if (r.ok) this.done(); else if (r.why === "reason") this.no("empty", "f_mb_why"); else this.off = ""; }
    else if (k === "back" && b) { if (medBillBack(M, me, x).ok) this.done(); }
    else if (k === "pay" && b) this.ask(b);
    else if (k === "print" && b) h.print(this.paper(b));
    else if (k === "send") { h.sendAll(); this.done(); }
    else if (k === "add") { const rows = this.prices.filled(), r = medPricesAdd(M, me, rows.map((y) => ({ code: h.plain(y["code"] ?? ""), what: y["what"] ?? "", cents: medAmount(h.plain(y["price"] ?? ""), h.places()) }))); if (!rows.length) this.no("empty"); else { this.prices = this.newPrices(); const left = rows.filter((_, i) => r.problems[i]); if (left.length) { this.prices.rows = left; } this.done(); this.bad = r.problems.filter((y) => y !== null); if (left.length) this.no(this.bad[0]!); } }
    else if (k === "set") { const c = medAmount(h.plain(h.f()["mb_new"] ?? ""), h.places()); if (c === null) this.no("amount", "f_mb_new"); else if (medPriceSet(M, me, x, c).ok) this.done(); }
    else if (k === "gone") { if (medPriceSet(M, me, x, null).ok) this.done(); }
    h.draw(); return true;
  }
  /** The amount left is asked anew each time; an older code of this bill stops working in the cloud. */
  private ask(b: MedBill): void {
    const h = this.h, no = (why: string): void => { h.say(why === "wait" ? { level: "error", text: h.t("mb_wait"), how: h.t("fd_wait_retry") } : { level: "error", text: h.t("offline"), how: h.t("fd_go_online") }); };
    if (!h.online()) { no("offline"); return; } if (this.busy) return; this.busy = true; const me = h.me();
    void h.pay(b.p, b.id).then((r) => { if (h.me() === me) this.pay = { bill: b.id, url: r.url, cents: r.cents, ready: r.ready !== false }; }, (e: unknown) => { if (h.me() === me) no(e instanceof Error ? e.message : ""); }).then(() => { this.busy = false; h.draw(); });
  }
  /** The paper the person takes home: a receipt once something was paid, else the bill. Services by the place's own words, no illness. */
  paper(b: MedBill): OutDoc {
    const { t, money, num } = this.h, title = t(b.paid.length ? "mb_receipt" : "hc_bill"), said: string[] = [...(b.covered ? [t("mb_insurer", { amount: money(b.covered) })] : []), ...b.paid.map((x) => `${t(x.how === "cash" ? "mb_cash" : "mb_el")}: ${money(x.cents)} · ${this.h.date(x.at)}`), ...(b.off !== null ? [t("hx_off")] : b.left < 0 ? [t("mb_back", { amount: money(-b.left) })] : [`${t("mb_due")}: ${money(b.left)}`])];
    const sections: DocSection[] = [{ heading: `${title} ${medBillNo(b.id)}`, table: { head: [t("mb_service"), t("hc_how_many"), t("mb_total")], rows: [...b.lines.map((l) => [l.what || l.code, num(l.n), money(l.cents)]), [t("mb_total"), "", money(b.cents)]], num: [1, 2] } }, { heading: "", lines: [...said, t("hc_sample")] }];
    return { title, about: [this.h.place(), this.h.name(b.p), this.h.date(b.at)], sections, lang: this.h.lang(), dir: this.h.dir(), file: `${title}-${medBillNo(b.id)}` };
  }
}
