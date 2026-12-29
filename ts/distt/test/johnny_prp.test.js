/** Johnny's 20 tasks for LynkProperty (blueprint 112; leader compared: catalog/leaders.v1.json). Sample companies and invented figures.
 *  Each task uses LynkProperty alone, and every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { laPrint, LiveAhead } from "../src/propertyahead.js";
import { LiveTogether, LiveUpkeep } from "../src/propertycare.js";
import { letAdd, letMonths, LiveProperty } from "../src/propertylive.js";
import { LiveSpace } from "../src/propertyspace.js";
const make = (day = "2026-01-01", late = () => null) => { const c = { day, t: 1_000_000 }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"], ["let", "letting"], ["car", "caretaker"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day, late); return { c, h, s: new LiveSpace(h), k: new LiveUpkeep(h, () => c.t), a: new LiveAhead(h, () => c.t) }; };
const place = (h, over = {}) => { const r = h.addPlace("man", { name: "Contoso House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", ...over }); assert.ok(r.ok, r.why); return r.id; };
const unit = (h, p, name, area = 5000, kind = "home", inside) => { const r = h.addUnit("man", { place: p, name, kind, area, ...(inside ? { inside } : {}) }); assert.ok(r.ok, r.why); return r.id; };
const lease = (h, u, t, over = {}) => { const w = h.write("let", { unit: u, tenants: [t], kind: "home", from: "2026-01-01", to: null, rent: 100000, every: "month", align: "start", due_in: 0, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "Standard", ...over }); assert.ok(w.ok, w.why); h.agree(w.id, "man"); for (const x of h.lease(w.id).tenants)
    h.sign(w.id, x, h.hash(h.lease(w.id))); return w.id; };
test("PRP-01 one home from the first question to the last key", () => {
    const { c, h, k } = make("2026-01-05"), p = place(h), u = unit(h, p, "A1");
    h.setAsks("let", u, ["income", "reference"]);
    const a = h.apply("tom", u, { income: "Pay slips", reference: "Old landlord" }).id;
    h.decide(a, "man", true);
    const l = lease(h, u, "tom", { from: "2026-01-10", to: "2026-12-31", align: "calendar", deposit: 100000 });
    h.takeDeposit("acc", l, 100000, "scheme", "S-9");
    const key = k.addKey("car", u, "Door").id;
    k.keyOut(key, "car", "tom");
    k.look("car", { unit: u, kind: "move_in", items: [{ room: "Hall", item: "Wall", found: "good", note: "", photos: [] }] });
    for (let m = 1; m <= 12; m++) {
        c.day = `2026-${String(m).padStart(2, "0")}-15`;
        h.billAll("acc");
        const o = h.owed(l);
        h.pay("acc", l, o, "cash");
    }
    // January 22 of 31 days = 709.68, then eleven months of 1,000.00
    assert.equal(h.pays.reduce((n, y) => n + y.amount, 0), 1170968);
    c.day = "2026-12-31";
    k.look("car", { unit: u, kind: "move_out", items: [{ room: "Hall", item: "Wall", found: "damaged", note: "Hole", photos: ["f1"] }] });
    assert.equal(k.compare(l).length, 1);
    c.day = "2027-01-02";
    k.keyBack(key, "car");
    h.keepBack("acc", l, { reason: "damage", amount: 7550, was: "good", is: "Hole" });
    h.okKeep(l, 0, "man");
    h.says(l, 0, "tom", true);
    assert.equal(h.toGiveBack(l), 92450);
    h.giveBack("man", l);
    assert.equal(h.status(u), "empty");
    assert.equal(h.owed(l), 0);
});
test("PRP-02 one thousand homes billed for a year, twice, and nothing twice", () => {
    const { c, h } = make(), p = place(h);
    let year = 0;
    for (let i = 0; i < 1000; i++) {
        const rent = 80000 + i * 10;
        year += rent * 12;
        lease(h, unit(h, p, `U${i}`), `t${i}`, { rent });
    }
    // 1,000 x 800.00 and 0.10 x (0+...+999 = 499,500) = 849,950.00 a month
    assert.equal(year, 84995000 * 12);
    c.day = "2026-12-01";
    const t = Date.now();
    assert.equal(h.billAll("acc").made.length, 12000);
    assert.equal(h.billAll("acc").made.length, 0);
    assert.equal(h.bills.reduce((n, b) => n + b.amount, 0), year);
    assert.ok(Date.now() - t < 240_000);
});
test("PRP-03 a move in the middle of a leap February", () => {
    const { c, h } = make("2028-01-01"), p = place(h, { from: "2028-01-01" }), u = unit(h, p, "A1"), a = lease(h, u, "tom", { from: "2028-01-01", to: null });
    c.day = "2028-01-10";
    h.notice(a, "tenant", "tom", "2028-01-10", "2028-02-10");
    const b = lease(h, u, "una", { from: "2028-02-11", align: "calendar", rent: 110000 });
    c.day = "2028-02-29";
    h.billAll("acc");
    // 10 of 29 days of 1,000.00 = 344.83; 19 of 29 days of 1,100.00 = 720.69
    assert.deepEqual([a, b].map((l) => h.bills.filter((x) => x.lease === l && x.from >= "2028-02-01").map((x) => x.amount)), [[34483], [72069]]);
});
test("PRP-04 three owners, a sale of a share, and every cent of a year", () => {
    const { c, h } = make(), p = place(h, { owners: [{ owner: "a", bp: 3333 }, { owner: "b", bp: 3333 }, { owner: "c", bp: 3334 }], fee_bp: 750, cost_limit: 10 ** 9 }), l = lease(h, unit(h, p, "A1"), "tom", { rent: 100001 });
    h.setShares("man", p, "2026-07-01", [{ owner: "a", bp: 5000 }, { owner: "c", bp: 5000 }]);
    for (let m = 1; m <= 12; m++) {
        c.day = `2026-${String(m).padStart(2, "0")}-01`;
        h.billAll("acc");
        h.pay("acc", l, 100001, "cash");
        h.cost("acc", { place: p, kind: "upkeep", what: `Garden ${m}`, amount: 3337, day: c.day });
    }
    // each month: 1,000.01 in, fee 7.5 percent 75.00, garden 33.37 = 891.64; twelve of them 10,699.68
    const y = h.statement(p, "2026-01-01", "2026-12-31");
    assert.equal(y.reduce((n, r) => n + r.closing, 0), 1069968);
    assert.equal(y.find((r) => r.owner === "b").closing, 6 * (33330 - 2500 - 1112));
    assert.ok(h.proof(p).whole);
    let sum = 0;
    for (let m = 1; m <= 12; m++) {
        const f = `2026-${String(m).padStart(2, "0")}-01`, s = h.statement(p, f, letAdd(letMonths(f, 1), -1));
        sum += s.reduce((n, r) => n + r.closing - r.opening, 0);
    }
    assert.equal(sum, 1069968);
});
test("PRP-05 four hundred late tenants, none charged against the country's rule", () => {
    const { c, h } = make("2026-01-01", (x) => (x === "US" ? { max_bp: 500 } : null)), us = place(h), fr = place(h, { name: "Fabrikam", country: "FR", currency: "EUR" }), late = { after_days: 5, amount: 7500, bp: null };
    for (let i = 0; i < 400; i++)
        lease(h, unit(h, i % 2 ? us : fr, `U${i}`), `t${i}`, { late });
    h.billAll("acc");
    c.day = "2026-01-06";
    assert.equal(h.lateFees("acc").made.length, 0);
    c.day = "2026-01-07";
    const r = h.lateFees("acc");
    assert.deepEqual([r.made.length, r.skipped.length], [200, 200]);
    assert.ok(h.bills.filter((b) => b.kind === "late").every((b) => b.amount === 5000));
    assert.equal(h.lateFees("acc").made.length, 0); // 75.00 asked, 5 percent of 1,000.00 allowed
});
test("PRP-06 a shopping centre's year of costs, shared, capped and put right", () => {
    const { c, h, s } = make(), p = place(h, { kind: "mall" }), areas = [40000, 25000, 15000, 10000, 10000], ls = areas.slice(0, 4).map((a, i) => lease(h, unit(h, p, `S${i}`, a, "shop"), `t${i}`, { kind: "business" }));
    unit(h, p, "S4", areas[4], "shop");
    const q = s.addPool("acc", { place: p, name: "Costs", from: "2026-01-01", to: "2026-12-31", lines: [{ name: "All", budget: 12000000 }] }).id;
    ls.forEach((l, i) => s.join("acc", { lease: l, pool: q, share_bp: null, base: 0, cap: i === 0 ? { last: 4000000, bp: 300 } : null, handling_bp: 0 }));
    for (let m = 1; m <= 12; m++)
        s.onAccount("acc", q, m, `2026-${String(m).padStart(2, "0")}-05`);
    c.day = "2027-01-15";
    s.actual("acc", q, "All", 13000000);
    s.prepareYear("acc", q);
    const x = s.pools[0].closed;
    // 130,000.00: 52,000.00 held at 41,200.00 but 41,200.00 was billed on account; 32,500.00, 19,500.00, 13,000.00; the landlord 10,800.00 and the empty tenth 13,000.00
    assert.deepEqual(x.rows.map((r) => r.due + r.paid), [4120000, 3250000, 1950000, 1300000]);
    assert.equal(x.landlord, 2380000);
    assert.equal(x.rows.reduce((n, r) => n + r.due + r.paid, x.landlord), 13000000);
    s.closeYear("man", q, "2027-02-01");
    assert.deepEqual(ls.map((l) => h.bills.filter((b) => b.lease === l && b.kind === "service").reduce((n, b) => n + b.amount - b.off, 0)), [4120000, 3250000, 1950000, 1300000]);
});
test("PRP-07 rent on sales for a shop that opened in July", () => {
    const { c, h, s } = make(), p = place(h, { kind: "mall" }), l = lease(h, unit(h, p, "S1", 5000, "shop"), "zed", { kind: "business", from: "2026-07-01", to: "2026-12-31", rent: 300000 });
    s.setOnSales("acc", { lease: l, tiers: [{ over: 40000000, bp: 700 }], natural: false });
    s.report("zed", l, "2026-07-01", "2026-12-31", 30000000);
    c.day = "2027-01-04";
    // the step of 400,000.00 for 184 of 365 days = 201,643.84; 7 percent of 98,356.16 = 6,884.93
    const y = s.yearSales(l, "2026-07-01");
    assert.deepEqual([y.steps[0].over, y.rent, y.whole], [20164384, 688493, true]);
});
test("PRP-08 an index rise across 300 agreements, held at the ceiling, none told too late", () => {
    const { c, h } = make(), p = place(h), rise = { kinds: ["index"], told_days: 60, months_between: 12, cap_bp: 400 };
    const ls = Array.from({ length: 300 }, (_, i) => lease(h, unit(h, p, `U${i}`), `t${i}`, { rent: 100000 + i, rise }));
    c.day = "2026-10-30";
    for (const [i, l] of ls.entries()) {
        const r = h.prepareRise("let", l, { from: "2027-01-01", kind: "index", index: { was: 1000, is: i < 150 ? 1021 : 1057, source: "Statistics office" } });
        assert.ok(h.approveRise(l, r.id, "man").ok);
    }
    // 2.1 percent of 1,000.00 = 1,021.00; 5.7 percent is held at 4: 1,001.50 x 1.04 = 1,041.56
    assert.deepEqual([h.rentOn(h.lease(ls[0]), "2027-01-01"), h.rentOn(h.lease(ls[150]), "2027-01-01"), h.rentOn(h.lease(ls[0]), "2026-12-31")], [102100, 104156, 100000]);
    c.day = "2026-11-03";
    const x = lease(h, unit(h, p, "Late"), "z", { from: "2026-01-01", rise }), r = h.prepareRise("let", x, { from: "2027-01-01", kind: "index", index: { was: 1, is: 2, source: "s" } });
    assert.equal(h.approveRise(x, r.id, "man").why, "told_too_late");
});
test("PRP-09 a student house let by the bed, and never one bed twice", () => {
    const { h } = make(), p = place(h, { kind: "hostel" }), rooms = Array.from({ length: 50 }, (_, i) => unit(h, p, `R${i}`)), beds = rooms.flatMap((r, i) => [1, 2, 3].map((b) => unit(h, p, `R${i}-${b}`, 0, "bed", r)));
    let n = 0;
    for (const [i, b] of beds.entries())
        if (i % 5) {
            lease(h, b, `s${i}`, { kind: "shared", to: "2026-06-30", rent: 30000 });
            n++;
        }
    assert.equal(n, 120);
    assert.equal(h.roll(p).filter((r) => r.status === "let").reduce((m, r) => m + r.rent, 0), 3600000);
    assert.equal(h.write("let", { ...h.lease(h.leases[0].id), unit: beds[1] }).why, "taken");
    assert.equal(h.write("let", { ...h.leases[0], unit: rooms[0] }).why, "taken");
    assert.equal(h.roll(p).length, 150);
});
test("PRP-10 a burst pipe on a Sunday night", () => {
    const { c, h, k } = make(), p = place(h, { cost_limit: 20000 }), u = unit(h, p, "A1");
    lease(h, u, "tom");
    const j = k.report("tom", { place: p, unit: u, kind: "flood", what: "Water through the ceiling", photos: ["f1"] }).id, w = k.addWorker("car", { name: "Pia", does: ["flood"], insured_to: "2026-12-31", licence_to: null }).id;
    c.t += 4 * 3600 + 60;
    assert.deepEqual(k.late().map((x) => x.over), [60]);
    assert.ok(k.give(j, "car", w).ok);
    assert.ok(k.mayEnter(j));
    k.quote(j, w, 45000);
    assert.equal(k.finish(j, w, { note: "Pipe changed", cost: 45000 }).why, "quote_waiting");
    k.okQuote(j, "man");
    assert.ok(k.finish(j, w, { note: "Pipe changed", cost: 45000 }).ok);
    k.fixed(j, "tom", true, { stars: 5 });
    k.toCosts(j, "acc");
    h.okCost(h.costs[0].id, "man");
    assert.equal(h.statement(p, "2026-01-01", "2026-01-31")[0].costs, -45000);
    assert.deepEqual(k.late(), []);
});
test("PRP-11 a deposit argued over, line by line", () => {
    const { c, h } = make(), p = place(h), l = lease(h, unit(h, p, "A1"), "tom", { to: "2026-03-31", deposit: 120000 });
    h.takeDeposit("acc", l, 120000, "scheme", "S-1");
    c.day = "2026-04-01";
    for (const [r, a] of [["damage", 40000], ["cleaning", 15000], ["missing", 5000]])
        h.keepBack("acc", l, { reason: r, amount: a, was: "good", is: "bad" });
    for (const i of [0, 1, 2])
        h.okKeep(l, i, "man");
    h.says(l, 0, "tom", false);
    h.says(l, 1, "tom", true);
    h.says(l, 2, "tom", false);
    assert.equal(h.toGiveBack(l), 60000);
    h.giveBack("man", l);
    h.decided(l, 0, "man", 25000);
    h.noKeep(l, 2, "man");
    assert.equal(h.toGiveBack(l), 20000);
    h.giveBack("man", l);
    const d = h.deposits[0];
    assert.equal(d.back.reduce((n, x) => n + x.amount, 0) + d.less.reduce((n, x) => n + x.amount, 0), 120000);
});
test("PRP-12 thirty flats on one water meter that went round", () => {
    const { c, h, k } = make("2026-03-31"), p = place(h), us = Array.from({ length: 30 }, (_, i) => unit(h, p, `U${i}`)), people = Object.fromEntries(us.map((u, i) => [u, (i % 4) + 1]));
    us.slice(0, 28).forEach((u, i) => lease(h, u, `t${i}`));
    const m = k.addMeter("car", { place: p, units: us, kind: "water", digits: 5 }).id;
    k.read(m, "car", "2026-01-01", 99_900_000);
    k.read(m, "car", "2026-03-31", 412_345, { round: true });
    // 512.345 at 3.10 = 1,588.27 among 73 people (28 flats hold 70)
    const r = k.chargeUse(m, "acc", { from: "2026-01-01", to: "2026-03-31", price: 310, share: "people", people, due: "2026-04-15" });
    assert.equal(Object.values(people).reduce((n, x) => n + x, 0), 73);
    assert.equal(r.total, 158827);
    assert.equal(r.rows.reduce((n, x) => n + x.amount, 0), 158827);
    assert.deepEqual(r.rows.slice(28).map((x) => x.bill), [null, null]);
    assert.ok(r.rows.every((x) => Math.abs(x.amount - (158827 * people[x.unit]) / 73) < 1));
    c.day = "2026-04-01";
});
test("PRP-13 places in four currencies are never added together", () => {
    const { c, h } = make();
    const cur = [["USD", "US"], ["EUR", "DE"], ["JPY", "JP"], ["RWF", "RW"]], ps = cur.map(([currency, country], i) => place(h, { name: `P${i}`, currency, country }));
    ps.forEach((p, i) => { const l = lease(h, unit(h, p, "A"), `t${i}`, { rent: 1000 * (i + 1) }); h.billAll("acc"); h.pay("acc", l, 1000 * (i + 1), "cash"); });
    c.day = "2026-01-31";
    assert.deepEqual(ps.map((p) => h.proof(p).owners), [1000, 2000, 3000, 4000]);
    assert.ok(ps.every((p) => h.proof(p).whole));
    assert.ok(!("total" in h));
});
test("PRP-14 someone tries every door that is not theirs", () => {
    const { h, k, a } = make(), p = place(h), q = place(h, { name: "Other", owners: [{ owner: "eve", bp: 10000 }] }), l = lease(h, unit(h, p, "A1"), "tom"), u2 = unit(h, q, "B1");
    lease(h, u2, "una");
    h.billAll("acc");
    const no = [h.pay("una", l, 5, "link"), h.notice(l, "tenant", "una", "2026-01-01", "2026-03-01"), k.report("una", { place: p, unit: h.lease(l).unit, kind: "other", what: "x" }), h.preparePayout("tom", p, "ann", 1), h.setShares("acc", p, "2026-02-01", [{ owner: "tom", bp: 10000 }]), h.agree(l, "tom"), h.cost("tom", { place: p, kind: "other", what: "x", amount: 1, day: "2026-01-01" }), h.sign(l, "una", "x")];
    assert.ok(no.every((x) => !x.ok));
    assert.deepEqual(h.ownerSees("eve"), [q]);
    assert.equal(a.record("una", l), null);
    assert.equal(h.tenantSees("una").bills.length, 1);
    assert.equal(h.free(p, "eve"), 0);
});
test("PRP-15 a plan for old rent that is kept, then broken", () => {
    const { c, h } = make("2026-01-01", () => ({ max_bp: 1000 })), p = place(h), l = lease(h, unit(h, p, "A1"), "tom", { late: { after_days: 3, amount: 2000, bp: null } });
    c.day = "2026-03-02";
    h.billAll("acc");
    assert.equal(h.owed(l), 300000);
    h.plan("acc", l, 7, "2026-03-10");
    assert.deepEqual(h.plans[0].parts.map((x) => x.amount), [42858, 42857, 42857, 42857, 42857, 42857, 42857]);
    c.day = "2026-03-10";
    h.pay("acc", l, 42858, "cash");
    c.day = "2026-04-05";
    assert.equal(h.lateFees("acc").skipped[0].why, "plan_kept");
    c.day = "2026-04-11";
    assert.equal(h.planOk(l, c.day), false);
    assert.equal(h.lateFees("acc").made.length, 3);
});
test("PRP-16 a hundred apply for one flat, all asked the same", () => {
    const { c, h } = make(), u = unit(h, place(h), "A1");
    assert.equal(h.setAsks("let", u, ["children"]).why, "may_not_ask");
    h.setAsks("let", u, ["income", "reference"]);
    const ids = Array.from({ length: 100 }, (_, i) => h.apply(`p${i}`, u, { income: "x", ...(i % 10 ? { reference: "y" } : {}) }).id);
    assert.equal(h.apply("late", u, { health: "x" }).why, "may_not_ask");
    assert.ok(h.decide(ids[7], "man", true).ok);
    assert.equal(h.decide(ids[8], "own", true).why, "let_to_another");
    for (const [i, id] of ids.entries())
        if (i !== 7)
            assert.ok(h.decide(id, "man", false, i % 10 ? "let_to_another" : "asks_not_met").ok);
    assert.ok(h.applied.every((x) => x.by === "man"));
    h.askAgain(ids[3], "p3");
    assert.equal(h.decide(ids[3], "man", false, "let_to_another").why, "own_work");
    h.decide(ids[3], "own", false, "let_to_another");
    c.day = "2026-07-15";
    assert.equal(h.tidy(), 99);
});
test("PRP-17 an association of 240 owners votes for a lift and shares it", () => {
    const { c, h } = make(), p = place(h, { kind: "estate" }), us = Array.from({ length: 240 }, (_, i) => unit(h, p, `U${i}`)), g = new LiveTogether(h, p, () => c.t);
    g.setWeights("man", Object.fromEntries(us.map((u, i) => [u, 30 + (i % 3)])), Object.fromEntries(us.map((u, i) => [u, `o${i}`])));
    const m = g.propose("man", { what: "Lift", kind: "special", closes: "2026-01-31", quorum_bp: 5000 }).id;
    us.forEach((u, i) => { if (i < 180)
        g.vote(m, u, `o${i}`, true);
    else if (i < 200)
        g.vote(m, u, `o${i}`, false); });
    c.day = "2026-02-01";
    g.close(m);
    // weights 80 x (30 + 31 + 32) = 7,440; the first 180 hold 60 x 93 = 5,580, exactly 75 percent
    assert.deepEqual([g.motions[0].result.yes, g.motions[0].result.carried], [5580, true]);
    g.budget("man", "Lift", 10_000_000, m);
    assert.equal(g.budgets[0].parts.reduce((n, x) => n + x.amount, 0), 10_000_000);
    assert.deepEqual([...new Set(g.budgets[0].parts.map((x) => x.amount))].sort((a, b) => a - b).length <= 6, true);
});
test("PRP-18 an office agreement read forward: free months, steps, a choice and even rent", () => {
    const { c, h, s, a } = make(), p = place(h, { kind: "office" }), l = lease(h, unit(h, p, "F1", 90000, "shop"), "zed", { kind: "business", to: "2028-12-31", rent: 1000000, steps: [{ from: "2027-01-01", rent: 1100000 }, { from: "2028-01-01", rent: 1200000 }], free: [{ from: "2026-01-01", to: "2026-06-30", bp: 10000 }] });
    s.addChoice("man", { lease: l, kind: "leave", unit: null, tell_from: "2027-01-01", tell_to: "2027-03-31", words: "Leave after two years" });
    // 6 x 10,000.00 + 12 x 11,000.00 + 12 x 12,000.00 = 336,000.00 over 1,096 days; January 2026: 31 days = 9,503.65
    const r = s.even(l);
    assert.equal(r.length, 36);
    assert.equal(r.reduce((n, x) => n + x.billed, 0), 33600000);
    assert.equal(r[0].even, 950365);
    assert.equal(r.at(-1).ahead, 0);
    assert.deepEqual(a.months(p, 8).map((x) => x.rent), [0, 0, 0, 0, 0, 0, 1000000, 1000000]);
    c.day = "2027-01-01";
    assert.equal(s.dates(p)[0].what, "step");
    assert.equal(s.dates(p)[1].left, 89);
    assert.equal(s.dates(p)[1].warn, true);
});
test("PRP-19 a rent suggested only from enough of its own agreements, as a range", () => {
    const { h, a } = make(), p = place(h), u = unit(h, p, "New", 6000);
    for (let i = 0; i < 4; i++)
        lease(h, unit(h, p, `U${i}`, 5000), `t${i}`, { rent: 100000 + i * 10000 });
    assert.equal(a.suggest(u), null);
    lease(h, unit(h, p, "U4", 5000), "t4", { rent: 140000 });
    // 1,000.00 to 1,400.00 for 50 square metres, so 1,200.00 to 1,680.00 for 60: the middle half is 1,320.00 to 1,560.00
    assert.deepEqual(a.suggest(u), { low: 132000, middle: 144000, high: 156000, from: 5 });
});
test("PRP-20 a tenant takes their record along, and a changed one is found out", () => {
    const { c, h, a } = make(), p = place(h), l = lease(h, unit(h, p, "A1"), "tom", { due_in: 4 });
    for (let m = 1; m <= 12; m++) {
        c.day = `2026-${String(m).padStart(2, "0")}-${m === 5 ? "14" : "03"}`;
        h.billAll("acc");
        h.pay("acc", l, 100000, "cash");
    }
    c.day = "2026-12-31";
    const r = a.record("tom", l);
    assert.deepEqual([r.bills, r.on_time, r.late_days, r.owed], [12, 11, [9], 0]); // due on 5 May, paid on the 14th
    const { print, ...rest } = r;
    assert.equal(laPrint(rest), print);
    assert.notEqual(laPrint({ ...rest, on_time: 12, late_days: [] }), print);
    assert.ok(!JSON.stringify(r).includes("A1"));
    const v = a.addView("let", h.units[0].id, c.t, c.t + 900).id;
    a.takeView(v, "una");
    assert.equal(a.takeView(v, "zoe").why, "taken");
    const o = a.offer("una", { place: p, amount: 9000000, words: "Cash", ends: "2027-01-31" }).id, x = a.offer("zoe", { place: p, amount: 9100000, words: "", ends: "2027-01-31" }).id;
    assert.equal(a.offersFor("zoe").length, 1);
    assert.equal(a.offersFor("ann").length, 2);
    assert.equal(a.take(o, "ann", "").why, "reason");
    assert.ok(a.take(o, "ann", "The first one can move in March").ok);
    assert.equal(a.offers.find((y) => y.id === x).state, "not_taken");
    a.setBudget("acc", p, "2026", [{ kind: "rent", amount: 1100000 }, { kind: "repair", amount: 36500 }]);
    a.okBudget(p, "2026", "man");
    assert.deepEqual(a.against(p, "2026").map((y) => [y.plan, y.real, y.better]), [[1100000, 1200000, 100000], [36500, 0, 36500]]);
});
