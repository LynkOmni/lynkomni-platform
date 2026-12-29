/** How long a saved layout stays (locked as LL, owner 26 December 2026; catalog/layouts.v1.json saving): the port of core/saved_layouts.py, held to it by
 *  contract/vectors/layouts.v1.json. A device only shows this; the cloud alone deletes (services/saved_layouts.py). */
import { LAYOUTS } from "./layouts.generated.js";
const PS = LAYOUTS.saving, PS_DAY = 86400;
export const PS_TIERS = ["free", "plus", "pro", "max"];
export function psMonths(t, n) { const d = new Date(t * 1000), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return Date.UTC(y, m, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) / 1000; }
export function psAfter(t, tier) { const k = PS.keep[tier]; return "days" in k ? t + k.days * PS_DAY : psMonths(t, k.months); }
/** What No Deletion costs, in US cents, for all layouts together. */
export const psPrice = (tier, yearly = false) => PS.no_deletion_cents[tier] * (yearly ? PS.year_months : 1);
export const psBooked = (event_end) => psMonths(event_end, PS.booked_free_months);
export function psState(x, org, now) {
    if (x.provider)
        return { state: "provider" };
    if (x.gone) {
        const until = x.gone + PS.restore_days * PS_DAY;
        return now < until ? { state: "deleted", until } : { state: "purged" };
    }
    const why = x.booked && now < psBooked(x.booked) ? "booked" : (x.event_end ?? 0) > now ? "coming" : PS.needed.find((w) => x.needed?.includes(w));
    const guests = psAfter(Math.max(x.last, x.event_end ?? 0, x.booked ?? 0, org.lower ?? 0), org.tier);
    if ((why === "booked" || why === "present") && !x.needed?.some((w) => w === "sale" || w === "organiser" || w === "offline"))
        return { state: "needed", why, guests };
    if (why)
        return { state: "needed", why };
    let start = Math.max(x.last, x.event_end ?? 0, x.booked ? psBooked(x.booked) : 0, org.lower ?? 0);
    if (org.forever)
        return { state: "forever", guests };
    if (org.ended)
        start = Math.max(start, org.ended + PS.grace_days * PS_DAY);
    const week = PS.tell_days[0] * PS_DAY, one = PS.tell_days[1] * PS_DAY, due = psAfter(start, org.tier), told = x.told7, near = now >= due - week, date = near ? Math.max(due, (told ?? now) + week) : due;
    return { state: told && x.told1 && now >= Math.max(date, x.told1 + one) ? "delete" : near ? "soon" : "dated", date, tell: near && !told ? 7 : told && !x.told1 && now >= date - one ? 1 : 0, guests };
}
