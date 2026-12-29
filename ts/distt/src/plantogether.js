export class PlanTogether {
    who;
    P;
    taken;
    picks = new Map();
    constructor(who, P, taken) {
        this.who = who;
        this.P = P;
        this.taken = taken;
    }
    /** Places that may be chosen: free, open and for anybody. A companion's place goes only with the wheelchair beside it, so it is not here. */
    free() { const t = this.taken(); return this.P.places().filter((x) => !["closed", "companion", "women"].includes(x.mark) && !t.has(x.id) && !this.P.sold.has(x.id)); }
    whose(id) { return [...this.picks].find(([, i]) => i === id)?.[0] ?? ""; }
    /** One place each: another one changes it, the same one gives it back. */
    pick(who, id) {
        if (!this.who.includes(who))
            return "none";
        if (this.picks.get(who) === id) {
            this.picks.delete(who);
            return "ok";
        }
        const by = this.whose(id);
        if (by)
            return "friend";
        if (!this.free().some((x) => x.id === id))
            return "taken";
        this.picks.set(who, id);
        return "ok";
    }
    /** A place that was sold meanwhile is nobody's choice any more: whose it was. */
    lost() { const ok = new Set(this.free().map((x) => x.id)), out = [...this.picks].filter(([, i]) => !ok.has(i)).map(([w]) => w); for (const w of out)
        this.picks.delete(w); return out; }
    /** Everybody's place: who has not chosen gets the free place nearest to the others, in the same row where there is one; a wheelchair place is never given unasked. null when they do not all fit. */
    all() {
        const out = new Map(this.picks), places = new Map(this.P.places().map((x) => [x.id, x])), left = this.who.filter((w) => !out.has(w));
        if (!left.length)
            return out;
        if (!out.size) {
            const l = this.P.best(this.who.length, this.taken());
            if (l)
                return new Map(this.who.map((w, i) => [w, l[i]]));
        }
        for (const w of left) {
            const used = new Set(out.values()), at = [...used].map((i) => places.get(i)), near = (x) => (at.length ? Math.min(...at.map((a) => Math.hypot(a.x - x.x, a.y - x.y) * (a.part === x.part && a.row === x.row ? 1 : 3))) : 0);
            const l = this.free().filter((x) => x.mark !== "wheelchair" && !used.has(x.id)), best = l.reduce((b, x) => (!b || near(x) < near(b) ? x : b), null);
            if (!best)
                return null;
            out.set(w, best.id);
        }
        return out;
    }
}
