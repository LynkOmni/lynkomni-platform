/** Ready for an ad (LynkAds; core/ad_ready.py): the holidays that are coming, the product list looked at first, and what an ad never stands beside. */
import { AD_FORMATS } from "./adformats.generated.js";
const ARD = { ahead: 90, lead: 7, name: 150 };
const ARD_PART = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
export const AD_AVOID = AD_FORMATS.avoid;
/** What keeps a product out of an ad; the other faults only make it weaker. */
export const AD_STOPS = ["no_name", "no_price", "none_left"];
export function adSeasons(days, today, ahead = ARD.ahead, lead = ARD.lead) {
    const out = [];
    let end = null;
    for (const [d, est] of [...days].sort((a, b) => a[0] - b[0] || Number(!a[1]) - Number(!b[1]))) {
        if (d >= today && d <= today + ahead && (end === null || d > end + 1))
            out.push({ day: d, first: Math.max(today, d - lead), estimated: est });
        if (d >= today)
            end = d;
    }
    return out;
}
const ardName = (s) => (s ?? "").split(/\s+/).filter(Boolean).join(" ");
export function adDoctor(goods) {
    const out = {}, seen = new Map();
    for (const g of goods) {
        const n = ardName(g.name).toLowerCase();
        seen.set(n, (seen.get(n) ?? 0) + 1);
    }
    for (const g of goods) {
        const n = ardName(g.name), long = [...n].length, bad = [];
        if (!n)
            bad.push("no_name");
        else if (long > ARD.name)
            bad.push("long_name");
        if (n && seen.get(n.toLowerCase()) > 1)
            bad.push("same_name");
        if (long > 7 && n === n.toUpperCase() && n !== n.toLowerCase())
            bad.push("capitals");
        if (g.cents !== null && g.cents <= 0)
            bad.push("no_price");
        if (g.photo === false)
            bad.push("no_photo");
        if (g.left !== null && g.left <= 0)
            bad.push("none_left");
        if (bad.length)
            out[g.id] = bad;
    }
    return out;
}
export const adAvoid = (chosen) => [...AD_AVOID.always, ...AD_AVOID.choose.filter((k) => chosen.includes(k))];
export function adSite(text) {
    let s = text.trim().toLowerCase();
    const at = s.indexOf("://");
    if (at >= 0)
        s = s.slice(at + 3);
    for (const c of "/?#: ")
        s = s.split(c)[0];
    if (s.startsWith("www."))
        s = s.slice(4);
    const parts = s.split("."), last = parts[parts.length - 1];
    return s.length <= 253 && parts.length > 1 && last.length > 1 && /^[a-z]/.test(last) && parts.every((p) => ARD_PART.test(p)) ? s : "";
}
