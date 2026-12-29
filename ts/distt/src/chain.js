/** Contract v1 canonical serialization and hash chain. Must match the Python reference byte for byte. */
import { createHash } from "node:crypto";
export function canonical(v) {
    if (typeof v === "number" && !Number.isInteger(v))
        throw new Error("floating point numbers are not allowed in events");
    if (v === null || typeof v !== "object")
        return JSON.stringify(v);
    if (Array.isArray(v))
        return `[${v.map(canonical).join(",")}]`;
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
}
export function signingBytes(evt, stampKeys) {
    const skip = new Set([...stampKeys, "signature"]), body = {};
    for (const [k, v] of Object.entries(evt))
        if (!skip.has(k))
            body[k] = v;
    return canonical(body);
}
export const eventHash = (evt, stampKeys) => createHash("sha256").update(signingBytes(evt, stampKeys)).digest("hex");
/** Returns the index of the first event that breaks the chain, or -1 if the whole stream is intact. */
export function verifyChain(events, stampKeys) {
    let prev = "GENESIS";
    for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e["device_seq"] !== i + 1 || e["prev_hash"] !== prev)
            return i;
        prev = eventHash(e, stampKeys);
    }
    return -1;
}
