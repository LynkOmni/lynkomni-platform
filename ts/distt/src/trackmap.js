/** Kept positions as they go on a map (MAP; the one map frame, ts/src/fleetmap.ts): the way that was heard as solid lines, a time without
 *  positions as a dashed one, never filled in, and the same way to play again. Only positions that were good count.
 *  Used by LynkMotion Sea and Air, LynkGuard and LynkSentry. */
import { LOCATION } from "./location.generated.js";
const tkGood = (kept) => kept.filter((x) => x.state === "ok").sort((a, b) => a.t - b.t);
export const tkAt = (x) => [x.lat, x.lon];
/** The newest good position, or null: a doubtful one is never shown as the place. */
export const tkLast = (kept) => tkGood(kept).at(-1) ?? null;
export function tkWays(kept, gap_s = LOCATION.trips.gap_s) {
    const out = [];
    let run = [], prev = null;
    for (const x of tkGood(kept)) {
        if (prev && x.t - prev.t > gap_s) {
            if (run.length > 1)
                out.push({ pts: run });
            out.push({ pts: [tkAt(prev), tkAt(x)], gap: true });
            run = [];
        }
        run.push(tkAt(x));
        prev = x;
    }
    if (run.length > 1)
        out.push({ pts: run });
    return out;
}
/** A way of fewer than two positions has nothing to play. */
export function tkReplay(kept, gap_s = LOCATION.trips.gap_s) { const g = tkGood(kept); return g.length < 2 ? null : { gap_s, track: g.map((x) => ({ t: x.t, at: tkAt(x), acc_m: x.acc_m, ...(x.speed_mms === undefined || x.speed_mms === null ? {} : { speed_mms: x.speed_mms }) })) }; }
