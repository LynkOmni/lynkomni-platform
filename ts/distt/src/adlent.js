/** Adverts on a screen without internet (LynkAds, the one button; build section 12): the TypeScript twin of core/ad_lent.py, checked against
 *  contract/vectors/ad-lent.v1.json. Money in thousandths of a cent, times in minutes since 1970. */
import { AD_FORMATS } from "./adformats.generated.js";
export const AD_LENT = AD_FORMATS.areas.lent;
/** What one advert may still cost on all screens together. budget: thousandths of a cent; price: of one showing. */
export class AdLent {
    budget;
    price;
    paid = 0;
    free = 0;
    open = new Map();
    told = new Set();
    off = new Set();
    constructor(budget, price) {
        this.budget = budget;
        this.price = price;
    }
    held() { let n = 0; for (const x of this.open.values())
        n += x.n * this.price; return n; }
    left() { return this.budget - this.paid - this.held(); }
    /** A new allowance: how many showings, 0 when the place is unticked, the money is used up or the screen has one already. */
    lend(now, key, screen, place, want = null) {
        this.sweep(now);
        if (this.off.has(place) || this.open.has(key) || [...this.open.values()].some((x) => x.screen === screen && x.until > now))
            return 0;
        const most = Math.floor(AD_LENT.cents * 1000 / this.price), n = Math.max(0, Math.min(most, Math.floor(this.left() / this.price), want ?? most));
        if (n)
            this.open.set(key, { screen, place, n, until: now + AD_LENT.minutes });
        return n;
    }
    /** A screen's report; the same batch counts once. Returns how many are paid: more than was lent, or too late, is free for the business. */
    seen(now, key, batch, n, last = false) {
        this.sweep(now);
        const id = `${key} ${batch}`;
        if (this.told.has(id))
            return 0;
        this.told.add(id);
        const x = this.open.get(key), pay = x ? Math.min(n, x.n) : 0;
        this.paid += pay * this.price;
        this.free += n - pay;
        if (x) {
            x.n -= pay;
            if (last || !x.n)
                this.open.delete(key);
        }
        return pay;
    }
    /** An allowance nobody reported in time goes back; until then its money is held. */
    sweep(now) { for (const [k, x] of [...this.open])
        if (now > x.until + AD_LENT.late)
            this.open.delete(k); }
    untick(place, on = false) { if (on)
        this.off.delete(place);
    else
        this.off.add(place); }
    /** The latest minute a screen without internet may still show it in this place, or null. */
    until(place, now) { const t = [...this.open.values()].filter((x) => x.place === place && x.until > now).map((x) => x.until); return t.length ? Math.max(...t) : null; }
}
