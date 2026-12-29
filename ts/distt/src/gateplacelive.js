/** LynkGate for places people come back to (GATE UPDATE, master blueprint section 90; catalog/gate.v1.json permits, tenants, valet,
 *  pickup and slots): season permits with a fair waiting list, buildings with many tenants, valet, school pick-up and booked truck
 *  times. It stands on LiveGate, which keeps the lanes, and needs no other service. */
import { GATE_RULES } from "./gate.generated.js";
const ghNo = (why) => ({ ok: false, why });
const ghOk = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
export class LiveGatePlace {
    g;
    areas = [];
    permits = [];
    tenants = [];
    valet = [];
    slots = [];
    doors = {};
    /** Who may collect a child, kept by the parent. Children and adults are only the school's own numbers, never names. */
    pickup = [];
    collected = [];
    refused = [];
    own = new Map(); // account or pass -> tenant
    n = 0;
    constructor(g) {
        this.g = g;
    }
    id(p) { return `${p}${++this.n}`; }
    may(who, what) { const r = this.g.people.find((p) => p.id === who)?.role; return !!r && GATE_RULES.roles[what].includes(r); }
    // ---- season permits
    addArea(x, by) { if (!this.may(by, "manage"))
        return ghNo("not_allowed"); if (!this.g.site(x.site))
        return ghNo("no_site"); if (![x.permits, x.days, x.price].every(ghOk) || !x.days)
        return ghNo("not_whole"); const id = this.id("ha"); this.areas.push({ ...x, id }); return { ok: true, id }; }
    taken(area) { return this.permits.filter((p) => p.area === area && (p.state === "held" || p.state === "offered")).length; }
    /** Asks for a permit: offered at once when one is free and nobody waits, else a place in the line. */
    ask(area, who, plate) {
        if (!this.areas.some((a) => a.id === area))
            return ghNo("no_area");
        if (!this.g.codeOf(plate))
            return ghNo("plate");
        if (this.permits.some((p) => p.area === area && p.who === who && ["waiting", "offered", "held"].includes(p.state)))
            return ghNo("already");
        const id = this.id("hp");
        this.permits.push({ id, area, who, plate: this.g.codeOf(plate), asked: this.g.now(), state: "waiting", offered: null, until: null, account: null });
        this.plates.set(id, plate);
        this.tick();
        const p = this.permits.find((x) => x.id === id);
        return { ok: true, id, place: p.state === "waiting" ? this.place(id) : 0 };
    }
    /** The plate as typed is held only until the permit is made or the wait ends. */
    plates = new Map();
    place(id) { const p = this.permits.find((x) => x.id === id); return this.permits.filter((x) => x.area === p.area && x.state === "waiting").findIndex((x) => x.id === id) + 1; }
    /** The offered permit is taken: paid as the area asks, and only then the gate lets the vehicle in. */
    take(id, paid, by) {
        const p = this.permits.find((x) => x.id === id);
        if (!p)
            return ghNo("no_permit");
        this.tick();
        if (p.state !== "offered")
            return ghNo(p.state === "waiting" ? "not_yet" : "offer_over");
        const a = this.areas.find((x) => x.id === p.area);
        if (paid !== a.price)
            return ghNo("amount");
        const until = this.g.now() + a.days * 86_400, r = this.g.addAccount({ name: p.who, kind: "allowed", site: a.site, plates: [this.plates.get(id)], until }, by);
        if (!r.ok)
            return r;
        p.state = "held";
        p.until = until;
        p.account = r.id;
        this.plates.delete(id);
        return { ok: true, id };
    }
    stop(id, by) { const p = this.permits.find((x) => x.id === id); if (!p || !["waiting", "offered", "held"].includes(p.state))
        return ghNo("no_permit"); if (p.who !== by && !this.may(by, "manage"))
        return ghNo("not_allowed"); this.finish(p, "ended"); this.tick(); return { ok: true, id }; }
    finish(p, s) { p.state = s; this.plates.delete(p.id); const a = p.account && this.g.account(p.account); if (a)
        a.closed = true; }
    /** Permits that ended and offers nobody answered go to the next in line. */
    tick() {
        const t = this.g.now();
        for (const p of this.permits) {
            if (p.state === "held" && t >= p.until)
                this.finish(p, "ended");
            if (p.state === "offered" && t >= p.offered + GATE_RULES.permits.offer_s)
                this.finish(p, "passed_on");
        }
        for (const a of this.areas)
            for (;;) {
                const next = this.permits.find((p) => p.area === a.id && p.state === "waiting");
                if (!next || this.taken(a.id) >= a.permits)
                    break;
                next.state = "offered";
                next.offered = t;
            }
    }
    // ---- tenants
    addTenant(x, by) { if (!this.may(by, "manage"))
        return ghNo("not_allowed"); if (!this.g.has("fleet"))
        return ghNo("higher_plan"); if (![x.vehicles, x.visitors_day].every(ghOk))
        return ghNo("not_whole"); const id = this.id("ht"); this.tenants.push({ ...x, id }); return { ok: true, id }; }
    mine(who) { return this.tenants.find((t) => t.people.includes(who)); }
    tenantVehicle(name, plate, who) {
        const t = this.mine(who);
        if (!t)
            return ghNo("not_allowed");
        if (this.ofTenant(who).vehicles.length >= t.vehicles)
            return ghNo("tenant_full");
        const boss = this.g.people.find((p) => p.role === "owner" || p.role === "manager").id, r = this.g.addAccount({ name, kind: "allowed", site: t.site, plates: [plate] }, boss);
        if (r.ok)
            this.own.set(r.id, t.id);
        return r;
    }
    tenantVisitor(name, from, until, who) {
        const t = this.mine(who);
        if (!t)
            return ghNo("not_allowed");
        const day = Math.floor((from + this.g.offset) / 86_400);
        if (this.ofTenant(who).visitors.filter((v) => Math.floor((v.from + this.g.offset) / 86_400) === day && !v.cancelled).length >= t.visitors_day)
            return ghNo("tenant_full");
        const r = this.g.invite({ kind: "visitor", site: t.site, name, from, until }, who);
        if (r.ok)
            this.own.set(r.id, t.id);
        return r;
    }
    tenantRemove(id, who) { const t = this.mine(who); if (!t || this.own.get(id) !== t.id)
        return ghNo("not_yours"); const a = this.g.account(id); if (a) {
        a.closed = true;
        return { ok: true, id };
    } return this.g.cancelPass(id, who); }
    /** Only the tenant's own vehicles and visitors. */
    ofTenant(who) { const t = this.mine(who), my = (id) => !!t && this.own.get(id) === t.id; return { vehicles: this.g.accounts.filter((a) => my(a.id) && !a.closed).map((a) => a.id), visitors: this.g.passes.filter((p) => my(p.id)).map((p) => ({ id: p.id, from: p.from, cancelled: p.cancelled })) }; }
    // ---- valet
    park(x, by) {
        if (!this.may(by, "booth"))
            return ghNo("not_allowed");
        if (x.before.length < GATE_RULES.valet.photos_min)
            return ghNo("photos");
        const code = this.g.codeOf(`VALET${x.code}`);
        if (!code)
            return ghNo("code");
        if (this.valet.some((v) => v.site === x.site && v.state !== "given" && (v.spot === x.spot || v.code === code)))
            return ghNo("already");
        const id = this.id("hv");
        this.valet.push({ id, site: x.site, code, spot: x.spot, state: "parked", came: this.g.now(), asked: null, before: [...x.before], after: [], by, given_by: null });
        return { ok: true, id };
    }
    byCode(code) { const c = this.g.codeOf(`VALET${code}`); return this.valet.find((v) => v.code === c && v.state !== "given"); }
    /** Bring my car, from the customer's own phone. */
    bring(code) { const v = this.byCode(code); if (!v)
        return ghNo("ticket_unknown"); if (v.state === "parked") {
        v.state = "asked";
        v.asked = this.g.now();
    } return { ok: true, id: v.id, ahead: this.valet.filter((x) => x.site === v.site && x.state === "asked" && x.asked < v.asked).length }; }
    brought(id, after, by) { const v = this.valet.find((x) => x.id === id); if (!v || v.state !== "asked")
        return ghNo("not_asked"); if (!this.may(by, "booth"))
        return ghNo("not_allowed"); if (after.length < GATE_RULES.valet.photos_min)
        return ghNo("photos"); v.after = [...after]; v.state = "brought"; return { ok: true, id }; }
    handBack(code, by) { const v = this.byCode(code); if (!v)
        return ghNo("ticket_unknown"); if (v.state !== "brought")
        return ghNo("not_brought"); if (!this.may(by, "booth"))
        return ghNo("not_allowed"); v.state = "given"; v.given_by = by; return { ok: true, id: v.id }; }
    // ---- school pick-up
    /** Each child's parents or guardians, set by the school. Only they choose who may collect the child. */
    guardians = {};
    mayCollect(child, parent, adult, days) { if (!this.guardians[child]?.includes(parent))
        return ghNo("not_yours"); if (this.pickup.some((p) => p.child === child && p.adult === adult && p.parent === parent))
        return ghNo("already"); this.pickup.push({ child, parent, adult, days }); return { ok: true }; }
    noLonger(child, parent, adult) { const i = this.pickup.findIndex((p) => p.child === child && p.parent === parent && p.adult === adult); if (i < 0)
        return ghNo("not_there"); this.pickup.splice(i, 1); return { ok: true }; }
    /** Lets a child go only with an adult on the list for today; anyone else is for the guard to check with the parent. */
    collect(child, adult, guard) {
        if (!this.may(guard, "booth"))
            return ghNo("not_allowed");
        const t = this.g.now(), day = new Date((t + this.g.offset) * 1000).toISOString().slice(0, 10);
        if (this.collected.some((c) => c.child === child && new Date((c.t + this.g.offset) * 1000).toISOString().slice(0, 10) === day))
            return ghNo("already");
        if (!this.pickup.some((p) => p.child === child && p.adult === adult && (p.days === null || p.days.includes(day)))) {
            this.refused.push({ child, t, guard });
            return ghNo("please_check");
        }
        this.collected.push({ child, adult, t, guard });
        return { ok: true };
    }
    // ---- booked truck times and weights
    book(x) {
        const p = this.g.codeOf(x.plate);
        if (!p)
            return ghNo("plate");
        if (!ghOk(x.from) || !ghOk(x.until) || x.until <= x.from || x.from < this.g.now())
            return ghNo("times");
        const S = this.slots.filter((s) => s.site === x.site && s.from < x.until && x.from < s.until), edges = [x.from, ...S.map((s) => s.from).filter((t) => t > x.from)];
        if (edges.some((t) => S.filter((s) => s.from <= t && t < s.until).length >= (this.doors[x.site] ?? 1)))
            return ghNo("doors_full");
        const id = this.id("hs");
        this.slots.push({ id, site: x.site, from: x.from, until: x.until, plate: p, firm: x.firm, came: null, full_g: null, empty_g: null });
        return { ok: true, id };
    }
    truckIn(site, plate, grams) {
        if (!ghOk(grams) || !grams)
            return ghNo("not_whole");
        const c = this.g.codeOf(plate), t = this.g.now(), s = this.slots.filter((x) => x.site === site && x.plate === c && x.came === null).sort((a, b) => Math.abs(a.from - t) - Math.abs(b.from - t))[0];
        if (!s)
            return ghNo("not_booked");
        s.came = t;
        s.full_g = grams;
        return { ok: true, id: s.id, when: t < s.from - GATE_RULES.slots.early_s ? "early" : t > s.from + GATE_RULES.slots.late_s ? "late" : "in_time" };
    }
    /** What was left behind or taken away, from the two certified weights. */
    truckOut(id, grams) { const s = this.slots.find((x) => x.id === id); if (!s || s.full_g === null || s.empty_g !== null)
        return ghNo("not_inside"); if (!ghOk(grams) || !grams)
        return ghNo("not_whole"); s.empty_g = grams; const d = s.full_g - grams; return { ok: true, id, moved_g: Math.abs(d), way: d > 0 ? "delivered" : d < 0 ? "collected" : "nothing" }; }
}
