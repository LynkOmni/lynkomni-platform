/** Johnny's tasks BKG-21 to BKG-30 for all of LynkBooking together (blueprint 64 and the 510 tasks). On LynkBooking alone. Places, people and prices are invented;
 *  every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { MX_WAYS, MxAccount, MxBrought, MxMoveIn, MxOrder, MxRush, MxStorm, mxMonth, mxRead, mxSteps } from "../src/bookmix.js";
import { VsPlaces, vsShare } from "../src/visitlive.js";
const times = (n) => [...Array(n).keys()];
const six = () => new MxOrder([["fly", "USD", 42000, "none", 0], ["ferry", "TZS", 9000000, "part", 5000], ["hotel", "EUR", 30000, "free", 0], ["car", "KES", 1200000, "free", 0], ["tour", "USD", 8000, "part", 2500], ["dinner", "RWF", 45000, "free", 0]].map(([svc, currency, price, rule, back_bp]) => ({ id: svc, svc: svc, currency: currency, price: price, rule: rule, back_bp: back_bp })));
const all = ["fly", "ferry", "hotel", "car", "tour", "dinner"];
test("BKG-21 a flight, ferry, hotel, car, tour and dinner in five currencies: paid once, each with its own ticket", () => {
    const o = six(), one = o.pays([{ id: "small", currencies: ["USD"], svcs: all }, { id: "big", currencies: ["USD", "TZS", "EUR", "KES", "RWF"], svcs: all }]);
    if (!Array.isArray(one))
        throw new Error("no partner");
    assert.equal(one.length, 1);
    assert.deepEqual([one[0].partner, one[0].parts.length, one[0].sums.length, one[0].sums[0]], ["big", 6, 5, { currency: "USD", amount: 50000 }]);
    const two = o.pays([{ id: "air", currencies: ["USD"], svcs: ["fly"] }, { id: "rest", currencies: ["USD", "TZS", "EUR", "KES", "RWF"], svcs: all.slice(1) }]);
    if (!Array.isArray(two))
        throw new Error("no partner");
    assert.deepEqual(two.map((x) => [x.partner, x.parts.length]), [["rest", 5], ["air", 1]]);
    assert.deepEqual(o.pays([{ id: "a", currencies: ["USD"], svcs: all }]), { missing: ["ferry", "hotel", "car", "dinner"] });
    assert.ok(o.ask("k"));
    assert.equal(o.ask("k"), false);
    assert.ok(o.partner("k", true));
    assert.equal(o.partner("k", false), false);
    for (const s of all)
        o.supplier(s, `T-${s}`);
    assert.equal(new Set(o.parts.map((p) => p.ticket)).size, 6);
    assert.deepEqual([o.cancel("fly"), o.cancel("ferry"), o.cancel("hotel"), o.cancel("tour"), o.cancel("hotel")], [0, 4500000, 30000, 2000, 0]);
    assert.deepEqual([...o.owed()], [["TZS", 4500000], ["EUR", 30000], ["USD", 2000]]);
    assert.equal(o.parts.find((p) => p.id === "car").state, "confirmed");
});
test("BKG-22 the middle part fails after payment: only that is owed back, and the repair waits for a yes", () => { const o = six(); o.ask("k"); o.partner("k", true); for (const s of all)
    o.supplier(s, s === "hotel" ? null : `T-${s}`); assert.deepEqual([...o.owed()], [["EUR", 30000]]); assert.equal(o.parts.filter((p) => p.state === "confirmed").length, 5); o.offer([{ id: "h2", was: "hotel", to: "other", more: 1500 }, { id: "car2", was: "car", to: "later", more: 0 }]); assert.deepEqual(o.changes(), []); assert.ok(o.say("h2", true)); assert.equal(o.say("h2", false), false); assert.ok(o.say("car2", false)); assert.deepEqual(o.changes(), ["h2"]); o.supplier("hotel", "late"); assert.equal(o.parts[2].state, "failed"); const n = six(); n.ask("k"); n.supplier("hotel", null); assert.equal(n.owed().size, 0); });
test("BKG-23 'cheap room near the clinic Friday and a taxi': two services, and what was understood first", () => {
    const x = { names: { stay: ["room", "hotel"], appointment: ["clinic", "doctor"], ride: ["taxi"] }, lang: "en", today: "2027-06-01", currency: "USD", decimals: 2, nights: ["nights"], near: ["near"], cheap: ["cheap"], joins: ["and", "then"] }; // 1 June 2027 is a Tuesday
    assert.deepEqual(mxRead("Cheap room near the clinic Friday and a taxi", x), [{ svc: "stay", date: "2027-06-04", guests: null, near: "appointment", cheapest: true }, { svc: "ride", date: "2027-06-04", guests: null, near: "", cheapest: false }]);
    assert.deepEqual(mxRead("doctor tomorrow, then a taxi for 3 on Friday", x).map((r) => [r.svc, r.date, r.guests]), [["appointment", "2027-06-02", 3], ["ride", "2027-06-04", 3]]);
    assert.deepEqual(mxRead("hello", x), []);
    assert.equal(mxRead("a clinic Friday", x)[0].svc, "appointment");
});
test("BKG-24 100,000 searches in one minute: worked out once each, and nothing shown as free is sold", () => {
    const free = new Map(times(200).map((i) => [`l${i}`, new VsPlaces(3, () => 0)])), look = (q) => [...free].filter(([k, p]) => Number(k.slice(1)) % 20 === Number(q) % 20 && p.free() > 0).map(([id]) => ({ id })), r = new MxRush(look), t0 = performance.now();
    let slow = 0, sold = 0;
    for (const i of times(100000)) {
        const a = performance.now(), rows = r.ask(`${i % 100}`, Math.floor(i / 1700));
        slow = Math.max(slow, performance.now() - a);
        for (const x of i % 50 ? [] : rows)
            assert.ok(free.get(x.id).free() > 0);
        if (i % 251 === 0 && rows[0]) {
            const p = free.get(rows[0].id);
            p.hold(`h${i}`, 1);
            p.keep(`h${i}`);
            if (!p.free())
                sold++;
            r.sold(rows[0].id);
        }
    }
    assert.ok(slow < 2000 && performance.now() - t0 < 30000);
    assert.ok(r.made < 5000);
    assert.ok(sold > 50);
    assert.equal(r.ask("0", 1e9).every((x) => free.get(x.id).free() > 0), true);
});
test("BKG-25 240 places in 9 countries: plan, places, bookings and commission agree to the cent", () => { const r = mxMonth("max", 240, 240 * 50000 + 2001, true); assert.deepEqual(r.lines, [{ what: "plan", amount: 11900 }, { what: "places", amount: 474000 }, { what: "bookings", amount: 300 }, { what: "together", amount: -2380 }]); assert.equal(r.total, 483820); assert.equal(mxMonth("free", 2, 10, false), null); assert.deepEqual(mxMonth("free", 1, 900, false), { lines: [], total: 0 }); assert.equal(mxMonth("plus", 3, 6000, false).total, 1900); const c = times(9).map((k) => times(100).reduce((n, i) => n + vsShare(10000 + k * 100 + i, 800), 0)); assert.equal(c.reduce((a, b) => a + b, 0), 9 * 100 * 800 + 100 * 8 * 36 + 9 * 396); }); // 237 × 20.00; three started thousands; 8% of 0 to 99 cents is rounded line by line
test("BKG-26 by search, then QR, then the desk: commission once, and nothing after", () => { const b = new MxBrought(); assert.deepEqual([b.visit("s", "c", "search", 10000, 800), b.visit("s", "c", "qr", 10000, 800), b.visit("s", "c", "desk", 10000, 800), b.visit("s", "c", "search", 10000, 800), b.visit("t", "c", "search", 10000, 800), b.visit("s", "own", "own_link", 10000, 800), b.visit("s", "own", "search", 10000, 800)], [800, 0, 0, 0, 800, 0, 0]); assert.equal(b.taken, 1600); });
test("BKG-27 80,000 customers and 12,000 bookings with 300 wrong rows: named, and nothing live unchecked", () => { const c = times(80000).map((i) => `c${i}`), l = times(12000).map((i) => ({ id: `b${i}`, customer: `c${i}`, at: 100 + i, service: "s", guests: 2 })); for (const i of times(300)) {
    const x = l[i * 40];
    if (i % 5 === 0)
        x.at = 1;
    else if (i % 5 === 1)
        x.customer = "nobody";
    else if (i % 5 === 2)
        x.service = "gone";
    else if (i % 5 === 3)
        x.guests = 0;
    else
        x.id = "b1";
} const m = new MxMoveIn(); assert.deepEqual(m.check(c, l, new Set(["s"]), 100), { ok: 11700, wrong: 300 }); assert.deepEqual(m.wrong.slice(0, 5).map((w) => w.why), ["past", "customer", "service", "people", "twice"]); assert.equal(m.wrong[1].row, 40); assert.equal(m.go(true), false); assert.equal(m.look("d", "desk"), false); assert.ok(m.look("o", "owner")); assert.equal(m.go(false), false); assert.equal(m.live, false); assert.ok(m.go(true)); assert.ok(m.live); m.check(c, l, new Set(["s"]), 100); assert.equal(m.go(true), false); });
test("BKG-28 a stolen staff account at 03:00: stopped, shown as please check, and all can be undone", () => { const p = new Map([["a", 1000], ["b", 2000]]), m = new MxAccount([420, 1200], new Set(["till"]), p); assert.equal(m.price("a", 1100, 10, 600, "till"), "done"); assert.equal(m.price("a", 1200, 20, 180, "till"), "done"); assert.equal(m.price("b", 1500, 25, 600, "till"), "done"); assert.equal(m.price("b", 1000, 30, 180, "till"), "please_check"); assert.equal(p.get("b"), 1500); assert.deepEqual(m.asks[0], { what: "price:b", why: ["hour", "amount"] }); assert.equal(m.price("a", 1201, 40, 600, "till"), "please_check"); assert.equal(m.copy(5, 600, "till"), "please_check"); assert.equal(m.back(20, "eve", "eve"), 0); assert.equal(m.back(20, "owner", "eve"), 2); assert.deepEqual([...p.values()], [1100, 2000]); assert.equal(m.again("eve", "eve"), false); assert.ok(m.again("owner", "eve")); assert.equal(m.copy(100, 600, "till"), "done"); assert.equal(m.copy(101, 600, "till"), "please_check"); assert.equal(m.stopped, false); assert.equal(m.copy(80000, 180, "new"), "please_check"); assert.ok(m.stopped); });
test("BKG-29 the payment partner, the text partner and servers fail together: nothing twice, and true words", () => { const s = new MxStorm({ payment: false, text: false, servers: false }); assert.deepEqual([s.pay("k"), s.pay("k"), s.says("k"), s.tell("k")], ["queued", "queued", "waits_for_network", "bell"]); s.up.servers = true; assert.deepEqual([s.pay("k"), s.says("k")], ["queued", "waits_for_payment_partner"]); s.up.payment = true; assert.equal(s.says("k"), "not_sent_yet"); assert.deepEqual([s.pay("k"), s.pay("k"), s.says("k")], ["sent", "sent", "waits_for_payment_partner"]); assert.ok(s.answer("k", true, "r1")); assert.equal(s.answer("k", true, "r1"), false); assert.equal(s.pay("k"), "confirmed"); assert.equal(s.says("k"), "paid"); s.up.text = true; s.tell("k"); s.tell("k"); assert.equal(s.texts.length, 1); assert.equal(s.answer("z", true, "r"), false); s.pay("z"); s.answer("z", false, "r2"); assert.equal(s.says("z"), "not_paid"); });
test("BKG-30 one who cannot read, one who cannot see and one with a basic phone: each books, changes, pays in cash and gets in", () => { const p = { cannot_read: ["sees", "hears", "smartphone", "phone"], cannot_see: ["hears", "smartphone", "phone"], basic: ["sees", "hears", "reads", "phone"], deaf: ["sees", "reads", "phone"] }; for (const [, x] of Object.entries(p))
    assert.deepEqual(mxSteps(MX_WAYS, new Set(x)).none, []); assert.deepEqual(mxSteps(MX_WAYS, new Set(p.cannot_see)).by.get("book"), ["screen_read_aloud", "spoken_menu", "desk"]); assert.deepEqual(mxSteps(MX_WAYS, new Set(p.basic)).by.get("get_in"), ["desk", "spoken_number"]); assert.deepEqual(mxSteps({ screen: MX_WAYS.screen }, new Set(p.basic)).none, ["book", "change", "pay_cash", "get_in"]); });
// The edges the ten do not reach, found by changing the engine on purpose.
test("all together: the edges of reading, keeping, moving in and staff accounts", () => {
    const x = { names: { stay: ["room", "hotel room"], appointment: ["clinic"], ride: ["taxi"] }, lang: "en", today: "2027-06-01", currency: "USD", decimals: 2, nights: ["nights"], near: ["near", "beside"], cheap: ["cheap", "low cost"], joins: ["and"] };
    assert.deepEqual(mxRead("taxi and hotel room", x).map((r) => r.svc), ["ride", "stay"]);
    assert.deepEqual(mxRead("a taxi and a cheap room beside clinic", x).map((r) => [r.svc, r.near, r.cheapest]), [["ride", "", false], ["stay", "appointment", true]]);
    assert.deepEqual(mxRead("taxi, low cost room for 3", x).map((r) => [r.svc, r.cheapest, r.guests]), [["ride", false, 3], ["stay", true, 3]]);
    assert.deepEqual(mxRead("taxi for 2 cheap room", x).map((r) => r.cheapest), [true, false]);
    let looks = 0;
    const r = new MxRush(() => { looks++; return [{ id: "a" }]; }, 5);
    r.ask("q", 0);
    r.ask("q", 4);
    assert.equal(looks, 1);
    r.ask("q", 5);
    assert.equal(looks, 2);
    r.sold("a");
    r.ask("q", 6);
    assert.equal(looks, 3);
    r.sold("b");
    r.ask("q", 7);
    assert.equal(looks, 3);
    const m = new MxMoveIn();
    assert.deepEqual(m.check(["c"], [{ id: "1", customer: "c", at: 100, service: "s", guests: 1 }, { id: "2", customer: "c", at: 100, service: "s", guests: 1.5 }], new Set(["s"]), 100), { ok: 1, wrong: 1 });
    const p = new Map([["a", 1000]]), a = new MxAccount([420, 1200], new Set(["till"]), p);
    assert.equal(a.copy(1, 420, "till"), "done");
    assert.equal(a.copy(1, 419, "till"), "please_check");
    assert.equal(a.copy(1, 1199, "till"), "done");
    assert.equal(a.copy(1, 1200, "till"), "please_check");
    assert.equal(a.price("a", 701, 1, 100, "till"), "done");
    p.set("a", 1000);
    assert.equal(a.price("a", 700, 2, 100, "till"), "please_check");
    assert.ok(a.again("o", "e"));
    a.price("a", 1100, 3, 600, "till");
    assert.equal(a.back(5, "o", "e"), 0);
    assert.equal(a.back(3, "o", "e"), 1);
    assert.equal(a.back(3, "o", "e"), 0);
    assert.equal(p.get("a"), 1000);
});
