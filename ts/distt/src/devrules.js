/** LynkDev's rules on the page (blueprint 50 and 92; catalog/developers.v1.json): the port of core/developers.py. Shared cases:
 *  contract/vectors/developers.v1.json (python3 tools/developers_vectors.py after a change to either). Whole numbers only. */
import { DEVELOPERS } from "./developers.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
export const DEV_EVENTS = Object.fromEntries(DEVELOPERS.events.map((e) => [e.type, e]));
export const devApi = (id) => DEVELOPERS.apis.find((a) => a.id === id);
export const devMay = (role, what) => (DEVELOPERS.roles[role] ?? []).includes(what);
/** Every permission by its API and its own name; a wildcard is never accepted. */
export function devScopes(scopes) {
    if (!scopes.length)
        return { ok: false, code: "unknown_scope" };
    for (const s of scopes) {
        const i = s.indexOf(":"), api = devApi(i < 0 ? s : s.slice(0, i));
        if (!api)
            return { ok: false, code: "unknown_api" };
        if (i < 0 || !api.scopes.includes(s.slice(i + 1)))
            return { ok: false, code: "unknown_scope" };
    }
    return { ok: true, scopes: [...new Set(scopes)].sort() };
}
/** Reading, or anything more; a name that is not plainly reading counts as writing. */
export const devWrites = (scope) => !["read", "check", "events", "webhooks"].includes(scope.slice(Math.max(scope.lastIndexOf("."), scope.lastIndexOf(":")) + 1));
/** Is this a number address on the public internet? Null when it is not a number address at all. */
function devPublicIp(host) {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!m)
        return host.includes(":") ? false : null; // a six-group address is only checked in the cloud; here it is refused
    const [a = 0, b = 0, c = 0, d = 0] = m.slice(1).map(Number);
    if (a > 255 || b > 255 || c > 255 || d > 255)
        return false;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (a === 203 && b === 0 && c === 113));
}
/** Why an address may not receive notices, or null. The cloud looks the name up as well, now and before every send. */
/** The kind of the developer's own cloud place an address names (queue, bus, stream, topic, hub), or null for a web address. */
export function devDestination(url) { return DEVELOPERS.destinations.kinds.find((k) => new RegExp(k.form).test(url))?.id ?? null; }
export function devEndpointProblem(url) {
    let u;
    try {
        u = new URL(url);
    }
    catch {
        return /^https:\/\//i.test(url) ? "not_an_address" : "needs_https";
    }
    if (u.protocol !== "https:" || !u.hostname)
        return "needs_https";
    if (u.username || u.password)
        return "no_sign_in_inside";
    if (u.hash)
        return "no_fragment";
    if (u.port)
        return "wrong_port";
    const host = u.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, ""), ip = devPublicIp(host);
    if (ip !== null)
        return ip ? null : "private_place";
    return !host.includes(".") || /\.(local|internal|localhost|home\.arpa)$/.test(host) ? "private_place" : null;
}
function devHmac(key, text) {
    let k = shaUtf8(key);
    if (k.length > 64)
        k = sha256(k);
    const pad = (x) => Uint8Array.from({ length: 64 }, (_, i) => (k[i] ?? 0) ^ x), join = (a, b) => { const r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };
    return shaHex(sha256(join(pad(0x5c), sha256(join(pad(0x36), shaUtf8(text))))));
}
export const devSign = (secrets, at, body) => [`t=${at}`, ...secrets.map((s) => `v1=${devHmac(s, `${at}.${body}`)}`)].join(",");
export function devVerify(secret, header, body, now) {
    const parts = header.split(",").filter((p) => p.includes("=")).map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]);
    const at = parts.find(([k]) => k === "t")?.[1] ?? "";
    if (!/^[0-9]+$/.test(at) || Math.abs(now - Number(at)) > DEVELOPERS.webhooks.tolerance_s)
        return false;
    const want = devHmac(secret, `${at}.${body}`);
    return parts.some(([k, v]) => k === "v1" && v === want);
}
/** When a notice that failed `tries` times is sent again, or null once its three days are over. */
export function devNextTry(first, tries) {
    const w = DEVELOPERS.webhooks.waits_s;
    if (tries >= w.length)
        return null;
    const at = first + w.slice(0, tries + 1).reduce((a, b) => a + b, 0);
    return at - first <= DEVELOPERS.webhooks.give_up_hours * 3600 ? at : null;
}
/** What a log may keep: every secret-looking field is hidden, however deep it sits. */
export function devClean(v) {
    if (Array.isArray(v))
        return v.map(devClean);
    if (v && typeof v === "object")
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, DEVELOPERS.logs.never.includes(k.toLowerCase().replace(/-/g, "_")) ? "hidden" : devClean(x)]));
    return typeof v === "string" && /lk_(test|live)_|lkwh_/.test(v) ? "hidden" : v;
}
export const devCost = (units, included, per1000, discountBps = 0) => { const top = BigInt(Math.max(0, units - included)) * BigInt(per1000) * BigInt(10000 - discountBps), den = 10000000n; return Number((2n * top + den) / (2n * den)); };
export const devCrossed = (before, after, limit) => (limit ? DEVELOPERS.alerts_percent.filter((p) => before * 100 < p * limit && p * limit <= after * 100) : []);
