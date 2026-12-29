/** LynkQuery on the customer's own website (improvements 39, 42, 44, 53 and 69): how fast pages feel to real visitors, old addresses watched
 *  after a move, listings that disagree with the business's own facts, and the free check an agency offers. The cloud side is
 *  services/query_site.py; both read the same rules (catalog/query.v1.json speed, moved, listings, front_door). */
import { qyCheck, qyFacts, qyFirst, qyHealth } from "./querycheck.js";
import { QUERY_REG } from "./query.generated.js";
export const QY_MOVE_STATES = ["right", "long_way", "for_now", "elsewhere", "still_there", "broken", "closed"];
export function qySpeedLevel(kind, value) { const x = QUERY_REG.speed.kinds[kind]; return value <= x.good ? "good" : value > x.slow ? "slow" : "middle"; }
/** The step that three of four visits stay within; null below the smallest number of visits. */
export function qyWithin(kind, steps) {
    const S = QUERY_REG.speed, n = Object.values(steps).reduce((a, b) => a + b, 0);
    if (n < S.least)
        return null;
    let seen = 0;
    for (const e of S.kinds[kind].steps) {
        seen += steps[e] ?? 0;
        if (seen * 100 >= n * S.share_pct)
            return e;
    }
    return null;
}
/** One page for a visitor who does not know the words of this trade: its health and the few things worth most. */
export function qyFrontCheck(r, most) {
    const p = qyFacts(r), c = qyCheck(p.facts, p.address, p.data), l = qyFirst(c.findings, () => 0);
    return { health: qyHealth([c]), asked: c.asked, found: l.length, first: [...new Set(l.map((x) => x.id))].slice(0, most) };
}
