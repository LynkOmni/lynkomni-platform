/** Checks a counted vote from its published record alone (VOTE UPDATE 68.7; build section 11): a stranger runs this on their own computer, with no
 *  account, no key and no word from LynkOmni. Every step is worked out again from the mathematics of votecrypto.ts and the counting rules of
 *  votecount.ts; nothing in the record is believed. What it cannot check it says, never counts as passed. The record: services/vote.py record. */
import { VOTE } from "./vote.generated.js";
import { P, G, checkBallot, checkPart, checkPartial, checkShuffle, combineValue, hex, jointKey, modPow, multiply, trackingCode } from "./votecrypto.js";
import * as C from "./votecount.js";
import { sha256 } from "./sha256.js";
const METHODS = VOTE.methods;
/** The text LynkOmni signs: keys in order, one space after commas and colons, everything outside plain letters written as \\u codes. */
export function voteText(v) {
    if (Array.isArray(v))
        return `[${v.map(voteText).join(", ")}]`;
    if (v && typeof v === "object")
        return `{${Object.entries(v).sort(([a], [b]) => vkOrder(a, b)).map(([k, x]) => `${voteText(k)}: ${voteText(x)}`).join(", ")}}`;
    return JSON.stringify(v ?? null).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
const vkOrder = (a, b) => { const x = [...a], y = [...b]; for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d)
        return d;
} return x.length - y.length; };
const vkSha = (v) => hex(sha256(new TextEncoder().encode(voteText(v))));
/** Numbers of the mathematics travel as small hexadecimal text; anything else is not a number of this record. */
function vkBig(v) {
    if (Array.isArray(v))
        return v.map(vkBig);
    if (v && typeof v === "object")
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, vkBig(x)]));
    if (typeof v !== "string" || !/^[0-9a-f]{1,1024}$/.test(v))
        throw new Error("a number of the record is not written as a number");
    return BigInt(`0x${v}`);
}
/** The result, counted again from the opened values with the vote's own method (services/vote.py _count). */
export function countOpened(r, mode, values) {
    const c = r.candidates, seed = r.seed, m = r.method, w = c.length, done = (o, more = {}) => ({ ...o, ...more, method: m, official: true });
    if (mode === "totals") {
        const totals = Object.fromEntries(c.map((x, i) => [x, values[i]])), marks = c.flatMap((x) => Array(totals[x]).fill(x)), one = [totals], top = Math.max(...values, 1), sum = values.reduce((a, b) => a + b, 0);
        const out = m === "yes_no" ? C.yesNo(marks, r.majority, null, r.quorum) : m === "plurality" || m === "weighted" ? C.plurality(marks, c, r.seats, seed) : m === "two_round" ? C.twoRound(marks, c, seed)
            : m === "approval" || m === "score" ? C.score(one, c, top, r.seats, seed) : m === "cumulative" ? C.cumulative(one, c, sum, r.seats, seed) : m === "budget" ? C.budget(one, r.costs, r.budget_total, seed)
                : m === "dhondt" ? C.dhondt(totals, r.seats, 0, seed) : m === "sainte_lague" ? C.sainteLague(totals, r.seats, 0, seed) : m === "modified_sainte_lague" ? C.modifiedSainteLague(totals, r.seats, 0, seed)
                    : C.largestRemainder(totals, r.seats, m.split("_").pop(), 0, seed);
        return done(out, { totals });
    }
    const rows = Array.from({ length: values.length / w }, (_, i) => values.slice(i * w, i * w + w));
    if (METHODS[m].ballot !== "rank") {
        const marked = rows.map((row) => Object.fromEntries(c.map((x, i) => [x, row[i]])));
        return done(m === "star" ? C.star(marked, c, r.top || 5, seed) : m === "majority_judgment" ? C.majorityJudgment(marked, c, r.top || 5, seed) : C.quadratic(marked, c, (r.top || 3) ** 2, seed));
    }
    let spoilt = 0;
    const ballots = [];
    for (const row of rows) {
        const ranks = row.filter((x) => x > 0).sort((a, b) => a - b);
        if (ranks.some((x, i) => x !== i + 1)) {
            spoilt++;
            continue;
        }
        ballots.push(c.map((x, i) => [x, row[i]]).filter(([, n]) => n > 0).sort((a, b) => a[1] - b[1]).map(([x]) => x));
    }
    const out = m === "stv" ? C.stv(ballots, c, r.seats, seed) : m === "irv" ? C.irv(ballots, c, seed) : m === "borda" ? C.borda(ballots, c, seed) : m === "bucklin" ? C.bucklin(ballots, c, seed) : m === "ranked_pairs" ? C.rankedPairs(ballots, c, seed) : C.schulze(ballots, c, seed);
    return done(out, { spoilt });
}
export class VoteChecker {
    sample;
    head = null;
    last = "start";
    n = 0;
    counted = 0;
    odd = 0;
    chain = true;
    skipped = 0;
    codes = new Set();
    kept = [];
    totals = [];
    rows = null;
    rounds = [];
    openings = new Map();
    end = null;
    first = [];
    /** sample: check the proofs of only these ballots (by their place, from 0), for a very large vote; the chain and the totals always cover every ballot. */
    constructor(sample = null) {
        this.sample = sample;
    }
    /** One line of the record; a line that is not understood ends the check with its reason. */
    line(raw) {
        const l = raw;
        if (!l || typeof l !== "object")
            throw new Error("a line of the record is not understood");
        if (l.line === "vote") {
            if (this.head || l["format"] !== 1)
                throw new Error("the record has two starts, or a format this tool does not know");
            const rules = l["rules"];
            if (!Object.hasOwn(METHODS, rules.method))
                throw new Error("the counting method is not known");
            const pubs = l["trustees"].map((t) => ({ index: t["index"], commits: vkBig(t["commits"]), proof: vkBig(t["proof"]) }));
            this.head = { id: l["id"], public_id: l["public_id"], rules, rules_sha256: l["rules_sha256"], voters: l["voters"], pubs, h: jointKey(pubs) };
            this.totals = rules.candidates.map(() => [1n, 1n]);
            return;
        }
        const v = this.head;
        if (!v)
            throw new Error("the record does not start with the vote");
        if (l.line === "ballot") {
            const ballot = l["ballot"].map((c) => ({ contest: c["contest"], cts: vkBig(c["cts"]), proofs: vkBig(c["proofs"]), total_proof: vkBig(c["total_proof"]) }));
            const code = trackingCode(this.last, v.id, ballot);
            if (code !== l["code"] || this.codes.has(code))
                this.chain = false;
            this.last = String(l["code"]);
            this.codes.add(this.last);
            if (v.rules.method === "weighted" || (this.sample && !this.sample(this.n))) {
                this.skipped++;
                if (ballot[0]?.cts.length !== v.rules.candidates.length)
                    this.odd++;
            }
            else if (!checkBallot(v.h, v.id, v.rules.contests, ballot)) {
                this.odd++;
                if (this.first.length < 5)
                    this.first.push(this.last);
            }
            this.n++;
            if (l["counts"] !== true)
                return;
            this.counted++;
            const cts = ballot[0].cts;
            if (METHODS[v.rules.method].secret_count === "homomorphic")
                this.totals = this.totals.map((t, i) => multiply([t, cts[i]]));
            else
                this.kept.push(cts);
        }
        else if (l.line === "rows")
            this.rows = vkBig(l["rows"]);
        else if (l.line === "round")
            this.rounds.push({ open: l["open"], perm: l["perm"], rand: vkBig(l["rand"]), shadow: vkBig(l["shadow"]) });
        else if (l.line === "opening") {
            const j = l["trustee"];
            if (this.openings.has(j))
                throw new Error("a trustee opens twice");
            this.openings.set(j, l["parts"].map((p) => ({ index: j, ...vkBig(p) })));
        }
        else if (l.line === "result")
            this.end = l;
        else
            throw new Error("a line of the record is not understood");
    }
    report() {
        const v = this.head, e = this.end;
        if (!v || !e)
            throw new Error("the record is not complete");
        const r = v.rules, steps = [], say = (step, ok, good, bad = good) => { steps.push({ step, ok, say: ok === false ? bad : good }); }, homomorphic = METHODS[r.method].secret_count === "homomorphic";
        say("rules", vkSha(r) === v.rules_sha256, "The rules are the ones locked before voting opened.", "The rules are not the ones that were locked.");
        const idx = v.pubs.map((p) => p.index);
        say("trustees", v.pubs.length === r.trustees && new Set(idx).size === idx.length && r.threshold > r.trustees / 2 && v.pubs.every((p) => p.index >= 1 && p.commits.length === r.threshold && checkPart(p, v.id)), `All ${r.trustees} trustees proved their part of the key, and ${r.threshold} are needed to open anything.`, "A trustee's part of the key does not check.");
        say("chain", this.chain, `Every one of the ${this.n} ballots on the list is linked to the one before it: none was added, dropped or changed.`, "The list of ballots is broken: a ballot was added, dropped or changed.");
        if (this.skipped < this.n || this.odd)
            say("ballots", this.odd === 0, this.skipped ? `${this.n - this.skipped} ballots chosen by chance were checked and each holds only a choice the rules allow.` : `Every ballot was checked and holds only a choice the rules allow.`, `${this.odd} ballots do not hold a choice the rules allow${this.first.length ? `: ${this.first.join(", ")}` : ""}.`);
        if (this.skipped)
            say("ballots_left", null, r.method === "weighted" ? "This vote is weighted. The weight of each ballot is not published, because it could tell who voted, so the size of a ballot cannot be checked here." : `${this.skipped} ballots were not checked one by one. Run the tool without --sample to check them all.`);
        say("voters", this.counted <= v.voters, `${this.counted} ballots count, from ${v.voters} people on the roll.`, `${this.counted} ballots count, but only ${v.voters} people are on the roll.`);
        let cts = this.totals;
        if (!homomorphic) {
            const rows = this.rows ?? [], enough = !this.kept.length || this.rounds.length >= VOTE.shuffle.rounds, shape = this.rounds.every((x) => x.rand.length === this.kept.length && x.shadow.length === this.kept.length);
            say("shuffle", enough && shape && checkShuffle(v.h, this.kept, { rows, proof: this.rounds }, v.id), "The ballots were mixed before they were read, and none was added, dropped or changed on the way.", "The mixing of the ballots does not check.");
            cts = rows.flat();
        }
        const who = [...this.openings.keys()].sort((a, b) => a - b), opened = who.length >= r.threshold && who.every((j) => idx.includes(j) && this.openings.get(j).length === cts.length && cts.every((ct, i) => checkPartial(v.pubs, this.openings.get(j)[i], ct, `${v.id}:${i}`)));
        say("opening", opened, `${who.length} trustees opened the count together, each with a proof.`, "An opening by a trustee does not check, or too few trustees took part.");
        const right = opened && e.opened.length === cts.length && e.opened.every((x, i) => Number.isSafeInteger(x) && x >= 0 && modPow(G, BigInt(x), P) === combineValue(cts[i], who.map((j) => this.openings.get(j)[i])));
        say("values", right, "The published figures are exactly what was locked in the ballots.", "The published figures are not what was locked in the ballots.");
        const again = right ? countOpened(r, homomorphic ? "totals" : "rows", e.opened) : null;
        say("result", again !== null && voteText(again) === voteText(e.results), "Counting again by the vote's own rules gives the published result.", "Counting again does not give the published result.");
        say("certificate", vkSha({ vote: v.public_id, results: e.results, rules: vkSha(r) }) === e.certificate_sha256, "The certificate belongs to this vote and this result.", "The certificate does not belong to this result.");
        return { vote: v.public_id, ok: steps.every((x) => x.ok !== false), ballots: this.n, counted: this.counted, results: e.results, steps };
    }
}
