/** LynkHR's rules (SIX SERVICES UPDATE, master blueprint 69.3, 69.11 and 69.12; build section 4B): the TypeScript port of
 *  core/hr.py, checked against contract/vectors/hr.v1.json. The register travels in ts/src/hr.generated.ts
 *  (python3 tools/hr_vectors.py). Leave is counted in half days; money is integer minor units; nothing decides about a person. */
const packHr = (p) => p?.office?.hr ?? {};
const MS = 86400000;
/** A date as a whole day number (days since 1970-01-01), the same as core/hr.py day(). */
export const hrDay = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / MS);
export const hrIso = (n) => new Date(n * MS).toISOString().slice(0, 10);
/** a × b × c / d rounded half up, in whole numbers (BigInt, never a float). */
const mulHalfUp = (a, b, c, d) => { const n = BigInt(a) * BigInt(b) * BigInt(c), q = BigInt(d); return Number((2n * n + q) / (2n * q)); };
// ---- records -------------------------------------------------------------------------------------------------------------------
export function hrVisibleFields(H, role, isSelf = false) {
    const out = [...H.fields.always];
    for (const [name, roles] of Object.entries(H.fields.sensitive))
        if (roles.includes(role) || (isSelf && H.fields.self_sees.includes(name)))
            out.push(name);
    return out;
}
export function hrSpecialAllowed(H, kind, pack) {
    if (!H.fields.special.includes(kind))
        return true;
    return (packHr(pack)["special_allowed"] ?? {})[kind] === true;
}
export const onPayroll = (H, kind) => H.on_payroll.includes(kind);
// ---- leave ---------------------------------------------------------------------------------------------------------------------
export function leaveMinimum(kind, pack) {
    const v = (packHr(pack)["leave_half_days"] ?? {})[kind];
    return Number.isInteger(v) ? v : null;
}
export const hasBalance = (H, kind) => !(kind in H.leave.default_half_days) || H.leave.default_half_days[kind] !== null;
export const carryOver = (H, remaining, cap) => Math.max(0, Math.min(remaining, cap ?? H.leave.carry_cap_half_days));
export const leaveBalance = (entitled, taken, carried = 0) => carried + entitled - taken;
export function leaveRequestOk(H, kind, halfDays, balance) {
    if (!H.leave.kinds.includes(kind) || halfDays <= 0)
        return false;
    return !hasBalance(H, kind) ? true : halfDays <= balance;
}
export const hrMayApprove = (asker, approver) => !!approver && asker !== approver;
export function leaveClashes(H, teamSize, awayByDay, days, shareBp) {
    const share = shareBp ?? H.leave.max_away_share_bp;
    return days.filter((d) => ((awayByDay[d] ?? 0) + 1) * 10000 > share * teamSize);
}
export function absenceCounts(records) {
    const out = {};
    for (const r of records)
        out[r.kind] = (out[r.kind] ?? 0) + 1;
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}
// ---- joining and leaving -------------------------------------------------------------------------------------------------------
export function hrChecklist(H, kind, done) {
    const items = H.checklists[kind] ?? [];
    return { done: items.filter((i) => done.includes(i.id)).length, total: items.length, musts_left: items.filter((i) => i.must && !done.includes(i.id)).map((i) => i.id) };
}
export const finalPayReady = (done) => ["notice_recorded", "equipment_back", "access_closed"].every((x) => done.includes(x));
export function probationEnd(H, start, months) {
    const m0 = +start.slice(5, 7) - 1 + (months ?? H.probation_months_default), y = +start.slice(0, 4) + Math.floor(m0 / 12), m = (m0 % 12) + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate(), d = Math.min(+start.slice(8, 10), last);
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
export function expiryStage(H, expiry, today) {
    const left = hrDay(expiry) - hrDay(today);
    if (left < 0)
        return "expired";
    const steps = H.expiry.remind_days_before.filter((s) => left <= s);
    return steps.length ? Math.min(...steps) : null;
}
// ---- reviews and pay -----------------------------------------------------------------------------------------------------------
export function reviewShown(H, kind, answers) {
    if (!H.reviews.kinds.includes(kind))
        return false;
    return H.reviews.anonymous.includes(kind) ? answers >= H.reviews.min_answers : answers > 0;
}
export function payChangeOk(proposer, approver, increaseTotal, budget, secondApprover) {
    if (!hrMayApprove(proposer, approver))
        return false;
    if (increaseTotal <= budget)
        return true;
    return !!secondApprover && secondApprover !== proposer && secondApprover !== approver;
}
export const overtimeMinutes = (H, weekMinutes, pack) => Math.max(0, weekMinutes - (packHr(pack)["overtime_weekly_minutes"] ?? H.pay.overtime.weekly_minutes_threshold));
export const overtimePay = (H, minutes, hourlyMinor, pack) => mulHalfUp(minutes, hourlyMinor, packHr(pack)["overtime_multiplier_bp"] ?? H.pay.overtime.multiplier_bp, 60 * 10000);
export function payrollFigures(H, staff, pack) {
    return staff.filter((s) => onPayroll(H, s.kind)).map((s) => {
        const ot = overtimePay(H, overtimeMinutes(H, s.week_minutes ?? 0, pack), s.hourly_minor ?? 0, pack);
        return { id: s.id, gross: (s.salary ?? 0) + (s.allowances ?? []).reduce((a, b) => a + b, 0) + ot + (s.commission ?? 0), overtime: ot, deductions: s.advance_repaid ?? 0 };
    });
}
export function hrHeadcount(positions, budget) {
    const total = positions.reduce((a, p) => a + p.yearly_cost, 0);
    return { total, over: Math.max(0, total - budget) };
}
// ---- cases ---------------------------------------------------------------------------------------------------------------------
export const hrCaseMaySee = (H, role, named = false) => H.cases.see.includes(role) || (role === "owner" && named);
export const hrCaseDeadline = (H, step, started) => (step in H.cases.days_per_step ? started + H.cases.days_per_step[step] : null);
export function hrCaseNext(H, step) { const i = H.cases.steps.indexOf(step); return i >= 0 && i + 1 < H.cases.steps.length ? H.cases.steps[i + 1] : null; }
// ---- LynkAssist and tiers ------------------------------------------------------------------------------------------------------
export const hrAssistMay = (H, action) => H.assist.may.includes(action) && !H.assist.never.includes(action);
export function hrTierHas(H, tier, feature) {
    const order = ["free", "plus", "pro", "max"], i = order.indexOf(tier);
    return i >= 0 && order.slice(0, i + 1).some((t) => (H.tiers[t] ?? []).includes(feature));
}
