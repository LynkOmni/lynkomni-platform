/** A buyer's orders between paying and receiving (section 7; blueprint 104.7): the same moves as the cloud's order service
 *  (services/market.py), for the pages and their sandbox. Paid only on the provider's answer, received only on the buyer's own code,
 *  owed back at once when an order that was paid ends. Every run is proven against the cloud's own answers:
 *  contract/vectors/market-orders.v1.json (`python3 tools/market_order_vectors.py`). */
import { MARKET } from "./market.generated.js";
import { mkMayMove, mkOwedBack } from "./market.js";
const MOR = MARKET.orders, MO_MIN = 60;
/** The word a tracker knows a step by (catalog/tracking.v1.json market_order). */
export const moTrack = (o, step = o.step) => (step === "ready" && o.way === "delivery" ? "prepared" : step === "lapsed" ? "cancelled" : step === "payment_failed" ? "failed" : step);
export class MarketOrders {
    dice;
    moved;
    all = new Map();
    /** `moved` hears every step as it is reached; `dice` gives a whole number below its argument, unguessable outside tests. */
    constructor(dice, moved = () => undefined) {
        this.dice = dice;
        this.moved = moved;
    }
    to(o, step, at) {
        o.step = step;
        this.moved(o, moTrack(o), at);
        if (!MOR.steps[step].to.length && step !== "received") {
            o.code = null;
            this.owe(o);
        }
    }
    owe(o) { if (mkOwedBack(o.paid, o.step) && o.refund === "none")
        o.refund = "due"; }
    place(id, way, cash, total, at) {
        const have = this.all.get(id);
        if (have)
            return have; // the same tap twice is one order
        if (cash && !MARKET.ways[way]?.cash)
            throw new Error("cash_not_here");
        const o = { id, way, cash, total, step: cash ? "placed" : "waiting_payment", at, placedAt: cash ? at : null, paid: 0, refund: "none", payment: cash ? null : "asked", code: null, tries: 0, receivedAt: null };
        this.all.set(id, o);
        this.moved(o, moTrack(o), at);
        return o;
    }
    /** The provider's answer, once: money for an order that already ended is owed back at once. */
    paid(o, ok, at) {
        if (o.payment !== "asked")
            return;
        o.payment = ok ? "confirmed" : "failed";
        if (!ok) {
            if (o.step === "waiting_payment")
                this.to(o, "payment_failed", at);
            return;
        }
        o.paid = o.total;
        if (o.step !== "waiting_payment") {
            this.owe(o);
            return;
        }
        o.placedAt = at;
        this.to(o, "placed", at);
    }
    /** Moves an order; null when done, else why not. */
    move(o, to, who, at) {
        const no = mkMayMove(o.step, to, who) ?? (to === "on_the_way" && o.way !== "delivery" ? "not_now" : null);
        if (no)
            return no;
        this.to(o, to, at);
        return null;
    }
    /** The buyer's own code: shown once the order is ready or on its way; asking again gives a new one and ends the old. */
    showCode(o) {
        if (o.way === "online" || (o.step !== "ready" && o.step !== "on_the_way"))
            return null;
        o.tries = 0;
        o.code = Array.from({ length: MOR.code.digits }, () => String(this.dice(10))).join("");
        return o.code;
    }
    /** Received, only on the buyer's code. */
    handOver(o, code, at) {
        if (mkMayMove(o.step, "received", "cloud") || (o.way === "delivery" && o.step !== "on_the_way"))
            return { ok: false, why: "not_now" };
        if (!o.code)
            return { ok: false, why: "no_code" };
        if (o.tries >= MOR.code.most_tries)
            return { ok: false, why: "locked" };
        if (code !== o.code) {
            o.tries += 1;
            return { ok: false, why: "wrong", left: MOR.code.most_tries - o.tries };
        }
        o.code = null;
        o.receivedAt = at;
        this.to(o, "received", at);
        return { ok: true };
    }
    /** The minute clock: an order the shop never answered ends and is owed back. */
    tick(at) {
        return [...this.all.values()].filter((o) => o.step === "placed" && at >= o.placedAt + MOR.answer_minutes * MO_MIN).map((o) => { this.to(o, "lapsed", at); return o.id; });
    }
    refund(o) { if (o.refund !== "due")
        return false; o.refund = "asked"; return true; }
    refunded(o, ok) { if (o.refund === "asked")
        o.refund = ok ? "returned" : "due"; } // a refund that failed is still owed
}
