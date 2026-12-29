/** What happens around a rented vehicle in LynkBooking (section 8; blueprint 64.12.12; catalog/cars.v1.json): over a border, a late flight, a longer rental,
 *  damage, cleaning, fines and tolls with their proof, theft and accidents, recalls, an owner who lends a car, company rules, long rentals by the month,
 *  moving vehicles between branches, honest reviews and the year's figures. Nothing is charged without proof, nobody is accused by a machine. */
import { bkDate, bkDay, bkMinute, bkShare } from "./booklive.js";
import { CARS } from "./cars.generated.js";
const ccNo = (why) => ({ ok: false, why }), CC_H = 3600, CC_D = 86400;
export class CarCare {
    C;
    /** Answers of others, each only as they gave it. */
    covers = new Map();
    tolls = new Map();
    reports = new Map();
    reviews = [];
    constructor(C) {
        this.C = C;
    }
    r(id) { return this.C.rentals.get(id); }
    // ---- over a border, one way
    /** The licence, the papers, the fee and the way home are solved before the yes. */
    oneWay(a, x) {
        const b = this.C.branches.get(a.back), o = this.C.branches.get(a.out);
        if (!b || !o)
            return ccNo("no_branch");
        const over = b.country !== o.country, ask = { ...a, countries: over ? [...new Set([o.country, b.country, ...(a.countries ?? [])])] : a.countries ?? [] }, missing = this.C.problems(ask);
        if (over)
            missing.push(...CARS.border_papers.filter((p) => !x.papers.includes(p)));
        if (!x.home || x.home.arrives < a.to)
            missing.push("way_home");
        if (missing.length)
            return { ok: false, why: missing[0], missing };
        const q = this.C.quote(ask);
        if (typeof q === "string")
            return ccNo(q);
        const fee = x.fee, tax = bkShare(fee, q.rules.tax_bp);
        q.lines.push({ what: "one_way", n: 1, amount: fee });
        q.tax += tax;
        q.total += fee + tax;
        return this.C.take(ask, q, x, x.home.arrives);
    }
    // ---- late, longer, and a flight
    /** A vehicle that is not back in time: whoever waits for it gets an equal or better one, told now and not at the desk. */
    late(id, until) { const r = this.r(id); if (!r || r.state !== "out")
        return ccNo("state"); r.due = Math.max(r.due, until); const g = this.C.again(r.ask.out, r.ask.kind); return { ok: true, moved: g.moved.map((m) => ({ rental: m.rental, to: m.to, up: m.up })), without: g.without }; }
    /** Three more days when somebody else is promised the vehicle: what is truly possible is offered, and nobody is moved in silence. */
    longer(id, to) {
        const r = this.r(id);
        if (!r || r.state !== "out" || to <= r.ask.to)
            return ccNo("state");
        const q = this.C.quote({ ...r.ask, to });
        if (typeof q === "string")
            return ccNo(q);
        const pays = q.total - r.quote.total, car = r.car, wait = [...this.C.rentals.values()].filter((o) => o.state === "confirmed" && this.C.plan.get(o.id) === car && o.ask.from < to + CARS.wash_min * 60), free = (a, but) => [...this.C.cars.values()].filter((c) => c.id !== but && c.kind === (a.kind ?? "car") && c.branch === a.out && c.cls >= a.cls && c.state === "ok" && ![...this.C.rentals.values()].some((o) => ["held", "confirmed", "out"].includes(o.state) && (o.car ?? this.C.plan.get(o.id)) === c.id && o.ask.from < a.to + CARS.wash_min * 60 && o.due + CARS.wash_min * 60 > a.from)).map((c) => c.id);
        if (!wait.length)
            return { ok: true, pays, same: true, other_for_me: [], other_for_them: [] };
        return { ok: true, pays, same: false, other_for_me: free({ ...r.ask, from: r.ask.to, to }, car), other_for_them: wait.map((o) => ({ rental: o.id, cars: free(o.ask, car) })) };
    }
    /** The customer chose. A swap for the next person counts only with their own yes. */
    extend(id, to, x) {
        const o = this.longer(id, to), r = this.r(id);
        if (!o.ok || !r)
            return o;
        if (!o.same) {
            if (x.car && o.other_for_me.includes(x.car)) {
                this.C.note("other_car", id, r.customer, x.car);
                r.ask = { ...r.ask, to };
                const was = r.car;
                r.car = x.car;
                r.due = to;
                r.keep = was;
            }
            else if (x.next?.yes && o.other_for_them.some((t) => t.rental === x.next.rental && t.cars.includes(x.next.car)) && o.other_for_them.length === 1)
                this.C.plan.set(x.next.rental, x.next.car);
            else
                return ccNo("choose");
        }
        const q = this.C.quote({ ...r.ask, to });
        if (typeof q === "string")
            return ccNo(q);
        r.ask = { ...r.ask, to };
        r.quote = q;
        r.due = to;
        return { ok: true, pays: o.pays };
    }
    /** The flight is late: the vehicle is kept, and handed over at the desk, by key box, or in the morning. */
    flight(id, lands) { const r = this.r(id); if (!r || r.state !== "confirmed")
        return ccNo("state"); if (lands - r.ask.from > CARS.flight_keep_h * CC_H)
        return ccNo("too_late"); const b = this.C.branches.get(r.ask.out), m = bkMinute(lands, b.zone); r.keep = "flight"; if (m >= b.open && m < b.close)
        return { ok: true, how: "desk", at: lands }; if (b.keybox && r.ask.drivers.some((d) => d.checked !== null) && r.deposits.some((d) => d.state === "held"))
        return { ok: true, how: "key_box", at: lands }; const wait = ((b.open - m + 1440) % 1440) * 60; return { ok: true, how: "morning", at: lands + wait }; }
    // ---- damage and cleaning: photos decide
    shot(list, side, t) { return (list ?? []).filter((p) => p.side === side && Math.abs(p.at - t) <= CARS.photo_max_min * 60).at(-1); }
    /** Charged only when the photo at the start shows the place whole and the one at the return shows the mark. Otherwise the customer is right. */
    damage(id, side, mark, cost) {
        const r = this.r(id);
        if (!r?.out || !r.in)
            return ccNo("state");
        const a = this.shot(r.out.photos, side, r.out.at), b = this.shot(r.in.photos, side, r.in.at);
        if (!a || !b)
            return ccNo("no_proof");
        if (a.marks.includes(mark))
            return ccNo("was_there");
        if (!b.marks.includes(mark))
            return ccNo("not_seen");
        if (r.used.some((u) => u.what === "damage" && u.proof.endsWith(`|${mark}`)))
            return ccNo("twice");
        const before = r.used.filter((u) => u.what === "damage").reduce((n, u) => n + u.amount, 0), charge = Math.min(cost, Math.max(0, r.quote.rate.excess - before));
        r.used.push({ what: "damage", amount: charge, proof: `${a.digest}|${b.digest}|${mark}` });
        const dep = r.deposits.find((d) => d.state === "held")?.amount ?? 0, take = Math.min(dep, charge);
        return { ok: true, charge, from_deposit: take, deposit_back: dep - take };
    }
    cleaning(id, cost, proof) { const r = this.r(id); if (!r?.out || !r.in)
        return ccNo("state"); if (r.used.some((u) => u.what === "cleaning"))
        return ccNo("twice"); const good = proof.filter((p) => p.marks.length && p.at >= r.in.at && p.at - r.in.at <= CARS.photo_max_min * 60); if (good.length < CARS.clean_proof || r.out.photos.some((p) => p.side === "inside" && p.marks.some((m) => good.some((g) => g.marks.includes(m)))))
        return ccNo("no_proof"); const charge = Math.min(cost, r.quote.rules.clean_most); r.used.push({ what: "cleaning", amount: charge, proof: good.map((p) => p.digest).join("|") }); return { ok: true, charge }; }
    // ---- fines and tolls, weeks later
    /** Who drove at that minute. The person is named to the authority only with the hand-over as proof, and never guessed. */
    driverAt(car, t) { for (const r of this.C.rentals.values())
        if (r.car === car && r.out && r.out.at <= t && t <= (r.in?.at ?? this.C.now())) {
            const d = r.drive.filter((x) => x.from <= t).at(-1);
            return d ? { rental: r.id, who: d.who, proof: { out: r.out.at, back: r.in?.at ?? 0, from: d.from } } : null;
        } return null; }
    /** Another driver takes the wheel; only one who is checked. */
    wheel(id, who, at = this.C.now()) { const r = this.r(id); if (!r || r.state !== "out")
        return ccNo("state"); if (!r.ask.drivers.some((d) => d.who === who && d.checked !== null && d.checked <= at))
        return ccNo("driver_check"); r.drive.push({ who, from: at }); return { ok: true }; }
    /** Asked for on the way. The cover starts with the check, and not before. */
    addDriver(id, d) { const r = this.r(id); if (!r || !["confirmed", "out"].includes(r.state))
        return ccNo("state"); const bad = this.C.problems({ ...r.ask, drivers: [d] }); if (bad.length)
        return ccNo(bad[0]); r.ask.drivers.push({ ...d, checked: null }); return { ok: true }; }
    checked(id, who, at) { const d = this.r(id)?.ask.drivers.find((x) => x.who === who); if (!d)
        return ccNo("no_driver"); d.checked = at; return { ok: true }; }
    covered(id, who, at) { const c = this.r(id)?.ask.drivers.find((x) => x.who === who)?.checked; return c !== undefined && c !== null && c <= at; }
    toll(list) { let added = 0, again = 0; const nobody = []; for (const t of list) {
        const k = `${t.country}|${t.ref}`;
        if (this.tolls.has(k)) {
            again++;
            continue;
        }
        const car = [...this.C.cars.values()].find((c) => c.plate === t.plate), d = car && this.driverAt(car.id, t.at);
        if (!d || !t.receipt) {
            nobody.push(k);
            continue;
        }
        this.tolls.set(k, { rental: d.rental, amount: t.amount, country: t.country });
        this.r(d.rental).used.push({ what: "toll", amount: t.amount, proof: t.receipt });
        added++;
    } return { added, again, nobody }; }
    // ---- theft, accidents and recalls
    stolen(car, by) { const c = this.C.cars.get(car); if (!c || !this.C.may(by, "desk"))
        return ccNo("not_allowed"); c.state = "stolen"; const id = this.C.next("s"); this.reports.set(id, { car, at: this.C.now(), steps: ["stopped"], looks: [] }); const r = [...this.C.rentals.values()].find((x) => x.state === "out" && x.car === car); if (r) {
        r.why = "stolen";
        r.due = this.C.now();
    } this.C.note("stolen", car, by); return { ok: true, id, steps: CARS.stolen }; }
    stolenStep(id, step, ref) { const s = this.reports.get(id); if (!s || !ref.trim())
        return ccNo("no_proof"); if (step === "insurer" && !s.steps.includes("police"))
        return ccNo("police_first"); if (!s.steps.includes(step))
        s.steps.push(step); return { ok: true }; }
    /** Where it is now, never where it was before the report: that was somebody's private trip. Every question is written down. */
    where(id, who, role, ask) { const s = this.reports.get(id); if (!s)
        return null; const given = CARS.position_for.includes(role); s.looks.push({ who, at: this.C.now(), given }); return given ? ask(s.car, s.at).filter((p) => p.at >= s.at) : null; }
    /** Help first. Until everybody is safe there is no form and no question about money. */
    accident(id, step, by) { const r = this.r(id); if (!r || r.state !== "out")
        return { ...ccNo("state"), asks_money: false }; const l = CARS.accident, i = r.accident === null ? -1 : l.indexOf(r.accident); if (l.indexOf(step) !== i + 1)
        return { ok: false, why: "order", next: l[i + 1] ?? null, asks_money: false }; if (step === "replacement") {
        const free = this.longerFree(r);
        if (!free)
            return { ok: false, why: "full", next: step, asks_money: false };
        this.C.cars.get(r.car).state = "stopped";
        r.car = free;
        this.C.plan.set(id, free);
    } r.accident = step; this.C.note(`accident_${step}`, id, by); return { ok: true, next: l[i + 2] ?? null, asks_money: false }; }
    longerFree(r) { const busy = new Set([...this.C.rentals.values()].filter((o) => ["held", "confirmed", "out"].includes(o.state) && o.ask.from < r.due + CARS.wash_min * 60).map((o) => o.car ?? this.C.plan.get(o.id))); return [...this.C.cars.values()].filter((c) => c.state === "ok" && c.kind === (r.ask.kind ?? "car") && c.branch === r.ask.out && c.cls >= r.ask.cls && !busy.has(c.id) && (r.ask.needs ?? []).every((n) => c.fitted.has(n))).sort((a, b) => a.cls - b.cls)[0]?.id; }
    /** The maker calls a model back. Every one is found, none goes out again, and whoever drives one is told with a safe one ready. */
    recall(model, vins, vin, by) {
        const hit = [...this.C.cars.values()].filter((c) => c.model === model && c.state !== "sold" && (!vins || vins.includes(vin(c)))), ids = new Set(hit.map((c) => c.id));
        for (const c of hit)
            c.state = "stopped";
        const tell = [], given = new Set(), groups = new Set();
        this.C.note("recall", model, by, String(hit.length));
        for (const r of this.C.rentals.values())
            if (r.state === "out" && ids.has(r.car)) {
                const free = this.pick(r, given);
                if (free)
                    given.add(free);
                tell.push({ rental: r.id, customer: r.customer, swap: free ?? null });
            }
        const later = [], was = new Map(this.C.plan);
        for (const c of hit)
            groups.add(`${c.branch}|${c.kind}`);
        for (const g of groups)
            this.C.again(g.split("|")[0], g.split("|")[1]);
        for (const [r, c] of was)
            if (ids.has(c) && this.r(r).state === "confirmed")
                later.push({ rental: r, to: this.C.plan.get(r) ?? null });
        return { stopped: [...ids], tell, later };
    }
    pick(r, but) { const hold = [...but].map((x) => this.C.cars.get(x)), was = hold.map((c) => c.state); for (const c of hold)
        c.state = "stopped"; const f = this.longerFree(r); hold.forEach((c, i) => { c.state = was[i]; }); return f; }
    /** The safe one is taken; the old one stays where it stands. */
    swap(id, car, by) { const r = this.r(id), c = this.C.cars.get(car); if (!r || r.state !== "out" || !c || c.state !== "ok")
        return ccNo("car_stopped"); r.keep = r.car; r.car = car; this.C.plan.set(id, car); this.C.note("swap", id, by, car); return { ok: true }; }
    // ---- who books: signs, never a verdict about a person
    static risk(cls, signs) { if (signs.some((s) => CARS.risk.stop.includes(s)))
        return "stop"; return cls >= CARS.luxury_class && signs.filter((s) => CARS.risk.ask.includes(s)).length >= CARS.risk.ask_from ? "check" : "ok"; }
    /** An owner lends a car: both are checked, and the insurer has really confirmed these days. */
    lend(car, a, x) { const c = this.C.cars.get(car); if (!c?.owner)
        return ccNo("no_owner"); if (!x.owner_checked)
        return ccNo("owner_check"); if (!a.drivers.every((d) => d.checked !== null))
        return ccNo("driver_check"); if (![...this.covers.values()].some((v) => v.car === car && v.from <= a.from && v.to >= a.to))
        return ccNo("no_cover"); const only = `car:${car}`; c.fitted.set(only, "0"); const h = this.C.hold({ ...a, needs: [...(a.needs ?? []), only] }, x); if (!h.ok)
        return h; const q = this.r(h.id).quote, commission = bkShare(q.total - q.tax, CARS.commission.rental_and_space_bps); return { ok: true, id: h.id, total: q.total, owner: q.total - q.tax - commission, commission }; }
    /** A company's own rules. An exception is made by a person who may, with a reason that stays in the list. */
    company(p, a, x) { const q = this.C.quote(a); if (typeof q === "string")
        return ccNo(q); const days = q.days + (q.hours ? 1 : 0), over = [...(a.cls > p.classes_to ? ["class"] : []), ...(q.total > p.day_most * days ? ["limit"] : [])]; if (over.length && !(x.exception && p.exception_by.includes(x.exception.by) && x.exception.why.trim()))
        return { ok: false, why: over[0], needs: over }; if (!over.length && x.approved_by !== p.approver)
        return { ok: false, why: "approval", needs: ["approval"] }; if (x.approved_by === x.customer || x.exception?.by === x.customer && !p.exception_by.includes(x.customer))
        return ccNo("own"); const h = this.C.hold(a, { ...x, payer: x.company }); if (h.ok) {
        this.r(h.id).state = "confirmed";
        if (over.length) {
            this.r(h.id).why = `exception:${x.exception.by}:${x.exception.why}`;
            this.C.note("exception", h.id, x.exception.by, x.exception.why);
        }
    } return h; }
    companyBill(company, month, zone) { const rows = [...this.C.rentals.values()].filter((r) => r.payer === company && r.state !== "cancelled" && bkDate(r.ask.from, zone).startsWith(month)).map((r) => ({ rental: r.id, who: r.customer, amount: this.C.bill(r.id).total, exception: r.why.startsWith("exception:") ? r.why : "" })); return { rows, total: rows.reduce((n, r) => n + r.amount, 0) }; }
    // ---- electric, groups, and vehicles where they are needed
    /** Minutes at the plug before it can do the next trip, with some way to spare, or another vehicle. */
    ready(car, km, from) { const c = this.C.cars.get(car), e = c.electric, percent = Math.min(100, Math.max(CARS.electric_ready_percent, Math.ceil(((km + CARS.electric_spare_km) * 100) / e.range_km))), minutes = Math.ceil((Math.max(0, percent - c.charge) * 60) / e.percent_h), at = this.C.now() + minutes * 60; return { ok: at <= from && km + CARS.electric_spare_km <= e.range_km, percent, minutes, at }; }
    readyOr(car, cls, km, from, to) { const l = [car, ...[...this.C.cars.values()].filter((c) => c.id !== car && c.cls >= cls && c.state === "ok" && c.branch === this.C.cars.get(car).branch && ![...this.C.rentals.values()].some((r) => (r.car ?? this.C.plan.get(r.id)) === c.id && ["held", "confirmed", "out"].includes(r.state) && r.ask.from < to && r.due + CARS.wash_min * 60 > from)).sort((a, b) => a.cls - b.cls).map((c) => c.id)]; for (const x of l) {
        const c = this.C.cars.get(x);
        if (!c.electric)
            return { car: x, minutes: 0 };
        const p = this.ready(x, km, from);
        if (p.ok)
            return { car: x, minutes: p.minutes };
    } return null; }
    /** All or none, and one more by name in case one breaks down. */
    group(a, n, drivers, x) { if (drivers.length < n)
        return ccNo("no_driver"); const ids = [], undo = () => { for (const i of ids) {
        this.C.rentals.get(i).state = "cancelled";
        this.C.plan.delete(i);
    } }; for (let i = 0; i <= n; i++) {
        const h = this.C.hold({ ...a, chauffeur: true, drivers: [] }, { ...x, key: `${x.key}:${i}`, group: x.key });
        if (!h.ok) {
            undo();
            return ccNo(h.why);
        }
        ids.push(h.id);
    } const last = ids.pop(), spare = this.C.plan.get(last); this.C.rentals.get(last).why = "spare"; this.C.rentals.get(last).quote.total = 0; ids.forEach((i, k) => { this.r(i).drive = [{ who: drivers[k], from: a.from }]; }); return { ok: true, ids, spare, total: ids.reduce((s, i) => s + this.r(i).quote.total, 0) }; }
    /** Which vehicles go where next week: each move is made only when it earns more than it costs, and the whole plan is the best there is. */
    static moves(branches, cost, lost) {
        const S = branches.filter((b) => b.spare > 0), D = branches.filter((b) => b.short > 0), left = S.map((b) => b.spare), need = D.map((b) => b.short), f = S.map(() => D.map(() => 0)), c = S.map((s) => D.map((d) => cost(s.id, d.id)));
        for (;;) { // the cheapest way to send one more, also by sending another one elsewhere
            const ds = left.map((n) => (n > 0 ? 0 : Infinity)), dd = D.map(() => Infinity), ps = S.map(() => -1), pd = D.map(() => -1);
            for (let go = true; go;) {
                go = false;
                S.forEach((_, i) => D.forEach((_, j) => { if (ds[i] + c[i][j] < dd[j]) {
                    dd[j] = ds[i] + c[i][j];
                    pd[j] = i;
                    go = true;
                } if (f[i][j] > 0 && dd[j] - c[i][j] < ds[i]) {
                    ds[i] = dd[j] - c[i][j];
                    ps[i] = j;
                    go = true;
                } }));
            }
            let end = -1;
            D.forEach((_, j) => { if (need[j] > 0 && dd[j] < lost && (end < 0 || dd[j] < dd[end]))
                end = j; });
            if (end < 0)
                break;
            const way = [];
            let j = end, i = pd[j], n = need[end];
            for (;;) {
                way.push([i, j, 1]);
                const b = ps[i];
                if (b < 0)
                    break;
                n = Math.min(n, f[i][b]);
                way.push([i, b, -1]);
                j = b;
                i = pd[j];
            }
            n = Math.min(n, left[i]);
            for (const [a, b, s] of way)
                f[a][b] += s * n;
            left[i] -= n;
            need[end] -= n;
        }
        const list = [];
        S.forEach((s, i) => D.forEach((d, j) => { if (f[i][j] > 0)
            list.push({ from: s.id, to: d.id, cars: f[i][j], cost: f[i][j] * c[i][j] }); }));
        const n = list.reduce((k, m) => k + m.cars, 0), sum = list.reduce((k, m) => k + m.cost, 0);
        return { list, cost: sum, saves: n * lost - sum };
    }
    // ---- long rentals by the month
    /** Every month's bill with the tax of that month, and the services that fall due by distance. */
    static months(x, km) { let sum = 0; const day = (i) => { const [y, m, d] = x.from.split("-").map(Number), t = new Date(Date.UTC(y, m - 1 + i, 1)), last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.toISOString().slice(0, 8)}${String(Math.min(d, last)).padStart(2, "0")}`; }; return Array.from({ length: x.months }, (_, i) => { const d = day(i), bp = x.tax.filter((t) => t.from <= d).at(-1)?.bp ?? 0, was = sum; sum += km[i] ?? 0; const tax = bkShare(x.month, bp); return { month: d, net: x.month, tax, total: x.month + tax, due: [...(Math.floor(sum / x.service_km) > Math.floor(was / x.service_km) ? ["service"] : []), ...(Math.floor(sum / x.tyres_km) > Math.floor(was / x.tyres_km) ? ["tyres"] : [])] }; }); }
    /** Leaving early costs the difference to the price of that shorter time, as agreed, and never more than staying. */
    static leave(x, after) { const price = x.short.filter((s) => s.from_months <= after).sort((a, b) => b.from_months - a.from_months)[0]?.month ?? x.month; return { price, pays: Math.min(Math.max(0, price - x.month) * after, (x.months - after) * x.month) }; }
    // ---- reviews
    /** One review for one rental that really happened, by the person who rented. The rest is not shown and stays for a person to look at. */
    review(rental, who, stars) { const r = this.r(rental); if (!r || r.state !== "back" || r.customer !== who)
        return ccNo("no_rental"); if (this.reviews.some((v) => v.rental === rental))
        return ccNo("twice"); if (!(Number.isSafeInteger(stars) && stars >= 1 && stars <= 5))
        return ccNo("not_whole"); this.reviews.push({ rental, who, stars, at: this.C.now() }); return { ok: true }; }
    // ---- the year
    /** Rented days of each vehicle beside the days it could have been rented, and one journal that balances. Accounts are LynkAcc's own. */
    year(y, zone, x) {
        const all = [...this.C.rentals.values()].filter((r) => r.state === "back" && bkDate(r.in.at, zone).startsWith(y)), of = (Date.parse(`${Number(y) + 1}-01-01`) - Date.parse(`${y}-01-01`)) / 86400000, days = new Map();
        let income = 0, tax = 0, commission = 0;
        for (const r of all) {
            days.set(r.car, (days.get(r.car) ?? 0) + Math.ceil((r.in.at - r.out.at) / CC_D));
            const net = r.quote.total - r.quote.tax;
            income += net + r.used.reduce((n, u) => n + u.amount, 0);
            tax += r.quote.tax;
            if (r.source === "lynkbooking")
                commission += bkShare(net, CARS.commission.rental_and_space_bps);
        }
        const got = x.sales.reduce((n, s) => n + s.price, 0), cost = x.sales.reduce((n, s) => n + s.cost, 0), lost = x.sales.reduce((n, s) => n + s.lost, 0), gain = got - (cost - lost), raw = [["1010", income + tax - commission, 0], ["6100", commission, 0], ["4000", 0, income], ["2100", 0, tax], ["6140", x.repairs, 0], ["2010", 0, x.repairs], ["1020", got, 0], ["1510", lost, 0], ["1500", 0, cost], gain >= 0 ? ["4200", 0, gain] : ["6900", -gain, 0]];
        return { use: [...this.C.cars.values()].map((c) => { const d = days.get(c.id) ?? 0; return { car: c.id, days: d, of, bp: Math.floor((d * 10000) / of) }; }), income, tax, commission, lines: raw.filter((l) => l[1] || l[2]) };
    }
    /** The day a deposit can be seen again, in words of the bank: never earlier than it said. */
    static freeOn(day, bank_days) { return bkDay(day, bank_days); }
}
