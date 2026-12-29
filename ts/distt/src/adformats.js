/** Every advert type and format of LynkAds (build section 12): the TypeScript twin of core/ad_formats.py on catalog/ad-formats.v1.json,
 *  checked against contract/vectors/ad-formats.v1.json. */
import { AD_FORMATS } from "./adformats.generated.js";
import { cropBox } from "./branding.js";
const ADF = AD_FORMATS;
const ADF_FAM = new Map(ADF.families.map((x) => [x.id, x])), ADF_PL = new Map(ADF.platforms.map((x) => [x.id, x])), ADF_ROW = new Map(ADF.formats.map((x) => [x.id, x]));
const adfLen = (s) => [...s].length;
export const adFormatRow = (f) => ADF_ROW.get(f);
export const adFormatRows = () => ADF.formats;
export const adPlatforms = () => ADF.platforms;
export const adFamilies = () => ADF.families;
export function adFormatTier(f) { const x = adFormatRow(f); return ADF.tiers.indexOf(x.tier ?? ADF_FAM.get(x.family).tier); }
export const adPlanLimit = (plan, what) => ADF.plans[what][ADF.tiers.indexOf(plan)];
export function adFormatStatus(f, plan, live, chosen, refused = [], booked = [], ask = []) {
    const x = adFormatRow(f);
    if (refused.includes(x.family))
        return "law";
    if (adFormatTier(f) > ADF.tiers.indexOf(plan))
        return "plan";
    if (x.platform !== "lynkomni") {
        if (!live.includes(x.platform) || (x.once && !live.includes(f)))
            return "coming";
        if (!chosen.includes(x.platform))
            return "join";
    }
    return ask.includes(x.platform) || (x.buy === "booked" && !booked.includes(x.platform)) ? "booking" : "open";
}
export function adMayJoin(plan, chosen) { const n = adPlanLimit(plan, "platforms"); return n < 0 || chosen.length < n; }
export function adFormatCuts(f, w, h, crop = {}) {
    const out = {};
    for (const s of adFormatRow(f).shapes) {
        const [x, y, zoom] = crop[s] ?? [50, 50, 100], b = cropBox("ad_photo", w, h, Math.min(zoom, 300), x, y, ADF.ratios[s]), m = ADF.min[s];
        out[s] = [...b, b[2] >= m[0] && b[3] >= m[1]];
    }
    return out;
}
/** What this brief still misses for this format, all at once, as [part, code, number]. */
export function adFormatMisses(f, brief) {
    const x = adFormatRow(f), out = [], files = brief.files, need = ADF_FAM.get(x.family).needs;
    if (x.post)
        return brief.post ? [] : [["post", "none", 1]];
    if (x.shapes.length && !need.includes("products")) {
        if (!files.length)
            out.push(["files", "none", 1]);
        else if (x.cards && x.family !== "photo") {
            if (files.length < x.cards[0])
                out.push(["files", "few", x.cards[0]]);
            if (files.length > x.cards[1])
                out.push(["files", "many", x.cards[1]]);
        }
        files.forEach((a, i) => { if (!Object.values(adFormatCuts(f, a.w, a.h, a.crop)).some((b) => b[4]))
            out.push([`file${i}`, "small", ADF.min[x.shapes[0]][0]]); });
    }
    if (need.includes("products") && !brief.products.length)
        out.push(["products", "none", 1]);
    if (x.seconds) {
        const v = files.find((a) => a.ms)?.ms;
        if (!v) {
            if (!x.still)
                out.push(["files", "video", x.seconds[0]]);
        }
        else if (v < x.seconds[0] * 1000)
            out.push(["files", "short", x.seconds[0]]);
        else if (v > x.seconds[1] * 1000)
            out.push(["files", "long", x.seconds[1]]);
    }
    Object.entries(x.words).forEach(([part, [most, size]], n) => {
        const t = (brief.words[part] ?? []).filter((w) => w.trim());
        if (!t.length && !n)
            out.push([part, "none", size]);
        if (t.length > most)
            out.push([part, "many", most]);
        if (t.some((w) => adfLen(w) > size))
            out.push([part, "long", size]);
    });
    return out;
}
/** The words this format is given: its own first, then the other headlines and texts that fit it, up to as many as it takes; none is ever cut. */
export function adFormatWords(f, brief) {
    return Object.fromEntries(Object.entries(adFormatRow(f).words).map(([part, [most, size]]) => { const t = (brief.words[part] ?? []).filter((w) => w.trim()), more = [...new Set(brief.more?.[part] ?? [])].filter((w) => w.trim() && !t.includes(w) && adfLen(w) <= size); return [part, [...t, ...more].slice(0, Math.max(most, t.length))]; }));
}
export function adSpread(brief, plan, live, chosen, refused = []) {
    return Object.fromEntries(ADF.formats.filter((x) => adFormatStatus(x.id, plan, live, chosen, refused) === "open").map((x) => [x.id, adFormatMisses(x.id, brief)]));
}
/** The formats that suit this goal with what the business has, the best first. */
export function adFormatFind(goal, have, plan, live, chosen, refused = []) {
    const fam = ADF.goals[goal], hard = ["photo", "video", "products", "sound"];
    return ADF.formats.map((x, n) => ({ x, n })).filter(({ x }) => {
        if (!fam.includes(x.family) || adFormatStatus(x.id, plan, live, chosen, refused) !== "open" || (x.post && !have.includes("post")) || !(x.goals ?? [goal]).includes(goal))
            return false;
        const need = [...ADF_FAM.get(x.family).needs, ...(x.seconds && x.family !== "sound" && !x.still ? ["video"] : [])];
        return !need.some((k) => hard.includes(k) && !have.includes(k));
    }).sort((a, b) => (a.x.goals ? -1 : fam.indexOf(a.x.family)) - (b.x.goals ? -1 : fam.indexOf(b.x.family)) || ADF_PL.get(a.x.platform).order - ADF_PL.get(b.x.platform).order || a.n - b.n).map(({ x }) => x.id);
}
