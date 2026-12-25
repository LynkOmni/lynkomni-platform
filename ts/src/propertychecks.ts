/** LynkCheck's checks for LynkProperty (CHECK UPDATE, blueprint 117; section 9B; rules in catalog/checks.v1.json). They read only what
 *  LynkProperty's own engines answer, and what an outcome means comes from the one check engine (checks.ts). None of them says a name,
 *  a rent or an address, and none of them decides about a person. */
import { checkOutcome } from "./checks.js";
import type { CheckOutcome } from "./checks.js";
import type { LiveUpkeep } from "./propertycare.js";
import type { LivePropertyLinks } from "./propertylinks.js";
import type { LiveProperty } from "./propertylive.js";

/** Whether an agreement somebody shows is real and running, from its code. */
export function pkAgreement(L: LivePropertyLinks, code: string): CheckOutcome & { from?: string; to?: string | null } {
  const a = L.look(code); return { ...checkOutcome("property.agreement", a.answer), ...(a.from ? { from: a.from, to: a.to ?? null } : {}) };
}

/** Moving out beside moving in. Wear alone is the same home; only damage or something missing is for a person to look at. */
export function pkMoveOut(K: LiveUpkeep, lease: string): CheckOutcome & { rooms: string[] } {
  const c = K.compare(lease), look = (c ?? []).filter((x) => !x.wear); return { ...checkOutcome("property.move_out", !c ? "not_done" : look.length ? "differs" : "same"), rooms: [...new Set(look.map((x) => x.room))] };
}

/** What the licensed partner said about somebody who wants to rent. Always for a person to read; null when nothing was asked. */
export function pkApplicant(h: LiveProperty, id: string): CheckOutcome | null {
  const s = h.applied.find((x) => x.id === id)?.screening; return s ? checkOutcome("property.applicant", s.state) : null;
}
