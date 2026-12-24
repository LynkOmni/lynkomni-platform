/** LynkCheck's one check engine on a device (CHECK UPDATE, master blueprint section 117): the TypeScript port of
 *  core/checks.py on catalog/checks.v1.json. Every service asks here what its own outcome means: passed, not_passed or
 *  please_check, or waiting. "Please check" never acts by itself and is never an accusation: a person looks.
 *  The shared cases are contract/vectors/checks.v1.json (python3 tools/checks_vectors.py after a change). */
import { CHECKS_REG } from "./checks.generated.js";

export type CheckResult = "passed" | "not_passed" | "please_check" | "waiting";
export interface CheckOutcome { kind: string; service: string; result: CheckResult; native: string; acts_alone: boolean; person_decides: boolean; billed: boolean; record: string }
interface CheckKind { id: string; service: string; group: string; how: string; consent: string; record: string; offline: string; native: Record<string, string>; billed: string }

const CK_KINDS = new Map<string, CheckKind>((CHECKS_REG.kinds as readonly unknown[] as CheckKind[]).map((k) => [k.id, k]));

/** The registered check kind; a service never checks outside the register. */
export function checkKind(kindId: string): CheckKind {
  const k = CK_KINDS.get(kindId);
  if (!k) throw new Error(`unknown check kind ${kindId}: add it to catalog/checks.v1.json first`);
  return k;
}

/** passed, not_passed, please_check or waiting, for the service's own outcome word. */
export function checkResult(kindId: string, native: string): CheckResult {
  const k = checkKind(kindId), r = k.native[native];
  if (r === undefined) throw new Error(`${kindId}: unknown outcome ${native}`);
  return r as CheckResult;
}

/** May the next step start by itself on this result? Never on please_check or while waiting. */
export const checkActsAlone = (res: CheckResult): boolean => Boolean((CHECKS_REG.acts_alone as Record<string, boolean>)[res]);

/** Does this check count against LynkCheck's own plan? Never when it is inside another service's own plan or always free. */
export const checkBilled = (kindId: string): boolean => !["inside_own_plan", "always_free"].includes(checkKind(kindId).billed);

/** What a service gets back when it asks. */
export function checkOutcome(kindId: string, native: string): CheckOutcome {
  const k = checkKind(kindId), result = checkResult(kindId, native);
  return { kind: kindId, service: k.service, result, native, acts_alone: checkActsAlone(result), person_decides: result === "please_check", billed: checkBilled(kindId), record: k.record };
}

/** Every built check kind of one service. */
export const checksOf = (service: string): string[] => [...CK_KINDS.values()].filter((k) => k.service === service).map((k) => k.id);
