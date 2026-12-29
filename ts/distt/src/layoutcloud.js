import { keepValue, keptValue } from "./storage.js";
/** What waits is kept for one person of one business, never for all who use this device. */
export const lcBox = (who) => { const k = `lynkomni.layouts.v1.${who}`; return { keep: (s) => keepValue(k, s), kept: () => keptValue(k) }; };
const LC_AGAIN = ["save", "use", "file"];
const lcKey = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
export class LayoutCloud {
    call;
    h;
    mine = [];
    gone = [];
    org = { tier: "free" }; /** No Deletion for a month and a year, as this business pays it. */
    cents = null; /** Paid, not yet confirmed. */
    paying = false;
    loaded = false;
    jobs = [];
    busy = false;
    ids = new Map();
    constructor(call, h) {
        this.call = call;
        this.h = h;
        try {
            const l = JSON.parse(h.kept?.() ?? "[]");
            if (Array.isArray(l))
                this.jobs = l.filter((j) => j && typeof j.op === "string" && typeof j.key === "string");
        }
        catch { /* unreadable: nothing waits */ }
    }
    get waits() { return this.jobs.length; }
    store() { this.h.keep?.(this.jobs.length ? JSON.stringify(this.jobs) : null); }
    /** Something about one layout, or about all of them (no layout). It goes now, or as soon as there is a connection. */
    push(op, m, a = {}) {
        if (m) {
            m.key ??= m.id ?? (this.h.key ?? lcKey)();
            if (m.id)
                this.ids.set(m.key, m.id);
        }
        const key = m?.key ?? "";
        if (LC_AGAIN.includes(op)) {
            const i = this.jobs.findIndex((j, n) => j.op === op && j.key === key && !(this.busy && n === 0));
            if (i >= 0)
                this.jobs.splice(i, 1);
        }
        this.jobs.push({ op, key, a, name: m?.name ?? "" });
        this.store();
        void this.flush();
    }
    /** A layout as it is now, with its guests; the time counts from the moment it was kept. */
    save(m) { delete m.part; this.push("save", m, { book: JSON.parse(m.book), folder: m.folder ?? "", at: this.h.now() }); }
    async flush() {
        if (this.busy)
            return;
        this.busy = true;
        let had = false;
        try {
            while (this.jobs.length) {
                const j = this.jobs[0], id = this.ids.get(j.key) ?? this.mine.find((m) => m.key === j.key)?.id ?? j.a["id"];
                if (j.key && !id && j.op !== "save") {
                    this.jobs.shift();
                    continue;
                }
                const r = await this.call(j.op, { ...j.a, ...(j.op === "save" ? { key: j.key } : {}), ...(j.key && id ? { id } : {}) });
                this.jobs.shift();
                had = true;
                this.store();
                if (!r.ok)
                    this.h.refused(r.why ?? "", j.name);
                else if (j.op === "save" && typeof r["id"] === "string") {
                    this.ids.set(j.key, r["id"]);
                    const m = this.mine.find((x) => x.key === j.key);
                    if (m)
                        m.id = r["id"];
                }
                else if (j.op === "forever")
                    this.paying = true;
            }
        }
        catch {
            const j = this.jobs[0];
            if (j && LC_AGAIN.includes(j.op) && this.jobs.some((x, i) => i > 0 && x.op === j.op && x.key === j.key)) {
                this.jobs.shift();
                this.store();
            } /* no connection: all of it waits, the newest of each once */
        }
        finally {
            this.busy = false;
        }
        if (had && !this.jobs.length)
            await this.load();
        else
            this.h.after();
    }
    /** The cloud's own list. A layout that has something waiting here stays as it is on this device. */
    async load() {
        let r;
        try {
            r = await this.call("list", {});
        }
        catch {
            this.h.after();
            return;
        }
        if (!r.ok) {
            this.h.refused(r.why ?? "", "");
            return;
        }
        const l = r["layouts"], held = new Set(this.jobs.map((j) => j.key)), was = new Map([...this.mine, ...this.gone].filter((m) => m.id).map((m) => [m.id, m])), mine = this.mine.filter((m) => m.key && held.has(m.key)), gone = this.gone.filter((m) => m.key && held.has(m.key)), has = new Set([...mine, ...gone].map((m) => m.id));
        for (const { book, ...x } of l) {
            if (has.has(x.id))
                continue;
            const o = was.get(x.id), same = o && !o.part && o.last === x.last, m = { ...x, key: o?.key ?? x.id, book: same ? o.book : book ? JSON.stringify(book) : "", ...(same || (book && !x.guests) ? {} : { part: true }) };
            this.ids.set(m.key, x.id);
            (x.gone ? gone : mine).push(m);
        }
        this.mine.splice(0, this.mine.length, ...mine);
        this.gone.splice(0, this.gone.length, ...gone);
        const o = r["org"];
        this.paying = !!o.waits;
        this.org = { tier: o.tier, ...(o.lower ? { lower: o.lower } : {}), ...(o.forever ? { forever: true } : {}), ...(o.ended ? { ended: o.ended } : {}) };
        this.cents = r["cents"];
        this.loaded = true;
        this.h.after();
    }
    /** The whole of one layout, with its guests, when only its picture or its name is here. False: it needs a connection first. */
    async whole(m) {
        if (!m.part)
            return true;
        try {
            const r = await this.call("open", { id: m.id });
            if (!r.ok) {
                this.h.refused(r.why ?? "", m.name);
                return false;
            }
            m.book = JSON.stringify(r["book"]);
            m.last = this.h.now();
            delete m.part;
            return true;
        }
        catch {
            return false;
        }
    }
}
