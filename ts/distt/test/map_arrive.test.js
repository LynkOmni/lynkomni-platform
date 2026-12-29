/** Arriving in every area of use (MAP; owner, 24 December 2026: "destination arrival and all such details in the different areas of use"). Invented samples, times worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveArrival } from "../src/maparrive.js";
import { MAP_REG } from "../src/map.generated.js";
import { mpArrive } from "../src/mapwork.js";
const DOOR = [-1_950_000, 30_060_000], T = Date.UTC(2026, 11, 24, 8) / 1000, north = (m) => [DOOR[0] + Math.round(m * 8.993), DOOR[1]], go = (a, t, m, v = 500) => a.fix({ t, at: north(m), acc_m: 5, speed_mms: v });
test("a parcel: soon, near, at the door, and delivered only on its code", () => {
    const a = new LiveArrival("delivery", { at: DOOR, name: "Grace", offset_min: 120, window: [T + 1_200, T + 3_600], known: { gate: "Blue gate", landmark: "Behind the church" } }, 120);
    a.expect(mpArrive(T, 1_800, []));
    let v = a.view(T);
    assert.deepEqual([v.stage, v.early, v.likely, v.late], ["on_way", T + 1_620, T + 1_800, T + 2_160], "90% and 120% of 30 minutes");
    assert.deepEqual([v.there, v.yours, v.days, v.missing, v.shows.gate], ["10:30", null, 0, ["door", "floor", "note", "contact"], "Blue gate"]);
    assert.deepEqual([a.toldNow(T + 899), a.toldNow(T + 900), a.toldNow(T + 901)], [[], ["receiver"], []], "told once, 15 minutes before");
    assert.equal(a.view(T + 900).stage, "soon");
    assert.equal(go(a, T + 1_500, 900, 9_000), "soon");
    assert.equal(a.seen(true), null, "too far to be shown");
    assert.equal(go(a, T + 1_600, 400, 9_000), "near");
    assert.ok(a.seen(true));
    assert.equal(a.seen(false), null);
    assert.equal(go(a, T + 1_700, 10, 8_000), "near", "driving past the door is not arriving");
    go(a, T + 1_710, 12);
    go(a, T + 1_715, 11);
    assert.equal(a.finish("handover", T + 1_716).ok, false);
    assert.equal(go(a, T + 1_720, 9), "arrived");
    v = a.view(T + 1_720);
    assert.deepEqual([v.at, v.there, v.late_s], [T + 1_710, "10:28", 0]);
    assert.deepEqual([a.finish("driver", T + 1_800), a.finish("handover", T + 1_800), a.finish("handover", T + 1_800, { kind: "photo", ref: "x" })], [{ ok: false, why: "who" }, { ok: false, why: "proof" }, { ok: false, why: "proof" }]);
    assert.ok(a.finish("handover", T + 1_800, { kind: "handover_code", ref: "K7Q2" }).ok);
    assert.equal(a.view(T + 1_801).stage, "done");
    assert.equal(a.seen(true), null, "nobody follows the van afterwards");
    assert.deepEqual(a.finish("handover", T + 1_900), { ok: false, why: "already" });
});
test("the time never makes an arrival, and leaving without handing over is seen", () => {
    const a = new LiveArrival("delivery", { at: DOOR, name: "x", offset_min: 0 }, 0);
    a.expect(mpArrive(T, 60, []));
    assert.equal(a.view(T + 9_999).stage, "soon");
    assert.deepEqual(a.finish("handover", T + 9_999, { kind: "handover_code", ref: "1" }), { ok: false, why: "not_there" });
    for (const i of [0, 5, 10])
        go(a, T + 100 + i, 5);
    for (const i of [0, 5, 10])
        go(a, T + 200 + i, 400, 9_000);
    assert.equal(a.view(T + 211).left, true);
    assert.deepEqual(a.finish("handover", T + 212, { kind: "handover_code", ref: "1" }), { ok: false, why: "left" });
    go(a, T + 300, 6);
    assert.equal(a.view(T + 300).left, false, "it came back");
});
test("another country: the clock there, yours beside it, and the day it falls on", () => {
    // 22:30 in London (UTC) + 8 h by air = 06:30 UTC = 09:30 in Nairobi, the next day; at home it is 06:30.
    const t = Date.UTC(2026, 11, 24, 22, 30) / 1000, a = new LiveArrival("travel", { at: DOOR, name: "Nairobi", offset_min: 180 }, 0);
    a.expect(mpArrive(t, 28_800, []));
    const v = a.view(t);
    assert.deepEqual([v.there, v.yours, v.days], ["09:30", "06:30", 1]);
    assert.deepEqual(v.missing, ["terminal", "gate", "counter_closes", "check_in_from"]);
    assert.deepEqual(a.toldNow(t + 18_000), ["person"], "three hours before");
});
test("open, closing soon, closed, and how long to wait", () => {
    const h = [{ day: 4, open: 480, close: 1_020 }], at = (s) => { const a = new LiveArrival("help", { at: DOOR, name: "Clinic", offset_min: 120, hours: h }, 120); a.expect(mpArrive(T, s, [])); return a; }; // Thursday 8:00 to 17:00; it is 10:00 there
    assert.deepEqual([at(600).view(T).open, at(23_700).view(T).open, at(28_800).view(T).open], ["open", "closes_soon", "closed"], "10:10, 16:35, 18:00");
    const late = at(28_800).view(T);
    assert.equal(late.wait_s, 6 * 86_400 + 14 * 3_600, "until next Thursday at 8:00");
    assert.equal(new LiveArrival("help", { at: DOOR, name: "x", offset_min: 0 }, 0).view(T).open, "unknown");
});
test("early waits, late is counted from what was promised and the use's own patience", () => {
    const a = new LiveArrival("field_visit", { at: DOOR, name: "x", offset_min: 0, window: [T + 3_600, T + 5_400] }, 0);
    a.expect(mpArrive(T, 1_800, []));
    assert.deepEqual([a.view(T).early_s, a.view(T).wait_s], [1_800, 1_800]);
    a.expect(mpArrive(T, 6_600, []));
    assert.equal(a.view(T).late_s, 600, "6,600 s against 5,400 and 600 of patience");
});
test("a ship, an aircraft and a school bus each arrive in their own way", () => {
    const s = new LiveArrival("ship", { at: DOOR, name: "Port", offset_min: 60, known: { berth: "4" } }, 0);
    s.expect(mpArrive(T, 86_400, []));
    assert.deepEqual([s.toldNow(T), s.toldNow(T + 64_800), s.toldNow(T + 64_801)], [["agent"], ["agent"], []], "a day before and six hours before");
    assert.equal(go(s, T + 100, 15_000, 5_000), "near");
    for (const i of [0, 60, 120])
        go(s, T + 9_000 + i, 300, 200);
    assert.equal(s.view(T + 9_200).stage, "arrived");
    assert.deepEqual(s.finish("crew", T + 9_300, { kind: "port_record", ref: "1" }), { ok: false, why: "who" });
    const b = new LiveArrival("school_bus", { at: DOOR, name: "Stop 4", offset_min: 0 }, 0);
    go(b, T, 10);
    assert.equal(b.seen(true), null, "guardians see stops, never the bus or a child");
});
test("every area of use says what arriving means", () => {
    for (const [id, r] of Object.entries(MAP_REG.arrivals.uses)) {
        assert.ok(r.near_m > r.door_m && r.door_m >= 25 && r.shows.length, id);
        const a = new LiveArrival(id, { at: DOOR, name: id, offset_min: 0 }, 0);
        for (const i of [0, 10, 20])
            go(a, T + i, 0, 0);
        assert.equal(a.view(T + 20).stage, "arrived", id);
        assert.ok(a.finish(r.done_by, T + 30, r.proof ? { kind: r.proof, ref: "1" } : null).ok, id);
    }
    assert.equal(Object.keys(MAP_REG.arrivals.uses).length, 21);
});
