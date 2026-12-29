/** What a selling device writes down when its shared selling part (ts/src/tillpart.ts) gives store credit, takes it, is paid in parts or
 *  moves cash: the contract's own events, the same on every device. Paying in parts is a deposit until the goods are handed over
 *  (DepositTaken, DepositSettled), then the sale is recorded. Cash that goes to the safe, out or in has no event yet: it stays in the
 *  till's own log. */
import type { TillCart } from "./tillcart.js";
import type { TpHost } from "./tillpart.js";

export interface TdHost {
  emit: (type: string, payload: Record<string, unknown>) => void; currency: () => string; id: () => string; /** One digit, 0 to 9, that nobody can guess. */ digit: () => number;
  /** Records the sale that is in the basket now, as after any payment. */ record: () => { sale_id: string };
  /** The goods of a payment in parts are handed over: their sale is recorded beside whatever is being sold. */ handed: () => void;
  /** Goods go on the shelf again. */ shelf: (sku: string, qty: number) => void;
  /** Cash for a gift card is in the drawer at once; anything else is asked of its provider, and only the answer counts. */ gift: (way: string, amount: number, done: (ok: boolean) => void) => void;
  /** Store credit paid something: the device goes on to the receipt, or to what is left. */ paid: () => void;
  drawer: { cash: () => number; add: (n: number) => void; auto?: boolean };
}
export function tillDoors(cart: TillCart, d: TdHost): Pick<TpHost, "code" | "gaveCredit" | "usedCredit" | "later" | "drawer" | "nothing" | "giftPay"> {
  const credits: Record<string, string> = {}, cards: Record<string, string> = {}, deposits: Record<string, { id: string; amount: number }[]> = {}, money = (): { currency: string } => ({ currency: d.currency() });
  return {
    code: () => { let c = ""; do c = Array.from({ length: 10 }, () => String(d.digit())).join(""); while (c in cart.till.stored); return c; },
    gaveCredit: (code, amount, sku, qty, why) => { credits[code] ??= d.id(); d.emit("StoreCreditIssued", { credit_id: credits[code], customer_id: d.id(), amount, ...money(), reason: "return" }); if (sku && why !== "damaged") d.shelf(sku, qty); },
    usedCredit: (code, amount) => { d.record(); d.emit("VoucherRedeemed", { redemption_id: d.id(), voucher_id: credits[code] ?? cards[code] ?? d.id(), amount, ...money() }); d.paid(); },
    nothing: () => { d.record(); d.paid(); },
    giftPay: (way, amount, code, more, done) => { d.gift(way, amount, (ok) => { if (ok) d.emit("GiftCardSold", { card_id: (cards[code] ??= d.id()), amount, ...money(), method: way, top_up: more }); done(ok); }); },
    later: {
      took: (sale, amount) => { const id = d.id(); (deposits[sale] ??= []).push({ id, amount }); d.emit("DepositTaken", { deposit_id: id, for: "layaway", amount, ...money(), method: "cash" }); d.drawer.add(amount); },
      ended: (sale, how) => {
        if (how === "done") { const now = cart.id; cart.id = sale; d.handed(); cart.id = now; }
        for (const x of deposits[sale] ?? []) { d.emit("DepositSettled", { settlement_id: d.id(), deposit_id: x.id, outcome: how === "done" ? "applied" : "returned_cash", amount: x.amount, ...money() }); if (how === "back") d.drawer.add(-x.amount); } delete deposits[sale];
      },
    },
    drawer: { cash: d.drawer.cash, moved: (kind, amount) => { d.drawer.add(kind === "in" ? amount : -amount); }, ...(d.drawer.auto ? { auto: true } : {}) },
  };
}
