/** Pay a provider on a page (blueprint 85; build section 9): the same steps as services/essential.py on the rules of ts/src/essential.ts,
 *  for the person's account, a counter and LynkKiosk. In use every answer here is written by the cloud; a page never confirms anything by
 *  itself: only `paid` (the payment partner) and `answer` (the provider) move a purchase on. */
import { ESSENTIAL } from "./essential.generated.js";
import { esHabit, ES_SERVICES, esAskAgainAt, esBestValue, esBudget, esBulkCheck, esDetailProblem, esHealth, esHeld, esMayMove, esMayReport, esMustConfirm, esNextDay, esOffersAge, esPrice, esRegularDue, esService, esSigns } from "./essential.js";
const ES_DAY = 86400, ES_OVER = ["payment_failed", "stopped", "refunded"];
export class LiveEssential {
    providers;
    who;
    now;
    rate;
    opts;
    buys = new Map();
    quotes = new Map();
    saved = [];
    regular = [];
    watches = [];
    bulks = [];
    reports = new Map();
    shares = new Map();
    home = null;
    answers = new Map();
    keys = new Map();
    seen = new Map();
    n = 0;
    /** `rate`: a live rate from the licensed exchange partner, or null where there is none. */
    constructor(providers, who, now, rate = () => null, opts = {}) {
        this.providers = providers;
        this.who = who;
        this.now = now;
        this.rate = rate;
        this.opts = opts;
    }
    id = (p) => `${p}${++this.n}`;
    p = (id) => { const p = this.providers.find((x) => x.id === id); if (!p)
        throw new Error("provider"); return p; };
    plan(feature) { if (this.opts.may && !this.opts.may(feature))
        throw new Error("plan"); }
    services(country) { return ES_SERVICES.map((s) => ({ id: s.id, group: s.group, open: this.find(s.id, country).length > 0 })); }
    find(service, country) {
        if (this.opts.ready && !this.opts.ready(service, country))
            return [];
        return this.providers.filter((p) => p.services.includes(service) && p.countries.includes(country)).map((p) => Object.assign(Object.create(p), { health: this.health(p.id) })).sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
    }
    health(id) { const t = this.now(); return esHealth((this.answers.get(id) ?? []).filter(([at]) => t - at < ESSENTIAL.health.fresh_s).map(([, a]) => a), this.p(id).said ?? null); }
    /** The offers, kept for looking at while there is no internet; nothing is ever bought from a kept offer. */
    offers(provider, service, online = true) {
        const k = `${provider}/${service}`, t = this.now();
        if (online) {
            const offers = this.p(provider).offers(service);
            this.seen.set(k, { at: t, offers });
            return { offers, days: 0, kept: false };
        }
        const s = this.seen.get(k), age = s ? esOffersAge(s.at, t) : { days: 0, show: false };
        return { offers: s && age.show ? s.offers : [], days: age.days, kept: true };
    }
    /** The best value across every provider of the country. What a provider pays LynkOmni is not here, so it cannot move the order. */
    compare(service, country, size = null, days = null) {
        return esBestValue(this.find(service, country).filter((p) => p.health !== "down").flatMap((p) => p.offers(service).map((o) => ({ ...o, provider: p.id, offer: o.id, id: `${p.id}/${o.id}` }))), size, days);
    }
    quote(a) {
        const t = this.now(), s = esService(a.service), no = (refused) => ({ refused });
        if (s.partner_decides)
            return no("partner_decides");
        if (!this.find(a.service, a.country).some((p) => p.id === a.provider))
            return no("coming_soon");
        if (this.health(a.provider) === "down")
            return no("provider_down");
        const p = this.p(a.provider), r = p.rule(a.service), wrong = esDetailProblem(s.detail, a.detail, r);
        if (wrong)
            return no(wrong);
        const c = s.detail === "none" ? { ok: true } : p.check(a.service, a.detail);
        if (!c.ok)
            return no(c.why ?? "not_known");
        const o = a.offer ? p.offers(a.service).find((x) => x.id === a.offer) : null;
        if (a.offer && !o)
            return no("offer_gone");
        if (!o && s.amount === "offer")
            return no("offer");
        const amount = o ? o.amount : s.amount === "due" ? c.due : a.amount ?? c.due;
        if (!Number.isSafeInteger(amount) || amount <= 0 || (r.least && amount < r.least) || (r.most && amount > r.most))
            return no("amount");
        const mine = a.mine ?? p.currency, pr = esPrice(amount, p.currency, mine, mine === p.currency ? null : this.rate(p.currency, mine, t), r.fee ?? 0, t);
        const past = [...this.buys.values()].filter((b) => b.who === this.who).map((b) => ({ service: b.quote.ask.service, detail: b.quote.ask.detail, total: b.quote.total, currency: b.quote.currency, at: b.at, state: b.state }));
        const signs = esSigns({ service: a.service, detail: a.detail, total: pr.total, currency: pr.currency, name_known: ["none", "device", "passengers", "plate", "phone"].includes(s.detail) ? null : !!c.holder, moved: c.moved ?? false }, past, t);
        const q = { ...pr, id: this.id("q"), made: t, ask: { ...a }, amount: amount, amount_currency: p.currency, holder: c.holder ?? null, signs, must: esMustConfirm(signs), step_up: !!s.step_up };
        this.quotes.set(q.id, q);
        return q;
    }
    buy(quote, key, o = {}) {
        const t = this.now(), who = o.by ?? this.who, old = this.keys.get(`${who}|${key}`);
        if (old)
            return { purchase: old };
        const q = this.quotes.get(quote);
        if (!q || t - q.made >= ESSENTIAL.quote_keep_s)
            return { refused: "ask_again" };
        if (!esHeld(q, t))
            return { refused: "rate_ended" };
        const now = this.quote(q.ask);
        if ("refused" in now)
            return now;
        if (now.amount !== q.amount || (q.until === null && now.total !== q.total))
            return { changed: now };
        const miss = now.must.filter((x) => !(o.confirmed ?? []).includes(x));
        if (miss.length)
            return { refused: "confirm", signs: miss };
        if (now.step_up && !o.stepped_up)
            return { refused: "step_up" };
        const lim = this.home?.members[who], asks = lim !== undefined && esBudget(this.month(who), lim, q.total).over ? this.home.payer : null, id = this.id("p");
        this.keys.set(`${who}|${key}`, id);
        this.buys.set(id, { id, who, quote: q, for: o.for ?? "", at: t, state: asks ? "approval" : "waiting_payment", asked: 0, paid_at: null, delivered_at: null, result: null, why: null, asks, cash: !!o.cash });
        return { purchase: id };
    }
    b(id) { const b = this.buys.get(id); if (!b)
        throw new Error("purchase"); return b; }
    to(b, s) { if (!esMayMove(b.state, s))
        throw new Error(`${b.state} to ${s}`); b.state = s; }
    /** The payment partner's answer. A second answer changes nothing. */
    paid(id, confirmed) {
        const b = this.b(id), t = this.now();
        if (b.state !== "waiting_payment")
            return b.state;
        if (!confirmed) {
            this.to(b, "payment_failed");
            return b.state;
        }
        this.to(b, "paid");
        b.paid_at = t;
        this.answer(id, this.p(b.quote.ask.provider).buy(id, b.quote.ask.service));
        return b.state;
    }
    /** The provider's answer: delivered, not delivered, or not clear, and then it is asked what happened, never to deliver again. */
    answer(id, a) {
        const b = this.b(id), t = this.now();
        if (b.state !== "paid" && b.state !== "asking")
            return;
        if (a.state === "unknown") {
            if (b.state === "paid")
                this.to(b, "asking");
            return;
        }
        const k = b.quote.ask.provider;
        this.answers.set(k, [...(this.answers.get(k) ?? []), [t, a.state]].slice(-ESSENTIAL.health.last));
        if (a.state === "delivered") {
            b.result = a.result ?? null;
            b.delivered_at = t;
            this.to(b, "delivered");
        }
        else
            this.owe(b, a.why ?? "provider");
    }
    owe(b, why) { b.why = why; this.to(b, "refund_due"); this.to(b, "refund_asked"); }
    /** The payment partner gave the money back, in full. */
    refunded(id) { this.to(this.b(id), "refunded"); }
    stop(id) { const b = this.b(id); if (b.state !== "approval" && b.state !== "waiting_payment")
        return false; this.to(b, "stopped"); return true; }
    tick() { const t = this.now(); for (const b of this.buys.values()) {
        if (b.state !== "asking")
            continue;
        const at = esAskAgainAt(b.paid_at, b.asked);
        if (at !== null && t >= at) {
            b.asked++;
            this.answer(b.id, this.p(b.quote.ask.provider).happened(b.id));
        }
    } }
    mine() { return [...this.buys.values()].sort((a, b) => b.at - a.at || Number(b.id.slice(1)) - Number(a.id.slice(1))); }
    /** The person needs to do something, or money is on its way back. */
    waits() { return this.mine().filter((b) => ["approval", "waiting_payment", "asking", "refund_due", "refund_asked"].includes(b.state)); }
    save(name, a, remind = false) {
        const n = name.trim().slice(0, 40);
        if (!n)
            throw new Error("name");
        const old = this.saved.find((x) => x.service === a.service && x.detail === a.detail);
        if (old) {
            Object.assign(old, { name: n, provider: a.provider, country: a.country, remind });
            return old.id;
        }
        if (this.saved.length >= ESSENTIAL.saved.most)
            throw new Error("full");
        const id = this.id("f");
        this.saved.push({ id, name: n, service: a.service, provider: a.provider, country: a.country, detail: a.detail, remind });
        return id;
    }
    forget(id) { this.saved = this.saved.filter((x) => x.id !== id); }
    billsDue() {
        const today = Math.floor(this.now() / ES_DAY);
        return this.saved.filter((x) => x.remind).flatMap((x) => { const p = this.p(x.provider), c = p.check(x.service, x.detail), d = (c.due_day ?? -1) - today; return c.ok && c.due && d >= 0 && d <= ESSENTIAL.regular.tell_before_days ? [{ saved: x, day: c.due_day, total: c.due, currency: p.currency }] : []; });
    }
    report(id, reason) {
        const b = this.b(id), t = this.now(), old = this.reports.get(id);
        if (old)
            return old;
        if (!esMayReport(b.state, reason, b.delivered_at, t))
            throw new Error("not_now");
        const r = { purchase: id, reason, at: t, answer_by: t + ESSENTIAL.problems.answer_s, answer: null };
        this.reports.set(id, r);
        return r;
    }
    reportAnswer(id, giveBack) { const r = this.reports.get(id); if (!r || r.answer)
        return; r.answer = giveBack ? "given_back" : "stands"; if (giveBack)
        this.owe(this.b(id), r.reason); }
    /** What this person buys again and again: a suggestion only, with their latest purchase of it. */
    habits() {
        const own = this.mine().filter((b) => b.who === this.who && b.state === "delivered");
        return esHabit(own.map((b) => ({ service: b.quote.ask.service, detail: b.quote.ask.detail, day: Math.floor(b.delivered_at / 86400) })), this.regular.filter((r) => r.on).map((r) => [r.ask.service, r.ask.detail])).map((h) => ({ purchase: own.find((b) => b.quote.ask.service === h.service && b.quote.ask.detail === h.detail), every: h.every }));
    }
    startRegular(quote, every, first, most) {
        const q = this.quotes.get(quote);
        if (!q || !Number.isSafeInteger(most) || most < q.total)
            throw new Error("terms");
        this.plan("scheduled_payments");
        const id = this.id("r");
        this.regular.push({ id, ask: { ...q.ask, amount: q.ask.offer ? null : q.amount }, every, first, n: 0, most, told: null, on: true });
        return id;
    }
    /** Once a day: told three days before, bought only at or below what was told and the person's own limit; a missed day is never bought late. */
    regularDay() {
        const today = Math.floor(this.now() / ES_DAY), out = [];
        for (const r of this.regular) {
            const day = esNextDay(r.first, r.every, r.n);
            if (!r.on || today < day - ESSENTIAL.regular.tell_before_days || (today < day && r.told !== null))
                continue;
            const q = this.quote(r.ask), total = "refused" in q ? null : q.total;
            if (today < day) {
                r.told = total;
                out.push({ regular: r, what: total === null ? "cannot" : "tell", day, total });
                continue;
            }
            const what = total === null ? "cannot" : today > day ? "missed" : esRegularDue(total, r.told, r.most);
            if (what === "go")
                this.buy(q.id, `regular:${r.id}:${r.n}`, { confirmed: q.must, stepped_up: true });
            r.n++;
            r.told = null;
            out.push({ regular: r, what, day, total });
        }
        return out;
    }
    setHome(members) { if (this.who in members || Object.values(members).some((v) => !Number.isSafeInteger(v) || v < 0))
        throw new Error("members"); this.plan("household_members"); this.home = { payer: this.who, members: { ...members } }; }
    month(who) { const m = new Date(this.now() * 1000).toISOString().slice(0, 7); return [...this.buys.values()].filter((b) => b.who === who && b.state !== "approval" && !ES_OVER.includes(b.state) && new Date(b.at * 1000).toISOString().slice(0, 7) === m).reduce((s, b) => s + b.quote.total, 0); }
    homeAnswer(id, yes) { const b = this.b(id); if (b.asks !== this.who)
        throw new Error("payer"); if (b.state === "approval")
        this.to(b, yes ? "waiting_payment" : "stopped"); }
    watch(saved, line, buy = null) {
        const s = this.saved.find((x) => x.id === saved);
        if (!s || !Number.isSafeInteger(line) || line <= 0 || (buy && (!Number.isSafeInteger(buy.most) || buy.most <= 0)))
            throw new Error("terms");
        if (buy)
            this.plan("scheduled_payments");
        const id = this.id("w");
        this.watches = [...this.watches.filter((w) => w.saved.id !== saved), { id, saved: s, line, buy, low: false }];
        return id;
    }
    unwatch(id) { this.watches = this.watches.filter((w) => w.id !== id); }
    /** The supplier's news of what is left. One crossing counts once, until the balance is above the line again. */
    balance(id, left) {
        const w = this.watches.find((x) => x.id === id);
        if (!w)
            return "none";
        const low = left < w.line, crossed = low && !w.low;
        w.low = low;
        if (!crossed)
            return "none";
        if (!w.buy)
            return "told";
        const q = this.quote({ provider: w.saved.provider, service: w.saved.service, country: w.saved.country, detail: w.saved.detail, offer: w.buy.offer, amount: w.buy.amount });
        if ("refused" in q)
            return "ask";
        const m = new Date(this.now() * 1000).toISOString().slice(0, 7), spent = [...this.buys.values()].filter((b) => b.watch === id && !ES_OVER.includes(b.state) && new Date(b.at * 1000).toISOString().slice(0, 7) === m).reduce((s, b) => s + b.quote.total, 0);
        if (spent + q.total > w.buy.most)
            return "ask";
        const r = this.buy(q.id, `watch:${id}:${this.now()}`, { confirmed: q.must, stepped_up: true, for: w.saved.name });
        if (!("purchase" in r))
            return "ask";
        this.buys.get(r.purchase).watch = id;
        return "bought";
    }
    // ---- many at once, for a business
    /** Every row's own problem before anybody pays: the row's number from one, and why. */
    bulkLook(provider, service, rows) {
        const p = this.p(provider), rule = p.rule(service), kind = esService(service).detail;
        return esBulkCheck(rows.map((r) => { const wrong = r.detail ? esDetailProblem(kind, r.detail, rule) : null, c = r.detail && !wrong ? p.check(service, r.detail) : null, n = r.amount; return { detail: r.detail, amount: n, currency: p.currency, why: wrong ?? (c && !c.ok ? c.why ?? "not_known" : n && ((rule.least && n < rule.least) || (rule.most && n > rule.most)) ? "amount" : null) }; }));
    }
    bulk(by, provider, service, country, rows) {
        this.plan("bulk_topups");
        const c = this.bulkLook(provider, service, rows);
        if (!c.ok)
            throw new Error("rows");
        const p = this.p(provider), id = this.id("b");
        this.bulks.unshift({ id, by, provider, service, country, rows: rows.map((r) => ({ ...r })), total: c.total, fees: (p.rule(service).fee ?? 0) * rows.length, currency: p.currency, state: "ready", purchases: [] });
        return id;
    }
    /** Approved by an owner or a manager who did not prepare it. Every row is its own purchase, so one that fails gives back only its own money. */
    bulkApprove(id, by, role) {
        const x = this.bulks.find((b) => b.id === id);
        if (!x)
            throw new Error("bulk");
        if (by === x.by || !ESSENTIAL.bulk.may_approve.includes(role))
            throw new Error("someone_else");
        if (x.state !== "ready")
            return x.purchases;
        x.state = "sent";
        x.rows.forEach((r, i) => { const q = this.quote({ provider: x.provider, service: x.service, country: x.country, detail: r.detail, amount: r.amount }); if ("refused" in q)
            return; const b = this.buy(q.id, `bulk:${id}:${i}`, { confirmed: q.must, stepped_up: true, for: r.for }); if ("purchase" in b)
            x.purchases.push(b.purchase); });
        return x.purchases;
    }
    bulkDrop(id) { const i = this.bulks.findIndex((b) => b.id === id && b.state === "ready"); if (i >= 0)
        this.bulks.splice(i, 1); }
    split(id, others) {
        const b = this.b(id), o = [...new Set(others)].filter((x) => x !== this.who).sort(), part = Math.floor(b.quote.total / (o.length + 1));
        if (b.state !== "delivered" || !o.length || !part || this.shares.has(id))
            throw new Error("not_now");
        const s = { [this.who]: b.quote.total - part * o.length, ...Object.fromEntries(o.map((x) => [x, part])) };
        this.shares.set(id, s);
        return s;
    }
}
/** Sample providers for a page's demonstration: their names say Sample, and every offer is invented. `say` answers the next purchases. */
export function esSample(country, currency, unit, today, say = () => "delivered", abroad = []) {
    const o = (id, amount, size, days) => ({ id, amount: amount * unit, currency, size, days }), plain = (id, amount, name) => ({ id, amount: amount * unit, currency, name });
    const happened = new Map(), code = (n) => [...`${n}${n}`].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 1_000_000_007, 7).toString().padStart(10, "0");
    const make = (id, name, services, offers, rules, holders = {}, due = {}) => ({
        id, name, services, countries: [country], currency, offers: (s) => offers[s] ?? [], rule: (s) => rules[s] ?? {},
        check: (s, d) => (esService(s).detail === "phone" || esService(s).detail === "passengers" || esService(s).detail === "device" || esService(s).detail === "plate" ? { ok: true } : d in holders ? { ok: true, holder: holders[d], ...(due[d] ? { due: due[d][0], due_day: due[d][1] } : {}) } : { ok: false, why: "not_known" }),
        buy: (p, s) => { const state = say(), a = state === "delivered" ? !["token", "voucher", "ticket", "esim"].includes(esService(s).result ?? "") ? { state } : { state, result: { kind: "token", text: code(p).replace(/(\d{4})(?=\d)/g, "$1 ") } } : { state }; happened.set(p, a); return a; },
        happened: (p) => { const a = happened.get(p); return a?.state === "unknown" ? { state: "delivered", result: { kind: "token", text: code(p).replace(/(\d{4})(?=\d)/g, "$1 ") } } : a ?? { state: "failed", why: "never_received" }; },
    });
    const meter = { digits: true, lengths: [11], check: "luhn", least: unit, most: 500 * unit }, bill = { digits: true, lengths: [8] };
    return [
        make("sa", "Sample Mobile A", ["airtime", "data"], { airtime: [plain("a5", 5, ""), plain("a10", 10, ""), plain("a20", 20, "")], data: [o("d1", 3, 1000, 7), o("d3", 7, 3000, 30), o("d10", 18, 10000, 30)] }, { airtime: { least: unit, most: 200 * unit } }),
        make("sb", "Sample Mobile B", ["airtime", "data"], { data: [o("b2", 4, 2000, 7), o("b5", 10, 5000, 30)] }, { airtime: { least: unit, most: 200 * unit } }),
        make("sp", "Sample Power", ["power_token", "power_bill", "gas"], {}, { power_token: { ...meter, fee: Math.round(unit / 4) }, power_bill: bill, gas: { ...bill, least: unit, most: 500 * unit } }, { "79927398713": "A•• S•••", "20260101": "A•• S•••" }, { "20260101": [42 * unit, today + 2] }),
        make("sw", "Sample Water", ["water"], {}, { water: bill }, { "30303030": "A•• S•••" }, { "30303030": [16 * unit, today + 9] }),
        make("st", "Sample TV", ["tv", "internet"], { tv: [plain("t1", 9, "Sample Basic"), plain("t2", 19, "Sample Full")], internet: [plain("n1", 25, "Sample Home 20")] }, { tv: { digits: true, lengths: [10] }, internet: bill }, { "1234567890": "A•• S•••", "40404040": "A•• S•••" }),
        make("ss", "Sample School", ["school_fees"], {}, { school_fees: { least: unit, most: 5000 * unit } }, { "S-1042": "J•• S•••" }, { "S-1042": [120 * unit, today + 12] }),
        make("sv", "Sample Vouchers", ["voucher"], { voucher: [plain("v10", 10, "Sample Gift 10"), plain("v25", 25, "Sample Gift 25")] }, {}),
        make("sc", "Sample City Bus", ["tickets", "transport_card"], { tickets: [plain("k1", 2, "Sample Centre to Airport")] }, { transport_card: { digits: true, lengths: [10], least: unit, most: 100 * unit } }, { "5555500000": "A•• S•••" }),
        make("sl", "Sample Lender", ["loan_bill"], {}, { loan_bill: { least: unit, most: 5000 * unit } }, { "L-7": "A•• S•••" }, { "L-7": [80 * unit, today + 5] }),
        ...(abroad.length ? [{ ...make("sx", "Sample Mobile Abroad", ["airtime", "data"], { airtime: [5, 10, 20].map((n) => ({ id: `x${n}`, amount: n * 100, currency: "USD", name: "" })), data: [{ id: "xd", amount: 800, currency: "USD", size: 3000, days: 30 }] }, { airtime: { least: 100, most: 10000 } }), countries: [...abroad], currency: "USD" }] : []),
    ];
}
