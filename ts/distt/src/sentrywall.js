/** The monitoring wall of LynkSentry (section 7B; LOCATION UPDATE, master blueprint section 91; rules in catalog/protection.v1.json
 *  wall). It turns the open incidents of ts/src/sentrylive.ts into what a room full of people may see: what happened to which thing
 *  and whether someone has it. A call for help shows only that the control room is needed. Nobody acts from it. */
import { GUARDING } from "./guarding.generated.js";
const WL = GUARDING.wall;
/** Waiting before taken, urgent before warning, the oldest first; what does not fit is counted, never dropped in silence.
 *  `room`: how many rows this screen holds; nobody can scroll a wall. */
export function wlView(incidents, room = WL.rows_max) {
    const fit = Math.max(1, Math.min(room, WL.rows_max));
    const all = incidents.filter((i) => !i.closed).map((i) => {
        const hide = WL.private.includes(i.kind) || i.alarms.some((a) => WL.private.includes(a.alarm));
        return { key: i.id, kind: hide ? "urgent" : i.kind, about: hide ? null : i.about, level: i.level, since: i.opened, has: i.has !== null };
    });
    const rank = (r) => (r.has ? 2 : 0) + (r.level === "urgent" ? 0 : 1);
    all.sort((a, b) => rank(a) - rank(b) || a.since - b.since || (a.key < b.key ? -1 : 1));
    return { rows: all.slice(0, fit), more: Math.max(0, all.length - fit), waiting: all.filter((r) => !r.has).length, taken: all.filter((r) => r.has).length };
}
/** No news for longer than a minute: the wall must say so. */
export const wlStale = (last, now) => now - last > WL.stale_s;
/** When the wall sounds: an urgent alarm nobody has, when it comes and again every two minutes until someone has it. */
export class WlBell {
    rang = new Map();
    due(incidents, now) {
        let ring = false;
        const open = incidents.filter((i) => !i.closed && i.has === null && i.level === "urgent");
        for (const id of [...this.rang.keys()])
            if (!open.some((i) => i.id === id))
                this.rang.delete(id);
        for (const i of open) {
            const at = this.rang.get(i.id);
            if (at === undefined || now - at >= WL.repeat_s) {
                this.rang.set(i.id, now);
                ring = true;
            }
        }
        return ring;
    }
}
