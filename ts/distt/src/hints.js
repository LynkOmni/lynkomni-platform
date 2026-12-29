/** Field hints (PLACEHOLDER UPDATE 83, catalog/placeholders.v1.json): a small part of its own so every page whose fields use it
 *  carries only this, not the whole placeholder part. */
const hEsc = (v) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Format hints. Every handle field (username, shop, business, developer app, partner, agent point) shows "@username":
 *  the @ shows how a handle is written, and a typed @ is ignored (usernames.ts normalize; owner 2026-11-26). The shared
 *  shell writes the same plain string, so it needs no import (tests/test_placeholders.py HandleHint keeps them equal). */
export const FORMAT_HINTS = { amount: "0", count: "0", email: "name@example.com", username: "@username", phone: "123 456 789", code_short: "A1", colour: "#0A7D3B", domain: "example.com", shares: "A1 60, B2 40", quarter: "2027-Q1", when: "2027-01-15 09:00" };
export const SENSITIVE = ["pin", "password", "card", "otp", "one-time-code", "recovery", "cvv"];
/** Digits in the reader's own numbering system (Arabic-Indic, Bengali, Devanagari and the rest), like every number on screen. */
export function readerDigits(text, lang) {
    if (!lang)
        return text;
    let nf;
    try {
        nf = new Intl.NumberFormat(lang, { useGrouping: false });
    }
    catch {
        return text;
    }
    return text.replace(/[0-9]/g, (d) => nf.format(Number(d)));
}
/** Number hints use the reader's own digits. A country hint is the page's own country code, passed by the caller (no country is
 *  written in code: core/regions.py and the packs hold them). */
export function hintFor(kind, t, lang, example) {
    if (kind === "country")
        return example ?? "";
    const f = FORMAT_HINTS[kind];
    // a column or field may give its own example of the same format (a real amount, a real count); it is shown the same way
    if (f !== undefined) {
        const v = example || f;
        return kind === "email" || kind === "username" || kind === "colour" || kind === "domain" ? v : readerDigits(v, lang);
    } // a colour code is written the same everywhere
    return t(`hint_${kind}`); // screens write word hints as literal keys (t("hint_name")) so a page carries only the words it uses
}
/** A hint attribute pair for a field; empty for sensitive fields. The visible label (or aria-label) is never replaced. */
export function hintAttr(kind, t, lang, example) {
    return kind ? ` placeholder="${hEsc(hintFor(kind, t, lang, example))}"` : "";
}
