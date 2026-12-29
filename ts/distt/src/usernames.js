/** The shared username check (blueprint 44 B, Step 0): one rule for every username in LynkOmni, the same in every language.
 *  Port of core/usernames.py; the rule and the reserved words come from the generated data, and contract/vectors/usernames.v1.json
 *  proves this port agrees with the Python reference. */
import { RESERVED, USERNAME_RULE } from "./usernames.generated.js";
const LOOK = Object.entries(USERNAME_RULE.look_alike_map).sort((a, b) => b[0].length - a[0].length);
/** Not case-sensitive: the stored form is lowercase without a leading @ or spaces around it. */
export const normalize = (value) => (value ?? "").trim().replace(/^@/, "").toLowerCase();
/** What a username looks like at a glance: look-alike letters and separators folded away. */
export function skeleton(name) {
    let s = name.toLowerCase();
    for (const [a, b] of LOOK)
        s = s.split(a).join(b);
    return s.replace(/(.)\1+/g, "$1");
}
const RESERVED_SKELETONS = new Map();
for (const w of RESERVED)
    RESERVED_SKELETONS.set(skeleton(w), w);
export function check(value) {
    const u = normalize(value);
    if (!u)
        return { ok: false, username: u, reason: "empty" };
    if (u.length < USERNAME_RULE.min)
        return { ok: false, username: u, reason: "too_short" };
    if (u.length > USERNAME_RULE.max)
        return { ok: false, username: u, reason: "too_long" };
    if (/[^a-z0-9._]/.test(u))
        return { ok: false, username: u, reason: "bad_character" };
    if (u.startsWith(".") || u.endsWith("."))
        return { ok: false, username: u, reason: "leading_or_trailing_dot" };
    if (u.includes(".."))
        return { ok: false, username: u, reason: "double_dot" };
    for (const ending of USERNAME_RULE.reserved_endings)
        if (u.endsWith(ending))
            return { ok: false, username: u, reason: "web_address_ending" };
    const plain = u.replace(/[._]/g, "");
    if (RESERVED.has(u) || RESERVED.has(plain))
        return { ok: false, username: u, reason: "reserved_word" };
    const sk = skeleton(u);
    const like = RESERVED_SKELETONS.get(sk);
    if (like !== undefined && sk.length >= 3)
        return { ok: false, username: u, reason: "held_for_review", looksLike: like };
    return { ok: true, username: u, reason: null };
}
/** Shown as @name; addresses carry it without the @. */
export const display = (username) => `@${normalize(username)}`;
/** Strips leading and trailing full stops and underscores without a backtracking regular expression. */
const trimDots = (s) => {
    let a = 0, b = s.length;
    while (a < b && (s[a] === "." || s[a] === "_"))
        a++;
    while (b > a && (s[b - 1] === "." || s[b - 1] === "_"))
        b--;
    return s.slice(a, b);
};
/** Free usernames close to a wanted one, for the "taken" and "refused" states of the username field. */
export function suggestions(value, taken = () => false, limit = 3) {
    let base = trimDots(normalize(value).replace(/\s+/g, ".").replace(/[^a-z0-9._]/g, "").replace(/\.\.+/g, ".")) || "shop";
    base = base.slice(0, USERNAME_RULE.max - 4);
    const out = [];
    for (const cand of [base, `${base}.shop`, `${base}_1`, `${base}.store`, `${base}.2`, `the.${base}`]) {
        const c = check(cand);
        if (c.ok && !taken(c.username) && !out.includes(c.username))
            out.push(c.username);
        if (out.length >= limit)
            break;
    }
    return out;
}
export const HANDLE_HINT = { user: "username", shop: "shophandle", business: "businesshandle", app: "apphandle", partner: "partnerhandle", agentpoint: "agentpointhandle" };
const handleEsc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** The words a handle field's label is drawn with, one per kind ("Your username" for a person, "Your shop handle" and the rest
 *  for every other entity; owner 2026-11-26). Literal keys so every page carries the word it uses. */
export const HANDLE_LABEL = { user: "your_handle_user", shop: "your_handle_shop", business: "your_handle_business", app: "your_handle_app", partner: "your_handle_partner", agentpoint: "your_handle_agentpoint" };
/** Every handle field in LynkOmni: the bold "Your ..." label above the @ box, styled exactly like the email and phone field labels
 *  (web/shell/handle.css .handle-field). Screens never draw a handle box with a label of their own (tests/test_placeholders.py). */
export function handleFieldHtml(o) {
    return `<div class="handle-field"><label class="hf-label" for="${handleEsc(o.id)}">${handleEsc(o.label)}</label>${handleBoxHtml({ id: o.id, kind: o.kind, value: o.value, attrs: o.attrs, after: o.after })}${o.below ?? ""}</div>`;
}
export function handleBoxHtml(o) {
    return `<span class="handle-box" dir="ltr"><span class="handle-at" aria-hidden="true">@</span><input class="handle-in" id="${handleEsc(o.id)}" type="text" value="${handleEsc(normalize(o.value))}" placeholder="${HANDLE_HINT[o.kind]}" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="${USERNAME_RULE.max}" inputmode="latin"${o.label ? ` aria-label="${handleEsc(o.label)}"` : ""}${o.attrs ? ` ${o.attrs}` : ""}>${o.after ?? ""}</span>`;
}
