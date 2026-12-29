import { GUARDING } from "./guarding.generated.js";
const MA_SOON = 30, MA_ORDER = { unsafe: 0, service_due: 1, paper: 2, service_soon: 3 };
const maDays = (ends, today) => Math.round((Date.parse(ends) - Date.parse(today)) / 86_400_000);
const maSort = (f) => f.sort((a, b) => Number((a.days ?? 0) >= 0 && a.what === "paper") - Number((b.days ?? 0) >= 0 && b.what === "paper") || MA_ORDER[a.what] - MA_ORDER[b.what] || (a.days ?? 0) - (b.days ?? 0) || (a.source < b.source ? -1 : 1));
/** Papers that have ended or end within a month; one already renewed is left out. */
function maPapers(list, today, about) {
    const who = (x) => x.of ?? x.person ?? "";
    return list.filter((d) => maDays(d.ends, today) <= MA_SOON && !list.some((n) => who(n) === who(d) && n.kind === d.kind && n.ends > d.ends))
        .flatMap((d) => { const a = about(d); return a === null ? [] : [{ what: "paper", about: a, detail: d.kind, days: maDays(d.ends, today), source: d.id ?? `${who(d)}/${d.kind}` }]; });
}
/** What needs somebody in the fleet, worst first. Only vehicles and things: a driver's own licence is left to the driver and the manager's page. */
export function maLand(M, today) {
    const name = (id) => M.unit(id)?.name ?? "";
    const faults = M.checks.flatMap((c) => c.faults.filter((x) => x.fault === "unsafe" && !x.cleared_by).map((x) => ({ what: "unsafe", about: name(c.unit), detail: x.note, days: null, source: c.id })));
    const service = M.due().filter((d) => d.state !== "ok").map((d) => ({ what: d.state === "due" ? "service_due" : "service_soon", about: name(d.unit), detail: d.name, days: null, source: d.plan }));
    return maSort([...faults, ...service, ...maPapers(M.docs, today, (d) => name(d.of) || null)]);
}
export function maSea(S, today) { return maSort(maPapers(S.certificates, today, (d) => d.person)); }
export function maAir(A, today) {
    const name = (id) => A.craft(id)?.name ?? "";
    const grounded = A.defects.filter((d) => d.grounding && !d.released_by).map((d) => ({ what: "unsafe", about: name(d.craft), detail: d.text, days: null, source: d.id }));
    const due = A.crafts.flatMap((c) => A.due(c.id).filter((d) => d.state !== "ok").map((d) => ({ what: d.state === "due" ? "service_due" : "service_soon", about: c.name, detail: d.name, days: null, source: d.id })));
    return maSort([...grounded, ...due, ...maPapers(A.certificates, today, (d) => d.person)]);
}
/** Why a shipment is late or stuck, and the steps that fit. Null: it is delivered, or nothing speaks for a delay. */
export function maTrace(T, shipment) {
    const v = T.receiverView(shipment), a = T.arrival(shipment), s = T.get(shipment);
    if (!v || !a || !s || v.step === "delivered")
        return null;
    const why = a.reasons.filter((r) => r === "left_late" || r === "running_late" || r === "usual_slower"), p = s.issues.find((i) => i.ended === null) ?? null;
    const missing = T.pieces(shipment).filter((x) => x.missing).map((x) => x.piece);
    return why.length || p || missing.length ? { why, problem: p?.problem ?? null, missing, next: p && p.next === null ? v.choices : [], from: a.from } : null;
}
/** What an alarm asks of the owner, in order. A silent tracker is looked for first; nothing is ever called a theft here. */
export function maGuard(G, unit) {
    const a = G.alarms.filter((x) => x.unit === unit && !x.ended).at(-1), i = G.item(unit);
    if (!a || !i)
        return null;
    return { alarm: a.alarm, source: a.id, steps: i.theft ? ["police_is_yours"] : [a.alarm === "gone_silent" ? "last_place" : "look", "was_you", "mark_stolen"] };
}
/** The facts of a hand-over note: what it is, every kind of alarm once, how many, who has it and the last note written by a person. */
export function maHandOver(S, id) {
    const i = S.incident(id);
    if (!i || i.closed)
        return null;
    return { kind: i.kind, alarms: [...new Set(i.alarms.map((a) => a.alarm))], count: i.alarms.length, has: i.has, last: i.steps.filter((s) => s.what === "note").at(-1)?.text ?? "", opened: i.opened };
}
/** What the figures of a closed incident say: someone took it at once, or the wait to look at. Never who. */
export function maReview(S, id) {
    const r = S.review(id), i = S.incident(id);
    if (!r || !i?.closed || r.told_s === null || r.closed_s === null)
        return null;
    return { quick: r.had_s !== null && r.had_s <= GUARDING.incidents.step_s, told_s: r.told_s, had_s: r.had_s, closed_s: r.closed_s };
}
