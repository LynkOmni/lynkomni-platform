/** LynkCheck: who is in control of a business, connected checks and the figures (CHECK UPDATE, blueprint 117.4 and 117.5): the TypeScript
 *  port of core/checkcases.py in_control, together and figures. Shares are exact fractions; a circle ends; a pattern is a sign for a
 *  person and never a refusal; the figures are counts only. */
import { CHECKS_REG } from "./checks.generated.js";
const KW_REG = CHECKS_REG.cases;
export const KW_LEAST_BP = KW_REG.control.least_bp;
export const KW_PATTERN = KW_REG.pattern.least;
export const KW_FIGURES_LEAST = CHECKS_REG.figures_least;
const kwCmp = (a, b) => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d)
        return d;
} return x.length - y.length; };
/** The company whose shares are more than the whole, or a share that is not above nothing; null when all is well. */
export const kwBadCompany = (h) => Object.keys(h).find((c) => h[c].some(([, b]) => !Number.isInteger(b) || b <= 0) || h[c].reduce((n, [, b]) => n + b, 0) > 10_000) ?? null;
/** Everyone in control of `top` through every layer, the largest share first. */
export function kwInControl(top, h) {
    if (kwBadCompany(h) !== null)
        throw new Error("the shares do not add up");
    const got = new Map(), half = new Set(), own = (c) => Object.prototype.hasOwnProperty.call(h, c);
    const walk = (c, n, d, rules, path) => {
        for (const [who, bp] of own(c) ? h[c] : []) {
            if (path.includes(who))
                continue;
            const a = n * BigInt(bp), b = d * 10000n, r = rules && bp > 5000;
            if (own(who))
                walk(who, a, b, r, [...path, who]);
            else {
                const [x, y] = got.get(who) ?? [0n, 1n];
                got.set(who, [x * b + a * y, y * b]);
                if (r)
                    half.add(who);
            }
        }
    };
    walk(top, 1n, 1n, true, [top]);
    return [...got].flatMap(([who, [n, d]]) => { const enough = n * 10000n >= d * BigInt(KW_LEAST_BP); return enough || half.has(who) ? [{ who, share_bp: Number((n * 10000n) / d), why: enough ? "share" : "control" }] : []; }).sort((a, b) => b.share_bp - a.share_bp || kwCmp(a.who, b.who));
}
/** Checks of one business that share a device, number or face, from the least number on. */
export function kwTogether(marks) {
    const parent = new Map(Object.keys(marks).map((c) => [c, c])), top = (c) => { let x = c; while (parent.get(x) !== x)
        x = parent.get(x); return x; };
    const by = new Map();
    for (const [c, m] of Object.entries(marks))
        for (const [k, v] of Object.entries(m)) {
            const key = JSON.stringify([k, v]), x = by.get(key);
            if (x)
                x.ids.push(c);
            else
                by.set(key, { kind: k, ids: [c] });
        }
    for (const { ids } of by.values())
        for (const x of ids.slice(1))
            parent.set(top(x), top(ids[0]));
    const groups = new Map();
    for (const c of Object.keys(marks))
        groups.set(top(c), [...(groups.get(top(c)) ?? []), c]);
    return [...groups.values()].filter((g) => g.length >= KW_PATTERN).map((g) => ({ cases: [...g].sort(kwCmp), shared: [...new Set([...by.values()].filter((x) => x.ids.length > 1 && g.includes(x.ids[0])).map((x) => x.kind))].sort(kwCmp) })).sort((a, b) => b.cases.length - a.cases.length || kwCmp(a.cases[0], b.cases[0]));
}
export function kwFigures(rows) {
    const part = (xs) => {
        const ok = xs.filter((x) => x.state === "passed"), done = ok.length + xs.filter((x) => x.state === "not_passed").length, mins = ok.map((x) => Math.floor((x.moved - x.at) / 60)).sort((a, b) => a - b);
        return [done, { passed_bp: done ? Math.floor((ok.length * 10_000) / done) : null, minutes: mins.length ? mins[Math.floor((mins.length - 1) / 2)] : null }];
    };
    let before = 0;
    const steps = new Map(), flows = new Map();
    for (const x of rows) {
        if (["refused", "stopped", "withdrawn", "closed"].includes(x.state)) {
            if (!x.agreed)
                before++;
            else if (x.waiting[0])
                steps.set(x.waiting[0], (steps.get(x.waiting[0]) ?? 0) + 1);
        }
        flows.set(x.flow, [...(flows.get(x.flow) ?? []), x]);
    }
    const by = [...flows].map(([flow, xs]) => { const [done, got] = part(xs), shown = done >= KW_FIGURES_LEAST; return { flow, cases: xs.length, ...(shown ? got : { passed_bp: null, minutes: null }), shown }; });
    return { cases: rows.length, states: Object.fromEntries(Object.keys(KW_REG.states).map((s) => [s, rows.filter((x) => x.state === s).length])), ...part(rows)[1], before_yes: before,
        stops: Object.fromEntries([...steps].sort((a, b) => b[1] - a[1] || kwCmp(a[0], b[0]))), fee_cents: rows.reduce((n, x) => n + x.fee, 0), flows: by.sort((a, b) => b.cases - a.cases || kwCmp(a.flow, b.flow)) };
}
/** "25", "12.5" or "12,5" in any digits as basis points, or null. */
export function kwShare(text) {
    const s = text.trim().replace(/%|٪/gu, "").trim().replace(/\p{Nd}/gu, (d) => { let z = d.codePointAt(0); while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0) - z < 9)
        z--; return String(d.codePointAt(0) - z); }).replace(/[,٫]/u, ".");
    const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(s), n = m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0;
    return n > 0 && n <= 10_000 ? n : null;
}
