/** LynkQuery's automations that read rankings, links and pages (levels and words: catalog/query.v1.json automations, joined to
 *  catalog/automations.v1.json by M). Each returns null when there is nothing to say, so nothing empty is ever sent. A draft waits for a
 *  person; none of these publishes, sends a rejection file, spends or writes to anyone outside the business. */
import { QUERY_REG } from "./query.generated.js";
import { qyCheck, qyFacts, qyFirst } from "./querycheck.js";
import { qyRescue } from "./querylinks.js";
import { qyDrop, qyProve } from "./queryrank.js";
import { qyThree } from "./querycontent.js";
const QY_WAIT_DAYS = 28;
export const QY_AUTO = {
    three_things: (l) => { const r = qyThree(l); return r.length ? r : null; },
    /** Told only when visits fell by a tenth or more, so an ordinary week stays quiet. */
    fall: (rows) => { const before = rows.reduce((s, r) => s + (r.before.counted ?? r.before.clicks), 0), after = rows.reduce((s, r) => s + (r.after.counted ?? r.after.clicks), 0); return before > 0 && after * 100 <= before * (100 - QUERY_REG.drops.clicks_down_pct) ? qyDrop(rows) : null; },
    lost_links: (broken, live) => { const x = broken.filter((b) => b.linking > 0); if (!x.length)
        return null; const r = qyRescue(x, live); return { state: "draft", redirects: r.redirects, ask: r.ask.map((a) => a.from) }; },
    before_publish: (r) => { const p = qyFacts(r), f = qyFirst(qyCheck(p.facts, p.address, p.data).findings, () => 0).filter((x) => x.level !== "low"); return f.length ? f : null; },
    fix_proof: (f, now, changed, same) => (f.state === "live" && f.live_at !== null && now - f.live_at >= QY_WAIT_DAYS * 86_400 ? qyProve(changed, same) : null),
    /** Paid clicks on words where your own page is already first, for a person to look at in LynkAds. */
    free_and_paid: (paid, own) => { const first = new Set(own.filter((o) => o.position_x10 <= 15).map((o) => o.word)), words = paid.filter((p) => p.spend > 0 && first.has(p.word)).sort((a, b) => b.spend - a.spend || (a.word < b.word ? -1 : 1)); return words.length ? { state: "draft", words, spend: words.reduce((s, w) => s + w.spend, 0) } : null; },
    /** On the 1st, for the month that ended, and only to clients whose people exist. */
    /** A free source that has not answered for a week has stopped; it is told once. */
    source_stopped: (q, last, today) => { const out = []; for (const [s, d] of Object.entries(last))
        if (Date.parse(today) - Date.parse(d) > 7 * 86_400_000 && q.sourceState(s).state === "working") {
            q.stopSource(s, d);
            out.push(s);
        } return out.length ? out : null; },
};
