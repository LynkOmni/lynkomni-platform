/** The seller's one monthly LynkOmni bill on its own page (LL piece 7; owner locked 26 December 2026; section 8; blueprint 64.12.12), on ts/src/sellerbill.ts: every sale on its
 *  own line, a line that is not right can be disputed and the rest is paid meanwhile. The cloud's side is services/seller_bill.py. Words pp_b_ and pp_o_b_ (web/office). */
import type { BookView } from "./bookview.js";
import { LAYOUT_MONEY } from "./layoutmoney.generated.js";
import { lmShare } from "./layoutmoney.js";
import { noticeHtml } from "./errorbox.js";
import { sbBill, sbDispute, sbDue, sbPaid, sbState } from "./sellerbill.js";
import type { SbBill } from "./sellerbill.js";

const bcEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!), BC_DAY = 86400;
export class BillCard {
  b: SbBill | null = null; private open = ""; private ahead = 0; private sales = new Map<string, { what: string; price: number; day: number }>();
  constructor(private v: BookView) {}
  private get now(): number { return this.v.now + this.ahead * BC_DAY; }
  sample(): void {
    const u = this.v.unit(), first = Math.floor(this.v.now / BC_DAY) * BC_DAY, l: [string, string, number, number][] = [["s1", "pp_o_hire", 600, 21], ["s2", "pp_o_hire", 240, 14], ["s3", "pp_o_hall", 180, 9]];
    this.sales = new Map(l.map(([r, what, n, d]) => [r, { what, price: n * u, day: first - d * BC_DAY }])); this.ahead = 0; this.open = ""; this.b = sbBill("me", new Date(first * 1000).toISOString().slice(0, 7), this.v.cur(), l.map(([ref, what, n]) => ({ ref, source: "layout" as const, amount: lmShare(what === "pp_o_hall" ? "E2" : "E1h", n * u) })), first);
  }
  private day(t: number): string { return new Intl.DateTimeFormat(this.v.locale(), { day: "numeric", month: "short", timeZone: "UTC" }).format(t * 1000); }
  html(): string {
    const v = this.v, t = (k: string, x?: Record<string, string | number>): string => v.t(k, x), b = this.b; if (!b) return ""; const m = (n: number): string => bcEsc(v.money(n, b.cur)), state = sbState(b, this.now), due = sbDue(b), end = b.at + LAYOUT_MONEY.bill.stop_days * BC_DAY;
    const say = state === "paid" ? noticeHtml(t, { level: "success", text: t("pp_o_b_paid") }) : state === "late" ? noticeHtml(t, { level: "warning", text: t("pp_o_b_late", { day: this.day(end) }) }) : state === "stopped" ? noticeHtml(t, { level: "warning", text: t("pp_o_b_stop") }) : state === "open" ? `<p class="note">${bcEsc(t("pp_o_b_by", { day: this.day(b.at + LAYOUT_MONEY.bill.grace_days * BC_DAY) }))}</p>` : "";
    const row = (x: SbBill["lines"][number]): string => { const s = this.sales.get(x.ref)!; return `<li class="pp-part"><div><span><strong>${bcEsc(t(s.what))}</strong><br><span class="note">${bcEsc(`${this.day(s.day)} · ${v.money(s.price, b.cur)}`)}</span></span><b>${m(x.amount)}</b></div>${x.state === "disputed" ? `<p class="note">${bcEsc(t("pp_o_b_wait"))}</p>` : this.open === x.ref ? `${v.field("sb_why", "pp_o_b_why", t("pp_o_b_eg"))}${v.acts(v.btn(`sbsend:${x.ref}`, "of_send_open", "primary") + v.btn("sbask:", "pp_s_not"))}` : b.paid ? "" : v.acts(v.btn(`sbask:${x.ref}`, "pp_o_b_ask"))}</li>`; };
    return v.section(t("pp_o_b_h"), `<p class="note">${bcEsc(t("pp_o_b_how"))}</p><ul class="pp-parts">${b.lines.map(row).join("")}</ul><div class="pp-due"><span>${bcEsc(t("pp_o_b_due"))}</span><strong>${m(due)}</strong></div>${say}${v.acts((due ? v.btn("sbpay", "of_do_pay_all", "primary") : "") + v.btn("sbdays", "pp_o_b_try"))}<p class="note">${bcEsc(t("pp_o_test"))}</p>`);
  }
  act(k: string, x: string[]): boolean {
    if (!k.startsWith("sb")) return false; const b = this.b, v = this.v; if (!b) return true; if (!v.manages()) { v.said({ ok: false, why: "not_allowed" }); return true; }
    if (k === "sbask") { this.open = x[0] ?? ""; v.f["sb_why"] = ""; } if (k === "sbdays") this.ahead += 20; if (k === "sbpay" && sbDue(b)) this.b = sbPaid(b, `b${Object.keys(b.answers).length}`, sbDue(b));
    if (k === "sbsend") { const why = (v.f["sb_why"] ?? "").trim(); if (why) { this.b = sbDispute(b, x[0]!, why); this.open = ""; } else v.note = { ok: false, text: v.t("pp_o_b_why") }; } return true;
  }
}
