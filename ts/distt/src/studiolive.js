/** Own apps and spaces (build section 11; catalog/studio.v1.json): a business makes its own small apps without code, one engine behind LynkOps and
 *  LynkSuite. Tables with checked fields, exact formulas and totals from linked records, steps with their own rights and approvals, versions that are
 *  tried and approved by someone else, a history of every change, and spaces that group what a team uses. It works alone; other services' records are
 *  read only through a door that is handed in, and nothing here gives anyone more than their role allows. */
import { STUDIO } from "./studio.generated.js";
const STU = STUDIO, STL = STU.limits;
const stNo = (why, bad) => ({ ok: false, why, ...(bad ? { bad } : {}) });
const stQ = (n, d = 1n) => (d < 0n ? { n: -n, d: -d } : { n, d });
/** Half away from zero, to a whole number. */
const stRound = (x) => { const a = x.n < 0n ? -x.n : x.n, r = (2n * a + x.d) / (2n * x.d); return x.n < 0n ? -r : r; };
function stTokens(expr) {
    const out = [], re = /\s*(?:(\d+(?:\.\d+)?)|\{([a-z0-9_]+)\}|(days)\b|([-+*/(),]))/y;
    let i = 0;
    const s = expr.trimEnd();
    while (i < s.length) {
        re.lastIndex = i;
        const m = re.exec(s);
        if (!m)
            return null;
        i = re.lastIndex;
        if (m[1]) {
            const [a = "", b = ""] = m[1].split(".");
            if (a.length + b.length > 15)
                return null;
            out.push({ k: "n", q: stQ(BigInt(a + b), 10n ** BigInt(b.length)) });
        }
        else if (m[2])
            out.push({ k: "f", id: m[2] });
        else if (m[3])
            out.push({ k: "days" });
        else
            out.push({ k: "o", o: m[4] });
    }
    return out;
}
/** The fields a formula names, or null when it cannot be read. */
export function stNames(expr) {
    const t = stTokens(expr);
    if (!t || !t.length || expr.length > STL.formula)
        return null;
    return stRun(t, () => stQ(1n), () => 1n) === "broken" ? null : [...new Set(t.flatMap((x) => (x.k === "f" ? [x.id] : [])))];
}
/** The answer, "none" (a field is empty or something is divided by zero) or "broken" (it cannot be read). */
function stRun(t, val, day) {
    let p = 0, none = false, broken = false;
    const op = (o) => { const x = t[p]; if (x?.k === "o" && x.o === o) {
        p++;
        return true;
    } return false; }, zero = stQ(0n);
    const dayOf = () => { const x = t[p++]; if (x?.k !== "f") {
        broken = true;
        return 0n;
    } const v = day(x.id); if (v === null) {
        none = true;
        return 0n;
    } return v; };
    const atom = (deep) => {
        if (deep > 40) {
            broken = true;
            return zero;
        }
        const x = t[p];
        if (!x) {
            broken = true;
            return zero;
        }
        if (op("(")) {
            const v = sum(deep + 1);
            if (!op(")"))
                broken = true;
            return v;
        }
        if (op("-")) {
            const v = atom(deep + 1);
            return stQ(-v.n, v.d);
        }
        p++;
        if (x.k === "n")
            return x.q;
        if (x.k === "f") {
            const v = val(x.id);
            if (!v) {
                none = true;
                return zero;
            }
            return v;
        }
        if (x.k === "days" && op("(")) {
            const a = dayOf();
            if (!op(","))
                broken = true;
            const b = dayOf();
            if (!op(")"))
                broken = true;
            return stQ(b - a);
        }
        broken = true;
        return zero;
    };
    const mul = (deep) => { let v = atom(deep); for (;;) {
        if (op("*")) {
            const r = atom(deep);
            v = stQ(v.n * r.n, v.d * r.d);
        }
        else if (op("/")) {
            const r = atom(deep);
            if (r.n === 0n)
                none = true;
            else
                v = stQ(v.n * r.d, v.d * r.n);
        }
        else
            return v;
    } };
    const sum = (deep) => { let v = mul(deep); for (;;) {
        if (op("+")) {
            const r = mul(deep);
            v = stQ(v.n * r.d + r.n * v.d, v.d * r.d);
        }
        else if (op("-")) {
            const r = mul(deep);
            v = stQ(v.n * r.d - r.n * v.d, v.d * r.d);
        }
        else
            return v;
    } };
    const v = sum(0);
    if (broken || p !== t.length)
        return "broken";
    return none ? "none" : v;
}
const stDayNo = (s) => { if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s))
    return null; const t = Date.parse(`${s}T00:00:00Z`); return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? null : BigInt(t / 86400000); };
const stLen = (s) => [...s].length, stIdOk = (s) => /^[a-z][a-z0-9_]{0,39}$/.test(s);
export const stPrint = (d) => { const flat = (x) => (Array.isArray(x) ? x.map(flat) : x && typeof x === "object" ? Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, flat(v)]) : x); return JSON.stringify(flat(d)); };
const stCalc = (f) => f.kind === "formula" || f.kind === "rollup";
const stPlaces = (f) => (f.kind === "money" || f.money ? 0 : f.places ?? 0);
/** Is this a plan at all: the right parts, each of the right kind, and nothing else beside them? A plan from outside is asked this first. */
export function stShaped(d) {
    const text = (v) => typeof v === "string", yes = (v) => typeof v === "boolean", whole = (v) => Number.isSafeInteger(v), list = (v) => Array.isArray(v) && v.every(text);
    const of = (want, must) => (v) => !!v && typeof v === "object" && !Array.isArray(v) && must.every((k) => k in v) && Object.entries(v).every(([k, x]) => Object.hasOwn(want, k) && want[k](x)), each = (f) => (v) => Array.isArray(v) && v.length <= 200 && v.every(f);
    const field = of({ id: text, name: text, kind: text, required: yes, unique: yes, hidden: list, places: whole, min: whole, max: whole, choices: list, to: text, expr: text, money: yes, from: text, via: text, sum: text }, ["id", "name", "kind"]), step = of({ id: text, name: text, to: list, who: list, approve: yes, needs: list }, ["id", "name", "to", "who"]);
    const see = of(Object.fromEntries(STU.roles.map((r) => [r, text])), STU.roles), T = { id: text, name: text, fields: each(field), steps: each(step), see, edit: list };
    return of({ tables: each(of(T, Object.keys(T))) }, ["tables"])(d);
}
/** Everything wrong with an app's plan, each with its place. */
export function stProblems(d) {
    const bad = [], add = (table, field, why) => { bad.push({ table, field, why }); }, T = d.tables, doubles = (l) => l.filter((x, i) => l.indexOf(x) !== i);
    if (!T.length)
        add("", "", "empty");
    if (T.length > STL.tables)
        add("", "", "limit");
    for (const x of doubles(T.map((t) => t.id)))
        add(x, "", "double");
    for (const x of doubles(T.map((t) => t.name.trim().toLowerCase())))
        add(x, "", "double");
    for (const t of T) {
        const F = t.fields, name = (s) => stLen(s.trim()) >= 1 && stLen(s.trim()) <= STL.name, field = (id) => F.find((f) => f.id === id);
        if (!stIdOk(t.id) || !name(t.name))
            add(t.id, "", "name");
        if (!F.some((f) => !stCalc(f)))
            add(t.id, "", "empty");
        if (F.length > STL.fields || t.steps.length > STL.steps)
            add(t.id, "", "limit");
        for (const x of doubles(F.map((f) => f.id)).concat(doubles(F.map((f) => f.name.trim().toLowerCase()))))
            add(t.id, x, "double");
        if (!t.edit.length || STU.roles.some((r) => !["all", "own", "none"].includes(t.see[r])) || t.edit.some((r) => t.see[r] === "none"))
            add(t.id, "", "roles");
        for (const f of F) {
            if (!stIdOk(f.id) || !name(f.name))
                add(t.id, f.id, "name");
            if (!STU.fields.includes(f.kind))
                add(t.id, f.id, "field");
            if (f.hidden?.includes("owner"))
                add(t.id, f.id, "roles");
            if (f.required && f.hidden?.some((r) => t.edit.includes(r)))
                add(t.id, f.id, "roles");
            if (![0, 1, 2, 3].includes(f.places ?? 0) || (f.min !== undefined && f.max !== undefined && f.min > f.max) || (stCalc(f) && (f.required || f.unique)))
                add(t.id, f.id, "field");
            if (f.kind === "choice") {
                const c = (f.choices ?? []).map((x) => x.trim());
                if (!c.length || c.length > STL.choices || c.some((x) => !x || stLen(x) > STL.name) || doubles(c).length)
                    add(t.id, f.id, "choices");
            }
            if (f.kind === "link" && !T.some((x) => x.id === f.to) && !STU.links.includes(f.to ?? ""))
                add(t.id, f.id, "link");
            if (f.kind === "rollup") {
                const o = T.find((x) => x.id === f.from), v = o?.fields.find((x) => x.id === f.via), s = o?.fields.find((x) => x.id === f.sum);
                if (v?.kind !== "link" || v.to !== t.id || (f.sum && (!s || !["number", "money", "formula"].includes(s.kind))))
                    add(t.id, f.id, "link");
            }
            if (f.kind === "formula") {
                const n = stNames(f.expr ?? "");
                if (!n || n.some((x) => { const g = field(x); return !g || !["number", "money", "formula", "rollup", "date"].includes(g.kind); }))
                    add(t.id, f.id, "formula");
            }
            // a formula over something a role may not see would give it away
            if (f.kind === "formula")
                for (const x of stNames(f.expr ?? "") ?? [])
                    if ((field(x)?.hidden ?? []).some((r) => !(f.hidden ?? []).includes(r)))
                        add(t.id, f.id, "roles");
            if (f.kind === "rollup" && f.sum) {
                const s = T.find((x) => x.id === f.from)?.fields.find((x) => x.id === f.sum);
                if ((s?.hidden ?? []).some((r) => !(f.hidden ?? []).includes(r)))
                    add(t.id, f.id, "roles");
            }
        }
        const S = t.steps, ids = S.map((s) => s.id);
        if (doubles(ids).length || S.some((s) => !stIdOk(s.id) || !name(s.name) || s.to.some((x) => !ids.includes(x) || x === s.id) || (s.to.length > 0 && !s.who.length) || (s.needs ?? []).some((x) => !field(x) || stCalc(field(x)))))
            add(t.id, "", "steps");
        if (S.length) {
            const seen = new Set([ids[0]]);
            for (let grew = true; grew;) {
                grew = false;
                for (const s of S)
                    if (seen.has(s.id))
                        for (const x of s.to)
                            if (!seen.has(x)) {
                                seen.add(x);
                                grew = true;
                            }
            }
            if (ids.some((x) => !seen.has(x)))
                add(t.id, "", "steps");
        }
    }
    // worked-out fields may stand on each other, never in a circle
    const deps = (t, f) => (f.kind === "formula" ? (stNames(f.expr ?? "") ?? []).flatMap((x) => { const g = t.fields.find((y) => y.id === x); return g ? [[t, g]] : []; }) : f.kind === "rollup" && f.sum ? T.filter((x) => x.id === f.from).flatMap((o) => o.fields.filter((y) => y.id === f.sum).map((y) => [o, y])) : []);
    const walk = (t, f, path) => { const k = `${t.id}.${f.id}`; return path.includes(k) || deps(t, f).some(([a, b]) => walk(a, b, [...path, k])); };
    if (!bad.length)
        for (const t of T)
            for (const f of t.fields)
                if (stCalc(f) && walk(t, f, []))
                    add(t.id, f.id, "circle");
    return bad;
}
/** Does a value fit a field? Null is empty. The answer is the reason, or "" when it fits. */
export function stValueBad(f, v) {
    if (v === null || v === "")
        return f.required ? "needed" : "";
    const whole = (x) => typeof x === "number" && Number.isSafeInteger(x);
    switch (f.kind) {
        case "text": return typeof v === "string" && stLen(v) <= STL.text && !/[\r\n]/.test(v) ? "" : "text";
        case "long": return typeof v === "string" && stLen(v) <= STL.long ? "" : "text";
        case "number":
        case "money": return !whole(v) ? "number" : f.min !== undefined && v < f.min ? "low" : f.max !== undefined && v > f.max ? "high" : "";
        case "date": return stDayNo(v) !== null ? "" : "date";
        case "yes_no": return typeof v === "boolean" ? "" : "yes_no";
        case "choice": return typeof v === "string" && (f.choices ?? []).includes(v) ? "" : "choice";
        case "person":
        case "link": return typeof v === "string" ? "" : "link";
        default: return "worked_out";
    }
}
export class LiveStudio {
    door;
    apps = [];
    rows = [];
    notes = [];
    clashes = [];
    spaces = [];
    people = [];
    /** Decimal places of the business's currency: in a formula an amount is read in its main unit, so "+ 5" is five francs or five dollars. */
    digits = 0;
    now = () => 0;
    seq = 0; /** Where a record's id comes from: here, or handed in by a device or the cloud. */
    newId = (p) => `${p}${++this.seq}`; /** Told of each change with its names only, never a value: LynkFlow and apps start from it. */
    on = () => undefined;
    constructor(door = { list: () => [] }) {
        this.door = door;
    }
    person(id) { return this.people.find((p) => p.id === id); }
    app(id) { return this.apps.find((a) => a.id === id); }
    builds(who) { return STU.builders.includes(this.person(who)?.role ?? ""); }
    live(a) { return a.versions.find((v) => v.state === "live"); }
    draft(a) { return a.versions.find((v) => v.state === "draft" || v.state === "sent"); }
    // ---- making an app
    make(who, name, icon, def = { tables: [] }) {
        if (!this.builds(who))
            return stNo("role");
        if (this.apps.length >= STL.apps)
            return stNo("limit");
        const n = name.trim();
        if (!n || stLen(n) > STL.name)
            return stNo("name");
        if (this.apps.some((a) => a.name.toLowerCase() === n.toLowerCase()))
            return stNo("double");
        const app = { id: this.newId("a"), name: n, icon, versions: [{ n: 1, state: "draft", def: structuredClone(def), by: who, approved: "", tried: "" }] };
        this.apps.push(app);
        return { ok: true, app };
    }
    /** Change the plan. A live app gets a new draft beside it, so nobody's work stops. */
    edit(id, who, def) {
        const a = this.app(id);
        if (!a)
            return stNo("unknown");
        if (!this.builds(who))
            return stNo("role");
        let d = this.draft(a);
        if (d?.state === "sent")
            return stNo("state");
        if (!d) {
            d = { n: Math.max(...a.versions.map((v) => v.n)) + 1, state: "draft", def, by: who, approved: "", tried: "" };
            a.versions.push(d);
        }
        d.def = structuredClone(def);
        d.by = who;
        d.tried = "";
        return { ok: true, bad: stProblems(d.def) };
    }
    /** Try the draft on a copy: every rule runs, every record there is already is read by the new plan, and nothing is written. */
    tryOut(id, who) {
        const a = this.app(id), d = a && this.draft(a);
        if (!a || !d)
            return stNo("unknown");
        if (!this.builds(who))
            return stNo("role");
        const bad = stProblems(d.def);
        if (bad.length)
            return stNo("field", bad);
        const old = this.rows.filter((r) => r.app === id && !r.gone), fits = this.fits(a, d.def);
        if (fits.length)
            return stNo("fits", fits);
        d.tried = stPrint(d.def);
        return { ok: true, rows: old.length };
    }
    /** Records that do not fit a new plan: a changed kind, a new limit, a choice taken away, a step that is gone. */
    fits(a, def) {
        const out = [];
        for (const r of this.rows) {
            if (r.app !== a.id || r.gone)
                continue;
            const t = def.tables.find((x) => x.id === r.table);
            if (!t) {
                out.push({ table: r.table, field: "", why: `row:${r.no}` });
                continue;
            }
            for (const f of t.fields)
                if (!stCalc(f) && r.v[f.id] !== undefined && stValueBad({ ...f, required: false }, r.v[f.id]))
                    out.push({ table: t.id, field: f.id, why: `row:${r.no}` });
            if (r.step && !t.steps.some((s) => s.id === r.step))
                out.push({ table: t.id, field: "", why: `row:${r.no}` });
        }
        return out;
    }
    send(id, who) { const a = this.app(id), d = a && this.draft(a); if (!d)
        return stNo("unknown"); if (!this.builds(who))
        return stNo("role"); if (d.state !== "draft")
        return stNo("state"); if (d.tried !== stPrint(d.def))
        return stNo("tried"); d.state = "sent"; return { ok: true }; }
    back(id, who) { const a = this.app(id), d = a && this.draft(a); if (d?.state !== "sent")
        return stNo("state"); if (!this.builds(who))
        return stNo("role"); d.state = "draft"; d.tried = ""; return { ok: true }; }
    /** Someone who did not make it says yes; the version before it stays readable. */
    approve(id, who) {
        const a = this.app(id), d = a && this.draft(a);
        if (!a || d?.state !== "sent")
            return stNo("state");
        if (!STU.approvers.includes(this.person(who)?.role ?? ""))
            return stNo("role");
        if (d.by === who)
            return stNo("own");
        const bad = this.fits(a, d.def);
        if (bad.length)
            return stNo("fits", bad);
        const was = this.live(a);
        if (was)
            was.state = "old";
        d.state = "live";
        d.approved = who;
        for (const r of this.rows)
            if (r.app === a.id && !r.step)
                r.step = d.def.tables.find((t) => t.id === r.table)?.steps[0]?.id ?? "";
        return { ok: true };
    }
    /** The plan alone, without a record, a name or a person: for another business, or to keep. */
    plan(id) { const a = this.app(id), v = a && (this.live(a) ?? this.draft(a)); return v ? JSON.stringify({ name: a.name, icon: a.icon, tables: v.def.tables }) : ""; }
    static readPlan(text) {
        try {
            const x = JSON.parse(text);
            if (text.length > 500_000 || typeof x.name !== "string")
                return null;
            const def = { tables: x.tables };
            return !stShaped(def) || stProblems(def).length ? null : { name: x.name, icon: typeof x.icon === "string" ? x.icon : "", def };
        }
        catch {
            return null;
        }
    }
    // ---- using it
    at(app, table) { const a = this.app(app); return a && this.live(a)?.def.tables.find((t) => t.id === table); }
    tableOf(r) { return this.at(r.app, r.table); }
    sees(t, r, who) { const p = this.person(who); return !!p && (p.role === "owner" || t.see[p.role] === "all" || (t.see[p.role] === "own" && (r.by === who || t.fields.some((f) => f.kind === "person" && r.v[f.id] === who)))); }
    edits(t, who) { return t.edit.includes(this.person(who)?.role ?? ""); }
    shownFields(t, who) { const role = this.person(who)?.role; return t.fields.filter((f) => role && !(f.hidden ?? []).includes(role)); }
    rowsOf(app, table) { return this.rows.filter((r) => r.app === app && r.table === table && !r.gone); }
    /** Which records point to which through a link field, kept until the next change, so a total over many thousand records stays quick. */
    links = new Map();
    linked = "";
    /** The records were put in from outside: what was worked out before no longer counts. */
    touch() { this.linked = ""; }
    pointing(app, table, via) {
        const mark = `${this.notes.length}:${this.rows.length}:${this.apps.length}`;
        if (mark !== this.linked) {
            this.links.clear();
            this.linked = mark;
        }
        const k = `${app} ${table} ${via}`;
        let m = this.links.get(k);
        if (!m) {
            m = new Map();
            for (const x of this.rowsOf(app, table)) {
                const to = x.v[via];
                if (typeof to === "string" && to) {
                    const l = m.get(to);
                    if (l)
                        l.push(x);
                    else
                        m.set(to, [x]);
                }
            }
            this.links.set(k, m);
        }
        return m;
    }
    /** A field's value; a worked-out one is worked out now, exactly, and rounded once. */
    value(r, f) {
        if (r.given && f.id in r.given)
            return r.given[f.id];
        if (f.kind === "rollup") {
            const l = this.pointing(r.app, f.from, f.via).get(r.id) ?? [];
            if (!f.sum)
                return l.length;
            const g = this.at(r.app, f.from)?.fields.find((x) => x.id === f.sum);
            if (!g)
                return null;
            let n = 0n;
            for (const x of l) {
                const v = this.value(x, g);
                if (typeof v === "number")
                    n += BigInt(v);
            }
            return n <= 9007199254740991n && n >= -9007199254740991n ? Number(n) : null;
        }
        if (f.kind !== "formula")
            return r.v[f.id] ?? null;
        const t = this.tableOf(r), get = (id) => t.fields.find((x) => x.id === id);
        const v = stRun(stTokens(f.expr), (id) => { const g = get(id), x = this.value(r, g); return typeof x === "number" ? stQ(BigInt(x), 10n ** BigInt(this.isMoney(r.app, g) ? this.digits : this.placesOf(r.app, g))) : null; }, (id) => stDayNo(this.value(r, get(id))));
        if (typeof v === "string")
            return null;
        const n = stRound(stQ(v.n * 10n ** BigInt(f.money ? this.digits : stPlaces(f)), v.d));
        return n <= 9007199254740991n && n >= -9007199254740991n ? Number(n) : null;
    }
    /** The places a field's number is kept with; a total has those of what it adds up. */
    placesOf(app, f) { if (f.kind !== "rollup")
        return stPlaces(f); const g = f.sum ? this.at(app, f.from)?.fields.find((x) => x.id === f.sum) : undefined; return g ? stPlaces(g) : 0; }
    isMoney(app, f) { if (f.kind !== "rollup")
        return f.kind === "money" || (f.kind === "formula" && !!f.money); const g = f.sum ? this.at(app, f.from)?.fields.find((x) => x.id === f.sum) : undefined; return !!g && this.isMoney(app, g); }
    /** The records a field may point to, for this person. */
    targets(app, f, who) {
        if (f.kind === "person")
            return this.people.map((p) => ({ id: p.id, name: p.name }));
        if (STU.links.includes(f.to) && !this.at(app, f.to))
            return this.door.list(f.to, who);
        const t = this.at(app, f.to);
        return t ? this.rowsOf(app, t.id).filter((r) => this.sees(t, r, who)).map((r) => ({ id: r.id, name: this.nameOf(r, who) })) : [];
    }
    /** A record's name: its first text the person may see, else its number. */
    nameOf(r, who) { const t = this.tableOf(r), f = t && this.shownFields(t, who).find((x) => x.kind === "text"), v = f && r.v[f.id]; return typeof v === "string" && v ? v : String(r.no); }
    check(t, app, who, v, self, all) {
        const seen = new Set(this.shownFields(t, who).map((f) => f.id)), bad = [];
        for (const k of Object.keys(v))
            if (!seen.has(k))
                bad.push({ table: t.id, field: k, why: "unknown" });
        for (const f of t.fields) {
            if (stCalc(f) ? !(f.id in v) : !all && !(f.id in v))
                continue;
            const x = v[f.id] ?? null, why = stValueBad(f, x);
            if (why) {
                bad.push({ table: t.id, field: f.id, why });
                continue;
            }
            if (x === null || x === "")
                continue;
            if ((f.kind === "link" || f.kind === "person") && !(self && self.v[f.id] === x) && !this.targets(app, f, who).some((g) => g.id === x))
                bad.push({ table: t.id, field: f.id, why: "link" });
            if (f.unique && this.rowsOf(app, t.id).some((r) => r !== self && String(r.v[f.id] ?? "").trim().toLowerCase() === String(x).trim().toLowerCase()))
                bad.push({ table: t.id, field: f.id, why: "double" });
        }
        return bad;
    }
    add(app, table, who, v) {
        const t = this.at(app, table);
        if (!t)
            return stNo("live");
        if (!this.edits(t, who))
            return stNo("role");
        if (this.rows.filter((r) => r.app === app).length >= STL.rows)
            return stNo("limit");
        const bad = this.check(t, app, who, v, null, true);
        if (bad.length)
            return stNo("needs", bad);
        const row = { id: this.newId("r"), app, table, no: Math.max(0, ...this.rows.filter((r) => r.app === app && r.table === table).map((r) => r.no)) + 1, by: who, at: this.now(), step: t.steps[0]?.id ?? "", rev: 1, gone: false, v: { ...v }, revs: Object.fromEntries(Object.keys(v).map((k) => [k, 1])) };
        this.rows.push(row);
        this.said(row, who, "added");
        return { ok: true, row };
    }
    /** Several at once: every good one is kept, every other one comes back with its reason. */
    addMany(app, table, who, list) {
        const added = [], left = [];
        list.forEach((v, i) => { const r = i < STL.many ? this.add(app, table, who, v) : stNo("limit"); if (r.ok)
            added.push(r.row);
        else
            left.push({ at: i, bad: r.bad ?? [], why: r.why }); });
        return { added, left };
    }
    said(r, who, what, field = "", from = null, to = null) { this.notes.push({ row: r.id, at: this.now(), who, what, field, from, to }); if (!field)
        this.on({ app: r.app, table: r.table, row: r.id, what, step: r.step }); }
    reach(id, who) { const r = this.rows.find((x) => x.id === id), t = r && this.tableOf(r); return r && t && this.sees(t, r, who) ? { r, t } : null; }
    closed(t, r) { const s = t.steps.find((x) => x.id === r.step); return !!s && !s.to.length; }
    /** Change a record. `rev` is what the person was looking at: a person's own later change follows their earlier one; two people's changes to different fields both stay, and to the same field are kept both for a person to settle. */
    change(id, who, v, rev) {
        const x = this.reach(id, who);
        if (!x)
            return stNo("unknown");
        const { r, t } = x;
        if (r.gone)
            return stNo("gone");
        if (!this.edits(t, who))
            return stNo("role");
        if (this.closed(t, r))
            return stNo("locked");
        const bad = this.check(t, r.app, who, v, r, false);
        if (bad.length)
            return stNo("needs", bad);
        const mine = Object.entries(v).filter(([k, y]) => (r.v[k] ?? null) !== y), since = (k) => (r.revs[k] ?? 0) > rev && [...this.notes].reverse().find((n) => n.row === id && n.field === k)?.who !== who, clash = mine.filter(([k]) => since(k)), good = mine.filter(([k]) => !clash.some(([c]) => c === k)), out = [];
        for (const [k, y] of clash) {
            const c = { id: ++this.seq, row: r.id, field: k, mine: y, theirs: r.v[k] ?? null, by: who, settled: "" };
            this.clashes.push(c);
            out.push(c);
        }
        if (good.length && r.given)
            for (const f of t.fields)
                if (f.kind === "formula")
                    delete r.given[f.id];
        if (good.length) {
            r.rev++;
            for (const [k, y] of good) {
                this.said(r, who, "changed", k, r.v[k] ?? null, y);
                r.v[k] = y;
                r.revs[k] = r.rev;
            }
            this.said(r, who, "changed");
        }
        return { ok: true, clashes: out };
    }
    /** One of the two is chosen by someone who made neither change. */
    settle(id, who, take) {
        const c = this.clashes.find((x) => x.id === id && !x.settled), r = c && this.rows.find((x) => x.id === c.row);
        if (!c || !r)
            return stNo("unknown");
        if (!this.builds(who))
            return stNo("role");
        const last = [...this.notes].reverse().find((n) => n.row === r.id && n.field === c.field);
        if (c.by === who || last?.who === who)
            return stNo("own");
        if (take === "mine") {
            const t = this.tableOf(r), f = t?.fields.find((x) => x.id === c.field);
            if (!f || stValueBad(f, c.mine))
                return stNo("changed");
            r.rev++;
            this.said(r, who, "changed", c.field, r.v[c.field] ?? null, c.mine);
            r.v[c.field] = c.mine;
            r.revs[c.field] = r.rev;
            this.said(r, who, "changed");
        }
        c.settled = who;
        return { ok: true };
    }
    move(id, who, to) {
        const x = this.reach(id, who);
        if (!x)
            return stNo("unknown");
        const { r, t } = x, s = t.steps.find((y) => y.id === r.step);
        if (r.gone)
            return stNo("gone");
        if (!s?.to.includes(to))
            return stNo("step");
        const p = this.person(who);
        if (!s.who.includes(p.role))
            return stNo("role");
        if (s.approve && r.by === who)
            return stNo("own");
        const empty = t.fields.filter((f) => (f.required || (s.needs ?? []).includes(f.id)) && !stCalc(f) && [null, "", undefined].includes(r.v[f.id]));
        if (empty.length)
            return stNo("needs", empty.map((f) => ({ table: t.id, field: f.id, why: "needed" })));
        r.step = to;
        r.rev++;
        this.said(r, who, "moved");
        return { ok: true };
    }
    /** To the bin, never away: it can come back, and nothing that others point to goes. */
    remove(id, who) {
        const x = this.reach(id, who);
        if (!x)
            return stNo("unknown");
        const { r, t } = x;
        if (r.gone)
            return stNo("gone");
        if (!this.edits(t, who))
            return stNo("role");
        if (this.closed(t, r))
            return stNo("locked");
        const def = this.live(this.app(r.app)).def;
        if (def.tables.some((o) => o.fields.some((f) => f.kind === "link" && f.to === t.id && this.rowsOf(r.app, o.id).some((y) => y.v[f.id] === r.id))))
            return stNo("linked");
        r.gone = true;
        this.said(r, who, "removed");
        return { ok: true };
    }
    restore(id, who) { const x = this.reach(id, who); if (!x || !x.r.gone)
        return stNo("unknown"); if (!this.edits(x.t, who))
        return stNo("role"); const bad = this.check(x.t, x.r.app, who, Object.fromEntries(x.t.fields.filter((f) => f.unique && f.id in x.r.v).map((f) => [f.id, x.r.v[f.id]])), x.r, false); if (bad.length)
        return stNo("needs", bad); x.r.gone = false; this.said(x.r, who, "restored"); return { ok: true }; }
    /** What this person may see of a table; a hidden field is not in the answer at all. */
    list(app, table, who, q = "", gone = false) {
        const t = this.at(app, table);
        if (!t)
            return [];
        const F = this.shownFields(t, who), w = q.trim().toLowerCase();
        return this.rows.filter((r) => r.app === app && r.table === table && r.gone === gone && this.sees(t, r, who)).map((row) => ({ row, v: Object.fromEntries(F.map((f) => [f.id, this.value(row, f)])) })).filter((x) => !w || F.some((f) => ["text", "long", "choice"].includes(f.kind) && String(x.v[f.id] ?? "").toLowerCase().includes(w)));
    }
    history(id, who) { const x = this.reach(id, who); if (!x)
        return []; const f = new Set(this.shownFields(x.t, who).map((y) => y.id)); return this.notes.filter((n) => n.row === id && (n.field === "" ? n.what !== "changed" : f.has(n.field))); }
    /** How many there are and what they add up to, by a choice, a person or the step. Only what the person may see is counted, and it is said. */
    totals(app, table, who, by, sum = "") {
        const t = this.at(app, table), l = this.list(app, table, who), F = t ? this.shownFields(t, who) : [];
        if (!t || (by !== "step" && !F.some((f) => f.id === by)) || (sum && !F.some((f) => f.id === sum)))
            return { groups: [], count: 0, sum: 0, part: false };
        const m = new Map();
        for (const x of l) {
            const k = by === "step" ? x.row.step : String(x.v[by] ?? ""), g = m.get(k) ?? { count: 0, sum: 0 }, n = sum ? x.v[sum] : 0;
            g.count++;
            g.sum += typeof n === "number" ? n : 0;
            m.set(k, g);
        }
        const order = by === "step" ? t.steps.map((s) => s.id) : F.find((f) => f.id === by)?.choices ?? [], groups = [...m].map(([key, g]) => ({ key, ...g })).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key) || (a.key < b.key ? -1 : 1));
        return { groups, count: l.length, sum: groups.reduce((n, g) => n + g.sum, 0), part: l.length < this.rowsOf(app, table).length };
    }
    /** Records that wait for this person: they may move them on, and did not make those that need another pair of eyes. */
    waiting(who) {
        const role = this.person(who)?.role;
        return role ? this.rows.flatMap((r) => { const t = !r.gone && this.tableOf(r), s = t && t.steps.find((x) => x.id === r.step); return t && s && s.to.length && s.approve && s.who.includes(role) && r.by !== who && this.sees(t, r, who) ? [{ app: this.app(r.app), row: r, step: s }] : []; }) : [];
    }
    opens(app, who) { const p = this.person(who), v = this.live(app); return !!p && !!v && v.def.tables.some((t) => p.role === "owner" || t.see[p.role] !== "none"); }
    // ---- spaces
    /** What a role may open is decided by the business's roles, handed in here; a space only gathers it. */
    may = () => true;
    saveSpace(who, s) {
        if (!this.builds(who))
            return stNo("role");
        const n = s.name.trim();
        if (!n || stLen(n) > STL.name)
            return stNo("name");
        if (this.spaces.some((x) => x.id !== s.id && x.name.toLowerCase() === n.toLowerCase()))
            return stNo("double");
        if (stLen(s.note) > STL.text)
            return stNo("limit");
        if (!s.items.length)
            return stNo("empty");
        if (s.items.length > STL.space_items || (!s.id && this.spaces.length >= STL.spaces))
            return stNo("limit");
        if (new Set(s.items.map((i) => `${i.kind}:${i.id}`)).size !== s.items.length || s.items.some((i) => i.kind === "own" && !this.app(i.id)))
            return stNo("double");
        if (!s.roles.length && !s.teams.length && !s.people.length)
            return stNo("roles");
        const space = { ...structuredClone(s), name: n, id: s.id ?? this.newId("s") }, at = this.spaces.findIndex((x) => x.id === space.id);
        if (at >= 0)
            this.spaces[at] = space;
        else
            this.spaces.push(space);
        return { ok: true, space };
    }
    dropSpace(who, id) { if (!this.builds(who))
        return stNo("role"); if (!this.spaces.some((s) => s.id === id))
        return stNo("unknown"); this.spaces = this.spaces.filter((s) => s.id !== id); return { ok: true }; }
    /** The spaces a person belongs to, each with only what the person may open. One with nothing left is not shown. */
    mySpaces(who) {
        const p = this.person(who);
        if (!p)
            return [];
        return this.spaces.filter((s) => s.people.includes(who) || s.roles.includes(p.role) || s.teams.some((t) => p.teams.includes(t))).map((s) => ({ ...s, items: s.items.filter((i) => (i.kind === "own" ? !!this.app(i.id) && this.opens(this.app(i.id), who) : this.may(p.role, i.id))) })).filter((s) => s.items.length);
    }
}
