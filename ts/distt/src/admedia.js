/** Photos, videos, cards and collections in adverts (LynkAds Studio; build section 12): the TypeScript twin of core/ad_media.py on the
 *  media block of catalog/ad-sales.v1.json, checked against contract/vectors/ad-sales.v1.json. */
import { AD_SALES } from "./adsales.generated.js";
import { BRANDING } from "./branding.generated.js";
import { cropBox, pictureProblems } from "./branding.js";
const ADMR = AD_SALES.media, AM_ST = ADMR.streams;
const AM_SHAPE = ADMR.shapes;
const amLen = (s) => [...s.trim()].length;
export const adShapes = (stream) => AM_ST[stream]?.shapes ?? [];
export const adFormats = (stream) => AM_ST[stream]?.formats ?? [];
export const adShapeSize = (s) => AM_SHAPE[s];
/** The part of a file shown in this shape, [left, top, width, height], and whether that part is big enough for it. */
export function adCut(shape, w, h, crop) {
    const s = AM_SHAPE[shape], [x, y, zoom] = crop ?? [50, 50, 100], box = cropBox("ad_photo", w, h, Math.min(zoom, ADMR.zoom_max), x, y, s.ratio);
    return { box, ok: box[2] >= s.min[0] && box[3] >= s.min[1] };
}
const amAny = (shapes, f) => !shapes.length || shapes.some((s) => adCut(s, f.w, f.h, f.crop[s]).ok);
/** For every shape this stream shows, whether the file is big enough; cards and the collection only ever use the square. */
export function adFits(stream, m) {
    const f = m?.files[0], out = {};
    if (m && f)
        for (const s of adShapes(stream))
            if (m.format === "photo" || m.format === "video" || s === "square")
                out[s] = adCut(s, f.w, f.h, f.crop[s]).ok;
    return out;
}
function amPhoto(f, name, shapes, out) {
    if (!BRANDING.pictures.accept.includes(f.type)) {
        out.push([name, "type"]);
        return;
    }
    if (pictureProblems("ad_photo", f.w, f.h, f.bytes).length)
        out.push([name, "picture"]);
    else if (!amAny(shapes, f))
        out.push([name, "small"]);
    const n = amLen(f.alt);
    if (!n || n > ADMR.description_max)
        out.push([name, "description"]);
}
function admVideo(m, shapes, out) {
    const v = ADMR.video, f = m.files[0], n = amLen(f.alt), [a, z] = m.cut, lines = m.captions;
    if (!v.types.includes(f.type) || !v.codecs.includes(f.codec ?? ""))
        out.push(["file0", "codec"]);
    if (f.bytes > v.max_bytes)
        out.push(["file0", "heavy"]);
    if (Math.max(f.w, f.h) > v.max_side || !amAny(shapes, f))
        out.push(["file0", "video_size"]);
    if (!n || n > ADMR.description_max)
        out.push(["file0", "description"]);
    if (!(a >= 0 && a < z && z <= (f.ms ?? 0) && z - a >= v.seconds[0] * 1000 && z - a <= v.seconds[1] * 1000))
        out.push(["cut", "length"]);
    if (!m.cover)
        out.push(["cover", "cover"]);
    else
        amPhoto({ ...m.cover, alt: m.cover.alt || f.alt }, "cover", shapes, out);
    if (lines.length > ADMR.captions.lines || lines.some((x) => !x.trim() || [...x].length > ADMR.captions.max))
        out.push(["captions", "captions_long"]);
    else if (f.sound && !m.quiet && !lines.length)
        out.push(["captions", "captions"]);
}
/** Everything still wrong with the files, all at once, as [field, code]. */
export function adMediaProblems(stream, m) {
    if (!m)
        return [];
    const k = m.format, out = [];
    if (!adFormats(stream).includes(k))
        return [["format", "format"]];
    const shapes = k === "photo" || k === "video" ? adShapes(stream) : ["square"], n = m.files.length;
    if (k === "cards") {
        if (n < ADMR.cards[0] || n > ADMR.cards[1])
            out.push(["files", "cards"]);
    }
    else if (n !== 1)
        return [["files", "file"]];
    if (k === "video") {
        admVideo(m, shapes, out);
        return out;
    }
    m.files.forEach((f, i) => {
        amPhoto(f, `file${i}`, shapes, out);
        if (k === "cards") {
            const c = amLen(f.words ?? "");
            if (!c || c > ADMR.card_words_max)
                out.push([`file${i}`, "card_words"]);
        }
    });
    if (k === "collection" && (m.products.length < ADMR.products[0] || m.products.length > ADMR.products[1] || new Set(m.products).size < m.products.length))
        out.push(["products", "products"]);
    return out;
}
/** What LynkAssist points out about the files to the person who looks: signs only. */
export function adMediaSigns(m) {
    if (!m)
        return [];
    const out = [...m.files, ...(m.cover ? [m.cover] : [])].some((f) => f.asked) ? ["asked"] : [];
    if (m.format === "video" && m.files[0]?.sound && m.quiet)
        out.push("listen");
    return out;
}
/** Every piece of writing that goes with the files. */
export const adMediaTexts = (m) => (m ? [...m.files.flatMap((f) => [f.words ?? "", f.alt]).filter(Boolean), ...m.captions] : []);
/** What a screen really draws now. Sold out is never shown, lite mode shows words; stock: how many of each product are left. */
export function adShown(m, stock, lite) {
    const words = { format: "words", files: [], products: [] }, left = (p) => !p || (stock[p] ?? 1) > 0;
    if (!m || lite)
        return words;
    const all = m.files.map((_, i) => i), n = m.products.filter(left);
    if (m.format === "cards") {
        const files = all.filter((i) => left(m.files[i].to));
        return files.length ? { format: files.length >= ADMR.cards[0] ? "cards" : "photo", files, products: [] } : words;
    }
    if (m.format === "collection") {
        const ok = n.length >= ADMR.products[0];
        return { format: ok ? "collection" : "photo", files: all, products: ok ? n : [] };
    }
    return { format: m.format, files: all, products: [] };
}
/** The caption at this moment of the cut video (milliseconds from its first picture); the lines share the time evenly. */
export function adCaption(m, at) { const long = m.cut[1] - m.cut[0], n = m.captions.length; return n && at >= 0 && at < long ? m.captions[Math.floor(at * n / long)] : ""; }
export const adPlaysItself = (stream) => ADMR.plays_itself.includes(stream);
