/** LynkStock's warehouse work (enterprise step 11, Johnny's STK-02; WH-003; rules in catalog/supply.v1.json floor): directed put-away,
 *  waves, picks in walking order, handling units with labels, and dispatch. A pick never asks for more than a bin holds, counts only
 *  when the bin and item scanned are the ones asked for, and an order leaves with exactly the lots and serial numbers picked. */
import { SUPPLY } from "./supply.generated.js";
const SN_FL = SUPPLY.floor;
export class LiveFloor {
    people;
    stock;
    today;
    deliver;
    bins = [];
    tasks = [];
    waves = [];
    units = [];
    n = {};
    constructor(people, stock, today, deliver = null) {
        this.people = people;
        this.stock = stock;
        this.today = today;
        this.deliver = deliver;
    }
    may(who, roles) { return roles.includes(this.people.find((p) => p.id === who)?.role ?? ""); }
    no(s) { this.n[s] = (this.n[s] ?? 1000) + 1; return `${s}-${this.n[s]}`; }
    bin = (wh, bin) => this.bins.find((b) => b.wh === wh && b.bin === bin);
    wave = (no) => this.waves.find((w) => w.no === no);
    unit = (no) => this.units.find((u) => u.no === no);
    /** What a bin of the warehouse is for, where it is on the walk and how much it takes. */
    setBin(o, by) {
        if (!this.may(by, SN_FL.plan))
            return { ok: false, why: "fa_why_role" };
        if (!this.stock.warehouses.find((w) => w.code === o.wh)?.bins.some((b) => b.bin === o.bin))
            return { ok: false, why: "wh_why_bin" };
        if (!SN_FL.bin_kinds.includes(o.kind) || !Number.isInteger(o.seq) || o.seq < 0 || !Number.isInteger(o.room ?? 0) || (o.room ?? 0) < 0)
            return { ok: false, why: "sn_why_setting" };
        this.bins = this.bins.filter((b) => !(b.wh === o.wh && b.bin === o.bin));
        this.bins.push({ room: 0, mixed: false, ...o });
        return { ok: true, id: o.bin };
    }
    in = (wh, bin) => this.stock.layers.filter((x) => x.wh === wh && x.bin === bin && x.qty > 0);
    free(b) { if (!b.room)
        return Number.MAX_SAFE_INTEGER; return b.room - this.in(b.wh, b.bin).reduce((s, x) => s + x.qty, 0) - this.tasks.filter((t) => t.kind === "put" && t.state === "open" && t.wh === b.wh && t.to === b.bin).reduce((s, t) => s + t.qty, 0); }
    // ---- put-away ---------------------------------------------------------------------------------------------------------------------
    /** Where everything waiting at receiving goes; what fits nowhere stays there and is given back. */
    putAway(wh, by) {
        const left = [];
        if (!this.may(by, SN_FL.work))
            return { ok: false, why: "fa_why_role", left };
        const homes = this.bins.filter((b) => b.wh === wh && (b.kind === "pick" || b.kind === "bulk")).sort((a, b) => a.seq - b.seq || a.bin.localeCompare(b.bin));
        let made = 0;
        const planned = (bin) => this.tasks.filter((t) => t.kind === "put" && t.state === "open" && t.wh === wh && t.to === bin);
        for (const r of this.bins.filter((b) => b.wh === wh && b.kind === "receiving"))
            for (const x of this.in(wh, r.bin)) {
                let need = x.qty - this.tasks.filter((t) => t.kind === "put" && t.state === "open" && t.wh === wh && t.from === r.bin && t.sku === x.sku && t.lot === x.lot && t.serial === x.serial).reduce((s, t) => s + t.qty, 0);
                const fits = (b) => { const got = [...this.in(wh, b.bin).map((y) => `${y.sku}|${y.lot}`), ...planned(b.bin).map((t) => `${t.sku}|${t.lot}`)], me = `${x.sku}|${x.lot}`; return !got.length ? 1 : got.every((g) => g === me) || (b.mixed && got.includes(me)) ? 2 : b.mixed ? 1 : 0; };
                for (const want of [2, 1])
                    for (const b of homes) {
                        if (need <= 0)
                            break;
                        if (fits(b) !== want)
                            continue;
                        const room = this.free(b), q = Math.min(need, x.serial && room < need ? 0 : room);
                        if (q <= 0)
                            continue;
                        made++;
                        need -= q;
                        this.tasks.push({ id: this.no("PUT"), kind: "put", wh, sku: x.sku, lot: x.lot, serial: x.serial, qty: q, from: r.bin, to: b.bin, wave: "", hold: "", order: "", state: "open", done: 0, by: "", why: "" });
                    }
                if (need > 0)
                    left.push({ sku: x.sku, qty: need });
            }
        return { ok: true, value: made, left };
    }
    scanned(t, bin, sku, by) {
        if (!t || t.state !== "open")
            return "acl_why_state";
        if (!this.may(by, SN_FL.work))
            return "fa_why_role";
        return bin.trim() !== (t.kind === "put" ? t.to : t.from) ? "sn_why_scan_bin" : ![t.sku, t.serial].filter(Boolean).includes(sku.trim()) ? "sn_why_scan_item" : null;
    }
    put(id, o, by) {
        const t = this.tasks.find((x) => x.id === id && x.kind === "put"), bad = this.scanned(t, o.bin, o.item, by);
        if (bad || !t)
            return { ok: false, why: bad ?? "acl_why_state" };
        const r = this.stock.moveBin({ sku: t.sku, wh: t.wh, from: t.from, to: t.to, qty: t.qty, ...(t.lot ? { lot: t.lot } : {}), ...(t.serial ? { serial: t.serial } : {}), day: this.today() });
        if (!r.ok)
            return r;
        t.state = "done";
        t.done = t.qty;
        t.by = by;
        return { ok: true, id };
    }
    // ---- waves and picks ----------------------------------------------------------------------------------------------------------------
    /** Orders picked together; each must hold stock and be in no other open wave. */
    plan(o, by) {
        if (!this.may(by, SN_FL.plan))
            return { ok: false, why: "fa_why_role" };
        if (!o.orders.length || new Set(o.orders).size !== o.orders.length)
            return { ok: false, why: "so_why_lines" };
        for (const r of o.orders) {
            if (!this.stock.holds.some((h) => h.ref === r && h.wh === o.wh && h.held > 0))
                return { ok: false, why: "so_why_nothing_held" };
            if (this.waves.some((w) => w.state !== "picked" && w.orders.includes(r)))
                return { ok: false, why: "sn_why_in_wave" };
        }
        const no = this.no("WAVE");
        this.waves.push({ no, wh: o.wh, name: o.name.trim(), orders: [...o.orders], state: "planned", by, short: [] });
        return { ok: true, id: no };
    }
    /** Picks for everything held, from the lots that leave first and never more than each bin holds. */
    release(no, by) {
        const w = this.wave(no);
        if (!w || w.state !== "planned")
            return { ok: false, why: "acl_why_state" };
        if (!this.may(by, SN_FL.plan))
            return { ok: false, why: "fa_why_role" };
        const out = this.bins.filter((b) => b.wh === w.wh && b.kind === "dispatch").sort((a, b) => a.seq - b.seq)[0];
        if (!out)
            return { ok: false, why: "sn_why_dispatch" };
        const made = [], spoken = (x) => [...this.tasks, ...made].filter((t) => t.kind === "pick" && t.state === "open" && t.wh === w.wh && t.from === x.bin && t.sku === x.sku && t.lot === x.lot && t.serial === x.serial).reduce((s, t) => s + t.qty, 0);
        for (const order of w.orders)
            for (const h of this.stock.holds.filter((x) => x.ref === order && x.wh === w.wh && x.held > 0)) {
                let need = h.held - this.units.filter((u) => u.state !== "sent").flatMap((u) => u.lines).filter((l) => l.hold === h.id).reduce((s, l) => s + l.qty, 0);
                const pool = new Map(); // one place per bin, lot and serial, in the order lots leave
                const near = (x) => this.bin(w.wh, x.bin)?.seq ?? 0; // the same receipt in two bins: the nearer first
                for (const x of [...this.stock.leaving(h.sku, h.wh, this.today())].sort((a, b) => (a.expiry === b.expiry && a.seq === b.seq ? near(a) - near(b) : 0))) {
                    const b = this.bin(w.wh, x.bin);
                    if (!b || (b.kind !== "pick" && b.kind !== "bulk"))
                        continue;
                    const k = `${x.bin}|${x.lot}|${x.serial}`, p = pool.get(k);
                    if (p)
                        p.qty += x.qty;
                    else
                        pool.set(k, { x, qty: x.qty });
                }
                for (const { x, qty } of pool.values()) {
                    if (need <= 0)
                        break;
                    const q = Math.min(need, qty - spoken(x));
                    if (q <= 0)
                        continue;
                    need -= q;
                    made.push({ id: "", kind: "pick", wh: w.wh, sku: h.sku, lot: x.lot, serial: x.serial, qty: q, from: x.bin, to: out.bin, wave: no, hold: h.id, order, state: "open", done: 0, by: "", why: "" });
                }
                if (need > 0)
                    w.short.push({ order, sku: h.sku, qty: need });
            }
        const seq = (t) => this.bin(w.wh, t.from)?.seq ?? 0;
        for (const t of made.sort((a, b) => seq(a) - seq(b) || a.from.localeCompare(b.from) || a.order.localeCompare(b.order)))
            this.tasks.push({ ...t, id: this.no("PICK") });
        w.state = "released";
        return { ok: true, id: no, value: made.length };
    }
    picks = (wave) => this.tasks.filter((t) => t.wave === wave);
    openUnit(o, by) {
        if (!this.may(by, SN_FL.work))
            return { ok: false, why: "fa_why_role" };
        if (!this.stock.holds.some((h) => h.ref === o.order))
            return { ok: false, why: "st_why_hold" };
        const no = this.no("HU");
        this.units.push({ no, ...o, lines: [], state: "open", grams: 0, delivery: "" });
        return { ok: true, id: no };
    }
    /** A pick into a unit of its own order. Less than asked needs a reason and is shown on the wave. */
    pick(id, o, by) {
        const t = this.tasks.find((x) => x.id === id && x.kind === "pick"), bad = this.scanned(t, o.bin, o.item, by);
        if (bad || !t)
            return { ok: false, why: bad ?? "acl_why_state" };
        const u = this.unit(o.unit);
        if (!Number.isInteger(o.qty) || o.qty < 0 || o.qty > t.qty)
            return { ok: false, why: "mk_why_more" };
        if (o.qty && (!u || u.state !== "open" || u.order !== t.order || u.wh !== t.wh))
            return { ok: false, why: "sn_why_unit" };
        if (o.qty < t.qty && !SN_FL.short_reasons.includes(o.why ?? ""))
            return { ok: false, why: "ct_why_reason" };
        if (o.qty) {
            const r = this.stock.moveBin({ sku: t.sku, wh: t.wh, from: t.from, to: t.to, qty: o.qty, ...(t.lot ? { lot: t.lot } : {}), ...(t.serial ? { serial: t.serial } : {}), day: this.today() });
            if (!r.ok)
                return r;
            u.lines.push({ hold: t.hold, sku: t.sku, lot: t.lot, serial: t.serial, qty: o.qty, bin: t.to });
        }
        t.done = o.qty;
        t.by = by;
        t.state = o.qty < t.qty ? "short" : "done";
        t.why = o.qty < t.qty ? o.why : "";
        const w = this.wave(t.wave);
        if (o.qty < t.qty)
            w.short.push({ order: t.order, sku: t.sku, qty: t.qty - o.qty });
        if (this.picks(t.wave).every((x) => x.state !== "open"))
            w.state = "picked";
        return { ok: true, id };
    }
    // ---- packing, labels and dispatch -----------------------------------------------------------------------------------------------------
    closeUnit(no, grams, by) {
        const u = this.unit(no);
        if (!u || u.state !== "open")
            return { ok: false, why: "acl_why_state" };
        if (!this.may(by, SN_FL.work))
            return { ok: false, why: "fa_why_role" };
        if (!u.lines.length)
            return { ok: false, why: "so_why_lines" };
        if (!Number.isInteger(grams) || grams <= 0)
            return { ok: false, why: "of_issue_bad_number" };
        u.grams = grams;
        u.state = "closed";
        return { ok: true, id: no };
    }
    /** What the unit's label says: its number (also its barcode), its order, its place among the order's units and its weight. */
    label(no) {
        const u = this.unit(no);
        if (!u || u.state === "open")
            return null;
        const all = this.units.filter((x) => x.order === u.order && x.state !== "open");
        const lines = [];
        for (const l of u.lines) {
            const p = lines.find((x) => x.sku === l.sku && x.lot === l.lot);
            if (p)
                p.qty += l.qty;
            else
                lines.push({ sku: l.sku, lot: l.lot, qty: l.qty });
        }
        return { unit: u.no, order: u.order, n: all.indexOf(u) + 1, of: all.length, grams: u.grams, lines };
    }
    /** The order leaves: every unit closed, and exactly what was picked is delivered. */
    dispatch(order, by) {
        const deliveries = [], us = this.units.filter((u) => u.order === order && u.state !== "sent");
        if (!this.may(by, SN_FL.work))
            return { ok: false, why: "fa_why_role", deliveries };
        if (!us.length || us.some((u) => u.state !== "closed"))
            return { ok: false, why: "sn_why_closed", deliveries };
        if (this.tasks.some((t) => t.order === order && t.state === "open"))
            return { ok: false, why: "sn_why_closed", deliveries };
        const parts = new Map();
        for (const l of us.flatMap((u) => u.lines)) {
            const k = `${l.hold}|${l.lot}`, p = parts.get(k) ?? { hold: l.hold, lot: l.lot, serials: [], qty: 0, bin: l.bin };
            p.qty += l.qty;
            if (l.serial)
                p.serials.push(l.serial);
            parts.set(k, p);
        }
        for (const p of parts.values()) {
            const ref = this.no("OUT"), r = this.deliver ? this.deliver({ order, ...p, by }) : { ...this.stock.deliver({ holdId: p.hold, qty: p.qty, ref, day: this.today(), ...(p.lot ? { lot: p.lot } : {}), ...(p.serials.length ? { serials: p.serials } : {}), bin: p.bin }), id: ref };
            if (!r.ok)
                return { ok: false, why: r.why ?? "acl_why_state", deliveries };
            deliveries.push(r.id ?? ref);
        }
        for (const u of us) {
            u.state = "sent";
            u.delivery = deliveries.join(", ");
        }
        return { ok: true, id: order, deliveries };
    }
}
