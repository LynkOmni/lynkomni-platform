/** LynkCheck's checks for LynkMotion and LynkTrace (CHECK UPDATE, blueprint 117; section 7B; rules in catalog/checks.v1.json).
 *  They read only what the two products publish and never decide by themselves what an outcome means: each answer comes from the
 *  one check engine (checks.ts). They work offline. A Please check is for a person; it stops nothing and accuses nobody. */
import { checkOutcome } from "./checks.js";
import { MOTION } from "./motion.generated.js";
const mcDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);
/** One paper of a vehicle or a person, by the newest one kept. It counts on its last day. */
export function mcPaper(m, of, kind) {
    const ends = m.docs.filter((d) => d.of === of && d.kind === kind).map((d) => d.ends).sort().at(-1) ?? null, today = mcDay(m.now());
    const left = ends === null ? null : Math.round((Date.parse(ends) - Date.parse(today)) / 86_400_000);
    const native = left === null ? "missing" : left < 0 ? "ended" : left <= Math.max(...MOTION.documents.remind_days) ? "ends_soon" : "ok";
    return { ...checkOutcome("motion.paper", native), ends, left_days: left };
}
/** The look round before a trip: today's newest one, and any unsafe fault still open from before. */
export function mcWalkRound(m, unit) {
    const unsafe = m.blocks(unit, "").unsafe, today = m.checks.filter((c) => c.unit === unit && mcDay(c.t) === mcDay(m.now())).at(-1);
    return { ...checkOutcome("motion.walk_round", unsafe.length ? "unsafe" : !today ? "not_done" : today.faults.some((f) => !f.cleared_by) ? "minor" : "clean"), unsafe };
}
export const MC_NEEDS = { driver: ["driver_licence"], vehicle: ["insurance", "registration"], walk_round: true };
/** May this driver start with this vehicle. Not passed names every reason at once; `person` is the identity check and `register` the
 *  vehicle ownership check when the business uses them, already answered by the engine. */
export function mcStartWork(m, driver, unit, needs = MC_NEEDS, given = {}) {
    const all = [
        ...(given.person ? [{ what: "person", paper: null, check: given.person }] : []),
        ...needs.driver.map((paper) => ({ what: "driver_paper", paper, check: mcPaper(m, driver, paper) })),
        ...needs.vehicle.map((paper) => ({ what: "vehicle_paper", paper, check: mcPaper(m, unit, paper) })),
        ...(needs.walk_round ? [{ what: "walk_round", paper: null, check: mcWalkRound(m, unit) }] : []),
        ...(given.register ? [{ what: "register", paper: null, check: given.register }] : []),
    ];
    const any = (r) => all.some((x) => x.check.result === r);
    return { ...checkOutcome("motion.start_work", any("not_passed") ? "blocked" : any("please_check") ? "look" : any("waiting") ? "waiting" : "ready"), reasons: all.filter((x) => x.check.result !== "passed"), soon: all.filter((x) => x.check.native === "ends_soon") };
}
/** One hand-over as LynkTrace answered it: refused for its missing proof, kept with a gap, or sealed. Null when it was refused for
 *  another reason (a wrong time, no such piece): then no hand-over happened, so there is nothing to check. */
export function mcHandOver(r) {
    return r.ok ? checkOutcome("trace.hand_over", r.gap ? "gap" : "sealed") : r.why === "proof_missing" ? checkOutcome("trace.hand_over", "no_proof") : null;
}
/** The whole chain of a shipment, for a buyer, an insurer or a court: `at` is the first hand-over to look at, counted from 1. */
export function mcCustody(t, shipment) {
    const n = t.get(shipment)?.hands.length ?? 0, c = t.chain(shipment);
    return { ...checkOutcome("trace.custody", !n ? "none" : !c.whole ? "changed" : c.gaps.length ? "gap" : "whole"), hand_overs: n, at: c.broken_at !== null ? c.broken_at + 1 : c.gaps.length ? c.gaps[0] + 1 : null };
}
