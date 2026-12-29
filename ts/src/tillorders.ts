/** Orders from the online shop on the till (used only by ts/src/tillpart.ts): the ones that wait for an answer first, taking or refusing one
 *  with a reason, ready, and handed over on the buyer's own code. The steps and who may take them are LynkMarket's (ts/src/market.ts); the
 *  device only asks, the cloud answers. Words: web/pos (prefix tp_); acts tp:ord…. */
import { MARKET } from "./market.generated.js";
import { mkMayMove } from "./market.js";
import type { MkStep } from "./market.js";
import type { TlRes } from "./tilllive.js";
import type { TyUi } from "./tillday.js";

export interface ToOrder { id: string; code: string; step: MkStep; way: "pickup" | "delivery"; total: number; at: number; lines: readonly { name: string; qty: number }[]; paid: boolean; /** It came through a delivery app the shop is with. */ app?: boolean; /** When it is ready, as the shop promised. */ ready_at?: number }
export interface ToHost {
  /** The shop's online orders; null while the network is away. */ orders?: () => readonly ToOrder[] | null;
  /** Asks the cloud: true when it moved the order. The hand-over code is checked there alone. */ moveOrder?: (id: string, to: MkStep, more: { reason?: string; code?: string; ready_at?: number }) => boolean;
}
const toEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Minutes until an accepted order is ready. */
const TO_WAITS = [10, 20, 30, 45, 60] as const;
const TO_WORK: readonly MkStep[] = ["placed", "accepted", "ready"];

export class TillOrders {
  /** The order that is refused or handed over, the reason, and the buyer's code. */
  private at = ""; private doing: "" | "refuse" | "hand" | "take" = ""; private why = ""; code = "";
  constructor(private readonly h: ToHost, private readonly u: TyUi, private readonly now: () => number) {}
  private t(k: string, v?: Record<string, string | number>): string { return this.u.t(k, v); }
  shut(): void { this.at = ""; this.doing = ""; this.why = ""; this.code = ""; }
  /** How many wait for an answer. */
  waits(): number { return (this.h.orders?.() ?? []).filter((o) => o.step === "placed").length; }
  /** The buyer's code is typed on the device's own keys now. */
  typing(): boolean { return this.doing === "hand"; }
  menuHtml(): string { const n = this.waits(); return this.h.orders ? this.u.btn("open:orders", `${this.t("tp_orders")}${n ? `: ${n}` : ""}`) : ""; }
  html(): string {
    const all = this.h.orders?.() ?? null; if (!all) return `<p class="tp-note">${toEsc(this.t("tp_orders_off"))}</p>`; const L = all.filter((o) => TO_WORK.includes(o.step)).sort((a, b) => TO_WORK.indexOf(a.step) - TO_WORK.indexOf(b.step) || a.at - b.at), x = L.find((o) => o.id === this.at);
    const goods = (o: ToOrder): string => o.lines.map((l) => `${l.name} × ${l.qty}`).join(", "), top = (o: ToOrder): string => `<strong>${toEsc(this.u.money(o.total))}</strong> · ${toEsc(this.t(`tp_h_${o.way === "pickup" ? "collect" : "deliver"}`))} · ${toEsc(this.u.clock(o.at * 1000))}<br><small>${toEsc(goods(o))}</small><br><small>${toEsc(o.code)} · ${toEsc(this.t(o.paid ? "tb_paid" : "tp_ord_cash"))}</small>${o.app ? `<br><small>${toEsc(this.t("tp_ord_app"))}</small>` : ""}${o.ready_at ? `<br><small>${toEsc(this.t("tp_ready_at", { time: this.u.clock(o.ready_at * 1000) }))}</small>` : ""}`;
    if (x && this.doing === "refuse") return `<p>${top(x)}</p><p class="tp-label">${toEsc(this.t("tp_reason"))}</p>${this.u.chips("ordwhy", MARKET.orders.refuse_reasons.map((r) => [r, this.t(`tp_ord_${r}`)] as const), this.why)}<div class="tp-row">${this.u.btn("ordno", this.t("tp_ord_refuse"), "primary", this.why ? "" : "tp_why_reason")}</div>`;
    if (x && this.doing === "take") return `<p>${top(x)}</p><p class="tp-label">${toEsc(this.t("tp_collect_when"))}</p><div class="tp-chips">${TO_WAITS.map((n) => this.u.btn(`ordin:${n}`, this.t("tb_min", { n }))).join("")}</div>`;
    if (x && this.doing === "hand") { const w = toEsc(this.t("tp_ord_code")); return `<p>${top(x)}</p>${this.u.letters() ? `<label class="tp-field"><span>${w}</span><input id="tpOrd" data-tp="ord:code" inputmode="numeric" autocomplete="off" maxlength="6" value="${toEsc(this.code)}" aria-label="${w}" placeholder="${toEsc(this.t("tp_ord_code_eg"))}"></label>` : `<div class="tp-pay"><div class="tp-field"><span>${w}</span><output aria-live="polite">${toEsc(this.code || "–")}</output></div></div>`}<div class="tp-row">${this.u.btn("ordgive", this.t("tp_ord_hand"), "primary")}</div>`; }
    return L.length ? `<ul class="tp-list">${L.map((o) => `<li><span>${top(o)}</span><span class="tb-acts">${o.step === "placed" ? this.u.btn(`ordyes:${o.id}`, this.t("tp_ord_take"), "primary", "", o.code) + this.u.btn(`ordask:${o.id}`, this.t("tp_ord_refuse"), "ghost", "", o.code) : o.step === "accepted" ? this.u.btn(`ordready:${o.id}`, this.t("ready"), "primary", "", o.code) : o.way === "pickup" ? this.u.btn(`ordhand:${o.id}`, this.t("tp_ord_hand"), "primary", "", o.code) : this.u.btn(`ordgo:${o.id}`, this.t("tp_ord_rider"), "primary", "", o.code)}</span></li>`).join("")}</ul>` : `<p class="tp-note">${toEsc(this.t("tp_ord_none"))}</p>`;
  }
  /** Back: from one order to the list; false when the list is what shows. */
  back(): boolean { if (!this.doing) return false; this.shut(); return true; }
  act(k: string, v: string): { r: TlRes } | null {
    if (!k.startsWith("ord")) return null; const ok: TlRes = { ok: true }, no = (why: string): { r: TlRes } => ({ r: { ok: false, why } });
    const move = (id: string, to: MkStep, more: { reason?: string; code?: string; ready_at?: number } = {}): { r: TlRes } => { const o = this.h.orders?.()?.find((x) => x.id === id); if (!o || mkMayMove(o.step, to, to === "received" ? "cloud" : "shop")) return no("tl_why_state"); if (!this.h.moveOrder?.(id, to, more)) return no(to === "received" ? "tl_why_handcode" : "tl_why_state"); this.shut(); return { r: ok }; };
    if (k === "ordin") { const n = Number(v); return TO_WAITS.some((x) => x === n) ? move(this.at, "accepted", { ready_at: this.now() + n * 60 }) : no("tl_why_amount"); } if (k === "ordready") return move(v, "ready"); if (k === "ordgo") return move(v, "on_the_way");
    if (k === "ordyes" || k === "ordask" || k === "ordhand") { this.shut(); this.at = v; this.doing = k === "ordyes" ? "take" : k === "ordask" ? "refuse" : "hand"; return { r: ok }; }
    if (k === "ordwhy") { this.why = v; return { r: ok }; } if (k === "ordno") return this.why ? move(this.at, "refused", { reason: this.why }) : no("tl_why_reason");
    if (k === "ordgive") { const c = this.u.digits(this.code).replace(/\D/g, ""); return c.length === MARKET.orders.code.digits ? move(this.at, "received", { code: c }) : no("tl_why_handcode"); }
    return null;
  }
  input(key: string, value: string): boolean { if (key !== "ord:code") return false; this.code = value.slice(0, 6); return true; }
}
/** Sample orders of the previews, on the shop's own sample goods, and the cloud's answers to them; the code is the sample's. */
export const TO_CODE = "123456";
export function toSample(goods: readonly { name: string; price: number }[], now: number): { list: ToOrder[]; move: (id: string, to: MkStep, more: { code?: string; ready_at?: number }) => boolean } {
  const g = (i: number): { name: string; price: number } => goods[i % goods.length]!, o = (id: string, code: string, step: MkStep, way: ToOrder["way"], ago: number, paid: boolean, ls: [number, number][]): ToOrder => ({ id, code, step, way, paid, at: now - ago * 60, total: ls.reduce((a, [i, n]) => a + g(i).price * n, 0), lines: ls.map(([i, n]) => ({ name: g(i).name, qty: n })) });
  const list = [o("o1", "LOORD-7215-3380-1149", "placed", "pickup", 4, true, [[0, 2], [1, 1]]), o("o2", "LOORD-4408-9172-6059", "placed", "delivery", 11, true, [[2, 3]]), o("o3", "LOORD-1937-5526-8813", "accepted", "pickup", 25, false, [[1, 1], [3, 1]]), { ...o("o4", "LOORD-6602-1849-3378", "placed", "delivery", 2, true, [[0, 1], [2, 1]]), app: true }];
  return { list, move: (id, to, more) => { const x = list.find((y) => y.id === id); if (!x || (to === "received" && more.code !== TO_CODE)) return false; x.step = to; if (more.ready_at) x.ready_at = more.ready_at; return true; } };
}
