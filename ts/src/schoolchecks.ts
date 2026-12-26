/** LynkCheck's checks for LynkSchool (CHECK UPDATE, blueprint 117; section 9B; rules in catalog/checks.v1.json). They read only what
 *  LynkSchool's care engine answers and never decide by themselves what an outcome means: each answer comes from the one check
 *  engine (checks.ts). They work offline, and none of them says why: a limit a court set is never shown at the gate. */
import { checkOutcome } from "./checks.js";
import type { CheckOutcome } from "./checks.js";
import type { LiveSchoolCare } from "./schoolcare.js";

/** May this person take this learner home. Only yes or no. */
export function skFetchCheck(care: LiveSchoolCare, learner: string, person: string): CheckOutcome {
  return checkOutcome("school.fetch", care.mayCollect(learner, person.trim()) ? "named" : "not_named");
}

/** An emergency roll call. Whoever nobody saw stays "not found" and is for a person to look for; it is never taken as safe. */
export function skRollCheck(care: LiveSchoolCare, roll: string): (CheckOutcome & { left: number }) | null {
  const r = care.rolls.find((x) => x.id === roll); if (!r) return null;
  const left = r.list.filter((x) => !x.found).length;
  return { ...checkOutcome("school.roll_call", !left ? "all_found" : r.ended ? "ended_missing" : "looking"), left };
}

/** A meal at the counter against what a learner must not eat. */
export function skMealCheck(care: LiveSchoolCare, learner: string, sitting: string, foods: readonly string[]): CheckOutcome & { avoid: readonly string[] } {
  const c = care.counter(learner, sitting, foods);
  return { ...checkOutcome("school.meal", c.serve ? "fine" : "must_not_eat"), avoid: c.avoid };
}
