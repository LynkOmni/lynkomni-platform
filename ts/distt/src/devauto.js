/** An app's own automations on the page (build section 11): the same rules as core/dev_rules.py (shared cases: contract/vectors/developers.v1.json
 *  rules) and the same running as services/dev_rules.py. When something happens in a business, the app does one thing by itself, once, through
 *  the front door; a live one only for a business that allowed exactly that one. Money, cards, votes and people's work are never touched. */
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_EVENTS, devMay, devWrites } from "./devrules.js";
import { devFieldsProblem, devKind, devKindRule, devKnownKind, devWordsIn } from "./devplaces.js";
import { devWrong } from "./devfields.js";
const DU = DEVELOPERS.rules, DU_NEVER = DU.never, DU_DAY = 86400;
const duKinds = (event) => Object.keys(DEVELOPERS.practice.kinds).filter((k) => { const r = devKindRule(k); return r.new === event || r.change === event; });
const duMakes = (r) => { const k = devKindRule(devKind(r.do) ?? ""); return (r.how === "make" ? k.new : k.change) ?? null; };
/** The things an app may do by itself, out of the permissions a key holds. */
export const duMayDo = (scope) => { const k = devKind(scope); return devWrites(scope) && !DU_NEVER.includes(scope) && k !== null && devKnownKind(k); };
/** What this one makes, followed through the app's other automations: does any of it start this one again? */
function duLoops(r, others) {
    const seen = new Set(), todo = [duMakes(r)];
    while (todo.length) {
        const e = todo.pop();
        if (!e || seen.has(e))
            continue;
        if (e === r.when)
            return true;
        seen.add(e);
        todo.push(...others.filter((o) => o.when === e).map(duMakes));
    }
    return false;
}
export function duProblem(r, scopes, others = []) {
    const n = r.name.trim(), e = DEV_EVENTS[r.when];
    if (!n || [...n].length > 50)
        return "rule_name";
    if (!e || !scopes.includes(`${e.api}:${e.scope}`))
        return "events";
    if (DU_NEVER.includes(r.do))
        return "rule_never";
    if (!scopes.includes(r.do) || !duMayDo(r.do))
        return "scopes";
    if (r.how !== "make" && r.how !== "change")
        return "rule_same";
    const kind = devKind(r.do);
    if (r.how === "change" && (!duKinds(r.when).includes(kind) || devKindRule(kind).fixed))
        return "rule_same";
    if (devFieldsProblem(r.fields) || devWordsIn(r.fields).some((v) => [...v.matchAll(/\{([^{}]*)\}/g)].some((m) => m[1] !== "record" && m[1] !== "event")) || devWrong(r.do, r.fields, r.how === "change")?.length)
        return "rule_fields";
    return duLoops(r, others) ? "rule_loop" : null;
}
export const duBody = (f, record, event) => {
    const put = (v) => (typeof v === "string" ? v.replace(/\{([^{}]*)\}/g, (_, m) => (m === "record" ? record : event)) : Array.isArray(v) ? v.map(put) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)])) : v);
    return put(f);
};
export const duPath = (r, record) => { const [api = "", n = ""] = r.do.split(":"); return `/v1/${api}/${n.slice(0, n.lastIndexOf("."))}${r.how === "change" ? `/${record}` : ""}`; };
export const duWait = (tries) => DU.waits_s[tries - 1] ?? null;
export class LiveRules {
    X;
    /** Listens to what happens in the engine; one listener for each engine. */
    constructor(X) {
        this.X = X;
        X.heard = (a, from, type, record, event, live) => this.hear(a, from, type, record, event, live);
    }
    may(id, who) { const a = this.X.app(id); return a && devMay(this.X.role(a, who) ?? "", "build") ? a : null; }
    /** The keys an automation may work with: a practice place's own, or a live one; never an agent's. */
    keys(a) { return a.keys.filter((k) => this.X.works(k) && (k.env === "live" || k.place !== null) && !a.agents.some((g) => g.id === k.id)); }
    make(id, who, key, doc) {
        const a = this.may(id, who);
        if (!a)
            return { ok: false, why: "rights" };
        const k = this.keys(a).find((x) => x.id === key);
        if (!k)
            return { ok: false, why: "gone" };
        if (a.rules.length >= DU.per_app)
            return { ok: false, why: "many" };
        const why = duProblem(doc, k.scopes, a.rules);
        if (why)
            return { ok: false, why };
        const rule = { ...doc, name: doc.name.trim(), id: `ru${this.X.next()}`, key, on: true, yes: [], runs: [] };
        a.rules.push(rule);
        return { ok: true, rule };
    }
    one(id, who, rid) { const a = this.may(id, who); return !a ? "rights" : a.rules.find((r) => r.id === rid) ?? "gone"; }
    set(id, who, rid, on) { const r = this.one(id, who, rid); if (typeof r === "string")
        return { ok: false, why: r }; r.on = on; if (!on)
        this.drop(r, () => true, "app_stopped"); return { ok: true }; }
    remove(id, who, rid) { const r = this.one(id, who, rid); if (typeof r === "string")
        return { ok: false, why: r }; const a = this.X.app(id); a.rules = a.rules.filter((x) => x !== r); return { ok: true }; }
    drop(r, which, code) { for (const x of r.runs)
        if (x.state === "waiting" && which(x)) {
            x.state = "failed";
            x.code = code;
        } }
    live(a, r) { return a.keys.find((k) => k.id === r.key)?.env === "live"; }
    /** The business's own yes or no to this one automation; the permissions it uses come first, each by its own name. */
    allow(business, id, rid, yes) {
        const a = this.X.app(id), r = a?.rules.find((x) => x.id === rid), e = r && DEV_EVENTS[r.when];
        if (!a || !r || !e || !this.live(a, r))
            return { ok: false, why: "gone" };
        const g = this.X.gives(business, id);
        if (yes && (!g.has(`${e.api}:${e.scope}`) || !g.has(r.do)))
            return { ok: false, why: "rule_first" };
        r.yes = r.yes.filter((b) => b !== business);
        if (yes)
            r.yes.push(business);
        else
            this.drop(r, (x) => x.from === business, "no_consent");
        return { ok: true };
    }
    hear(a, from, type, record, event, live) {
        const t = this.X.now();
        for (const r of a.rules) {
            const k = a.keys.find((x) => x.id === r.key);
            if (!r.on || r.when !== type || !k || (k.env === "live") !== live || (live ? !r.yes.includes(from) : k.place !== from) || r.runs.some((x) => x.event === event && x.from === from))
                continue;
            const most = r.runs.filter((x) => x.from === from && Math.floor(x.at / DU_DAY) === Math.floor(t / DU_DAY)).length >= DU.runs_a_day;
            r.runs.push({ id: `rr${this.X.next()}`, from, event, record, state: most ? "failed" : "waiting", tries: 0, next: t, code: most ? "rule_day" : "", made: "", at: t });
        }
    }
    /** Does what is due, and what that starts in turn; a passing failure waits for its next turn. */
    run() {
        const X = this.X;
        let done = 0;
        for (let turn = 0; turn < DU.per_app; turn++) {
            const due = X.apps.flatMap((a) => a.rules.flatMap((r) => r.runs.filter((x) => x.state === "waiting" && x.next <= X.now()).map((x) => ({ a, r, x }))));
            if (!due.length)
                break;
            for (const { a, r, x } of due) {
                const e = DEV_EVENTS[r.when], live = this.live(a, r), t = X.now(), off = live && !X.gives(x.from, a.id).has(`${e.api}:${e.scope}`);
                const got = off ? null : X.call("", r.do, x.from, r.how === "make" ? "POST" : "PATCH", duBody(r.fields, x.record, x.event), `${r.id}:${x.event}`, undefined, duPath(r, x.record), r.key);
                x.tries++;
                const code = !got ? "no_consent" : got.status < 400 ? "" : got.body.error.code, wait = DU.passing.includes(code) ? duWait(x.tries) : null;
                x.code = code;
                if (!code) {
                    x.state = "done";
                    const b = got.body;
                    x.made = b.id ?? b.made ?? "";
                    done++;
                }
                else if (wait)
                    x.next = t + wait;
                else
                    x.state = "failed";
            }
        }
        return done;
    }
}
