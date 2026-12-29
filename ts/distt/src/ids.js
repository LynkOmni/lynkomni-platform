/** LynkOmni Universal Identifier Standard: LO + TYPE + '-XXXX-XXXX-XXXX'. Random, Luhn check digit, strings only, never reused. */
import { randomInt } from "node:crypto";
export class Registry {
    types = new Map();
    constructor(json) { for (const t of JSON.parse(json).types)
        this.types.set(t.code, t); }
}
export { luhnDigit, luhnOk, format } from "./idformat.js";
import { luhnDigit, luhnOk, format } from "./idformat.js";
/** Format check only. A well-formed ID proves nothing about existence or access. */
export function parse(reg, id) {
    const m = /^LO([A-Z]{2,4})-(\d{4})-(\d{4})-(\d{4})$/.exec(id ?? "");
    if (!m || !reg.types.has(m[1]))
        throw new Error("not a registered LynkOmni identifier");
    const payload = `${m[2]}${m[3]}${m[4]}`;
    if (!luhnOk(payload))
        throw new Error("check digit does not match");
    return { code: m[1], payload };
}
/** In-memory allocator with the same rules as the SQL schema. Production uses the database constraints. */
export class IdAllocator {
    reg;
    rows = new Map();
    byInternal = new Map();
    constructor(reg) {
        this.reg = reg;
    }
    fresh(code, row) {
        if (!this.reg.types.has(code))
            throw new Error(`type ${code} is not registered`);
        for (let i = 0; i < 50; i++) {
            const p11 = String(randomInt(0, 100_000_000_000)).padStart(11, "0");
            const id = format(code, p11 + luhnDigit(p11));
            if (!this.rows.has(id)) {
                this.rows.set(id, { type: code, ...row });
                return id;
            } // a collision is retried, never reused
        }
        throw new Error("could not allocate an identifier");
    }
    assign(code, internalId) {
        const key = `${code}|${internalId}`, have = this.byInternal.get(key);
        if (have)
            return have;
        const id = this.fresh(code, { internalId, status: "assigned", leasedTo: null });
        this.byInternal.set(key, id);
        return id;
    }
    lease(code, device, n = 50) {
        return Array.from({ length: n }, () => this.fresh(code, { internalId: null, status: "leased", leasedTo: device }));
    }
    claim(id, internalId, device) {
        const r = this.rows.get(id);
        if (!r || r.status !== "leased" || r.leasedTo !== device)
            throw new Error("not leased to this device");
        r.internalId = internalId;
        r.status = "assigned";
        this.byInternal.set(`${r.type}|${internalId}`, id);
    }
    release(device) {
        let n = 0;
        for (const r of this.rows.values())
            if (r.leasedTo === device && r.status === "leased") {
                r.status = "retired";
                n++;
            }
        return n;
    }
    retire(id) { const r = this.rows.get(id); if (r)
        r.status = "retired"; }
    lookup(id) { return this.rows.get(id); }
}
