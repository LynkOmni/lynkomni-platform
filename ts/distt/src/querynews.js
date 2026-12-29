/** What changed, in one list, and which pages bring people. Every line comes from something LynkQuery really read or counted; a word that
 *  moved less than the business's own limit is not news. */
import { qyParts100 } from "./queryrivals.js";
/** Places are in tenths: a move of three places is 30. The newest first; on one day, what is about the business itself before rivals. */
export function qyWhatChanged(x) {
    const order = ["wrong", "place", "goal", "check", "lost", "rising", "rival"], l = [
        ...x.words.filter((w) => w.now > 0 && w.before > 0 && Math.abs(w.now - w.before) >= x.limit * 10).sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before) || (a.word < b.word ? -1 : 1)).map((w) => ({ kind: "place", day: x.today, word: w.word, from: w.before, to: w.now })),
        ...x.rivals.flatMap((r) => r.changes.map((c) => ({ kind: "rival", day: c.day, rival: r.rival, what: c.what, address: c.address }))), ...(x.check && (x.check.new || x.check.fixed || x.check.back) ? [{ kind: "check", ...x.check }] : []), ...(x.lost?.n ? [{ kind: "lost", ...x.lost }] : []),
        ...x.goals.filter((g) => g.state === "reached" || g.state === "missed").map((g) => ({ kind: "goal", ...g })), ...x.rising.map((r) => ({ kind: "rising", word: r.word, day: r.day })), ...x.wrong.map((w) => ({ kind: "wrong", ...w }))
    ];
    return l.map((n, i) => ({ n, i })).sort((a, b) => (a.n.day === b.n.day ? order.indexOf(a.n.kind) - order.indexOf(b.n.kind) || a.i - b.i : a.n.day < b.n.day ? 1 : -1)).map((y) => y.n);
}
/** Pages by visits, and the website's parts by the first word of the address. Shares add up to exactly the whole. */
export function qyTopPages(visits, most = 10) {
    const l = Object.entries(visits).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), p = qyParts100(l.map((x) => x[1])), by = new Map();
    for (const [path, n] of l) {
        const k = `/${path.split("/")[1] ?? ""}`, x = by.get(k) ?? by.set(k, { visits: 0, pages: 0 }).get(k);
        x.visits += n;
        x.pages++;
    }
    return { pages: l.slice(0, most).map(([path, n], i) => ({ path, visits: n, share_bp: p[i] })), parts: [...by].map(([part, x]) => ({ part, ...x })).sort((a, b) => b.visits - a.visits || (a.part < b.part ? -1 : 1)), all: l.reduce((s, x) => s + x[1], 0) };
}
