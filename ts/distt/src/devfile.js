/** An app's settings as one file, and many requests from one file (build section 11): the same rules as core/dev_files.py and services/dev_files.py
 *  (shared cases: contract/vectors/developers.v1.json files). A file is checked whole with every problem named by its place; nothing is done
 *  before the person has seen the steps; what the file does not name stays unless the person asks for it to go. */
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_EVENTS, devApi, devDestination, devEndpointProblem, devMay, devScopes, devWrites } from "./devrules.js";
import { devFieldsProblem } from "./devplaces.js";
import { devWrong } from "./devfields.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
const DF = DEVELOPERS.file, DB = DEVELOPERS.batch, DF_KEYS = ["lynkdev", "app", ...DF.sections];
const dfObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const dfSorted = (v) => (Array.isArray(v) ? v.map(dfSorted) : dfObject(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, dfSorted(v[k])])) : v);
const dfByKey = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const dfScopeOf = (event) => `${DEV_EVENTS[event].api}:${DEV_EVENTS[event].scope}`, dfList = (v) => [...new Set(v)].sort();
export function dfRead(text, app) {
    if (text.length > DF.longest)
        return { doc: null, problems: [["", "too_big"]] };
    let d;
    try {
        d = JSON.parse(text);
    }
    catch {
        return { doc: null, problems: [["", "not_json"]] };
    }
    if (!dfObject(d) || d["lynkdev"] !== 1)
        return { doc: null, problems: [["lynkdev", "not_settings"]] };
    const bad = Object.keys(d).filter((k) => !DF_KEYS.includes(k)).map((k) => [k, "unknown"]), out = {}, has = (k) => Object.hasOwn(d, k);
    if (d["app"] !== app)
        bad.push(["app", "other_app"]);
    if (has("permissions")) {
        const v = d["permissions"];
        if (!Array.isArray(v) || !v.length)
            bad.push(["permissions", "list"]);
        else {
            v.forEach((x, i) => { if (typeof x !== "string" || !devScopes([x]).ok)
                bad.push([`permissions[${i}]`, "permission"]);
            else if (v.indexOf(x) < i)
                bad.push([`permissions[${i}]`, "twice"]); });
            out.permissions = dfList(v.filter((x) => typeof x === "string"));
        }
    }
    if (has("team")) {
        const v = d["team"];
        if (!dfObject(v))
            bad.push(["team", "list"]);
        else {
            for (const [k, r] of Object.entries(v))
                if (!/^(?!\.)(?!.*\.\.)[a-z0-9._]{3,30}(?<!\.)$/.test(k))
                    bad.push([`team.${k}`, "person"]);
                else if (r !== "developer" && r !== "viewer")
                    bad.push([`team.${k}`, "role"]);
            out.team = dfByKey(v);
        }
    }
    if (has("places")) {
        const v = d["places"];
        if (!Array.isArray(v))
            bad.push(["places", "list"]);
        else {
            const seen = new Set();
            out.places = [];
            v.forEach((x, i) => {
                const n = dfObject(x) && typeof x["name"] === "string" ? x["name"].trim() : "";
                if (!dfObject(x) || Object.keys(x).some((k) => k !== "name" && k !== "sample") || !n || [...n].length > 50) {
                    bad.push([`places[${i}]`, "name"]);
                    return;
                }
                const s = "sample" in x ? x["sample"] : "shop";
                if (typeof s !== "string" || !Object.hasOwn(DEVELOPERS.practice.samples, s))
                    bad.push([`places[${i}]`, "sample"]);
                if (seen.has(n.toLowerCase()))
                    bad.push([`places[${i}]`, "twice"]);
                seen.add(n.toLowerCase());
                out.places.push({ name: n, sample: String(s) });
            });
            if (v.length > DEVELOPERS.practice.per_app)
                bad.push(["places", "many"]);
        }
    }
    if (has("notices")) {
        const v = d["notices"];
        if (!Array.isArray(v))
            bad.push(["notices", "list"]);
        else {
            const seen = new Set();
            out.notices = [];
            v.forEach((x, i) => {
                const at = `notices[${i}]`;
                if (!dfObject(x) || Object.keys(x).some((k) => !["to", "for", "events", "on"].includes(k)) || typeof x["to"] !== "string") {
                    bad.push([at, "address"]);
                    return;
                }
                const to = x["to"], f = "for" in x ? x["for"] : "practice", env = f === "practice" ? "test" : f === "live" ? "live" : null, on = "on" in x ? x["on"] : true;
                if (!env)
                    bad.push([at, "for"]);
                if (!devDestination(to) && devEndpointProblem(to))
                    bad.push([at, "address"]);
                let ev = x["events"];
                if (!Array.isArray(ev) || !ev.length || ev.some((e) => typeof e !== "string" || !Object.hasOwn(DEV_EVENTS, e))) {
                    bad.push([at, "events"]);
                    ev = [];
                }
                if (typeof on !== "boolean")
                    bad.push([at, "on"]);
                const key = JSON.stringify([env, to]);
                if (seen.has(key))
                    bad.push([at, "twice"]);
                seen.add(key);
                out.notices.push({ for: env, to, events: dfList(ev), on: on });
            });
            if (v.length > DEVELOPERS.webhooks.per_app)
                bad.push(["notices", "many"]);
        }
    }
    if (has("monthly_limit_cents")) {
        const v = d["monthly_limit_cents"];
        if (v !== null && (!Number.isSafeInteger(v) || v < 0))
            bad.push(["monthly_limit_cents", "cents"]);
        out.monthly_limit_cents = v;
    }
    return { doc: out, problems: bad };
}
/** The steps from how the app is to what the file says, in the order they are done; the mark holds them to the state they were shown for. */
export function dfPlan(doc, now, remove) {
    const steps = [], left = [], problems = [], put = (d, what, name, to = null) => { steps.push({ do: d, what, name, to }); }, gone = (what, name, to = null) => { (remove ? steps : left).push({ do: "remove", what, name, to }); };
    const perms = doc.permissions ?? now.permissions, have = new Set([...perms, ...(remove ? [] : now.permissions)]), same = (a, b) => a.for === b.for && a.to === b.to;
    for (const x of perms)
        if (!now.permissions.includes(x))
            put("add", "permission", x);
    for (const [k, r] of Object.entries(doc.team ?? {}))
        if (now.team[k] !== r)
            put(k in now.team ? "change" : "add", "person", k, r);
    for (const x of doc.places ?? [])
        if (!now.places.some((n) => n.toLowerCase() === x.name.toLowerCase()))
            put("add", "place", x.name, x.sample);
    (doc.notices ?? []).forEach((x, i) => {
        if (x.events.some((e) => !have.has(dfScopeOf(e))))
            problems.push([`notices[${i}]`, "events"]);
        const o = now.notices.find((y) => same(x, y));
        if (!o)
            put("add", "notice", x.to, x);
        else if (o.on !== x.on || JSON.stringify(o.events) !== JSON.stringify(x.events))
            put("change", "notice", x.to, x);
    });
    if (doc.monthly_limit_cents !== undefined && doc.monthly_limit_cents !== now.monthly_limit_cents)
        put("change", "limit", "", doc.monthly_limit_cents);
    if (doc.notices)
        for (const x of now.notices)
            if (!doc.notices.some((y) => same(x, y)))
                gone("notice", x.to, x.for);
    if (doc.places)
        for (const x of now.places)
            if (!doc.places.some((y) => y.name.toLowerCase() === x.toLowerCase()))
                gone("place", x);
    if (doc.team)
        for (const k of Object.keys(now.team))
            if (!(k in doc.team))
                gone("person", k);
    if (doc.permissions)
        for (const x of now.permissions)
            if (!doc.permissions.includes(x))
                gone("permission", x);
    return { steps, left, problems, mark: shaHex(sha256(shaUtf8(JSON.stringify(dfSorted([now, steps]))))) };
}
export const dfOwnerOnly = (steps) => steps.some((x) => x.what === "person" || x.what === "limit" || (x.what === "permission" && x.do === "remove"));
export function dfWrite(app, now) {
    return `${JSON.stringify({ lynkdev: 1, app, permissions: now.permissions, team: now.team, places: now.places.map((name) => ({ name })), notices: now.notices.map((x) => ({ to: x.to, for: x.for === "live" ? "live" : "practice", events: x.events, on: x.on })), monthly_limit_cents: now.monthly_limit_cents }, null, 1)}\n`;
}
/** The requests of a batch file, one JSON object a line; every line is looked at before any is sent. */
export function dbLines(text) {
    if (text.length > DB.longest)
        return { rows: [], problems: [[0, "too_big"]] };
    const all = text.split("\n").map((x, i) => [i + 1, x]).filter(([, x]) => x.trim());
    if (!all.length)
        return { rows: [], problems: [[0, "nothing"]] };
    if (all.length > DB.lines)
        return { rows: [], problems: [[0, "many"]] };
    const rows = [], bad = [], seen = new Set();
    for (const [line, x] of all) {
        let d;
        try {
            d = JSON.parse(x);
        }
        catch {
            bad.push([line, "not_json"]);
            continue;
        }
        if (!dfObject(d) || Object.keys(d).some((k) => !["ref", "do", "in", "record", "fields"].includes(k))) {
            bad.push([line, "unknown"]);
            continue;
        }
        const ref = d["ref"];
        if (typeof ref !== "string" || !/^[\w.:-]{1,64}$/.test(ref)) {
            bad.push([line, "ref"]);
            continue;
        }
        if (seen.has(ref)) {
            bad.push([line, "twice"]);
            continue;
        }
        seen.add(ref);
        const act = d["do"], m = /^([a-z]+)\/([a-z_]+)$/.exec(typeof d["in"] === "string" ? d["in"] : "");
        if (act !== "read" && act !== "make" && act !== "change") {
            bad.push([line, "do"]);
            continue;
        }
        const s = m ? devApi(m[1])?.scopes.find((y) => y.slice(0, y.lastIndexOf(".")) === m[2] && devWrites(`${m[1]}:${y}`) === (act !== "read")) : undefined;
        if (!m || !s) {
            bad.push([line, "in"]);
            continue;
        }
        const rec = d["record"] ?? null;
        if ((rec === null) !== (act === "make") || (rec !== null && !(typeof rec === "string" && /^[\w.:-]{1,80}$/.test(rec)))) {
            bad.push([line, "record"]);
            continue;
        }
        const why = act === "read" ? ("fields" in d ? "fields" : null) : devFieldsProblem(d["fields"] ?? {}) ?? (devWrong(`${m[1]}:${s}`, d["fields"], act === "change")?.length ? "wrong_fields" : null);
        if (why) {
            bad.push([line, why]);
            continue;
        }
        rows.push({ line, ref, scope: `${m[1]}:${s}`, method: act === "read" ? "GET" : act === "make" ? "POST" : "PATCH", path: `/v1/${m[0]}${rec ? `/${String(rec)}` : ""}`, fields: d["fields"] ?? null });
    }
    return { rows, problems: bad };
}
const dfNo = (why) => ({ ok: false, why });
/** Both files at work on the practice engine: the developer pages and the command line tool. */
export class LiveFiles {
    X;
    constructor(X) {
        this.X = X;
    }
    may(a, who, what) { return !!a && devMay(this.X.role(a, who) ?? "", what); }
    state(a) { return { permissions: [...a.scopes].sort(), team: dfByKey(Object.fromEntries(a.team.filter((m) => m.role !== "owner").map((m) => [m.person, m.role]))), places: a.places.map((p) => p.doc.name), notices: a.hooks.map((h) => ({ for: h.env, to: h.url, events: h.events, on: h.on === "on" })), monthly_limit_cents: this.X.cap }; }
    write(a) { return dfWrite(a.name, this.state(a)); }
    preview(a, text, remove) {
        const r = dfRead(text, a.name);
        if (!r.doc || r.problems.length)
            return { steps: [], left: [], problems: r.problems, mark: "" };
        const p = dfPlan(r.doc, this.state(a), remove);
        if (p.steps.some((x) => x.what === "notice" && x.do === "add" && x.to.for === "live" && devDestination(x.name)))
            p.problems.push(["notices", "cloud_soon"]);
        return p;
    }
    /** Every step that was shown, or none. The signing secret of a new address is given once, here. */
    apply(id, who, text, mark, remove) {
        const a = this.X.app(id);
        if (!this.may(a, who, "build"))
            return dfNo("rights");
        const p = this.preview(a, text, remove);
        if (p.problems.length)
            return dfNo("file");
        if (p.mark !== mark)
            return dfNo("moved");
        if (dfOwnerOnly(p.steps) && !this.may(a, who, "team"))
            return dfNo("rights");
        const secrets = {};
        let bad = null;
        const go = (r) => { if (!r.ok)
            bad ??= r.why; return r.ok; }, hook = (to, env) => a.hooks.find((h) => h.url === to && h.env === env)?.id ?? "";
        for (const x of p.steps) {
            if (x.what === "permission")
                go(x.do === "add" ? this.X.askMore(id, who, [x.name]) : this.X.askLess(id, who, [x.name]));
            else if (x.what === "person")
                go(this.X.setRole(id, who, x.name, x.to));
            else if (x.what === "limit")
                go(this.X.setCap(x.to));
            else if (x.what === "place")
                go(x.do === "add" ? this.X.newPlace(id, who, x.name, String(x.to)) : this.X.deletePlace(id, who, a.places.find((q) => q.doc.name === x.name)?.id ?? ""));
            else if (x.do === "remove")
                go(this.X.removeHook(id, who, hook(x.name, x.to)));
            else {
                const n = x.to;
                if (x.do === "add") {
                    const r = this.X.addHook(id, who, n.for, x.name, n.events);
                    if (go(r) && r.ok)
                        secrets[x.name] = r.secret;
                }
                const h = hook(x.name, n.for);
                if (x.do === "change")
                    go(this.X.setEvents(id, who, h, n.events));
                if (x.do === "change" || !n.on)
                    go(this.X.switchHook(id, who, h, n.on));
            }
            if (bad)
                return dfNo(bad);
        }
        return { ok: true, done: p.steps.length, secrets };
    }
    /** Checks a whole batch file for one practice place; with a wrong line nothing is kept and nothing runs. */
    start(id, who, place, text) {
        const a = this.X.app(id);
        if (!this.may(a, who, "build"))
            return dfNo("rights");
        if (!this.X.spot(a, place))
            return dfNo("place_gone");
        const r = dbLines(text), bad = [...r.problems, ...r.rows.filter((x) => !a.scopes.includes(x.scope)).map((x) => [x.line, "scope_missing"])].sort((x, y) => x[0] - y[0]);
        if (bad.length)
            return { ok: true, job: null, problems: bad.slice(0, DB.problems_shown) };
        if (a.jobs.filter((j) => j.state === "waiting").length >= DB.waiting_at_once)
            return dfNo("many");
        const job = { id: `job${this.X.next()}`, place, state: "waiting", rows: r.rows.map((x) => ({ ...x, status: null, answer: null })) };
        a.jobs.push(job);
        return { ok: true, job, problems: [] };
    }
    /** The next lines of what waits, until the speed says wait a second. Nothing is sent twice. */
    run(id, who, keep = 5) {
        const a = this.X.app(id);
        if (!this.may(a, who, "build"))
            return 0;
        let n = 0;
        for (const j of a.jobs) {
            if (j.state !== "waiting")
                continue;
            const k = this.X.newKey(id, who, "test", false, { place: j.place });
            if (!k.ok) {
                j.state = "stopped";
                continue;
            }
            for (const x of j.rows) {
                if (x.status !== null)
                    continue;
                const r = this.X.call(k.key, x.scope, "", x.method, x.fields, x.method === "GET" ? "" : `${j.id}-${x.line}`, undefined, x.path), code = r.status >= 400 ? r.body.error.code : "";
                if (code === "too_fast" || code === "day_used_up")
                    break;
                x.status = r.status;
                x.answer = r.body;
                x.fields = null;
                n++;
            }
            this.X.stopKey(id, who, k.id);
            a.keys = a.keys.filter((y) => y.id !== k.id);
            if (j.rows.every((x) => x.status !== null))
                j.state = "done";
        }
        const done = a.jobs.filter((j) => j.state !== "waiting");
        if (done.length > keep)
            a.jobs = a.jobs.filter((j) => !done.slice(0, done.length - keep).includes(j));
        return n;
    }
    stop(id, who, job) { const a = this.X.app(id), j = a?.jobs.find((x) => x.id === job); if (!this.may(a, who, "build"))
        return dfNo("rights"); if (!j)
        return dfNo("gone"); if (j.state === "waiting") {
        j.state = "stopped";
        for (const x of j.rows)
            x.fields = null;
    } return { ok: true }; }
    static results(j) { return j.rows.map((x) => `${JSON.stringify({ ref: x.ref, status: x.status, answer: x.answer })}\n`).join(""); }
}
