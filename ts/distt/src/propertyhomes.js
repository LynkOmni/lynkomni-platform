/** The homes a business has to let, for anyone who looks (build section 9B; shop.lynkomni.com/(username)/homes; rules in
 *  catalog/property.v1.json links.homes), on LynkProperty's own ads, viewings and applications. Looking needs no account. It gives out the
 *  whole cost each month and only the neighbourhood; who lives there, who else applied and who reported is never given. */
import { PROPERTY } from "./property.generated.js";
const PH = PROPERTY.links.homes, phNo = (why) => ({ ok: false, why });
export class LiveHomes {
    h;
    ahead;
    links;
    report_;
    reports = [];
    /** report: hands it to LynkSafety, which gives its own number (LORPT-). */
    constructor(h, ahead, links, report_ = () => null) {
        this.h = h;
        this.ahead = ahead;
        this.links = links;
        this.report_ = report_;
    }
    ad(id) { return this.links.adverts.find((a) => a.id === id && a.state === "up"); }
    home(id) { this.links.tidy(); const s = this.links.shown(id); return s ? { id, ...s } : null; }
    /** Cheapest first by what is really paid each month, one currency after another: two currencies are never compared. */
    list(look = {}) {
        this.links.tidy();
        const all = this.links.adverts.flatMap((a) => { const s = this.home(a.id); return s ? [s] : []; });
        return all.filter((x) => (!look.kind || x.kind === look.kind) && (!look.by || x.from <= look.by) && (!look.most || (x.currency === look.most.currency && x.monthly <= look.most.amount))).sort((a, b) => (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : a.monthly - b.monthly || (a.id < b.id ? -1 : 1)));
    }
    kinds() { return [...new Set(this.list().map((x) => x.kind))]; }
    // ---- viewings ----
    times(id) { const a = this.ad(id), now = this.ahead.now(); return a ? this.ahead.views.filter((v) => v.unit === a.unit && !v.person && v.from >= now).map(({ id: x, from, to }) => ({ id: x, from, to })).sort((x, y) => x.from - y.from) : []; }
    book(person, id, view) {
        if (!person)
            return phNo("sign_in");
        if (!this.times(id).some((t) => t.id === view))
            return phNo("gone");
        if (this.mine(person).length >= PH.views_most && !this.mine(person).some((v) => v.ad === id))
            return phNo("too_many");
        return this.ahead.takeView(view, person);
    }
    back(person, view) { return this.ahead.leaveView(view, person); }
    /** A person's own viewings until each one ends, with the exact address: the place, the door and where it is. */
    mine(person) {
        const now = this.ahead.now();
        return this.ahead.views.filter((v) => v.person === person && v.to > now).sort((a, b) => a.from - b.from).map((v) => { const u = this.h.unit(v.unit), w = this.links.where(v.unit, person); return { view: v.id, ad: this.links.adverts.find((a) => a.unit === v.unit && a.state === "up")?.id ?? null, from: v.from, to: v.to, where: `${this.h.place(u.place).name} · ${u.name}`, spot: w?.exact ? { lat: w.lat, lon: w.lon } : null }; });
    }
    // ---- applying ----
    /** The same for everybody, set before anyone applies; null while the business takes no applications for it. */
    asks(id) { const a = this.ad(id); return a ? this.h.asks[a.unit] ?? null : null; }
    applied(person, id) { const a = this.ad(id), x = a && this.h.applied.filter((y) => y.unit === a.unit && y.person === person).at(-1); return x ? { state: x.state, missing: this.h.missing(x.id) } : null; }
    /** What the person can show is only ticked here: a number of an identity document is never typed into an application. */
    apply(person, id, shows) { const a = this.ad(id), asks = this.asks(id); if (!person)
        return phNo("sign_in"); if (!a)
        return phNo("gone"); if (!asks)
        return phNo("not_open"); return this.h.apply(person, a.unit, Object.fromEntries(shows.filter((s) => asks.includes(s)).map((s) => [s, "✓"]))); }
    report(person, id, why) {
        if (!person)
            return phNo("sign_in");
        if (!this.ad(id))
            return phNo("gone");
        if (!PH.reports.includes(why))
            return phNo("why");
        if (this.reports.some((r) => r.ad === id && r.person === person))
            return { ok: true };
        const no = this.report_({ ad: id, why });
        this.reports.push({ ad: id, person, why, day: this.h.today() });
        return { ok: true, ...(no ? { id: no } : {}) };
    }
}
