/** LynkChat joined with LynkOmni's other services (CHAT, locked 25 December 2026). LynkChat works alone; these small doors connect its
 *  engines to the real ones when a business has them, and each service keeps its own records and rules. Only types are brought in, so
 *  LynkChat never carries another product: LynkStock's holds take the pieces of a shared basket, LynkInv's refund is the one the chat
 *  mirrors, and LynkCRM's yes to offers and its own way to erase a person are the ones LynkChat follows. */
import type { Agreements, DeStock, RefundMirror } from "./chatdeal.js";
import type { LiveShared } from "./chatgroup.js";
import type { Senders, TrPlace } from "./chattrust.js";
import type { CwRes } from "./chatreach.js";
import type { LiveStock } from "./stocklive.js";
import type { LiveInvoices, IvWay, Rate } from "./invlive.js";
import type { LiveCRM } from "./crmlive.js";

/** LynkStock counts whole thousandths of a unit; a basket counts whole pieces. A hold is taken for every line or for none. */
export function cdStock(st: LiveStock, wh: string, prices: (sku: string) => number | null, today: () => string): DeStock {
  const holds = new Map<string, string[]>(), free = (sku: string): number => Math.floor(Math.max(0, st.usable(sku, wh, today())) / 1000);
  return { price: prices, free,
    take(key, lines) { if (holds.has(key)) return true; if (lines.some((l) => free(l.sku) < l.quantity)) return false; const ids = lines.map((l) => st.hold({ ref: key, sku: l.sku, wh, qty: l.quantity * 1000, day: today() }).id!); holds.set(key, ids); return true; },
    give(key) { for (const id of holds.get(key) ?? []) st.release(id, today()); holds.delete(key); } };
}
/** A refund asked for in the chat is LynkInv's own refund; its confirmation, and nothing else, moves the step the customer sees. */
export function cdRefund(inv: LiveInvoices, m: RefundMirror): { ask(customer: string, currency: string, amount: number, way: IvWay, at: number): CwRes; confirm(id: string, yes: boolean, by: string, at: number): CwRes } {
  return {
    ask(customer, currency, amount, way, at) { const r = inv.refund(customer, currency, amount, way); if (!r.ok) return { ok: false, why: r.why! }; m.ask(r.id!, amount, currency, at); return m.partner(r.id!, { ref: `${r.id}:sent`, step: "sent_to_partner", amount: 0, at }).ok ? { ok: true, id: r.id! } : { ok: false, why: "mirror" }; },
    confirm(id, yes, by, at) { const r = inv.confirmRefund(id, yes, by); if (!r.ok) return { ok: false, why: r.why! }; return m.partner(id, { ref: `${id}:end`, step: yes ? "returned" : "refused", amount: m.all.get(id)!.asked, at }); },
  };
}
/** People in LynkCRM with a yes to marketing on chat may get offers here; a no there is a no here. Returns how many said yes. */
export function cdYes(crm: LiveCRM, s: Senders, business: string, zone: (tz: string) => string, at: number): number {
  let n = 0; for (const c of crm.liveContacts()) { if (!s.people.has(c.id)) s.person({ person: c.id, zone: zone(c.tz) }, at); const yes = c.consents.length > 0 && crm.mayContact(c.id, "chat", true);   // nobody asked is nobody who said yes
    s.follow(c.id, business, "offers", yes); if (yes) n++; } return n;
}
/** LynkCRM's record of a person as one of the places "What does this business know about me?" reads and deletes from, by LynkCRM's own rule. */
export const cdCrmPlace = (crm: LiveCRM, business: string, who: string, keep: (id: string) => "law" | "open_order" | null = () => null): TrPlace => ({
  name: "lynkcrm", list: (p) => { const c = crm.contact(p); return c && !c.gone ? [{ id: c.id, business, kind: "contact", at: Date.parse(c.created) / 60_000, keep: keep(c.id) }] : []; },
  remove: (p, ids) => (ids.includes(p) && crm.eraseContact(p, who).ok ? 1 : 0),
});
/** The price both sides said yes to becomes LynkInv's own invoice, once, in the card's currency. The card's price is for everything on the
 *  card, so it is one line; no yes, or a yes that came too late, means no invoice. rate is needed only for a currency other than the books'. */
export function cdAgreed(inv: LiveInvoices, A: Agreements): (id: string, customer: string, by: string, at: number, o?: { tax_bp?: number; rate?: Rate }) => CwRes {
  const done = new Map<string, string>();
  return (id, customer, by, at, o = {}) => {
    const had = done.get(id); if (had) return { ok: true, id: had }; const price = A.price(id, at), a = A.all.get(id); if (price === null || !a) return { ok: false, why: "not_agreed" };
    const t = a.versions.at(-1)!.terms, d = inv.draft({ customer, currency: t.currency, ref: id, lines: [{ text: `${t.quantity} × ${t.what}`, qty: 1000, unit: price, tax_bp: o.tax_bp ?? 0 }], ...(o.rate ? { rate: o.rate } : {}) }, by); if (!d.ok) return { ok: false, why: d.why! };
    const r = inv.issue(d.id!, by); if (!r.ok) { inv.dropDraft(d.id!); return { ok: false, why: r.why! }; } done.set(id, d.id!); return { ok: true, id: d.id! };
  };
}
/** A shared order is one invoice in LynkInv; each person's part is its own payment, and only the provider's yes makes it paid in the chat. */
export function cdShared(inv: LiveInvoices, S: LiveShared, delivery = "Delivery"): { bill(chat: string, customer: string, by: string): CwRes; pay(chat: string, person: string, way: IvWay, by: string): CwRes; answer(receipt: string, yes: boolean, by: string): CwRes } {
  const bills = new Map<string, { no: string; customer: string; currency: string }>(), waits = new Map<string, { chat: string; person: string; amount: number }>();
  return {
    bill(chat, customer, by) {
      const c = S.chats.get(chat), had = bills.get(chat); if (had) return { ok: true, id: had.no }; if (!c?.frozen) return { ok: false, why: "not_agreed" };
      const items = S.basket(chat), rest = c.frozen.reduce((s, x) => s + x.owes, 0) - items.reduce((s, x) => s + x.total, 0), lines = [...items.map((x) => ({ text: `${x.quantity} × ${x.sku}`, qty: 1000, unit: x.total, tax_bp: 0 })), ...(rest ? [{ text: delivery, qty: 1000, unit: rest, tax_bp: 0 }] : [])];
      const d = inv.draft({ customer, currency: c.currency, ref: c.record, lines }, by); if (!d.ok) return { ok: false, why: d.why! }; const r = inv.issue(d.id!, by); if (!r.ok) { inv.dropDraft(d.id!); return { ok: false, why: r.why! }; } if (r.id === "awaiting_approval") return { ok: false, why: "approval" };
      bills.set(chat, { no: r.id!, customer, currency: c.currency }); return { ok: true, id: r.id! };
    },
    pay(chat, person, way, by) {
      const b = bills.get(chat), owes = S.stillOwed(chat).find((x) => x.person === person)?.owes ?? 0; if (!b || owes <= 0) return { ok: false, why: "nothing_owed" }; for (const w of waits.values()) if (w.chat === chat && w.person === person) return { ok: false, why: "waiting" };
      const r = inv.receive({ customer: b.customer, currency: b.currency, amount: owes, way, ref: `${chat}:${person}`, invoices: [b.no] }, by); if (!r.ok) return { ok: false, why: r.why! }; if (way === "cash") return S.paid(chat, person, owes, r.id!); waits.set(r.id!, { chat, person, amount: owes }); return { ok: true, id: r.id! };
    },
    answer(receipt, yes, by) { const w = waits.get(receipt); if (!w) return { ok: false, why: "missing" }; const r = inv.confirmReceipt(receipt, yes, by); if (!r.ok) return { ok: false, why: r.why! }; waits.delete(receipt); return yes ? S.paid(w.chat, w.person, w.amount, receipt) : { ok: true }; },
  };
}
/** What a shop can truly offer on a request: only what it sells and has on its shelf today, at its own price. */
export const cdOffer = (stock: DeStock, items: readonly { sku: string; quantity: number }[]): { sku: string; price: number; quantity: number }[] => items.flatMap((i) => { const price = stock.price(i.sku), quantity = Math.min(i.quantity, stock.free(i.sku)); return price === null || quantity < 1 ? [] : [{ sku: i.sku, price, quantity }]; });
