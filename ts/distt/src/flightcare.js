import { tvPrice } from "./flightlive.js";
import { TRAVEL } from "./travel.generated.js";
const KEEP = { all: 2, fee: 1, taxes: 0 }, GAP = TRAVEL.care.gap_min * 60, careNo = (why) => ({ ok: false, why });
const careSame = (o) => o.slices.flatMap((s) => s.legs.map((l) => `${l.airline}${l.number}@${l.dep}`)).join("|");
/** The very same flights cost less today: what changing would really save after everything the first booking keeps, or null. Never fewer bags
 *  and never a weaker right to cancel. */
export function tvCheaper(F, o, now, fee) {
    const c = F.cancelling(o.id);
    if (!c || o.flown.length || now.currency !== o.offer.currency || careSame(now) !== careSame(o.offer) || now.bags < o.offer.bags || KEEP[now.terms.cancel] < KEEP[o.offer.terms.cancel])
        return null;
    const pay = tvPrice(now, o.ages, o.bags, fee).total, saves = c.back - pay;
    return saves > 0 ? { pay, back: c.back, saves } : null;
}
/** The other flights that keep the whole trip whole: the same cities, seats for everyone who travels together, and enough time after the flight
 *  before and before the flight after. The cheapest first, then the one that lands nearest to the first time. */
export function tvRepair(F, o, slice, others) {
    const S = o.offer.slices, cur = S[slice], need = o.ages.filter((a) => a[slice] !== "infant").length, first = cur.legs[0], last = cur.legs.at(-1);
    const before = slice ? F.times(o, slice - 1, S[slice - 1].legs.length - 1).arr : null, after = slice + 1 < S.length ? F.times(o, slice + 1, 0).dep : null;
    const right = others.filter((x) => x.legs.length && x.legs[0].from.code === first.from.code && x.legs.at(-1).to.code === last.to.code);
    if (!right.length)
        return { fits: [], stuck: "none" };
    const room = right.filter((x) => x.seats >= need);
    if (!room.length)
        return { fits: [], stuck: "seats" };
    const a = room.filter((x) => before === null || x.legs[0].dep >= before + GAP);
    if (!a.length)
        return { fits: [], stuck: "before" };
    const b = a.filter((x) => after === null || x.legs.at(-1).arr + GAP <= after);
    if (!b.length)
        return { fits: [], stuck: "after" };
    return { fits: b.sort((x, y) => x.extra - y.extra || Math.abs(x.legs.at(-1).arr - last.arr) - Math.abs(y.legs.at(-1).arr - last.arr) || (x.id < y.id ? -1 : 1)), stuck: "" };
}
/** The airline confirmed the other flight: the trip has it in place of the one that is gone. The rest of the trip does not move. */
export function tvRepaired(F, o, slice, x, at) {
    if (o.state !== "ticketed" || !tvRepair(F, o, slice, [x]).fits.length)
        return careNo("not_now");
    o.offer = { ...o.offer, slices: o.offer.slices.map((s, i) => (i === slice ? { ...s, legs: x.legs } : s)) };
    o.changes = o.changes.filter((c) => c.slice !== slice);
    o.log.push({ t: at, what: "repaired" });
    o.right = F.story(o.id).some((s) => s.now === null);
    return { ok: true, id: o.id };
}
// ---- one booking becomes two
/** Why these travellers cannot leave the booking on their own, or "". */
export function tvMaySplit(o, who) {
    const go = o.people.map((p, i) => (who.includes(p) ? i : -1)).filter((i) => i >= 0), stay = o.people.map((_, i) => i).filter((i) => !go.includes(i)), each = (l, s, k) => l.filter((i) => o.ages[i][s] === k).length;
    if (o.state !== "ticketed" || o.paid.length !== 1)
        return "not_now";
    if (!go.length || !stay.length || go.length !== who.length)
        return "people";
    for (let s = 0; s < o.offer.slices.length; s++)
        for (const l of [go, stay]) {
            if (each(l, s, "infant") > each(l, s, "adult"))
                return "infants";
            if (each(l, s, "child") && !each(l, s, "adult"))
                return "alone_no";
        }
    return "";
}
/** Some travellers leave a shared booking. Everyone keeps their own fare, seat, ticket and bags; the extra bags are named by who has them.
 *  Every cent stays: the two prices and the two payments add up to the first ones. LynkOmni's fee stays where it was. */
export function tvSplit(F, id, who, bags, at) {
    const o = F.get(id), no = o ? tvMaySplit(o, who) : "not_now";
    if (!o || no)
        return careNo(no);
    const go = o.people.map((_, i) => i).filter((i) => who.includes(o.people[i])), stay = o.people.map((_, i) => i).filter((i) => !go.includes(i));
    const own = (l) => o.offer.bags * l.filter((i) => o.ages[i][0] !== "infant").length, more = Math.max(0, o.bags - own([...go, ...stay]));
    if (!Number.isSafeInteger(bags) || bags < 0 || bags > more)
        return careNo("bags");
    const pick = (l, x) => l.map((i) => x[i]), b1 = own(go) + bags, b2 = own(stay) + more - bags, p1 = tvPrice(o.offer, pick(go, o.ages), b1, 0), p2 = tvPrice(o.offer, pick(stay, o.ages), b2, o.price.fee);
    if (p1.total + p2.total !== o.price.total)
        return careNo("not_whole");
    const paid = o.paid[0], nid = `${o.id}-${F.orders.filter((x) => x.id.startsWith(`${o.id}-`)).length + 1}`;
    F.orders.push({ ...o, id: nid, people: pick(go, o.people), ages: pick(go, o.ages), bags: b1, price: p1, paid: [{ ...paid, amount: p1.total }], tickets: o.tickets.filter((t) => who.includes(t.who)), parts: [], back: [], owed: null, changes: [...o.changes], flown: [...o.flown], log: [...o.log, { t: at, what: `split_from:${o.id}` }] });
    Object.assign(o, { people: pick(stay, o.people), ages: pick(stay, o.ages), bags: b2, price: p2, paid: [{ ...paid, amount: p2.total }], tickets: o.tickets.filter((t) => !who.includes(t.who)) });
    o.log.push({ t: at, what: "split" });
    return { ok: true, id: nid };
}
/** Other dates for a whole booking: the difference in fare when it is dearer, and the airline's change fee for each person. A cheaper fare gives
 *  nothing back unless the airline says so. */
export function tvNewDate(o, now) {
    const T = o.offer.terms;
    if (o.state !== "ticketed" || o.flown.length || T.change === "no" || now.currency !== o.offer.currency)
        return null;
    const fare = Math.max(0, tvPrice(now, o.ages, o.bags, 0).fare - o.price.fare), fee = T.change === "fee" ? T.change_fee * o.people.length : 0;
    return { fare, fee, ask: fare + fee };
}
/** Asks each airline of the trip, flight by flight. */
export const tvAskHelp = (o, who, kind) => o.offer.slices.flatMap((s, slice) => s.legs.map((l, leg) => ({ who, kind, slice, leg, state: "sent", airline: l.airline })));
/** One airline's own answer for one flight. The first answer stays until that airline sends another one. */
export function tvHelpAnswer(h, slice, leg, ok) { return h.map((x) => (x.slice === slice && x.leg === leg ? { ...x, state: ok ? "confirmed" : "failed" } : x)); }
/** Confirmed only when every flight is; a refusal is never hidden behind the others. `person`: someone at LynkSupport takes it up, because an
 *  airline said no or two days before leaving a flight has no answer. */
export function tvHelpState(F, o, h, now) {
    const open = h.filter((x) => x.state !== "confirmed" && !o.flown.includes(x.slice)), no = open.some((x) => x.state === "failed");
    return { state: no ? "failed" : open.length ? "sent" : "confirmed", open, person: open.some((x) => x.state === "failed" || (F.times(o, x.slice, x.leg).dep ?? 0) - now <= TRAVEL.help.person_from_s) };
}
