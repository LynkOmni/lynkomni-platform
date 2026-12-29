/** The voter's side of LynkVote on the voter's own device (VOTE UPDATE 68.14, build section 7): the port of core/vote_voter.py, checked
 *  against contract/vectors/vote-voter.v1.json. What a voter marks is looked at before anything is locked; a test is read on a second
 *  device; a code sheet's check number is opened here. */
import { sha256 } from "./sha256.js";
import { VOTE } from "./vote.generated.js";
import { encrypt, hex, hmacSha256, lockBallot, publicBallot, seededRng } from "./votecrypto.js";
export const VOTER = VOTE.voter;
const vvUtf = (s) => new TextEncoder().encode(s);
const vvHash = (...xs) => hex(sha256(vvUtf(xs.join("|"))));
const vvByText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function vvLook(ballot, options, marks, o = {}) {
    const out = (values, stop = null, warn = null) => ({ values: stop ? null : values, stop, warn }), n = Array.from({ length: options }, (_, i) => i);
    if (ballot === "choose" || ballot === "approve" || ballot === "rank") {
        const m = marks;
        if (m.some((x) => !Number.isInteger(x) || x < 0 || x >= options))
            return out(null, "not_allowed");
        if (new Set(m).size !== m.length)
            return out(null, ballot === "rank" ? "rank_twice" : "not_allowed");
        if (!m.length)
            return o.blank || ballot !== "choose" ? out(n.map(() => 0), null, "blank") : out(null, "too_few");
        if (ballot === "choose" && m.length > 1)
            return out(null, "too_many");
        return ballot === "rank" ? out(n.map((i) => m.indexOf(i) + 1), null, m.length < options ? "only_some" : null) : out(n.map((i) => (m.includes(i) ? 1 : 0)));
    }
    const r = marks, vals = n.map((i) => r[i] ?? 0), given = n.filter((i) => i in r).length;
    if (vals.some((v) => !Number.isInteger(v) || v < 0))
        return out(null, "not_allowed");
    if (ballot === "points") {
        const have = o.points || options, used = vals.reduce((a, b) => a + b, 0);
        return used > have ? out(null, "points_over") : used < have ? out(null, "points_left") : out(vals);
    }
    if (Math.max(...vals) > (o.top || (ballot === "credits" ? 3 : 5)))
        return out(null, "not_allowed");
    return out(vals, null, !given ? "blank" : ballot !== "credits" && given < options ? "only_some" : null);
}
export const vvOrder = (candidates, seed) => candidates.map((c, i) => [vvHash("order", seed, c), i]).sort((a, b) => vvByText(a[0], b[0]) || a[1] - b[1]).map((x) => x[1]);
export function vvWindow(opens, closes, now, earlyFrom = null, earlyGroups = [], group = null) {
    if (closes !== null && now >= closes)
        return "closed";
    if (opens === null || now >= opens)
        return "open";
    return earlyFrom !== null && now >= earlyFrom && (!earlyGroups.length || (group !== null && earlyGroups.includes(group))) ? "early" : "soon";
}
/** A seed made on this device: every random number of one ballot comes from it, so a second device can open a test. */
export const vvSeed = () => hex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
export const vvLockedWith = (seed, h, voteId, contests, choices) => lockBallot(h, voteId, contests, choices, seededRng(seed));
export function vvReadTest(seed, h, contests, ballot) {
    const rng = seededRng(seed), out = [];
    if (ballot.length !== contests.length)
        return null;
    for (const [k, con] of contests.entries()) {
        const c = ballot[k], rs = Array.from({ length: con.options }, () => rng()), vals = [];
        if (c.contest !== con.id || c.cts.length !== con.options)
            return null;
        for (const [i, r] of rs.entries()) {
            const [a, b] = c.cts[i], v = con.values.find((x) => { const e = encrypt(h, x, r); return e[0] === a && e[1] === b; });
            if (v === undefined)
                return null;
            vals.push(v);
        }
        for (let i = con.options * (2 * con.values.length - 1) + 2 * con.totals.length - 1; i > 0; i--)
            rng();
        out.push(vals);
    }
    return out;
}
export const vvPrint = (ballot) => vvHash("ballot", ...ballot.flatMap((c) => c.cts.flatMap((ct) => ct.map((x) => x.toString(16)))));
// ---- code sheets
export const vvTidy = (typed) => [...typed.toUpperCase()].filter((ch) => VOTER.sheet.alphabet.includes(ch)).join("");
export const vvSheetPrint = (voteId, sheet, code) => vvHash("sheet", voteId, sheet, vvTidy(code));
const vvMod = 10 ** VOTER.sheet.confirm_digits, vvPad = (n) => String(n).padStart(VOTER.sheet.confirm_digits, "0");
const vvNumber = (voteId, sheet, code) => parseInt(hex(hmacSha256(vvUtf(vvTidy(code)), vvUtf(`check|${voteId}|${sheet}`))).slice(0, 12), 16) % vvMod;
export const vvSeal = (voteId, sheet, code, number) => vvPad((number + vvNumber(voteId, sheet, code)) % vvMod);
export const vvOpenNumber = (voteId, sheet, code, sealed) => vvPad((Number(sealed) - vvNumber(voteId, sheet, code) + vvMod) % vvMod);
export function vvMakeSheet(h, voteId, contest, sheet, rng) {
    const al = VOTER.sheet.alphabet, paper = [], rows = [], most = contest.values[contest.values.length - 1];
    if (contest.values[0] !== 0 || contest.totals.length > 2 || Math.max(...contest.totals) !== most)
        throw new Error("code sheets are for ballots with one choice");
    for (let i = 0; i < contest.options; i++) {
        const code = Array.from({ length: VOTER.sheet.code_length }, () => al[Number(rng() % BigInt(al.length))]).join(""), number = Number(rng() % BigInt(vvMod));
        rows.push({ print: vvSheetPrint(voteId, sheet, code), ballot: publicBallot(lockBallot(h, voteId, [contest], [Array.from({ length: contest.options }, (_, k) => (k === i ? most : 0))], rng)), sealed: vvSeal(voteId, sheet, code, number) });
        paper.push({ option: i, code: `${code.slice(0, 4)}-${code.slice(4)}`, check: vvPad(number) });
    }
    return { sheet, paper, rows: rows.sort((a, b) => vvByText(a.print, b.print)) };
}
// ---- groups, sides and shares
export function vvGroups(counts, least = VOTE.small_group_min) {
    const all = Object.entries(counts), hide = new Set(all.filter(([, n]) => n > 0 && n < least).map(([g]) => g));
    if (hide.size === 1 && all.length > 1) {
        const rest = all.filter(([g, n]) => !hide.has(g) && n > 0).sort((a, b) => a[1] - b[1] || vvByText(a[0], b[0]));
        if (rest[0])
            hide.add(rest[0][0]);
    }
    return { shown: Object.fromEntries(all.filter(([g]) => !hide.has(g))), hidden: hide.size };
}
export function vvEqual(sides, seed, most = 5) {
    const n = Math.min(most, ...Object.values(sides).map((v) => v.length));
    return Object.fromEntries(Object.entries(sides).map(([k, v]) => [k, [...v].map((i) => [vvHash("talk", seed, i), i]).sort((a, b) => vvByText(a[0], b[0])).slice(0, n).map((x) => x[1])]));
}
export const vvShareBp = (count, total) => (total ? Math.floor((count * 20000 + total) / (2 * total)) : 0);
