// Partner Hub Connect (PROVIDER DIRECTORY UPDATE, master blueprint 105; build table 105.7): the staff screen at
// staff.lynkomni.com/partner-hub/connect that connects a provider to a slot in a country. The steps are the same as
// services/partner_connections.py (the reference); contract/vectors/partnerhub.v1.json decides when they disagree
// (python3 tools/partnerhub_vectors.py). Keys go to the secret store at once: this part keeps only their references and
// never shows or returns a key. Only partner managers, security reviewers and the owner act; every step is audited.
/** The value for one country in a slot's packed cells. */
function cellOf(s, country) {
    const c = country.toUpperCase();
    for (const [v, codes] of Object.entries(s.cells))
        for (let i = 0; i < codes.length; i += 2)
            if (codes.slice(i, i + 2) === c)
                return v;
    return null;
}
/** The countries a slot applies to, in code order. */
export function slotCountries(s) {
    const out = [];
    for (const codes of Object.values(s.cells))
        for (let i = 0; i < codes.length; i += 2)
            out.push(codes.slice(i, i + 2));
    return out.sort();
}
/** What the directory says for a slot in a country: providers widest coverage first, else the country's authority, else why. */
export function find(data, slot, country) {
    const s = data.slots.find((x) => x.id === slot);
    const cell = s ? cellOf(s, country) : null;
    if (cell === null)
        return { kind: "none" }; // the slot does not apply in this country
    if (cell.startsWith("A"))
        return { kind: "authority", name: data.authorities[Number(cell.slice(1))] ?? "" };
    if (cell.startsWith("G:"))
        return { kind: "gap", reason: cell.slice(2) };
    return { kind: "providers", providers: cell.split(".").map((i) => data.providers[Number(i)]).filter((p) => !!p) };
}
/** The ready request to send to a provider, the same words as providers/directory.py request_pack: in English, the language of
 *  business with providers; it never carries a key, a person's name or a price. */
/** Who asks: the registered company and its product (providers/directory.v1.json requester; owner, 2026-12-01). */
export const REQUESTER = { company: "CruxOmni Group", product: "LynkOmni" };
export function requestMessage(p, s, country) {
    const asks = [...new Set([...p.ask, ...s.needs])];
    const c = country.toUpperCase(), { company, product } = REQUESTER;
    const message = [`Subject: ${company} integration request: ${product} with ${p.name} for ${s.name} (${c})`, "",
        `${company} would like to connect its product ${product} to ${p.name} for ${s.name} in ${c}.`, "Please share:", ...asks.map((a) => `- ${a}`), "",
        `${company} can provide its company registration, the licences held by its partners, a security questionnaire and its webhook addresses.`].join("\n");
    return { asks, message };
}
/** Where a key lives in the secret store (providers/connect.py secret_ref). Records keep this, never the key. */
export const secretRef = (provider, env, name, country) => `secret://providers/${country ? `${provider}/${country}` : provider}/${env}/${name}`;
/** Whether a typed value has its box's form (providers/ways.py good). */
export function formOk(R, kind, v) {
    const form = R.forms[kind];
    if (!form || !new RegExp(`^(?:${form})$`).test(v))
        return false;
    if (kind === "port")
        return Number(v) <= 65535;
    if (kind === "https" || kind === "wss") {
        const [name = "", port] = v.split("://")[1].split("/")[0].split(":");
        return new RegExp(`^(?:${R.forms["host"]})$`).test(name) && (port === undefined || formOk(R, "port", port));
    }
    return true;
}
/** The connection steps, the same as services/partner_connections.py. Refusals come back as { error: code }. */
export class HubConnections {
    R;
    providers;
    clock;
    built;
    closed;
    conns = [];
    log = [];
    next = 1;
    /** Is a needed paper of this connection still missing? The page sets it from ts/src/partnerwatch.ts. */
    lacking = null;
    constructor(R, providers, clock = () => Date.now(), built = () => false, closed = () => null) {
        this.R = R;
        this.providers = providers;
        this.clock = clock;
        this.built = built;
        this.closed = closed;
    }
    /** Providers staff added themselves: they are not in the directory. */
    own = [];
    provider(id) { return this.own.find((p) => p.id === id) ?? this.providers(id); }
    ownFor(slot, country) { return this.own.filter((p) => p.slot === slot && p.country === country.toUpperCase()); }
    addProvider(staff, role, name, docs, slot, country, known = []) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const n = name.trim(), d = docs.trim(), c = country.toUpperCase(), shut = this.closed(slot, c);
        if (shut)
            return { error: shut === "sanctions" ? "not_offered" : "not_provided" };
        if (!n || [...n].length > 80 || !formOk(this.R, "https", d))
            return { error: "bad_value" };
        const old = [...known, ...this.ownFor(slot, c)].find((p) => p.name.toLowerCase() === n.toLowerCase());
        if (old)
            return { provider: old.id, again: true };
        const id = `own-${this.own.length + 1}`;
        this.own.push({ id, name: n, slots: [slot], slot, country: c, countries: 1, route: "apply", sandbox: "on_request", cost: "paid", signup: null, docs: d, connector: null, keys: [], ask: [], ways: this.R.ways.map((w) => w.id), auth: null });
        this.audit(0, staff, "add_provider", `${id} ${slot} ${c}`);
        return { provider: id, again: false };
    }
    /** Every box of a connection: a connector's own keys, or the boxes of the chosen way. */
    boxes(id) {
        const c = this.get(id), p = c && this.provider(c.provider);
        if (!c || !p)
            return [];
        if (p.connector)
            return p.keys.map((k) => ({ id: k, kind: "secret" }));
        const w = this.R.ways.find((x) => x.id === c.way);
        if (!w)
            return [];
        return w.auth ? [...w.fields, ...(this.R.auth[c.auth] ?? []).filter((f) => !w.fields.some((x) => x.id === f.id))] : w.fields;
    }
    needed(id) { return this.boxes(id).filter((f) => !f.optional).map((f) => f.id); }
    /** Another way starts the keys and the test again, so nothing proved one way counts for another. */
    chooseWay(staff, role, id, way, auth) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const c = this.get(id);
        if (!c)
            return { error: "no_connection" };
        if (c.step === "unplugged")
            return { error: "unplugged" };
        const p = this.provider(c.provider), a = auth ?? p.auth ?? "bearer_secret";
        if (p.connector || !p.ways.includes(way) || !this.R.auth[a] || (p.auth && a !== p.auth))
            return { error: "wrong_way" };
        Object.assign(c, { way, auth: a, refs: {}, testOk: false, liveOk: false, contractRef: null, approvals: [], step: "requested" });
        this.audit(id, staff, "choose_way", way);
        return { step: "requested", keys_needed: this.needed(id) };
    }
    audit(conn, staff, action, detail = "") { this.log.push({ conn, staff, action, detail, at: this.clock() }); }
    allowed(staff, role) { return !!staff && this.R.roles.includes(role); }
    get(id) { return this.conns.find((c) => c.id === id); }
    start(staff, role, provider, slot, country) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const p = this.provider(provider);
        if (!p || !p.slots.includes(slot) || (provider.startsWith("own-") && !this.ownFor(slot, country).includes(p)))
            return { error: "not_provided" };
        const c = { id: this.next++, provider, slot, country: country.toUpperCase(), step: "requested", refs: {}, testOk: false, liveOk: false, contractRef: null, approvals: [], way: p.ways[0] ?? "", auth: p.auth ?? "bearer_secret" };
        this.conns.push(c);
        this.audit(c.id, staff, "start", `${provider} ${slot} ${c.country}`);
        return { connection: c.id, step: "requested", keys_needed: this.needed(c.id) };
    }
    /** Each value goes to the secret store at once (here: dropped on the spot); only its reference is kept. */
    addKeys(staff, role, id, env, values) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const c = this.get(id);
        if (!c)
            return { error: "no_connection" };
        if (c.step === "unplugged")
            return { error: "unplugged" };
        const kinds = new Map(this.boxes(id).map((f) => [f.id, f.kind]));
        const refs = { ...(c.refs[env] ?? {}) };
        for (const [name, value] of Object.entries(values)) {
            if (!kinds.has(name))
                return { error: "unknown_key" };
            if (!value)
                return { error: "empty_key" };
            if (!formOk(this.R, kinds.get(name), value))
                return { error: "bad_value" };
            refs[name] = secretRef(c.provider, env, name, c.country);
        }
        c.refs[env] = refs;
        c.liveOk = c.liveOk && env !== "live";
        if (c.step === "requested")
            c.step = "keys_added";
        this.audit(id, staff, "add_keys", `${env}: ${Object.keys(values).sort().join(", ")}`);
        return { step: c.step, keys: Object.keys(refs).sort() };
    }
    /** The ready-made connector's harmless test call; answer is what the provider's environment said. */
    test(staff, role, id, env, answer) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const c = this.get(id);
        if (!c)
            return { error: "no_connection" };
        if (c.step === "unplugged")
            return { error: "unplugged" };
        const refs = c.refs[env] ?? {};
        const missing = this.needed(id).filter((n) => !(n in refs));
        if (missing.length)
            return { ok: false, detail: "keys_missing", missing };
        if (env === "test" && answer.ok) {
            c.testOk = true;
            if (c.step === "requested" || c.step === "keys_added")
                c.step = "test_passed";
        }
        if (env === "live")
            c.liveOk = answer.ok;
        this.audit(id, staff, "test", `${env}: ${answer.detail}`);
        return { ok: answer.ok, detail: answer.detail };
    }
    contract(staff, role, id, ref) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const c = this.get(id);
        if (!c)
            return { error: "no_connection" };
        if (!c.testOk)
            return { error: "test_first" };
        if (!ref)
            return { error: "contract_ref_missing" };
        c.contractRef = ref;
        c.step = "contract_signed";
        c.approvals = [];
        this.audit(id, staff, "contract", ref);
        return { step: "contract_signed" };
    }
    /** Two different people approve going live; the live keys must have passed their own test. */
    approve(staff, role, id) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        const c = this.get(id);
        if (!c)
            return { error: "no_connection" };
        if (c.step !== "contract_signed")
            return { error: "contract_first" };
        if (!this.isBuilt(c))
            return { error: "mapping_first" };
        if (!c.liveOk)
            return { error: "live_test_first" };
        if (this.lacking?.(id))
            return { error: "papers_first" };
        if (c.approvals.includes(staff))
            return { error: "same_person" };
        c.approvals = [...c.approvals, staff];
        c.step = c.approvals.length >= 2 ? "live" : "contract_signed";
        this.audit(id, staff, "approve", c.step);
        return { step: c.step, approvals: c.approvals.length };
    }
    /** Revokes the keys and ends the connection; requests already sent are finished by the provider. */
    unplug(staff, role, id, reason) {
        if (!this.allowed(staff, role))
            return { error: "not_staff" };
        if (!reason)
            return { error: "reason_missing" };
        const c = this.get(id);
        if (!c)
            return { error: "no_connection" };
        const revoked = Object.values(c.refs).reduce((n, r) => n + Object.keys(r ?? {}).length, 0);
        c.step = "unplugged";
        c.liveOk = false;
        c.refs = {};
        this.audit(id, staff, "unplug", reason);
        return { step: "unplugged", revoked };
    }
    /** LynkOmni's own steps for the service run on this provider: a ready-made connector, or the slot's real adapter. */
    isBuilt(c) { return !!this.provider(c.provider)?.connector || this.built(c.slot); }
    isLive(slot, country) { return this.conns.some((c) => c.slot === slot && c.country === country && c.step === "live"); }
    /** What the screen shows: never a key, only which keys are added. */
    view(id) {
        const c = this.get(id);
        if (!c)
            return null;
        const keys = {};
        for (const [env, r] of Object.entries(c.refs))
            keys[env] = Object.keys(r ?? {}).sort();
        return { step: c.step, keys, test_ok: c.testOk, live_ok: c.liveOk, contract: !!c.contractRef, approvals: c.approvals.length, way: this.provider(c.provider)?.connector ? null : c.way, built: this.isBuilt(c) };
    }
    auditOf(id) { return this.log.filter((l) => l.conn === id); }
}
export const PARTS = ["find", "request", "keys", "test", "contract", "approve", "live"];
export function partsOf(c) {
    const out = Object.fromEntries(PARTS.map((p) => [p, "later"]));
    if (!c) {
        out.find = "now";
        return out;
    }
    out.find = "done";
    out.request = "done";
    const testKeys = Object.keys(c.refs.test ?? {}).length > 0;
    out.keys = testKeys ? "done" : "now";
    out.test = c.testOk ? "done" : testKeys ? "now" : "later";
    out.contract = c.contractRef ? "done" : c.testOk ? "now" : "later";
    out.approve = c.step === "live" || c.step === "unplugged" ? "done" : c.contractRef ? "now" : "later";
    out.live = c.step === "live" ? "now" : c.step === "unplugged" ? "done" : "later";
    return out;
}
