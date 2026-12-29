/** What LynkOmni's Control Center watches, and which part opens for whom (catalog/control.v1.json; build section 12). The same as
 *  core/control_watch.py, held to contract/vectors/control-watch.v1.json. Whole numbers only; a share is rounded down. */
import { CONTROL } from "./control.generated.js";
const cwBp = (good, total) => Math.floor((good * 10_000) / total);
export const cwMay = (role, part) => CONTROL.parts[part].includes(role);
export function cwJudge(row) {
    const { kind, id, now: n, before: b } = row, few = { kind, id, state: "few", now: null, before: null, drop: 0 };
    if (kind === "revenue") {
        const r = CONTROL.watch.revenue;
        if (Math.min(n.businesses, b.businesses) < r.min_businesses || b.cents <= 0)
            return few;
        const drop = n.cents < b.cents ? cwBp(b.cents - n.cents, b.cents) : 0;
        return { kind, id, state: drop >= r.drop_bp ? "look" : "fine", now: n.cents, before: b.cents, drop };
    }
    const r = CONTROL.watch[kind];
    if (n.all < r.min)
        return few;
    const now = cwBp(n.good, n.all), before = b.all >= r.min ? cwBp(b.good, b.all) : null, drop = before === null ? 0 : Math.max(0, before - now);
    return { kind, id, state: now < r.low_bp || drop >= r.drop_bp ? "look" : "fine", now, before, drop };
}
/** Tells a fall once, and that it is over once. Too few to judge changes nothing. */
export class ControlWatch {
    open = new Set();
    look(rows) {
        const told = [], over = [];
        for (const x of rows.map(cwJudge)) {
            const k = `${x.kind}:${x.id}`;
            if (x.state === "look" && !this.open.has(k)) {
                this.open.add(k);
                told.push(x);
            }
            else if (x.state === "fine" && this.open.delete(k))
                over.push(x);
        }
        return { told, over };
    }
}
/** Totals of the last days by key, only from min up, most first: the two "what people could not find or understand" lists. */
export function cwTotals(days, since, min) {
    const tot = new Map();
    for (const [day, box] of Object.entries(days))
        if (day >= since)
            for (const [k, n] of Object.entries(box))
                tot.set(k, (tot.get(k) ?? 0) + n);
    return [...tot].filter(([, n]) => n >= min).map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
}
