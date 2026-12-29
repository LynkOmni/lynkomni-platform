/** Johnny's tasks for events in LynkBooking (blueprint 64.12.12 and the 510 tasks, EVT-01 to EVT-30). On LynkBooking alone. Shows, people and prices are
 *  invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt } from "../src/booklive.js";
import { EvOut, EvStands, EvStream, EvText, evAdult, evChanged, evCrowd, evDoor, evDraw, evEmpty, evFile, evGift, evHolder, evInvite, evList, evMoved, evOpens, evPaper, evReseat, evResell, evRings, evSeason, evSettle, evStopped, evTooMany } from "../src/eventcare.js";
import { EvBand, EvGates, EvHall, EvLine, LiveEvents, evSplit } from "../src/eventlive.js";
import { sha256, shaHex, shaUtf8 } from "../src/sha256.js";
const times = (n) => [...Array(n).keys()], hash = (s) => shaHex(sha256(shaUtf8(s))), H = 3600, T0 = Date.parse("2027-06-01T08:00:00Z") / 1000;
const dice = (seed) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const sec = (id, x = {}) => ({ id, level: 1, kind: "seat", side: "any", rows: [{ id: "A", seats: 10 }, { id: "B", seats: 10 }], room: 0, phases: [{ n: 0, price: 4000 }], ...x });
function make(sections = [sec("s")], x = {}) { let now = T0, n = 0; const L = new LiveEvents(() => now, { code: () => `C${++n}`, digest: (s) => `#${s}` }); L.add({ id: "e", at: T0 + 10 * H, sections, ...x }); const buy = (who, k = 1, s = "s", y = {}) => { const key = `k${++n}`, h = L.hold("e", s, who, { n: k, key, ...y }); assert.ok(h.ok, h.why); const p = L.paid(key, h.total); return { ids: h.ids, codes: h.ids.map((i) => p.codes.get(i)) }; }; return { L, buy, go: (t) => { now = t; }, now: () => now }; }
test("EVT-01 900,000 people for 60,000 seats: a fair line, one place each, and nobody over the limit", () => {
    const r = dice(7), q = new EvLine(r);
    for (let i = 0; i < 900000; i++)
        q.join(i);
    assert.equal(q.join(5), false);
    assert.deepEqual(q.next(10), []);
    q.open();
    q.join(900001);
    const L = make([sec("s", { kind: "stand", rows: [], room: 60000 })], { limit: 4 }).L;
    let sold = 0, i = 0, early = 0;
    const got = [];
    while (sold < 60000)
        for (const w of q.next(2000)) {
            const h = L.hold("e", "s", `u${w}`, { n: Math.min(4, 60000 - sold) || 1, key: `k${i++}` });
            if (!h.ok)
                break;
            L.paid(`k${i - 1}`, h.total);
            sold += h.ids.length;
            got.push(w);
            if (w < 450000)
                early++;
        }
    assert.equal(L.free("e", "s"), 0);
    assert.equal(got.length, 15000);
    assert.ok(Math.abs(early - 7500) < 300);
    assert.ok(q.place(900001) > 880000);
    assert.equal(L.hold("e", "s", "x", { key: "x" }).why, "full"); // 60,000 by 4; half of the winners came in the first half, give or take 5 times 61
    const m = make([sec("s")], { limit: 4 });
    m.buy("a", 3);
    assert.equal(m.L.hold("e", "s", "a", { n: 2, key: "z" }).why, "limit");
});
test("EVT-02 a ring of 4,000 accounts with different cards is found, a family and a students' house are not", () => {
    const ring = times(4000).map((i) => ({ id: `r${i}`, device: `rd${Math.floor(i / 20)}`, card: `rc${i}`, address: `ra${i % 1000}` })), fam = times(4000).map((i) => ({ id: `f${i}`, device: `fd${i}`, card: `fc${Math.floor(i / 2)}`, address: `fa${Math.floor(i / 4)}` })), house = times(300).map((i) => ({ id: `h${i}`, device: `hd${i}`, card: `hc${i}`, address: "house" }));
    const r = evRings([...fam, ...ring, ...house]);
    assert.equal(r.flat().length, 4000);
    assert.ok(r.flat().every((x) => x.startsWith("r")));
    const w = make();
    const b = w.buy("r1", 2);
    assert.equal(w.L.back(b.ids), 8000);
    assert.equal(w.L.free("e", "s"), 20);
    assert.equal(w.L.scan(b.codes[0], "e").why, "not_valid");
});
test("EVT-03 a larger stage takes 1,260 sold seats: equal or better, together, or the money back", () => {
    const parties = times(420).map((i) => ({ id: `p${String(i).padStart(3, "0")}`, n: 3, level: 1 + (i % 3), paid: 9000 })), rows = [...times(40).map((i) => ({ id: `a${i}`, level: 1, free: 10 })), ...times(50).map((i) => ({ id: `b${i}`, level: 2, free: 9 })), ...times(50).map((i) => ({ id: `c${i}`, level: 3, free: 9 }))], r = evReseat(parties, rows);
    assert.deepEqual([r.to.size, r.back.length, r.back.reduce((n, x) => n + x.amount, 0)], [400, 20, 180000]); // 140 of each level; best rows take 3 parties each: 120, then 140 and 140; 20 of level 1 have nothing as good
    for (const p of parties) {
        const t = r.to.get(p.id);
        if (t)
            assert.ok({ a: 1, b: 2, c: 3 }[t[0]] <= p.level);
    }
    const use = new Map();
    for (const t of r.to.values())
        use.set(t, (use.get(t) ?? 0) + 3);
    assert.ok([...use].every(([id, n]) => n <= rows.find((x) => x.id === id).free));
    assert.equal(evReseat([{ id: "p", n: 2, level: 2, paid: 1 }], [{ id: "a", level: 1, free: 2 }, { id: "b", level: 2, free: 9 }]).to.get("p"), "b");
    assert.ok(r.back.every((b) => parties.find((p) => p.id === b.id).level === 1));
});
test("EVT-04 rain at minute 38 and played again: ticket, day visitor and parking follow one rule", () => { const l = [{ id: "t1", kind: "ticket", paid: 4000 }, { id: "p1", kind: "parking", paid: 500, of: "t1" }, { id: "t2", kind: "ticket", paid: 4000 }, { id: "p2", kind: "parking", paid: 500, of: "t2" }]; assert.deepEqual(evStopped(38, 45, l, new Set(["t2"])), { again: ["t1", "p1"], back: [{ id: "t2", amount: 4000 }, { id: "p2", amount: 500 }], over: [] }); assert.deepEqual(evStopped(45, 45, l, new Set(["t2"])).over.length, 4); });
test("EVT-05 a ticket of 40.00 with a member price, a code, tax inside and the commission: every part is right", () => { assert.deepEqual(evSplit(4000, { member_bp: 1000, code: 500, tax_bp: 1800, found: true, ticket_fee: SHOW_FEE }), { pays: 3100, tax: 473, commission: 87, organiser: 3013 }); assert.deepEqual(evSplit(4000, { tax_bp: 1800, found: false, ticket_fee: SHOW_FEE }), { pays: 4000, tax: 610, commission: 0, organiser: 4000 }); assert.equal(evSplit(300, { code: 500, tax_bp: 1800, found: true, ticket_fee: SHOW_FEE }).commission, 0); }); // 40 - 4 - 5 = 31; 31 x 18/118 = 4.73; 0.62 + 0.25
const SHOW_FEE = 25;
test("EVT-06 52,000 people, 44 gates, 9 without a network: no copy gets in, and the gates are even", () => {
    const g = new EvGates(44, (id) => id.startsWith("t")), load = Array(44).fill(0);
    for (const i of times(9))
        g.off.add(i * 4);
    let copies = 0;
    for (const i of times(52000)) {
        const id = `t${i}`, h = g.home(id);
        assert.ok(g.scan(h, id).ok);
        load[h]++;
        if (i % 100 === 0)
            for (const o of [h, (h + 1) % 44, 0, 1])
                if (g.scan(o, id).ok)
                    copies++;
    }
    assert.equal(copies, 0);
    assert.ok(Math.max(...load) < 1320 && Math.min(...load) > 1050);
    assert.equal(g.scan(1, "x9").why, "not_valid");
    let n = 0;
    for (const i of times(9))
        n += g.join(i * 4);
    assert.equal(n, times(9).reduce((a, i) => a + load[i * 4], 0));
    assert.equal(g.used.size, 52000);
    assert.equal(g.scan(0, "t1").why, "used"); // 1,182 each, give or take four times 34
});
test("EVT-07 one band for camping, meals, lockers and coming back in: each only as it was sold", () => { const b = new EvBand(new Map([["entry", { left: 1, from: T0, to: T0 + 72 * H }], ["meal", { left: 2, from: T0, to: T0 + 72 * H }], ["camping", { left: 1, from: T0, to: T0 + 48 * H }]])); assert.ok(b.gate("in", T0).ok); assert.equal(b.gate("in", T0).why, "used"); assert.ok(b.gate("out", T0 + 1).ok); assert.ok(b.gate("in", T0 + 2).ok); assert.deepEqual([b.use("meal", T0).ok, b.use("meal", T0).ok, b.use("meal", T0).why, b.use("locker", T0).why, b.use("camping", T0 + 48 * H).why], [true, true, "used", "not_bought", "time"]); assert.equal(b.gate("out", T0 + 72 * H).why, "time"); });
test("EVT-08 the artist cancels five hours before: only what the terms allow, and 38,000 people hear the same truth once", () => { const l = times(50000).map((i) => ({ id: `t${i}`, who: `u${i % 38000}`, paid: 4000, lang: i % 2 ? "fr" : "en" })); assert.equal(evChanged(["money_back", "new_day"], "go_on", 5000, l).ok, false); const r = evChanged(["money_back", "go_on"], "go_on", 5000, l); assert.equal(r.tell.size, 38000); assert.deepEqual([r.tell.get("u0").owed, r.tell.get("u20000").owed], [4000, 2000]); assert.equal([...evChanged(["money_back"], "money_back", 0, l).tell.values()].reduce((n, x) => n + x.owed, 0), 200000000); assert.equal(evChanged(["new_day"], "new_day", 0, l).tell.get("u1").owed, 0); }); // half of 40.00 for one ticket or two
test("EVT-09 passed on four times, never above the price paid: only the last owner gets in, and the chain is kept", () => { const w = make(), b = w.buy("a"), id = b.ids[0]; let code = b.codes[0]; assert.equal(w.L.pass(id, "a", "b", 4001).why, "too_much"); const old = [code]; for (const [f, t, p] of [["a", "b", 4000], ["b", "c", 3500], ["c", "d", 3500], ["d", "e", 1000]]) {
    const r = w.L.pass(id, f, t, p);
    assert.ok(r.ok);
    code = r.code;
    old.push(code);
} assert.equal(w.L.pass(id, "e", "f", 1500).why, "too_much"); assert.equal(w.L.pass(id, "a", "f", 1).ok, false); assert.deepEqual(old.map((c) => w.L.scan(c, "e").ok), [false, false, false, false, true]); assert.deepEqual(w.L.tickets.get(id).chain.map((c) => c.who).join(""), "abcde"); });
test("EVT-10 the organiser disappears: every buyer knows who holds the money, and it was never LynkOmni", () => { const x = { partner: "Sample Pay", organiser: "Lost Shows", ref: "p1" }; assert.deepEqual([evHolder({ ...x, paid_out: false }), evHolder({ ...x, paid_out: true })], [{ holds: "Sample Pay", ask: "Sample Pay", ref: "p1" }, { holds: "Lost Shows", ask: "Sample Pay", ref: "p1" }]); });
test("EVT-11 wheelchair places with a companion: never taken by others, and never shown as sold out while free", () => { const w = make([sec("s", { rows: [{ id: "A", seats: 2 }] }), sec("w", { kind: "chair", rows: [{ id: "W", seats: 4 }] })]); w.buy("a", 2); assert.equal(w.L.hold("e", "w", "b", { key: "q" }).why, "chair_only"); assert.deepEqual(w.L.left("e"), { places: 0, chairs: 4 }); const h = w.L.hold("e", "w", "c", { n: 2, key: "r", needs_chair: true }); assert.deepEqual(h.ids.map((i) => w.L.tickets.get(i).seat), ["W1", "W2"]); assert.deepEqual(w.L.left("e"), { places: 0, chairs: 2 }); });
test("EVT-12 two teams sit apart: sales and passing on are checked, and somebody of no team may sit anywhere", () => { const w = make([sec("h", { side: "home" }), sec("a", { side: "away" })]); assert.equal(w.L.hold("e", "h", "x", { key: "1", club: "away" }).why, "other_side"); const b = w.buy("x", 1, "h", { club: "home" }); assert.equal(w.L.pass(b.ids[0], "x", "y", 100, "away").why, "other_side"); assert.ok(w.L.pass(b.ids[0], "x", "y", 100, "home").ok); assert.ok(w.L.hold("e", "a", "z", { key: "2" }).ok); });
test("EVT-13 a draw of 5,000 among 240,000: anyone can work it out again", () => { const ids = times(240000).map((i) => `u${i}`), list = evList(ids.slice(0, 5000), hash), r = evDraw(ids, 5000, "sum of the evening's numbers 4471", hash), again = evDraw([...ids].reverse(), 5000, "sum of the evening's numbers 4471", hash); assert.equal(new Set(r).size, 5000); assert.deepEqual(r, again); assert.notEqual(r.slice(0, 5).join(), evDraw(ids, 5, "other", hash).join()); assert.equal(list, evList(ids.slice(0, 5000).reverse(), hash)); assert.notEqual(list, evList(ids.slice(0, 4999), hash)); assert.ok(Math.abs(r.filter((x) => Number(x.slice(1)) < 120000).length - 2500) < 180); });
test("EVT-14 a hall for 1,200 with two entrances offline: together never above it", () => { const h = new EvHall(1200); assert.ok(h.enter("main", 900)); assert.deepEqual([h.offline("north", 200), h.offline("south", 200)], [200, 100]); assert.equal(h.enter("main"), false); assert.ok(h.enter("north", 200)); assert.equal(h.enter("north"), false); assert.ok(h.enter("south", 100)); assert.equal(h.in, 1200); h.leave("south", 3); assert.equal(h.enter("main"), false); assert.ok(h.enter("south", 3)); h.leave("main", 5); assert.ok(h.enter("main", 5)); assert.equal(h.enter("main"), false); h.leave("south", 2); h.online("south"); assert.ok(h.enter("main", 2)); assert.equal(h.in, 1200); });
test("EVT-15 3,000 places and 40% stay away: how many to invite so that hardly ever anyone is turned away", () => { const n = evInvite(3000, 6000, 100); assert.ok(n >= 4860 && n <= 4870, String(n)); assert.ok(evTooMany(n, 3000, 6000) <= 0.01 && evTooMany(n + 1, 3000, 6000) > 0.01); assert.ok(Math.abs(evTooMany(3, 1, 5000) - 0.5) < 1e-9 && evTooMany(2, 2, 6000) === 0); assert.ok(evInvite(3000, 6000, 1) < n); }); // 0.6 n + 2.33 x root(0.24 n) = 3,000 gives 4,867; of 3 coins two or three heads is a half
test("EVT-16 an adults' show: stopped at the sale and at the door, and only a yes or a no is kept", () => { const w = make([sec("s")], { adult: true }); assert.equal(w.L.hold("e", "s", "x", { key: "1" }).why, "adult"); assert.ok(w.L.hold("e", "s", "y", { key: "2", adult: true }).ok); assert.deepEqual([evAdult("door", null, 5), evAdult("door", false, 5), evAdult("door", true, 5)], [{ ok: false, keep: null, ask: true }, { ok: false, keep: { adult: false, t: 5 }, ask: false }, { ok: true, keep: { adult: true, t: 5 }, ask: false }]); });
test("EVT-17 90,000 payments of stands, many offline: each joins once and the organiser's part is right", () => { const s = new EvStands(new Map([["bar", 1500], ["food", 1000], ["shirts", 2000]])), k = ["bar", "food", "shirts"]; for (const i of times(90000))
    s.join(`p${i}`, k[i % 3], 333); let again = 0; for (const i of times(20000))
    if (s.join(`p${i}`, k[i % 3], 333))
        again++; assert.equal(again, 0); assert.deepEqual(s.settle(), [{ stand: "bar", sold: 9990000, part: 1498500, keeps: 8491500 }, { stand: "food", sold: 9990000, part: 999000, keeps: 8991000 }, { stand: "shirts", sold: 9990000, part: 1998000, keeps: 7992000 }]); assert.equal(s.join("n", "x", 1), false); });
test("EVT-18 the arena is emptied: open exits, who is still inside, and back in only when a person says it is safe", () => {
    const r = evEmpty([{ id: "n", people: 6000, exits: [{ id: "1", s: 60 }, { id: "2", s: 120 }] }, { id: "s", people: 3000, exits: [{ id: "1", s: 60 }, { id: "2", s: 180 }] }, { id: "x", people: 10, exits: [{ id: "3", s: 5 }] }], new Map([["1", 1000], ["2", 1000], ["3", 100]]), new Set(["3"]));
    assert.deepEqual([[...r.go], r.minutes, r.no_exit], [[["n", "1"], ["s", "2"]], 7, ["x"]]); // 1 + 6 minutes; the south by exit 2 in 3 + 3, not behind the others in 1 + 9
    const o = new EvOut(new Set(["a", "b", "c"]));
    o.left("a");
    o.left("b");
    o.left("z");
    assert.deepEqual(o.missing(), ["c"]);
    assert.equal(o.again("a"), false);
    o.say("chief");
    assert.ok(o.again("a"));
    assert.equal(o.again("a"), false);
    assert.equal(o.again("c"), false);
});
test("EVT-19 a season ticket resells 6 of 19 matches: income, seat and points", () => { const p = evSeason(50000, 19); assert.deepEqual([p[0], p[18], p.reduce((a, b) => a + b, 0)], [2632, 2631, 50000]); const sold = new Map(times(6).map((i) => [i + 13, 2600])), seen = new Set(times(12)); assert.deepEqual(evResell(p, sold, seen, 10), { ok: true, income: 15600, points: 120 }); assert.equal(evResell(p, new Map([[18, 2632]]), seen, 10).ok, false); assert.equal(evResell(p, new Map([[3, 100]]), seen, 10).ok, false); }); // 500.00 by 19 is 26.31 and 11 cents over
test("EVT-20 a tour on sale at 10:00 of each city: one limit over the whole tour, also abroad", () => { const o = evOpens([{ id: "Kigali", date: "2027-06-01", zone: "Africa/Kigali" }, { id: "Lagos", date: "2027-06-01", zone: "Africa/Lagos" }, { id: "Paris", date: "2027-06-01", zone: "Europe/Paris" }, { id: "Tokyo", date: "2027-06-01", zone: "Asia/Tokyo" }], 600); assert.deepEqual(o.map((x) => [x.id, (x.t - T0) / H]), [["Tokyo", -7], ["Kigali", 0], ["Paris", 0], ["Lagos", 1]]); const w = make([sec("s")], { tour: "world", limit: 4 }); w.L.add({ id: "e2", tour: "world", at: T0, sections: [sec("s")], limit: 4, opens: T0 + H }); w.buy("a", 3); assert.equal(w.L.hold("e2", "s", "a", { key: "q" }).why, "not_open"); w.go(T0 + H); assert.equal(w.L.hold("e2", "s", "a", { n: 2, key: "q" }).why, "limit"); assert.ok(w.L.hold("e2", "s", "a", { n: 1, key: "q" }).ok); });
test("EVT-21 seventeen kinds of pass: each opens its own doors in its own hours", () => { const p = times(17).map((i) => ({ doors: [`d${i}`, "yard"], from: T0 + i * H, to: T0 + (i + 2) * H })); for (const i of times(17))
    for (const j of times(17))
        assert.equal(evDoor(p[i], `d${j}`, T0 + i * H), i === j); assert.deepEqual([evDoor(p[0], "yard", T0 + 2 * H), evDoor(p[1], "yard", T0), evDoor({ ...p[0], stopped: true }, "d0", T0)], [false, false, false]); });
test("EVT-22 700 paper tickets, 40 stolen: those stop, and the shop's count agrees", () => { const all = times(700).map((i) => `p${i}`), stolen = new Set(all.slice(0, 40)), sold = new Set(all.slice(40, 540)), r = evPaper(all, sold, stolen, 160); assert.deepEqual([r.stop.length, r.agrees, r.differ], [40, true, 0]); assert.equal(evPaper(["a", "b"], new Set(["a"]), new Set(["a"]), 1).agrees, false); assert.deepEqual([evPaper(all, sold, stolen, 158).agrees, evPaper(all, sold, stolen, 158).differ], [false, -2]); });
test("EVT-23 a charity dinner: ticket, gift and tax are kept apart", () => { assert.deepEqual([evGift(25000, 5900, 1800), evGift(50000, 20000, 1800), evGift(1000, 5900, 0)], [{ sale: 5900, gift: 19100, tax: 900 }, { sale: 20000, gift: 30000, tax: 3051 }, { sale: 1000, gift: 0, tax: 0 }]); }); // 59.00 holds 9.00 of tax; 200 x 18/118 = 30.51
test("EVT-24 a link for one viewer, in the right country, at the right hour", () => { const s = new EvStream({ from: T0, to: T0 + 2 * H, countries: new Set(["RW", "CM"]) }); assert.deepEqual([s.watch("t", "tv", "RW", T0 - 1).why, s.watch("t", "tv", "FR", T0).why, s.watch("t", "tv", "RW", T0 + 2 * H).why], ["early", "country", "over"]); assert.deepEqual(s.watch("t", "tv", "RW", T0), { ok: true }); assert.deepEqual(s.watch("t", "phone", "RW", T0 + 5), { ok: true, stops: "tv" }); assert.deepEqual([s.plays("t", "tv"), s.plays("t", "phone")], [false, true]); });
test("EVT-25 the event moves to another town: everyone chooses, and the way there is repaired", () => { const r = evMoved([{ id: "a", keeps: true, paid: 4000, way: [{ id: "bus", free: false, costs: 300 }, { id: "room", free: true, costs: 900 }] }, { id: "b", keeps: false, paid: 4000, way: [] }], true); assert.deepEqual(r, [{ id: "a", back: 0, change: ["bus", "room"], costs: 300, who_pays: "organiser" }, { id: "b", back: 4000, change: [], costs: 0, who_pays: "nobody" }]); });
test("EVT-26 the price rises by phase: a hold keeps the price it saw, and a hold that ends goes back to its phase", () => {
    const w = make([sec("s", { kind: "stand", rows: [], room: 5000, phases: [{ n: 500, price: 1000 }, { n: 2000, price: 1500 }, { n: 0, price: 2000 }] })], { limit: 3000 });
    w.buy("a", 498);
    const h = w.L.hold("e", "s", "b", { n: 4, key: "b" });
    assert.equal(h.total, 5000);
    assert.equal(w.L.hold("e", "s", "c", { key: "c" }).total, 1500);
    w.go(T0 + 599);
    assert.ok(w.L.paid("b", 5000).ok);
    w.go(T0 + 601);
    assert.equal(w.L.hold("e", "s", "d", { n: 1998, key: "d" }).total, 1998 * 1500);
    assert.equal(w.L.hold("e", "s", "f", { key: "f" }).total, 2000);
    w.go(T0 + 1300);
    assert.equal(w.L.hold("e", "s", "g", { key: "g" }).total, 1500);
    assert.deepEqual([w.L.paid("d", 1998 * 1500).why, w.L.paid("d", 5).owed_back], ["hold_over", 5]); // two at 10.00 and two at 15.00
});
test("EVT-27 a crowd grows at one gate: seen early, staff sent, and slower entry only proposed", () => { assert.deepEqual([evCrowd(1000, 1000, 50, 50, 9), evCrowd(2600, 1000, 60, 20, 9), evCrowd(3200, 1000, 120, 30, 4), evCrowd(4100, 1000, 10, 90, 9)], [{ now: "calm", soon: "calm", send: 0, slow: false }, { now: "calm", soon: "busy", send: 2, slow: false }, { now: "busy", soon: "danger", send: 4, slow: true }, { now: "danger", soon: "busy", send: 6, slow: false }]); }); // 3 on a square metre is busy and 4 is dangerous
test("EVT-28 a village fair with 400 paper codes and one basic phone", () => { const codes = times(400).map((i) => `V${1000 + i}K`), t = new EvText(new Set(codes.map((c) => `#${c}`)), (s) => `#${s}`); assert.deepEqual([t.say("v1000k"), t.say(" V-1000 K"), t.say("V9999K")], ["ok", "used", "not_valid"]); for (const c of codes.slice(1))
    assert.equal(t.say(c), "ok"); assert.equal(t.count(), 400); });
test("EVT-29 one night by contract with a minimum: ready and right, also when it lost money", () => { const x = { tax_bp: 1800, hall: 500000, hall_bp: 1000, costs: 300000, artist_min: 1500000, artist_bp: 7000, promoters: [60, 40] }; assert.deepEqual(evSettle(11800000, x), { tax: 1800000, hall: 1000000, artist: 6090000, promoters: [1566000, 1044000], agrees: true }); assert.deepEqual(evSettle(1180000, x), { tax: 180000, hall: 500000, artist: 1500000, promoters: [-780000, -520000], agrees: true }); assert.ok(evSettle(11800001, { ...x, promoters: [1, 1, 1] }).agrees); }); // 100,000 after tax, 10,000 hall, 3,000 costs, 87,000 left and 70% of it; the bad night: 10,000 - 5,000 - 3,000 - 15,000
test("EVT-30 two years later a buyer disputes the charge: one file, and what is missing is said", () => { const have = { ticket: "t1", terms: "t1 fixed", payment: "p9", entry: T0 + 9 * H, offers: ["money back until 1 June"] }; assert.deepEqual(evFile(have, T0, T0 + 731 * 86400), { file: have, missing: [], kept: true }); assert.deepEqual(evFile({ ...have, entry: null }, T0, T0 + 731 * 86400).missing, ["entry"]); assert.equal(evFile(have, T0, bkAt("2033-07-01", 0, "UTC")).kept, false); });
