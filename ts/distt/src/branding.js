// Profile pictures, logos, covers and brand colours (PROFILE AND BRAND UPDATE, master blueprint 106). Port of core/branding.py:
// the shared cases in contract/vectors/branding.v1.json decide (python3 tools/branding_vectors.py after a change). Whole numbers only:
// the light of each channel comes from the shared table, so every language gives the same palette.
import { BRANDING, BRAND_LIGHT } from "./branding.generated.js";
import { tokens } from "./tokens.js";
const SCALE = 10_000_000, LUM = 10_000, OFF = (SCALE * LUM) / 20;
const PAL = BRANDING.palette;
const KINDS = BRANDING.pictures.kinds;
const tokenOf = (name, mode) => (tokens[mode][name] ?? "").toUpperCase();
export function parseColour(hex) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec((hex ?? "").trim());
    if (!m)
        return null;
    const s = m[1] ?? "";
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
export const hexOf = (c) => "#" + c.map((x) => x.toString(16).toUpperCase().padStart(2, "0")).join("");
const lightOf = (x) => BRAND_LIGHT[x] ?? 0;
export const luminance = (c) => 2126 * lightOf(c[0]) + 7152 * lightOf(c[1]) + 722 * lightOf(c[2]);
/** The contrast ratio times 100, rounded down (450 is 4.5:1). Values stay below 2^53, so this is exact. */
export function contrastX100(a, b) {
    const la = luminance(a), lb = luminance(b);
    const hi = Math.max(la, lb), lo = Math.min(la, lb);
    return Math.floor(((hi + OFF) * 100) / (lo + OFF));
}
/** At least minX10 / 10 : 1, compared without rounding. */
export function passes(a, b, minX10) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + OFF) * 10 >= minX10 * (Math.min(la, lb) + OFF);
}
export const mix = (a, b, pctB) => [Math.floor((a[0] * (100 - pctB) + b[0] * pctB + 50) / 100), Math.floor((a[1] * (100 - pctB) + b[1] * pctB + 50) / 100), Math.floor((a[2] * (100 - pctB) + b[2] * pctB + 50) / 100)];
function toward(colour, target, ok) {
    for (let pct = 0; pct <= 100; pct += PAL.step_pct) {
        const c = mix(colour, target, pct);
        if (ok(c))
            return [c, pct > 0];
    }
    return [target, true];
}
function modePalette(rgb, mode) {
    const m = PAL.modes[mode];
    const page = parseColour(tokenOf(m.page, mode)), text = parseColour(tokenOf(m.text, mode)), target = parseColour(m.toward);
    const white = [255, 255, 255], black = [0, 0, 0], t = PAL.text_min_x10, u = PAL.ui_min_x10;
    const [fill, movedFill] = toward(rgb, target, (c) => passes(c, page, u) && (passes(white, c, t) || passes(black, c, t)));
    const onFill = passes(white, fill, t) && contrastX100(white, fill) >= contrastX100(black, fill) ? white : passes(black, fill, t) ? black : white;
    const [ink, movedInk] = toward(rgb, target, (c) => PAL.ink_on.every((b) => passes(c, parseColour(tokenOf(b, mode)), t)));
    const [subtle] = toward(mix(rgb, page, PAL.subtle_mix_pct[mode]), page, (c) => passes(text, c, t));
    return [{ fill: hexOf(fill), on_fill: hexOf(onFill), ink: hexOf(ink), subtle: hexOf(subtle), on_subtle: hexOf(text) }, movedFill || movedInk];
}
/** True when the colour is close to LynkOmni's own violet: a signal only; a hold for review needs the name or logo too. */
export function nearLynkomni(c) {
    const v = parseColour(tokenOf("brand-primary", "light"));
    return (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2 + (c[2] - v[2]) ** 2 <= PAL.near_lynkomni_distance_sq;
}
/** One colour to the accessible palette for light and dark; null means the neutral LynkOmni theme. */
export function palette(hex) {
    const rgb = parseColour(hex);
    if (!rgb)
        return null;
    const [light, a] = modePalette(rgb, "light");
    const [dark, b] = modePalette(rgb, "dark");
    return { colour: hexOf(rgb), light, dark, adjusted: a || b, near_lynkomni: nearLynkomni(rgb) };
}
/** The CSS variables a business's own page sets on its root (presentation only). */
export function paletteVars(p, mode) {
    if (!p)
        return "";
    const m = p[mode];
    return `--brand-fill:${m.fill};--brand-on-fill:${m.on_fill};--brand-ink:${m.ink};--brand-subtle:${m.subtle};--brand-on-subtle:${m.on_subtle};`;
}
// ---- initials ---------------------------------------------------------------------------------------------------------------
const NO_SPACE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
function firstLetter(word) {
    let out = "";
    for (const ch of word) {
        if (!out) {
            if (/[\p{L}\p{N}]/u.test(ch))
                out = ch;
            continue;
        }
        if (/\p{M}/u.test(ch))
            out += ch;
        else
            break;
    }
    return out;
}
/** Up to two letters from a display name, kept in their own case. Never from a username or a legal name. */
export function initials(name) {
    const words = (name ?? "").trim().split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w));
    if (!words.length)
        return "";
    const first = firstLetter(words[0] ?? "");
    if (!first)
        return "";
    if (NO_SPACE.test(first) || words.length === 1 || BRANDING.initials.max_letters < 2)
        return first;
    return first + firstLetter(words[words.length - 1] ?? "");
}
/** Every size rule of the kind this picture breaks, all at once, with the numbers to show (core/branding.py picture_problems). */
export function pictureProblems(kind, width, height, sizeBytes) {
    const k = KINDS[kind];
    if (!k)
        return [{ reason: "unknown_kind" }];
    const out = [];
    if (sizeBytes > k.max_bytes)
        out.push({ reason: "too_heavy", have: sizeBytes, limit: k.max_bytes });
    if (width < (k.min[0] ?? 0) || height < (k.min[1] ?? 0))
        out.push({ reason: "too_small", have: [width, height], need: [...k.min] });
    if (width > (k.max[0] ?? 0) || height > (k.max[1] ?? 0))
        out.push({ reason: "too_big", have: [width, height], limit: [...k.max] });
    const rw = k.ratio[0] ?? 1, rh = k.ratio[1] ?? 1;
    const longer = Math.max(width * rh, height * rw), shorter = Math.min(width * rh, height * rw);
    if ((k.max_ratio !== undefined && longer > shorter * k.max_ratio) || (k.shape_tolerance_pct !== undefined && (longer - shorter) * 100 > shorter * k.shape_tolerance_pct))
        out.push({ reason: "wrong_shape", have: [width, height], need: [...k.ratio] });
    return out;
}
export function pictureProblem(kind, width, height, sizeBytes) {
    return pictureProblems(kind, width, height, sizeBytes)[0]?.reason ?? null;
}
const idiv = (a, b) => Math.floor(a / b);
/** The part kept (left, top, width, height): the largest box of the kind's shape (or the given ratio), smaller by zoom, placed by x and y. */
export function cropBox(kind, width, height, zoomPct = 100, xPct = 50, yPct = 50, ratio = null) {
    const r = ratio ?? KINDS[kind]?.ratio ?? [1, 1];
    const rw = r[0] ?? 1, rh = r[1] ?? 1;
    let bw, bh;
    if (width * rh >= height * rw) {
        bh = height;
        bw = idiv(height * rw, rh);
    }
    else {
        bw = width;
        bh = idiv(width * rh, rw);
    }
    const zoom = Math.min(400, Math.max(100, zoomPct));
    bw = Math.max(1, idiv(bw * 100, zoom));
    bh = Math.max(1, idiv(bh * 100, zoom));
    const x = Math.min(100, Math.max(0, xPct)), y = Math.min(100, Math.max(0, yPct));
    return [idiv((width - bw) * x, 100), idiv((height - bh) * y, 100), bw, bh];
}
export function safeArea(width, height) {
    const s = KINDS["cover"]?.safe_area_pct ?? { inline: 0, block: 0 };
    const dx = idiv(width * s.inline, 100), dy = idiv(height * s.block, 100);
    return [dx, dy, width - 2 * dx, height - 2 * dy];
}
/** Only the business's own customer-facing places take its look; payment, PIN, security and LynkOmni's screens never do. */
export function themed(place) {
    if (BRANDING.never_themed.includes(place))
        return false;
    return BRANDING.themed_places.includes(place);
}
/** May this viewer (self, business or anyone) see a person's picture with this visibility? */
export function visible(visibility, viewer) {
    if (viewer === "self")
        return true;
    if (visibility === "everyone")
        return true;
    if (visibility === "businesses")
        return viewer === "business";
    return false;
}
