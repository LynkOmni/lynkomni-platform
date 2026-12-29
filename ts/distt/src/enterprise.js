/** The large-organisation set and the Move in tool (OFFICE UPDATE, master blueprint 66.5 and 66.6; section 4 step D4a): the
 *  TypeScript port of core/enterprise.py, checked against contract/vectors/enterprise.v1.json. The register travels in
 *  ts/src/enterprise.generated.ts (python3 tools/enterprise_vectors.py). These rules only ever make LynkOmni do less. */
import { allocate } from "./books.js";
const ACCOUNT_TYPES = ["asset", "liability", "equity", "income", "expense"];
export function flowSteps(E, flow, amount, department = null) {
    if (flow.length > E.approval_flows.max_steps)
        throw new Error("too many steps");
    return flow.filter((s) => amount >= (s.from_minor ?? 0) && (s.department == null || s.department === department));
}
export function flowMayApprove(steps, approvals, preparer, who, role, mainAway = false) {
    const n = approvals.length;
    if (n >= steps.length)
        return { ok: false, why: "no_step_left" };
    if (who === preparer)
        return { ok: false, why: "preparer" };
    if (approvals.some((a) => a.who === who))
        return { ok: false, why: "already_approved" };
    const step = steps[n];
    if (role === step.role)
        return { ok: true, why: "step" };
    if (mainAway && step.stand_in && role === step.stand_in)
        return { ok: true, why: "stand_in" };
    return { ok: false, why: "wrong_role" };
}
// ---- own roles ---------------------------------------------------------------------------------------------------------------
export function roleProblems(E, perms, keptApart = true) {
    const owner = E.roles.base["owner"];
    const out = [];
    for (const area of Object.keys(perms).sort()) {
        if (!E.areas.includes(area)) {
            out.push({ area, problem: "unknown_area" });
            continue;
        }
        for (const p of perms[area])
            if (!(owner[area] ?? []).includes(p))
                out.push({ area, problem: "more_than_owner", permission: p });
        if (keptApart)
            for (const [a, b] of E.roles.kept_apart)
                if (perms[area].includes(a) && perms[area].includes(b))
                    out.push({ area, problem: "kept_apart", permission: `${a}+${b}` });
    }
    return out;
}
export const can = (perms, area, permission) => (perms[area] ?? []).includes(permission);
// ---- charges, holds, keeping, region -----------------------------------------------------------------------------------------
export function splitCharges(total, shares) {
    const keys = Object.keys(shares).sort();
    if (keys.reduce((s, k) => s + shares[k], 0) !== 10000)
        throw new Error("shares must add up to 10000");
    const parts = allocate(total, keys.map((k) => shares[k]));
    const out = {};
    keys.forEach((k, i) => { out[k] = parts[i]; });
    return out;
}
export const mayChange = (held) => !held;
export const mayDelete = (ageDays, policyDays, lawDays, held = false) => !held && ageDays >= Math.max(policyDays ?? 0, lawDays ?? 0);
export const dataRegion = (choice, pack) => pack?.office?.crm?.data_region || choice;
export const suspendedBy = (E, removedMinute) => removedMinute + E.directory.suspend_within_minutes;
// ---- Move in -----------------------------------------------------------------------------------------------------------------
const THOUSANDS = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/;
export function parseAmount(text, decimals) {
    let t = String(text ?? "").trim().replace(/[  _]/g, "");
    if (!t)
        return null;
    if (THOUSANDS.test(t))
        t = t.replace(/,/g, "");
    else if (t.includes(",") && !t.includes(".") && t.split(",").length === 2)
        t = t.replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(t))
        return null;
    const neg = t.startsWith("-");
    const body = t.replace(/^-/, ""), dot = body.indexOf(".");
    const whole = dot < 0 ? body : body.slice(0, dot), frac = dot < 0 ? "" : body.slice(dot + 1);
    if (frac.length > decimals)
        return null;
    const v = BigInt(whole) * 10n ** BigInt(decimals) + BigInt((frac + "0".repeat(decimals)).slice(0, decimals) || "0");
    const n = Number(neg ? -v : v);
    return n === 0 ? 0 : n;
}
const realDate = (y, m, d) => {
    if (m < 1 || m > 12 || d < 1 || y < 1)
        return null;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d)
        return null;
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};
export function parseDate(text, fmt = "iso") {
    const t = String(text ?? "").trim();
    if (fmt === "iso") {
        const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
        return m ? realDate(+m[1], +m[2], +m[3]) : null;
    }
    const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(t);
    if (!m)
        return null;
    const a = +m[1], b = +m[2], y = +m[3];
    return fmt === "day_first" ? realDate(y, b, a) : realDate(y, a, b);
}
export function moveInCheck(E, kind, header, rows, decimals = 2, dateFormat = "iso", known = null, accounts = null) {
    const spec = E.move_in.kinds[kind];
    const errors = [];
    let totals = {};
    const seen = new Set();
    const missing = spec.required.filter((c) => !header.includes(c));
    for (const c of missing)
        errors.push({ row: 0, column: c, issue: "missing_column" });
    if (missing.length)
        return { ok: false, count: rows.length, errors, totals };
    if (rows.length > E.move_in.max_rows)
        return { ok: false, count: rows.length, errors: [{ row: 0, column: "", issue: "too_many_rows" }], totals };
    const idx = new Map(header.map((c, i) => [c, i]));
    const get = (r, c) => { const i = idx.get(c); return i !== undefined && i < r.length ? String(r[i] ?? "") : ""; };
    let debit = 0, credit = 0, amount = 0;
    const refCol = "ref" in spec ? spec.ref : { chart: "code", customers: "ref", suppliers: "ref", open_invoices: "number", open_bills: "ref", voters: "ref" }[kind];
    const journals = new Map();
    rows.forEach((r, i) => {
        const n = i + 1;
        for (const c of spec.required)
            if (get(r, c).trim() === "")
                errors.push({ row: n, column: c, issue: "required_empty" });
        if (refCol) {
            const ref = get(r, refCol).trim();
            if (ref && seen.has(ref))
                errors.push({ row: n, column: refCol, issue: "duplicate_ref" });
            seen.add(ref);
        }
        if (kind === "voters" && get(r, "weight").trim() && !/^[1-9][0-9]{0,8}$/.test(get(r, "weight").trim()))
            errors.push({ row: n, column: "weight", issue: "bad_weight" });
        for (const [c, t] of Object.entries(spec.types ?? {})) { // every service's files (67.15)
            const v = get(r, c).trim();
            if (!v)
                continue;
            if (t === "amount") {
                const a = parseAmount(v, decimals);
                if (a === null || a < 0)
                    errors.push({ row: n, column: c, issue: "bad_amount" });
            }
            else if (t === "signed_amount") {
                if (!parseAmount(v, decimals))
                    errors.push({ row: n, column: c, issue: "bad_amount" });
            } // money in or out: never zero
            else if (t === "whole" && !/^[0-9]{1,12}$/.test(v))
                errors.push({ row: n, column: c, issue: "bad_number" });
            else if (t === "date" && parseDate(v, dateFormat) === null)
                errors.push({ row: n, column: c, issue: "bad_date" });
        }
        for (const [c, k] of Object.entries(spec.known ?? {})) {
            const v = get(r, c).trim();
            if (v && known !== null && k in known && !(known[k] ?? []).includes(v))
                errors.push({ row: n, column: c, issue: "unknown_ref" });
        }
        if (kind === "chart" && get(r, "type").trim() && !ACCOUNT_TYPES.includes(get(r, "type")))
            errors.push({ row: n, column: "type", issue: "unknown_type" });
        if (kind === "opening_balances" || kind === "journal_lines") {
            const acct = get(r, "account").trim();
            if (acct && accounts !== null && !accounts.includes(acct))
                errors.push({ row: n, column: "account", issue: "unknown_account" });
            const d = get(r, "debit").trim() ? parseAmount(get(r, "debit"), decimals) : 0;
            const c = get(r, "credit").trim() ? parseAmount(get(r, "credit"), decimals) : 0;
            if (d === null || c === null || d < 0 || c < 0)
                errors.push({ row: n, column: d === null || (d ?? 0) < 0 ? "debit" : "credit", issue: "bad_amount" });
            else if (Boolean(d) === Boolean(c))
                errors.push({ row: n, column: "debit", issue: "one_side_only" });
            else {
                debit += d;
                credit += c;
                if (kind === "journal_lines") {
                    const k = get(r, "journal").trim(), j = journals.get(k) ?? [n, 0];
                    j[1] += d - c;
                    journals.set(k, j);
                } // each journal balances on its own
            }
        }
        for (const c of ["issued_on", "due_on", "received_on"])
            if (idx.has(c) && get(r, c).trim() && parseDate(get(r, c), dateFormat) === null)
                errors.push({ row: n, column: c, issue: "bad_date" });
        if (kind === "open_invoices" || kind === "open_bills") {
            const a = parseAmount(get(r, "amount"), decimals);
            if (a === null || a <= 0) {
                if (get(r, "amount").trim())
                    errors.push({ row: n, column: "amount", issue: "bad_amount" });
            }
            else
                amount += a;
            const [whoCol, whoKind] = kind === "open_invoices" ? ["customer_ref", "customers"] : ["supplier_ref", "suppliers"];
            const who = get(r, whoCol).trim();
            if (who && known !== null && !(known[whoKind] ?? []).includes(who))
                errors.push({ row: n, column: whoCol, issue: "unknown_ref" });
        }
    });
    if (kind === "opening_balances") {
        totals = { debit, credit };
        if (debit !== credit)
            errors.push({ row: 0, column: "", issue: "not_balanced" });
    }
    if (kind === "open_invoices" || kind === "open_bills")
        totals = { amount };
    if (kind === "journal_lines") {
        totals = { debit, credit, journals: journals.size };
        for (const [row, diff] of journals.values())
            if (diff)
                errors.push({ row, column: "journal", issue: "not_balanced" });
    }
    return { ok: !errors.length, count: rows.length, errors, totals };
}
