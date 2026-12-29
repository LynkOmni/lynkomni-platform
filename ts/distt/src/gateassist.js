const GA_ORDER = ["emergency", "wrong_charge", "please_check", "drawer_open", "lane_closed", "pass_waiting"], GA_DAY = 86_400;
/** What needs a person at the gates now, the most pressing first. A sign is something to look at, never an accusation. */
export function gaToday(G) {
    const t = G.now(), lane = (id) => G.lane(id)?.name ?? "", site = (id) => G.site(id)?.name ?? "", out = [];
    for (const l of G.lanes) {
        if (l.urgent)
            out.push({ what: "emergency", about: l.name, n: 1, signs: [], source: l.id });
        else if (!G.isOpen(l.id))
            out.push({ what: "lane_closed", about: l.name, n: 1, signs: [], source: l.id });
    }
    for (const d of G.disputes)
        if (d.state === "open")
            out.push({ what: "wrong_charge", about: lane(G.passed.find((p) => p.id === d.passed)?.lane ?? ""), n: Math.floor((t - d.t) / GA_DAY), signs: [], source: d.id });
    const looked = new Map();
    for (const p of G.passed)
        if (p.flags.length && t - p.t < GA_DAY) {
            const x = looked.get(p.lane) ?? { n: 0, signs: new Set(), last: p.id };
            x.n++;
            p.flags.forEach((f) => x.signs.add(f));
            x.last = p.id;
            looked.set(p.lane, x);
        }
    for (const [id, x] of looked)
        out.push({ what: "please_check", about: lane(id), n: x.n, signs: [...x.signs].sort(), source: x.last });
    for (const d of G.drawers)
        if (d.closed === null && t - d.opened >= GA_DAY)
            out.push({ what: "drawer_open", about: site(d.site), n: Math.floor((t - d.opened) / GA_DAY), signs: [], source: d.id });
    for (const s of G.sites) {
        const k = G.passes.filter((p) => p.site === s.id && !p.cancelled && !p.used.length && t >= p.from && t < p.until);
        if (k.length)
            out.push({ what: "pass_waiting", about: s.name, n: k.length, signs: [], source: k[0].id });
    }
    return out.sort((a, b) => GA_ORDER.indexOf(a.what) - GA_ORDER.indexOf(b.what) || b.n - a.n || (a.source < b.source ? -1 : 1));
}
/** The facts for answering a driver who says a charge is wrong. It never says who is right: a person decides, and not the one who charged it. */
export function gaAnswer(G, dispute) {
    const d = G.disputes.find((x) => x.id === dispute), p = d && G.passed.find((x) => x.id === d.passed);
    if (!d || !p || d.state !== "open")
        return null;
    const near = p.who === null ? [] : G.passed.filter((x) => x.id !== p.id && x.who === p.who && x.price > 0 && Math.abs(x.t - p.t) < GA_DAY).map((x) => ({ id: x.id, t: x.t, price: x.price })).sort((a, b) => a.t - b.t);
    return { passage: p.id, lane: G.lane(p.lane)?.name ?? "", t: p.t, opened_by: p.how, price: p.price, paid: p.paid, near, signs: [...p.flags], words: d.text };
}
