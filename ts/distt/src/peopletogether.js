/** Doing things together in a chat between people (LynkChat for people, CHAT step 2, piece 4): split a bill, send money, order together, share a
 *  parcel, plan a trip or a table. A card and everything done on it travel sealed inside the chat (ts/src/peoplechat.ts); LynkOmni reads neither.
 *  Every device works the same card out by itself, whatever order things arrived in. Money is whole minor units and always adds up exactly; a
 *  payment counts only when the payment partner says so (the door), for the right people, card and currency, and only once.
 *  Rules: catalog/people-chats.v1.json doing. */
import { PEOPLE_CHATS } from "./peoplechats.generated.js";
const TGR = PEOPLE_CHATS.doing;
const togWhole = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= TGR.amount_max;
const ptSumOf = (s) => Object.values(s).reduce((a, b) => a + b, 0);
/** Even parts that add up exactly: what is left over goes one unit each to the first names. */
export function tgrEven(total, people) {
    const who = [...new Set(people)].sort();
    if (!togWhole(total) || !who.length)
        return null;
    const base = Math.floor(total / who.length), left = total - base * who.length;
    return Object.fromEntries(who.map((w, i) => [w, base + (i < left ? 1 : 0)]));
}
/** Is this a card that everybody in the chat can trust to make sense? null when it is. */
export function tgrCardProblem(c, members) {
    if (!TGR.kinds.includes(c.kind))
        return "kind";
    if (typeof c.what !== "string" || !c.what.trim() || c.what.length > TGR.what_chars)
        return "what";
    if (!members.includes(c.by))
        return "people";
    if (c.kind === "split") {
        if (!togWhole(c.total) || !c.total || !/^[A-Z]{3}$/.test(c.currency ?? ""))
            return "amount";
        return tgrSharesProblem(c.total, c.shares ?? {}, members);
    }
    if (c.kind === "money")
        return !togWhole(c.total) || !c.total || !/^[A-Z]{3}$/.test(c.currency ?? "") ? "amount" : !c.ref ? "ref" : !c.to || c.to === c.by || !members.includes(c.to) ? "people" : null;
    if (c.kind === "order")
        return /^[A-Z]{3}$/.test(c.currency ?? "") ? null : "amount";
    if (c.kind === "parcel")
        return c.ref ? null : "ref";
    return c.day === undefined || /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(c.day) ? null : "day";
}
export function tgrSharesProblem(total, shares, members) { const who = Object.keys(shares); return !who.length || who.some((w) => !members.includes(w)) ? "people" : !Object.values(shares).every(togWhole) || ptSumOf(shares) !== total ? "shares" : null; }
/** One card worked out from what was done on it. The same deeds in any order, seen once or twice, give the same answer on every device. */
export function tgrView(card, deeds, members, door) {
    const seen = new Map(deeds.map((d) => [d.id, d])), all = [...seen.values()].sort((a, b) => a.n - b.n || (a.id < b.id ? -1 : 1)), mine = all.filter((d) => d.who === card.by);
    const last = (k, from = mine) => from.filter((d) => d.do === k).at(-1);
    const v = { card, stopped: !!last("stop"), done: false, total: card.total ?? 0, parts: [], state: null, step: "", items: [], late: [], closed: false, ref: card.ref ?? "", fee: 0, yes: [], no: [], silent: [], booked: [], dropped: [] };
    if (card.kind === "split") {
        let shares = card.shares ?? {};
        for (const d of mine)
            if (d.do === "shares" && togWhole(d.total) && Object.values(d.shares).every(togWhole) && ptSumOf(d.shares) === d.total) {
                shares = d.shares;
                v.total = d.total;
            }
        const paid = {}, wait = {}, refs = new Set(), add = (o, w, n) => { o[w] = (o[w] ?? 0) + n; };
        for (const d of all)
            if (d.do === "paid" && !refs.has(d.ref)) {
                const p = door.payment(d.ref);
                if (!p || p.from !== d.who || p.to !== card.by || p.currency !== card.currency || p.card !== card.id)
                    continue;
                refs.add(d.ref);
                if (p.state === "confirmed")
                    add(paid, d.who, p.minor);
                else if (p.state !== "failed")
                    add(wait, d.who, p.minor);
            }
        for (const who of new Set(mine.flatMap((d) => (d.do === "cash" ? [d.from] : [])))) {
            const c = mine.filter((d) => d.do === "cash" && d.from === who).at(-1);
            if (c?.do === "cash" && togWhole(c.minor))
                add(paid, who, c.minor);
        }
        v.parts = [...new Set([...Object.keys(shares), ...Object.keys(paid), ...Object.keys(wait)])].sort().map((who) => { const share = shares[who] ?? 0, p = who === card.by ? share : paid[who] ?? 0, w = wait[who] ?? 0; return { who, share, paid: p, waiting: w, owes: share - p, here: members.includes(who) }; });
        v.done = v.parts.every((p) => p.owes === 0);
    }
    else if (card.kind === "money") {
        const p = door.payment(v.ref);
        v.state = p && p.from === card.by && p.to === card.to && p.minor === card.total && p.currency === card.currency && p.card === card.id ? p.state : null;
        v.done = v.state === "confirmed";
    }
    else if (card.kind === "parcel") {
        const p = door.parcel(v.ref);
        v.state = p?.state ?? null;
        v.step = p?.step ?? "";
    }
    else if (card.kind === "order") {
        const o = last("ordered");
        v.closed = !!o || !!last("close");
        v.fee = o && togWhole(o.fee) ? o.fee : 0;
        v.ref = o?.ref ?? "";
        v.state = o ? door.order(o.ref)?.state ?? null : null;
        const only = last("close")?.items, pick = (in_) => { const m = new Map(); for (const d of all)
            if (d.do === "item" && !tgrItemProblem(d.item) && (!in_ || !only || only.includes(d.id)))
                m.set(`${d.who}|${d.item.id}`, { ...d.item, who: d.who, deed: d.id }); return [...m.values()].filter((i) => i.count && (in_ || !only.includes(i.deed))).sort((a, b) => (a.who + a.id < b.who + b.id ? -1 : 1)); };
        v.items = pick(true);
        v.late = only ? pick(false) : [];
        v.total = v.items.reduce((n, i) => n + i.each * i.count, 0) + v.fee;
        v.done = v.state === "confirmed";
    }
    else {
        const b = last("booked"), said = new Map();
        for (const d of all)
            if (d.do === "answer")
                said.set(d.who, d.yes);
        if (!said.has(card.by))
            said.set(card.by, true);
        v.yes = members.filter((m) => said.get(m) === true).sort();
        v.no = members.filter((m) => said.get(m) === false).sort();
        v.silent = members.filter((m) => !said.has(m)).sort();
        if (b) {
            v.ref = b.ref;
            v.total = togWhole(b.total) ? b.total : 0;
            v.booked = [...b.people].sort();
            v.dropped = v.booked.filter((w) => said.get(w) === false || !members.includes(w));
            v.state = door.booking(b.ref)?.state ?? null;
            v.done = v.state === "confirmed";
        }
    }
    return v;
}
/** What may be kept when it arrives: from whom it may come and its form, never its moment, so every device keeps the same. */
export const tgrKeeps = (c, d) => { const own = d.do !== "paid" && d.do !== "item" && d.do !== "answer"; return typeof d.id === "string" && Number.isSafeInteger(d.n) && (!own || d.who === c.by) && JSON.stringify(d).length < 40_000; };
export const tgrItemProblem = (i) => (!i.id || typeof i.name !== "string" || !i.name.trim() || i.name.length > TGR.what_chars || !togWhole(i.each) || !Number.isInteger(i.count) || i.count < 0 || i.count > TGR.count_max ? "item" : null);
/** May this person do this now? null when they may. The same check runs where a deed is made and where it arrives. */
export function tgrMay(v, who, d, members) {
    const c = v.card, owner = who === c.by, fits = { paid: ["split"], cash: ["split"], shares: ["split"], item: ["order"], close: ["order"], ordered: ["order"], answer: ["plan"], booked: ["plan"], stop: ["split", "order", "plan"] };
    if (!fits[d.do]?.includes(c.kind))
        return "kind";
    if (d.do !== "paid" && d.do !== "item" && d.do !== "answer" && !owner)
        return "not_yours";
    if (v.stopped)
        return "closed";
    if (!members.includes(who))
        return "people";
    switch (d.do) {
        case "paid": return owner ? "not_yours" : d.ref ? null : "ref";
        case "cash": return d.from === c.by || !v.parts.some((p) => p.who === d.from) ? "people" : togWhole(d.minor) ? null : "amount";
        case "shares": {
            if (!togWhole(d.total) || !d.total)
                return "amount";
            if (Object.values(d.shares).some((n) => !togWhole(n)) || ptSumOf(d.shares) !== d.total)
                return "shares";
            if (Object.keys(d.shares).some((w) => !members.includes(w) && !v.parts.some((p) => p.who === w)))
                return "people";
            return v.parts.some((p) => p.who !== c.by && (d.shares[p.who] ?? 0) < p.paid + p.waiting) ? "paid" : null;
        }
        case "item": return v.closed ? "closed" : tgrItemProblem(d.item) ?? (d.item.count && v.items.length >= TGR.items_max && !v.items.some((i) => i.who === who && i.id === d.item.id) ? "item" : null);
        case "close": return v.closed ? "closed" : v.items.length && v.items.every((i) => d.items.includes(i.deed)) ? null : "nothing";
        case "ordered": return v.ref ? "closed" : !v.items.length ? "nothing" : !d.ref ? "ref" : togWhole(d.fee) ? null : "amount";
        case "answer": return null;
        case "booked": return !d.ref ? "ref" : !d.people.length || d.people.some((w) => !members.includes(w)) ? "people" : togWhole(d.total) ? null : "amount";
        case "stop": return v.parts.some((p) => p.who !== c.by && (p.paid || p.waiting)) || (v.ref && c.kind !== "split") ? "paid" : null;
    }
}
/** What each person owes for an order made together: their own things, and the delivery fee in even parts among those who ordered. */
export function tgrOrderShares(v) { const own = {}; for (const i of v.items)
    own[i.who] = (own[i.who] ?? 0) + i.each * i.count; const fee = tgrEven(v.fee, Object.keys(own)); if (!fee)
    return null; for (const w of Object.keys(own))
    own[w] += fee[w]; return own; }
/** One key for one payment: pressing twice, or on two phones, is the same payment; only a changed amount makes another one. */
export const tgrPayKey = (card, who, paid, owes) => `${card}:${who}:${paid}:${owes}`;
