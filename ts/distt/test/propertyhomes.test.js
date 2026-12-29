/** The public page of the homes a business has to let. Invented homes; figures worked by hand beside each check. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveAhead } from "../src/propertyahead.js";
import { LiveHomes } from "../src/propertyhomes.js";
import { LivePropertyLinks } from "../src/propertylinks.js";
import { LiveProperty } from "../src/propertylive.js";
const T0 = Date.parse("2026-12-01T08:00:00Z") / 1000;
const world = () => {
    const c = { day: "2026-12-01", t: T0 }, h = new LiveProperty([["man", "manager"], ["leo", "letting"], ["bea", "accountant"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day), a = new LiveAhead(h, () => c.t), L = new LivePropertyLinks(h, a, { now: () => c.t }), sent = [], P = new LiveHomes(h, a, L, (r) => { sent.push(r); return "LORPT-1"; });
    const place = (name, currency = "USD") => h.addPlace("man", { name, kind: "building", currency, country: "XX", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01" }).id, unit = (p, n, kind = "home") => h.addUnit("man", { place: p, name: n, kind, area: 5000 }).id;
    const ad = (u, rent, costs = [], deposit = 0, from = "2027-01-01") => { const r = L.advert("leo", { unit: u, rent, from, words: "Bright and quiet", costs, deposit }); assert.ok(r.ok, r.why); return r.id; };
    return { c, h, a, L, P, place, unit, ad, sent };
};
test("the whole cost each month comes first, two currencies are never compared, and nothing gives the door away", () => {
    const { L, P, place, unit, ad, h } = world(), p = place("River House"), q = place("Mill Lane", "EUR"), a1 = unit(p, "Door 7"), a2 = unit(p, "Door 8");
    L.setSpot("man", p, { lat: 48_856_613, lon: 2_352_222 });
    const one = ad(a1, 90_000, [{ name: "Heating", amount: 15_000 }], 90_000), two = ad(a2, 100_000), three = ad(unit(q, "Door 1", "room"), 50_000);
    // 900.00 with 150.00 of heating is 1,050.00, so the home of 1,000.00 is the cheaper one
    assert.deepEqual(P.list().map((x) => [x.id, x.currency, x.monthly]), [[three, "EUR", 50_000], [two, "USD", 100_000], [one, "USD", 105_000]]);
    assert.deepEqual(P.list({ most: { amount: 102_000, currency: "USD" } }).map((x) => x.id), [two]);
    assert.deepEqual(P.list({ kind: "room" }).map((x) => x.id), [three]);
    assert.deepEqual(P.list({ by: "2026-12-31" }), []);
    assert.equal(L.setHood("man", p, "by River House").why, "where", "never the place's own name");
    assert.ok(L.setHood("man", p, "Old Harbour").ok);
    assert.equal(P.home(one).hood, "Old Harbour");
    const said = JSON.stringify([P.list(), P.home(one), P.asks(one)]);
    assert.ok(!/River|Mill|Door|2352222|48856613|ann|leo/.test(said), "neither the place, the door, the point nor a name");
    assert.equal(L.advert("leo", { unit: a1, rent: 90_000, from: "2027-01-01", words: "x", costs: [{ name: "", amount: 5 }] }).why, "amount");
    assert.equal(L.advert("leo", { unit: a1, rent: 90_000, from: "2027-01-01", words: "x", deposit: -1 }).why, "amount");
    const l = h.write("leo", { unit: a2, tenants: ["Tom"], kind: "home", from: "2027-01-01", to: null, rent: 100_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "" }).id;
    h.agree(l, "man");
    h.sign(l, "Tom", h.hash(h.lease(l)));
    assert.equal(P.home(two), null, "let, so the ad is gone by itself");
});
test("a viewing needs an account, the exact address comes with it and goes when it ends, and nobody hoards times", () => {
    const { c, a, L, P, place, unit, ad } = world(), p = place("River House");
    L.setSpot("man", p, { lat: 48_856_613, lon: 2_352_222 });
    const ids = [1, 2, 3, 4].map((n) => { const u = unit(p, `A${n}`), x = ad(u, 1000 * n); a.addView("man", u, T0 + n * 7200, T0 + n * 7200 + 1800); a.addView("man", u, T0 + n * 86_400, T0 + n * 86_400 + 1800); return x; });
    assert.equal(P.times(ids[0]).length, 2);
    assert.equal(P.book(null, ids[0], P.times(ids[0])[0].id).why, "sign_in");
    for (const i of [0, 1, 2])
        assert.ok(P.book("Zoe", ids[i], P.times(ids[i])[0].id).ok);
    assert.equal(P.book("Zoe", ids[3], P.times(ids[3])[0].id).why, "too_many", "three at one time");
    assert.equal(P.book("Zoe", ids[0], P.times(ids[0])[0].id).why, "already");
    assert.ok(!JSON.stringify(P.times(ids[0])).includes("Zoe"));
    const m = P.mine("Zoe")[0];
    assert.deepEqual([m.where, m.spot, m.ad], ["River House · A1", { lat: 48_856_613, lon: 2_352_222 }, ids[0]]);
    assert.deepEqual(P.mine("Tom"), []);
    assert.ok(P.back("Zoe", m.view).ok);
    assert.equal(P.mine("Zoe").length, 2);
    assert.ok(P.book("Zoe", ids[3], P.times(ids[3])[0].id).ok);
    c.t = T0 + 4 * 7200 + 1800;
    assert.deepEqual(P.mine("Zoe"), [], "over, so the address is gone too");
});
test("everybody is asked for the same, what can be shown is only ticked, and a report never says who", () => {
    const { h, P, place, unit, ad, sent } = world(), u = unit(place("River House"), "A1"), id = ad(u, 1000);
    assert.equal(P.asks(id), null);
    assert.equal(P.apply("Zoe", id, []).why, "not_open");
    h.setAsks("leo", u, ["income", "identity"]);
    assert.deepEqual(P.asks(id), ["income", "identity"]);
    assert.equal(P.apply(null, id, []).why, "sign_in");
    assert.ok(P.apply("Zoe", id, ["income", "children"]).ok);
    assert.deepEqual(P.applied("Zoe", id), { state: "open", missing: ["identity"] });
    assert.deepEqual(h.applied[0].gave, { income: "✓" });
    assert.equal(P.apply("Zoe", id, []).why, "already");
    assert.equal(P.applied("Tom", id), null);
    assert.equal(P.report(null, id, "money_first").why, "sign_in");
    assert.equal(P.report("Zoe", id, "money_first").id, "LORPT-1");
    P.report("Zoe", id, "unfair");
    assert.deepEqual(sent, [{ ad: id, why: "money_first" }], "once for a person, and never who");
    assert.ok(P.home(id), "a report takes nothing down by itself");
    assert.equal(P.report("Zoe", "a99", "unfair").why, "gone");
});
