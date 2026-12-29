const ocKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
export class OrderCloud {
    call;
    h;
    draw() { this.h.after(); }
    /** A word of this page for something new, so that the same press twice counts once. */
    key() { return (this.h.key ?? ocKey)(); }
    offers = {}; /** Asked, and not yet answered. */
    busy = false;
    order = null;
    talks = {};
    plans = {};
    asked = "";
    sending = "";
    constructor(call, h) {
        this.call = call;
        this.h = h;
    }
    /** The cloud's answer, or null after it was said why not. */
    async ask(op, a) {
        this.busy = true;
        try {
            const r = await this.call(op, a);
            if (r.ok)
                return r;
            this.h.refused(r.why ?? "");
            if (r.why === "changed")
                setTimeout(() => void this.see(), 0);
            return null;
        }
        catch {
            this.h.refused("offline");
            return null;
        }
        finally {
            this.busy = false;
        }
    }
    /** Any other question of a page about this layout; null after it was said why not. */
    async say(op, a = {}) { const r = await this.ask(op, a); this.h.after(); return r; }
    /** Who can do it for this layout on this day: asked once for each layout and day, and again when either changed. */
    look(a) {
        const k = JSON.stringify(a);
        if (k === this.asked)
            return;
        this.asked = k;
        this.offers = {};
        void this.ask("offers", { day: a.day, need: a.need, needs: a.needs.map(({ item, size, n }) => ({ item, size, n })), people: a.people, quarters: a.quarters, cur: this.h.cur() }).then((r) => { if (this.asked !== k)
            return; if (r)
            this.offers = r["offers"];
        else
            this.asked = ""; this.h.after(); });
    }
    get waiting() { return this.busy && !Object.keys(this.offers).length; }
    took(r) {
        if (!r) {
            this.h.after();
            return false;
        }
        const o = r["order"];
        if (o)
            this.order = { ...o, answers: o.answers ?? {} };
        if (r["talks"])
            this.talks = r["talks"];
        if (r["takes"])
            this.plans = r["takes"];
        this.h.after();
        return true;
    }
    /** Send: the order is made and goes out in one press; pressed twice after a bad connection it is still one order. */
    async send(a, l) {
        if (this.busy)
            return false;
        this.sending ||= (this.h.key ?? ocKey)();
        const parts = Object.fromEntries(l.map((x) => [x.id, { ...x.offer.part, pay: x.pay }]));
        const r = await this.ask("make", { key: this.sending, day: a.day, need: a.need, area: a.area, cur: this.h.cur(), parts, ...(a.layout ? { layout: a.layout } : {}) });
        if (!this.took(r))
            return false;
        const ok = this.took(await this.ask("send", { ref: this.order.ref }));
        if (ok)
            this.sending = "";
        else
            this.order = null;
        return ok;
    }
    /** What is said about the order as it stands: again after a while, as long as somebody still has to answer. */
    async see() { const o = this.order; if (o && !this.busy)
        this.took(await this.ask("see", { ref: o.ref })); }
    mine(op, a = {}) { const o = this.order; return !o || this.busy ? Promise.resolve(false) : this.ask(op, { ref: o.ref, ...a }).then((r) => this.took(r)); }
    /** Another seller for a part that fell away: it goes out when Send is pressed once more. */
    async other(part, offer) { const o = this.order; if (!o || this.busy)
        return ""; const r = await this.ask("replace", { ref: o.ref, part, new: offer.part }); return this.took(r) ? String(r["id"]) : ""; }
    again() { return this.mine("send"); }
    /** What is taken on which day, by the ways of both countries. */
    async plan(parts) { const o = this.order; if (!o || this.busy)
        return; const r = await this.ask("plans", { ref: o.ref, parts }); if (r)
        this.plans = Object.fromEntries(Object.entries(r["plans"]).map(([i, x]) => [i, { takes: x.takes, stopped: false, setting: x.setting }])); this.h.after(); }
    /** seen: the total that stood on the screen; notice: the country's own words were read. */
    planned = "";
    /** The plans of what is agreed, asked once for each order as it stands. */
    ready() { const o = this.order, k = o ? `${o.ref}|${o.parts.map((p) => `${p.id}${p.state}`).join()}` : ""; if (!o || this.busy || this.planned === k || !o.parts.some((p) => p.state === "agreed" && p.pay === "online"))
        return; this.planned = k; void this.plan({}); }
    pay(seen, parts, notice) { return this.mine("pay", { seen, parts, notice }); }
    cancel(part) { return this.mine("cancel", { part }); }
    good(part) { return this.mine("good", { part }); }
    async byHand(part) { if (await this.mine("by_hand", { part }))
        await this.see(); }
    async claim(part, asks, why) { if (await this.mine("dispute", { part, asks, why }))
        await this.see(); }
    async take(part) { if (await this.mine("take", { part }))
        await this.see(); }
    outside(part) { return this.mine("outside", { part }); }
    // ---- the other side: this business is the seller
    inbox = [];
    had = false;
    async asks() { if (this.busy)
        return; this.had = true; const r = await this.ask("asked", {}); if (r)
        this.inbox = r["asked"]; this.h.after(); }
    /** Once when the page opens; later by asks(). */
    first() { if (!this.had)
        void this.asks(); }
    /** Yes to exactly the share that stands there, or no. */
    async reply(ref, yes) { const x = this.inbox.find((y) => y.ref === ref); if (x && !this.busy && (await this.ask("reply", { ref, share: x.terms.share, yes })))
        await this.asks();
    else
        this.h.after(); }
    /** All that was asked back, or an offer of less. */
    async answer(ref, amount) { const i = ref.lastIndexOf("|"); if (!this.busy && (await this.ask("answer", { ref: ref.slice(0, i), part: ref.slice(i + 1), amount })))
        await this.asks();
    else
        this.h.after(); }
    clean() { this.order = null; this.talks = {}; this.plans = {}; this.asked = ""; this.offers = {}; this.sending = ""; }
}
