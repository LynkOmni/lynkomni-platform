/** LynkQuery's side of the door to the cloud (services/query_door.py): sends what changed on this device and what was asked for, takes the
 *  page back, and keeps the last figures with everything that still waits, so LynkQuery opens and works without a connection.
 *
 *  The host gives the way to post and the place to keep (one value, its own on the person's own device; none on a shared one). A page is
 *  only replaced when nothing on this device still waits for its answer, so no work disappears from the screen. */
import { QUERY_REG } from "./query.generated.js";
import { qyDump, qyLean, qyWorld } from "./queryload.js";
const qlAnswer = (x) => { const r = x; return !!r && (r.state === "ok" || r.state === "closed") && Array.isArray(r.changes) && Array.isArray(r.asks); };
export class QyLink {
    me;
    post;
    store;
    now;
    other;
    world = null; /** When the figures on the screen came from the cloud; null before the first answer. */
    at = null;
    /** What the cloud did not do of what was asked for, and a key that is shown once. */ refused = [];
    key = "";
    list = "";
    visit;
    version = null;
    asks = [];
    lastAsk = 0;
    busy = false;
    again = false;
    tried = 0;
    wanted = null;
    constructor(me, post, store, now, random, other = {}) {
        this.me = me;
        this.post = post;
        this.store = store;
        this.now = now;
        this.other = other;
        this.visit = random();
    }
    ask(kind, data) { if (this.asks.length >= QUERY_REG.door.asks_most)
        return false; if (!this.asks.some((a) => a.kind === kind && JSON.stringify(a.data) === JSON.stringify(data)))
        this.asks.push({ id: ++this.lastAsk, kind, data }); return true; }
    doors() {
        return { ...this.other, keeps: true, check: (site) => this.ask("check", { site }), outline: (site, word, addresses, country = "") => this.ask("outline", { site, word, addresses, ...(country ? { country } : {}) }), draftText: (site, plan) => this.ask("draft", { site, plan }),
            everything: (site) => this.ask("everything", { site }), pageList: (site) => this.ask("page_list", { site }), reviews: (site) => this.ask("reviews", { site }), invite: (client, site) => (this.ask("invite", { site, client }) ? "" : null), logKey: (site) => (this.ask("log_key", { site }) ? "" : null), page: this.other.page ?? ((address) => { const s = [...(this.world?.live.sites.values() ?? [])].find((x) => address.startsWith(x.address)); return !!s?.counter; }) };
    }
    /** What this device kept for this very person; anything else, or anything broken, is forgotten. */
    open() {
        const raw = this.store.read();
        if (raw === null)
            return null;
        try {
            const k = JSON.parse(raw);
            if (k.v !== 1 || k.me !== this.me || !Array.isArray(k.changes) || !Array.isArray(k.asks) || !Number.isSafeInteger(k.seq))
                throw new Error("not_mine");
            const w = qyWorld(k.screen, this.now, this.doors());
            w.live.changes.push(...k.changes);
            w.live.lastSeq = k.seq;
            w.live.online = false;
            this.visit = k.visit;
            this.asks = k.asks;
            this.lastAsk = k.ask;
            this.version = k.version;
            this.at = k.at;
            return (this.world = w);
        }
        catch {
            this.store.write(null);
            return null;
        }
    }
    /** Keeps the page as it is now, with all that waits. Figures too big to keep are left out, the waiting work never. */
    keep() {
        const w = this.world;
        if (!w || this.at === null)
            return false;
        const live = w.live, wait = live.changes.filter((c) => c.state !== "accepted");
        const s = JSON.stringify({ v: 1, me: this.me, visit: this.visit, seq: live.lastSeq, ask: this.lastAsk, at: this.at, version: this.version, screen: qyDump(w, this.who(live)), changes: wait, asks: this.asks });
        if (new TextEncoder().encode(s).length > QUERY_REG.door.kept_bytes) {
            const lean = JSON.stringify({ ...JSON.parse(s), version: null, screen: qyLean(qyDump(w, this.who(live))) });
            if (new TextEncoder().encode(lean).length > QUERY_REG.door.kept_bytes)
                return false;
            this.store.write(lean);
            return true;
        }
        this.store.write(s);
        return true;
    }
    who(live) { return live.me; }
    get waits() { return this.asks.length + (this.world?.live.changes.filter((c) => c.state === "queued" || c.state === "sent").length ?? 0); }
    /** One round with the cloud, or several while new work keeps coming. A website by name opens that one. */
    async sync(site = null) {
        if (site)
            this.wanted = site;
        if (this.busy) {
            this.again = true;
            return "waits";
        }
        this.busy = true;
        this.tried = this.now();
        try {
            let reviews = null, invite = null, key = "";
            const was = this.world?.site;
            for (let i = 0; i < QUERY_REG.door.rounds; i++) {
                this.again = false;
                const live = this.world?.live;
                if (live)
                    live.online = true;
                const changes = (live?.send() ?? []).slice(0, QUERY_REG.door.changes_most), asks = this.asks.slice(), whole = this.wanted === null && !changes.length && !asks.length;
                let r;
                try {
                    r = await this.post({ visit: this.visit, site: this.wanted ?? this.world?.site ?? null, changes: changes.map(({ seq, at, kind, data }) => ({ seq, at, kind, data })), asks, have: whole ? this.version : null });
                }
                catch {
                    r = null;
                }
                if (!qlAnswer(r)) {
                    if (live)
                        live.online = false;
                    this.keep();
                    return "offline";
                }
                if (r.state === "closed") {
                    this.world = null;
                    this.asks = [];
                    this.version = this.at = null;
                    this.wanted = null;
                    this.store.write(null);
                    return "closed";
                }
                live?.answered(r.changes);
                for (const a of r.asks) {
                    const x = this.asks.find((y) => y.id === a.id);
                    if (!x)
                        continue;
                    if (a.state === "failed")
                        this.refused.push({ kind: x.kind, why: a.why });
                    if (a.key)
                        this.key = key = a.key;
                    if (a.invite)
                        invite = a.invite;
                    if (a.list)
                        this.list = a.list;
                    if (a.reviews)
                        reviews = a.reviews;
                    if (a.ticket)
                        this.other.take?.(a.ticket);
                    this.asks = this.asks.filter((y) => y !== x);
                }
                if (this.waits || this.again)
                    continue; // more was done meanwhile: that goes first
                this.at = this.now();
                this.wanted = null;
                if (!r.screen) {
                    if (this.world && this.list)
                        this.world.list = this.list;
                    if (this.world && reviews)
                        this.world.brought = reviews;
                    if (this.world)
                        this.world.once = { key, invite };
                    this.keep();
                    return "same";
                }
                const failed = live?.changes.filter((c) => c.state === "failed") ?? [], w = qyWorld(r.screen, this.now, this.doors());
                w.live.lastSeq = live?.lastSeq ?? 0;
                w.live.changes.push(...failed);
                if (w.site === this.world?.site)
                    w.list = this.list;
                else
                    this.list = "";
                if (reviews && w.site === was)
                    w.brought = reviews;
                w.once = { key, invite };
                this.world = w;
                this.version = r.version;
                this.keep();
                return "fresh";
            }
            this.keep();
            return "waits";
        }
        finally {
            this.busy = false;
        }
    }
    /** Called often by the page; asks the cloud only when it is time, or when something waits. */
    due() { return !this.busy && this.now() - this.tried >= (this.waits ? 5 : QUERY_REG.door.every_s); }
}
