/** Payouts with every order behind them, for the shop (LynkMarket options, piece 11): the same rule as core/market_pay.py payout_orders;
 *  contract/vectors/market.v1.json (payouts) proves both agree. Only the payment partner's report fills it; LynkOmni holds no money. */
import type { MsLook } from "./marketdesk.js";

export interface MpoPay { id: string; expected_on: string; amount: number; currency: string; state: string; day: string }
export interface MpoLine { ref: string; amount: number; provider_fee: number; lynkomni_part: number; payout: string | null }
export interface MpoOrder { ref: string | null; order: string; paid: number }
export interface MpoRow { order: string; paid: number; fee: number; part: number; left: number }
export interface MpoAll { payouts: (MpoPay & { rows: MpoRow[]; other: number })[]; waiting: { order: string; paid: number }[] }

export function mpoOrders(payouts: readonly MpoPay[], lines: readonly MpoLine[], orders: readonly MpoOrder[]): MpoAll {
  const by = new Map(orders.filter((o) => o.ref).map((o) => [o.ref!, o])), known = new Set(payouts.map((p) => p.id)), done = new Set(lines.filter((l) => l.payout !== null && known.has(l.payout)).map((l) => l.ref));
  return { payouts: [...payouts].reverse().map((p) => {
    const rows = lines.filter((l) => l.payout === p.id && by.has(l.ref)).map((l) => ({ order: by.get(l.ref)!.order, paid: l.amount, fee: l.provider_fee, part: l.lynkomni_part, left: l.amount - l.provider_fee - l.lynkomni_part }));
    return { ...p, rows, other: p.amount - rows.reduce((a, r) => a + r.left, 0) };
  }), waiting: orders.filter((o) => o.ref === null || !done.has(o.ref)).map((o) => ({ order: o.order, paid: o.paid })) };
}

/** codeOf: the code people read and whether the order can be opened here. day: a written date. */
export function mpoHtml(all: MpoAll, currency: string, open: string, o: MsLook, codeOf: (order: string) => { code: string; here: boolean }, day: (iso: string) => string): string {
  const { t, esc } = o, name = (id: string): string => { const c = codeOf(id); return c.here ? `<button type="button" class="link" data-act="ms:open:${esc(id)}">${esc(c.code)}</button>` : `<bdi>${esc(c.code)}</bdi>`; };
  const one = (p: MpoAll["payouts"][number]): string => {
    const state = t(p.state === "arrived" ? "mkd_s_arr" : p.state === "late" ? "mkd_s_late_pay" : "mkd_s_exp", { day: day(p.day) }), on = open === p.id, m = (n: number): string => o.money(n, p.currency);
    const rows = p.rows.map((r) => `<li class="kv"><span class="ms-stack">${name(r.order)}<span class="sub">${esc(m(r.paid))}</span><span class="sub">${esc(t("mkd_s_took", { amount: m(r.fee) }))}</span><span class="sub">${esc(t("mkd_s_ours", { amount: m(r.part) }))}</span></span><strong>${esc(m(r.left))}</strong></li>`).join("");
    return `<section class="card" data-payout="${esc(p.id)}"><h2>${esc(m(p.amount))}</h2><p>${esc(state)}</p>${rows || p.other ? `<button type="button" class="ghost inline" data-act="ms:payout:${esc(p.id)}" aria-expanded="${on}"><span>${esc(t("mkd_s_see"))}</span></button>` : ""}${on ? `<ul class="ms-lines" data-order="fixed" data-why="time_size">${rows}${p.other ? `<li class="kv"><span>${esc(t("mkd_s_other"))}</span><strong>${esc(m(p.other))}</strong></li>` : ""}</ul>` : ""}</section>`;
  };
  const waits = all.waiting.map((w) => `<li class="kv">${name(w.order)}<strong>${esc(o.money(w.paid, currency))}</strong></li>`).join("");
  return `${all.payouts.map(one).join("") || `<div class="card"><p>${esc(t("sf_no_payouts"))}</p></div>`}${waits ? `<section class="card"><h2>${esc(t("mkd_s_next"))}</h2><p class="sub">${esc(t("mkd_s_next_note"))}</p><ul class="ms-lines" data-order="fixed" data-why="time_size">${waits}</ul></section>` : ""}<p class="sub">${esc(t("mkd_s_hand"))}</p>`;
}
