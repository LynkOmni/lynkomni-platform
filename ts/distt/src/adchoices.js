/** What a business may choose for its ads, for each platform, goal and country (ADS piece 1; core/ad_choices.py): exact, only a hint, or not possible.
 *  A choice missing from the register cannot show; no page holds such a list itself. */
import { AD_CHOICES } from "./adchoices.generated.js";
const ACH = AD_CHOICES;
export const adChoices = () => ACH.choices;
export function adChoiceEntry(platform, choice) {
    const p = Object.hasOwn(ACH.platforms, platform) ? ACH.platforms[platform] : null;
    return p ? (Object.hasOwn(p, choice) ? p[choice] : null) : ACH.base.includes(choice) ? { how: "exact", base: true } : null;
}
export function adWay(platform, choice, goal = "", countries = []) {
    const e = adChoiceEntry(platform, choice);
    if (!e)
        return ["no", "unknown"];
    if (e.how === "no")
        return ["no", "platform"];
    if (goal && e.goals_no?.includes(goal))
        return ["no", "goal"];
    if (e.only && (!countries.length || countries.some((c) => !e.only.includes(c))))
        return ["no", "country"];
    return [e.how, ""];
}
/** The choices that may show, with each platform's way; only those at least one of these platforms can use. */
export function adOffered(platforms, goal = "", countries = [], kind = "") {
    const out = {};
    for (const c of ACH.choices) {
        if (kind && c.kind !== kind)
            continue;
        const ways = Object.fromEntries(platforms.map((p) => [p, adWay(p, c.id, goal, countries)]));
        if (Object.values(ways).some((w) => w[0] !== "no"))
            out[c.id] = ways;
    }
    return out;
}
const achOn = (v) => (Array.isArray(v) ? v.length > 0 : v !== null && typeof v === "object" ? Object.keys(v).length > 0 : Boolean(v));
export const adChoicesUsed = (who) => [...ACH.choices.filter((c) => c.field !== "lists" && achOn(who[c.field])).map((c) => c.id), ...(achOn(who["lists"]) ? ["lists"] : [])];
/** A home, a job or a loan: everybody sees it, and no platform looks further by itself. */
const achAll = (who) => (AD_CHOICES.fair.everybody).includes(who["about"]);
const achLands = (who) => who["countries"] ?? [];
/** The subjects a business may choose from, only outside LynkOmni; each platform's connection says which it has. */
export const AD_PEOPLE = AD_CHOICES.people;
/** The part of an age range this platform can keep to, or null. Never a year more than was chosen. */
export function adAges(platform, age) {
    const e = adChoiceEntry(platform, "age"), [a, was] = age;
    let b = was;
    if (e?.bands) {
        const x = e.bands.filter(([f, t]) => f >= a && (t ?? 999) <= (b ?? 999));
        return x.length ? [x[0][0], x[x.length - 1][1]] : null;
    }
    const top = e?.top ?? 65;
    if (b !== null && b >= top)
        b = top - 1;
    return a <= top && (b === null || b >= a) ? [a, b] : null;
}
const ACM = AD_CHOICES.money;
const ACL = AD_CHOICES.learning;
export const AD_MONEY = ACM, AD_LEARN = ACL;
/** The goal, the bid and how often one person sees it, as fields of the register (core/ad_choices.py money). */
export function adMoneyAsk(c, k = "") {
    const g = `goal_${c.goal ?? ""}`, b = c.bid, a = c.about && ACF.kinds.includes(c.about) ? c.about : c.looks;
    return { ...(a ? { about: a } : {}), ...(ACH.choices.some((x) => x.id === g) ? { [g]: true } : {}), ...(b?.how === "profit" ? { bid_each: c.aims?.[k] || 1 } : b && b.how !== "most" ? { [`bid_${b.how}`]: b.n } : {}), ...(c.often ? { often: c.often } : {}) };
}
export function adMoneyWrong(c, total) {
    const b = c.bid, o = c.often, out = [], n = b?.n;
    if (b && (!ACM.bids.includes(b.how) || (b.how !== "most" && !(Number.isInteger(n) && (b.how === "back" ? n >= ACM.back[0] && n <= ACM.back[1] : n >= 1 && n <= (b.how === "profit" ? 100 : total))))))
        out.push("bid");
    else if (b?.how === "profit" && c.goal !== undefined && !ACM.profit.goals.includes(c.goal))
        out.push("bid");
    if (o && !(Number.isInteger(o.times) && o.times >= ACM.times[0] && o.times <= ACM.times[1] && ACM.days.includes(o.days)))
        out.push("often");
    return out;
}
/** Where an ad stands in its learning: [state, results still missing or null]; "" where the platform says nothing about it. */
export function adLearning(platform, results, days) {
    const e = Object.hasOwn(ACL.platforms, platform) ? ACL.platforms[platform] : null;
    if (!e)
        return ["", 0];
    if (e.results === undefined)
        return days < 7 ? ["learning", null] : ["", 0];
    const left = Math.max(0, e.results - results);
    return left ? [days < e.days ? "learning" : "few", left] : ["done", 0];
}
/** When a change that starts the learning again goes out (seconds): now, or with the others a day after the last one. */
export const adSendAt = (results, last, now) => (!results || now - last >= ACL.gather_hours * 3600 ? now : last + ACL.gather_hours * 3600);
/** Whether the new audience leaves a place the old one had: such a change goes at once. */
export function adLeaves(old, now) {
    const l = (w, f) => w[f] ?? [], out = (w) => (w["places_out"] ?? []).map((r) => JSON.stringify([r.kind ?? null, r.cc ?? null, r.name || r.place || null, r.km ?? null])), had = out(old);
    return l(old, "countries").some((c) => !l(now, "countries").includes(c)) || out(now).some((x) => !had.includes(x)) || l(now, "lists").some((x) => !l(old, "lists").includes(x));
}
/** Whether the new bid, or the new number of times, can only make the ad spend less for each result or show less often. */
export function adCheaper(old, now) {
    const a = old.bid ?? { how: "most" }, b = now.bid ?? { how: "most" }, x = old.often, y = now.often;
    const bid = (a.how === b.how && a.n === b.n) || (a.how === b.how && a.how !== "most" && (b.how === "back" ? b.n > a.n : b.n < a.n)) || (a.how === "most" && b.how !== "most");
    return bid && ((!x && !y) || (Boolean(y) && (!x || (x.days === y.days && y.times <= x.times))));
}
function achWhere(platform, who, goal, less) {
    const lands = achLands(who), own = {}, had = new Set(), got = new Set(), shut = new Map(), out = who["places_out"] ?? [], of = (r) => (typeof r === "object" ? r.cc : undefined) || (lands[0] ?? "");
    for (const r of out) {
        const w = adWay(platform, "places_out", goal, [r.cc]), k = adWay(platform, r.kind, goal, [r.cc]);
        if ((w[0] === "no" || k[0] === "no" || adChoiceEntry(platform, r.kind)?.in_only) && !shut.has(r.cc))
            shut.set(r.cc, w[1] || k[1] || "platform");
    }
    if (out.length > (adChoiceEntry(platform, "places_out")?.most ?? Infinity))
        for (const r of out)
            if (!shut.has(r.cc))
                shut.set(r.cc, "most");
    if (shut.size)
        less.push(["places_out", [...shut.values()][0], shut.size]);
    for (const c of ["region", "city", "postcode", "pin"]) {
        const f = ACH.choices.find((x) => x.id === c).field, v = who[f];
        if (!achOn(v))
            continue;
        const one = !Array.isArray(v), rows = (one ? [v] : v), e = adChoiceEntry(platform, c), keep = [];
        let why = "";
        for (const r of rows) {
            const cc = of(r);
            had.add(cc);
            const w = adWay(platform, c, goal, cc ? [cc] : []);
            if (shut.has(cc))
                continue;
            const km = typeof r === "object" ? r.km ?? 0 : 0;
            if (w[0] === "no")
                why ||= w[1];
            else if (c === "pin" && e?.km && !(km >= e.km[0] && km <= e.km[1]))
                why ||= "km";
            else if (keep.length >= (e?.most ?? Infinity))
                why ||= "most";
            else {
                keep.push(r);
                got.add(cc);
            }
        }
        if (why)
            less.push([c, why, rows.filter((r) => !shut.has(of(r))).length - keep.length]);
        if (keep.length)
            own[f] = one ? keep[0] : keep;
    }
    const on = lands.filter((c) => !shut.has(c) && (!had.has(c) || got.has(c)) && adWay(platform, "country", goal, [c])[0] !== "no"), rest = out.filter((r) => on.includes(r.cc));
    if (rest.length)
        own["places_out"] = rest;
    return { ...own, countries: on };
}
const ACF = AD_CHOICES.fair;
/** The special kinds of ads, and those that must be open to everybody (catalog/ad-choices.v1.json fair). */
export const AD_KINDS = ACF.kinds, AD_EVERYBODY = ACF.everybody;
/** The choices of this audience that shut out an age, a gender or an area: a home, a job or a loan may have none. */
export function adShuts(who) {
    const a = who["age"], wed = (who["interests"] ?? []).some((x) => ACF.subjects.includes(x));
    return [...adChoicesUsed(who).filter((c) => ACF.shut.includes(c) && !(c === "age" && a[0] <= AD_PEOPLE.age[0] && a[1] === null)), ...(wed ? ["interests"] : [])];
}
/** What a special kind of ad (who.about) closes here. fair: LynkOmni's own rule, everywhere; platform and km: the platform's own. */
export function adFair(platform, who) {
    const a = who["about"], lands = achLands(who);
    if (!a)
        return [];
    if (a === "politics") {
        const e = Object.hasOwn(ACF.politics, platform) ? ACF.politics[platform] : null;
        return e && !lands.some((l) => e.off.includes(l)) ? [] : [["about", "platform"]];
    }
    if (!ACF.everybody.includes(a))
        return [];
    const shut = adShuts(who), out = shut.map((c) => [c, "fair"]), v = who["near"], near = Array.isArray(v) ? v : v ? [v] : [], on = adChoicesUsed(who);
    for (const e of Object.hasOwn(ACF.platforms, platform) ? ACF.platforms[platform] : []) {
        if (!lands.some((l) => e.lands.includes(l)) || !(e.about ?? ACF.everybody).includes(a))
            continue;
        if (e.asks && !(who["permits"] ?? []).includes(platform))
            out.push(["about", "ask"]);
        for (const c of e.no)
            if (on.includes(c) && !shut.includes(c))
                out.push([c, "platform"]);
        if (near.some((r) => e.lands.includes(r.cc || (lands[0] ?? "")) && (r.km || 0) < (e.km ?? 0)))
            out.push(["pin", "km"]);
    }
    return out;
}
/** The special kind these words look like, or "": it only makes LynkAds ask. */
export function adLooks(texts) {
    const t = texts.map((x) => x.normalize("NFC")).join(" ").toLowerCase().replaceAll("\u2019", "'"), letter = /\p{L}$/u;
    for (const k of ACF.kinds)
        for (const w of ACF.words[k])
            for (let i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) {
                const n = w.codePointAt(0);
                if (!i || n > 0x3000 || (n >= 0xe00 && n < 0xe80) || !letter.test(t.slice(Math.max(0, i - 2), i)))
                    return k;
            }
    return "";
}
/** One audience in this platform's own choices (improvement 213): what it gets, what is less than was chosen, and what it cannot keep to at all. */
export function adTurn(platform, who, goal = "") {
    const less = [], no = adFair(platform, who), own = achWhere(platform, who, goal, less), lands = own.countries;
    if (!lands.length)
        return [null, [], less.length ? less.map(([c, w]) => [c, w]) : [["country", "platform"]]];
    for (const c of adChoicesUsed(who))
        if ((who["gone"] ?? []).includes(c) && !no.some((x) => x[0] === c))
            no.push([c, "gone"]);
    for (const c of adChoicesUsed(who)) {
        const x = ACH.choices.find((y) => y.id === c);
        if (x.kind === "where")
            continue;
        let v = who[x.field];
        const [w, why] = adWay(platform, c, goal, lands), e = adChoiceEntry(platform, c);
        if (x.asks && (w === "no" || achAll(who)))
            continue;
        if (w === "no") {
            no.push([c, why]);
            continue;
        }
        if (c === "age") {
            const a = v, y = adAges(platform, a);
            if (!y) {
                no.push([c, "bands"]);
                continue;
            }
            if (y[0] !== a[0] || y[1] !== a[1])
                less.push([c, "bands", y]);
            v = y;
        }
        else if (c === "devices" && e?.kinds) {
            const d = v, y = e.kinds.filter((g) => g.some((k) => d.includes(k))).flatMap((g) => g.filter((k) => d.includes(k)));
            if (!y.length) {
                no.push([c, "kinds"]);
                continue;
            }
            if (y.length < d.length)
                less.push([c, "kinds", y]);
            v = y;
        }
        else if (c === "events") {
            const all = v, run = who["run"], y = all.filter((z) => !run || (run[0] <= z.end + e.closes && run[1] >= z.start - e.opens));
            if (!y.length) {
                no.push([c, "closed"]);
                continue;
            }
            if (y.length < all.length)
                less.push([c, "closed", y.map((z) => z.name)]);
            v = y;
        }
        else if (c === "words_out" && v.length > (e?.most ?? Infinity)) {
            no.push([c, "most"]);
            continue;
        }
        else if (Array.isArray(v) && v.length > (e?.most ?? Infinity)) {
            v = v.slice(0, e.most);
            less.push([c, "most", v.length]);
        }
        own[x.field] = v;
    }
    return no.length ? [null, [], no] : [own, less, []];
}
/** The days an ad for these events may run at this platform inside its own days. */
export function adOpenDays(platform, events, first, last) {
    const e = adChoiceEntry(platform, "events");
    return [Math.max(first, Math.min(...events.map((x) => x.start)) - e.opens), Math.min(last, Math.max(...events.map((x) => x.end)) + e.closes)];
}
/** Whether a platform wants to say yes itself to such an ad, and has not. */
export const adAsksFirst = (platform, who) => adFair(platform, who).some(([c, w]) => c === "about" && w === "ask");
/** An account name on a platform, tidied to @name, or "" when it is none. */
export function adHandle(text) { const m = /^(?:https:\/\/(?:www\.)?(?:x|twitter)\.com\/)?@?([A-Za-z0-9_]{1,15})\/?$/.exec(text.trim()); return m ? `@${m[1]}` : ""; }
/** Words, accounts and how strict: the working limits, and what each platform keeps to. */
export const AD_BESIDE = AD_CHOICES.beside;
/** What an ad stands next to at one platform: what goes there, and the names of what it cannot keep to. */
export function adBeside(platform, a) {
    const keeps = Object.hasOwn(AD_BESIDE.platforms, platform) ? AD_BESIDE.platforms[platform].keeps : [], own = {}, no = [];
    for (const [k, v] of [["words", a.words ?? []], ["accounts", a.accounts ?? []], ["level", a.level === "strict" ? "strict" : ""]])
        if (v.length) {
            if (keeps.includes(k))
                own[k] = v;
            else
                no.push(k);
        }
    return [own, no];
}
/** What this platform cannot keep to at all. A platform with a miss never gets the ad: nothing widens in silence. */
export const adMisses = (platform, who, goal = "") => adTurn(platform, who, goal)[2];
export function adHints(platform, who, goal = "") {
    const d = who["devices"] ?? [], part = (c) => c === "devices" && (adChoiceEntry(platform, c)?.kinds ?? []).some((g) => g.some((k) => d.includes(k)) && g.some((k) => !d.includes(k)));
    const go = Boolean(who["alone"]) && !achAll(who) && adWay(platform, "alone", goal, achLands(who))[0] !== "no";
    return adChoicesUsed(who).filter((c) => { const w = adWay(platform, c, goal, achLands(who))[0]; return w === "hint" || (w === "exact" && (part(c) || (go && AD_PEOPLE.alone.includes(c)))); });
}
/** A YouTube channel (@name) or video, tidied, or "" when it is neither. */
export function adChannel(text) {
    const t = text.trim(), a = /^(?:https?:\/\/)?(?:(?:www\.|m\.)?youtube\.com\/)?(@[\p{L}\p{N}_.-]{3,30})\/?$/u.exec(t);
    if (a)
        return a[1];
    return /^(?:https?:\/\/)?(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&].*)?$/.exec(t)?.[1] ?? "";
}
/** What is wrong with the choices about people (core/ad_choices.py people_wrong): each choice's name once. */
export function adPeopleWrong(who) {
    const P = AD_PEOPLE, out = [], has = (f) => who[f] !== undefined, some = (f, known, most = 99) => { const v = who[f]; return !has(f) || (Array.isArray(v) && v.length > 0 && v.length <= most && new Set(v).size === v.length && (!known || v.every((x) => known.includes(x)))); }, text = (f) => (who[f] ?? []).some((w) => !String(w).trim() || [...String(w)].length > P.letters);
    if (has("age")) {
        const v = who["age"], a = v?.[0], b = v?.[1];
        if (!(Array.isArray(v) && v.length === 2 && Number.isInteger(a) && a >= P.age[0] && a <= P.age[1] && (b === null || (Number.isInteger(b) && b >= a && b < P.age[1]))))
            out.push("age");
    }
    if (!some("gender", P.genders, 1))
        out.push("gender");
    if (!some("interests", [...P.interests, ...P.habits]))
        out.push("interests");
    if (!some("jobs", P.jobs))
        out.push("jobs");
    if (!some("ready", P.interests))
        out.push("ready");
    if (!some("words", null, P.words) || text("words"))
        out.push("words");
    const k = who["knows"];
    if (k !== undefined && !(k?.how?.length && k.how.every((x) => P.knows.includes(x)) && Number.isInteger(k.days) && k.days >= P.days[0] && k.days <= P.days[1]))
        out.push("knows");
    if (!some("similar", null, 20))
        out.push("similar");
    if (!some("devices", P.devices))
        out.push("devices");
    if (!some("systems", P.systems))
        out.push("systems");
    const c = who["channels"], all = [...(c?.in ?? []), ...(c?.out ?? [])];
    if (c !== undefined && !(c && Object.keys(c).every((x) => x === "in" || x === "out") && all.length > 0 && all.length <= P.channels && all.every((x) => adChannel(x))))
        out.push("channels");
    if (!some("topics", null, P.topics) || text("topics"))
        out.push("topics");
    const a = who["acts"];
    if (a !== undefined && !(a?.how?.length && a.how.every((x) => P.acts.includes(x)) && (a.about ?? []).every((x) => P.interests.includes(x)) && P.acts_days.includes(a.days)))
        out.push("acts");
    if (!some("venues", P.venues))
        out.push("venues");
    for (const f of ["said", "words_out"])
        if (!some(f, null, P[f]) || text(f))
            out.push(f);
    if (!some("fans", null, P.fans) || (who["fans"] ?? []).some((w) => !adHandle(w)))
        out.push("fans");
    const ev = who["events"];
    if (ev !== undefined && !(Array.isArray(ev) && ev.length > 0 && ev.length <= P.events && new Set(ev.map((x) => x.id)).size === ev.length && ev.every((x) => x.id && (x.name ?? "").trim() && Number.isInteger(x.start) && Number.isInteger(x.end) && x.start <= x.end)))
        out.push("events");
    if (!some("hashtags", null, P.hashtags) || (who["hashtags"] ?? []).some((w) => !/^[\p{L}\p{N}\p{M}_]{1,80}$/u.test(w)))
        out.push("hashtags");
    return out;
}
