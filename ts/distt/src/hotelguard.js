/** Trust around places to stay (LynkBooking section 8; blueprint 64.12.9 B; catalog/hotel.v1.json listing and reviews): no listing is seen before
 *  every check passed, a stolen sign-in cannot reach a guest's money, and reviews come only from guests nobody paid. Every flag is please check. */
import { bfMessage } from "./bookfind.js";
import { HOTEL } from "./hotel.generated.js";
const hgNo = (why) => ({ ok: false, why });
/** How many of the 64 bits of two pictures' fingerprints differ. */
export function hgFar(a, b) { let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`), n = 0; while (x) {
    n += Number(x & 1n);
    x >>= 1n;
} return n; }
export class HotelGuard {
    now;
    listings = []; /** Devices each member of staff is known on. */
    devices = new Map();
    held = [];
    n = 0;
    constructor(now) {
        this.now = now;
    }
    set(l, state, why) { l.state = state; l.why = why; l.log.push({ t: this.now(), what: `${state}:${why}` }); }
    // ---- opening a listing
    open(x) {
        if (!x.prints.length || x.prints.some((p) => !/^[0-9a-f]{16}$/.test(p)))
            return hgNo("pictures");
        const id = `ls${++this.n}`, l = { id, ...x, prints: [...x.prints], checks: {}, state: "checking", why: "new", waits: null, log: [] };
        this.listings.push(l);
        this.look(l);
        return { ok: true, id };
    }
    /** A picture, a payout account or an address that another listing already has: a person looks at it. */
    look(l) {
        const other = this.listings.find((o) => o !== l && o.owner !== l.owner && (o.payout === l.payout || o.address === l.address || o.prints.some((p) => l.prints.some((q) => hgFar(p, q) <= HOTEL.listing.near_bits))));
        if (!other)
            return;
        this.set(l, "please_check", other.payout === l.payout ? "same_payout" : other.address === l.address ? "same_address" : "same_picture");
    }
    /** One check passed, on the word of a partner or a person at LynkOmni, never of the one who lists it. */
    passed(id, check, by) {
        const l = this.listings.find((x) => x.id === id);
        if (!l || by === l.owner)
            return hgNo("not_allowed");
        l.checks[check] = { t: this.now(), by };
        if (l.state === "checking" && HOTEL.listing.checks.every((c) => l.checks[c]))
            this.set(l, "open", "checked");
        return { ok: true, id };
    }
    /** A person looked at what was flagged. "Fine" goes on with the checks; otherwise it never opens. */
    looked(id, fine, by) { const l = this.listings.find((x) => x.id === id); if (!l || by === l.owner || l.state !== "please_check")
        return hgNo("not_allowed"); if (!fine) {
        this.set(l, "paused", "refused");
        return { ok: true };
    } this.set(l, "checking", "looked_at"); if (HOTEL.listing.checks.every((c) => l.checks[c]))
        this.set(l, "open", "checked"); return { ok: true }; }
    /** What a guest may see at all. */
    shown() { return this.listings.filter((l) => l.state === "open").map((l) => l.id); }
    /** Somebody says this place is not real: it waits at once, and a person looks. */
    reported(id) { const l = this.listings.find((x) => x.id === id); if (!l || l.state !== "open")
        return hgNo("state"); this.set(l, "please_check", "reported"); return { ok: true }; }
    /** Checks that are a year old are asked again. */
    due() { const t = this.now() - HOTEL.listing.again_days * 86400; return this.listings.filter((l) => l.state === "open").map((l) => ({ id: l.id, checks: HOTEL.listing.checks.filter((c) => l.checks[c].t <= t) })).filter((x) => x.checks.length); }
    // ---- a stolen sign-in
    signedIn(who, device) { const m = this.devices.get(who) ?? new Map(), known = m.has(device); if (!known)
        m.set(device, this.now()); this.devices.set(who, m); return { known: known || m.size === 1 }; }
    young(who, device) { const m = this.devices.get(who), t = m?.get(device); return t === undefined || (m.size > 1 && this.now() < t + HOTEL.listing.cool_off_s && [...m.values()].some((x) => x < t)); }
    /** A new payout account, address or owner: three days' wait with the old one told, longer on a new device, and checked again before it counts. */
    ask(id, what, to, by, device) { const l = this.listings.find((x) => x.id === id); if (!l || !to.trim())
        return hgNo("not_allowed"); if (this.young(by, device))
        return hgNo("new_device"); if (l.waits)
        return hgNo("waits"); l.waits = { what, to, t: this.now(), by }; l.log.push({ t: this.now(), what: `asked:${what}` }); return { ok: true, id }; }
    /** Anyone who runs this place can stop a change that waits. */
    stop(id) { const l = this.listings.find((x) => x.id === id); if (!l?.waits)
        return hgNo("state"); l.log.push({ t: this.now(), what: `stopped:${l.waits.what}` }); l.waits = null; return { ok: true }; }
    tick() { const out = []; for (const l of this.listings)
        if (l.waits && this.now() >= l.waits.t + HOTEL.listing.cool_off_s) {
            const { what, to } = l.waits;
            l[what] = to;
            l.waits = null;
            for (const c of what === "payout" ? ["payout_name"] : what === "address" ? ["address", "place_seen"] : ["person", "right_to_let", "payout_name"])
                delete l.checks[c];
            this.set(l, "checking", `new_${what}`);
            this.look(l);
            out.push(l.id);
        } return out; }
    /** Whether staff may send these words to a guest. A link out, an outside way to pay or a request for a card is stopped before it leaves, whoever is
     *  signed in: a guest pays only on the payment step. */
    mayWrite(text) { const signs = bfMessage(text); return { ok: !signs.length, signs }; }
    // ---- reviews
    /** What the review waits for, or null when it is shown. `ties` names people who own, run or work for a place; `gifts` is what this business gave. */
    review(x) {
        const R = HOTEL.reviews, why = [x.place, ...x.near].some((p) => x.ties[p]?.includes(x.who)) ? "tied" : x.gifts.some((g) => g.who === x.who && Math.abs(g.t - x.t) <= R.gift_days * 86400) ? "paid_for" : x.same_day >= R.same_day ? "many_same_day" : null;
        if (why)
            this.held.push({ booking: x.booking, why, t: x.t, settled: null, by: null });
        return why;
    }
    settle(booking, show, by) { const h = this.held.find((x) => x.booking === booking && !x.settled); if (!h || !by.trim())
        return hgNo("state"); h.settled = show ? "shown" : "kept_back"; h.by = by; return { ok: true }; }
}
