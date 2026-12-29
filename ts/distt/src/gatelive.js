/** LynkGate's working engine (GATE UPDATE, master blueprint section 90; rules in catalog/gate.v1.json, read through
 *  ts/src/gate.generated.ts; prices and codes in ts/src/gate.ts). Sites, lanes, allowed vehicles and people, visitor passes, parking,
 *  tolls, zones, money, emergencies, lanes that turn round, disputes and the matching of every opening. It works alone and without the
 *  internet. A plate, a tag or a phone number is only ever kept as a one-way code. The barrier itself stays with the site's hardware:
 *  this engine answers open, pay, check or stop, and the barrier's own safety sensor always wins. Times are UTC seconds. */
import { GATE_RULES } from "./gate.generated.js";
import { gtSort, gtInHours, gtParkingPrice, gtParkingProblem, gtPassRead, gtPassShort, gtPassToken, gtPlateCode, gtPlateNear, gtSplit, gtTollPrice, gtTooFast, gtZoneDue } from "./gate.js";
const gtOk = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const gtNo = (why) => ({ ok: false, why });
const DAY_S = 86_400;
export class LiveGate {
    people;
    key;
    now;
    plan;
    offset;
    sites = [];
    lanes = [];
    accounts = [];
    passes = [];
    stays = [];
    pays = [];
    passed = [];
    disputes = [];
    /** Codes to look at. A match is Please check; it stops a vehicle only where the site's owner said so. */
    watch = [];
    drawers = [];
    /** What the site did: who, what and when. No plate, name or phone number is ever in it. */
    log = [];
    /** Cash given back out of somebody's own drawer. */
    handed = [];
    /** What a person at a lane changed after the camera and the sensor had looked, so the reader's mistakes can be counted. */
    sorted = [];
    online = true;
    here = new Map();
    n = 0;
    constructor(people, key, now, plan = "Max", offset = 0) {
        this.people = people;
        this.key = key;
        this.now = now;
        this.plan = plan;
        this.offset = offset;
    }
    may(who, what) { const r = this.people.find((p) => p.id === who)?.role; return !!r && GATE_RULES.roles[what].includes(r); }
    id(p) { return `${p}${++this.n}`; }
    note(what, by, ref) { this.log.push({ t: this.now(), what, by, ref }); }
    site(id) { return this.sites.find((s) => s.id === id); }
    lane(id) { return this.lanes.find((l) => l.id === id); }
    account(id) { return this.accounts.find((a) => a.id === id); }
    /** The one-way code of a plate or a tag at this organisation. */
    codeOf(s) { return this.code(s); }
    code(s) { return s ? gtPlateCode(this.key, s) : null; }
    /** Does this plan have this kind of gate? */
    has(type) { return GATE_RULES.tiers.indexOf(this.plan) >= GATE_RULES.tiers.indexOf(GATE_RULES.types[type].tier); }
    // ---- setting up
    addSite(x, by) {
        if (!this.may(by, "manage"))
            return gtNo("not_allowed");
        if (!x.name.trim())
            return gtNo("name_missing");
        if (x.kind === "parking") {
            if (!x.parking)
                return gtNo("price_missing");
            const p = gtParkingProblem(x.parking);
            if (p)
                return gtNo(p === "price" ? "price_not_right" : p === "steps" ? "price_steps" : "price_day_max");
        }
        if ((x.kind === "toll" || x.kind === "road" || x.kind === "zone") && !x.toll)
            return gtNo("price_missing");
        if (x.kind === "zone" && !x.zone?.length)
            return gtNo("hours_missing");
        const need = [];
        if (x.kind === "road")
            need.push("distance");
        if (x.kind === "zone")
            need.push("congestion");
        if (x.toll?.weight)
            need.push("weight");
        if (x.toll?.times || x.toll?.space)
            need.push("dynamic");
        if (x.toll?.emission)
            need.push("emission");
        if (need.some((t) => !this.has(t)))
            return gtNo("higher_plan");
        if (x.toll && [...(x.toll.times ?? []), ...(x.toll.space ?? [])].some((f) => !gtOk(f.bp) || f.bp > GATE_RULES.toll.max_factor_bp))
            return gtNo("price_factor");
        const id = this.id("gs");
        this.sites.push({ ...x, id });
        return { ok: true, id };
    }
    addLane(x, by) {
        if (!this.may(by, "manage"))
            return gtNo("not_allowed");
        if (!this.site(x.site))
            return gtNo("no_site");
        if (!x.types.length || new Set(x.types).size !== x.types.length)
            return gtNo("types");
        if (x.types.some((t) => !this.has(t)) || (x.turns && !this.has("reversible")) || (x.types.filter((t) => ["tag", "plate", "qr", "contactless", "manual"].includes(t)).length > 1 && !this.has("hybrid") && x.types.some((t) => !["qr", "manual", "barrier"].includes(t))))
            return gtNo("higher_plan");
        const max = x.people ? GATE_RULES.people_gates[this.plan] : null;
        if (max !== null && this.lanes.filter((l) => l.people).length >= max)
            return gtNo("higher_plan");
        if (x.at_m !== undefined && !gtOk(x.at_m))
            return gtNo("not_whole");
        const id = this.id("gl");
        this.lanes.push({ id, site: x.site, name: x.name, dir: x.dir, turns: !!x.turns, types: [...x.types], people: !!x.people, at_m: x.at_m ?? 0, shut: null, urgent: null, turn: null });
        return { ok: true, id };
    }
    // ---- who may come in
    addAccount(x, by) {
        if (!this.may(by, "manage"))
            return gtNo("not_allowed");
        if ((x.kind === "prepaid" && !this.has("prepaid")) || (x.kind === "postpaid" && !this.has("postpaid")) || ((x.hours || x.per_day !== undefined) && !this.has("fleet")))
            return gtNo("higher_plan");
        if (x.kind === "exempt" && !x.exempt_why?.trim())
            return gtNo("reason_missing");
        if (!gtOk(x.low ?? 0) || !gtOk(x.discount_bp ?? 0) || (x.discount_bp ?? 0) > 10_000)
            return gtNo("not_whole");
        const plates = (x.plates ?? []).map((p) => this.code(p)), tags = (x.tags ?? []).map((p) => this.code(p));
        if ([...plates, ...tags].some((c) => !c))
            return gtNo("plate");
        if (this.accounts.some((a) => !a.closed && (a.site === null || !x.site || a.site === x.site) && (plates.some((c) => a.plates.includes(c)) || tags.some((c) => a.tags.includes(c)))))
            return gtNo("already_there");
        const id = this.id("ga");
        this.accounts.push({ id, name: x.name, kind: x.kind, site: x.site ?? null, plates: plates, tags: tags, balance: 0, low: x.low ?? 0, discount_bp: x.discount_bp ?? 0, cls: x.cls ?? null, hours: x.hours ?? null, per_day: x.per_day ?? null, until: x.until ?? null, exempt_why: x.exempt_why ?? null, unsent: 0, closed: false });
        return { ok: true, id };
    }
    /** The account ends: its vehicles are no longer let in. What was written down stays. */
    closeAccount(id, by) { const a = this.account(id); if (!a || a.closed)
        return gtNo("no_account"); if (!this.may(by, "manage"))
        return gtNo("not_allowed"); a.closed = true; return { ok: true, id }; }
    /** Whether this month's plan has room for one more pass. */
    passRoom() { const cap = GATE_RULES.visitor_passes_month[this.plan], month = (t) => new Date((t + this.offset) * 1000).toISOString().slice(0, 7); return cap === null || this.log.filter((l) => l.what === "issued" && month(l.t) === month(this.now())).length < cap; }
    /** A pass for a visitor, a delivery, a taxi or a member of staff. Its QR is checked at the gate without the internet. */
    invite(x, host) {
        if (!this.people.some((p) => p.id === host))
            return gtNo("not_allowed");
        if (!this.site(x.site))
            return gtNo("no_site");
        if (!x.name.trim())
            return gtNo("name_missing");
        if (!gtOk(x.from) || !gtOk(x.until) || x.until <= x.from || x.until <= this.now())
            return gtNo("times");
        const days = GATE_RULES.pass.max_days[x.kind];
        if (days && x.until - x.from > days * DAY_S)
            return gtNo("too_long");
        if (["season", "fleet", "exempt", "resident", "staff"].includes(x.kind) && !this.may(host, "manage"))
            return gtNo("not_allowed");
        if (!this.passRoom())
            return gtNo("month_full");
        const plate = x.plate ? this.code(x.plate) : null;
        if (x.plate && !plate)
            return gtNo("plate");
        const id = this.id("gp");
        this.passes.push({ id, kind: x.kind, site: x.site, name: x.name.trim(), from: x.from, until: x.until, entries: x.entries === undefined ? 1 : x.entries, plate, host, cancelled: false, used: [] });
        this.note("issued", host, id);
        return { ok: true, id, qr: gtPassToken(this.key, id, x.from, x.until) };
    }
    /** A pass as eight digits, for a visitor or a host with a basic phone: typed at the gate, checked like the QR. */
    shortCode(id) { const p = this.passes.find((q) => q.id === id); return p ? gtPassShort(this.key, p.id, p.from, p.until) : null; }
    /** The pass as its QR again, for the person it belongs to. */
    passQr(id) { const p = this.passes.find((q) => q.id === id); return p ? gtPassToken(this.key, p.id, p.from, p.until) : null; }
    cancelPass(id, by) {
        const p = this.passes.find((q) => q.id === id);
        if (!p)
            return gtNo("no_pass");
        if (p.host !== by && !this.may(by, "manage"))
            return gtNo("not_allowed");
        if (p.cancelled)
            return gtNo("already");
        p.cancelled = true;
        this.note("cancelled", by, id);
        return { ok: true, id };
    }
    lookOut(x, by) {
        if (!this.may(by, "decide"))
            return gtNo("not_allowed");
        const code = this.code(x.plate);
        if (!code)
            return gtNo("plate");
        if (!x.note.trim())
            return gtNo("reason_missing");
        if (this.watch.some((w) => w.code === code))
            return gtNo("already_there");
        this.watch.push({ code, note: x.note.trim(), stop: !!x.stop, by });
        return { ok: true };
    }
    // ---- what is inside
    /** Is this account or pass inside the site now? Read from its last passage there. */
    inside(who, site) { const p = this.passed.filter((q) => q.who === who && q.site === site).at(-1); return p?.dir === "in"; }
    count(site) { return this.passed.filter((p) => p.site === site && p.how !== "emergency").reduce((n, p) => n + (p.dir === "in" ? 1 : -1) * (1 + p.again), 0); }
    spacesLeft(site) { const s = this.site(site); return s?.spaces === undefined ? null : Math.max(0, s.spaces - this.count(site)); }
    /** What the sign over a lane says. */
    sign(lane) {
        const l = this.lane(lane), h = this.here.get(lane);
        if (l.urgent)
            return "go";
        if (!this.isOpen(lane))
            return "closed";
        if (h)
            return h.answer === "open" ? "go" : h.answer === "pay" ? "pay" : h.why === "full" ? "full" : "wait";
        return l.dir === "in" && this.spacesLeft(l.site) === 0 ? "full" : "welcome";
    }
    /** What the vehicle at a lane still has to pay, for the sign above it. */
    waitingAt(lane) { return this.here.get(lane)?.due ?? 0; }
    // ---- a vehicle or a person at the lane
    isOpen(lane) { const l = this.lane(lane); if (!l || l.turn)
        return false; const t = this.now(); return !(l.shut && t >= l.shut.from && t < l.shut.until); }
    findAccount(site, code, by) { return this.accounts.find((a) => !a.closed && (a.site === null || a.site === site) && a[by].includes(code)); }
    arrive(lane, seen) {
        const l = this.lane(lane);
        if (!l)
            return gtNo("no_lane");
        if (!this.isOpen(lane))
            return gtNo("lane_closed");
        if (seen.grams !== undefined && !gtOk(seen.grams))
            return gtNo("not_whole");
        const s = this.site(l.site), t = this.now(), can = (x) => l.types.includes(x), flags = [], flag = (f) => { if (!flags.includes(f))
            flags.push(f); };
        const plate = can("plate") ? this.code(seen.plate) : null, tag = can("tag") ? this.code(seen.tag) : null;
        let who = null, how = null, why = null, stay, acc, pass;
        const sure = (seen.sure ?? 100) >= GATE_RULES.plate.confident;
        // The lane's own order decides which way is tried first.
        for (const ty of l.types) {
            if (who)
                break;
            if (ty === "tag" && tag) {
                acc = this.findAccount(s.id, tag, "tags");
                if (acc) {
                    who = acc.id;
                    how = "account";
                }
            }
            if (ty === "plate" && plate) {
                acc = this.findAccount(s.id, plate, "plates");
                pass = acc ? undefined : this.passes.find((p) => p.plate === plate && p.site === s.id && !this.passWhy(p, t, l.dir));
                if (acc) {
                    who = acc.id;
                    how = "account";
                }
                else if (pass) {
                    who = pass.id;
                    how = "pass";
                }
                else if (l.dir === "out" && (stay = this.stays.find((q) => q.plate === plate && q.left === null && q.site === s.id))) {
                    who = stay.id;
                    how = "ticket";
                }
                else {
                    const near = gtPlateNear(this.key, seen.plate);
                    if (this.accounts.some((a) => !a.closed && (a.site === null || a.site === s.id) && a.plates.some((c) => near.includes(c))) || this.passes.some((p) => p.site === s.id && p.plate && near.includes(p.plate) && !this.passWhy(p, t, l.dir)))
                        flag("plate_unsure");
                }
            }
            if (ty === "qr" && seen.qr) {
                const typed = /^\d{8}$/.test(seen.qr), same = typed ? this.passes.filter((q) => q.site === s.id && this.shortCode(q.id) === seen.qr) : [], live = same.find((q) => !this.passWhy(q, t, l.dir)) ?? same[0];
                const r = typed ? live ?? null : gtPassRead(this.key, seen.qr), p = r && this.passes.find((q) => q.id === r.id && q.from === r.from && q.until === r.until);
                if (!r || !p || p.site !== s.id)
                    why = "pass_unknown";
                else {
                    const w = this.passWhy(p, t, l.dir);
                    if (w)
                        why = w;
                    else {
                        pass = p;
                        who = p.id;
                        how = "pass";
                    }
                    if (w === "pass_used" && s.passback !== false)
                        flag("passback");
                }
            }
            if ((ty === "qr" || ty === "manual") && seen.ticket && !who) {
                stay = this.stays.find((q) => q.id === seen.ticket && q.site === s.id);
                if (!stay)
                    why = "ticket_unknown";
                else if (stay.left !== null) {
                    why = "ticket_used";
                    stay = undefined;
                }
                else {
                    who = stay.id;
                    how = "ticket";
                }
            }
        }
        if (plate && !sure && !(tag && acc))
            flag("plate_unsure");
        if (acc && tag && acc.tags.includes(tag) && plate && acc.plates.length && !acc.plates.includes(plate))
            flag("tag_plate_differ");
        if (acc && tag) {
            const last = this.passed.filter((p) => p.who === acc.id && p.how === "account").at(-1), m = last && this.lane(last.lane);
            if (m && m.id !== l.id && m.site !== l.site && this.apart && gtTooFast(this.apart(m.site, l.site), t - last.t))
                flag("cloned_tag");
        }
        if (who && how !== "ticket" && s.passback !== false && (s.kind === "private" || s.kind === "parking") && (l.dir === "in") === this.inside(who, s.id))
            flag("passback");
        const w = plate && this.watch.find((x) => x.code === plate);
        if (w)
            flag("watch_list");
        const heavy = s.max_grams !== undefined && (seen.grams ?? 0) > s.max_grams;
        if (heavy)
            flag("overweight");
        if (seen.goods)
            flag("dangerous_goods");
        // The hours of the account and of the site.
        if (acc) {
            const day = Math.floor((t + this.offset) / DAY_S);
            if (acc.until !== null && t >= acc.until)
                why = "ended";
            else if (acc.hours && !acc.hours.some((h) => gtInHours(h, t, this.offset)))
                why = "outside_hours";
            else if (acc.per_day !== null && l.dir === "in" && this.passed.filter((p) => p.who === acc.id && p.dir === "in" && Math.floor((p.t + this.offset) / DAY_S) === day).length >= acc.per_day)
                why = "day_limit";
            if (why) {
                acc = undefined;
                who = null;
                how = null;
            }
        }
        if (acc && l.dir === "out" && this.leaving?.(acc.id))
            why = "guard_says_wait";
        // The price.
        const looked = !seen.cls && (seen.camera || seen.sensor) ? gtSort(seen.camera ?? null, seen.sensor ?? null) : null, unsure = looked?.why && !acc?.cls ? looked.why : null;
        const cls = seen.cls ?? looked?.cls ?? acc?.cls ?? "car", trailer = seen.trailer ?? looked?.trailer ?? false;
        let price = 0, due = 0, metres = null, marked = false;
        if (s.kind === "parking" && l.dir === "out" && !(acc && acc.kind !== "prepaid") && !pass) {
            if (stay) {
                const o = this.owed(stay.id);
                price = o.price;
                due = o.due;
            }
            else if (acc?.kind === "prepaid") {
                stay = this.stays.find((q) => q.account === acc.id && q.left === null);
                if (stay) {
                    price = this.owed(stay.id).price;
                    due = price;
                }
            }
            else if (seen.lost) {
                price = due = s.parking.day_max;
                why = null;
            }
        }
        else if (s.kind === "toll" || (s.kind === "road" && l.dir === "out") || (s.kind === "zone" && l.dir === "in")) {
            if (s.kind === "road") {
                const from = who && this.passed.filter((p) => p.who === who && p.site === s.id).at(-1) || (plate && this.passed.filter((p) => p.who === `v${plate}` && p.site === s.id).at(-1));
                if (from && from.dir === "in")
                    metres = Math.abs(l.at_m - this.lane(from.lane).at_m);
                else if (s.missing_metres !== undefined) {
                    metres = s.missing_metres;
                    marked = true;
                }
                else
                    why = "no_way_in";
            }
            const v = who ?? (plate ? `v${plate}` : null), again = s.kind === "zone" && !gtZoneDue(s.zone, v ? this.passed.filter((p) => p.who === v && p.site === s.id && p.price > 0).map((p) => p.t) : [], t, this.offset);
            if (!again && why !== "no_way_in" && unsure && acc?.kind !== "exempt")
                why = unsure; // a person says what it is: nobody is charged on a guess
            else if (!again && why !== "no_way_in" && Object.hasOwn(s.toll.classes, cls)) {
                const x = gtTollPrice({ ...s.toll, offset_s: this.offset }, { cls, t, metres: metres ?? 0, grams: seen.grams ?? 0, used_bp: seen.used_bp ?? this.usedBp(s.id), emission: seen.emission ?? "unknown", discount_bp: acc?.discount_bp ?? 0, exempt: acc?.kind === "exempt", trailer });
                price = due = x.price;
            }
            else if (!again && why !== "no_way_in")
                why = "class_unknown";
        }
        if (!who && plate && (s.kind === "toll" || s.kind === "road" || s.kind === "zone"))
            who = `v${plate}`;
        if (acc?.kind === "exempt") {
            how = "exempt";
            due = 0;
        }
        if (acc?.kind === "postpaid")
            due = 0;
        if (acc?.kind === "prepaid" && due) {
            const lim = s.offline_passages ?? GATE_RULES.offline.prepaid_limit_passages;
            if (!this.online && acc.unsent >= lim)
                why = "offline_limit";
            else if (acc.balance >= due)
                due = 0;
            else
                why = "balance_low";
        }
        // The answer: stop, look, pay or open.
        const priced = s.kind === "toll" || s.kind === "zone" || (s.kind === "road" && l.dir === "in");
        let answer = "open";
        if (w && w.stop) {
            answer = "stop";
            why = "watch_list";
        }
        else if (flags.length)
            answer = "check";
        else if (due > 0) {
            answer = "pay";
            if (!this.takes(l).length) {
                answer = "check";
                why ??= "no_way_to_pay";
            }
        }
        else if (why && why !== "balance_low")
            answer = "check";
        else if (!who && s.kind === "private") {
            answer = "stop";
            why = "not_known";
        }
        else if (!who && s.kind === "parking") {
            if (l.dir === "out") {
                answer = "check";
                why = "no_ticket";
            }
            else if (s.hours && !s.hours.some((h) => gtInHours(h, t, this.offset))) {
                answer = "stop";
                why = "closed_now";
            }
            else if (this.spacesLeft(s.id) === 0) {
                answer = "stop";
                why = "full";
            }
            else
                how = "ticket";
        }
        else if (priced && !how)
            how = price > 0 ? "paid" : "ticket";
        const h = { answer, flags, why, price, due, how, who, metres, marked, seen: { ...seen, ...(unsure ? {} : { cls, trailer }) }, plate, tag, stay: stay?.id ?? null, paid: 0, pay: null, t };
        this.here.set(lane, h);
        this.note("arrived", null, lane);
        if (flags.length)
            this.note("flagged", null, `${lane}:${flags.join("+")}`);
        return this.show(h);
    }
    /** The person at the lane says what kind of vehicle it is; the price is worked again before anything is paid. */
    setKind(lane, cls, trailer, by) {
        const h = this.here.get(lane);
        if (!h)
            return gtNo("nobody");
        if (!this.may(by, "booth") && !this.may(by, "remote"))
            return gtNo("not_allowed");
        if (!GATE_RULES.classes.includes(cls))
            return gtNo("class_unknown");
        if (h.paid || h.pay)
            return gtNo("paid_already");
        this.sorted.push({ t: this.now(), lane, from: h.seen.cls ?? null, to: cls, by });
        this.note("class_set", by, lane);
        return this.arrive(lane, { ...h.seen, cls, trailer });
    }
    show(h) { return { answer: h.answer, flags: [...h.flags], why: h.why, price: h.price, due: h.due, how: h.how, who: h.who, metres: h.metres, marked: h.marked }; }
    /** Straight-line metres between two sites, given by whoever knows them (LynkGate keeps no map of its own). */
    apart = null;
    /** LynkGuard's gate post, when it is there: why this vehicle should not leave yet, or null. LynkGate never keeps its own copy. */
    leaving = null;
    usedBp(site) { const s = this.site(site); return s.spaces ? Math.min(10_000, Math.floor(this.count(site) * 10_000 / s.spaces)) : 0; }
    passWhy(p, t, dir) {
        if (p.cancelled)
            return "pass_cancelled";
        if (dir === "out")
            return this.inside(p.id, p.site) ? null : "pass_used"; // someone inside may always leave
        if (t < p.from - GATE_RULES.pass.early_s)
            return "pass_early";
        if (t >= p.until)
            return "pass_ended";
        return p.entries !== null && p.used.length >= p.entries ? "pass_used" : null;
    }
    /** The ways to pay at a lane now. Cash is always one where a person or a machine takes money. */
    takes(l) { const c = l.types.includes("manual"), out = c ? ["cash"] : []; if (this.online) {
        if (l.types.includes("contactless"))
            out.push("contactless");
        if (c || l.types.includes("contactless") || l.types.includes("qr"))
            out.push("mobile_money", "wallet");
    } return out; }
    // ---- money
    /** What a stay costs now, what is paid, and what is still due. After paying there is time to reach the exit. */
    owed(stay) {
        const q = this.stays.find((x) => x.id === stay), s = this.site(q.site), t = q.left ?? this.now(), price = gtParkingPrice(s.parking, q.came, t, q.given);
        const free = q.paid_t !== null && t <= q.paid_t + (s.exit_s ?? 0);
        const then = free ? gtParkingPrice(s.parking, q.came, q.paid_t, q.given) : price;
        return { price: then, paid: q.paid, due: Math.max(0, then - q.paid) };
    }
    /** A shop gives a customer some free time. Each shop once for a ticket. */
    give(stay, shop, seconds) {
        const q = this.stays.find((x) => x.id === stay);
        if (!q)
            return gtNo("ticket_unknown");
        if (q.left !== null)
            return gtNo("ticket_used");
        if (!gtOk(seconds) || !seconds)
            return gtNo("not_whole");
        if (q.given_by.includes(shop))
            return gtNo("already");
        q.given += seconds;
        q.given_by.push(shop);
        return { ok: true, id: stay };
    }
    openDrawer(site, who, float) {
        if (!this.may(who, "booth"))
            return gtNo("not_allowed");
        if (!this.site(site))
            return gtNo("no_site");
        if (!gtOk(float))
            return gtNo("not_whole");
        if (this.drawers.some((d) => d.who === who && d.closed === null))
            return gtNo("already");
        const id = this.id("gd");
        this.drawers.push({ id, who, site, opened: this.now(), float, counted: null, closed: null });
        return { ok: true, id };
    }
    expected(drawer) { const d = this.drawers.find((x) => x.id === drawer); return d.float + this.pays.filter((p) => p.way === "cash" && p.by === d.who && p.state === "paid" && p.t >= d.opened && (d.closed === null || p.t <= d.closed)).reduce((n, p) => n + p.amount, 0) - this.handed.filter((h) => h.by === d.who && h.t >= d.opened && (d.closed === null || h.t <= d.closed)).reduce((n, h) => n + h.amount, 0); }
    /** Cash given back: only from the drawer of the person who hands it over, and never more than is in it. */
    cashBack(amount, by) { const d = this.drawers.find((x) => x.who === by && x.closed === null); if (!d)
        return gtNo("no_drawer"); if (!gtOk(amount) || !amount)
        return gtNo("not_whole"); if (this.expected(d.id) < amount)
        return gtNo("not_enough"); this.handed.push({ by, t: this.now(), amount }); this.note("cash_back", by, d.id); return { ok: true, id: d.id }; }
    closeDrawer(drawer, counted, by) {
        const d = this.drawers.find((x) => x.id === drawer);
        if (!d)
            return gtNo("no_drawer");
        if (d.closed !== null)
            return gtNo("already");
        if (d.who !== by && !this.may(by, "manage"))
            return gtNo("not_allowed");
        if (!gtOk(counted))
            return gtNo("not_whole");
        d.counted = counted;
        d.closed = this.now();
        this.note("cash_counted", by, drawer);
        return { ok: true, id: drawer, off: counted - this.expected(drawer) };
    }
    take(ref, way, amount, given, by) {
        if (way === "cash") {
            if (!this.drawers.some((d) => d.who === by && d.closed === null))
                return gtNo("no_drawer");
            if (!gtOk(given) || given < amount)
                return gtNo("not_enough");
        }
        else if (!this.online)
            return gtNo("needs_internet");
        const p = { id: this.id("gm"), for: ref, way, amount, change: way === "cash" ? given - amount : 0, t: this.now(), by, state: way === "cash" ? "paid" : "waiting" };
        this.pays.push(p);
        if (p.state === "paid")
            this.note("paid", by, p.id);
        return { ok: true, id: p.id, change: p.change };
    }
    /** Pay at the lane. Cash counts at once; every other way waits for its provider. */
    payHere(lane, way, by, given = 0) {
        const h = this.here.get(lane), l = this.lane(lane);
        if (!h || !l)
            return gtNo("nobody");
        if (h.due <= 0)
            return gtNo("nothing_due");
        if (!this.takes(l).includes(way))
            return gtNo(this.online ? "way" : "needs_internet");
        if (h.pay && this.pays.find((p) => p.id === h.pay).state === "waiting")
            return gtNo("already");
        if (way === "cash" && !this.may(by, "booth"))
            return gtNo("not_allowed");
        const r = this.take(h.stay ?? lane, way, h.due, given, by);
        if (r.ok) {
            h.pay = r.id;
            if (way === "cash")
                this.settleHere(lane, this.pays.at(-1));
        }
        return r;
    }
    /** Pay a parking ticket before walking to the car, at a kiosk or on a phone. */
    payStay(stay, way, by, given = 0) {
        const q = this.stays.find((x) => x.id === stay);
        if (!q || q.left !== null)
            return gtNo("ticket_unknown");
        const due = this.owed(stay).due;
        if (!due)
            return gtNo("nothing_due");
        if (this.pays.some((p) => p.for === stay && p.state === "waiting"))
            return gtNo("already");
        const r = this.take(stay, way, due, given, by);
        if (r.ok && way === "cash")
            this.paidStay(stay, due);
        return r;
    }
    paidStay(stay, amount) { const q = this.stays.find((x) => x.id === stay); q.paid += amount; q.paid_t = this.now(); }
    settleHere(lane, p) { const h = this.here.get(lane); if (!h || h.pay !== p.id)
        return; h.paid = p.amount; h.due = 0; if (h.stay)
        this.paidStay(h.stay, p.amount); if (!h.flags.length) {
        h.answer = "open";
        h.why = null;
    } h.how = h.stay ? "ticket" : "paid"; }
    /** The provider's own answer, once. The same answer again changes nothing. */
    answered(pay, ok) {
        const p = this.pays.find((x) => x.id === pay);
        if (!p)
            return gtNo("no_payment");
        if (p.state !== "waiting")
            return { ok: true, id: pay };
        p.state = ok ? "paid" : "failed";
        if (!ok)
            return { ok: true, id: pay };
        this.note("paid", null, pay);
        if (p.for.startsWith("ga")) {
            this.account(p.for).balance += p.amount;
            return { ok: true, id: pay };
        }
        const lane = [...this.here].find(([, h]) => h.pay === pay)?.[0];
        if (lane)
            this.settleHere(lane, p);
        else if (p.for.startsWith("gt"))
            this.paidStay(p.for, p.amount);
        return { ok: true, id: pay };
    }
    /** Pay a road charge billed by plate (ts/src/gateflowlive.ts LiveFreeFlow) at a kiosk or a booth: the bills it pays are named, and
     *  they are marked paid only once this payment is. */
    payBills(bills, amount, way, by, given = 0) {
        const ref = bills.join("+");
        if (!bills.length || !bills.every((b) => b.startsWith("gfb")) || !gtOk(amount) || !amount)
            return gtNo("nothing_due");
        if (this.pays.some((p) => p.state !== "failed" && p.for.split("+").some((b) => bills.includes(b))))
            return gtNo("already");
        return this.take(ref, way, amount, given, by);
    }
    /** Pay for something sold at the operator's desk (ts/src/gatedesklive.ts). */
    payFor(sale, way, amount, by, given = 0) { if (!sale.startsWith("gks") || !gtOk(amount) || !amount)
        return gtNo("nothing_due"); return this.take(sale, way, amount, given, by); }
    topUp(account, way, amount, by, given = amount) {
        const a = this.account(account);
        if (!a || a.kind !== "prepaid")
            return gtNo("no_account");
        if (!gtOk(amount) || !amount)
            return gtNo("not_whole");
        const r = this.take(account, way, amount, given, by);
        if (r.ok && way === "cash")
            a.balance += amount;
        return r;
    }
    /** Accounts whose balance fell below what they asked to be warned at. */
    low() { return this.accounts.filter((a) => a.kind === "prepaid" && !a.closed && a.balance < a.low).map((a) => a.id); }
    // ---- opening
    /** Opens for a vehicle the answer lets through. When the answer is not open, a person says why, and is written down. */
    open(lane, by = null, reason = "", second = null) {
        const l = this.lane(lane), h = this.here.get(lane);
        if (!l)
            return gtNo("no_lane");
        if (!this.isOpen(lane))
            return gtNo("lane_closed");
        if (!h)
            return gtNo("nobody");
        let how = h.how;
        if (h.answer !== "open") {
            if (!by || !this.may(by, "booth"))
                return gtNo("not_allowed");
            if (reason.trim().length < GATE_RULES.remote.reasons_min)
                return gtNo("reason_missing");
            if (h.answer === "stop" && !this.may(by, "decide"))
                return gtNo("needs_manager");
            if (this.site(l.site).second && (!second || second === by || !this.may(second, "remote")))
                return gtNo("needs_second");
            if (h.due > 0 || !how)
                how = "person";
        }
        const dup = this.stays.some((q) => q.plate !== null && q.plate === h.plate && q.left === null && q.site === l.site);
        let stay;
        const s = this.site(l.site), acc = h.who?.startsWith("ga") ? this.account(h.who) : undefined;
        if (s.kind === "parking" && l.dir === "in" && !(h.who?.startsWith("gp")) && !(acc && acc.kind !== "prepaid")) {
            stay = this.id("gt");
            this.stays.push({ id: stay, site: s.id, came: this.now(), lane, plate: dup ? null : h.plate, account: acc?.id ?? null, given: 0, given_by: [], paid: 0, paid_t: null, left: null, cls: h.seen.cls });
        }
        if (l.dir === "out") {
            const q = h.stay ? this.stays.find((x) => x.id === h.stay) : acc && this.stays.find((x) => x.account === acc.id && x.left === null && x.site === s.id);
            if (q)
                q.left = this.now();
        }
        const pass = h.who?.startsWith("gp") ? this.passes.find((p) => p.id === h.who) : undefined;
        if (pass && l.dir === "in")
            pass.used.push(this.now());
        let paid = h.paid;
        if (acc?.kind === "prepaid" && h.price > 0 && h.due === 0 && !h.paid) {
            acc.balance -= h.price;
            paid = h.price;
            if (!this.online)
                acc.unsent++;
        }
        const id = this.id("gv");
        this.passed.push({ id, lane, site: s.id, dir: l.dir, t: this.now(), how: how, who: h.who ?? stay ?? null, flags: h.flags, price: h.price, paid, by, second, reason: reason.trim(), cls: h.seen.cls, metres: h.metres, went: null, again: 0 });
        this.here.delete(lane);
        this.note("opened", by, id);
        return stay ? { ok: true, id, ticket: stay } : { ok: true, id };
    }
    /** Nobody comes through: the driver turned back. */
    turnBack(lane, by) { const h = this.here.get(lane); if (!h)
        return gtNo("nobody"); if (h.paid)
        return gtNo("paid_already"); if (h.pay && this.pays.find((p) => p.id === h.pay).state === "waiting")
        return gtNo("payment_waiting"); this.here.delete(lane); this.note("refused", by, lane); return { ok: true }; }
    /** Opened from the control room or an allowed phone, always with a reason, and with a second person where the site asks for one. */
    remote(lane, by, reason, second = null) {
        const l = this.lane(lane);
        if (!l)
            return gtNo("no_lane");
        if (!this.may(by, "remote"))
            return gtNo("not_allowed");
        if (!this.online)
            return gtNo("needs_internet");
        if (!this.isOpen(lane))
            return gtNo("lane_closed");
        if (reason.trim().length < GATE_RULES.remote.reasons_min)
            return gtNo("reason_missing");
        if (this.site(l.site).second && (!second || second === by || !this.may(second, "remote")))
            return gtNo("needs_second");
        const h = this.here.get(lane), id = this.id("gv");
        this.passed.push({ id, lane, site: l.site, dir: l.dir, t: this.now(), how: "remote", who: h?.who ?? null, flags: h?.flags ?? [], price: h?.price ?? 0, paid: h?.paid ?? 0, by, second, reason: reason.trim(), cls: h?.seen.cls ?? "car", metres: h?.metres ?? null, went: null, again: 0 });
        this.here.delete(lane);
        this.note("remote", by, id);
        return { ok: true, id };
    }
    /** Open my gate, from the phone of someone who may always come in: only their own site, in their hours, while the lane is open. */
    openOwn(account, lane) {
        const a = this.account(account), l = this.lane(lane), t = this.now();
        if (!l)
            return gtNo("no_lane");
        if (!a || a.closed || a.kind !== "allowed" || a.site !== l.site)
            return gtNo("not_yours");
        if (!this.online)
            return gtNo("needs_internet");
        if (!this.isOpen(lane))
            return gtNo("lane_closed");
        if (this.site(l.site).kind !== "private")
            return gtNo("not_yours");
        if (a.until !== null && t >= a.until)
            return gtNo("ended");
        if (a.hours && !a.hours.some((h) => gtInHours(h, t, this.offset)))
            return gtNo("outside_hours");
        const h = this.here.get(lane);
        if (h && h.who !== account)
            return gtNo("someone_there"); // never opens for somebody else who is waiting there
        const id = this.id("gv");
        this.passed.push({ id, lane, site: l.site, dir: l.dir, t, how: "account", who: account, flags: [], price: 0, paid: 0, by: null, second: null, reason: "", cls: h?.seen.cls ?? a.cls ?? "car", metres: null, went: null, again: 0 });
        this.here.delete(lane);
        this.note("opened", null, id);
        return { ok: true, id };
    }
    /** What the sensor past the barrier counted. More than one vehicle on one opening is flagged; nothing at all is shown as not used. */
    through(id, vehicles) {
        const p = this.passed.find((x) => x.id === id);
        if (!p)
            return gtNo("no_passage");
        if (!gtOk(vehicles))
            return gtNo("not_whole");
        if (p.went !== null)
            return gtNo("already");
        p.went = vehicles;
        if (vehicles > 1) {
            p.again = vehicles - 1;
            if (!p.flags.includes("tailgate"))
                p.flags = [...p.flags, "tailgate"];
            this.note("flagged", null, `${id}:tailgate`);
        }
        if (vehicles === 0)
            p.again = -1;
        this.note("passed", null, id);
        return { ok: true, id };
    }
    // ---- emergencies
    /** No PIN, no price, any lane, any state. Every use is written down. */
    urgent(lanes, kind, by = null) {
        const done = [];
        for (const l of this.lanes) {
            if (lanes !== "all" && !lanes.includes(l.id))
                continue;
            l.turn = null;
            l.urgent = { kind, t: this.now() };
            done.push(l.id);
            this.note("emergency", by, `${l.id}:${kind}`);
        }
        return done;
    }
    endUrgent(lane, by) { const l = this.lane(lane); if (!l?.urgent)
        return gtNo("nothing"); if (!this.may(by, "decide"))
        return gtNo("needs_manager"); l.urgent = null; this.note("emergency_ended", by, lane); return { ok: true }; }
    /** Sealed codes for the day when every device and the internet have failed. They are shown once; only fingerprints are kept. */
    glass = [];
    told = [];
    makeGlass(count, by, random) {
        if (this.people.find((p) => p.id === by)?.role !== "owner")
            return gtNo("needs_owner");
        if (!gtOk(count) || !count || count > GATE_RULES.glass.codes_max)
            return gtNo("too_many");
        const L = GATE_RULES.glass.letters, codes = Array.from({ length: count }, () => Array.from({ length: GATE_RULES.glass.length }, () => L[random(L.length)]).join(""));
        this.glass = codes.map((c) => ({ digest: this.code(`GLASS${c}`), used: null }));
        return { ok: true, codes };
    }
    useGlass(code, lane, reason) {
        const l = this.lane(lane);
        if (!l)
            return gtNo("no_lane");
        if (reason.trim().length < GATE_RULES.remote.reasons_min)
            return gtNo("reason_missing");
        const d = this.code(`GLASS${code}`), g = this.glass.find((x) => x.digest === d);
        if (!g)
            return gtNo("code");
        if (g.used !== null)
            return gtNo("already");
        g.used = this.now();
        const id = this.id("gv");
        this.passed.push({ id, lane, site: l.site, dir: l.dir, t: this.now(), how: "person", who: null, flags: [], price: 0, paid: 0, by: null, second: null, reason: reason.trim(), cls: "car", metres: null, went: null, again: 0 });
        this.told.push({ t: this.now(), what: "glass_used", ref: lane });
        this.note("glass_used", null, lane);
        return { ok: true, id };
    }
    // ---- closing and turning a lane
    shut(lane, from, until, note, by) {
        const l = this.lane(lane);
        if (!l)
            return gtNo("no_lane");
        if (!this.may(by, "remote"))
            return gtNo("not_allowed");
        if (!gtOk(from) || !gtOk(until) || until <= from)
            return gtNo("times");
        if (!note.trim())
            return gtNo("reason_missing");
        l.shut = { from, until, note: note.trim() };
        this.note("lane_closed", by, lane);
        return { ok: true };
    }
    /** Opens a closed lane before its time. A lane that is being turned stays closed. */
    openAgain(lane, by) { const l = this.lane(lane); if (!l)
        return gtNo("no_lane"); if (!this.may(by, "remote"))
        return gtNo("not_allowed"); if (!l.shut)
        return gtNo("nothing"); l.shut = null; this.note("lane_opened", by, lane); return { ok: true }; }
    /** Another open lane of the same site in the same direction, for the sign at a closed one. */
    other(lane) { const l = this.lane(lane); return this.lanes.find((x) => x.id !== lane && x.site === l.site && x.dir === l.dir && x.people === l.people && this.isOpen(x.id))?.id ?? null; }
    /** Step 1: the lane closes. From here it stays closed until every step is done. */
    turnLane(lane, by) {
        const l = this.lane(lane);
        if (!l)
            return gtNo("no_lane");
        if (!l.turns)
            return gtNo("does_not_turn");
        if (!this.may(by, "remote"))
            return gtNo("not_allowed");
        if (l.turn)
            return gtNo("already");
        if (l.urgent)
            return gtNo("emergency");
        if (this.here.has(lane))
            return gtNo("somebody");
        if (this.passed.some((p) => p.lane === lane && p.went === null && p.how !== "emergency"))
            return gtNo("still_passing");
        l.turn = { step: "closed", to: l.dir === "in" ? "out" : "in", by, t: this.now(), second: null };
        this.note("lane_closed", by, lane);
        return { ok: true };
    }
    /** Step 2: the camera and the sensors must both say empty. One of them is never enough. */
    turnEmpty(lane, camera, sensors) { const x = this.lane(lane)?.turn; if (!x || x.step !== "closed")
        return gtNo("order"); if (!camera || !sensors)
        return gtNo("not_empty"); x.step = "empty"; x.t = this.now(); return { ok: true }; }
    /** Step 3: a second person confirms, soon after the lane was seen empty. */
    turnConfirm(lane, by) {
        const x = this.lane(lane)?.turn;
        if (!x || x.step !== "empty")
            return gtNo("order");
        if (!this.may(by, "remote"))
            return gtNo("not_allowed");
        if (by === x.by)
            return gtNo("needs_second");
        if (this.now() - x.t > GATE_RULES.reversible.confirm_s) {
            x.step = "closed";
            return gtNo("look_again");
        }
        x.step = "confirmed";
        x.second = by;
        return { ok: true };
    }
    /** Steps 4 and 5: the lights change, and only then the lane opens the other way. If the lights fail, it stays closed. */
    turnDone(lane, lights) { const l = this.lane(lane), x = l?.turn; if (!l || !x || x.step !== "confirmed")
        return gtNo("order"); if (!lights)
        return gtNo("lights"); l.dir = x.to; l.turn = null; this.note("lane_turned", x.second, lane); return { ok: true }; }
    /** Gives the turning up before the lights have changed: the lane opens again the way it was. */
    turnStop(lane, by) { const l = this.lane(lane); if (!l?.turn)
        return gtNo("nothing"); if (!this.may(by, "remote"))
        return gtNo("not_allowed"); l.turn = null; this.note("lane_opened", by, lane); return { ok: true }; }
    // ---- disputes and checking the income
    dispute(passed, by, text) {
        const p = this.passed.find((x) => x.id === passed);
        if (!p)
            return gtNo("no_passage");
        if (!text.trim())
            return gtNo("reason_missing");
        if (!p.price)
            return gtNo("nothing_due");
        if (this.disputes.some((d) => d.passed === passed))
            return gtNo("already");
        if (this.now() - p.t > GATE_RULES.dispute.days * DAY_S)
            return gtNo("too_late");
        const id = this.id("gx");
        this.disputes.push({ id, passed, by, t: this.now(), text: text.trim(), state: "open", decided: null, reason: "", back: 0 });
        this.note("disputed", null, id);
        return { ok: true, id };
    }
    /** The operator decides, never the person who opened the gate that time. What is given back goes to the balance or by the provider. */
    settle(id, right, reason, by) {
        const d = this.disputes.find((x) => x.id === id);
        if (!d)
            return gtNo("no_dispute");
        if (d.state !== "open")
            return gtNo("already");
        if (!this.may(by, "decide"))
            return gtNo("needs_manager");
        if (!reason.trim())
            return gtNo("reason_missing");
        const p = this.passed.find((x) => x.id === d.passed);
        if (p.by === by)
            return gtNo("needs_second");
        d.state = right ? "upheld" : "refused";
        d.decided = by;
        d.reason = reason.trim();
        if (right) {
            d.back = p.paid;
            const a = p.who?.startsWith("ga") ? this.account(p.who) : undefined;
            if (a?.kind === "prepaid")
                a.balance += p.paid;
        }
        this.note("settled", by, id);
        return { ok: true, id };
    }
    /** Every opening against a pass, an account or a payment. What nothing explains is listed for the manager with who opened and why. */
    income(site, from, until, by) {
        if (!this.may(by, "money"))
            return gtNo("not_allowed");
        const rows = this.passed.filter((p) => p.site === site && p.t >= from && p.t < until), by_how = {};
        for (const p of rows)
            by_how[p.how] = (by_how[p.how] ?? 0) + 1;
        const post = (p) => !!p.who?.startsWith("ga") && this.account(p.who)?.kind === "postpaid", ref = new Set([...this.stays.filter((q) => q.site === site).map((q) => q.id)]);
        const early = this.pays.filter((p) => p.state === "paid" && ref.has(p.for) && (this.paidAt(p.id) ?? p.t) >= from && (this.paidAt(p.id) ?? p.t) < until).reduce((n, p) => n + p.amount, 0);
        return { ok: true, openings: rows.length, by_how, charged: rows.reduce((n, p) => n + p.price, 0), to_bill: rows.filter((p) => post(p) && p.how === "account").reduce((n, p) => n + p.price, 0),
            taken: early + rows.filter((p) => p.how !== "ticket" || !ref.has(p.who ?? "")).reduce((n, p) => n + p.paid, 0), given_back: this.disputes.filter((d) => d.back && rows.some((p) => p.id === d.passed)).reduce((n, d) => n + d.back, 0),
            unmatched: rows.filter((p) => p.how === "person" || p.how === "remote") };
    }
    /** When a payment counted: cash at once, anything else on the day its provider said so. */
    paidAt(pay) { return this.log.find((l) => l.what === "paid" && l.ref === pay)?.t ?? null; }
    /** What settled wrong charges gave back in a time, by the day it was decided. */
    settledBack(site, from, until) { return this.log.filter((l) => l.what === "settled" && l.t >= from && l.t < until).reduce((n, l) => { const d = this.disputes.find((x) => x.id === l.ref); return this.passed.find((p) => p.id === d.passed).site === site ? n + d.back : n; }, 0); }
    /** The month's bill of an account that pays later: one line a passage, adding up to the total. */
    bill(account, from, until) {
        const lines = this.passed.filter((p) => p.who === account && p.how === "account" && p.price > 0 && p.t >= from && p.t < until && !this.disputes.some((d) => d.passed === p.id && d.state === "upheld")).map((p) => ({ id: p.id, t: p.t, lane: p.lane, price: p.price }));
        return { lines, total: lines.reduce((n, l) => n + l.price, 0) };
    }
    /** Income shared between the landlord, the operator and anyone else, adding up exactly. */
    share(total, parts) { const a = gtSplit(total, parts.map((p) => p.bp)); return parts.map((p, i) => ({ who: p.who, amount: a[i] })); }
    /** The internet is back: the accounts' balances are checked and the offline count starts again. */
    sent() { if (!this.online)
        return 0; const n = this.accounts.reduce((k, a) => k + a.unsent, 0); for (const a of this.accounts)
        a.unsent = 0; return n; }
}
