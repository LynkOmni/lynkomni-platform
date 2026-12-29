/** LynkTrace's yard: doors, times, who is next and who waits; every figure worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveTrace } from "../src/tracelive.js";
import { LiveYard } from "../src/traceyard.js";
const DAY = Date.UTC(2026, 10, 23) / 1000; // a Monday
const at = (h, m = 0) => DAY + h * 3_600 + m * 60;
const door = (x = {}) => ({ name: "Door 1", loads: ["general"], from: 480, to: 720, days: [1, 2, 3, 4, 5], gap: 15, base: 10, each: 2, ...x });
const make = () => { const c = { t: at(6) }, L = new LiveTrace([{ id: "own", role: "owner" }, { id: "dis", role: "dispatcher" }, { id: "hub", role: "hub" }, { id: "RoadCo", role: "carrier" }, { id: "FastCo", role: "carrier" }], () => c.t), Y = new LiveYard(L); return { c, L, Y }; };
const visit = (ref, d, from, x = {}) => ({ ref, way: "in", load: "general", pallets: 10, carrier: "RoadCo", door: d, from, ...x });
test("doors keep their hours, their loads and time between two trucks", () => {
    const { Y } = make();
    assert.equal(Y.addDoor("dis", door()).why, "not_allowed");
    const d = Y.addDoor("own", door()).id;
    assert.equal(Y.addDoor("own", door()).why, "name");
    assert.equal(Y.addDoor("own", door({ name: "X", loads: [] })).why, "load");
    assert.equal(Y.addDoor("own", door({ name: "X", to: 470 })).why, "hours");
    assert.equal(Y.minutes(Y.door(d), 10), 30);
    assert.equal(Y.minutes(Y.door(d), 11), 45, "32 minutes is 45");
    assert.equal(Y.free(DAY, "general", 10).length, 15, "08:00 to 11:30, every quarter");
    assert.equal(Y.free(DAY, "cold", 10).length, 0);
    assert.equal(Y.free(DAY - 86_400, "general", 10).length, 0);
    assert.equal(Y.free(DAY + 5 * 86_400, "general", 10).length, 0, "closed on Saturday");
    const v = Y.book("dis", visit("A", d, at(9))).id;
    assert.equal(Y.get(v).to, at(9, 30));
    assert.deepEqual(Y.free(DAY, "general", 10).map((x) => (x.from - DAY) / 60), [480, 495, 585, 600, 615, 630, 645, 660, 675, 690], "until 08:15 and again from 09:45");
    assert.equal(Y.book("dis", visit("B", d, at(9, 30))).why, "taken");
    assert.equal(Y.book("dis", visit("A", d, at(10))).why, "already_there");
    assert.equal(Y.book("dis", visit("C", d, at(11, 45))).why, "hours");
    assert.equal(Y.book("dis", visit("C", d, at(5))).why, "times");
    assert.equal(Y.book("dis", visit("C", d, at(10), { load: "cold" })).why, "load");
});
test("a carrier books and moves only its own visits, three times at most, and never sees who else comes", () => {
    const { Y } = make(), d = Y.addDoor("own", door()).id;
    assert.equal(Y.book("FastCo", visit("A", d, at(9))).why, "not_allowed");
    const v = Y.book("RoadCo", visit("A", d, at(9))).id;
    assert.deepEqual(Object.keys(Y.free(DAY, "general", 1)[0]).sort(), ["door", "from", "to"]);
    assert.deepEqual(Y.list("FastCo"), []);
    assert.equal(Y.list("RoadCo").length, 1);
    assert.equal(Y.move("FastCo", v, d, at(10)).why, "not_allowed");
    for (const m of [0, 15, 30])
        assert.ok(Y.move("RoadCo", v, d, at(10, m)).ok);
    assert.equal(Y.move("RoadCo", v, d, at(11)).why, "moves");
    assert.ok(Y.move("dis", v, d, at(11)).ok);
    assert.equal(Y.arrive("RoadCo", v).why, "not_allowed");
    assert.ok(Y.cancel("RoadCo", v).ok);
    assert.equal(Y.free(DAY, "general", 10).length, 15);
});
test("a late truck loses its time but never its place in the yard, and passing somebody by needs a reason", () => {
    const { c, Y } = make(), d = Y.addDoor("own", door()).id, a = Y.book("dis", visit("A", d, at(8))).id, b = Y.book("dis", visit("B", d, at(9), { carrier: "FastCo" })).id;
    c.t = at(8, 30);
    assert.deepEqual(Y.tick(), []);
    c.t++;
    assert.deepEqual(Y.tick(), [a]);
    c.t = at(8, 40);
    assert.ok(Y.arrive("hub", a).late);
    assert.equal(Y.next(d), null, "30 minutes and the gap do not fit before 09:00");
    c.t = at(8, 50);
    assert.equal(Y.arrive("hub", b).late, false);
    assert.deepEqual(Y.next(d), { visit: b, why: "early" });
    assert.equal(Y.dock("hub", a, d).why, "reason");
    assert.ok(Y.dock("hub", b, d).ok);
    assert.equal(Y.waited(Y.get(b)), 0, "it came early");
    assert.equal(Y.dock("hub", a, d, "Now").why, "taken");
    c.t = at(9, 10);
    Y.finish("hub", b);
    assert.equal(Y.next(d), null, "the door is free only once it left");
    Y.leave("hub", b);
    c.t = at(9, 15);
    assert.deepEqual(Y.next(d), { visit: a, why: "fits" });
    assert.ok(Y.dock("hub", a, d).ok);
    assert.equal(Y.waited(Y.get(a)), 35 * 60, "08:40 to 09:15");
});
test("cold goods come first and raise an alert after half an hour; trailers stand one to a spot", () => {
    const { c, Y } = make(), d = Y.addDoor("own", door({ loads: ["general", "cold"] })).id;
    c.t = at(8, 5);
    const w = (ref, load) => Y.walkIn("hub", { ref, way: "in", load, pallets: 10, carrier: "RoadCo" }).id, a = w("A", "general");
    c.t = at(8, 10);
    const k = w("K", "cold");
    assert.equal(Y.next(d).visit, k);
    assert.equal(Y.walkIn("hub", { ref: "H", way: "in", load: "heavy", pallets: 1, carrier: "X" }).why, "load");
    const s = Y.addSpot("own", "P1").id, z = Y.addSpot("own", "P2").id;
    assert.ok(Y.park("hub", a, s).ok);
    assert.equal(Y.park("hub", k, s).why, "taken");
    assert.ok(Y.park("hub", a, z).ok);
    assert.ok(Y.park("hub", k, s).ok);
    c.t = at(8, 39);
    assert.deepEqual(Y.coldWaits(), []);
    c.t = at(8, 40);
    assert.deepEqual(Y.coldWaits(), [k]);
    Y.dock("hub", k, d);
    assert.equal(Y.spots[0].visit, null);
    assert.deepEqual(Y.coldWaits(), []);
});
test("a shut door moves nobody by itself", () => {
    const { Y } = make(), d = Y.addDoor("own", door({ to: 1_200 })).id, v = Y.book("dis", visit("A", d, at(13))).id;
    assert.equal(Y.shut("dis", d, at(13), at(14), "").why, "reason");
    assert.deepEqual(Y.shut("dis", d, at(13), at(14), "The ramp is broken").hit, [v]);
    assert.equal(Y.get(v).from, at(13));
    assert.ok(Y.move("dis", v, d, at(14)).ok);
    assert.deepEqual(Y.hit(), []);
});
test("carriers are compared from five visits: in time, time on the ground and waiting past two hours", () => {
    const { c, Y } = make(), d = Y.addDoor("own", door({ gap: 0, base: 15, each: 0, from: 360, to: 1_200 })).id, v = Array.from({ length: 5 }, (_, i) => Y.book("dis", visit(`V${i}`, d, at(7 + i * 2))).id);
    // three come on time and leave after 10 minutes, one waits 2 h 1 min, the last comes 31 minutes late
    for (let i = 0; i < 5; i++) {
        assert.deepEqual(Y.carriers("dis"), []);
        c.t = at(7 + i * 2) + (i === 4 ? 1_860 : 0);
        Y.arrive("hub", v[i]);
        if (i === 3)
            c.t += 7_260;
        assert.ok(Y.dock("hub", v[i], d).ok, String(i));
        assert.equal(Y.over(Y.get(v[i])), i === 3 ? 60 : 0);
        c.t += 600;
        Y.leave("hub", v[i]);
    }
    assert.deepEqual(Y.carriers("dis"), [{ carrier: "RoadCo", visits: 5, on_time_bp: 8_000, ground_s: 600, over: 1 }]);
    assert.equal(Y.carriers("RoadCo"), null);
});
