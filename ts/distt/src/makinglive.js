/** LynkStock's manufacturing (enterprise step 10; catalog/requirements.v1.json MFG-001, MFG-002 and CO-004; rules in
 *  catalog/making.v1.json; Johnny's task ERP-06). Bills of materials to any depth with their steps at work centres, the standard cost
 *  rolled up from bought prices and rates, production orders with materials, time, overhead and scrap in work in progress, good units
 *  into stock at standard, variances by kind that add up exactly to what closing posts, and quality: lots on hold until inspected,
 *  failed units kept apart, decided on, and closed only with their corrective action checked. Works on LynkStock's own stock
 *  (ts/src/stocklive.ts); LynkAcc's books are a door handed in, and without them the same figures are kept here. Money is whole minor
 *  units, quantities whole thousandths, time whole thousandths of an hour; every line is rounded once. */
import { MAKING } from "./making.generated.js";
import { mulDiv } from "./books.js";
const mkQty = (n) => Number.isSafeInteger(n) && n > 0;
const mkMoney = (n) => Number.isSafeInteger(n) && n >= 0;
const mkDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const mkNo = (why) => ({ ok: false, why });
export class LiveMaking {
    people;
    stock;
    books;
    today;
    centres = [];
    prices = [];
    boms = [];
    rolls = [];
    orders = [];
    inspections = [];
    ncrs = [];
    log = [];
    n = {};
    constructor(people, stock, books, today) {
        this.people = people;
        this.stock = stock;
        this.books = books;
        this.today = today;
    }
    role = (who) => this.people.find((p) => p.id === who)?.role ?? "";
    may = (who, roles) => roles.includes(this.role(who));
    no(series) { this.n[series] = (this.n[series] ?? 1000) + 1; return `${series}-${this.n[series]}`; }
    note(who, what, ref) { this.log.push({ day: this.today(), who, what, ref }); }
    // ---- work centres, prices and bills of materials -----------------------------------------------------------------------------
    setCentre(o, by) {
        const code = o.code.trim().toUpperCase();
        if (!this.may(by, MAKING.bom.release))
            return mkNo("so_why_role");
        if (!/^[A-Z0-9-]{2,12}$/.test(code))
            return mkNo("wh_why_code");
        if (!o.name.trim())
            return mkNo("st_why_name");
        if (!mkMoney(o.rate) || !o.rate)
            return mkNo("acl_why_amount");
        this.centres = this.centres.filter((c) => c.code !== code);
        this.centres.push({ code, name: o.name.trim(), rate: o.rate, by });
        this.note(by, "centre", code);
        return { ok: true, id: code };
    }
    centre = (code) => this.centres.find((c) => c.code === code);
    /** The standard price of a bought item, with where it comes from (a quote, an agreement, last year's average). */
    setPrice(o, by) {
        if (!this.may(by, MAKING.bom.prepare))
            return mkNo("fa_why_role");
        if (!this.stock.item(o.sku))
            return mkNo("st_why_sku");
        if (!mkMoney(o.price) || !o.price)
            return mkNo("acl_why_amount");
        if (!o.source.trim())
            return mkNo("mk_why_source");
        this.prices = this.prices.filter((p) => p.sku !== o.sku);
        this.prices.push({ ...o, source: o.source.trim(), by, day: this.today() });
        this.note(by, "price", o.sku);
        return { ok: true, id: o.sku };
    }
    bomOf = (product) => this.boms.find((b) => b.product === product && b.state === "released");
    bom = (id) => this.boms.find((b) => b.id === id);
    addBom(o, by) {
        if (!this.may(by, MAKING.bom.prepare))
            return mkNo("fa_why_role");
        const it = this.stock.item(o.product), ov = o.overheadBp ?? 0, checks = o.checks ?? [];
        if (!it)
            return mkNo("st_why_sku");
        if (!mkQty(o.lot))
            return mkNo("st_why_qty");
        if (!o.comps.length || new Set(o.comps.map((c) => c.sku)).size !== o.comps.length)
            return mkNo("mk_why_lines");
        for (const c of o.comps) {
            if (!this.stock.item(c.sku))
                return mkNo("st_why_sku");
            if (!mkQty(c.qty) || !Number.isInteger(c.lossBp) || c.lossBp < 0 || c.lossBp > MAKING.bom.component_scrap_max_bp)
                return mkNo("mk_why_lines");
            if (c.sku === o.product || this.uses(c.sku, o.product))
                return mkNo("mk_why_circle");
        }
        for (const s of o.steps)
            if (!this.centre(s.centre) || !mkMoney(s.setup) || !mkMoney(s.run) || !(s.setup + s.run))
                return mkNo("mk_why_lines");
        if (!Number.isInteger(ov) || ov < 0 || ov > MAKING.bom.overhead_max_bp)
            return mkNo("mk_why_lines");
        if (checks.some((c) => !c.name.trim() || !Number.isInteger(c.min) || !Number.isInteger(c.max) || c.min > c.max))
            return mkNo("mk_why_limits");
        if (checks.length && it.tracking !== "lot")
            return mkNo("mk_why_lot");
        const version = this.boms.filter((b) => b.product === o.product).length + 1, id = `${o.product}/${version}`;
        this.boms.push({ id, product: o.product, version, lot: o.lot, comps: o.comps.map((c) => ({ ...c })), steps: o.steps.map((s) => ({ ...s })), overheadBp: ov, checks: checks.map((c) => ({ ...c, name: c.name.trim() })), by, releasedBy: "", state: "draft" });
        this.note(by, "bom", id);
        return { ok: true, id };
    }
    /** Whether a product's materials, at any depth and in any version not replaced, include another. */
    uses(product, what, seen = new Set()) {
        if (seen.has(product))
            return false;
        seen.add(product);
        return this.boms.filter((b) => b.product === product && b.state !== "replaced").some((b) => b.comps.some((c) => c.sku === what || this.uses(c.sku, what, seen)));
    }
    releaseBom(id, who) {
        const b = this.bom(id);
        if (!b || b.state !== "draft")
            return mkNo("acl_why_state");
        if (who === b.by)
            return mkNo("acl_why_own");
        if (!this.may(who, MAKING.bom.release))
            return mkNo("so_why_role");
        if (b.comps.some((c) => c.sku === b.product || this.uses(c.sku, b.product)))
            return mkNo("mk_why_circle");
        for (const x of this.boms)
            if (x.product === b.product && x.state === "released")
                x.state = "replaced";
        b.state = "released";
        b.releasedBy = who;
        this.note(who, "bom_released", id);
        return { ok: true, id };
    }
    /** Quantity of a component for a quantity of the product, with its planned loss; the loss and the share are rounded once. */
    need(c, qty, lot) { return mulDiv(mulDiv(c.qty, 10000 + c.lossBp, 10000), qty, lot); }
    /** Everything a quantity takes, level by level: made parts are opened down to what is bought. */
    explode(product, qty, depth = 0) {
        const b = this.bomOf(product);
        if (!b || depth > MAKING.bom.max_depth)
            return [];
        return b.comps.flatMap((c) => { const q = this.need(c, qty, b.lot), made = !!this.bomOf(c.sku); return [{ sku: c.sku, depth: depth + 1, qty: q, made }, ...(made ? this.explode(c.sku, q, depth + 1) : [])]; });
    }
    // ---- standard cost: rolled up from the bottom (CO-004) ------------------------------------------------------------------------
    /** Works the standard cost of a product and of every made part in it, as one roll-up another person releases. */
    rollUp(product, by) {
        if (!this.may(by, MAKING.bom.prepare))
            return mkNo("fa_why_role");
        const costs = [], missing = [];
        const work = (p, depth) => {
            const done = costs.find((c) => c.product === p);
            if (done)
                return done;
            const b = this.bomOf(p);
            if (!b || depth > MAKING.bom.max_depth) {
                missing.push(p);
                return null;
            }
            const lines = [];
            for (const c of b.comps) {
                const qty = this.need(c, b.lot, b.lot), sub = this.boms.some((x) => x.product === c.sku && x.state === "released") ? work(c.sku, depth + 1) : null, price = this.prices.find((x) => x.sku === c.sku), rate = sub ? sub.unit : price?.price;
                if (rate === undefined) {
                    if (!missing.includes(c.sku))
                        missing.push(c.sku);
                    continue;
                }
                lines.push({ kind: "material", ref: c.sku, qty, rate, amount: mulDiv(qty, rate, 1000), source: sub ? sub.bom : price.source });
            }
            for (const s of b.steps) {
                const r = this.centre(s.centre).rate, h = s.setup + s.run;
                lines.push({ kind: "time", ref: s.centre, qty: h, rate: r, amount: mulDiv(h, r, 1000), source: "" });
            }
            const mat = lines.filter((l) => l.kind === "material").reduce((a, l) => a + l.amount, 0), overhead = mulDiv(mat, b.overheadBp, 10000), total = lines.reduce((a, l) => a + l.amount, 0) + overhead;
            const cost = { product: p, bom: b.id, lot: b.lot, lines, overheadBp: b.overheadBp, overhead, total, unit: mulDiv(total, 1000, b.lot) };
            costs.push(cost);
            return cost;
        };
        work(product, 0);
        if (missing.length)
            return { ...mkNo("mk_why_price"), missing };
        const id = this.no("STD");
        this.rolls.push({ id, top: product, costs, by, day: this.today(), releasedBy: "", state: "draft" });
        this.note(by, "cost", id);
        return { ok: true, id, value: costs.find((c) => c.product === product).unit };
    }
    releaseCost(id, who) {
        const r = this.rolls.find((x) => x.id === id);
        if (!r || r.state !== "draft")
            return mkNo("acl_why_state");
        if (who === r.by)
            return mkNo("acl_why_own");
        if (!this.may(who, MAKING.bom.release))
            return mkNo("so_why_role");
        if (r.costs.some((c) => this.bomOf(c.product)?.id !== c.bom))
            return mkNo("mk_why_no_cost");
        r.state = "released";
        r.releasedBy = who;
        for (const x of this.rolls)
            if (x !== r && x.state === "released" && x.costs.every((c) => this.standard(c.product)?.roll !== x.id))
                x.state = "replaced";
        this.note(who, "cost_released", id);
        return { ok: true, id };
    }
    /** The standard cost in force: the latest release that covers the product. */
    standard(product) {
        for (let i = this.rolls.length - 1; i >= 0; i--) {
            const r = this.rolls[i];
            if (r.state !== "released")
                continue;
            const c = r.costs.find((x) => x.product === product);
            if (c)
                return { ...c, roll: r.id };
        }
        return null;
    }
    // ---- production orders (MFG-001) ------------------------------------------------------------------------------------------------
    order = (no) => this.orders.find((o) => o.no === no);
    plan(o, by) {
        if (!this.may(by, MAKING.bom.prepare))
            return mkNo("fa_why_role");
        const b = this.bomOf(o.product), c = this.standard(o.product);
        if (!b)
            return mkNo("mk_why_no_cost");
        if (!c || c.bom !== b.id)
            return mkNo("mk_why_no_cost");
        if (!mkQty(o.qty))
            return mkNo("st_why_qty");
        if (!mkDay(o.due))
            return mkNo("fa_why_date");
        if (!o.wh.trim())
            return mkNo("wh_why_wh");
        const no = this.no("MO"), prices = Object.fromEntries(c.lines.filter((l) => l.kind === "material").map((l) => [l.ref, l.rate]));
        this.orders.push({ no, product: o.product, qty: o.qty, wh: o.wh, due: o.due, bom: b, cost: c, prices, by, releasedBy: "", state: "planned", issues: [], times: [], outputs: [], variance: null, closedBy: "" });
        this.note(by, "order", no);
        return { ok: true, id: no };
    }
    /** What the order still needs, what is free in its warehouse, and what is short. */
    needs(no) {
        const o = this.order(no);
        if (!o)
            return [];
        return o.bom.comps.map((c) => { const need = this.need(c, o.qty, o.bom.lot), issued = o.issues.filter((i) => i.sku === c.sku).reduce((s, i) => s + i.qty, 0), free = Math.max(0, this.stock.available(c.sku, o.wh)); return { sku: c.sku, need, issued, free, short: Math.max(0, need - issued - free) }; });
    }
    release(no, who) {
        const o = this.order(no);
        if (!o || o.state !== "planned")
            return mkNo("acl_why_state");
        if (!this.may(who, MAKING.order.release))
            return mkNo("so_why_role");
        o.state = "released";
        o.releasedBy = who;
        this.note(who, "order_released", no);
        return { ok: true, id: no };
    }
    cancel(no, who) {
        const o = this.order(no);
        if (!o || !["planned", "released"].includes(o.state))
            return mkNo("acl_why_state");
        if (o.issues.length || o.times.length || o.outputs.length)
            return mkNo("so_why_state");
        if (who !== o.by && !this.may(who, MAKING.order.release))
            return mkNo("so_why_role");
        o.state = "cancelled";
        this.note(who, "order_cancelled", no);
        return { ok: true, id: no };
    }
    open(no) { const o = this.order(no); return o && o.state === "released" ? o : null; }
    post(o) { if (!this.books || !o.amount)
        return null; const r = this.books.post(o); return r.ok ? null : r.why ?? "acl_why_state"; }
    /** Materials go to the order at the cost they leave stock at, with overhead on them. Only what its bill of materials names. */
    issue(no, sku, qty, by, pick = {}) {
        const o = this.open(no);
        if (!o)
            return mkNo("acl_why_state");
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (!o.bom.comps.some((c) => c.sku === sku))
            return mkNo("so_why_line");
        const n = o.issues.length + 1, ref = `${no}/M${n}`, day = this.today(), r = this.stock.toProduction({ sku, wh: o.wh, qty, ref, day, ...pick });
        if (!r.ok)
            return mkNo(r.why ?? "st_why_qty");
        const cost = r.cost ?? 0, overhead = mulDiv(cost, o.bom.overheadBp, 10000);
        o.issues.push({ n, sku, wh: o.wh, lot: pick.lot ?? "", qty, cost, overhead, by, day });
        const why = this.post({ kind: "material", date: day, ref, amount: cost, by }) ?? this.post({ kind: "absorbed", date: day, ref: `${ref}/O`, amount: overhead, by });
        return why ? mkNo(why) : { ok: true, id: ref, value: cost };
    }
    /** Issues everything the order still needs that is free, in one go; what is short stays short and is said. */
    issueAll(no, by) {
        const short = [];
        let value = 0;
        if (!this.open(no))
            return { ...mkNo("acl_why_state"), short };
        for (const x of this.needs(no)) {
            const q = Math.min(Math.max(0, x.need - x.issued), x.free);
            if (x.short)
                short.push(x.sku);
            if (q > 0) {
                const r = this.issue(no, x.sku, q, by);
                if (!r.ok)
                    return { ...r, short };
                value += r.value ?? 0;
            }
        }
        return { ok: true, id: no, value, short };
    }
    /** Time at a work centre of the order's steps, at the centre's rate. */
    time(no, centre, hours, by) {
        const o = this.open(no), line = o?.cost.lines.find((l) => l.kind === "time" && l.ref === centre);
        if (!o)
            return mkNo("acl_why_state");
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (!line)
            return mkNo("mk_why_lines");
        if (!mkQty(hours) || hours > 1_000_000)
            return mkNo("so_why_qty");
        const n = o.times.length + 1, amount = mulDiv(hours, line.rate, 1000), day = this.today();
        o.times.push({ n, centre, hours, amount, by, day, rework: false });
        const why = this.post({ kind: "absorbed", date: day, ref: `${no}/T${n}`, amount, by });
        return why ? mkNo(why) : { ok: true, id: `${no}/T${n}`, value: amount };
    }
    made = (o) => ({ good: o.outputs.reduce((s, x) => s + x.good, 0), scrap: o.outputs.reduce((s, x) => s + x.scrap, 0) });
    wip = (o) => o.issues.reduce((s, i) => s + i.cost + i.overhead, 0) + o.times.filter((t) => !t.rework).reduce((s, t) => s + t.amount, 0) - o.outputs.reduce((s, x) => s + x.value, 0) - (o.variance?.total ?? 0);
    /** Good units into stock at standard cost and units scrapped with why. A product with checks comes in on hold. */
    output(no, good, scrap, by, o2 = {}) {
        const o = this.open(no);
        if (!o)
            return mkNo("acl_why_state");
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (!Number.isSafeInteger(good) || good < 0 || !Number.isSafeInteger(scrap) || scrap < 0 || !(good + scrap))
            return mkNo("st_why_qty");
        if (scrap && !(o2.why ?? "").trim())
            return mkNo("so_why_reason");
        const m = this.made(o);
        if (m.good + m.scrap + good + scrap > o.qty)
            return mkNo("mk_why_more");
        const n = o.outputs.length + 1, day = this.today(), it = this.stock.item(o.product), lot = it.tracking === "lot" ? (o2.lot ?? "").trim() || `${no}-${n}` : "", value = mulDiv(good, o.cost.unit, 1000);
        if (good) {
            if (o.bom.checks.length && this.stock.lotQty(o.product, o.wh, lot))
                return mkNo("wh_why_lot"); // a lot waiting for its check never mixes with one already checked
            const r = this.stock.receive({ sku: o.product, wh: o.wh, qty: good, unitCost: o.cost.unit, ref: `${no}/G${n}`, day, ...(lot ? { lot } : {}), ...(o2.expiry ? { expiry: o2.expiry } : {}), ...(o2.serials ? { serials: o2.serials } : {}) });
            if (!r.ok)
                return mkNo(r.why ?? "st_why_qty");
            const why = this.post({ kind: "finished", date: day, ref: `${no}/G${n}`, amount: value, by }) ?? (r.costDiff && this.books ? (this.books.late({ date: day, ref: `${no}/G${n}`, amount: r.costDiff, by }).ok ? null : "acl_why_state") : null);
            if (why)
                return mkNo(why);
            if (o.bom.checks.length) {
                this.stock.blockLot(o.product, o.wh, lot, "quality");
                this.inspections.push({ id: this.no("QC"), order: no, sku: o.product, wh: o.wh, lot, qty: this.stock.lotQty(o.product, o.wh, lot), state: "waiting", readings: [], failed: 0, by: "", day: "" });
            }
        }
        o.outputs.push({ n, good, scrap, why: (o2.why ?? "").trim(), value, lot, by, day });
        this.note(by, "output", `${no}/G${n}`);
        return { ok: true, id: lot || `${no}/G${n}`, value };
    }
    // ---- closing and variances -------------------------------------------------------------------------------------------------------
    /** Actual against standard, line by line, for the units started; scrap is its own line and the lines add up to work in progress. */
    variances(no) {
        const o = this.order(no);
        if (!o)
            return null;
        if (o.variance)
            return o.variance;
        const { good, scrap } = this.made(o), rows = [], started = good + scrap;
        const std = (q) => {
            const mats = new Map(), time = new Map();
            let mat = 0, tm = 0;
            for (const l of o.cost.lines) {
                const n = mulDiv(l.qty, q, o.cost.lot), a = mulDiv(n, l.rate, 1000);
                if (l.kind === "material") {
                    mats.set(l.ref, { qty: n, amount: a });
                    mat += a;
                }
                else {
                    time.set(l.ref, (time.get(l.ref) ?? 0) + a);
                    tm += a;
                }
            }
            const overhead = mulDiv(mat, o.cost.overheadBp, 10000);
            return { mats, time, overhead, total: mat + tm + overhead };
        };
        const S = std(started), G = std(good);
        for (const [sku, s] of S.mats) {
            const q = o.issues.filter((i) => i.sku === sku), qty = q.reduce((a, i) => a + i.qty, 0), cost = q.reduce((a, i) => a + i.cost, 0), at = mulDiv(qty, o.prices[sku], 1000);
            rows.push({ kind: "material_price", ref: sku, amount: cost - at }, { kind: "material_quantity", ref: sku, amount: at - s.amount });
        }
        for (const [c, a] of S.time)
            rows.push({ kind: "time", ref: c, amount: o.times.filter((t) => t.centre === c && !t.rework).reduce((x, t) => x + t.amount, 0) - a });
        rows.push({ kind: "overhead", ref: "", amount: o.issues.reduce((a, i) => a + i.overhead, 0) - S.overhead }, { kind: "scrap", ref: "", amount: S.total - G.total });
        const total = this.wip(o);
        rows.push({ kind: "rounding", ref: "", amount: total - rows.reduce((a, r) => a + r.amount, 0) });
        return { total, rows: rows.filter((r) => r.amount) };
    }
    /** Production is finished; nothing more is booked. */
    finish(no, by) {
        const o = this.open(no);
        if (!o)
            return mkNo("acl_why_state");
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (!o.outputs.length)
            return mkNo("mk_why_nothing_made");
        o.state = "done";
        this.note(by, "order_done", no);
        return { ok: true, id: no };
    }
    /** Takes what is left in work in progress to production variances, by someone who reported nothing on the order. */
    close(no, who) {
        const o = this.order(no);
        if (!o || o.state !== "done")
            return mkNo("acl_why_state");
        if (!this.may(who, MAKING.order.close))
            return mkNo("fa_why_role");
        if ([...o.issues, ...o.times, ...o.outputs].some((x) => x.by === who))
            return mkNo("acl_why_own");
        const v = this.variances(no), why = this.post({ kind: "variance", date: this.today(), ref: no, amount: v.total, by: who });
        if (why)
            return mkNo(why);
        o.variance = v;
        o.state = "closed";
        o.closedBy = who;
        this.note(who, "order_closed", no);
        return { ok: true, id: no, value: v.total };
    }
    // ---- quality (MFG-002) ----------------------------------------------------------------------------------------------------------
    /** Any lot in stock can be put on hold for a check (a delivery that looks wrong, a complaint). */
    holdLot(o, by) {
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (this.stock.isBlocked(o.sku, o.wh, o.lot))
            return mkNo("acl_why_waiting_already");
        const r = this.stock.blockLot(o.sku, o.wh, o.lot, "quality");
        if (!r.ok)
            return mkNo(r.why ?? "wh_why_lot_short");
        const id = this.no("QC");
        this.inspections.push({ id, order: "", sku: o.sku, wh: o.wh, lot: o.lot, qty: this.stock.lotQty(o.sku, o.wh, o.lot), state: "waiting", readings: [], failed: 0, by: "", day: "" });
        this.note(by, "held", o.lot);
        return { ok: true, id };
    }
    checksOf(i) { return (i.order ? this.order(i.order)?.bom : this.bomOf(i.sku))?.checks ?? []; }
    /** Records the measurements and how many units failed. A reading outside its limits cannot pass every unit. */
    inspect(id, readings, failed, what, by) {
        const i = this.inspections.find((x) => x.id === id);
        if (!i || i.state !== "waiting")
            return mkNo("acl_why_state");
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (i.order && this.order(i.order).outputs.some((x) => x.lot === i.lot && x.by === by))
            return mkNo("fa_why_own");
        if (this.ncrs.some((n) => n.lot === i.lot && n.decision === "rework" && n.decidedBy === by))
            return mkNo("fa_why_own");
        const checks = this.checksOf(i), rows = [];
        for (const c of checks) {
            const v = readings[c.name];
            if (v === undefined || !Number.isInteger(v))
                return mkNo("mk_why_readings");
            rows.push({ name: c.name, value: v, ok: v >= c.min && v <= c.max });
        }
        if (!Number.isSafeInteger(failed) || failed < 0 || failed > i.qty)
            return mkNo("st_why_qty");
        if (!failed && rows.some((r) => !r.ok))
            return mkNo("mk_why_out_of_limits");
        if (failed && !what.trim())
            return mkNo("so_why_reason");
        i.readings = rows;
        i.failed = failed;
        i.by = by;
        i.day = this.today();
        i.state = failed ? "failed" : "passed";
        // a rework is settled once it is checked again: what passed is free, what still fails goes on as its own record
        for (const n of this.ncrs)
            if (n.lot === i.lot && n.decision === "rework" && !n.settled)
                n.settled = true;
        if (failed) {
            const n = this.no("NCR");
            let lot = i.lot;
            if (failed < i.qty) {
                const s = this.stock.splitLot(i.sku, i.wh, i.lot, failed, n);
                if (!s.ok)
                    return mkNo(s.why ?? "wh_why_lot_short");
                lot = n;
                this.stock.blockLot(i.sku, i.wh, n, "quality");
                this.stock.freeLot(i.sku, i.wh, i.lot);
            }
            this.ncrs.push({ id: n, inspection: id, order: i.order, sku: i.sku, wh: i.wh, lot, qty: failed, what: what.trim(), by, day: i.day, decision: null, why: "", decidedBy: "", writeOff: "", settled: false, action: null, state: "open" });
            this.note(by, "failed", n);
            return { ok: true, id: n };
        }
        this.stock.freeLot(i.sku, i.wh, i.lot);
        this.note(by, "passed", id);
        return { ok: true, id };
    }
    ncr = (id) => this.ncrs.find((x) => x.id === id);
    /** What happens to failed units: used as they are, reworked (checked again before use) or scrapped (a write-off someone else approves). */
    decide(id, d, why, who) {
        const n = this.ncr(id);
        if (!n || n.decision)
            return mkNo("acl_why_state");
        if (!this.may(who, MAKING.quality.decide))
            return mkNo("so_why_role");
        if (who === n.by)
            return mkNo("fa_why_own");
        if (!why.trim())
            return mkNo("so_why_reason");
        if (d === "scrap") {
            const w = this.stock.askWriteOff({ sku: n.sku, wh: n.wh, qty: n.qty, reason: "damaged", lot: n.lot, day: this.today() }, who);
            if (!w.ok)
                return mkNo(w.why ?? "st_why_qty");
            n.writeOff = w.id;
        }
        else if (d === "rework")
            this.inspections.push({ id: this.no("QC"), order: n.order, sku: n.sku, wh: n.wh, lot: n.lot, qty: n.qty, state: "waiting", readings: [], failed: 0, by: "", day: "" });
        else {
            this.stock.freeLot(n.sku, n.wh, n.lot);
            n.settled = true;
        }
        n.decision = d;
        n.why = why.trim();
        n.decidedBy = who;
        this.note(who, `decided_${d}`, id);
        return { ok: true, id };
    }
    /** Time spent putting failed units right; it goes straight to production variances. */
    reworkTime(id, centre, hours, by) {
        const n = this.ncr(id), c = this.centre(centre), o = n ? this.order(n.order) : undefined;
        if (!n || n.decision !== "rework" || n.settled)
            return mkNo("acl_why_state");
        if (!this.role(by))
            return mkNo("fa_why_role");
        if (!c)
            return mkNo("mk_why_lines");
        if (!mkQty(hours) || hours > 1_000_000)
            return mkNo("so_why_qty");
        const amount = mulDiv(hours, c.rate, 1000), k = `${id}/R${this.log.filter((x) => x.what === "rework_time" && x.ref === id).length + 1}`, why = this.post({ kind: "rework", date: this.today(), ref: k, amount, by });
        if (why)
            return mkNo(why);
        o?.times.push({ n: o.times.length + 1, centre, hours, amount, by, day: this.today(), rework: true });
        this.note(by, "rework_time", id);
        return { ok: true, id: k, value: amount };
    }
    approveScrap(id, who) {
        const n = this.ncr(id);
        if (!n || n.decision !== "scrap" || n.settled)
            return mkNo("acl_why_state");
        if (who === n.decidedBy)
            return mkNo("acl_why_own");
        if (!this.may(who, MAKING.quality.decide))
            return mkNo("so_why_role");
        const r = this.stock.approveWriteOff(n.writeOff, who);
        if (!r.ok)
            return mkNo(r.why ?? "acl_why_state");
        if (this.books && r.value) {
            const p = this.books.writeOff({ date: this.today(), ref: n.writeOff, amount: -r.value, by: n.decidedBy, approvedBy: who });
            if (!p.ok)
                return mkNo(p.why ?? "acl_why_state");
        }
        n.settled = true;
        this.stock.freeLot(n.sku, n.wh, n.lot);
        this.note(who, "scrapped", id);
        return { ok: true, id, value: r.value ?? 0 };
    }
    setAction(id, o, by) {
        const n = this.ncr(id);
        if (!n || n.state === "closed" || n.action?.doneBy)
            return mkNo("acl_why_state");
        if (!this.may(by, MAKING.quality.decide))
            return mkNo("so_why_role");
        if (!o.what.trim() || !this.role(o.owner))
            return mkNo("mk_why_action");
        if (!mkDay(o.due))
            return mkNo("fa_why_date");
        n.action = { what: o.what.trim(), owner: o.owner, due: o.due, doneBy: "", checkedBy: "" };
        this.note(by, "action", id);
        return { ok: true, id };
    }
    actionDone(id, by) {
        const a = this.ncr(id)?.action;
        if (!a || a.doneBy)
            return mkNo("acl_why_state");
        if (by !== a.owner)
            return mkNo("fa_why_role");
        a.doneBy = by;
        this.note(by, "action_done", id);
        return { ok: true, id };
    }
    /** Closes a nonconformance: its units are settled and its corrective action is done and now checked by someone else. */
    closeNcr(id, who) {
        const n = this.ncr(id);
        if (!n || n.state === "closed")
            return mkNo("acl_why_state");
        if (!this.may(who, MAKING.quality.decide))
            return mkNo("so_why_role");
        if (!n.settled)
            return mkNo("mk_why_not_settled");
        if (!n.action?.doneBy)
            return mkNo("mk_why_not_settled");
        if (who === n.action.doneBy)
            return mkNo("acl_why_own");
        n.action.checkedBy = who;
        n.state = "closed";
        this.note(who, "ncr_closed", id);
        return { ok: true, id };
    }
    /** The parts' lots that went into a product's lot (one level), to trace a fault back. */
    madeFrom(lot) {
        const n = this.ncrs.find((x) => x.lot === lot), o = this.orders.find((x) => x.outputs.some((y) => y.lot === lot)) ?? (n ? this.order(n.order) : undefined);
        return o ? o.issues.map((i) => ({ sku: i.sku, qty: i.qty, lots: (this.stock.moves.find((m) => m.ref === `${o.no}/M${i.n}`)?.picks ?? []).map((p) => p.lot || p.serial).filter(Boolean) })) : [];
    }
}
