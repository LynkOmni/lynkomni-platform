/** Campaign, group, advert and LynkAds Spot (build section 12): the TypeScript twin of core/ad_campaign.py, checked against
 *  contract/vectors/ad-campaign.v1.json. Who sees an advert is never about a person. Money is whole US cents. */
import { adMoneyWrong, adPeopleWrong } from "./adchoices.js";
import { adFormatFind, adFormatRow } from "./adformats.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adSplit } from "./adreach.js";
const ADC = AD_FORMATS.campaign;
export const AD_OWN = Object.keys(ADC.own);
export const AD_LEAST = ADC.least, AD_KM = ADC.km, AD_GOALS = Object.keys(AD_FORMATS.goals);
export const adKey = (platform, n) => (n ? `${platform}.${n + 1}` : platform);
export const adPlatformOf = (k) => k.split(".")[0];
/** hours: [days from Monday 0, from, to] in minutes of the day, past midnight when to <= from; [] is always. minute: of the week. */
export function adOnNow(hours, minute) {
    const W = 7 * 1440;
    if (!hours.length)
        return true;
    return hours.some(([days, a, b]) => { const n = b > a ? b - a : b - a + 1440; return days.some((d) => (((minute - (d * 1440 + a)) % W) + W) % W < n); });
}
export const adHoursWrong = (h) => h.some(([d, a, b]) => !d.length || d.some((x) => x < 0 || x > 6) || !(a >= 0 && a < 1440 && b >= 0 && b <= 1440) || a === b);
export function adWhoWrong(who) {
    const out = Object.keys(who).some((k) => !ADC.who.includes(k)) ? [["who", "personal"]] : [], n = who.near, lands = who.countries ?? [], some = Array.isArray(n) ? n : n ? [n] : [], no = who.places_out ?? [], away = (x) => Boolean(x.cc) && !lands.includes(x.cc);
    if (!who.countries?.length)
        out.push(["who", "countries"]);
    if ([...some, ...no.filter((x) => x.kind === "pin")].some((x) => !(x.place ?? "").trim() || !((x.km ?? 0) >= ADC.km[0] && (x.km ?? 0) <= ADC.km[1])))
        out.push(["who", "near"]);
    if (some.some((x) => !x.cc && lands.length !== 1))
        out.push(["who", "near_one"]);
    if ([...(who.regions ?? []), ...(who.cities ?? []), ...(who.postcodes ?? []), ...some].some(away) || no.some((x) => !lands.includes(x.cc)))
        out.push(["who", "elsewhere"]);
    return [...out, ...adPeopleWrong(who).map((c) => ["who", c])];
}
/** Each platform's share, first by group, then evenly; where the money is too little the last places are left out. */
export function adShares(total, groups) {
    const keep = groups.map((g) => [...new Set(g.formats.map((f) => adFormatRow(f).platform))]), size = () => keep.reduce((s, x) => s + x.length, 0);
    while (size() > Math.max(1, Math.floor(total / ADC.least))) {
        let n = 0;
        keep.forEach((x, i) => { if (x.length >= keep[n].length)
            n = i; });
        keep[n].pop();
    }
    let out = {};
    for (const [n, cents] of Object.entries(adSplit(total, Object.fromEntries(keep.flatMap((x, i) => (x.length ? [[String(i), groups[i].weight]] : []))))))
        Object.assign(out, adSplit(cents, Object.fromEntries(keep[Number(n)].map((k) => [adKey(k, Number(n)), 1]))));
    if (Object.keys(out).length && Math.min(...Object.values(out)) < ADC.least && ADC.least <= total)
        out = adSplit(total, Object.fromEntries(Object.keys(out).map((k) => [k, 1])));
    return out;
}
export function adCampaignProblems(c, today) {
    const out = [];
    if (!c.name.trim())
        out.push([-1, "name", "name"]);
    if (!AD_GOALS.includes(c.goal))
        out.push([-1, "goal", "goal"]);
    if (c.total < ADC.least)
        out.push([-1, "total", "least"]);
    for (const x of adMoneyWrong(c, c.total))
        out.push([-1, x, x]);
    if (c.start < today)
        out.push([-1, "start", "past"]);
    if (c.end < c.start)
        out.push([-1, "end", "order"]);
    else if (c.end - c.start >= ADC.longest)
        out.push([-1, "end", "longest"]);
    if (!c.groups.length)
        out.push([-1, "groups", "none"]);
    if (c.groups.length > ADC.groups)
        out.push([-1, "groups", "many"]);
    c.groups.forEach((g, n) => {
        if (!g.formats.length)
            out.push([n, "formats", "none"]);
        if (g.weight < 1)
            out.push([n, "weight", "weight"]);
        if (adHoursWrong(g.hours))
            out.push([n, "hours", "hours"]);
        for (const [f, k] of adWhoWrong(g.who))
            out.push([n, f, k]);
    });
    return out;
}
/** LynkAds Spot: the places for one advert made on one screen. own: LynkOmni's formats that take adverts for it now. */
export function adSpot(goal, have, plan, live, mine, total, own = []) {
    const best = {}, need = { photo: "photo", cards: "photo", video: "video" };
    for (const f of adFormatFind(goal, have, plan, live, mine)) {
        const p = adFormatRow(f).platform;
        if (p !== "lynkomni" || own.includes(f))
            best[p] ??= f;
    }
    if (!best["lynkomni"]) {
        const f = ADC.own_first.find((x) => own.includes(x) && (!need[adFormatRow(x).family] || have.includes(need[adFormatRow(x).family])));
        if (f)
            best["lynkomni"] = f;
    }
    return [...Object.keys(best).filter((p) => p === "lynkomni"), ...Object.keys(best).filter((p) => p !== "lynkomni")].slice(0, Math.max(1, Math.floor(total / ADC.spot_each))).map((p) => best[p]);
}
