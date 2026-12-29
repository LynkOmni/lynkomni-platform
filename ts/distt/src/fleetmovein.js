/** Bringing a fleet in from another system (section 7B; catalog/enterprise.v1.json move_in: vehicles, service_plans, vehicle_papers and
 *  vehicle_costs), on LiveMotion. Every file gets a check report first and nothing joins while it shows a mistake; a file joins whole
 *  or not at all. A cost keeps the currency it was paid in. A vehicle's reference in the old system is how the other files name it. */
import { ENTERPRISE } from "./enterprise.generated.js";
import { moveInCheck, parseAmount, parseDate } from "./enterprise.js";
import { MOTION } from "./motion.generated.js";
export const FN_KINDS = ["vehicles", "service_plans", "vehicle_papers", "vehicle_costs"];
const FN_REG = ENTERPRISE, FN_PAPERS = MOTION.documents.kinds.filter((k) => k !== "driver_licence");
export class LiveFleetIn {
    M;
    decimals;
    today;
    /** Old reference to the unit here. */
    refs = new Map();
    /** `decimals`: how many a currency has. `today`: the day there. */
    constructor(M, decimals, today) {
        this.M = M;
        this.decimals = decimals;
        this.today = today;
    }
    /** A row names a vehicle by its old reference, or by its name here. */
    unit(ref) { return this.refs.get(ref) ?? this.M.units.find((u) => u.name.toLowerCase() === ref.toLowerCase())?.id; }
    check(kind, header, rows, format = "iso") {
        const at = (c) => header.indexOf(c), get = (r, c) => (at(c) < 0 ? "" : r[at(c)] ?? "").trim(), errors = [], say = (row, column, issue) => { if (!errors.some((e) => e.row === row && e.column === column))
            errors.push({ row, column, issue }); };
        if (kind === "vehicle_costs" && at("currency") >= 0) { // each currency has its own number of decimals
            const by = new Map();
            rows.forEach((r, i) => { const c = get(r, "currency"); by.set(c, [...(by.get(c) ?? []), i]); });
            if (rows.length > FN_REG.move_in.max_rows)
                say(0, "", "too_many_rows");
            else
                for (const [c, list] of by)
                    for (const e of moveInCheck(FN_REG, kind, header, list.map((i) => rows[i]), /^[A-Z]{3}$/.test(c) ? this.decimals(c) : 2, format).errors)
                        say(e.row ? list[e.row - 1] + 1 : 0, e.column, e.issue);
        }
        else
            for (const e of moveInCheck(FN_REG, kind, header, rows, 0, format).errors)
                say(e.row, e.column, e.issue);
        if (errors.some((e) => e.row === 0))
            return { ok: false, errors };
        const day = (r, c) => parseDate(get(r, c), format), twice = new Set();
        rows.forEach((r, i) => {
            const n = i + 1, u = get(r, "vehicle_ref"), id = u ? this.unit(u) : undefined, once = (key, column) => { if (twice.has(key))
                say(n, column, "duplicate_ref"); twice.add(key); };
            if (kind !== "vehicles" && u && !id)
                say(n, "vehicle_ref", "unknown_ref");
            if (kind === "vehicles") {
                const name = get(r, "name").toLowerCase();
                if (name) {
                    once(name, "name");
                    if (this.M.units.some((x) => x.name.toLowerCase() === name))
                        say(n, "name", "duplicate_ref");
                }
                if (this.refs.has(get(r, "ref")))
                    say(n, "ref", "duplicate_ref");
                if (get(r, "energy") && !(get(r, "energy") in MOTION.fuel.energies))
                    say(n, "energy", "unknown_type");
            }
            else if (kind === "service_plans") {
                if (!Number(get(r, "every_km")) && !Number(get(r, "every_days")))
                    say(n, "every_km", "required_empty"); // a plan needs a distance or a time
                const last = day(r, "last_done_on"), km = get(r, "last_km");
                if (last && last > this.today())
                    say(n, "last_done_on", "bad_date");
                if (id && km && Number(km) * 1000 > this.M.odometer(id))
                    say(n, "last_km", "bad_number");
                once(`${id ?? u}|${get(r, "name").toLowerCase()}`, "name");
                if (this.M.plans.some((p) => p.unit === id && p.name.toLowerCase() === get(r, "name").toLowerCase()))
                    say(n, "name", "duplicate_ref");
            }
            else if (kind === "vehicle_papers") {
                if (get(r, "kind") && !FN_PAPERS.includes(get(r, "kind")))
                    say(n, "kind", "unknown_type");
                const key = `${get(r, "kind")}|${day(r, "ends_on")}`;
                once(`${id ?? u}|${key}`, "ends_on");
                if (this.M.docs.some((d) => d.of === id && `${d.kind}|${d.ends}` === key))
                    say(n, "ends_on", "duplicate_ref");
            }
            else {
                const k = get(r, "kind"), c = get(r, "currency"), ref = get(r, "reference"), paid = day(r, "paid_on");
                if (k && !MOTION.costs.kinds.includes(k))
                    say(n, "kind", "unknown_type");
                if (c && !/^[A-Z]{3}$/.test(c))
                    say(n, "currency", "unknown_type");
                if (paid && paid > this.today())
                    say(n, "paid_on", "bad_date");
                if (get(r, "amount") && parseAmount(get(r, "amount"), /^[A-Z]{3}$/.test(c) ? this.decimals(c) : 2) === 0)
                    say(n, "amount", "bad_amount");
                if (ref) {
                    once(`${id ?? u}|${k}|${ref}`, "reference");
                    if (this.M.costs.some((x) => x.unit === id && x.kind === k && x.ref === ref))
                        say(n, "reference", "duplicate_ref");
                }
            }
        });
        errors.sort((a, b) => a.row - b.row);
        return { ok: !errors.length, errors };
    }
    moveIn(by, kind, header, rows, format = "iso") {
        if (!this.M.people.some((p) => p.id === by && MOTION.roles.manage.includes(p.role)))
            return { ok: false, why: "not_allowed" };
        if (!rows.length)
            return { ok: false, why: "no_rows" };
        const c = this.check(kind, header, rows, format);
        if (!c.ok)
            return { ok: false, why: "report_has_errors", errors: c.errors };
        const get = (r, k) => (header.includes(k) ? r[header.indexOf(k)] ?? "" : "").trim(), M = this.M;
        for (const r of rows) {
            const unit = this.unit(get(r, "vehicle_ref")) ?? "";
            if (kind === "vehicles")
                this.refs.set(get(r, "ref"), M.addUnit({ name: get(r, "name"), kind: "vehicle", energy: (get(r, "energy") || "liquid"), tank: Number(get(r, "tank")) * 1000, reading_m: Number(get(r, "reading_km")) * 1000, by }).id);
            else if (kind === "service_plans") {
                const km = Number(get(r, "every_km")), days = Number(get(r, "every_days")), id = M.addPlan({ unit, name: get(r, "name"), by, ...(km ? { metres: km * 1000 } : {}), ...(days ? { days } : {}) }).id, p = M.plans.find((x) => x.id === id);
                if (get(r, "last_km"))
                    p.last_m = Number(get(r, "last_km")) * 1000;
                if (get(r, "last_done_on"))
                    p.last_day = parseDate(get(r, "last_done_on"), format); // counted on from the old system, not from today
            }
            else if (kind === "vehicle_papers")
                M.addDoc({ of: unit, kind: get(r, "kind"), ends: parseDate(get(r, "ends_on"), format), by });
            else
                M.addCost({ unit, day: parseDate(get(r, "paid_on"), format), kind: get(r, "kind"), amount: parseAmount(get(r, "amount"), this.decimals(get(r, "currency"))), currency: get(r, "currency"), ref: get(r, "reference"), by });
        }
        return { ok: true, n: rows.length };
    }
}
