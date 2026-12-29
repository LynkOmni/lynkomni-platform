import { MARKET } from "./market.generated.js";
const F = MARKET.find, MK_DAY = 86_400;
const CATS = MARKET.categories;
/** Whole-number division rounded half up, exact for every amount (amounts are never negative). */
const mkHalfUp = (top, bottom) => Number((2n * top + bottom) / (2n * bottom));
const mkWhole = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const byKey = (key) => (a, b) => {
    const x = key(a), y = key(b);
    for (let i = 0; i < x.length; i++) {
        if (x[i] < y[i])
            return -1;
        if (x[i] > y[i])
            return 1;
    }
    return 0;
};
/** The categories a shop may list in now; one with its own legal rules stays closed until they are built. */
export const mkOpenCategories = (group) => Object.keys(CATS).filter((c) => !CATS[c].opens_in && (group === undefined || CATS[c].group === group));
export function mkWays(x) {
    const c = CATS[x.category];
    if (!c || c.opens_in)
        return [];
    const allowed = MARKET.kinds[c.kind];
    return allowed.filter((w) => (x.ways?.length ? x.ways : allowed).includes(w));
}
export const mkShown = (x) => x.live && mkWhole(x.price) && mkWays(x).length > 0;
/** The words of a text, for matching: small letters, no accents, split at anything that is not a letter, a mark or a digit. */
export const mkWords = (text) => text.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** Scripts written without spaces: a match may start inside a run. */
const joined = (w) => /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]/.test(w);
function score(x, asked, label) {
    const name = mkWords(x.name), other = [...mkWords(x.text ?? ""), ...mkWords(label), ...mkWords(x.shop)];
    const starts = (list, q) => list.some((w) => w.startsWith(q) || (joined(q) && w.includes(q)));
    let total = 0;
    for (const q of asked) {
        if (name.includes(q))
            total += F.score.name_whole;
        else if (starts(name, q))
            total += F.score.name_start;
        else if (starts(other, q))
            total += F.score.other_start;
        else
            return 0;
    }
    return total;
}
/** The rating in tenths of a star, or null below the least number of reviews (a rating is never made up). */
export const mkStars = (x) => ((x.reviews ?? 0) >= F.rating_from_reviews ? mkHalfUp(10n * BigInt(x.stars_sum ?? 0), BigInt(x.reviews)) : null);
/** A product's own number (the one under its barcode: 8, 12, 13 or 14 digits) as 14 digits, or null when it is not one. */
export function mkProductCode(text) {
    const n = (text ?? "").normalize("NFKC").replace(/[ -]/g, "");
    if (!MARKET.picture.code_digits.includes([...n].length) || !/^\p{Nd}+$/u.test(n))
        return null;
    const d = mkDigits(n);
    return [...d].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0 && Number(d) ? d.padStart(14, "0") : null;
}
/** The listings that match every word and every filter, in order; what is priced in another currency than the price filter's is left
 *  out and counted, never converted by guess. */
/** The last part of an item's address: its readable name (made by the cloud, core/readable.py), then the id that decides. */
export const mkItemPart = (x) => (x.slug ? `${x.slug}-${x.id}` : x.id);
/** The id in the last part of an address, read in any case, or null. */
export const mkItemId = (part) => /^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?(LOLST-\d{4}-\d{4}-\d{4})$/i.exec(part)?.[1]?.toUpperCase() ?? null;
export function mkFind(listings, query = "", f = {}, sort = "best", labels = {}) {
    const asked = mkWords([...query].slice(0, F.longest_query).join("")).slice(0, F.most_words);
    if (query.trim() && !asked.length)
        return { ids: [], other_currency: 0 };
    const code = mkProductCode(query); // a product's number finds only that product
    let other = 0;
    const kept = [];
    for (const x of listings) {
        if (!mkShown(x))
            continue;
        const s = code ? Number(mkProductCode(x.code) === code) : asked.length ? score(x, asked, labels[x.category] ?? "") : 0, stars = mkStars(x), metres = x.metres ?? null;
        if ((asked.length && !s) || (f.group && CATS[x.category].group !== f.group) || (f.category && x.category !== f.category) || (f.way && !mkWays(x).includes(f.way)) || (f.in_stock && !x.in_stock)
            || (f.condition && x.condition !== f.condition) || (f.stars_from !== undefined && (stars === null || stars < f.stars_from)) || (f.metres_to !== undefined && (metres === null || metres > f.metres_to)))
            continue;
        if (f.price_from !== undefined || f.price_to !== undefined) {
            if (x.currency !== f.currency) {
                other++;
                continue;
            }
            if (x.price < (f.price_from ?? 0) || (f.price_to !== undefined && x.price > f.price_to))
                continue;
        }
        kept.push({ x, s, stars, metres });
    }
    const cur = (k) => [k.x.currency !== f.currency, k.x.currency];
    const keys = {
        best: (k) => [-k.s, -k.x.listed, k.x.id], newest: (k) => [-k.x.listed, k.x.id], price_low: (k) => [...cur(k), k.x.price, k.x.id], price_high: (k) => [...cur(k), -k.x.price, k.x.id],
        nearest: (k) => [k.metres === null, k.metres ?? 0, k.x.id], rating: (k) => [k.stars === null, -(k.stars ?? 0), -(k.x.reviews ?? 0), k.x.id],
    };
    kept.sort(byKey(Object.hasOwn(keys, sort) ? keys[sort] : keys["best"]));
    return { ids: kept.map((k) => k.x.id), other_currency: other };
}
/** How many items each open category has now; an empty category is not offered. */
export function mkCounts(listings) {
    const out = {};
    for (const c of mkOpenCategories()) {
        const n = listings.filter((x) => x.category === c && mkShown(x)).length;
        if (n)
            out[c] = n;
    }
    return out;
}
export const mkPublicPage = (n) => n >= MARKET.public_page_from;
/** The price of one kilogram, litre, metre or piece, or null when the seller gave no size. */
export function mkUnitPrice(x) {
    const u = x.unit;
    if (!u || !MARKET.compare.units.includes(u.per) || !mkWhole(u.qty_milli) || !u.qty_milli)
        return null;
    return { amount: mkHalfUp(BigInt(x.price) * 1000n, BigInt(u.qty_milli)), per: u.per };
}
/** Two to four different listings side by side; what is best is marked only among those that can truly be compared. */
export function mkCompare(items) {
    if (items.length < MARKET.compare.least || items.length > MARKET.compare.most || new Set(items.map((x) => x.id)).size !== items.length || !items.every(mkShown))
        return null;
    const units = items.map(mkUnitPrice), stars = items.map(mkStars), rated = stars.filter((s) => s !== null);
    const oneMoney = new Set(items.map((x) => x.currency)).size === 1, oneUnit = oneMoney && units.every((u) => u !== null) && new Set(units.map((u) => u.per)).size === 1;
    return items.map((x, i) => ({ id: x.id, price: x.price, currency: x.currency, unit: units[i], stars: stars[i], ways: mkWays(x), best_price: oneMoney && x.price === Math.min(...items.map((y) => y.price)),
        best_unit: oneUnit && units[i].amount === Math.min(...units.map((u) => u.amount)), best_stars: rated.length > 1 && stars[i] === Math.max(...rated) }));
}
/** The ways every item of one shop's basket shares; `split` when none is shared (each part is then received in its own way). */
export function mkBasketWays(items) {
    const each = items.map(mkWays), ways = Object.keys(MARKET.ways).filter((w) => each.length > 0 && each.every((e) => e.includes(w)));
    return { ways, split: each.length > 0 && !ways.length };
}
/** The seller's own delivery fee, or why it is not offered here. A distance is charged by each started kilometre. */
export function mkOwnFee(r, goods, metres = null, area = null) {
    let fee = 0;
    if (!MARKET.delivery.rules.includes(r.rule))
        return { why: "not_offered" };
    if (r.rule === "distance") {
        if (metres === null)
            return { why: "no_place" };
        if (metres > r.most_metres)
            return { why: "too_far" };
        fee = r.base + r.per_km * Math.ceil(metres / 1000);
    }
    else if (r.rule === "area") {
        if (area === null)
            return { why: "no_place" };
        if (!Object.hasOwn(r.areas, area))
            return { why: "not_there" };
        fee = r.areas[area];
    }
    else if (r.rule === "fixed")
        fee = r.fee;
    return { fee: r.free_from !== undefined && goods >= r.free_from ? 0 : fee };
}
/** What the buyer may choose between, cheapest first, each with its whole fee, who pays it, its time and rating. LynkOmni's share is
 *  part of the fee, never added to it, and only on a delivery LynkOmni matched. */
export function mkDeliveryChoices(shop, goods, metres = null, area = null, offers = [], shareBps = 0) {
    const out = [];
    let closed = null;
    if (shop.own) {
        const r = mkOwnFee(shop.own, goods, metres, area);
        if ("fee" in r)
            out.push({ id: "own", by: shop.own.by ?? "own_rider", fee: r.fee, seller_pays: 0, buyer_pays: r.fee, share: 0, minutes: shop.own.minutes ?? null, stars: null });
        else
            closed = r.why;
    }
    for (const o of shop.show_offers ? offers : []) {
        if (!o.verified || !mkWhole(o.fee))
            continue;
        const pays = Math.min(o.fee, shop.pays_up_to ?? 0);
        out.push({ id: o.id, by: "matched", fee: o.fee, seller_pays: pays, buyer_pays: o.fee - pays, share: mkHalfUp(BigInt(o.fee) * BigInt(shareBps), 10000n), minutes: o.minutes ?? null, stars: o.stars ?? null });
    }
    out.sort(byKey((c) => [c.buyer_pays, c.minutes === null, c.minutes ?? 0, c.id]));
    return { choices: out, closed };
}
/** The full amount before paying, or null when a line or the way is not whole and clear. */
export function mkTotals(lines, way, choice = null) {
    const w = MARKET.ways[way];
    if (!w || !lines.length || (choice !== null) !== w.fee || lines.some((x) => !mkWhole(x.price) || !mkWhole(x.qty_milli) || !x.qty_milli))
        return null;
    const goods = lines.reduce((s, x) => s + mkHalfUp(BigInt(x.price) * BigInt(x.qty_milli), 1000n), 0), delivery = choice?.buyer_pays ?? 0;
    return { goods, delivery, total: goods + delivery, cash: w.cash };
}
/** Whether a message the person asked for goes out now: once for each lower price, and once when an item is back. */
export function mkAlertDue(a, x, now) {
    if (now >= a.asked + MARKET.alerts.days * MK_DAY || !mkShown(x) || x.currency !== a.currency || !x.in_stock)
        return false;
    return a.kind === "price_drop" ? x.price < (a.told === null ? a.price : Math.min(a.told, a.price)) : a.kind === "back_in_stock" && a.told === null;
}
/** Today's price beside the price paid then. */
export function mkBuyAgain(line, x) {
    if (!x || !mkShown(x))
        return { state: "gone", price: null };
    if (!x.in_stock)
        return { state: "out_of_stock", price: x.price };
    if (x.currency !== line.currency)
        return { state: "other_currency", price: x.price };
    return { state: x.price === line.price ? "same" : x.price < line.price ? "lower" : "higher", price: x.price };
}
const STEPS = MARKET.orders.steps;
/** null when this side may move the order now, otherwise why not. */
export function mkMayMove(step, to, who) {
    const s = STEPS[step];
    if (!s.to.length)
        return "ended";
    if (!MARKET.orders.by[who].includes(to))
        return "not_yours";
    return !s.to.includes(to) || (who === "buyer" && !MARKET.orders.buyer_may_cancel.includes(step)) ? "not_now" : null;
}
/** All that was paid, delivery included, as soon as the order ends without being received; otherwise 0. */
export const mkOwedBack = (paid, step) => (!STEPS[step].to.length && step !== "received" ? paid : 0);
/** The one of the five states a person sees for this step. */
export const mkShownState = (step) => STEPS[step].state;
const CONTACT = /[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/|www\.|(?:\p{Nd}[\s().-]*){7,}/u, MK_HOUR = 3600;
export const mkLineValue = (l) => mkHalfUp(BigInt(l.price) * BigInt(l.qty_milli), 1000n);
/** What a buyer may report now. `since` is when it was received, or placed while it is still to come. */
export function mkProblemKinds(step, since, now) {
    if (step === "received" && now >= since + MARKET.problems.days * MK_DAY)
        return [];
    return Object.entries(MARKET.problems.kinds).filter(([, k]) => k.steps.includes(step) && now >= since + (k.after_hours ?? 0) * MK_HOUR).map(([k]) => k);
}
/** The most that may be given back for the chosen items: what they cost, with the delivery when every item is meant, never more than is left. */
export function mkMostBack(lines, delivery, already, picked, given = {}) {
    const all = lines.every((l) => picked.includes(l.listing)), sum = (x) => x.reduce((n, l) => n + mkLineValue(l), 0);
    return Math.max(0, Math.min(lines.filter((l) => picked.includes(l.listing)).reduce((n, l) => n + Math.max(0, mkLineValue(l) - (given[l.listing] ?? 0)), 0) + (all ? delivery : 0), sum(lines) + delivery - already));
}
/** What has gone back for each item once `amount` more is given for `picked`, so no item is ever paid back twice. */
export function mkSpreadBack(lines, picked, amount, given = {}) {
    const out = { ...given };
    for (const l of lines) {
        const n = picked.includes(l.listing) ? Math.min(amount, Math.max(0, mkLineValue(l) - (out[l.listing] ?? 0))) : 0;
        if (n) {
            out[l.listing] = (out[l.listing] ?? 0) + n;
            amount -= n;
        }
    }
    return out;
}
export const mkOverdue = (askedAt, now) => now >= askedAt + MARKET.problems.answer_hours * MK_HOUR;
export const mkReturnRuleOk = (r) => !!r && mkWhole(r.days) && r.days > 0 && r.days <= MARKET.returns.most_days && MARKET.returns.who_pays.includes(r.who_pays);
/** null when this item can go back now, otherwise why not. The rule is the one on the day it was bought. */
export function mkMayReturn(rule, category, receivedAt, now) {
    if (!MARKET.returns.kinds.includes(CATS[category]?.kind ?? ""))
        return "not_this_kind";
    if (!mkReturnRuleOk(rule))
        return "no_returns";
    return now >= receivedAt + rule.days * MK_DAY ? "too_late" : null;
}
/** null when the review can be shown, otherwise why not. */
export function mkReviewProblem(stars, text) {
    if (!mkWhole(stars) || stars < 1 || stars > MARKET.reviews.stars)
        return "stars";
    if ([...text].length > MARKET.reviews.longest_text)
        return "too_long";
    return CONTACT.test(text) ? "contact_details" : null;
}
export const mkMayReview = (step, receivedAt, now) => step === "received" && now < receivedAt + MARKET.reviews.days * MK_DAY;
/** The day (counted from 1 January 1970) of the n-th order; a month keeps its day, or takes its last one. */
export function mkRegularDay(first, every, n) {
    if (every !== "month")
        return first + n * (every === "week" ? 7 : 14);
    const d = new Date(first * MK_DAY * 1000), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, last = Date.UTC(y, m + 1, 0) / 1000 / MK_DAY;
    return Math.min(Date.UTC(y, m, 1) / 1000 / MK_DAY + d.getUTCDate() - 1, last);
}
/** One item's price in a regular order: the shop's own discount, rounded once, half up. */
export const mkRegularPrice = (price, offBps) => price - mkHalfUp(BigInt(price) * BigInt(offBps), 10000n);
export const mkMayRepeat = (items) => items.length > 0 && items.every((x) => MARKET.regular.kinds.includes(CATS[x.category]?.kind ?? ""));
export const mkRegularMost = (total, pct) => total + mkHalfUp(BigInt(total) * BigInt(pct), 100n);
/** What the shop may do with an order now, the good way first. Handing over needs the buyer's own code. */
export function mkShopNext(step, way) {
    switch (step) {
        case "placed": return ["accepted", "refused"];
        case "accepted": return ["ready", "failed"];
        case "ready": return [way === "delivery" ? "on_the_way" : way === "online" ? "done_online" : "hand_over", "failed"];
        case "on_the_way": return ["hand_over", "failed"];
        default: return [];
    }
}
export const mkFewer = (n) => n > 0 && n < MARKET.seller_figures.smallest;
export const mkPerHundred = (part, all) => (all >= MARKET.seller_figures.smallest && part <= all ? mkHalfUp(1000n * BigInt(part), BigInt(all)) : null);
export function mkChange(now, before) {
    if (before < MARKET.seller_figures.smallest)
        return null;
    return (now >= before ? 1 : -1) * mkHalfUp(100n * BigInt(Math.abs(now - before)), BigInt(before));
}
const HELP = MARKET.helper, SIZES = new Set(HELP.sizes.map((x) => mkWords(x).join("")));
/** Whether what follows a number is a size, and what is left of it: in a script without spaces a size may start a longer run. */
function afterNumber(run) {
    if (SIZES.has(run))
        return [true, ""];
    if (joined(run))
        for (let n = run.length - 1; n > 0; n--)
            if (SIZES.has(run.slice(0, n)))
                return [true, run.slice(n)];
    return [false, run];
}
const mkDigits = (s) => [...s].filter((c) => /\p{Nd}/u.test(c)).map((c) => { let z = c.codePointAt(0); const at = z; while (at - z < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1)))
    z--; return String(at - z); }).join("");
const mkChars = (s) => [...s].length;
/** The listing's own word when a typed word means it: the same start, or the same word with a short ending; null otherwise. */
const HANGUL = /[\u1100-\u11ff]/; // a Korean syllable is up to three letters here
function mkLike(asked, word) {
    if (asked === word || (joined(asked) && (asked.includes(word) || word.includes(asked))))
        return mkChars(word) > 1 || asked === word || /[\u3400-\u9fff]/.test(word) ? word : null;
    if (mkChars(asked) >= HELP.word_from && word.startsWith(asked))
        return asked;
    return mkChars(word) >= HELP.word_from && asked.startsWith(word) && mkChars(asked) - mkChars(word) <= HELP.ending * (HANGUL.test(word) ? 3 : 1) ? word : null;
}
/** The words that name a thing: a short word between others (for, and, de, la) names nothing; numbers and sizes neither. */
const mkNaming = (name) => mkWords(name).filter((x, i, w) => !/^\p{Nd}+$/u.test(x) && !(/^\p{Nd}/u.test(x) && SIZES.has(x.replace(/^\p{Nd}+/u, ""))) && !(i > 0 && /^\p{Nd}+$/u.test(w[i - 1]) && SIZES.has(x))).filter((x, i, w) => i === 0 || i === w.length - 1 || mkChars(x) > HELP.word_from || joined(x) || HANGUL.test(x));
const inOrder = (a, b) => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d)
        return d;
} return x.length - y.length; };
/** What a person asks for in their own words. A number is the most to pay unless a size follows it; a word counts only when a shop uses it. */
export function mkHelpRead(typed, listings, labels, wayLabels, decimals) {
    const text = [...typed].slice(0, F.longest_query).join("").normalize("NFKC");
    let price = null, last = 0;
    const rest = [];
    for (const m of text.matchAll(/(\p{Nd}+(?:[.,\u066b\u066c\u00a0\u202f ]\p{Nd}{3}(?!\p{Nd}))*)(?:[.,\u066b](\p{Nd}{1,2})(?!\p{Nd}))?[ \u00a0]*([\p{L}\p{M}\u05f4\u200c]*)/gu)) {
        rest.push(text.slice(last, m.index));
        last = m.index + m[0].length;
        const all = mkDigits(m[1]), part = mkDigits(m[2] ?? ""), [size, left] = afterNumber(mkWords(m[3] ?? "").join(""));
        rest.push(` ${left} `);
        if (size || part.length > decimals || all.length > 12)
            continue;
        price = Math.max(price ?? 0, Number(all + part.padEnd(decimals, "0"))) || null;
    }
    let asked = mkWords(rest.join("") + text.slice(last));
    const way = Object.keys(MARKET.ways).find((w) => { const l = mkWords(wayLabels[w] ?? ""); return l.length === 1 && asked.includes(l[0]); }) ?? null;
    if (way) {
        const l = mkWords(wayLabels[way])[0];
        asked = asked.filter((a) => a !== l);
    }
    const known = [...new Set(listings.filter(mkShown).flatMap((x) => [...mkNaming(x.name), ...mkNaming(labels[x.category] ?? "")]))], terms = [];
    for (const a of asked) {
        const best = known.flatMap((w) => mkLike(a, w) ?? []).sort((x, y) => mkChars(y) - mkChars(x) || inOrder(x, y))[0];
        if (best && !terms.includes(best))
            terms.push(best);
    }
    return { terms: terms.slice(0, F.most_words), price_to: price, way };
}
/** Items that fit everything, one for each thing named, the closest above the price, or none: only what can be bought now. */
export function mkHelpSuggest(listings, read, currency, labels) {
    if (!read.terms.length)
        return { mode: "none", ids: [] };
    const f = { in_stock: true, ...(read.way ? { way: read.way } : {}) }, under = { ...f, currency, ...(read.price_to ? { price_to: read.price_to } : {}) };
    const ids = mkFind(listings, read.terms.join(" "), under, "best", labels).ids;
    if (ids.length)
        return { mode: "all", ids: ids.slice(0, HELP.suggest) };
    const near = read.price_to ? mkFind(listings.filter((x) => x.currency === currency), read.terms.join(" "), f, "price_low", labels).ids.slice(0, 1) : [];
    if (near.length)
        return { mode: "over", ids: near }; // one thing that is all of it, only dearer, says more than parts of it
    const each = [];
    if (read.terms.length > 1)
        for (const w of read.terms) {
            const id = mkFind(listings, w, under, "best", labels).ids[0];
            if (id && !each.includes(id))
                each.push(id);
        }
    return { mode: each.length ? "each" : "none", ids: each };
}
/** The sentences of the shop's own text that hold a word of the question; none when the shop does not say. */
export function mkHelpSay(question, text) {
    const asked = mkWords(question).filter((w) => mkChars(w) >= HELP.word_from || joined(w));
    return text.split(/(?<=[.!?\u3002\uff01\uff1f\u061f\u0964\u1362])\s*|\n+/).map((p) => (p ?? "").trim()).filter((p) => p && asked.some((a) => mkWords(p).some((w) => mkLike(a, w)))).slice(0, HELP.say);
}
/** For its size, how many of the similar items cost more; null when nothing can truly be compared. */
export function mkHelpValue(x, listings) {
    const u = mkUnitPrice(x);
    if (!u)
        return null;
    const near = listings.filter((y) => y.id !== x.id && mkShown(y) && y.category === x.category && y.currency === x.currency).map(mkUnitPrice).filter((n) => n !== null && n.per === u.per);
    return near.length ? { cheaper: near.filter((n) => u.amount < n.amount).length, of: near.length } : null;
}
/** The problem and the items a person's own words name. A kind only when one fits best; nothing is guessed. */
export function mkHelpReport(text, lines, kinds, kindLabels) {
    const said = mkWords(text).filter((w) => mkChars(w) >= HELP.word_from || joined(w));
    const fits = (named) => [...new Set(named)].filter((w) => said.some((a) => mkLike(a, w))).length;
    const n = kinds.map((k) => fits(mkWords(kindLabels[k] ?? "").filter((w) => mkChars(w) > HELP.word_from || joined(w)))), top = Math.max(0, ...n), best = top ? kinds.filter((_, i) => n[i] === top) : [];
    return { kind: best.length === 1 ? best[0] : null, items: lines.filter((l) => fits(mkNaming(l.name))).map((l) => l.listing) };
}
