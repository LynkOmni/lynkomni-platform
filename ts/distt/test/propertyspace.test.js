/** LynkProperty for shops and offices. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveProperty } from "../src/propertylive.js";
import { LiveSpace } from "../src/propertyspace.js";
const make = () => {
    const c = { day: "2026-01-01" }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day);
    const place = h.addPlace("man", { name: "Mall", kind: "mall", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01" }).id, u = (name, area) => h.addUnit("man", { place, name, kind: "shop", area }).id;
    return { c, h, s: new LiveSpace(h), place, a: u("S1", 6000), b: u("S2", 3000), e: u("S3", 1000) };
};
const lease = (h, unit, tenant, over = {}) => { const w = h.write("man", { unit, tenants: [tenant], kind: "business", from: "2026-01-01", to: "2027-12-31", rent: 500000, every: "month", align: "start", due_in: 0, extras: [], steps: [], free: [], deposit: 0, notice_days: 90, rise: null, late: null, words: "Shop", ...over }); assert.ok(w.ok, w.why); h.agree(w.id, "own"); h.sign(w.id, tenant, h.hash(h.lease(w.id))); return w.id; };
test("a year of running costs is shared by area and days, and the landlord keeps what is empty", () => {
    const { c, h, s, place, a, b } = make(), la = lease(h, a, "zed"), lb = lease(h, b, "yan", { from: "2026-07-02", to: "2027-07-01" });
    const p = s.addPool("acc", { place, name: "Running costs", from: "2026-01-01", to: "2026-12-31", lines: [{ name: "Cleaning", budget: 1200000 }, { name: "Guards", budget: 2400000 }] }).id, t = { pool: p, share_bp: null, base: 0, cap: null, handling_bp: 0 };
    s.join("acc", { ...t, lease: la });
    s.join("acc", { ...t, lease: lb, handling_bp: 1000 });
    // the budget 36,000.00: S1 60 percent 21,600.00. S2 30 percent for 183 of 365 days = 5,414.79; handling 10 percent 541.48
    assert.deepEqual(s.parts(p, "budget").rows.map((r) => [r.days, r.cost, r.handling, r.due]), [[365, 2160000, 0, 2160000], [183, 541479, 54148, 595627]]);
    let sum = 0;
    for (let m = 1; m <= 12; m++) {
        s.onAccount("acc", p, m, `2026-${String(m).padStart(2, "0")}-05`);
    }
    sum = h.bills.filter((x) => x.lease === lb).reduce((n, x) => n + x.amount, 0);
    assert.equal(sum, 595627);
    assert.equal(s.onAccount("acc", p, 3, "2026-03-05").made.length, 0);
    assert.equal(s.prepareYear("acc", p).why, "not_ended");
    c.day = "2027-01-10";
    assert.equal(s.prepareYear("acc", p).why, "missing");
    s.actual("acc", p, "Cleaning", 1000000);
    s.actual("acc", p, "Guards", 2500000);
    assert.ok(s.prepareYear("acc", p).ok);
    // really 35,000.00: S1 21,000.00, 600.00 too much paid. S2 5,264.38 + 526.44 = 5,790.82, so 165.45 back. The landlord keeps 35,000.00 - 21,000.00 - 5,264.38 = 8,735.62
    const r = s.pools[0].closed;
    assert.deepEqual(r.rows.map((x) => [x.cost, x.handling, x.due]), [[2100000, 0, -60000], [526438, 52644, -16545]]);
    assert.equal(r.landlord, 873562);
    assert.equal(s.closeYear("acc", p, "2027-02-01").why, "not_allowed");
    assert.ok(s.closeYear("man", p, "2027-02-01").ok);
    assert.equal(s.closeYear("man", p, "2027-02-01").why, "nothing_waiting");
    assert.deepEqual([la, lb].map((l) => h.bills.filter((x) => x.lease === l && x.kind === "service").reduce((n, x) => n + x.amount - x.off, 0)), [2100000, 579082]);
});
test("a fuller place, a base and a ceiling, never above what was spent", () => {
    const { c, h, s, place, a } = make(), l = lease(h, a, "zed"), p = s.addPool("acc", { place, name: "Costs", from: "2026-01-01", to: "2026-12-31", fuller_bp: 9000, lines: [{ name: "Water", budget: 600000, varies_bp: 10000 }, { name: "Insurance", budget: 400000 }] }).id;
    assert.equal(s.fullness(p), 6000);
    s.join("acc", { lease: l, pool: p, share_bp: null, base: 0, cap: null, handling_bp: 0 });
    // water as if 90 percent full: 6,000.00 x 90/60 = 9,000.00, and insurance 4,000.00: 60 percent of 13,000.00 = 7,800.00, the landlord 2,200.00
    assert.deepEqual([s.parts(p, "budget").rows[0].cost, s.parts(p, "budget").landlord], [780000, 220000]);
    s.join("acc", { lease: l, pool: p, share_bp: null, base: 300000, cap: { last: 400000, bp: 500 }, handling_bp: 0 });
    const r = s.parts(p, "budget").rows[0];
    assert.deepEqual([r.less_base, r.over_cap, r.due], [300000, 60000, 420000]); // 7,800.00 less 3,000.00 = 4,800.00; the ceiling is 4,000.00 and 5 percent
    assert.equal(s.join("acc", { lease: l, pool: p, share_bp: 10001, base: 0, cap: null, handling_bp: 0 }).why, "amount");
    c.day = "2026-02-01";
});
test("rent on sales above the natural step, for the whole year", () => {
    const { c, h, s, a } = make(), l = lease(h, a, "zed");
    s.setOnSales("acc", { lease: l, tiers: [{ over: 0, bp: 600 }], natural: true });
    c.day = "2027-01-05";
    for (let m = 1; m <= 11; m++) {
        const f = `2026-${String(m).padStart(2, "0")}-01`;
        s.report("zed", l, f, new Date(Date.UTC(2026, m, 0)).toISOString().slice(0, 10), 9000000);
    }
    assert.equal(s.unreported(l, "2026-01-01", "2026-12-31"), 31);
    assert.equal(s.yearSales(l, "2026-01-01").whole, false);
    s.report("zed", l, "2026-12-01", "2026-12-31", 21000000);
    assert.equal(s.report("zed", l, "2026-12-01", "2026-12-31", 20000000).why, "reason");
    assert.equal(s.report("eve", l, "2027-01-01", "2027-01-31", 1).why, "not_allowed");
    // 60,000.00 rent a year at 6 percent: the step is 1,000,000.00. Sales 990,000.00 + 210,000.00 = 1,200,000.00, so 6 percent of 200,000.00 = 12,000.00
    let y = s.yearSales(l, "2026-01-01");
    assert.deepEqual([y.sales, y.steps[0].over, y.rent, y.whole], [120000000, 100000000, 1200000, true]);
    assert.ok(s.chargeSales("acc", l, "2026-01-01", "2027-02-01").ok);
    assert.equal(s.chargeSales("acc", l, "2026-01-01", "2027-02-01").why, "nothing_waiting");
    s.report("zed", l, "2026-12-01", "2026-12-31", 20000000, "A return was missed");
    y = s.yearSales(l, "2026-01-01");
    assert.equal(y.due, -60000);
    s.chargeSales("acc", l, "2026-01-01", "2027-02-01");
    assert.equal(s.yearSales(l, "2026-01-01").due, 0);
    assert.deepEqual(s.sales.at(-1).was, [{ amount: 21000000, reason: "A return was missed" }]);
});
test("steps of rent on sales are each worked on their own part", () => {
    const { h, s, b } = make(), l = lease(h, b, "yan");
    s.setOnSales("man", { lease: l, tiers: [{ over: 10000000, bp: 500 }, { over: 20000000, bp: 300 }], natural: false });
    s.report("man", l, "2026-01-01", "2026-12-31", 25000000);
    assert.deepEqual(s.yearSales(l, "2026-01-01").steps.map((x) => [x.on, x.rent]), [[10000000, 500000], [5000000, 150000]]);
});
test("a choice counts only inside its own days, and first refusal is never passed over", () => {
    const { c, h, s, place, a, e } = make(), l = lease(h, a, "zed"), o = s.addChoice("man", { lease: l, kind: "renew", unit: null, tell_from: "2027-04-01", tell_to: "2027-06-30", words: "Five more years" }).id;
    s.addChoice("man", { lease: l, kind: "first_refusal", unit: e, tell_from: "2026-01-01", tell_to: "2027-12-31", words: "S3 first" });
    assert.deepEqual(s.firstAsk(e), [l]);
    assert.equal(s.use(o, "zed").why, "too_soon");
    c.day = "2027-04-01";
    assert.deepEqual(s.dates(place).map((d) => [d.what, d.day, d.left, d.warn]), [["choice", "2027-06-30", 90, true], ["ends", "2027-12-31", 274, false], ["choice", "2027-12-31", 274, false]]);
    c.day = "2027-07-01";
    assert.equal(s.use(o, "zed").why, "too_late");
    c.day = "2027-06-30";
    assert.equal(s.use(o, "yan").why, "not_allowed");
    assert.ok(s.use(o, "zed").ok);
});
test("even rent spreads free months and adds up; the yield needs a value with its source", () => {
    const { h, s, place, a } = make(), l = lease(h, a, "zed", { to: "2026-12-31", free: [{ from: "2026-01-01", to: "2026-03-31", bp: 10000 }] }), r = s.even(l);
    // 9 months of 5,000.00 = 45,000.00 over 365 days: January's 31 days 3,821.92; it ends at nothing
    assert.deepEqual([r.length, r[0].even, r[0].billed, r.at(-1).ahead], [12, 382192, 0, 0]);
    assert.equal(r.reduce((n, x) => n + x.even, 0), 4500000);
    assert.equal(s.figures(place).yield_bp, null);
    assert.equal(s.value("man", place, "2026-01-01", 80000000, "").why, "source");
    s.value("man", place, "2026-01-01", 80000000, "Valuer's letter");
    assert.deepEqual(s.figures(place), { year_rent: 6000000, yield_bp: 750, let_bp: 6000, ends_within_year_bp: 10000 });
});
