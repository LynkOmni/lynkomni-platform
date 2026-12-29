/** What a person uses to find and keep bookings (section 8; master blueprint 64.3, 64.4, 64.9 and 64.12) on LynkBooking's engine
 *  (ts/src/booklive.ts) and catalog/booking-find.v1.json: one search over all 16 services that shows only what is really free with its
 *  full price, a typed sentence read on the device, a trip suggested inside a budget, price alerts, what a late or cancelled part
 *  breaks, and the check of a message. It brings in no other service. Nothing here books, pays, moves or sends: it answers, and the
 *  person decides. Money never moves a result. */
import { BOOKFIND } from "./bookfind.generated.js";
import { bkAt, bkDate, bkDay, bkWeekday } from "./booklive.js";
const BFIND = BOOKFIND;
const bfNo = (why) => ({ ok: false, why });
export const bfService = (id) => BFIND.services.find((s) => s.id === id);
/** Digits of any script as plain digits. */
export const bfDigits = (s) => s.replace(/\p{Nd}/gu, (d) => { const c = d.codePointAt(0); let z = c; while (c - z < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1)))
    z--; return String((c - z) % 10); });
export class LiveFind {
    book;
    listings = [];
    alerts = [];
    n = 0;
    /** `money` turns a listing's rate into the same currency only where a real rate is known; without one a price is never compared across currencies. */
    constructor(book) {
        this.book = book;
    }
    listing(id) { return this.listings.find((l) => l.id === id); }
    today(s) { return bkDate(this.book.now(), this.book.zone(s)); }
    /** The first way this can really be booked on one day, or null. */
    on(l, date, a) {
        return this.times(l, date, a, 1)[0] ?? null;
    }
    /** Every time of that day that is really free, each with its own full price. */
    times(l, date, a, most = 200) {
        const B = this.book, s = B.service(l.service), out = [];
        if (!s)
            return out;
        const put = (ask, to, left) => { if (out.length >= most || B.can(s.id, ask) !== null)
            return; const q = B.quote(s.id, ask); if (typeof q !== "string")
            out.push({ ask, from: q.start, to, quote: q, left }); };
        if (s.way === "nights")
            put({ date, nights: a.nights, guests: a.guests }, bkAt(bkDay(date, a.nights), s.leave, B.zone(s)), null);
        else if (s.way === "seats" || s.way === "tickets" || s.way === "class") {
            for (const x of B.sessions.filter((y) => y.service === s.id && bkDate(y.from, B.zone(s)) === date).sort((p, q) => p.from - q.from)) {
                const free = B.left(x.id);
                put({ session: x.id, guests: a.guests, ...(x.seats ? { seats: bfSeats(x.seats, free.seats, a.guests) } : {}) }, x.to, free.room);
            }
        }
        else
            for (const t of B.free(s.id, date, a.guests)) {
                if (out.length >= most)
                    break;
                put({ start: t, guests: a.guests }, t + s.minutes * 60, null);
            }
        return out;
    }
    /** One search over everything. A business that is not checked never shows. What is free only on another day says so. */
    find(a) {
        if (!Number.isSafeInteger(a.guests) || a.guests < 1 || a.guests > BFIND.find.guests_max || a.nights < 1 || a.nights > BFIND.find.nights_max)
            return { rows: [], paid: [] };
        const rows = [];
        for (const l of this.listings) {
            if (!l.checked || (a.svc && l.svc !== a.svc) || a.needs.some((n) => !l.needs.includes(n)))
                continue;
            const s = this.book.service(l.service);
            if (!s)
                continue;
            const first = a.date && a.date >= this.today(s) ? a.date : this.today(s);
            for (let i = 0; i <= BFIND.find.look_days; i++) {
                const date = bkDay(first, i), r = this.on(l, date, a);
                if (!r)
                    continue;
                if (a.max === null || r.quote.total <= a.max)
                    rows.push({ listing: l, ask: r.ask, from: r.from, to: r.to, date, quote: r.quote, left: r.left, other_day: !!a.date && date !== a.date });
                break;
            }
        }
        const list = rows.sort((x, y) => bfOrder(x, y, a.sort));
        return { rows: list.filter((r) => !r.listing.paid_place), paid: list.filter((r) => r.listing.paid_place) };
    }
    // ---- a trip suggested inside a budget
    /** One real choice for each part, never two at the same time, inside the budget where that is possible. Nothing is held. */
    plan(parts, a) {
        const picked = [], missing = [], gap = BFIND.trip.gap_min * 60;
        const wanted = [...new Set(parts)].slice(0, BFIND.plan.parts_max);
        const awake = (r) => { const s = this.book.service(r.listing.service), z = this.book.zone(s); return s.way === "nights" || (r.from >= bkAt(r.date, BFIND.plan.day_from_min, z) && r.from <= bkAt(r.date, BFIND.plan.day_to_min, z)) ? 0 : 1; }; // daytime first
        const choices = (svc) => this.find({ ...a, svc, max: null, sort: "best" }).rows.filter((r) => !r.other_day).flatMap((r) => this.times(r.listing, r.date, a).map((x) => ({ ...r, ...x }))).map((r, i) => ({ r, i, night: awake(r) })).sort((x, y) => x.night - y.night || x.i - y.i).map((x) => x.r);
        const clash = (r, but) => bfService(r.listing.svc).way !== "nights" && picked.some((p) => p !== but && bfService(p.listing.svc).way !== "nights" && r.from < p.to + gap && p.from < r.to + gap);
        for (const svc of wanted) {
            const c = choices(svc).find((r) => !clash(r, null));
            if (c)
                picked.push(c);
            else
                missing.push(svc);
        }
        const sum = () => picked.reduce((n, r) => n + r.quote.total, 0), one = new Set(picked.map((r) => r.quote.currency)).size < 2;
        while (one && a.max !== null && sum() > a.max) { // the change that saves the most comes first
            let best = null;
            picked.forEach((p, i) => { for (const r of choices(p.listing.svc)) {
                const save = p.quote.total - r.quote.total;
                if (save > 0 && (!best || save > best.save) && !clash(r, p))
                    best = { i, r, save };
            } });
            if (!best)
                break;
            const b = best;
            picked[b.i] = b.r;
        }
        const totals = new Map();
        for (const r of picked)
            totals.set(r.quote.currency, (totals.get(r.quote.currency) ?? 0) + r.quote.total);
        return { rows: [...picked].sort((x, y) => x.from - y.from), missing, totals: [...totals].map(([currency, total]) => ({ currency, total })), inside: a.max === null || (one && sum() <= a.max) };
    }
    // ---- price alerts
    follow(who, listing, ask, under) {
        const l = this.listing(listing), s = l && this.book.service(l.service);
        if (!l || !s || !who.trim())
            return bfNo("no_service");
        if (!Number.isSafeInteger(under) || under < 1)
            return bfNo("not_whole");
        if (!ask.date || ask.date < this.today(s))
            return bfNo("past");
        if (this.alerts.filter((x) => x.who === who && x.state === "on").length >= BFIND.alerts.most)
            return bfNo("limit");
        const now = this.on(l, ask.date, ask);
        if (now && now.quote.total <= under)
            return bfNo("cheap_now");
        const same = this.alerts.find((x) => x.who === who && x.state === "on" && x.listing === listing && x.ask.date === ask.date && x.ask.guests === ask.guests && x.ask.nights === ask.nights);
        if (same) {
            same.under = under;
            return { ok: true, id: same.id };
        }
        const id = `al${++this.n}`;
        this.alerts.push({ id, who, listing, ask: { ...ask }, under, currency: s.currency, made: this.book.now(), state: "on", told: null });
        return { ok: true, id };
    }
    stop(id, who) { const x = this.alerts.find((y) => y.id === id && y.who === who); if (!x || x.state !== "on")
        return bfNo("not_allowed"); x.state = "ended"; return { ok: true }; }
    /** Looks at every price once and names the people to tell, once each. */
    tick() {
        const out = [];
        for (const x of this.alerts)
            if (x.state === "on") {
                const l = this.listing(x.listing), s = l && this.book.service(l.service);
                if (!l || !s || x.ask.date < this.today(s)) {
                    x.state = "over";
                    continue;
                }
                const r = l.checked ? this.on(l, x.ask.date, x.ask) : null;
                if (r && r.quote.total <= x.under) {
                    x.state = "told";
                    x.told = { t: this.book.now(), total: r.quote.total };
                    out.push({ alert: x.id, who: x.who, total: r.quote.total, currency: r.quote.currency });
                }
            }
        return out;
    }
    /** Whether the same booking would cost less today, counting what changing costs. 0 when nothing is saved. */
    cheaperNow(booking) {
        const b = this.book.get(booking);
        if (!b || b.state !== "confirmed" || b.from <= this.book.now() || b.pass)
            return 0;
        const q = this.book.quote(b.service, b.ask);
        return typeof q === "string" || this.book.feeNow(b) > 0 ? 0 : Math.max(0, b.quote.total - q.total);
    }
    // ---- a part that is late or gone
    /** What a part that ends later than booked breaks, or one that is gone (`ends` null). Parts that still fit are not named. */
    broken(trip, booking, ends) {
        const all = trip.map((id) => this.book.get(id)).filter((b) => !!b && (b.state === "confirmed" || b.state === "asked")), gap = BFIND.trip.gap_min * 60;
        const hit = this.book.get(booking), out = [];
        if (!hit)
            return out;
        const free = ends === null ? hit.to : ends + gap; // from when the person can go on
        for (const b of all.sort((p, q) => p.from - q.from)) {
            if (b.id === booking || b.from < hit.from)
                continue;
            const stay = this.book.service(b.service).way === "nights";
            if (ends === null ? stay : stay ? b.to >= free : b.from >= free)
                continue; // a room is kept for a late guest; only what cannot be reached is named
            const cost = this.book.feeNow(b), l = this.listings.find((x) => x.service === b.service), zone = this.book.zone(this.book.service(b.service)), day = bkDate(Math.max(free, b.from), zone);
            const options = [];
            for (let i = 0; l && i <= BFIND.find.look_days && options.length < BFIND.trip.options; i++)
                for (const x of this.times(l, bkDay(day, i), { guests: b.guests, nights: b.ask.nights ?? 1 })) {
                    if (options.length < BFIND.trip.options && x.from >= free && x.from !== b.from)
                        options.push({ ask: x.ask, from: x.from, more: x.quote.total - b.quote.total });
                }
            out.push({ booking: b.id, why: ends === null ? "part_gone" : "too_close", short_min: ends === null ? 0 : Math.ceil((free - b.from) / 60), cost, options });
        }
        return out;
    }
    /** The person said yes to another time. A part whose free changing time is over is left to them and the business. */
    move(booking, ask, who) { return this.book.change(booking, ask, who); }
}
/** The published order. The same for everyone; nothing a business pays is in it. */
export function bfOrder(x, y, sort) {
    const same = x.quote.currency === y.quote.currency, price = same ? x.quote.total - y.quote.total : 0;
    const near = (r) => { const m = r.listing.metres; if (m === null)
        return BFIND.find.near_m.length + 1; const i = BFIND.find.near_m.findIndex((n) => m <= n); return i < 0 ? BFIND.find.near_m.length : i; };
    const stars = (r) => (r.listing.stars.n >= BFIND.find.stars_from ? r.listing.stars.tenths ?? 0 : 0);
    const day = Number(x.other_day) - Number(y.other_day), last = x.from - y.from || (x.listing.id < y.listing.id ? -1 : 1);
    if (sort === "price")
        return day || price || near(x) - near(y) || last;
    if (sort === "near")
        return day || (x.listing.metres ?? Infinity) - (y.listing.metres ?? Infinity) || price || last;
    if (sort === "stars")
        return day || stars(y) - stars(x) || price || last;
    return day || near(x) - near(y) || stars(y) - stars(x) || price || last;
}
/** Seats next to each other where there are any, in the order of the plan; otherwise the first free ones. */
export function bfSeats(plan, free, n) {
    const ok = new Set(free), row = (s) => s.replace(/\p{L}+$/u, "") || s;
    for (let i = 0; i + n <= plan.length; i++) {
        const l = plan.slice(i, i + n);
        if (l.every((s) => ok.has(s)) && new Set(l.map(row)).size === 1)
            return [...l];
    }
    return plan.filter((s) => ok.has(s)).slice(0, n);
}
/** Reads a typed or spoken sentence on the device: which service, which day, how many people and nights, and the most to pay. What it did
 *  not understand stays empty and is asked; it never guesses. `names` gives each service's words in the reader's language. */
export function bfRead(text, x) {
    const low = ` ${bfDigits(text).toLocaleLowerCase(x.lang).replace(/[!?;:()"“”„«»¿¡؟،]/g, " ").replace(/\s+/g, " ")} `, has = (w) => { const k = w.toLocaleLowerCase(x.lang).trim(); return k ? low.indexOf(k) : -1; };
    let svc = "", at = Infinity, len = 0;
    for (const s of BFIND.services)
        for (const w of x.names[s.id] ?? []) {
            const i = has(w);
            if (i >= 0 && (i < at || (i === at && w.length > len))) {
                svc = s.id;
                at = i;
                len = w.length;
            }
        }
    // the day: a written date, today and tomorrow, or a weekday, all in the reader's own language
    let date = "", rest = low;
    const iso = /(\d{4})-(\d\d)-(\d\d)/.exec(low);
    if (iso && !Number.isNaN(Date.parse(`${iso[0]}T00:00:00Z`))) {
        date = iso[0];
        rest = rest.replace(iso[0], " ");
    }
    if (!date)
        try {
            const near = new Intl.RelativeTimeFormat(x.lang, { numeric: "auto" });
            for (const d of [2, 1, 0]) {
                const w = near.format(d, "day");
                if (!/\d/.test(bfDigits(w)) && has(w) >= 0) {
                    date = bkDay(x.today, d);
                    break;
                }
            }
            for (const style of ["long", "short"])
                for (let i = 0; !date && i < 7; i++) {
                    const day = bkDay(x.today, i || 7), w = new Intl.DateTimeFormat(x.lang, { weekday: style, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
                    if (w.length > (style === "long" ? 1 : 2) && new RegExp(`(^|\\s)${bfSafe(w.toLocaleLowerCase(x.lang))}(\\s|$|[.,])`, "u").test(low))
                        date = bkDay(x.today, i || 7);
                }
        }
        catch { /* a language the browser has no calendar words for: the day is asked */ }
    if (!date && (x.tomorrow ?? []).some((w) => has(w) >= 0))
        date = bkDay(x.today, 1);
    // money: a number beside a currency sign or code
    let max = null, sign = x.currency;
    try {
        sign = new Intl.NumberFormat(x.lang, { style: "currency", currency: x.currency, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((p) => p.type === "currency").value;
    }
    catch { /* the code is enough */ }
    const c = `(?:${[...new Set([sign, x.currency])].map((w) => bfSafe(w.toLocaleLowerCase(x.lang))).join("|")})`, num = "(\\d{1,9}(?:[ ,.]\\d{3})*(?:[.,]\\d{1,2})?)";
    const m = new RegExp(`${c}\\s?${num}|${num}\\s?${c}`, "u").exec(rest);
    if (m) {
        max = bfAmount((m[1] ?? m[2]), x.decimals);
        rest = rest.replace(m[0], " ");
    }
    // nights: a number just before the word for nights; people: the other small number
    let nights = null;
    for (const w of x.nights) {
        const k = new RegExp(`(\\d{1,2})\\s?${bfSafe(w.toLocaleLowerCase(x.lang))}`, "u").exec(rest);
        if (k) {
            nights = Math.min(Number(k[1]), BFIND.find.nights_max) || null;
            rest = rest.replace(k[0], " ");
            break;
        }
    }
    const g = /(?<!\d|\d[.,:/-])(\d{1,2})(?!\d|[.,:/-]\d)/.exec(rest), guests = g && Number(g[1]) >= 1 && Number(g[1]) <= BFIND.find.guests_max ? Number(g[1]) : null;
    return { svc, date, guests, nights, max };
}
const bfSafe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole minor units from a written amount: groups of three are thousands, one or two last digits are the parts. */
export function bfAmount(w, decimals) {
    const m = /^(\d{1,3}(?:[ ,.]\d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(w.trim());
    if (!m)
        return null;
    const n = Number(m[1].replace(/[ ,.]/g, "") + (m[2] ?? "").padEnd(decimals, "0").slice(0, decimals));
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}
/** The signs in a message that a real booking message never has. The words are only looked at, never kept. */
export function bfMessage(text) {
    const s = bfDigits(text.normalize("NFKC")), out = new Set();
    const inside = (h) => /^(?:[a-z0-9-]+\.)*lynkomni\.com$/i.test(h);
    for (const m of s.matchAll(/[^\s@]+@([^\s@]+\.[a-z]{2,})/gi))
        if (!inside(m[1]))
            out.add("email");
    const noMail = s.replace(/[^\s@]+@[^\s@]+/g, " ");
    for (const m of noMail.matchAll(/(?:https?:\/\/)?((?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,})(?::\d+)?(?:[/?#][^\s]*)?/giu))
        if (!inside(m[1]) && (/^https?:/i.test(m[0]) || /[/?#]/.test(m[0]) || /\.(?:com|net|org|info|top|xyz|site|online|shop|app|io|co|link|click|live|ru|cn|biz)$/i.test(m[1])))
            out.add("link");
    for (const m of noMail.matchAll(/\d(?:[ -]?\d){12,18}/g)) {
        const d = m[0].replace(/\D/g, "");
        if (bfLuhn(d))
            out.add("card");
    }
    if (/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/.test(s))
        out.add("account");
    if (/\+\d(?:[ ().-]?\d){7,14}/.test(noMail))
        out.add("phone");
    return BFIND.message.signs.filter((x) => out.has(x));
}
const bfLuhn = (d) => [...d].reverse().reduce((n, c, i) => { const v = Number(c) * (i % 2 ? 2 : 1); return n + (v > 9 ? v - 9 : v); }, 0) % 10 === 0;
/** Days on which a weekend starts, for "this weekend" (0 is Monday): the first Saturday from a day on. */
export const bfWeekend = (today) => { const d = bkWeekday(today); return bkDay(today, d === 6 ? 0 : 5 - d); };
