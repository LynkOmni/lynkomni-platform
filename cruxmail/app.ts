/** What CruxMail is, and what only CruxMail has. The mail itself is done by the engine in mail/, which never looks in here. */
import type { Call } from "../mail/src/api.js";

/** The name people see, and which of the two apps this is: the group's own, without plans, prices or sign-up. */
export const NAME = "CruxMail", KIND = "own" as const;
/** Questions only this app answers. A function goes in here when the plan (mail/plan.v1.json) doesn't name it for the other app: then no copy of it exists there, not its code, not its words, not its help.
 * Today it is empty: every function built so far stands in the plan for both. */
export const ONLY: Record<string, Call> = {};
