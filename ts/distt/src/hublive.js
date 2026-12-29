/** LynkHub on the page (build section 11): the same rules as core/hub.py (shared cases: contract/vectors/developers.v1.json hub) and the same
 *  steps as services/hub.py, on practice businesses. An app is joined only after exactly what runs was looked at and the business said yes
 *  to each permission by name; on leaving everything stops at once and the app has to say the data is gone. */
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_EVENTS, devEndpointProblem, devMay, devWrites } from "./devrules.js";
const HB = DEVELOPERS.hub, HB_DAY = 86400;
const hbNo = (why) => ({ ok: false, why });
const HB_REACH = /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_]+|\+?\d[\d\s().-]{7,}\d|https?:\/\/|www\./iu;
const hbHas = (text, w) => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text);
const hbLen = (v, k) => { const n = typeof v === "string" ? [...v.trim()].length : -1, [lo, hi] = HB.listing[k]; return n >= lo && n <= hi; };
export const hbPriceOk = (p) => Number.isSafeInteger(p.cents) && p.cents > 0 && p.cents <= 1e8 && HB.offers.periods.includes(p.period);
/** Every problem of an app's page at once, each with its place. */
export function hbProblems(x, scopes) {
    const T = ["name", "short", "long", "notes"], bad = T.filter((k) => !hbLen(x[k], k)).map((k) => [k, "length"]);
    if (!HB.kinds.includes(x.kind ?? ""))
        bad.push(["kind", "choose"]);
    if (!HB.groups.includes(x.group ?? ""))
        bad.push(["group", "choose"]);
    if (!HB.seen_by.includes(x.seen_by ?? ""))
        bad.push(["seen_by", "choose"]);
    for (const k of T) {
        const v = x[k];
        if (typeof v !== "string")
            continue;
        for (const w of HB.never)
            if (hbHas(v, w))
                bad.push([k, `never_say:${w}`]);
        if (HB_REACH.test(v))
            bad.push([k, "reach_outside"]);
    }
    for (const k of ["privacy", "help"])
        if (typeof x[k] !== "string" || devEndpointProblem(x[k]))
            bad.push([k, "address"]);
    const asks = x.permissions ?? {};
    for (const s of [...new Set([...scopes, ...Object.keys(asks)])].sort()) {
        const a = asks[s];
        if (!scopes.includes(s))
            bad.push([`permissions.${s}`, "not_asked"]);
        else if (!a || !hbLen(a.why, "why") || typeof a.needed !== "boolean")
            bad.push([`permissions.${s}`, "why"]);
    }
    if (Object.keys(asks).length && !Object.values(asks).some((a) => a.needed === true))
        bad.push(["permissions", "none_needed"]);
    if (x.price && !hbPriceOk(x.price))
        bad.push(["price", "price"]);
    return bad;
}
export const hbPersonal = (s) => HB.personal_apis.includes(s.split(":")[0]);
export const hbRisk = (scopes) => (scopes.some(devWrites) ? "high" : scopes.some(hbPersonal) ? "middle" : "low");
export const hbPeople = (scopes) => (hbRisk(scopes) === "low" ? HB.people.reads : HB.people.changes_or_personal);
export function hbStars(given) { const n = given.length; return { reviews: n, tenths: n < HB.reviews.shown_from ? null : Math.floor((given.reduce((a, b) => a + b, 0) * 20 + n) / (2 * n)) }; }
/** How well the words fit, then checked quality, then the name. Never paid. */
export function hbFind(apps, words = "", group = "", kind = "") {
    const ask = (words.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((w) => [...w].length > 1), low = (s) => s.toLowerCase();
    return apps.filter((a) => (!group || a.group === group) && (!kind || a.kind === kind)).map((a) => ({ a, fit: ask.reduce((n, w) => n + (low(a.name).includes(w) ? 3 : low(a.short).includes(w) ? 2 : low(`${a.long} ${a.about}`).includes(w) ? 1 : 0), 0) })).filter((x) => !ask.length || x.fit)
        .sort((x, y) => y.fit - x.fit || Number(y.a.quality) - Number(x.a.quality) || (low(x.a.name) < low(y.a.name) ? -1 : low(x.a.name) > low(y.a.name) ? 1 : 0)).map((x) => x.a);
}
export class LiveHub {
    X;
    rows = [];
    joined = [];
    gone = [];
    reviews = [];
    reports = [];
    constructor(X) {
        this.X = X;
        X.gate = (b, a, s) => this.inside(a, b) !== undefined && s in (this.row(a)?.live?.permissions ?? {});
    }
    row(app) { return this.rows.find((r) => r.app === app); }
    inside(app, business) { return this.joined.find((j) => j.app === app && j.business === business && j.left === null); }
    mine(app, who) { const a = this.X.app(app); return a && devMay(this.X.role(a, who) ?? "", "team") ? a : null; }
    hook(a, p) { return a.hooks.find((h) => h.id === p?.leave_hook && h.on === "on"); }
    mark(p, a) { return JSON.stringify([p.kind, p.leave_hook, p.price, Object.entries(p.permissions).map(([s, v]) => [s, v.needed]).sort(), a.rules.filter((r) => r.on).map((r) => JSON.stringify([r.when, r.do, r.how, r.fields])).sort()]); }
    // ---- the developer
    write(app, who, page) {
        if (!this.mine(app, who))
            return hbNo("owner");
        const r = this.row(app);
        if (r) {
            r.draft = page;
            r.sent = null;
        }
        else
            this.rows.push({ app, state: "draft", live: null, draft: page, mark: "", looked: 0, version: 0, sent: null, yes: 0, note: "", test: null, invited: [], news: [] });
        return { ok: true };
    }
    /** The leave notice with a made-up business: the practice server answers it like a real one. */
    testLeave(app, who) { const a = this.mine(app, who), r = this.row(app); if (!a || !r)
        return hbNo("owner"); if (!this.hook(a, r.draft ?? r.live))
        return hbNo("mend"); r.test = { id: `lv${this.X.next()}`, answered: this.X.server === 200 }; return r.test.answered ? { ok: true } : hbNo("gone"); }
    problems(app) {
        const a = this.X.app(app), r = this.row(app), p = r?.draft ?? r?.live;
        if (!a || !r || !p)
            return [];
        const A = HB.automatic, from = this.X.now() - A.test_days * HB_DAY;
        const bad = hbProblems(p, a.scopes), l = this.X.log.filter((q) => q.app === app && q.at > from), t = l.filter((q) => q.env === "test"), good = t.filter((q) => q.status < 400).length, wrong = t.length - good;
        if (this.rows.some((o) => o.app !== app && o.live && o.live.name.trim().toLowerCase() === p.name.trim().toLowerCase()))
            bad.push(["name", "taken"]);
        if (!this.hook(a, p))
            bad.push(["leave_hook", "address"]);
        const used = new Set([...l.filter((q) => q.status < 400).map((q) => q.scope), ...a.hooks.flatMap((h) => h.sends.filter((s) => s.state === "confirmed").map((s) => `${DEV_EVENTS[s.type].api}:${DEV_EVENTS[s.type].scope}`))]);
        if (good < A.good_calls)
            bad.push(["practice", "too_few"]);
        if (wrong * 100 > A.most_bad_percent * t.length)
            bad.push(["practice", "too_many_bad"]);
        for (const s of a.scopes)
            if (!used.has(s))
                bad.push([`permissions.${s}`, "never_used"]);
        if (!r.test?.answered)
            bad.push(["leave", "not_answered"]);
        return bad;
    }
    send(app, who) {
        const a = this.mine(app, who), r = this.row(app);
        if (!a || !r)
            return hbNo("owner");
        if (!r.draft || r.sent !== null)
            return hbNo("nothing");
        if (this.problems(app).length)
            return hbNo("mend");
        if (r.live && r.state === "listed" && this.mark(r.draft, a) === r.mark && this.X.now() - r.looked < (HB.people.again_after_days - 60) * HB_DAY) {
            this.publish(r, a, r.looked);
            return { ok: true, listed: true };
        }
        r.sent = this.X.now();
        r.yes = 0;
        r.note = "";
        if (r.state !== "listed" && r.state !== "paused")
            r.state = "sent";
        return { ok: true, listed: false };
    }
    /** One reviewer's answer; each call is another person. A no sends it back with its reason. */
    look(app, yes, note = "") {
        const r = this.row(app), a = this.X.app(app);
        if (!r || !a || !r.draft || r.sent === null)
            return null;
        if (!yes) {
            r.sent = null;
            r.note = note;
            if (!r.live)
                r.state = "returned";
            return r.state;
        }
        r.yes++;
        if (r.yes < hbPeople(Object.keys(r.draft.permissions))) {
            if (r.state === "sent")
                r.state = "checking";
            return r.state;
        }
        this.publish(r, a, this.X.now());
        return r.state;
    }
    publish(r, a, looked) { r.live = r.draft; r.draft = null; r.sent = null; r.mark = this.mark(r.live, a); r.looked = looked; r.version++; r.news.unshift({ n: r.version, notes: r.live.notes, at: this.X.now() }); r.state = "listed"; }
    /** Is what runs still what was looked at? */
    current(app) { const r = this.row(app), a = this.X.app(app); return !!r?.live && !!a && [...a.scopes].sort().join() === Object.keys(r.live.permissions).sort().join() && this.mark(r.live, a) === r.mark; }
    figures(app) { const j = this.joined.filter((x) => x.app === app && x.left === null); return { inside: j.filter((x) => x.ends === null).length, trying: j.filter((x) => x.ends !== null).length, left: this.gone.filter((g) => g.app === app).length }; }
    // ---- the business
    show(app) { const r = this.row(app), p = r?.live; return r && p ? { app, page: p, name: p.name, short: p.short, long: p.long, kind: p.kind, group: p.group, about: Object.keys(p.permissions).join(" ").replace(/[:.]/g, " "), quality: this.missing(app).length === 0, risk: hbRisk(Object.keys(p.permissions)), looked: r.looked, stars: hbStars(this.reviews.filter((v) => v.app === app).map((v) => v.stars)), news: r.news } : null; }
    find(business, words = "", group = "", kind = "") { return hbFind(this.rows.filter((r) => r.state === "listed" && r.live && (r.live.seen_by === "everyone" || r.invited.includes(business))).map((r) => this.show(r.app)), words, group, kind); }
    join(business, app, scopes, trial = false) {
        const r = this.row(app), p = r?.live;
        if (!r || !p || r.state !== "listed" || (p.seen_by === "invited" && !r.invited.includes(business)))
            return hbNo("closed");
        if (!this.current(app))
            return hbNo("changed");
        if (trial && scopes.some(devWrites))
            return hbNo("trial_reads");
        if (scopes.some((s) => !(s in p.permissions)) || !scopes.length || Object.entries(p.permissions).some(([s, v]) => v.needed && !(trial && devWrites(s)) && !scopes.includes(s)))
            return hbNo("needed");
        const old = this.joined.find((j) => j.app === app && j.business === business);
        if (trial && old)
            return hbNo("tried");
        const t = this.X.now(), ends = trial ? t + HB.trial.days * HB_DAY : null;
        if (old) {
            this.stop(business, app);
            this.joined = this.joined.filter((j) => j !== old);
        }
        this.joined.push({ app, business, at: t, ends, left: null, price: trial ? null : this.priceFor(app, business) });
        for (const s of scopes)
            this.X.allow(business, app, s, true);
        return { ok: true, ends };
    }
    /** One yes for several businesses of a person: all of them or none. */
    joinAll(businesses, app, scopes) { const l = businesses.filter((b) => !this.inside(app, b)); for (const b of l) {
        const r = this.join(b, app, scopes);
        if (!r.ok) {
            for (const x of l)
                if (x !== b && this.inside(app, x)) {
                    this.stop(x, app);
                    this.joined = this.joined.filter((j) => j.app !== app || j.business !== x);
                }
            return r;
        }
    } return { ok: true }; }
    offers = [];
    /** A price for one business; the owner or a manager answers it. */
    offer(app, who, business, price, days = 30) { const r = this.row(app); if (!this.mine(app, who) || !r?.live)
        return hbNo("owner"); if (!hbPriceOk(price))
        return hbNo("mend"); this.offers = this.offers.filter((o) => o.app !== app || o.business !== business || o.state !== "open"); if (r.live.seen_by === "invited" && !r.invited.includes(business))
        r.invited.push(business); this.offers.push({ id: `of${this.X.next()}`, app, business, price, ends: this.X.now() + days * HB_DAY, state: "open" }); return { ok: true }; }
    answer(id, yes) { const o = this.offers.find((x) => x.id === id && x.state === "open" && x.ends > this.X.now()); if (!o)
        return hbNo("gone"); o.state = yes ? "accepted" : "declined"; return { ok: true }; }
    priceFor(app, business) { return this.offers.find((o) => o.app === app && o.business === business && o.state === "accepted" && o.ends > this.X.now())?.price ?? this.row(app)?.live?.price ?? null; }
    /** What is missing for checked quality, from the app's own figures. */
    missing(app) {
        const Q = HB.quality, from = this.X.now() - Q.days * HB_DAY, l = this.X.log.filter((q) => q.app === app && q.env === "live" && q.at > from), n = (this.X.app(app)?.hooks ?? []).filter((h) => h.env === "live").flatMap((h) => h.sends).filter((x) => x.state === "confirmed" || x.state === "failed"), out = [];
        if (l.length < Q.least_calls)
            out.push("calls");
        if (l.filter((q) => q.status >= 400).length * 100 > Q.most_bad_percent * l.length)
            out.push("bad");
        if (n.length && n.filter((x) => x.state === "confirmed").length * 100 < Q.least_notices_percent * n.length)
            out.push("notices");
        const s = hbStars(this.reviews.filter((v) => v.app === app).map((v) => v.stars));
        if (s.tenths === null || s.tenths < Q.least_stars_tenths)
            out.push("stars");
        if (this.gone.some((g) => g.app === app && g.late))
            out.push("leaves");
        return out;
    }
    stop(business, app) { for (const s of [...this.X.gives(business, app)])
        this.X.allow(business, app, s, false); for (const r of this.X.app(app)?.rules ?? []) {
        r.yes = r.yes.filter((b) => b !== business);
        for (const x of r.runs)
            if (x.from === business && x.state === "waiting") {
                x.state = "failed";
                x.code = "no_consent";
            }
    } }
    leave(business, app) { const j = this.inside(app, business); if (!j)
        return hbNo("gone"); j.left = this.X.now(); this.stop(business, app); this.gone.unshift({ id: `lv${this.X.next()}`, app, business, at: j.left, done: null, late: false }); return { ok: true }; }
    /** The app says that everything of this business is gone. */
    deleted(id) { const g = this.gone.find((x) => x.id === id); if (!g)
        return; g.done ??= this.X.now(); g.late = false; const r = this.row(g.app); if (r?.state === "paused" && !this.gone.some((x) => x.app === g.app && x.late))
        r.state = "listed"; }
    deleteBy(g) { return g.at + HB.leave.answer_days * HB_DAY; }
    review(business, app, stars, words) {
        const j = this.joined.find((x) => x.app === app && x.business === business), t = this.X.now();
        if (!j || t - j.at < HB.reviews.after_days * HB_DAY || !this.X.log.some((q) => q.app === app && q.business === business && q.env === "live" && q.status < 400))
            return hbNo("early");
        if (!Number.isInteger(stars) || stars < 1 || stars > 5 || [...words].length > HB.reviews.words[1] || HB_REACH.test(words))
            return hbNo("mend");
        this.reviews = this.reviews.filter((v) => v.app !== app || v.business !== business);
        this.reviews.unshift({ app, business, stars, words: words.trim(), at: t });
        return { ok: true };
    }
    report(business, app, why, words) { if (!HB.reports.includes(why))
        return hbNo("mend"); this.reports.push({ app, business, why, words: [...words].slice(0, 1000).join(""), at: this.X.now() }); return { ok: true }; }
    /** Trials that end, answers that are late, and checks that are too old. */
    tick() {
        const t = this.X.now();
        for (const j of [...this.joined])
            if (j.left === null && j.ends !== null && j.ends <= t)
                this.leave(j.business, j.app);
        for (const g of this.gone)
            if (g.done === null && t >= this.deleteBy(g)) {
                g.late = true;
                const r = this.row(g.app);
                if (r?.state === "listed")
                    r.state = "paused";
            }
        for (const r of this.rows)
            if (r.state === "listed" && t - r.looked >= (HB.people.again_after_days + HB.people.grace_days) * HB_DAY)
                r.state = "paused";
    }
}
