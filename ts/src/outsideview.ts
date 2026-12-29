/** Orders from other sales channels in the Business app (build section 11): the shop answers and prepares them on the same steps, reasons and answer time
 *  as a LynkMarket order (ts/src/market.ts; the cloud is services/outside_orders.py). Handing one over writes an ordinary sale on this device, also
 *  without a connection, so it is counted once. The channel never says who bought. Words: web/market. */
import { MARKET } from "./market.generated.js";
import { mkMayMove, mkShopNext, type MkShopAct, type MkStep } from "./market.js";
import type { MsLook } from "./marketdesk.js";

export interface OtLine { product: string; name: string; qtyMilli: number; price: number }
export interface OtOrder { id: string; channel: string; number: string; step: MkStep; way: "pickup" | "delivery"; cash: boolean; at: number; why: string | null; lines: OtLine[] }
export type OtLook = Pick<MsLook, "t" | "esc" | "money" | "num" | "clock" | "online"> & { currency: string; now: number };
const OT_STEP: Partial<Record<MkStep, string>> = { placed: "trk_placed", accepted: "trk_accepted", ready: "trk_ready", on_the_way: "trk_on_the_way", received: "trk_received", refused: "trk_declined", cancelled: "trk_cancelled", lapsed: "mkd_lapsed", failed: "trk_failed" };
const OT_DO: Partial<Record<MkShopAct, string>> = { accepted: "mkd_accept", refused: "mkd_refuse", ready: "mkd_ready", on_the_way: "mkd_send", failed: "mkd_fail", hand_over: "mkd_hand" };
const OT_WHY: Record<string, string> = { out_of_stock: "mk_out", closed: "mkd_r_closed", too_far: "mkd_r_too_far", other: "mk_v_pic_other", not_found: "mkd_r_not_found", damaged: "mkd_r_damaged", shop_could_not: "mkd_r_shop_could_not", buyer_away: "mkd_r_buyer_away" };
/** A line's price, half a smallest unit rounded up like everywhere (core/market.py line_value). */
export const otLine = (l: OtLine): number => Number((2n * BigInt(l.price) * BigInt(l.qtyMilli) + 1000n) / 2000n);
export const otTotal = (o: OtOrder): number => o.lines.reduce((a, l) => a + otLine(l), 0);

export class OutsideDesk {
  private asking = "";
  /** `sell` writes the sale and its payment on this device. */
  constructor(readonly orders: OtOrder[], private readonly sell: (o: OtOrder, total: number) => void) {}
  get waiting(): number { return this.orders.filter((o) => o.step === "placed").length; }
  /** Orders nobody answered in time end by themselves (the cloud does it; the sandbox does the same). */
  private tick(now: number): void { for (const o of this.orders) if (o.step === "placed" && now >= o.at + MARKET.orders.answer_minutes * 60) o.step = "lapsed"; }
  html(l: OtLook): string {
    this.tick(l.now); const { t, esc } = l;
    return this.orders.map((o) => {
      const next = mkShopNext(o.step, o.way), btn = (act: string, word: string, main: boolean, off: boolean): string => `<button type="button" class="${main ? "primary inline" : "ghost inline"}" data-act="ot:${esc(act)}"${off ? ` disabled data-why="${esc(t("fd_go_online"))}"` : ""}><span>${esc(t(word))}</span></button>`;
      const reasons = o.step === "placed" ? MARKET.orders.refuse_reasons : MARKET.orders.fail_reasons, bad = next[1];
      const does = !next.length ? "" : this.asking === o.id ? `<p>${esc(t("emp_why"))}</p><div class="ms-acts">${reasons.map((r) => btn(`do:${o.id}:${bad}:${r}`, OT_WHY[r] ?? "mk_v_pic_other", false, !l.online)).join("")}</div><div class="ms-acts">${btn("never", "nv_back", false, false)}</div>`
        : `<div class="ms-acts">${btn(`do:${o.id}:${next[0]}`, OT_DO[next[0]!]!, true, !l.online && next[0] !== "hand_over")}${btn(`ask:${o.id}`, OT_DO[bad!]!, false, !l.online)}</div>`;
      return `<section class="card" data-item="outside_order"><h2>${esc(t("mk_from_shop", { shop: o.channel }))}</h2><p><span dir="ltr">${esc(o.number)}</span> · ${esc(t(OT_STEP[o.step] ?? "trk_waiting"))}</p>${o.why ? `<p>${esc(t(OT_WHY[o.why] ?? "mk_v_pic_other"))}</p>` : ""}${o.step === "placed" ? `<p class="ms-due">${esc(t("mkd_answer_by", { time: l.clock(o.at + MARKET.orders.answer_minutes * 60) }))}</p>` : ""}
        <ul class="ms-lines" data-order="fixed" data-why="time_size">${o.lines.map((x) => `<li class="kv"><span>${esc(`${x.name} × ${l.num(x.qtyMilli / 1000, x.qtyMilli % 1000 ? 3 : 0)}`)}</span><strong>${esc(l.money(otLine(x), l.currency))}</strong></li>`).join("")}<li class="kv"><span>${esc(t(o.cash ? "mkd_cash" : "mkd_online"))}</span><strong>${esc(l.money(otTotal(o), l.currency))}</strong></li></ul><p>${esc(t(o.way === "pickup" ? "mk_w_pickup" : "mk_w_delivery"))}</p>${does}</section>`;
    }).join("");
  }
  act(a: string, l: Pick<OtLook, "online" | "now">): void {
    this.tick(l.now); const [k, id, to, why] = a.split(":"), o = this.orders.find((x) => x.id === id); if (k === "never") { this.asking = ""; return; } if (!o) return; if (k === "ask") { this.asking = o.id; return; }
    if (k !== "do" || !mkShopNext(o.step, o.way).includes(to as MkShopAct)) return;
    if (to === "hand_over") { o.step = "received"; this.sell(o, otTotal(o)); return; }
    if (!l.online || mkMayMove(o.step, to as MkStep, "shop") !== null || ((to === "refused" || to === "failed") && !why)) return; o.step = to as MkStep; o.why = why ?? null; this.asking = "";
  }
}
/** Sample orders on the shop's own sample goods; the channels' names are made up. */
export function otSample(goods: readonly { id: string; name: string; price: number }[], now: number): OtOrder[] {
  const g = (i: number): { id: string; name: string; price: number } => goods[i % goods.length]!, line = (i: number, qtyMilli: number): OtLine => ({ product: g(i).id, name: g(i).name, qtyMilli, price: g(i).price });
  return [{ id: "x1", channel: "Sample Eats", number: "A-1042", step: "placed", way: "delivery", cash: false, at: now - 480, why: null, lines: [line(0, 2000), line(2, 1000)] }, { id: "x2", channel: "Sample Web Shop", number: "7731", step: "ready", way: "pickup", cash: true, at: now - 5400, why: null, lines: [line(4, 1000)] }];
}
