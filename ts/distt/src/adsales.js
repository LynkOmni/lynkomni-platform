/** Selling adverts (build section 12; blueprint 67.14, 79.10, 93.6): the TypeScript twin of core/ad_sales.py, checked step by step
 *  against contract/vectors/ad-sales.v1.json. Money is whole US cents; while counting, a thousandth of a cent ("milli") is the unit.
 *  Days are days since 1970, times are minutes since 1970. A step returns "" when it was done, otherwise a short code of why not. */
import { AD_SALES } from "./adsales.generated.js";
import { adMediaProblems, adMediaSigns, adMediaTexts } from "./admedia.js";
const AS_R = AD_SALES, AS_DAY = 1440;
const AS_ST = AS_R.streams, AS_PR = AS_R.prices;
const asHas = (l, x) => l.includes(x), asCut = (a, b) => Math.floor(a / b);
const asCmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The lowest price an advert may offer: cents, times the dearest regional index of its countries; a share is the same everywhere. */
export function adFloor(stream, how, indexes) {
    const base = AS_PR[stream][how];
    return how === "share" ? base : Math.max(1, indexes.length ? Math.max(...indexes.map((i) => asCut(base * i + 50, 100))) : base);
}
/** A sponsor pays its price for each started month, in each country. */
export const sponsorCents = (a) => a.price * a.countries.length * Math.max(0, asCut(a.end - a.start + AS_R.days.month, AS_R.days.month));
/** Everything that is still wrong, all at once, as [field, code]. */
export function adProblems(a, countries, today) {
    const st = AS_ST[a.stream], out = [], K = AS_R.categories, k = a.category;
    if (!st || !asHas(st.how, a.how))
        return [["stream", "stream"]];
    if (!a.name.trim())
        out.push(["name", "name"]);
    if (!a.places.length || a.places.some((p) => !asHas(st.places, p)))
        out.push(["places", "places"]);
    const on = a.countries.map((c) => countries[c]).filter((c) => Boolean(c));
    if (!a.countries.length || on.length < a.countries.length || on.some((c) => !c.on))
        out.push(["countries", "countries"]);
    if (![AS_R.about, K.blocked, K.age_sensitive, K.regulated].some((l) => asHas(l, k)))
        out.push(["category", "category"]);
    else if (asHas(K.blocked, k) || on.some((c) => asHas(c.blocked, k)))
        out.push(["category", "never"]);
    else if (asHas(K.age_sensitive, k) && !on.every((c) => asHas(c.allowed, k)))
        out.push(["category", "age"]);
    else if (asHas(K.regulated, k) && a.countries.some((c) => !asHas(a.licensed, c)))
        out.push(["category", "licence"]);
    const w = Object.values(a.words);
    if (!w.length || w.some((x) => !x.trim()))
        out.push(["words", "words"]);
    else if (w.some((x) => [...x].length > AS_R.words.max))
        out.push(["words", "long"]);
    const low = adFloor(a.stream, a.how, on.map((c) => c.index));
    if (a.price < low || (a.how === "share" && a.price !== low))
        out.push(["price", "price"]);
    if (a.start < today)
        out.push(["start", "past"]);
    if (a.end < a.start)
        out.push(["end", "order"]);
    else if (a.end - a.start >= AS_R.days.longest)
        out.push(["end", "longest"]);
    if (a.how === "month") {
        if (a.total !== sponsorCents(a))
            out.push(["total", "fixed"]);
    }
    else {
        if (a.day < AS_R.prices.day_min)
            out.push(["day", "day"]);
        if (a.total < a.day)
            out.push(["total", "total"]);
    }
    out.push(...adMediaProblems(a.stream, a.media));
    return out;
}
/** What LynkAssist points out to the person who looks; signs only, it never decides. */
export function adSigns(words, media = null) {
    const w = AS_R.words, out = new Set(adMediaSigns(media));
    for (const x of [...Object.values(words), ...adMediaTexts(media)]) {
        const low = x.toLowerCase(), all = [...x];
        if (x.toUpperCase() === x && all.filter((c) => c.toLowerCase() !== c).length >= w.min_shout)
            out.add("shout");
        if (["http", "www.", ".com"].some((k) => low.includes(k)))
            out.add("link");
        if (all.filter((c) => c >= "0" && c <= "9").length >= w.phone_digits)
            out.add("phone");
        if (w.promises.some((k) => low.includes(k)))
            out.add("promise");
        if (x.includes("!!"))
            out.add("marks");
    }
    return [...out].sort(asCmp);
}
/** What a campaign has cost so far, in milli; never above the budget for a day or in all. days: {day: [how many count, their value]}. */
export function adSpent(a, days) {
    let out = 0;
    for (const [n, value] of Object.values(days))
        out += Math.min(a.how === "cpm" ? n * a.price : a.how === "cpc" ? n * a.price * 1000 : asCut(value * a.price, 10), a.day * 1000);
    return Math.min(out, a.total * 1000);
}
/** Whether an approved advert may be handed out now; the day's budget opens evenly, a little ahead. */
export function adMayShow(a, at, today, soFar, local) {
    const utc = asCut(at, AS_DAY), minute = at - utc * AS_DAY, day = local ?? utc; // the first and last day by the clock where the screen stands
    if (day < a.start || day > a.end)
        return false;
    return a.how === "month" || (soFar < a.total * 1000 && today < asCut(a.day * 1000 * Math.min(AS_DAY, minute + AS_R.pacing.ahead_minutes), AS_DAY));
}
export function adAlert(a, day, soFar) {
    if (day > a.end || (a.how !== "month" && soFar >= a.total * 1000))
        return "ended";
    return a.how !== "month" && soFar * 100 >= a.total * 1000 * AS_R.pacing.low_pct ? "low" : "";
}
/** The signs that ask a person to look at clicks. Each find names its clicks. */
export function adOdd(clicks, views) {
    const v = AS_R.invalid, out = [], dev = new Map(), shop = new Map();
    const put = (m, k, c) => { const l = m.get(k); if (l)
        l.push(c);
    else
        m.set(k, [c]); };
    for (const c of [...clicks].sort((a, b) => a[3] - b[3] || asCmp(a[0], b[0]))) {
        put(dev, JSON.stringify([c[1], c[2]]), c);
        put(shop, c[1], c);
    }
    for (const cs of [...dev.values()].sort((a, b) => asCmp(a[0][1], b[0][1]) || asCmp(a[0][2], b[0][2]))) {
        const hit = new Set();
        for (let i = 0; i + v.burst <= cs.length; i++)
            if (cs[i + v.burst - 1][3] - cs[i][3] < v.burst_minutes)
                for (const c of cs.slice(i, i + v.burst))
                    hit.add(c[0]);
        if (hit.size)
            out.push({ sign: "burst", shop: cs[0][1], device: cs[0][2], clicks: [...hit].sort(asCmp) });
    }
    for (const [s, cs] of [...shop.entries()].sort((a, b) => asCmp(a[0], b[0])))
        if (cs.length >= v.shop_clicks && cs.length * 100 >= (views[s] ?? 0) * v.shop_pct)
            out.push({ sign: "rate", shop: s, device: "", clicks: cs.map((c) => c[0]).sort(asCmp) });
    return out;
}
/** Each advertiser's adverts and invoices. teams: {person: the advertiser it works for, or "staff"}. */
export class AdSalesDesk {
    teams;
    ads = new Map();
    docs = [];
    constructor(teams) {
        this.teams = teams;
    }
    own(who, i) { const a = this.ads.get(i); return a && this.teams[who] === a.advertiser ? a : null; }
    draft(who, i, ad) {
        let org = this.teams[who] ?? "";
        const a = this.ads.get(i);
        if (org === "staff" && ad.managed)
            org = ad.advertiser ?? "";
        if (!org || org === "staff" || (a && a.advertiser !== org))
            return "not_yours";
        if (a && a.state !== "draft" && a.state !== "change")
            return "state";
        this.ads.set(i, { ...ad, media: ad.media ?? null, id: i, advertiser: org, maker: who, state: "draft", sent: null, due: null, by: "", rule: "", why: "", decided: null, new: null, new_media: null, told: [] });
        return "";
    }
    send(who, i, countries, at) {
        const a = this.own(who, i);
        if (!a)
            return "not_yours";
        if (a.state !== "draft")
            return "state";
        if (adProblems(a, countries, asCut(at, AS_DAY)).length)
            return "problems";
        a.state = "checking";
        a.sent = at;
        a.due = at + AS_R.look.hours * 60;
        return "";
    }
    words(who, i, words, at, media = null) {
        const a = this.own(who, i), w = Object.values(words);
        if (!a)
            return "not_yours";
        if (a.state !== "approved" && a.state !== "paused")
            return "state";
        if (!w.length || w.some((x) => !x.trim() || [...x].length > AS_R.words.max))
            return "problems";
        if (media && adMediaProblems(a.stream, media.now).length)
            return "problems";
        a.new = { ...words };
        a.new_media = media;
        a.sent = at;
        a.due = at + AS_R.look.hours * 60;
        a.maker = who;
        return "";
    }
    waiting() { return [...this.ads.values()].filter((a) => a.state === "checking" || a.new).sort((a, b) => (a.due ?? 0) - (b.due ?? 0) || asCmp(a.id, b.id)).map((a) => a.id); }
    look(who, i, outcome, rule, why, at) {
        const a = this.ads.get(i), needs = asHas(AS_R.look.needs_rule, outcome);
        if (this.teams[who] !== "staff")
            return "role";
        if (!a || !(a.state === "checking" || a.new))
            return "missing";
        if (a.maker === who)
            return "own";
        if (!asHas(AS_R.look.outcomes, outcome))
            return "outcome";
        if (needs && !asHas(AS_R.rules, rule))
            return "rule";
        if (needs && !why.trim())
            return "why";
        if (a.new) {
            if (outcome === "approved") {
                a.words = a.new;
                if (a.new_media)
                    a.media = a.new_media.now;
            }
            a.new = a.new_media = null;
        }
        else
            a.state = outcome;
        a.by = who;
        a.rule = needs ? rule : "";
        a.why = needs ? why.trim() : "";
        a.decided = at;
        a.due = null;
        return "";
    }
    pause(who, i, on) {
        const a = this.own(who, i);
        if (!a)
            return "not_yours";
        if (a.state !== (on ? "approved" : "paused"))
            return "state";
        a.state = on ? "paused" : "approved";
        return "";
    }
    end(who, i) {
        const a = this.own(who, i);
        if (!a)
            return "not_yours";
        if (!["approved", "paused", "checking", "change", "draft"].includes(a.state))
            return "state";
        a.state = "ended";
        a.new = null;
        a.new_media = null;
        a.due = null;
        return "";
    }
    budget(who, i, day, total, soFar) {
        const a = this.own(who, i);
        if (!a)
            return "not_yours";
        if ((a.state !== "approved" && a.state !== "paused") || a.how === "month")
            return "state";
        if (day < AS_R.prices.day_min)
            return "day";
        if (total < day || total * 1000 < soFar)
            return "total";
        a.day = day;
        a.total = total;
        a.told = a.told.filter((x) => x !== "low");
        return "";
    }
    tell(i, day, soFar) {
        const a = this.ads.get(i);
        if (a.state !== "approved" && a.state !== "paused")
            return "";
        const k = adAlert(a, day, soFar);
        if (k === "ended")
            a.state = "ended";
        if (!k || a.told.includes(k))
            return "";
        a.told.push(k);
        return k;
    }
    close_month(org, month, soFar, at) {
        if (this.docs.some((d) => d.org === org && d.month === month))
            return null;
        const lines = [], was = (i, k) => this.docs.reduce((n, d) => n + d.lines.reduce((m, l) => m + (l.id === i ? l[k] : 0), 0), 0);
        for (const a of [...this.ads.values()].filter((x) => x.advertiser === org).sort((x, y) => asCmp(x.id, y.id))) {
            const spent = soFar[a.id] ?? 0, amount = spent - was(a.id, "amount"), fee = (a.managed ? asCut(spent * AS_R.prices.managed_bps, 10_000) : 0) - was(a.id, "fee");
            if (amount || fee)
                lines.push({ id: a.id, amount, fee });
        }
        const t = lines.reduce((n, l) => n + l.amount + l.fee, 0);
        if (!t)
            return null;
        const d = { kind: t > 0 ? "invoice" : "credit", lines, total: Math.abs(t), n: this.docs.length + 1, org, month, at, due: t > 0 ? at + AS_R.invoice.due_days * AS_DAY : null, paid: null };
        this.docs.push(d);
        return d;
    }
    /** Only the payment partner's own answer calls this. */
    paid(n, at) {
        const d = this.docs.find((x) => x.n === n);
        if (!d || d.kind !== "invoice" || d.paid !== null)
            return "missing";
        d.paid = at;
        return "";
    }
    held(org, at) { return this.docs.some((d) => d.org === org && d.kind === "invoice" && d.paid === null && at >= d.due + AS_R.invoice.hold_days * AS_DAY); }
    running(i, at, today, soFar, local) { const a = this.ads.get(i); return a.state === "approved" && adMayShow(a, at, today, soFar, local) && !this.held(a.advertiser, at); }
}
