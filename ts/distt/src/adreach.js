/** One campaign over many platforms (LynkAds; build section 12): the TypeScript twin of core/ad_reach.py, checked against
 *  contract/vectors/ad-reach.v1.json. Money is whole US cents. */
import { AD_FORMATS } from "./adformats.generated.js";
const AR = AD_FORMATS.reach;
const arDiv = (a, b) => Number(BigInt(a) / BigInt(b));
const arShare = (total, n, w) => { const x = BigInt(total) * BigInt(n), d = BigInt(w); return [Number(x / d), Number(x % d)]; };
/** The total shared by weight, to the last cent. */
export function adSplit(total, weights) {
    const keys = Object.keys(weights), w = keys.reduce((s, k) => s + weights[k], 0), out = {};
    if (w <= 0 || total <= 0) {
        for (const k of keys)
            out[k] = 0;
        return out;
    }
    const rest = new Map();
    for (const k of keys) {
        const [q, r] = arShare(total, weights[k], w);
        out[k] = q;
        rest.set(k, r);
    }
    const left = total - keys.reduce((s, k) => s + out[k], 0);
    for (const k of [...keys].sort((a, b) => rest.get(b) - rest.get(a) || (a < b ? -1 : a > b ? 1 : 0)).slice(0, left))
        out[k] += 1;
    return out;
}
/** The limit in a platform's own currency, rounded down so it is never above the budget. */
export const adAbroad = (cents, rate) => Number((BigInt(cents) * BigInt(rate[0])) / BigInt(rate[1]));
/** What the latest results of a platform cost: its last days, going back until there are enough of them. days: running totals by day. */
export function adLately(days, k) {
    const at = Object.keys(days).sort((a, b) => Number(a) - Number(b)).flatMap((d) => (days[d][k] ? [days[d][k]] : [])), z = at[at.length - 1];
    if (!z)
        return [0, 0];
    for (const was of [...at.slice(0, -1).reverse(), [0, 0]])
        if (z[1] - was[1] >= AR.judge_results)
            return [z[0] - was[0], z[1] - was[1]];
    return [z[0], z[1]];
}
/** Limits asked of and confirmed by each platform; an unanswered question counts at its highest. */
export class AdReach {
    total;
    p = {};
    stopping = false;
    kept = null;
    goal = null;
    off = new Set();
    top = {};
    constructor(total, wanted) {
        this.total = total;
        let sum = 0;
        for (const [k, n] of Object.entries(wanted)) {
            this.p[k] = { want: n, has: 0, asked: null, spent: 0, state: "queued", why: "" };
            sum += n;
        }
        if (sum > total)
            throw new Error("over the budget");
    }
    held(k) { const x = this.p[k]; return Math.max(x.has, x.asked ?? 0, x.spent); }
    ask() {
        const out = [], rows = Object.entries(this.p);
        for (const [k, x] of rows) {
            if (x.asked !== null || x.state === "failed" || x.state === "stopped")
                continue;
            const goal = this.stopping || this.off.has(k) ? 0 : Math.max(x.want, x.spent);
            if (this.stopping && x.state === "queued") {
                x.state = "stopped";
                continue;
            }
            if (goal < x.has || this.stopping) {
                x.asked = goal;
                out.push([k, goal]);
            }
        }
        if (this.stopping)
            return out;
        let free = this.total - rows.reduce((s, [k]) => s + this.held(k), 0);
        for (const [k, x] of rows) {
            if (x.asked !== null || this.off.has(k) || x.state === "failed" || x.state === "stopped" || x.want <= x.has)
                continue;
            const n = Math.min(x.want, this.held(k) + free);
            if (n <= x.has)
                continue;
            free -= Math.max(0, n - this.held(k));
            x.asked = n;
            if (x.state === "queued")
                x.state = "sent";
            out.push([k, n]);
        }
        return out;
    }
    answer(k, ok, why = "") {
        const x = this.p[k];
        if (x.asked === null)
            return "nothing_asked";
        const n = x.asked;
        x.asked = null;
        if (ok) {
            x.has = n;
            x.state = this.stopping && !n ? "stopped" : "confirmed";
            x.why = "";
        }
        else if (x.has === 0 && x.state === "sent") {
            x.state = "failed";
            x.why = why;
            this.share(k);
        }
        else
            x.why = why;
        this.settle();
        return "";
    }
    /** A new budget for the whole campaign: more counts at once, less only as the platforms confirm lower limits (goal is where total goes). */
    resize(total) {
        if (this.stopping)
            return "stopping";
        const rows = Object.entries(this.p), live = rows.filter(([k]) => this.live(k)), rest = total - rows.reduce((s, [k, x]) => s + (this.live(k) ? x.spent : this.held(k)), 0);
        if (rest < 0 || total <= 0 || !live.length)
            return "spent";
        const now = this.kept ?? Object.fromEntries(rows.map(([k, x]) => [k, x.want]));
        for (const [k, n] of Object.entries(adSplit(rest, Object.fromEntries(live.map(([q, x]) => [q, Math.max(1, now[q] - x.spent)]))))) {
            if (this.kept)
                this.kept[k] = this.p[k].spent + n;
            else
                this.p[k].want = this.p[k].spent + n;
        }
        this.goal = total;
        this.level();
        this.settle();
        return "";
    }
    // ---- areas a person unticks and ticks again (the one button)
    live(k) { const x = this.p[k]; return x.state !== "failed" && x.state !== "stopped" && !this.off.has(k); }
    plan() { return this.kept ?? Object.fromEntries(Object.entries(this.p).map(([k, x]) => [k, x.want])); }
    set(now) { for (const [k, n] of Object.entries(now)) {
        if (this.kept)
            this.kept[k] = n;
        else
            this.p[k].want = n;
    } }
    /** Unticked: nothing more is spent there, and what it did not use goes to the others once it has said so. */
    drop(k) {
        if (!this.live(k) || this.stopping)
            return "nothing";
        this.off.add(k);
        const now = this.plan(), x = this.p[k], gone = now[k] - x.spent, out = { [k]: x.spent };
        for (const [q, n] of Object.entries(adSplit(Math.max(0, gone), Object.fromEntries(Object.keys(this.p).filter((q) => this.live(q)).map((q) => [q, Math.max(1, now[q])])))))
            out[q] = now[q] + n;
        this.set(out);
        this.level();
        return "";
    }
    /** Ticked, new or again: it starts with cents, taken from what the others have not used, never beside the budget. */
    add(k, cents) { return this.stopping || (this.p[k] && !this.off.has(k)) ? "nothing" : this.join({ [k]: cents }); }
    /** Several at once: together they take from those that were there before, never from each other. */
    join(parts) {
        const ks = Object.keys(parts), sum = (a) => a.reduce((s, n) => s + n, 0);
        if (this.stopping || ks.some((k) => this.p[k] && !this.off.has(k)))
            return "nothing";
        for (const k of ks) {
            this.off.delete(k);
            if (!this.p[k]) {
                this.p[k] = { want: 0, has: 0, asked: null, spent: 0, state: "queued", why: "" };
                if (this.kept)
                    this.kept[k] = 0;
            }
        }
        const now = { ...this.plan() }, keys = Object.keys(this.p).filter((q) => !(q in parts)), others = Object.fromEntries(keys.filter((q) => this.live(q)).map((q) => [q, Math.max(0, now[q] - this.p[q].spent)]));
        const idle = Math.max(0, (this.goal ?? this.total) - sum(keys.map((q) => (this.live(q) ? now[q] : this.held(q)))) - sum(ks.map((k) => this.p[k].spent))), take = Math.min(sum(Object.values(parts)), sum(Object.values(others)) + idle), out = {};
        for (const [q, n] of Object.entries(adSplit(Math.max(0, take - idle), others)))
            out[q] = now[q] - n;
        for (const [k, n] of Object.entries(adSplit(take, parts)))
            out[k] = this.p[k].spent + n;
        this.set(out);
        this.level();
        return "";
    }
    /** The most this one may ever take (what was paid ahead, or what its owner says), null for no such limit. */
    most(k, cents) { if (cents === null)
        delete this.top[k];
    else
        this.top[k] = Math.max(cents, this.p[k]?.spent ?? 0); this.level(); }
    level() {
        for (let i = Object.keys(this.top).length; i > 0; i--) {
            const now = this.plan(), over = Object.entries(this.top).filter(([k, n]) => k in now && !this.off.has(k) && now[k] > n);
            if (!over.length)
                return;
            const out = Object.fromEntries(over), room = Object.fromEntries(Object.keys(this.p).filter((q) => this.live(q) && !(q in out) && (this.top[q] === undefined || now[q] < this.top[q])).map((q) => [q, Math.max(1, now[q])]));
            for (const [q, n] of Object.entries(adSplit(over.reduce((s, [k, n]) => s + now[k] - n, 0), room)))
                out[q] = now[q] + n;
            this.set(out);
        }
    }
    settle() { if (this.goal === null)
        return; this.total = Math.max(this.goal, Object.keys(this.p).reduce((s, k) => s + this.held(k), 0)); if (this.total === this.goal)
        this.goal = null; }
    spent(k, cents) { const x = this.p[k]; x.spent = Math.max(x.spent, cents); }
    lose(k, why) { const x = this.p[k]; x.has = Math.max(x.has, x.asked ?? 0); x.state = "failed"; x.why = why; x.asked = null; this.share(k); }
    back(k) { const x = this.p[k]; if (x.state === "failed") {
        x.state = x.has ? "confirmed" : "queued";
        x.why = "";
        x.want = x.has;
    } }
    share(k) {
        const x = this.p[k], gone = (this.kept ? this.kept[k] : x.want) - this.held(k);
        x.want = this.held(k);
        const rest = {};
        for (const [q, y] of Object.entries(this.p))
            if (q !== k && this.live(q))
                rest[q] = Math.max(1, y.want);
        if (gone > 0)
            for (const [q, n] of Object.entries(adSplit(gone, rest))) {
                if (this.kept)
                    this.kept[q] += n;
                else
                    this.p[q].want += n;
            }
        if (this.kept)
            this.kept[k] = this.held(k);
        this.level();
    }
    /** late: what the latest results cost by platform (adLately), which says more about the next one than the average does. */
    move(results, late = {}) {
        const judged = [];
        if (this.kept)
            return null;
        for (const [k, x] of Object.entries(this.p)) {
            const n = results[k] ?? 0;
            if (x.state !== "confirmed" || x.asked !== null || !x.spent || this.off.has(k))
                continue;
            if (n >= AR.judge_results || x.spent * 100 >= x.has * AR.judge_spent_pct) {
                const [spent, got] = late[k] ?? [x.spent, n];
                judged.push([k, BigInt(spent), got]);
            }
        }
        if (judged.length < 2)
            return null;
        const one = (n) => BigInt(Math.max(1, n));
        judged.sort((a, b) => { const l = a[1] * one(b[2]), r = b[1] * one(a[2]); return l > r ? 1 : l < r ? -1 : a[0] > b[0] ? 1 : -1; });
        const best = judged[0], worst = judged[judged.length - 1];
        if (!best[2] || worst[1] * BigInt(best[2]) * 100n < best[1] * one(worst[2]) * BigInt(AR.dearer_pct))
            return null;
        const w = this.p[worst[0]], left = w.want - w.spent;
        if (left <= 0)
            return null;
        const top = this.top[best[0]], n = Math.min(arDiv(left * AR.step_pct, 100), top === undefined ? Infinity : top - this.p[best[0]].want);
        if (n <= 0)
            return null;
        w.want -= n;
        this.p[best[0]].want += n;
        return [worst[0], best[0], n];
    }
    /** Rest (sold out, too busy) and wake: every limit goes down to what is spent, and later back to what it was. */
    rest(on = true) {
        if (on && !this.kept && !this.stopping) {
            this.kept = {};
            for (const [k, x] of Object.entries(this.p)) {
                this.kept[k] = x.want;
                x.want = x.spent;
            }
        }
        else if (!on && this.kept) {
            for (const [k, n] of Object.entries(this.kept))
                this.p[k].want = Math.max(n, this.p[k].spent);
            this.kept = null;
        }
    }
    stop() { this.stopping = true; }
    waiting() { return Object.keys(this.p).filter((k) => this.p[k].asked !== null); }
}
/** One honest count from LynkOmni's own confirmed sales beside what each platform claims. */
export function adTruth(orders, claims) {
    const seen = new Set(), by = {};
    let own = 0, off = 0, from = 0;
    for (const k of Object.keys(claims))
        by[k] = 0;
    for (const o of orders) {
        if (seen.has(o.id))
            continue;
        seen.add(o.id);
        if (o.state !== "confirmed") {
            off++;
            continue;
        }
        own++;
        if (o.by in by) {
            by[o.by]++;
            from++;
        }
    }
    const platforms = {};
    for (const [k, n] of Object.entries(claims))
        platforms[k] = { claimed: n, counted: by[k], over: n - by[k] };
    return { orders: own, taken_off: off, not_from_adverts: own - from, claimed: Object.values(claims).reduce((a, b) => a + b, 0), platforms };
}
