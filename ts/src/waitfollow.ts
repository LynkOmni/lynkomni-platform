/** What a family, a tenant or somebody who applied waits on in LynkSchool and LynkProperty (section 9B, blueprint 72.9), said as the state of
 *  its tracker (catalog/tracking.v1.json: school_application, school_fee, report_card, rental_application, deposit_return). It only reads the
 *  two engines and decides nothing; services/follow_records.py writes the state in the cloud. References and a state only: never a name, a
 *  reason, a mark, an amount or anybody's words. A state nobody outside may know yet (a draft, a line not approved) is null. */
import type { LetApply, LiveProperty } from "./propertylive.js";
import type { SaChild } from "./schooladmit.js";
import type { LiveFees } from "./schoolfees.js";
import type { ScCard } from "./schoollive.js";

export interface WfMove { kind: "school_application" | "school_fee" | "report_card" | "rental_application" | "rent_agreement" | "deposit_return"; record: string; state: string }

/** A refusal that is looked at again starts a second tracker: an ending is never taken back. */
export function wfApplication(c: SaChild): WfMove {
  const again = c.steps.some((s) => s.what === "again"), state = again && c.steps.at(-1)!.what === "again" ? "received" : { applied: "received", waiting: "waiting", offered: "offered", accepted: "accepted", refused: "refused", declined: "withdrawn", withdrawn: "withdrawn" }[c.state as string] ?? "received";
  return { kind: "school_application", record: again ? `${c.id}:2` : c.id, state };
}
export function wfFee(f: LiveFees, bill: string): WfMove | null {
  const b = f.bills.find((x) => x.id === bill); if (!b) return null; const owed = f.owed(bill);
  return { kind: "school_fee", record: bill, state: owed <= 0 ? "paid" : owed < b.total ? "part_paid" : "due" };
}
/** `read`: a guardian or the grown learner has opened this version. A corrected card is a card of its own. */
export const wfReport = (c: ScCard, read: boolean): WfMove | null => (c.state === "draft" ? null : { kind: "report_card", record: c.id, state: c.state === "replaced" ? "replaced" : read ? "read" : "ready" });
export function wfRental(a: LetApply): WfMove {
  const second = a.second !== null, open = second && !a.second!.by;
  return { kind: "rental_application", record: second ? `${a.id}:2` : a.id, state: open ? "received" : a.state === "open" ? (a.screening?.state === "asked" ? "checking" : "received") : a.state };
}
/** Once the home is empty: asked while a line that was approved waits for the tenant, back once nothing is left to give or to settle. */
export function wfDeposit(p: LiveProperty, lease: string): WfMove | null {
  const d = p.deposits.find((x) => x.lease === lease), l = p.lease(lease); if (!d || !l || p.state(l) !== "ended") return null;
  const open = d.less.filter((x) => !x.settled), state = open.some((x) => x.ok && !x.says) ? "asked" : open.length || p.toGiveBack(lease) > 0 ? "counting" : "back"; return { kind: "deposit_return", record: lease, state };
}
/** The agreement as its tenant follows it: a draft nobody approved is not shown. */
export function wfAgreement(p: LiveProperty, lease: string): WfMove | null {
  const l = p.lease(lease); if (!l || !l.ok) return null; const st = p.state(l);
  return { kind: "rent_agreement", record: lease, state: st === "ended" || st === "running" ? st : p.signedAll(l) ? "signed" : "to_sign" };
}
