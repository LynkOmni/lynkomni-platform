/** The public scorecard's staff side (build section 6): the support, safety and wrong-answer promises as the scorecard counts them. Only a
 *  number, a due time and kept or not leave these engines: never a person, a text or a case's content. */
import type { ScPromise } from "./scorelive.js";
import type { LiveSafety } from "./safetylive.js";
import type { LiveSupport } from "./supportlive.js";
import { suPromise } from "./supportlive.js";
import type { LiveWrongs } from "./wronglive.js";

/** A person's first answer in the time told before writing. Joined requests count once, under the one that was kept. */
export function scSupport(H: LiveSupport, at: number): ScPromise[] {
  return H.cases.flatMap((c) => { const k = H.clocks(c.id, at)?.reply; if (!k || c.asked === null) return [];
    const due = Math.min(suPromise(c, c.asked).due, c.promise ?? Infinity), end = c.answered ?? c.resolved; return [{ id: c.id, due, kept: end === null ? null : k.state === "met" && end <= due }]; });
}
export const scSafety = (H: LiveSafety): ScPromise[] => H.cases.map((c) => { const seen = c.looked ?? c.decided?.at ?? null; return { id: c.id, due: c.due, kept: seen === null ? null : seen <= c.due }; });
export const scWrong = (H: LiveWrongs): ScPromise[] => H.items.map((x) => ({ id: x.id, due: x.due, kept: x.closed === null ? null : x.closed <= x.due }));
