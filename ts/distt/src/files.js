/** LynkFiles' rules (SIX SERVICES UPDATE, master blueprint 69.7; section 4 step E3): the TypeScript port of core/files.py,
 *  checked against contract/vectors/files.v1.json. The register travels in ts/src/files.generated.ts (python3 tools/files_vectors.py).
 *  A file's type comes from its bytes; signers follow their order; a share link opens only while it may; a verification code
 *  shows nothing about who signed. */
const FL_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // the Lynk Alphabet (core/queue_tickets.py)
const GB = 1024 ** 3;
const hex = (b) => Array.from(b.subarray(0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
export function sniff(F, data) {
    const head = hex(data);
    if (F.content.blocked_starts.some((b) => head.startsWith(b)))
        return "blocked";
    for (const [name, magic] of Object.entries(F.content.allowed)) {
        if (!magic || !head.startsWith(magic))
            continue;
        const also = F.content.inside[name]; // RIFF is also sound and film: a picture says WEBP further in
        if (!also || head.slice(also.at * 2, also.at * 2 + also.hex.length) === also.hex)
            return name;
    }
    let text;
    try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    }
    catch {
        return null;
    }
    for (const ch of text) {
        const c = ch.codePointAt(0);
        if (!("\t\n\r".includes(ch) || (c >= 32 && c !== 127)))
            return null;
    }
    return "text";
}
export function nextSigners(F, order, signers, signed, declined = []) {
    if (!F.signing.orders.includes(order))
        throw new Error("unknown order");
    if (declined.some((d) => signers.includes(d)))
        return [];
    const left = signers.filter((s) => !signed.includes(s));
    return order === "in_order" ? left.slice(0, 1) : left;
}
export function signRequestState(signers, signed, declined = [], expired = false, cancelled = false) {
    if (cancelled)
        return "cancelled";
    if (declined.some((d) => signers.includes(d)))
        return "declined";
    const done = signers.filter((s) => signed.includes(s));
    if (done.length === signers.length)
        return "completed";
    if (expired)
        return "expired";
    return done.length ? "partly_signed" : "sent";
}
export function shareOpen(link, now, password = null) {
    if (link.stopped)
        return [false, "stopped"];
    if (now >= link.until)
        return [false, "expired"];
    if (link.password_set && password !== true)
        return [false, "password"];
    return [true, null];
}
export const shareDaysOk = (F, days) => typeof days === "number" && Number.isInteger(days) && days >= 1 && days <= F.sharing.max_days;
export function formatCode(F, n) {
    const g = F.signing.code_groups, len = F.signing.code_group_length, base = BigInt(FL_ALPHABET.length);
    const chars = [];
    for (let i = 0; i < g * len; i++) {
        chars.push(FL_ALPHABET[Number(n % base)]);
        n /= base;
    }
    const s = chars.reverse().join("");
    const out = [];
    for (let i = 0; i < s.length; i += len)
        out.push(s.slice(i, i + len));
    return out.join("-");
}
export function codeOk(F, code) {
    if (typeof code !== "string")
        return false;
    const parts = code.toUpperCase().split("-");
    return parts.length === F.signing.code_groups && parts.every((p) => p.length === F.signing.code_group_length && [...p].every((ch) => FL_ALPHABET.includes(ch)));
}
export function fits(used, add, storageGb, extra100Gb = 0) {
    if (storageGb === null)
        return true;
    return used + add <= (storageGb + 100 * extra100Gb) * GB;
}
export function levelPartner(F, level) {
    const l = F.signing.levels[level];
    if (!l)
        throw new Error("unknown signing level");
    return l.partner;
}
