/** What stands beside the price of something booked, on the page (LynkBooking section 8; blueprint 64.12.12): the page's side of services/booking_money.py. The insurer's cover to cancel for any
 *  reason, paying in parts through a licensed lender, and a gift. Their prices and answers are only ever the partners' own; nothing is chosen for the person, and nothing is asked before
 *  their yes. Every full page draws these boxes from here. Words bc_bm_, bc_f_parts, bc_f_v_ and bc_gift (web/bookcust). */
import type { BdAnswer } from "./bookcloud.js";

export interface MnCover { price: number; name: string; most: number; state: "chosen" | "asked" | "on" | "refused" | "ended" | "claimed" | "settled" | "denied"; back: number; claim: number; returned?: boolean }
export interface MnLoan { name: string; n: number; each: number; total: number; state: "asked" | "yes" | "no" | "late" }
/** What the cloud says of one order. */
export interface MnCard { cover?: MnCover; loan?: MnLoan }
export interface MnPlan { id: string; name: string; n: number; each: number; total: number }
interface MnWays { cover: { price: number; most: number; name: string } | null; plans: MnPlan[] }
export interface MnHost { tell: (order: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer | null>; go: (order: string, op: string, a: Record<string, unknown>) => Promise<BdAnswer | null>; card: (order: string) => MnCard | undefined; /** A payment that was asked for counts no more. */ stale: (order: string) => void }
export interface MnLook { t: (k: string, v?: Record<string, string>) => string; e: (s: string) => string; num: (n: number) => string; money: (n: number) => string; btn: (act: string, word: string, kind?: string) => string; info: (text: string, level?: "info" | "warning" | "success", more?: object) => string; radios: (name: string, label: string, on: string | null, l: readonly (readonly [string, string])[]) => string }

/** The cover as a line of the price, for the mirror of an order. */
export const mnLine = (c: MnCard | undefined): { amount: number; insurer: string } | null => (c?.cover ? { amount: c.cover.price, insurer: c.cover.name } : null);
/** The cover's price, once it was paid with the order. */
export const mnPaid = (c: MnCard | undefined): number => (c?.cover && c.cover.state !== "chosen" ? c.cover.price : 0);
export const mnOwed = (c: MnCard | undefined): number => (c?.cover && !c.cover.returned ? c.cover.back : 0);
export const mnBack = (c: MnCard | undefined): number => (c?.cover?.returned ? c.cover.back : 0);

/** What is owed of a gift: it comes back as a gift. The rest goes to the card or phone it came from. */
export const mnGiftOwed = (o: { owed: number; paid: readonly { amount: number; how: string }[]; back: readonly { amount: number; ref: string }[] }): number => { const sum = (l: readonly { amount: number }[]): number => l.reduce((n, p) => n + p.amount, 0); return Math.max(0, Math.min(o.owed, sum(o.paid.filter((p) => p.how === "gift")) - sum(o.back.filter((p) => /^(gift|back):/.test(p.ref))))); };
/** The presses of these boxes. */
export const MN_ACTS: readonly string[] = ["mncover", "mnlend", "mnback"];

export class MoneyCloud {
  private offered = new Map<string, MnWays>(); /** Gifts that stay with the person: each code is shown once, here. */ private codes = new Map<string, { code: string; amount: number }[]>();
  /** They said no to the cover: until then neither answer is chosen. */ private none = new Set<string>();
  constructor(private h: MnHost) {}
  /** What the partners offer for this order; true: there is something to choose before paying. */
  async look(id: string): Promise<boolean> { const r = await this.h.tell(id, "ways", { order: id }); if (!r) { this.offered.delete(id); return false; } const w = { cover: r["cover"] as MnWays["cover"], plans: r["plans"] as MnPlan[] }; this.offered.set(id, w); return !!w.cover || !!w.plans.length; }
  /** What a gift is worth here; 0: it is none. */
  async worth(any: string, code: string, currency: string): Promise<number> { const r = await this.h.tell(any, "gift_worth", { code, currency }); return r ? (r["amount"] as number) : 0; }
  /** The gift pays what it can; what is over stays on a new code. */
  async gift(id: string, code: string): Promise<boolean> { this.h.stale(id); const r = await this.h.go(id, "order_gift", { order: id, code }); if (r?.["gift"]) this.keep(id, [{ code: r["gift"] as string, amount: r["left"] as number }]); return !!r; }
  private keep(id: string, l: { code: string; amount: number }[]): void { this.codes.set(id, [...(this.codes.get(id) ?? []), ...l]); }
  /** One of the presses of these boxes; null: it is not one. */
  async act(id: string, k: string, v: string): Promise<boolean | null> {
    if (k === "mncover") { if (v === "yes") this.none.delete(id); else this.none.add(id); if (v !== "yes" && this.h.card(id)?.cover?.state !== "chosen") return true; const w = this.offered.get(id)?.cover; if (v === "yes" && !w) return false; this.h.stale(id); const r = await this.h.go(id, "cover", { order: id, price: v === "yes" ? w!.price : null }); await this.look(id); return !!r; }
    if (k === "mnlend") { this.h.stale(id); return !!(await this.h.go(id, "lend", { order: id, plan: v, yes: true })); }
    if (k === "mnback") { const r = await this.h.go(id, "gift_return", { order: id }); if (r) this.keep(id, r["gifts"] as { code: string; amount: number }[]); return !!r; }
    return null;
  }
  waits(id: string): boolean { return this.h.card(id)?.loan?.state === "asked"; }

  // ---- the boxes
  /** Before it is paid, above the pay button. `fresh`: nothing was paid yet. */
  held(id: string, total: number, fresh: boolean, u: MnLook): string {
    const c = this.h.card(id), w = this.offered.get(id), L = c?.loan, on = c?.cover?.state === "chosen" ? c.cover : null, x = on ?? w?.cover; if (L?.state === "asked") return this.gifts(id, u) + u.info(u.t("bc_f_parts_wait", { name: L.name }));
    const cover = fresh && x ? `<section class="bc-card"><h2 class="bc-g">${u.e(u.t("bc_f_v_cancel"))}</h2><p class="bc-sub">${u.e(u.t("bc_st_cover_how", { most: u.money(x.most) }))}</p><p class="bc-sub" data-names="off">${u.e(x.name)}</p>${u.radios("mncover", u.t("bc_f_v_cancel"), on ? "yes" : this.none.has(id) ? "no" : null, [["yes", `${u.t("bc_f_v_yes")} (${u.money(x.price)})`], ["no", u.t("bc_f_v_no")]])}</section>` : "";
    return `${this.gifts(id, u)}${L?.state === "no" || L?.state === "late" ? u.info(u.t("bc_bm_loan_no", { name: L.name }), "warning") : ""}${cover}`;
  }
  /** Below the pay button: paying in parts through a lender. */
  lend(id: string, total: number, fresh: boolean, u: MnLook): string {
    if (this.waits(id) || this.h.card(id)?.cover?.state === "chosen") return ""; const plans = fresh ? this.offered.get(id)?.plans ?? [] : [];
    return plans.length ? `<section class="bc-card"><h2 class="bc-g">${u.e(u.t("bc_f_parts"))}</h2><p class="bc-sub">${u.e(u.t("bc_f_parts_who", { name: plans[0]!.name }))}</p><div data-order="fixed" data-why="time_size">${plans.map((p) => `<div class="bc-card"><strong>${u.e(u.t("bc_f_parts_each", { n: u.num(p.n), each: u.money(p.each) }))}</strong><p>${u.e(p.total > total ? u.t("bc_f_parts_cost", { total: u.money(p.total), more: u.money(p.total - total) }) : u.t("bc_f_parts_same", { total: u.money(p.total) }))}</p>${u.btn(`mnlend:${p.id}`, u.t("bc_f_parts_ask", { name: p.name }), "secondary")}</div>`).join("")}</div></section>` : "";
  }
  /** On the ticket, and once it was cancelled. `gifted`: money of a gift that waits to come back. */
  ticket(id: string, gifted: boolean, u: MnLook): string {
    const { cover: c, loan: L } = this.h.card(id) ?? {}, x = c ? { name: c.name, most: u.money(c.most), amount: u.money(c.back || c.claim) } : null, say: Record<MnCover["state"], [string, "info" | "warning" | "success"] | null> = { chosen: null, asked: ["bc_f_parts_wait", "info"], on: ["bc_bm_on", "success"], refused: ["bc_bm_refused", "warning"], ended: c?.back ? ["bc_bm_ended", "info"] : null, claimed: ["bc_bm_claimed", "info"], settled: ["bc_bm_settled", "success"], denied: ["bc_bm_denied", "warning"] }, s = c && say[c.state];
    return `${this.gifts(id, u)}${s ? u.info(u.t(s[0], x!), s[1], c!.state === "denied" ? { how: u.t("bc_bm_denied_how", x!) } : {}) : ""}${L?.state === "yes" ? u.info(u.t("bc_bm_loan_yes", { name: L.name, n: u.num(L.n), each: u.money(L.each) })) : ""}${gifted ? `${u.info(u.t("bc_bm_gift_back"))}<div class="bc-acts">${u.btn("mnback", u.t("bc_bm_gift_take"), "primary")}</div>` : ""}`;
  }
  /** What cancelling now would bring from the insurer. */
  helps(id: string, fee: number, now: number, from: number, late: number): number { const c = this.h.card(id)?.cover; return c?.state === "on" && now <= from - late ? Math.min(fee, c.most) : 0; }
  private gifts(id: string, u: MnLook): string { const l = this.codes.get(id) ?? []; return l.map((g) => `${u.info(u.t("bc_gift_over", { amount: u.money(g.amount) }), "success")}<p class="bc-big" dir="ltr" data-names="off">${u.e(g.code)}</p>`).join(""); }
}
