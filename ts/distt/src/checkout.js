/** LynkCart's rules (SERVICES UPDATE, blueprint 67.10) and LynkRecover's Fix my payment (67.9) on a device: the TypeScript
 *  port of core/checkout.py, on catalog/checkout.v1.json (checkout.generated.ts). contract/vectors/checkout.v1.json proves both
 *  agree. Money is whole minor units; nothing here asks a provider, and a payment counts only on the provider's answer, which
 *  the cloud alone writes. */
import { CHECKOUT } from "./checkout.generated.js";
const CKO_KINDS = CHECKOUT.kinds;
export const CK_DAY = 86400, CK_HOUR = 3600;
/** A whole number of minor units (never a fraction), at least `least`. */
export const ckWhole = (n, least = 1) => typeof n === "number" && Number.isSafeInteger(n) && n >= least;
export function ckLinkDays(days) {
    if (days === null || days === undefined)
        return CHECKOUT.link.default_days;
    return ckWhole(days) && days <= CHECKOUT.link.longest_days ? days : null;
}
/** [{price for one, qty in thousandths}] -> the total; each line rounded half up once. Null where the reference refuses. */
export function ckBasketTotal(items) {
    if (!items.length)
        return null;
    let total = 0n;
    for (const it of items) {
        if (!ckWhole(it.price, 0) || !ckWhole(it.qty))
            return null;
        total += (BigInt(it.price) * BigInt(it.qty) + 500n) / 1000n;
    }
    return total >= 1n && total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null;
}
/** Equal shares that add up exactly: what does not divide goes one unit each to the first members. */
export function ckEqualShares(total, members) {
    const n = members.length;
    if (new Set(members).size !== n || n < CHECKOUT.collect.least_members || n > CHECKOUT.collect.most_members || !ckWhole(total))
        return null;
    const base = Math.floor(total / n), left = total - base * n;
    return Object.fromEntries(members.map((m, i) => [m, base + (i < left ? 1 : 0)]));
}
export function ckOwnShares(total, shares) {
    const v = Object.values(shares);
    if (v.length < CHECKOUT.collect.least_members || v.length > CHECKOUT.collect.most_members || !v.every((x) => ckWhole(x)) || !ckWhole(total))
        return null;
    return v.reduce((a, b) => a + b, 0) === total ? { ...shares } : null;
}
/** A link's state. Money already confirmed is never lost by an ending: a fully paid link stays paid. */
export function ckState(kind, total, paid, endsAt, stopped, now) {
    if (total !== null && paid >= total)
        return "paid";
    if (stopped)
        return "stopped";
    if (now >= endsAt)
        return "ended";
    return paid > 0 && CKO_KINDS[kind].parts ? "part_paid" : "open";
}
/** Why a payment may not be asked, or null. `due` is what is still owed (null for an open amount). */
export function ckMayAsk(kind, linkState, amount, due) {
    if (linkState === "paid" || linkState === "ended" || linkState === "stopped")
        return linkState;
    if (due !== null && due <= 0)
        return "nothing_due";
    if (!ckWhole(amount))
        return "bad_amount";
    if (due === null)
        return null;
    if (amount > due)
        return "more_than_due";
    if (amount < due && !CKO_KINDS[kind].parts)
        return "parts_not_allowed";
    return null;
}
export function ckReminderDue(kind, madeAt, reminded, hasConsent, now) {
    const r = CHECKOUT.reminders[kind];
    if (!r || reminded >= r.times)
        return false;
    if (r.consent === "opt_in" && !hasConsent)
        return false;
    return now - madeAt >= r.after_hours * CK_HOUR;
}
/** The plain reason, what to do and whether trying again is offered; a provider's own code is shown as unknown. */
export function ckFixAdvice(reason) {
    const R = CHECKOUT.fix.reasons;
    const key = reason && Object.prototype.hasOwnProperty.call(R, reason) ? reason : "unknown";
    return { reason: key, ...R[key] };
}
export function ckFixOpen(madeAt, tries, reason, now) {
    if (now >= madeAt + CHECKOUT.fix.hours * CK_HOUR)
        return "ended";
    return tries >= CHECKOUT.fix.most_tries || !ckFixAdvice(reason).retry ? "no_more_tries" : "open";
}
export const ckReceiptKind = (pack) => pack?.checkout?.donor_receipts === "confirmed" ? "donor_receipt" : "payment_receipt";
export function ckDownloadState(grantedAt, used, now) {
    if (now >= grantedAt + CHECKOUT.digital.download_days * CK_DAY)
        return "ended";
    return used >= CHECKOUT.digital.most_downloads ? "used_up" : "open";
}
export const ckShown = (state) => CHECKOUT.shown_state[state];
const CK_ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xbe6, 0xe50]; // Latin, Arabic-Indic, Persian, Devanagari, Bengali, Tamil, Thai digits
/** What a person typed as an amount, in whole minor units: digits in the scripts above, at most one decimal mark, never more
 *  decimals than the currency has. Null for anything else (the field then says what to fix); never a rounded guess. */
export function ckParseAmount(text, decimals) {
    let whole = "", frac = "", seenMark = false;
    for (const ch of text.trim()) {
        const cp = ch.codePointAt(0), zero = CK_ZEROS.find((z) => cp >= z && cp <= z + 9);
        if (zero !== undefined) {
            if (seenMark)
                frac += String(cp - zero);
            else
                whole += String(cp - zero);
            continue;
        }
        if ((ch === "." || ch === "," || ch === "٫") && !seenMark && decimals > 0) {
            seenMark = true;
            continue;
        }
        if (ch === " " || ch === "\u00a0" || ch === "\u202f")
            continue;
        return null;
    }
    if (!whole || frac.length > decimals || (seenMark && !frac))
        return null;
    const minor = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
    return minor <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(minor) : null;
}
