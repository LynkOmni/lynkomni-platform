import { HR } from "./hr.generated.js";
export function mwView(w, pay, person, employer) {
    const day = w.today(), at = w.placed(person, day), e = w.person(person), pol = w.policyFor(person, day);
    if (!at || !e)
        return null;
    const shift = (s) => ({ id: s.id, day: s.day, start: s.start, end: s.end, rest: s.breakMinutes }), F = Object.freeze;
    const name = (id) => (id ? w.person(id)?.name ?? "" : ""), soon = (list) => list.filter((s) => s.day >= day).sort((a, b) => (a.day === b.day ? a.start - b.start : a.day < b.day ? -1 : 1));
    const offered = (id) => { const x = pay.swaps.find((s) => s.shift === id && (s.state === "asked" || s.state === "accepted")); return x ? name(x.to) : ""; };
    return F({
        employer, job: w.position(at.position)?.title ?? "", unit: w.unit(at.unit)?.name ?? "", manager: name(at.manager), week: F([...(pol?.week ?? [])]), holidays: F([...(pol?.holidays ?? [])]),
        leave: F(Object.entries(pol?.kinds ?? {}).map(([kind, r]) => { const b = w.balance(person, kind, day); return F({ kind, left: r.perYear === null ? null : b.available, taken: b.taken, asked: b.asked }); })),
        requests: F(w.leave.filter((q) => q.person === person && q.to >= day).map((q) => F({ id: q.id, kind: q.kind, from: q.from, to: q.to, half: q.half, state: q.state, reason: q.reason }))),
        shifts: F(soon(pay.shifts.filter((s) => s.person === person)).map((s) => F({ ...shift(s), offered: offered(s.id) }))),
        open: F(soon(pay.openShifts.filter((s) => s.state === "open" || (s.state === "claimed" && s.claimant === person))).map((s) => F({ ...shift(s), mine: s.claimant === person }))),
        offers: F(pay.swaps.filter((x) => x.to === person && x.state === "asked").flatMap((x) => { const s = pay.shifts.find((y) => y.id === x.shift); return s && s.day >= day ? [F({ ...shift(s), swap: x.id, from: name(x.from) })] : []; })),
        colleagues: F([...w.placedOn(day).values()].filter((p) => p.id !== person && p.unit === at.unit && !p.away).map((p) => F({ id: p.id, name: p.name }))),
        steps: F(HR.checklists.joining.map((s) => F({ step: s.id, done: e.joining.includes(s.id) }))),
        courses: F(w.gaps(person).filter((g) => g.person === person).map((g) => F({ name: w.courses.find((c) => c.id === g.course)?.name ?? "", lapsed: g.lapsed }))),
    });
}
