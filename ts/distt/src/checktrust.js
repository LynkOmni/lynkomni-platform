/** LynkCheck shown to be fair (catalog/check-trust.v1.json; build section 12, table 117.16), the same as core/check_trust.py on
 *  contract/vectors/check-trust.v1.json: the quarter's fairness file, the regulator's view and the yearly report. Whole numbers only;
 *  times are whole minutes, days whole days since 1970. */
import { CHECK_TRUST } from "./checktrust.generated.js";
export const ctMay = (role, what) => CHECK_TRUST.roles[what].includes(role);
const ctBp = (a, b) => Math.floor((a * 10_000) / b);
const ctLess = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function ctFair(rows) {
    const f = CHECK_TRUST.fairness, out = [], pairs = [...new Map(rows.map((r) => [`${r.kind}|${r.by}`, [r.kind, r.by]])).values()].sort((a, b) => ctLess(a[0], b[0]) || ctLess(a[1], b[1]));
    for (const [kind, by] of pairs) {
        const xs = rows.filter((r) => r.kind === kind && r.by === by).sort((a, b) => ctLess(a.group, b.group));
        const got = xs.map((r) => {
            const done = r.passed + r.not_passed + r.look, enough = r.all >= f.min && done > 0;
            return { kind, by, group: r.group, state: enough ? "fine" : "few", why: [], pass: enough ? ctBp(r.passed, done) : null, finish: enough ? ctBp(r.all - r.left, r.all) : null, changed: enough && r.asked >= f.min_asked ? ctBp(r.changed, r.asked) : null };
        });
        const big = got.filter((g) => g.state === "fine"), asked = xs.reduce((n, r) => n + r.asked, 0), changed = xs.reduce((n, r) => n + r.changed, 0);
        if (big.length > 1) {
            const top = { pass: Math.max(...big.map((b) => b.pass)), finish: Math.max(...big.map((b) => b.finish)) };
            for (const g of big) {
                for (const what of ["pass", "finish"])
                    if (top[what] && ctBp(g[what], top[what]) < f.ratio_bp)
                        g.why.push(what);
                if (g.changed !== null && changed && g.changed >= f.changed_times * ctBp(changed, asked))
                    g.why.push("changed");
                if (g.why.length)
                    g.state = "look";
            }
        }
        out.push(...got);
    }
    return out;
}
export const ctKey = (r) => `${r.kind}|${r.by}|${r.group}`;
export class FairnessFile {
    quarter;
    rows;
    said = {};
    constructor(quarter, rows) {
        this.quarter = quarter;
        this.rows = ctFair(rows);
    }
    row(key) { return this.rows.some((r) => r.state === "look" && ctKey(r) === key); }
    answer(role, who, key, what, words) {
        if (!ctMay(role, "answer"))
            return "role";
        if (!this.row(key))
            return "row";
        if (what !== "explained" && what !== "mend")
            return "answer";
        if (!words.trim())
            return "words";
        if (this.said[key])
            return "answered";
        this.said[key] = { what, words: words.trim(), by: who, mended: "", mended_by: "" };
        return "";
    }
    mend(role, who, key, words) {
        const s = this.said[key];
        if (!ctMay(role, "mend"))
            return "role";
        if (!s || s.what !== "mend" || s.mended)
            return "row";
        if (!words.trim())
            return "words";
        s.mended = words.trim();
        s.mended_by = who;
        return "";
    }
    open() { return this.rows.filter((r) => r.state === "look").map(ctKey).filter((k) => { const s = this.said[k]; return !s || (s.what === "mend" && !s.mended); }); }
}
export class RegulatorViews {
    all = {};
    ask(role, who, id, body, paper, country, topics, since, to, days) {
        if (!ctMay(role, "grant"))
            return "role";
        if (!body.trim())
            return "body";
        if (!paper.trim())
            return "paper";
        if (this.all[id] || !country || !topics.length || topics.some((x) => !CHECK_TRUST.regulator.topics.includes(x)) || since > to)
            return "scope";
        if (!(days >= 1 && days <= CHECK_TRUST.regulator.max_days))
            return "days";
        this.all[id] = { id, body: body.trim(), paper: paper.trim(), country, topics: [...topics].sort(), since, to, days, by: who, yes: "", until: 0, stopped: false, looks: [] };
        return "";
    }
    approve(role, who, id, at) {
        const v = this.all[id];
        if (!ctMay(role, "grant"))
            return "role";
        if (!v || v.yes || v.stopped)
            return "view";
        if (v.by === who)
            return "same_person";
        v.yes = who;
        v.until = at + v.days * 1440;
        return "";
    }
    stop(role, id) { const v = this.all[id]; if (!ctMay(role, "grant"))
        return "role"; if (!v || v.stopped)
        return "view"; v.stopped = true; return ""; }
    state(id, at) { const v = this.all[id]; return v.stopped ? "stopped" : !v.yes ? "waiting" : at < v.until ? "open" : "ended"; }
    look(id, cases, at) { const v = this.all[id]; if (!v || this.state(id, at) !== "open")
        return null; v.looks.push(at); return RegulatorViews.lines(v, cases); }
    static lines(v, cases) {
        return cases.filter((c) => { const d = Math.floor(c.closed / 1440); return c.closed > 0 && c.country === v.country && v.topics.includes(c.topic) && v.since <= d && d <= v.to; })
            .map((c) => ({ case: c.id, topic: c.topic, service: c.service, opened: Math.floor(c.at / 1440), closed: Math.floor(c.closed / 1440), outcome: c.outcome, reason: c.looks[c.looks.length - 1].reason, people: c.looks.length, changed: c.changed }))
            .sort((a, b) => a.closed - b.closed || ctLess(a.case, b.case));
    }
}
const ctSmall = (n) => (n > 0 && n < CHECK_TRUST.report.hide_below ? null : n);
export function ctShown(rows) {
    const out = Object.fromEntries(Object.keys(rows).map((k) => [k, ctSmall(rows[k])])), ks = Object.keys(out);
    const rest = ks.filter((k) => out[k]).sort((a, b) => out[a] - out[b] || ctLess(a, b));
    if (ks.filter((k) => out[k] === null).length === 1 && rest.length)
        out[rest[0]] = null;
    return out;
}
export function ctReport(year, x) {
    const checks = {}, a = x.authority, sum = (k) => ctSmall(Object.values(a).reduce((n, c) => n + c[k], 0));
    for (const g of CHECK_TRUST.report.groups) {
        const c = x.checks[g] ?? {};
        if (Object.values(c).reduce((n, v) => n + v, 0))
            checks[g] = ctShown({ passed: c.passed ?? 0, not_passed: c.not_passed ?? 0, look: c.look ?? 0 });
    }
    return { year, checks, wrong: { asked: ctSmall(x.wrong.asked), changed: ctSmall(x.wrong.changed), in_time: ctSmall(x.wrong.in_time) }, stolen: ctSmall(x.stolen),
        authority: { total: { received: sum("received"), answered: sum("answered"), refused: sum("refused") }, countries: ctShown(Object.fromEntries(Object.keys(a).sort().filter((c) => a[c].received).map((c) => [c, a[c].received]))) }, fairness: { ...x.fairness } };
}
/** The first day of a year, in days since 1970. */
export const ctYearDay = (year) => { const y = year - 1; return (year - 1970) * 365 + (Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400)) - 477; };
export class CheckReports {
    drafts = {};
    public = [];
    draft(role, year, x, day, reason = "") {
        if (!ctMay(role, "report"))
            return "role";
        const n = this.public.filter((p) => p.report.year === year).length;
        if (n && !reason.trim())
            return "reason";
        if (day < ctYearDay(year + 1))
            return "year";
        this.drafts[year] = { report: ctReport(year, x), edition: n + 1, reason: reason.trim(), yes: [] };
        return "";
    }
    approve(role, who, year, day) {
        const d = this.drafts[year];
        if (!ctMay(role, "report"))
            return "role";
        if (!d)
            return "year";
        if (d.yes.includes(who))
            return "same_person";
        d.yes.push(who);
        if (d.yes.length < CHECK_TRUST.report.approvals)
            return "more";
        this.public.push({ report: d.report, edition: d.edition, reason: d.reason, day });
        delete this.drafts[year];
        return "";
    }
    due(day) { let y = 1970; while (ctYearDay(y + 1) <= day)
        y += 1; return this.public.some((p) => p.report.year === y - 1) ? 0 : y - 1; }
}
