/** LynkOmni brand policy for TypeScript code (web, PWA, dashboards, Node services).
 *  The artwork and its manifest come from @lynkomni/icons (its `brand` export). This file decides WHICH asset to show
 *  and refuses unsafe sources. It never contains a brand colour or a logo file name: those come from the manifest. */
export const BRAND_THEMES = ["light", "dark", "contrast-light", "contrast-dark"];
/** The five user-facing states, and only these (design tokens `states`). */
export const STATUS_STATES = ["queued", "sent", "accepted", "confirmed", "failed"];
/** Path of a one-colour icon inside the package, e.g. "icons/<file>.svg" (mirrors Python brand.icon). */
export function iconFile(m, id) {
    const i = m.icons?.[id];
    if (!i)
        throw new Error(`unknown icon ${id}`);
    return { file: i.svg, accessibleName: i.accessibleName };
}
/** The icon for one of the five states. Any other word throws (mirrors Python brand.status_icon). */
export function statusIconFile(m, state) {
    if (!STATUS_STATES.includes(state))
        throw new Error(`${state} is not a user-facing state; use queued, sent, accepted, confirmed or failed`);
    return iconFile(m, `status-${state}`);
}
export const themeVariant = (theme) => {
    if (!BRAND_THEMES.includes(theme))
        throw new Error(`unknown theme ${theme}`);
    return theme;
};
/** Path of an asset inside the package, e.g. "svg/<file>.svg". Throws for an unknown asset or variant. */
export function brandFile(m, id, variant) {
    const a = m.assets[id];
    if (!a)
        throw new Error(`unknown brand asset ${id}`);
    const v = a.variants[variant];
    if (!v)
        throw new Error(`unknown variant ${variant} for ${id}`);
    return v.svg;
}
/** Where a bundled brand file is served from. `base` must be a path on this site (or a data: URI), never another
 *  host: logos are bundled so they work offline and cannot be swapped remotely. */
export function brandSrc(base, m, id, variant) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(base) || base.startsWith("//"))
        throw new Error("brand files must be served from this site, not another host");
    let end = base.length;
    while (end > 0 && base[end - 1] === "/")
        end--; // trailing slashes off, without a backtracking pattern
    return `${base.slice(0, end)}/${brandFile(m, id, variant)}`;
}
/** Smallest width (px) the asset may be shown at. */
export const minWidth = (m, id) => {
    const a = m.assets[id];
    if (!a)
        throw new Error(`unknown brand asset ${id}`);
    return a.minWidthPx;
};
const INVOICE = {
    lynkomni: { show_lynkomni: true, asset: "logo", screen: "light", print: "mono", merchant_logo: false },
    logo: { show_lynkomni: false, asset: null, screen: null, print: null, merchant_logo: true },
    full: { show_lynkomni: false, asset: null, screen: null, print: null, merchant_logo: true },
};
/** Same table as brand/__init__.py (invoice_brand). The tier names come from billing.FEATURES invoice_branding. */
export function invoiceBrand(tier) {
    const b = INVOICE[tier];
    if (!b)
        throw new Error(`unknown invoice branding tier ${tier}`);
    return { ...b };
}
export function chooseAsset(policy, surfaceId, widthPx) {
    const s = policy.surfaces.find((x) => x.id === surfaceId);
    if (!s)
        throw new Error(`unknown brand surface ${surfaceId}`);
    const first = s.choose[0];
    const last = s.choose[s.choose.length - 1];
    if (!first || !last)
        throw new Error(`surface ${surfaceId} has no rules`);
    if (widthPx === undefined)
        return first.asset;
    for (const r of s.choose)
        if (widthPx >= (r.minWidthPx ?? 0))
            return r.asset;
    return last.asset;
}
/** Variant for a place: one-colour places and print use mono, everything else follows the theme. */
export function surfaceVariant(policy, surfaceId, theme, printing = false) {
    const s = policy.surfaces.find((x) => x.id === surfaceId);
    if (!s)
        throw new Error(`unknown brand surface ${surfaceId}`);
    const t = themeVariant(theme);
    return s.colour === "mono" || (printing && s.print === "mono") ? "mono" : t;
}
export const NO_BADGE_SCREENS = ["payment", "refund", "void", "cash-count", "fiscal", "private-chat"];
/** Whether the small "Powered by LynkOmni" wordmark shows. `tier` is billing.FEATURES powered_by. */
export function poweredBy(tier, screen, merchantRemoved = false) {
    if (tier !== "required" && tier !== "removable")
        throw new Error(`unknown powered_by value ${tier}`);
    if (NO_BADGE_SCREENS.includes(screen))
        return false;
    return tier === "required" ? true : !merchantRemoved;
}
export function markFor(places, place, dark, widthPx) {
    const choices = places[place];
    if (!choices || choices.length === 0)
        throw new Error(`unknown brand place ${place}`);
    const pick = (widthPx === undefined ? choices[0] : choices.find((c) => widthPx >= c.minWidthPx)) ?? choices[choices.length - 1];
    return { asset: pick.asset, svg: dark ? pick.dark : pick.light };
}
/** The mark wrapped for the page: one image named LynkOmni, tagged with its place and asset so tests can check the rules. */
export function brandMark(places, place, dark, cls, widthPx) {
    const m = markFor(places, place, dark, widthPx);
    return `<span class="${cls}" role="img" aria-label="LynkOmni" data-brand-place="${place}" data-brand-asset="${m.asset}">${m.svg}</span>`;
}
let PIC_SEQ = 0;
/** One profile picture as inline SVG. A drawing that carries its own gradient gets a fresh id each time, so a copy on a hidden
 *  screen can never leave a visible one without its fill. */
export function identityPictureSvg(p, who, sizePx, dark) {
    const small = sizePx <= p[who].smallAtOrBelowPx;
    const svg = who === "assistant" ? (small ? p.assistant.small : p.assistant.full) : p.support[dark ? "dark" : "light"][small ? "small" : "full"];
    if (!svg.includes("lynk-assist-disc"))
        return svg;
    const n = ++PIC_SEQ;
    return svg.replace(/lynk-assist-disc(-small)?/g, (m) => `${m}-${n}`);
}
