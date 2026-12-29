/** Everything together in LynkBooking (section 8; blueprint 64; the tasks BKG-21 to BKG-30), on ts/src/bookfind.ts and ts/src/visitlive.ts: one order of many services, one part
 *  that fails, a mixed sentence, a rush of searches, the month's plan and commission, moving in, a stolen staff account and partners that fail together. Money is whole
 *  minor units, times are whole seconds, and people are only references. LynkOmni holds no money: the partners named here take it. */
import { VISITS } from "./visits.generated.js";
import { BOOKFIND } from "./bookfind.generated.js";
import { bfRead } from "./bookfind.js";
import { vsShare } from "./visitlive.js";
const MXR = VISITS.plans;
/** One order: paid at once where one partner takes every currency in it, else once for each partner; each part keeps its own ticket, rule and refund. */
export class MxOrder {
    parts;
    paid = new Map();
    plan = [];
    constructor(l) { this.parts = l.map((x) => ({ ...x, state: "waits", ticket: null, owed: 0 })); }
    pays(partners) { let left = this.parts.filter((p) => p.state !== "cancelled"); const out = []; while (left.length) {
        const best = partners.map((q) => ({ q, l: left.filter((p) => q.currencies.includes(p.currency) && q.svcs.includes(p.svc)) })).sort((a, b) => b.l.length - a.l.length)[0];
        if (!best?.l.length)
            return { missing: left.map((p) => p.id) };
        const m = new Map();
        for (const p of best.l)
            m.set(p.currency, (m.get(p.currency) ?? 0) + p.price);
        out.push({ partner: best.q.id, parts: best.l.map((p) => p.id), sums: [...m].map(([currency, amount]) => ({ currency, amount })) });
        left = left.filter((p) => !best.l.includes(p));
    } return out; }
    ask(key) { if (this.paid.has(key))
        return false; this.paid.set(key, "asked"); return true; }
    partner(key, yes) { if (this.paid.get(key) !== "asked")
        return false; this.paid.set(key, yes ? "yes" : "no"); return true; }
    /** The supplier's own answer. A part that was paid and is not given is owed back in full, and only that part. */
    supplier(id, ticket) { const p = this.parts.find((x) => x.id === id); if (!p || p.state !== "waits")
        return; if (ticket) {
        p.state = "confirmed";
        p.ticket = ticket;
    }
    else {
        p.state = "failed";
        p.owed = [...this.paid.values()].includes("yes") ? p.price : 0;
    } }
    cancel(id) { const p = this.parts.find((x) => x.id === id); if (!p || p.state !== "confirmed")
        return 0; p.state = "cancelled"; p.owed = p.rule === "free" ? p.price : p.rule === "none" ? 0 : Math.round((p.price * p.back_bp) / 10000); return p.owed; }
    offer(l) { this.plan = l.map((x) => ({ ...x, said: null })); }
    say(id, yes) { const x = this.plan.find((y) => y.id === id); if (!x || x.said !== null)
        return false; x.said = yes; return true; }
    changes() { return this.plan.filter((x) => x.said === true).map((x) => x.id); }
    owed() { const m = new Map(); for (const p of this.parts)
        if (p.owed)
            m.set(p.currency, (m.get(p.currency) ?? 0) + p.owed); return m; }
}
/** A sentence with several services in it: what was understood of each, shown before anything is looked for. A service word beside a word for "near" is a place, and
 *  a word before a service ("a cheap room") belongs to it: the sentence is cut at the last comma or joining word before each service. Languages that write without spaces,
 *  put "near" after the place, join small words to the next one or change a word's ending are read by the register's `mix` rules. */
export function mxRead(text, x) {
    const M = BOOKFIND.mix, base = x.lang.split("-")[0], solid = M.no_spaces.includes(base), after = M.near_after.includes(base), pre = M.joined_before[base] ?? "";
    const flat = (w) => w.toLocaleLowerCase(x.lang).replace(/['’]/g, " ").trim(), low = ` ${flat(text.replace(/[,;،、，]/g, " , ").replace(/[!?:()"。]/g, " ")).replace(/\s+/g, " ")} `, hits = [];
    const safe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), rx = (w) => new RegExp(solid ? safe(w) : `(?<= )${pre}${safe(w)}${w.length >= M.ending_from ? `\\p{L}{0,${M.ending_max}}` : ""}(?= )`, "gu"), has = (part, l) => l.some((w) => flat(w) !== "" && rx(flat(w)).test(part));
    for (const [svc, words] of Object.entries(x.names))
        for (const w of words)
            if (flat(w))
                for (const m of low.matchAll(rx(flat(w))))
                    hits.push({ svc: svc, at: m.index, len: m[0].length });
    hits.sort((a, b) => a.at - b.at || b.len - a.len);
    const l = hits.filter((h, i) => !hits.slice(0, i).some((o) => h.at < o.at + o.len)), few = (s, end) => solid ? (end ? s.slice(-4) : s.slice(0, 4)) : ` ${(end ? s.trim().split(" ").slice(-3) : s.trim().split(" ").slice(0, 2)).join(" ")} `;
    const beside = (h) => { const i = l.findIndex((o) => o.at === h.at), a = l[i - 1], b = l[i + 1]; return has(after ? few(low.slice(h.at + h.len, b ? b.at : low.length), false) : few(low.slice(a ? a.at + a.len : 0, h.at), true), x.near); };
    const main = l.filter((h) => !beside(h)), all = bfRead(text, x), cut = (i) => { if (!i)
        return 0; const a = main[i - 1], h = main[i], from = a.at + a.len, gap = low.slice(from, h.at), c = Math.max(-1, ...[...x.joins.map(flat).filter(Boolean), ","].flatMap((j) => [...gap.matchAll(solid || j === "," ? new RegExp(safe(j), "gu") : new RegExp(`(?<= )${safe(j)}(?= )`, "gu"))].map((m) => m.index))); return c < 0 ? h.at : from + c; };
    return main.map((h, i) => { const from = cut(i), to = i + 1 < main.length ? cut(i + 1) : low.length, part = ` ${low.slice(from, to)} `, r = bfRead(part, x), n = l.find((o) => beside(o) && o.at >= from && o.at < to); return { svc: h.svc, date: r.date || all.date, guests: r.guests ?? all.guests, ...(r.nights === null ? {} : { nights: r.nights }), near: n?.svc ?? "", cheapest: has(part, x.cheap) }; });
}
/** A rush of searches: the same question in the same moment is worked out once, and a sale anywhere in its answer makes it new again. */
export class MxRush {
    look;
    keep_s;
    made = 0;
    kept = new Map();
    where = new Map();
    constructor(look, keep_s = 5) {
        this.look = look;
        this.keep_s = keep_s;
    }
    ask(q, now) { const k = this.kept.get(q); if (k && now < k.t + this.keep_s)
        return k.rows; this.made++; const rows = this.look(q); this.kept.set(q, { t: now, rows }); for (const r of rows)
        (this.where.get(r.id) ?? this.where.set(r.id, new Set()).get(r.id)).add(q); return rows; }
    sold(id) { for (const q of this.where.get(id) ?? [])
        this.kept.delete(q); this.where.delete(id); }
}
/** The month of a business: the locked plan, places and bookings above those included, less when held with a partner service. Bookings are counted over all its places. */
export function mxMonth(tier, places, bookings, bundle) { const i = MXR.tiers.indexOf(tier), more = Math.max(0, places - MXR.places[i]), each = MXR.extra_place_cents[i] ?? null; if (more && each === null)
    return null; const over = Math.max(0, bookings - MXR.bookings[i] * places), b = i ? Math.ceil(over / 1000) * MXR.extra_1000_cents : 0, plan = MXR.prices[i] * 100, p = more * (each ?? 0), off = bundle ? -Math.round((plan * MXR.bundle_bps) / 10000) : 0, lines = [["plan", plan], ["places", p], ["bookings", b], ["together", off]].filter(([, a]) => a).map(([what, amount]) => ({ what, amount })); return { lines, total: plan + p + b + off }; }
/** Commission once for a customer LynkBooking brought to a business; afterwards they are the business's own, however they come. */
export class MxBrought {
    own = new Set();
    taken = 0;
    visit(business, customer, source, price, bp) { const k = `${business}|${customer}`, first = !this.own.has(k); this.own.add(k); const c = first && source === "search" ? vsShare(price, bp) : 0; this.taken += c; return c; }
}
/** Customers and coming bookings move in: every wrong row is named with its reason, and nothing goes live before a person has looked at the report. */
export class MxMoveIn {
    good = [];
    wrong = [];
    live = false;
    looked = false;
    check(customers, l, services, now) { const c = new Set(customers), seen = new Set(); this.good = []; this.wrong = []; this.looked = this.live = false; l.forEach((x, row) => { const why = seen.has(x.id) ? "twice" : !c.has(x.customer) ? "customer" : x.at < now ? "past" : !services.has(x.service) ? "service" : !Number.isInteger(x.guests) || x.guests < 1 ? "people" : null; seen.add(x.id); if (why)
        this.wrong.push({ row, why });
    else
        this.good.push(x.id); }); return { ok: this.good.length, wrong: this.wrong.length }; }
    look(by, role) { if (!by || !["owner", "manager"].includes(role))
        return false; this.looked = true; return true; }
    go(without_wrong) { if (!this.looked || (this.wrong.length && !without_wrong))
        return false; this.live = true; return true; }
}
/** A staff account does what it never does: the change waits, somebody else looks, and all it did in that time can be put back. It is never an accusation. */
export class MxAccount {
    hours;
    devices;
    prices;
    done = [];
    stopped = false;
    asks = [];
    constructor(hours, devices, prices) {
        this.hours = hours;
        this.devices = devices;
        this.prices = prices;
    }
    odd(minute, device) { return [...(minute < this.hours[0] || minute >= this.hours[1] ? ["hour"] : []), ...(this.devices.has(device) ? [] : ["device"])]; }
    price(id, to, t, minute, device) { const was = this.prices.get(id) ?? 0, why = [...this.odd(minute, device), ...(was && Math.abs(to - was) * 10 >= was * 3 ? ["amount"] : [])]; if (this.stopped || why.length > 1) {
        this.stopped = true;
        this.asks.push({ what: `price:${id}`, why });
        return "please_check";
    } this.prices.set(id, to); this.done.push({ id, what: "price", was, now: to, t }); return "done"; }
    copy(n, minute, device) { const why = [...this.odd(minute, device), ...(n > 100 ? ["amount"] : [])]; if (this.stopped || why.length) {
        this.stopped = this.stopped || why.length > 1;
        this.asks.push({ what: "customers", why });
        return "please_check";
    } return "done"; }
    back(since, by, account) { if (by === account)
        return 0; let n = 0; for (const d of [...this.done].reverse())
        if (d.t >= since) {
            this.prices.set(d.id, d.was);
            n++;
        } this.done = this.done.filter((d) => d.t < since); return n; }
    again(by, account) { if (by === account)
        return false; this.stopped = false; return true; }
}
/** Partners fail together: one request for each payment, however often it is sent, and words that are true all the time. */
export class MxStorm {
    up;
    p = new Map();
    texts = [];
    constructor(up) {
        this.up = up;
    }
    pay(key) { const x = this.p.get(key) ?? { state: "queued", ref: null, tries: 0 }; if (x.state === "queued" && this.up.servers && this.up.payment) {
        this.p.set(key, { ...x, state: "sent", tries: x.tries + 1 });
        return "sent";
    } this.p.set(key, x); return x.state; }
    answer(key, yes, ref) { const x = this.p.get(key); if (!x || x.state !== "sent")
        return false; this.p.set(key, { ...x, state: yes ? "confirmed" : "failed", ref }); return true; }
    says(key) { const s = this.p.get(key)?.state ?? "queued"; return s === "confirmed" ? "paid" : s === "failed" ? "not_paid" : s === "sent" ? "waits_for_payment_partner" : !this.up.servers ? "waits_for_network" : this.up.payment ? "not_sent_yet" : "waits_for_payment_partner"; }
    tell(key) { if (this.up.text) {
        if (!this.texts.includes(key))
            this.texts.push(key);
        return "text";
    } return "bell"; }
}
/** What one person can do without help, for each step of a booking: a step with no way is a mistake of ours and is named. */
export function mxSteps(ways, person, steps = ["book", "change", "pay_cash", "get_in"]) { const by = new Map(steps.map((s) => [s, Object.entries(ways).filter(([, w]) => w.steps.includes(s) && w.needs.every((n) => person.has(n))).map(([k]) => k)])); return { by, none: steps.filter((s) => !by.get(s).length) }; }
/** The ways LynkBooking gives today, and what each needs of a person. */
export const MX_WAYS = { screen: { steps: ["book", "change", "pay_cash", "get_in"], needs: ["sees", "reads", "smartphone"] }, screen_read_aloud: { steps: ["book", "change", "pay_cash", "get_in"], needs: ["hears", "smartphone"] }, spoken_menu: { steps: ["book", "change"], needs: ["hears", "phone"] }, menu: { steps: ["book", "change"], needs: ["sees", "reads", "phone"] }, desk: { steps: ["book", "change", "pay_cash", "get_in"], needs: [] }, spoken_number: { steps: ["get_in"], needs: ["phone"] } };
