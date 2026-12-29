import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adFormatFind, adFormatMisses, adFormatStatus, adFormatWords, adSpread } from "../src/adformats.js";
import { adCampaignProblems, adOnNow, adShares, adSpot } from "../src/adcampaign.js";
import { adLowered, adMay, adNeeds, adRuleHits } from "../src/adcontrol.js";
import { adCells, adRows, adStateNow, adTooDear } from "../src/admanage.js";
import { adAhead, adBase, adBusyWrong, adClashes, adDayShares, adFirstOf, adGrant, adReleased, adTogether } from "../src/adplan.js";
import { adBrandWords, adBrandWrong, adHost, adStep, adWaveMoney, adWavesWrong, adWent } from "../src/adworld.js";
import { adLifted, adLuck, adSpread4 } from "../src/adlift.js";
import { adOwed, adShareBills, adShareWrong } from "../src/adshare.js";
import { adBestLeft, adCustomers, adLeft, adOfTenThousand, adPath, adWhy, adWhySays } from "../src/adinsight.js";
import { adInboxOrder } from "../src/adinboxview.js";
import * as AA from "../src/adareas.js";
import { AdLent } from "../src/adlent.js";
import { adDiffers, adGuess, adGuessCheck, adKnees, adKnown, adPairs, adVerdict } from "../src/adlearn.js";
import { AdSizer, adFindPlace, adInside, adPasted, adPutPlace, adSizeSays, adWhereWho, adWhereWrong } from "../src/adwhere.js";
import { adChannel, adCheaper, adFair, adLooks, adShuts, adLearning, adLeaves, adMoneyAsk, adMoneyWrong, adSendAt, adPeopleWrong, adTurn, adHandle, adBeside, adOpenDays, adHints, adMisses, adOffered, adWay } from "../src/adchoices.js";
import { adAvoid, adDoctor, adSeasons, adSite } from "../src/adready.js";
import { adResultTable, adResultTotal } from "../src/adresults.js";
import { adCredit } from "../src/adcredit.js";
import { adMix } from "../src/admix.js";
import { afPage, afStart, afStep } from "../src/adphone.js";
import { adMarkSeen, adPlace, adShorter } from "../src/adcut.js";
import { AdPost, adLetterWay } from "../src/adletters.js";
import { AdReach, adAbroad, adSplit, adTruth } from "../src/adreach.js";
const load = (n) => JSON.parse(readFileSync(new URL(`../../../contract/vectors/${n}.v1.json`, import.meta.url), "utf8"));
test("formats agree with the Python reference", () => {
    const v = load("ad-formats");
    for (const c of v.misses)
        assert.deepEqual(adFormatMisses(c.f, c.b), c.out, c.f);
    for (const [f, b, out] of v.words)
        assert.deepEqual(adFormatWords(f, b), out);
    for (const c of v.status)
        assert.equal(adFormatStatus(...c.a), c.out);
    for (const c of v.find)
        assert.deepEqual(adFormatFind(...c.a), c.out);
    const all = [...new Set(v.status.flatMap((c) => c.a[2]))];
    for (const c of v.spread) {
        const got = adSpread(c.b, "max", all.length ? Object.keys(PL()) : [], Object.keys(PL()));
        assert.deepEqual(got, c.out);
    }
});
const PL = () => Object.fromEntries(load("ad-formats").status.flatMap((c) => c.a[2]).map((k) => [k, 1]));
test("one budget over many platforms agrees with the Python reference", () => {
    const v = load("ad-reach");
    for (const r of v.runs) {
        const q = new AdReach(r.total, adSplit(r.total, r.weights));
        for (const s of r.steps) {
            const res = q[s.do](...s.a);
            if (s.res !== null || s.do === "move")
                assert.deepEqual(res ?? null, s.res, s.do);
            assert.deepEqual(q.p, s.p, s.do);
            assert.equal(q.total, s.total, s.do);
        }
    }
    for (const c of v.truth)
        assert.deepEqual(adTruth(c.o, c.c), c.out);
    for (const [c, x, out] of v.abroad)
        assert.equal(adAbroad(c, x), out);
});
test("campaigns, groups and LynkAds Spot agree with the Python reference", () => {
    const v = load("ad-campaign");
    for (const [h, m, out] of v.hours)
        assert.equal(adOnNow(h, m), out, JSON.stringify([h, m]));
    for (const [c, day, out] of v.problems)
        assert.deepEqual(adCampaignProblems(c, day), out);
    for (const [t, g, out] of v.shares)
        assert.deepEqual(adShares(t, g), out);
    for (const [a, out] of v.spot)
        assert.deepEqual(adSpot(...a), out, JSON.stringify(a));
});
test("one result page agrees with the Python reference", () => {
    for (const c of load("ad-results")) {
        for (const by of ["platform", "campaign", "day"])
            assert.deepEqual(adResultTable(c.camps, by, c.a, c.b), c[by], by);
        assert.deepEqual(adResultTotal(c.camps, c.a, c.b), c.total);
    }
});
test("tests of two adverts and guesses agree with the Python reference", () => {
    const v = load("ad-learn");
    for (const [a, b, x, y, rows, over, early] of v.tests) {
        assert.deepEqual(adPairs(a, b, x, y), rows);
        assert.equal(adVerdict(rows, true), over);
        assert.equal(adVerdict(rows, false), early);
    }
    for (const [runs, day, known, money, days, guess, got, check] of v.guess) {
        assert.deepEqual(adKnown(runs, day), known);
        assert.deepEqual(adGuess(known, money, days), guess);
        assert.deepEqual(adGuessCheck(known, money, got), check);
    }
    assert.deepEqual(adDiffers({ words: "a", who: ["RW"] }, { words: "b", who: ["RW"] }), ["words"]);
});
test("the inbox puts first what needs a person, as the Python reference does", () => {
    for (const [rows, ids] of load("ad-inbox"))
        assert.deepEqual(adInboxOrder(rows).map((m) => m.id), ids);
});
test("roles, the second person and own rules agree with the Python reference", () => {
    const v = load("ad-control");
    for (const [r, a, out] of v.may)
        assert.equal(adMay(r, a), out, `${r} ${a}`);
    for (const [r, m, l, out] of v.needs)
        assert.equal(adNeeds(r, m, l), out);
    for (const [r, d, a, t, out] of v.rules)
        assert.equal(adRuleHits(r, d, a, t), out);
    for (const [[a, b, c], out] of v.lowered)
        assert.equal(adLowered(a, b, c), out);
});
test("why it does not show, the price of a result and pasted rows agree with the Python reference", () => {
    const v = load("ad-manage");
    for (const [c, t, m, out] of v.state)
        assert.equal(adStateNow(c, t, m), out);
    for (const [[a, b, c], out] of v.dear)
        assert.equal(adTooDear(a, b, c), out);
    for (const [x, out] of v.cells)
        assert.deepEqual(adCells(x), out, x);
    for (const [t, k, d, out] of v.rows)
        assert.deepEqual(adRows(t, k, d), out);
});
test("what is left, why it changed and the way to an order agree with the Python reference", () => {
    const v = load("ad-insight");
    for (const [o, n] of v.customers)
        assert.deepEqual(adCustomers(o), n);
    for (const [o, s, x, b] of v.left) {
        assert.deepEqual(adLeft(o, s), x);
        assert.deepEqual(adBestLeft(x), b);
    }
    for (const [a, b, w, n, says] of v.why) {
        assert.deepEqual(adWhy(a, b), w);
        assert.deepEqual(adWhySays(w, n), says);
    }
    for (const [p, out] of v.path)
        assert.deepEqual(adPath(p), out);
    for (const [[a, b], out] of v.share)
        assert.equal(adOfTenThousand(a, b), out);
});
test("days, busy days, ceilings and the calendar agree with Python", () => {
    const v = load("ad-plan");
    for (const [t, a, b, busy, out] of v.shares)
        assert.deepEqual(adDayShares(t, a, b, busy), out);
    for (const [t, a, b, busy, d, least, out] of v.released)
        assert.equal(adReleased(t, a, b, busy, d, least), out);
    for (const [busy, a, b, out] of v.wrong)
        assert.deepEqual(adBusyWrong(busy, a, b), out);
    for (const [d, one, month] of v.first) {
        assert.equal(adFirstOf("day", d), one);
        assert.equal(adFirstOf("month", d), month);
    }
    for (const [days, d, out] of v.base)
        assert.equal(adBase(days, d), out);
    for (const [rows, caps, out] of v.grant)
        assert.deepEqual(adGrant(rows, caps), out);
    for (const [a, b, out] of v.together)
        assert.equal(adTogether(a, b), out);
    for (const [camps, out] of v.clashes)
        assert.deepEqual(adClashes(camps), out);
    for (const [camps, first, n, out] of v.ahead)
        assert.deepEqual(adAhead(camps, first, n), out);
});
test("waves of countries and the head office's locks agree with Python", () => {
    const v = load("ad-world");
    for (const [w, t, d, bad, cents] of v.waves) {
        assert.deepEqual(adWavesWrong(w, t, d), bad);
        assert.deepEqual(adWaveMoney(t, w), cents);
    }
    for (const [x, m, out] of v.went)
        assert.equal(adWent(x, m), out);
    for (const [w, n, s, d, last, go, out] of v.step)
        assert.deepEqual(adStep(w, n, s, d, last, go), out);
    for (const [u, out] of v.host)
        assert.equal(adHost(u), out);
    for (const [u, out] of v.words)
        assert.deepEqual(adBrandWords(u), out);
    for (const [b, t, l, c, n, r, out] of v.brand)
        assert.deepEqual(adBrandWrong(b, t, l, c, n, r), out);
});
test("one advert paid by several, and whether adverts really helped, agree with Python", () => {
    const v = load("ad-share"), x = load("ad-lift"), n = (p) => p && p.map(Number);
    for (const [p, parts, most, out] of v.wrong)
        assert.deepEqual(adShareWrong(p, parts, most), out);
    for (const [cuts, p, most, out] of v.owed)
        assert.deepEqual(adOwed(cuts, p, most), out);
    for (const [due, was, p, last, out] of v.bills)
        assert.deepEqual(adShareBills(due, was, p, last), out);
    for (const [d, out] of x.luck)
        assert.deepEqual(n(adLuck(d)), out);
    for (const [d, sure, out] of x.spread)
        assert.deepEqual(adSpread4(d, sure), out);
    for (const [rows, b, d, c, out] of x.result) {
        const r = adLifted(rows, b, d, c);
        assert.deepEqual({ ...r, luck: n(r.luck) }, out);
    }
});
test("the one button agrees with the Python reference", () => {
    const v = load("ad-areas"), full = AA.adAreas();
    assert.deepEqual(full, v.listed);
    const some = full.filter((a) => ["lynkomni", "meta", "google", "tiktok", "linkedin", "x"].includes(a.platform)), by = (l) => l.map((i) => some.find((a) => a.id === i));
    for (const [b, c, off, rows, side, ids] of v.rows) {
        const r = AA.adAreaRows(some, b, c, off);
        assert.deepEqual(r, rows);
        assert.deepEqual(AA.adAreasOn(r, side), ids);
    }
    for (const [ids, fs, out] of v.sent)
        assert.deepEqual(AA.adSent(some, ids, fs), out);
    for (const [off, what, on, out] of v.turn)
        assert.deepEqual(AA.adAreaTurn(some, off, what, on), out);
    for (const [a, z, off, out] of v.changed)
        assert.deepEqual(AA.adChanged(by(a), by(z), off), out);
    for (const [t, w, paid, out] of v.payers)
        assert.deepEqual(AA.adPayers(t, w, paid), out);
    for (const [ks, known, fit, o, t, begin, start] of v.order) {
        assert.deepEqual(AA.adBestFirst(ks, known, fit), o);
        assert.deepEqual(AA.adBegin(t, o), begin);
        assert.equal(AA.adNewcomer(t, 100), start);
    }
    for (const [t, st, ix, room, out] of v.own)
        assert.deepEqual(AA.adOwnEstimate(t, st, ix, room), out);
    for (const [ids, ready, own, g, out] of v.best)
        assert.deepEqual(AA.adBest(some, ids, ready, own, g), out);
    for (const [t, o, much, paid, out] of v.share)
        assert.deepEqual(AA.adShareOut(t, o, much, paid, 100, 100), out);
    for (const [c, tops, out] of v.capped)
        assert.deepEqual(AA.adCapped(c, tops), out);
    for (const [w, names, sides, out] of v.words)
        assert.deepEqual(AA.adByWords(w, names, sides), out, w);
    for (const [known, mine, out] of v.advice)
        assert.deepEqual(AA.adAdvice(known, mine), out);
    assert.deepEqual(AA.adTogetherSays(v.together[0]), v.together[1]);
});
test("a screen without internet holds only what is paid, as the Python reference does", () => {
    for (const [budget, price, steps] of load("ad-lent")) {
        const q = new AdLent(budget, price);
        for (const [what, a, res, paid, free, held] of steps) {
            const got = q[what](...a);
            if (what !== "untick")
                assert.equal(got, res, what);
            assert.deepEqual([q.paid, q.free, q.held()], [paid, free, held], what);
        }
    }
});
test("the credit rule and all channels together are the same in both languages", () => {
    for (const [t, c, d, by] of load("ad-credit"))
        for (const [k, x] of Object.entries(by))
            assert.deepEqual(adCredit(t, k, c, d), x);
    for (const [s, y, m] of load("ad-mix"))
        assert.deepEqual(adMix(s, y), m);
});
test("emails and texts: who may hear what is the same in both languages", () => {
    const v = load("ad-letters"), p = new AdPost();
    for (const [o, w, d, why, did] of v.steps) {
        assert.equal(p.why(o, w, d), why);
        if (did) {
            const was = p.got(o, w, d);
            if (did === "back")
                p.back(o, w, was);
        }
    }
    for (const [y, m, x] of v.ways)
        assert.equal(adLetterWay(y, m), x);
});
test("ads from a phone with buttons: every key leads to the same place in both languages", () => {
    for (const [ads, steps] of load("ad-phone")) {
        let s = afStart(), tries = 0;
        const ctx = { names: { new: "New ad", mine: "Your ads", stop: "Stop" }, items: [0, 1, 2, 3, 4, 5].map((n) => [`L${n}`, `Bread ${n}`]), ads, money: (c) => `$${(c / 100).toFixed(2)}`, one: (i) => ({ spent: 310, most: 1_400, state: (i === "a1" ? "on" : "off") }), left: 2, pin: (t) => { if (t === "4719")
                return "ok"; return ++tries > 2 ? "locked" : "wrong"; } };
        for (const [k, next, end, action, page] of steps) {
            const r = afStep(s, k, ctx);
            assert.deepEqual([r[0], r[1], r[2]], [next, end, action]);
            s = r[0];
            assert.deepEqual(afPage(s, ctx), page);
        }
    }
});
test("a photo or video cut around what must stay is the same in both languages", () => {
    const v = load("ad-cut");
    for (const [s, w, h, keep, p, seen] of v.place) {
        const x = adPlace(s, w, h, keep);
        assert.deepEqual(x, p);
        assert.deepEqual(keep.map((k) => adMarkSeen(x, k)), seen);
    }
    for (const [ms, a, b, lines, must, out] of v.shorter)
        assert.deepEqual(adShorter(ms, a, b, lines, must), out);
});
test("where more money brings little more is found the same way in both languages", () => { let n = 0; for (const [runs, today, out] of load("ad-knees")) {
    assert.deepEqual(adKnees(runs, today), out);
    n += Object.keys(out).length;
} assert.ok(n > 10); });
test("days off, the product list and what an ad never stands beside are the same in both languages", () => {
    const v = load("ad-ready");
    for (const [g, out] of v.goods)
        assert.deepEqual(adDoctor(g), out);
    for (const [d, t, out] of v.days)
        assert.deepEqual(adSeasons(d, t), out);
    for (const [s, out] of v.sites)
        assert.equal(adSite(s), out, s);
    for (const [c, out] of v.avoid)
        assert.deepEqual(adAvoid(c), out);
});
test("what may be chosen at each platform is the same in both languages, and nothing about a person exists on LynkOmni", () => {
    const v = load("ad-choices");
    for (const [p, c, g, l, out] of v.ways)
        assert.deepEqual(adWay(p, c, g, l), out);
    for (const [a, out] of v.offered)
        assert.deepEqual(adOffered(a[0], a[1], a[2], a[3]), out);
    for (const [p, who, g, no, hint] of v.who) {
        assert.deepEqual(adMisses(p, who, g), no);
        assert.deepEqual(adHints(p, who, g), hint);
    }
    for (const [p, who, shut, no, g, own, less, miss] of v.fair) {
        assert.deepEqual(adShuts(who), shut);
        assert.deepEqual(adFair(p, who), no, JSON.stringify([p, who]));
        assert.deepEqual(adTurn(p, who, g), [own, less, miss], JSON.stringify([p, who]));
    }
    for (const [t, k] of v.looks)
        assert.equal(adLooks(t), k, t[0]);
    for (const [c, ask, wrong] of v.money) {
        assert.deepEqual(adMoneyAsk(c), ask, JSON.stringify(c));
        assert.deepEqual(adMoneyWrong(c, 5_000), wrong, JSON.stringify(c));
    }
    for (const [p, n, d, out] of v.learning)
        assert.deepEqual(adLearning(p, n, d), out, `${p} ${n} ${d}`);
    for (const [n, last, now, out] of v.send_at)
        assert.equal(adSendAt(n, last, now), out);
    for (const [a, b, cheap, x, y, away] of v.changes) {
        assert.equal(adCheaper(a, b), cheap, JSON.stringify([a, b]));
        assert.equal(adLeaves(x, y), away, JSON.stringify([x, y]));
    }
    for (const [p, who, g, own, less, no] of v.turn)
        assert.deepEqual(adTurn(p, who, g), [own, less, no], JSON.stringify([p, who]));
    for (const [who, out] of v.wrong)
        assert.deepEqual(adPeopleWrong(who), out, JSON.stringify(who));
    for (const [t, out] of v.handle)
        assert.equal(adHandle(t), out, t);
    for (const [p, a, own, no] of v.beside)
        assert.deepEqual(adBeside(p, a), [own, no]);
    for (const [e, a, b, out] of v.open_days)
        assert.deepEqual(adOpenDays("x", e, a, b), out);
    for (const [t, out] of v.channel)
        assert.equal(adChannel(t), out, t);
    assert.deepEqual(Object.keys(adOffered(["lynkomni"])), ["country"]);
});
test("where an ad shows: finding, pasting, the list, an area and the size are the same in both languages", () => {
    const v = load("ad-where"), ix = v["index"];
    for (const [t, c, out] of v["find"])
        assert.deepEqual(adFindPlace(ix, t, c), out, t);
    for (const [t, c, good, bad] of v["paste"])
        assert.deepEqual(adPasted(t, ix, c, ["CM", "DE", "FR", "GB", "NG"]), [good, bad], t);
    for (const [steps, l, who, bad] of v["lists"]) {
        let x = [];
        for (const s of steps)
            x = adPutPlace(x, s);
        assert.deepEqual(x, l);
        assert.deepEqual(adWhereWho(x), who);
        assert.deepEqual(adWhereWrong(x), bad);
    }
    for (const [p, got, share] of v["inside"])
        assert.deepEqual(adInside(p), [got, share]);
    for (const [p, s, out] of v["size"])
        assert.equal(adSizeSays(p, s), out);
});
test("200 quick changes, answers in any order: only the last choice is ever shown", () => {
    const open = [];
    let drawn = 0;
    const z = new AdSizer((k, done) => open.push([k, done]), () => { drawn++; });
    for (let i = 0; i < 200; i++)
        z.want(`c${i}`);
    for (let i = 0; i < 199; i++)
        open[(i * 83) % 199][1]({ meta: { people: [1, 2] } });
    assert.equal(z.now, null);
    assert.equal(drawn, 0);
    open[199][1]({ meta: { people: [5, 9] } });
    assert.deepEqual(z.now, { meta: { people: [5, 9] } });
    open[7][1]({ meta: { people: [1, 2] } });
    assert.deepEqual(z.now, { meta: { people: [5, 9] } });
    assert.equal(drawn, 1);
    z.want("c199");
    assert.equal(open.length, 200);
});
