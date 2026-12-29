/** Home visits (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { LiveHomes } from "../src/medhomes.js";
const D = 1440, T0 = Date.UTC(2026, 11, 1) / 60_000; // 1 December 2026
const TEAM = [{ id: "ada", role: "community" }, { id: "ben", role: "community" }, { id: "nia", role: "nurse" }, { id: "pia", role: "pharmacist" }, { id: "rex", role: "reception" }];
const LIST = { day: T0, of: { Measles: ["egg"] }, clash: [], two_people: [] };
const RULE = { signs: [{ id: "wake", who: "all" }, { id: "feed", who: "child" }, { id: "bleed", who: "pregnant" }], child_days: 1826, visit_days: 30, retry: 600, look_again: D, back_after: 2 * D, vaccines: [{ vaccine: "Measles", dose: 1, day: 270 }, { vaccine: "Measles", dose: 2, day: 450 }], gap_days: 28 };
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const area = (dev = "a", c = { t: T0 }) => { const M = new LiveMed(dev, TEAM, () => c.t, { list: LIST }), H = new LiveHomes(M, RULE); const home = (by = "ada") => { c.t++; return ok(H.addHome(by, "Blue door")).home; }, person = (h, born = "1990") => ok(H.addPerson("ada", h, "v", born)).p; return { c, M, H, home, person }; };
const FINE = { wake: false, feed: false, bleed: false };
test("a home is found by words, belongs to one worker, and every sign is asked of the right people", () => {
    const { H, home, person } = area();
    assert.equal(why(H.addHome("rex", "x")), "role");
    assert.equal(why(H.addHome("ada", " ")), "reason");
    const h = home(), mum = person(h), kid = person(h, "2024-12-02"); // the child is just under 2 years, 729 days
    assert.deepEqual(H.signsFor(mum).map((s) => s.id), ["wake"]);
    assert.deepEqual(H.signsFor(kid).map((s) => s.id), ["wake", "feed"]);
    ok(H.setPregnant("ada", mum, true));
    assert.deepEqual(H.signsFor(mum).map((s) => s.id), ["wake", "bleed"]);
    assert.equal(why(H.check("ada", kid, { wake: false })), "ask_all");
    assert.deepEqual(ok(H.check("ada", kid, FINE)).danger, []);
    assert.equal(why(H.finish("ada", h, "seen")), "not_finished");
    ok(H.away("ada", mum));
    assert.equal(why(H.finish("ben", h, "seen")), "not_yours");
    ok(H.finish("ada", h, "seen"));
    assert.equal(H.state(kid), "to_check", "the next visit starts new");
});
test("a birth day may be only a year, never in the future or impossible", () => { const { H, home } = area(), h = home(); for (const b of ["", "24", "2024-02-30", "2027", "2026-12-02"])
    assert.equal(why(H.addPerson("ada", h, "v", b)), "born", b); const p = ok(H.addPerson("ada", h, "v", "2025")).p; assert.deepEqual(H.vaccines(p), [], "a year alone makes no vaccine date"); });
test("danger needs a clinic or a written no before the visit can end", () => {
    const { H, home, person } = area(), h = home(), p = person(h);
    assert.deepEqual(ok(H.check("ada", p, { wake: true })).danger, ["wake"]);
    assert.deepEqual(H.finish("ada", h, "seen"), { ok: false, why: "not_finished", left: [p] });
    assert.equal(why(H.finish("ada", h, "nobody")), "not_finished");
    assert.equal(why(H.away("ada", p)), "danger_first");
    assert.equal(why(H.saidNo("ada", p, "")), "reason");
    const r = ok(H.send("ada", p, "clinic"));
    assert.match(r.number, /^R-A-\d+$/);
    assert.equal(H.state(p), "sent");
    assert.equal(why(H.send("ada", p, "clinic")), "unknown", "once");
    ok(H.finish("ada", h, "seen"));
});
test("somebody sent to the clinic who never arrives comes back on the list", () => {
    const { c, H, home, person } = area(), h = home(), p = person(h);
    ok(H.check("ada", p, { wake: true }));
    ok(H.send("ada", p, "clinic"));
    ok(H.finish("ada", h, "seen"));
    c.t += 2 * D;
    assert.equal(H.today("ada").length, 0);
    c.t += 1;
    assert.deepEqual(H.today("ada")[0].why, ["not_arrived"]); // two days, then one minute more
    assert.equal(why(H.arrived("ada", H.onTheWay()[0].id)), "role", "the clinic says it");
    ok(H.arrived("nia", H.onTheWay()[0].id));
    assert.equal(H.today("ada").length, 0);
    assert.equal(H.onTheWay().length, 0);
});
test("somebody who said no is looked at again the next day", () => { const { c, H, home, person } = area(), h = home(), p = person(h); ok(H.check("ada", p, { wake: true })); ok(H.saidNo("ada", p, "No money for the bus")); ok(H.finish("ada", h, "seen")); c.t += D - 1; assert.equal(H.today("ada").length, 0); c.t += 1; assert.deepEqual(H.today("ada")[0].why, ["danger"]); ok(H.check("ada", p, FINE)); assert.equal(H.today("ada").length, 0); });
test("the day's list: danger, then not arrived, then who has waited longest", () => {
    const { c, H, home, person } = area(), a = home(), b = home(), d = home(), pa = person(a), pb = person(b), pd = person(d);
    void pa; // a, b and d were added one minute apart
    assert.deepEqual(H.today("ada").map((x) => x.home.home), [a, b, d]);
    ok(H.check("ada", pd, { wake: true }));
    assert.deepEqual(H.today("ada").map((x) => x.home.home), [d, a, b]);
    ok(H.check("ada", pb, FINE));
    ok(H.finish("ada", b, "seen"));
    assert.deepEqual(H.today("ada").map((x) => x.home.home), [d, a]);
    ok(H.finish("ada", a, "nobody"));
    assert.equal(H.today("ada").length, 1);
    c.t += 600;
    assert.deepEqual(H.today("ada").map((x) => x.why), [["danger"], ["never"]].map((w, i) => (i ? w : [...w, "never"])), "nobody home is tried again after 600 minutes");
    const at = c.t;
    c.t = at + 30 * D;
    assert.ok(H.today("ada").some((x) => x.home.home === b && x.why.includes("visit")));
    ok(H.finish("ada", a, "moved"));
    assert.equal(H.today("ada").some((x) => x.home.home === a), false);
    assert.equal(why(H.finish("ada", a, "seen")), "unknown");
});
test("vaccines: due by the day of birth, from the box, never before the check, in danger, twice or too close", () => {
    const { c, M, H, home, person } = area(), h = home(), k = person(h, "2025-09-06"); // 6 September 2025 + 270 days = 3 June 2026; + 450 days = 30 November 2026
    assert.deepEqual(H.vaccines(k).map((v) => new Date(v.due * 60_000).toISOString().slice(0, 10)), ["2026-06-03", "2026-11-30"]);
    assert.equal(H.dueVaccines(k).length, 1, "one of each kind at a time");
    assert.equal(why(H.vaccinate("ada", k, "Measles")), "check_first");
    ok(H.check("ada", k, FINE));
    assert.equal(why(H.vaccinate("ada", k, "Measles")), "not_enough");
    ok(M.receive("pia", "Measles", "V-1", 5, T0 + 90 * D));
    assert.equal(why(H.vaccinate("rex", k, "Measles")), "role");
    ok(H.vaccinate("ada", k, "Measles"));
    assert.equal(M.stock()[0].left, 4);
    assert.equal(why(H.vaccinate("ada", k, "Measles")), "too_soon");
    ok(H.finish("ada", h, "seen"));
    assert.equal(H.today("ada").length, 0);
    c.t += 28 * D;
    ok(H.check("ada", k, FINE));
    ok(H.vaccinate("ada", k, "Measles"));
    assert.equal(why(H.vaccinate("ada", k, "Measles")), "not_due");
    const q = person(h, "2025-09-06");
    ok(H.check("ada", q, { ...FINE, wake: true }));
    assert.equal(why(H.vaccinate("ada", q, "Measles")), "danger_first");
    const z = person(h, "2025-09-06");
    ok(M.allergy("ada", z, "egg"));
    ok(H.check("ada", z, FINE));
    assert.equal(why(H.vaccinate("ada", z, "Measles")), "warning");
    const y = person(h, "2025-09-06");
    ok(H.check("ada", y, FINE));
    assert.equal(ok(H.tooWarm("ada")).held, 1);
    assert.equal(why(H.vaccinate("ada", y, "Measles")), "not_enough");
});
test("a likely double is shown and never joined", () => { const { M, H, home } = area(), h = home(), p = ok(H.addPerson("ada", h, "v1", "1990-02-03")).p, N = { [p]: "Aïcha Musa" }; assert.deepEqual(H.alike("musa  aicha", "1990", N), [p]); assert.deepEqual(H.alike("Musa Aicha", "1991", N), []); assert.deepEqual(H.alike("", "1990", N), []); assert.equal(M.patients().length, 1); });
test("two phones a week without a link join into one record, once", () => {
    const c = { t: T0 }, a = area("a", c), b = area("b", c), h = a.home(), p = a.person(h);
    const g = ok(b.H.addHome("ben", "Green gate")).home;
    ok(b.H.addPerson("ada", g, "w", "1980"));
    c.t += 7 * D;
    ok(a.H.check("ada", p, { wake: true }));
    ok(a.H.send("ada", p, "clinic"));
    ok(a.H.finish("ada", h, "seen"));
    ok(b.H.finish("ben", g, "nobody"));
    const n = a.M.log.size, m = b.M.log.size;
    assert.deepEqual(a.M.join(b.M.log.all()), { added: m, same: 0 });
    assert.deepEqual(b.M.join(a.M.log.all()), { added: n, same: m });
    assert.deepEqual(a.M.join(b.M.log.all()).added, 0);
    assert.deepEqual(a.H.homes(), b.H.homes());
    assert.equal(b.H.onTheWay().length, 1);
    assert.equal(a.H.homes().length, 2);
});
test("a home that changes worker takes its open work along, and the lead sees numbers", () => {
    const { H, home, person } = area(), h = home(), p = person(h);
    home();
    ok(H.check("ada", p, { wake: true }));
    assert.equal(why(H.assign("ada", h, "ben")), "role");
    assert.equal(why(H.assign("nia", h, "nia")), "role");
    ok(H.assign("nia", h, "ben"));
    assert.deepEqual(H.today("ben")[0].why, ["danger", "never"]);
    assert.equal(H.today("ada").length, 1);
    ok(H.send("ben", p, "clinic"));
    ok(H.finish("ben", h, "seen"));
    assert.deepEqual(H.team(T0), [{ worker: "ada", homes: 1, visits: 0, danger: 0 }, { worker: "ben", homes: 1, visits: 1, danger: 0 }]);
});
