import test from "node:test";
import assert from "node:assert/strict";
import { LiveMapWall, mwTogether, mwPlaceHtml, mwUnitsHtml } from "../src/mapwall.js";
import { MAP_WALL } from "../src/mapwall.generated.js";
const now = 1_800_000_000_000, MIN = 60_000, car = (id, o = {}) => ({ id, subject: "asset", kind: "vehicle", name: `V${id}`, at: [-1_284_100, 36_821_900], at_ms: now, moving: true, ...o });
const L = { t: (k, v) => (v ? `${k}(${Object.values(v).join()})` : k), icon: () => "", clock: (m) => `@${(now - m) / MIN}`, far: (m) => `${m} m`, digits: String, place: "Hall", now, online: true, footer: "" };
const wall = () => { const w = new LiveMapWall(); assert.ok(w.setPrivate(true, "owner")); return w; };
test("nothing shows until an owner or a manager says that no customer sees the screen, and all goes when that is taken back", () => {
    const w = new LiveMapWall();
    assert.ok(!w.take(car("1"), now));
    assert.ok(!w.setPrivate(true, "cashier"));
    assert.equal(w.view(now).all.length, 0);
    assert.match(mwUnitsHtml(w, L), /mw_rule/);
    assert.ok(w.setPrivate(true, "manager"));
    assert.ok(w.take(car("1"), now));
    w.setPrivate(false, "owner");
    assert.equal(w.view(now).all.length, 0);
    w.setPrivate(true, "owner");
    assert.equal(w.view(now).all.length, 0);
});
test("only the organisation's own vehicles: never a worker, a person or a child, a phone number or a made-up place", () => {
    const w = wall();
    for (const x of [{ subject: "worker" }, { subject: "person" }, { subject: "child" }, { kind: "person" }, { name: "0788 123 456" }, { name: "a@b.co" }, { name: " " }, { at: [91_000_000, 0] }, { at: [1.5, 2] }, { at_ms: now + 10 * MIN }])
        assert.ok(!w.take(car("1", x), now), JSON.stringify(x));
});
test("states by hand: help first, on the way, parked since, no report since; then gone after 12 hours, help stays", () => {
    const w = wall();
    w.take(car("1", { at_ms: now - 6 * MIN }), now);
    w.take(car("2", { moving: false, since: now - 42 * MIN }), now);
    w.take(car("3"), now);
    w.take(car("4", { help: true, at_ms: now - 60 * MIN }), now);
    assert.deepEqual(w.view(now).all.map((r) => [r.name, r.state, (now - r.since) / MIN]), [["V4", "help", 60], ["V3", "moving", 0], ["V2", "parked", 42], ["V1", "silent", 6]]);
    const h = mwUnitsHtml(w, L);
    assert.match(h, /mw_help\(V4\)/);
    assert.match(h, /data-level="warning"/);
    assert.match(h, /mw_parked\(@42\)/);
    assert.match(h, /mw_silent\(@6\)/);
    assert.deepEqual(w.view(now + 13 * 3_600_000).all.map((r) => r.name), ["V4"]);
});
test("an older word never replaces a newer one, and a stale 5 minutes is the edge", () => {
    const w = wall();
    w.take(car("1", { moving: false }), now);
    assert.ok(!w.take(car("1", { at_ms: now - 1 }), now));
    assert.equal(w.view(now + 5 * MIN).all[0].state, "parked");
    assert.equal(w.view(now + 5 * MIN + 1).all[0].state, "silent");
});
test("pages: 14 vehicles, one needing help: 13 others, 3 a page, 5 pages, and help on each", () => {
    const w = wall();
    for (let i = 1; i <= 14; i++)
        w.take(car(String(i), { help: i === 9 }), now);
    const seen = new Set();
    for (let p = 0; p < 5; p++) {
        const v = w.view(now + p * MAP_WALL.vehicles.page_seconds * 1000);
        assert.equal(v.pages, 5);
        assert.equal(v.rows[0].name, "V9");
        v.rows.forEach((r) => seen.add(r.name));
    }
    assert.equal(seen.size, 14);
    assert.deepEqual(w.view(now).all.slice(0, 4).map((r) => r.name), ["V9", "V1", "V2", "V3"]);
});
test("the map of the place: nearest first, straight-line distances by hand, eight at most, and never a vehicle on it", () => {
    const w = wall();
    w.here = [0, 0];
    w.take(car("1"), now);
    w.place({ id: "b", name: "Clinic", at: [0, 2_000] });
    w.place({ id: "a", name: "Gate", at: [1_000, 0] });
    assert.deepEqual(w.places().map((p) => [p.n, p.name, p.m]), [[1, "Gate", 111], [2, "Clinic", 223]]); // a thousandth of a degree is about 111 m at the equator
    const h = mwPlaceHtml(w, L);
    assert.match(h, /mw_here/);
    assert.match(h, /mw_away\(111 m\)/);
    assert.ok(!h.includes("V1"));
    for (let i = 0; i < 9; i++)
        w.place({ id: `x${i}`, name: "Hall", at: [i, 0] });
    assert.equal(w.places().length, 8);
});
test("marks that would touch stand together, and help stays in front", () => {
    const at = (n, x, y, state = "moving") => ({ n, x, y, state });
    assert.deepEqual(mwTogether([at(2, 110, 100), at(1, 100, 100, "help"), at(3, 152, 100), at(4, 100, 133), at(5, 100, 134)]).map((m) => [m.n, m.more, m.state]), [[1, 2, "help"], [3, 0, "moving"], [5, 0, "moving"]]);
});
