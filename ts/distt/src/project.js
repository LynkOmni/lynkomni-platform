/** LynkProj's rules (SIX SERVICES UPDATE, master blueprint 69.4, 69.11 and 69.12; build section 4B): the TypeScript port of
 *  core/project.py, checked against contract/vectors/project.v1.json. The register travels in ts/src/project.generated.ts
 *  (python3 tools/project_vectors.py). Durations are whole days, time whole minutes, money integer minor units. */
const finished = (P, t) => P.finished.includes(t.state ?? "");
// ---- states and waiting --------------------------------------------------------------------------------------------------------
export const taskMoveOk = (P, from, to) => (P.moves[from] ?? []).includes(to);
export function taskBlockers(task, tasks) {
    const by = new Map(tasks.map((t) => [t.id, t]));
    return (task.waits_on ?? []).filter((b) => by.has(b) && by.get(b).state !== "done" && by.get(b).state !== "cancelled");
}
export const taskDoneOk = (P, task, tasks) => taskMoveOk(P, task.state ?? "todo", "done") && taskBlockers(task, tasks).length === 0;
export function waitOk(deps, a, b) {
    if (a === b)
        return false;
    const seen = new Set(), stack = [b];
    while (stack.length) {
        const x = stack.pop();
        if (x === a)
            return false;
        if (seen.has(x))
            continue;
        seen.add(x);
        stack.push(...(deps[x] ?? []));
    }
    return true;
}
export function projectSchedule(tasks) {
    const by = new Map(tasks.map((t) => [t.id, t])), order = [], mark = new Map();
    const visit = (i) => {
        if (mark.get(i) === 2)
            return;
        mark.set(i, 1);
        for (const d of by.get(i).waits_on ?? [])
            if (by.has(d))
                visit(d);
        mark.set(i, 2);
        order.push(i);
    };
    for (const t of tasks)
        visit(t.id);
    const es = {}, ef = {};
    for (const i of order) {
        es[i] = Math.max(0, ...(by.get(i).waits_on ?? []).filter((d) => by.has(d)).map((d) => ef[d]));
        ef[i] = es[i] + (by.get(i).days ?? 0);
    }
    const length = Math.max(0, ...Object.values(ef));
    const after = Object.fromEntries(tasks.map((t) => [t.id, []]));
    for (const t of tasks)
        for (const d of t.waits_on ?? [])
            if (d in after)
                after[d].push(t.id);
    const lf = {};
    for (const i of [...order].reverse()) {
        const n = after[i].map((x) => lf[x] - (by.get(x).days ?? 0));
        lf[i] = n.length ? Math.min(...n) : length;
    }
    return { start: Object.fromEntries(tasks.map((t) => [t.id, es[t.id]])), finish: Object.fromEntries(tasks.map((t) => [t.id, ef[t.id]])), length,
        critical: tasks.filter((t) => lf[t.id] === ef[t.id]).map((t) => t.id) };
}
// ---- late, at risk and My work -------------------------------------------------------------------------------------------------
export const lateTasks = (P, tasks, today) => tasks.filter((t) => !finished(P, t) && t.due != null && t.due < today).map((t) => t.id);
export function atRiskTasks(P, tasks, today) {
    const lateIds = new Set(lateTasks(P, tasks, today)), by = new Map(tasks.map((t) => [t.id, t])), out = [];
    for (const t of tasks) {
        if (finished(P, t) || lateIds.has(t.id) || t.due == null)
            continue;
        for (const b of taskBlockers(t, tasks)) {
            const bt = by.get(b);
            if (lateIds.has(b) || (bt.due != null && bt.due + (t.days ?? 0) > t.due)) {
                out.push(t.id);
                break;
            }
        }
    }
    return out;
}
export function myWork(P, tasks, person, today) {
    const out = Object.fromEntries(P.my_work.buckets.map((b) => [b, []]));
    for (const t of tasks) {
        if (t.owner !== person || finished(P, t))
            continue;
        const d = t.due;
        const b = d == null ? "no_date" : d < today ? "overdue" : d === today ? "today" : d < today + P.my_work.week_days ? "this_week" : "later";
        out[b].push(t.id);
    }
    return out;
}
export function workloadFor(P, planned, leaveHalfDays = {}, weekMinutes = {}) {
    const out = {};
    for (const p of Object.keys(planned).sort()) {
        const can = Math.max(0, (weekMinutes[p] ?? P.workload.default_week_minutes) - 240 * (leaveHalfDays[p] ?? 0));
        out[p] = { planned: planned[p], can, over: Math.max(0, planned[p] - can) };
    }
    return out;
}
// ---- time and money ------------------------------------------------------------------------------------------------------------
export const timeEntryOk = (P, minutes) => Number.isInteger(minutes) && minutes > 0 && minutes <= P.time.max_entry_minutes;
export const timeApproveOk = (logger, approver) => !!approver && logger !== approver;
export function billableTime(entries) {
    const pick = entries.filter((e) => e.approved && e.billable && !e.billed);
    return { ids: pick.map((e) => e.id), minutes: pick.reduce((a, e) => a + e.minutes, 0),
        amount: pick.reduce((a, e) => a + Number((2n * BigInt(e.minutes) * BigInt(e.rate) + 60n) / 120n), 0) };
}
export function projectMoney(budget, costs, invoiced) {
    const spent = costs.reduce((a, b) => a + b, 0);
    return { spent, left: budget - spent, over: Math.max(0, spent - budget), profit: invoiced - spent };
}
export function milestoneVariance(baseline, current) {
    return Object.fromEntries(Object.keys(baseline).sort().filter((k) => k in current).map((k) => [k, current[k] - baseline[k]]));
}
export function sprintStats(items, days) {
    const total = items.reduce((a, i) => a + i.points, 0);
    return { velocity: items.filter((i) => i.done_day != null).reduce((a, i) => a + i.points, 0),
        burndown: Array.from({ length: days }, (_, k) => total - items.filter((i) => i.done_day != null && i.done_day <= k + 1).reduce((a, i) => a + i.points, 0)) };
}
// ---- who sees what -------------------------------------------------------------------------------------------------------------
export const guestSees = (P, part, invitedTo, project) => invitedTo.includes(project) && P.guests.see.includes(part);
export const fieldPlaceOk = (onShift, agreed) => onShift && agreed;
export const pjAssistMay = (P, action) => P.assist.may.includes(action) && !P.assist.never.includes(action);
export function pjTierHas(P, tier, feature) {
    const order = ["free", "plus", "pro", "max"], i = order.indexOf(tier);
    return i >= 0 && order.slice(0, i + 1).some((t) => (P.tiers[t] ?? []).includes(feature));
}
