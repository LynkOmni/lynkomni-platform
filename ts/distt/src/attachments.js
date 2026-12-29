/** The attachment engine (ATTACH UPDATE, master blueprint 94; build section 6): the TypeScript port of core/attachments.py, checked
 *  against contract/vectors/attachments.v1.json. The register travels in ts/src/attachments.generated.ts (python3
 *  tools/attachment_vectors.py). Pure rules: the + menu a person sees, what a file is by its bytes, whether it may go, how it travels in
 *  pieces, its badges, whether it was sent before, its versions, and when a request for files is done. */
const AT_STRICT = ["allow", "warn", "hold", "refuse"];
const AT_JUDGED = { allow: "safe", warn: "warned", hold: "held", refuse: "refused" };
const AT_MB = 1024 * 1024;
const AT_ANY = ["raw", "ai", "stl", "tar", "mobi", "aac"]; // kinds with no signature of their own
/** The + menu for a place and a role, in the register's group order; the view sorts each group A to Z in the reader's language. */
export function attachMenu(R, o) {
    return R.groups.flatMap((g) => R.items.filter((i) => i.group === g && i.places.includes(o.place) && i.roles.includes(o.role) && o.built.includes(i.build_section)
        && (!i.needs || o.has.includes(i.needs)) && (o.online || i.offline !== "not_offered"))
        .map((i) => ({ id: i.id, group: g, state: o.online || i.offline === "queued" || i.offline === "works" ? "ready" : "waits" })));
}
/** The last ending of a name in small letters, or "". */
export function fileExt(name) {
    const base = (name.replace(/\\/g, "/").split("/").pop() ?? "").replace(/[. ]+$/, ""), i = base.lastIndexOf(".");
    return i > 0 ? base.slice(i + 1).toLowerCase() : "";
}
export const fileFamily = (R, name) => R.families.find((f) => f.ext.includes(fileExt(name)))?.id ?? "unknown";
/** What a file's picture shows: its family, its band and the short name printed on it. */
export function fileTile(R, name) {
    const family = fileFamily(R, name);
    return { family, band: R.families.find((f) => f.id === family).band, short: family === "unknown" ? "FILE" : fileExt(name).toUpperCase().slice(0, 5) };
}
/** What the first bytes say: "program", a kind of the register, "text", or null. */
export function kindOfBytes(R, head) {
    const h = head.subarray(0, 64), x = Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
    const hit = R.signatures.find(([, sig, at]) => x.slice(at * 2, at * 2 + sig.length) === sig);
    if (hit)
        return hit[0];
    if (R.programs.some((p) => x.startsWith(p)))
        return "program";
    if (!h.length)
        return null;
    if (x.startsWith("fffe") || x.startsWith("feff"))
        return "text";
    return h.some((b) => (b < 32 && b !== 9 && b !== 10 && b !== 13) || b === 127) ? null : "text";
}
/** The rules in force: LynkOmni's own, or the business's where it is stricter. */
export function attachPolicy(R, own = null) {
    const base = { macros: R.policy.macros, active: R.policy.active, archive: R.policy.archive };
    for (const k of ["macros", "active", "archive"]) {
        const v = AT_STRICT.indexOf((own?.[k] ?? ""));
        if (v > AT_STRICT.indexOf(base[k]))
            base[k] = AT_STRICT[v];
    }
    return base;
}
export const attachLimitMb = (R, role, tier = null) => (role === "staff" ? R.limits_mb.staff[tier ?? "free"] : R.limits_mb.person);
/** Whether a file may go, with the first reason that applies, strictest first (core/checks.py attachment.scan says what it means). */
export function judgeFile(R, name, head, size, limitMb, own = null) {
    const by = (step, why) => ({ result: AT_JUDGED[step], why: step === "allow" ? null : why });
    if (size <= 0)
        return { result: "refused", why: "empty" };
    const k = kindOfBytes(R, head), e = fileExt(name), p = attachPolicy(R, own), known = Object.values(R.holds).some((v) => v.includes(e));
    if (k === "program" && !(R.risky.active.includes(e) && head[0] === 0x23 && head[1] === 0x21))
        return { result: "refused", why: "program" };
    if (fileFamily(R, name) === "app")
        return { result: "refused", why: "program" };
    if (known && k !== null && R.holds[k] && !R.holds[k].includes(e))
        return { result: "held", why: "mismatch" };
    if (known && k === null && !AT_ANY.includes(e))
        return { result: "held", why: "mismatch" };
    if (R.risky.macros.includes(e))
        return by(p.macros, "macros");
    if (size > limitMb * AT_MB)
        return { result: "refused", why: "too_big" };
    if (R.risky.active.includes(e))
        return by(p.active, "active");
    if (R.risky.archive.includes(e))
        return by(p.archive, "archive");
    return { result: "safe", why: null };
}
export const attachPieces = (R, size) => Math.max(1, Math.ceil(size / (R.upload.piece_kb * 1024)));
/** Where an upload stands: the next pieces, the whole percent, done, and the wait after failed tries (null: a person taps Retry). */
export function uploadState(R, size, got, failed = 0) {
    const n = attachPieces(R, size), have = new Set(got.filter((g) => g >= 0 && g < n)), next = [];
    for (let i = 0; i < n && next.length < R.upload.parallel; i++)
        if (!have.has(i))
            next.push(i);
    const stop = failed >= R.upload.tries;
    return { pieces: n, next: stop ? [] : next, percent: Math.floor((have.size * 100) / n), done: next.length === 0, wait_s: stop ? null : failed ? R.upload.wait_s[failed - 1] : 0 };
}
export const asksWifi = (R, size, wifi, chosen) => chosen && !wifi && size > R.upload.wifi_only_over_mb * AT_MB;
/** The badges a file carries, in the register's order. today and until are whole days since 1970. */
export function fileBadges(R, f, today) {
    const on = { uploading: f.uploading, held: f.result === "held", safe: (f.result === "safe" || f.result === "warned") && !f.uploading && f.scan !== "not_scanned", view_only: f.view_only, no_download: f.no_download,
        ends_soon: f.until !== undefined && f.until - today >= 0 && f.until - today <= R.ends_soon_days, signed: f.signed, sealed: f.sealed, kept_offline: f.kept_offline, new_version: (f.version ?? 1) > 1 && !f.replaced, replaced: f.replaced };
    return R.badges.filter((b) => on[b]);
}
/** The newest earlier sending of the very same file in this conversation, or null. */
export function sentBefore(sha256, sent) {
    const hits = sent.filter((s) => s.sha256 === sha256).map((s) => s.at);
    return hits.length ? Math.max(...hits) : null;
}
/** Files of one conversation with new versions in their place; a file is replaced once, and a chain never goes round. */
export function fileVersions(files) {
    const by = new Map(files.map((f) => [f.id, f])), nxt = new Set();
    for (const f of files)
        if (f.replaces !== undefined) {
            if (!by.has(f.replaces) || nxt.has(f.replaces) || f.replaces === f.id)
                throw new Error("a new version replaces one file of this conversation, once");
            nxt.add(f.replaces);
        }
    return files.map((f) => {
        let n = 1, cur = f;
        const seen = new Set([f.id]);
        while (cur.replaces !== undefined) {
            cur = by.get(cur.replaces);
            if (seen.has(cur.id))
                throw new Error("versions never go round");
            seen.add(cur.id);
            n += 1;
        }
        return { id: f.id, version: n, replaced: nxt.has(f.id) };
    });
}
/** Where a request for files stands: a thing counts only when its file passed its check; a refused one is asked for again. */
export function fileRequestState(R, r) {
    if (!r.needs.length || r.needs.length > R.requests.max_items || new Set(r.needs).size !== r.needs.length)
        throw new Error("a request names one to ten different things");
    const left = r.needs.filter((n) => !["safe", "warned", "held"].includes(r.got[n] ?? "")), again = left.filter((n) => r.got[n] === "refused");
    const state = r.cancelled ? "cancelled" : !left.length ? (r.needs.some((n) => r.got[n] === "held") ? "looking" : "done") : r.until !== undefined && r.until !== null && r.today >= r.until ? "ended" : left.length < r.needs.length ? "partly" : "asked";
    return { state, left, again, remind: (state === "asked" || state === "partly") && R.requests.remind_days.includes(r.today - r.asked) };
}
/** Why these facts may not go with a request to LynkSupport, or an empty list. */
export function contextProblems(R, kind, facts, consent = false) {
    if (kind !== "device_details" && kind !== "this_screen" && kind !== "pick_payment")
        return ["kind"];
    const out = [], keys = Object.keys(facts).sort();
    if (!keys.length)
        out.push("empty");
    if (R.items.find((i) => i.id === kind).consent && !consent)
        out.push("consent");
    for (const k of keys) {
        const v = facts[k];
        if (!R.context[kind].includes(k)) {
            out.push(k);
            continue;
        }
        if (k === "errors") {
            if (!Array.isArray(v) || v.length > R.context.max_errors || !v.every((x) => typeof x === "string" && /^[A-Z0-9_-]{1,24}$/.test(x)))
                out.push(k);
        }
        else if (typeof v !== "string" || !v.length || [...v].length > R.context.max_letters || !/^[^<>{}\\?&=]+$/.test(v) || (v.replace(/[^0-9]/g, "").length >= 13 && k !== "record" && k !== "payment") || (k === "address" && !/^[a-z0-9./_-]{1,80}$/.test(v)))
            out.push(k);
    }
    return out;
}
/** What a card number found in this file means: refuse it, ask the sender, or null when the file is not read as text. */
export const secretRule = (R, name) => { const e = fileExt(name); return R.secrets.refuse.includes(e) ? "refuse" : R.secrets.ask.includes(e) ? "ask" : null; };
