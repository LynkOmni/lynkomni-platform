export const pbKey = (name) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export class PlaceBook {
    other;
    town;
    own = new Map();
    log = [];
    /** other: what LynkCRM or another service already knows; town: a larger town with exactly this name. */
    constructor(other = () => null, town = () => null) {
        this.other = other;
        this.town = town;
    }
    set(name, at, who) {
        if (!pbKey(name))
            return { ok: false, why: "tc_why_places" };
        if (!at)
            return { ok: false, why: "fcm_why_place" };
        this.own.set(pbKey(name), [...at]);
        this.log.push({ who, what: "placed", name: name.trim() });
        return { ok: true };
    }
    clear(name, who) { const had = this.own.delete(pbKey(name)); if (had)
        this.log.push({ who, what: "taken_off", name: name.trim() }); return had; }
    get(name) {
        if (!pbKey(name))
            return null;
        const a = this.own.get(pbKey(name));
        if (a)
            return { at: a, by: "person" };
        const b = this.other(name);
        if (b)
            return { at: b, by: "records" };
        const c = this.town(name);
        return c ? { at: c, by: "town" } : null;
    }
    missing(names) { const seen = new Set(); return names.filter((n) => { const k = pbKey(n); if (!k || seen.has(k) || this.get(n))
        return false; seen.add(k); return true; }); }
}
