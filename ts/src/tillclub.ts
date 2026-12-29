/** Regular customers at the till (used only by ts/src/tillpart.ts): selling, topping up and reading a gift card, and the shop's own points
 *  programme on LynkRewards' engine (ts/src/rewardslive.ts, given by the device): joining with the customer's yes, the points they have,
 *  what this sale gives, and a reward taken off the basket. A gift card holds money the shop owes, never a sale; nothing is on it before
 *  the money is there. Points are written once per sale, also when it was made offline. Words: web/pos (prefix tp_); acts tp:…. */
import type { TillCart } from "./tillcart.js";
import type { LiveRewards } from "./rewardslive.js";
import type { TlRes } from "./tilllive.js";
import type { TyUi } from "./tillday.js";

export interface TcHost {
  /** The shop's points programme on this device; null while it is not there. */ rewards?: () => LiveRewards | null;
  /** What each reward takes off the basket, in the shop's money. */ rewardOff?: Readonly<Record<string, number>>; today?: () => string;
  /** Money for a gift card: cash is there at once, anything else when its provider confirms. The device records it. */ giftPay?: (way: string, amount: number, code: string, more: boolean, done: (ok: boolean) => void) => void; giftWays?: () => readonly (readonly [string, string])[];
}
export const TC_VIEWS: Readonly<Record<string, string>> = { gift: "tp_gift", club: "tp_club" };
const tcEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), tcFive = (c: string): string => c.replace(/(\d{5})(?=\d)/g, "$1 ");

export class TillClub {
  /** The card's number being typed. */
  code = ""; private way = "cash"; private wait: { code: string; amount: number } | null = null; private told = ""; private bad = false; private scored = new Set<string>(); private back = new Set<string>(); private taken: Record<string, string[]> = {};
  constructor(private readonly cart: TillCart, private readonly h: TcHost, private readonly u: TyUi) {}
  private t(k: string, v?: Record<string, string | number>): string { return this.u.t(k, v); }
  private R(): LiveRewards | null { return this.h.rewards?.() ?? null; }
  private day(): string { return this.h.today?.() ?? "1970-01-01"; }
  shut(): void { this.code = ""; this.told = ""; this.bad = false; }
  start(): void { this.shut(); this.way = "cash"; }
  /** The name of a reward's part of the price, for the basket. */
  nameOf(offer: string): string | null { return offer.startsWith("rw:") ? this.t("tp_reward") : null; }

  /** Finished sales give their points and use up their rewards, goods that came back take them away: each once. */
  settle(): void {
    const R = this.R(); if (!R) return; const d = this.day();
    for (const s of this.cart.till.sales) if (s.state === "done" && !s.practice && !this.scored.has(s.id)) { this.scored.add(s.id); for (const v of this.taken[s.id] ?? []) R.use(v, s.id, d); if (s.buyer) R.sale(s.id, s.buyer.id, s.total!.total, d, s.by); }
    for (const r of this.cart.till.refunds) if (r.sale && !this.back.has(r.id)) { this.back.add(r.id); R.refund(r.sale, r.amount, d); }
  }
  private points(n: number): string { return `${this.t("tp_club")}: ${n}`; }
  private gives(total: number): number { const p = this.R()?.programme.points; return p ? Math.floor(total / p.every) * p.give : 0; }
  /** Under the lines of the basket: what the customer has, and what this sale gives, before anything is paid. */
  saidHtml(): string { this.settle(); const s = this.cart.sale(), R = this.R(), m = s?.buyer && R?.of(s.buyer.id); if (!s || !m || !R) return ""; const total = this.cart.worked()?.total ?? 0; return `<p class="tp-said">${tcEsc(this.points(R.balance(s.buyer!.id, this.day())))} · ${tcEsc(this.t("tp_points_now", { n: this.gives(total) }))}</p>`; }
  menuHtml(basket: boolean): string { return basket ? (this.h.rewards && this.cart.sale()?.lines.length ? this.u.btn("open:club", this.t("tp_club")) : "") : this.h.giftPay ? this.u.btn("open:gift", this.t("tp_gift")) : ""; }

  html(view: string): string {
    const C = this.cart, T = C.till, note = (w: string): string => `<p class="tp-note">${tcEsc(w)}</p>`;
    if (view === "gift") {
      const w = tcEsc(this.t("tp_gift_no")), c = this.clean(), known = c in T.gifts;
      if (this.wait) return `<p><strong>${tcEsc(this.u.money(this.wait.amount))}</strong> · ${tcEsc(tcFive(this.wait.code))}</p>${note(this.t("tp_gift_wait"))}`;
      return `${this.told ? `<p class="${this.bad ? "tp-note" : "tp-label"}" role="status">${tcEsc(this.told)}</p>` : ""}${this.u.letters() ? `<label class="tp-field"><span>${w}</span><input id="tpGift" data-tp="club:code" inputmode="numeric" autocomplete="off" value="${tcEsc(this.code)}" aria-label="${w}" placeholder="${tcEsc(this.t("tp_credit_eg"))}"></label>` : ""}${note(this.t("tp_gift_rule"))}${known ? `<p class="tp-label">${tcEsc(this.t("tp_gift_left", { x: this.u.money(T.stored[c] ?? 0) }))}</p>` : ""}${this.u.sum("tp_part", 5000)}${this.u.chips("giftway", (this.h.giftWays?.() ?? []), this.way)}<div class="tp-row">${this.u.btn("giftok", this.t("tp_gift_sell"), "primary")}${this.u.letters() ? this.u.btn("giftread", this.t("tp_gift_read")) : ""}</div>`;
    }
    const s = C.sale(), R = this.R(); if (!R) return note(this.t("loading")); if (!s?.buyer) return `${note(this.t("tp_club_who"))}<div class="tp-row">${this.u.btn("open:buyer", this.t("tp_buyer"), "primary")}</div>`;
    const id = s.buyer.id, m = R.of(id), d = this.day(); if (!m) return `<p><strong>${tcEsc(s.buyer.name)}</strong></p>${note(this.t("tp_club_rule"))}<div class="tp-row">${this.u.btn("clubjoin", this.t("tp_club_join"), "primary")}</div>`;
    const have = R.balance(id, d), total = C.worked()?.total ?? 0, on = this.taken[s.id] ?? [], L = R.programme.rewards ?? [], mine = R.mine(id, d).filter((v) => !on.includes(v.id) && L.some((r) => r.name === v.what));
    const row = (what: string, small: string, act: string, off: string): string => `<li><span><strong>${tcEsc(what)}</strong>${small ? `<br><small>${tcEsc(small)}</small>` : ""}</span>${this.u.btn(act, this.t("tp_use"), "ghost", off, what)}</li>`, off = (r: string): number => this.h.rewardOff?.[r] ?? 0;
    return `<p><strong>${tcEsc(s.buyer.name)}</strong> · ${tcEsc(this.points(have))} · ${tcEsc(this.t("tp_points_now", { n: this.gives(total) }))}</p><ul class="tp-list">${mine.map((v) => { const r = L.find((x) => x.name === v.what)!; return row(`${this.t("tp_reward")}: ${this.u.money(-off(r.id))}`, "", `clubuse:${v.id}`, total < off(r.id) ? "tp_why_small" : ""); }).join("")}${L.map((r) => row(`${this.t("tp_reward")}: ${this.u.money(-off(r.id))}`, this.points(r.cost), `clubtake:${r.id}`, have < r.cost ? "tp_why_points" : total < off(r.id) ? "tp_why_small" : "")).join("")}</ul>`;
  }
  private clean(): string { return this.u.digits(this.code).replace(/\D/g, ""); }
  act(k: string, v: string): { r: TlRes; view?: string; said?: string } | null {
    const C = this.cart, T = C.till, ok: TlRes = { ok: true }, no = (why: string): { r: TlRes } => ({ r: { ok: false, why } }), R = this.R(), s = C.sale();
    if (k === "giftway") { this.way = v; return { r: ok }; }
    if (k === "giftread") { const c = this.clean(); if (!(c in T.gifts)) return no("tl_why_gift"); this.told = this.t("tp_gift_left", { x: this.u.money(T.stored[c] ?? 0) }); this.bad = false; return { r: ok }; }
    if (k === "giftok") {
      const typed = this.clean(), more = !!typed, n = this.u.typed(), by = this.u.who(); if (more && !(typed in T.gifts)) return no("tl_why_gift"); if (!n) return { r: { ok: false, why: "" } }; const code = more ? typed : this.u.code(), way = this.way; this.wait = { code, amount: n };
      this.h.giftPay!(way, n, code, more, (good) => { this.wait = null; const r = good ? T.giftIn(code, n, by) : { ok: false }; this.bad = !r.ok; this.code = ""; this.told = r.ok ? this.t("tp_gift_ok", { c: tcFive(code), x: this.u.money(T.stored[code] ?? 0) }) : this.t("tp_gift_no_pay"); }); return { r: ok, view: "gift" };
    }
    if (k === "clubjoin") { if (!R || !s?.buyer) return no("tl_why_state"); const r = R.join(s.buyer.id, s.buyer.name, true, this.day()); return { r: r.ok ? ok : { ok: false, why: "tl_why_state" } }; }
    if (k === "clubtake" || k === "clubuse") {
      if (!R || !s?.buyer || s.state !== "open") return no("tl_why_state"); const d = this.day(), L = R.programme.rewards ?? [], v0 = k === "clubuse" ? R.mine(s.buyer.id, d).find((x) => x.id === v) : null, r = v0 ? L.find((x) => x.name === v0.what) : L.find((x) => x.id === v), off = this.h.rewardOff?.[r?.id ?? ""] ?? 0; if (!r || !off || (k === "clubuse" && !v0)) return no("tl_why_state");
      if ((C.worked()?.total ?? 0) < off) return no("tl_why_small"); let id = v0?.id ?? ""; if (!id) { const x = R.redeem(s.buyer.id, r.id, d); if (!x.ok) return no("tl_why_points"); id = x.id!; }
      const code = `RW${s.id}${id}`.replace(/[^A-Za-z0-9]/g, "").toUpperCase(); T.shop.offers.push({ id: `rw:${id}`, kind: "spend", from: 0, to: Number.MAX_SAFE_INTEGER, least: off, off, own: true, code }); const x = T.code(s.id, code); if (x.ok) (this.taken[s.id] ??= []).push(id); return { r: x, view: "", said: "tp_ok_held" };
    }
    return null;
  }
  input(key: string, value: string): boolean { if (key !== "club:code") return false; this.code = value.slice(0, 16); this.told = ""; return true; }
}
