/** Which layout is used where (ts/src/layoutlive.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveLayouts, llBlocks, llPublic, llSeats } from "../src/layoutlive.js";
import { LiveEvents } from "../src/eventlive.js";
import { LiveLine } from "../src/linelive.js";
import { plPut, plStart } from "../src/placekinds.js";
import { PlacePlan } from "../src/placeplan.js";
const W = (k, v) => `${k}${v ? ` ${Object.values(v).join(" ")}` : ""}`;
const made = (k, a = {}, yes = true) => { const P = new PlacePlan(() => 0, (n) => W("pp_table_n", { name: n })); assert.equal(plPut(P, k, plStart(k, a), "Mine", W), "ok"); if (yes)
    P.confirm("ama"); return P; };
const PEOPLE = [{ id: "ama", role: "owner" }, { id: "ben", role: "manager" }, { id: "eze", role: "cashier" }];
void test("a layout is used only after yes; a hall's may be changed until it is locked, a vehicle's is locked at once", () => {
    const L = new LiveLayouts(PEOPLE, () => 5), hall = made("cinema", { n: 60 });
    assert.equal(L.use("show", "h1", "Hall 1", made("cinema", {}, false), "ama").why, "not_confirmed");
    assert.equal(L.use("show", "h1", "Hall 1", hall, "eze").ok, true);
    assert.equal(L.of("show", "h1").set_by, null);
    assert.equal(L.use("show", "h1", "Hall 1", made("cinema", { n: 50 }), "ben").ok, true);
    assert.equal(L.of("show", "h1").plan.totals().places, 50);
    assert.equal(L.lock("show", "h1", "eze").why, "not_allowed");
    assert.equal(L.lock("show", "h1", "ama").ok, true);
    assert.equal(L.use("show", "h1", "Hall 1", hall, "ama").why, "locked");
    assert.equal(L.lock("show", "h1", "ama").why, "locked");
    assert.equal(L.use("line", "bus1", "RAB 204 C", made("bus", { n: 49 }), "ama").ok, true);
    assert.deepEqual(L.of("line", "bus1").set_by, { by: "user", who: "ama" });
    assert.equal(L.of("line", "bus1").plan.remove(["p1"]), "fixed");
    assert.equal(L.use("line", "bus1", "RAB 204 C", made("bus", { n: 30 }), "ama").why, "locked");
});
void test("only a real change to a vehicle opens it: a person who may, a reason, and nobody loses a seat unnoticed", () => {
    const L = new LiveLayouts(PEOPLE, () => 9);
    L.use("line", "b", "Bus", made("bus", { n: 49 }), "ama");
    const small = made("bus", { n: 13 }), last = llSeats(L.of("line", "b").plan).at(-1).no;
    assert.equal(last, "12-5"); // 49 less the five across the back is 44: eleven rows of four, and the back row is the twelfth
    assert.equal(L.change("line", "b", small, "New seats", "eze").why, "not_allowed");
    assert.equal(L.change("line", "b", small, "  ", "ama").why, "reason");
    const r = L.change("line", "b", small, "New seats", "ama", [last, "1-1"]);
    assert.equal(r.why, "sold");
    assert.deepEqual(r.gone, [last]);
    assert.equal(L.of("line", "b").plan.totals().places, 49);
    assert.equal(L.change("line", "b", small, "New seats", "ben", ["1-1"]).ok, true);
    assert.equal(L.of("line", "b").plan.totals().places, 13);
    assert.equal(L.of("line", "b").set_by.by, "user");
    assert.deepEqual(L.of("line", "b").log.map((x) => [x.by, x.why]), [["ama", ""], ["ben", "New seats"]]);
    assert.equal(L.allow("line", "b", "eze", "ben").why, "not_allowed");
    assert.equal(L.allow("line", "b", "eze", "ama").ok, true);
    assert.equal(L.change("line", "b", made("bus", { n: 20 }), "A ramp", "eze").ok, true);
});
void test("a provider's layout is shown as it arrives: never changed here, who lost a place is told, and none is made up", () => {
    const L = new LiveLayouts(PEOPLE, () => 0);
    assert.deepEqual(L.arrive("fly", "f1", "LK 1", "Sample Air", made("flight", { n: 40 })), []);
    const P = L.of("fly", "f1").plan, names = [...P.names().values()], first = names[0], last = names.at(-1);
    assert.equal(L.use("fly", "f1", "LK 1", made("bus"), "ama").why, "fixed");
    assert.equal(L.change("fly", "f1", made("bus"), "x", "ama").why, "fixed");
    assert.equal(L.allow("fly", "f1", "ama", "ama").why, "fixed");
    assert.equal(L.plan_for("fly", "f1", "n", 0, 9, made("bus"), "ama").why, "fixed");
    assert.deepEqual(L.arrive("fly", "f1", "LK 1", "Sample Air", made("flight", { n: 30 }), [first, last]), [last]);
    assert.equal(L.withdraw("fly", "f1"), true);
    assert.equal(L.of("fly", "f1"), null);
    assert.equal(L.withdraw("fly", "f1"), false);
});
void test("one hall, another layout for each evening, ready in time", () => {
    const L = new LiveLayouts(PEOPLE, () => 0), h = 3600;
    L.use("show", "h", "Hall", made("conference"), "ama");
    assert.equal(L.plan_for("show", "h", "Concert", 18 * h, 22 * h, made("concert"), "ben").ok, true); // ready from 17:00
    assert.equal(L.plan_for("show", "h", "Talk", 15 * h, 17 * h + 60, made("conference"), "ama").why, "busy");
    assert.equal(L.plan_for("show", "h", "Talk", 15 * h, 17 * h, made("conference"), "ama").ok, true);
    assert.equal(L.plan_for("show", "h", "Late", 22 * h + 1800, 23 * h, made("cinema"), "ama").why, "busy");
    assert.equal(L.plan_for("show", "h", "Late", 22 * h + 1800, 23 * h, made("cinema"), "ama", 30).ok, true);
    assert.equal(L.plan_for("show", "h", "No", 5, 5, made("cinema"), "ama").why, "busy");
    assert.deepEqual([L.at("show", "h", 13 * h).name, L.at("show", "h", 13 * h).next], ["Hall", { name: "Talk", begin: 14 * h }]);
    assert.equal(L.at("show", "h", 14 * h).name, "Talk");
    assert.equal(L.at("show", "h", 17 * h).name, "Concert");
    assert.equal(L.at("show", "h", 23 * h).name, "Hall");
    assert.equal(L.at("show", "x", 0), null);
});
void test("a hall hired out: the organiser changes only what its owner allows, and never a door", () => {
    const L = new LiveLayouts(PEOPLE, () => 0);
    L.use("space", "h", "Hall", made("wedding", { n: 80 }), "ama");
    const T = new Set(["tables"]), P = L.hire("space", "h"), table = P.parts.find((p) => p.kind === "table").id, door = P.parts.find((p) => p.what === "door").id;
    assert.equal(P.ok, false);
    assert.equal(L.hired("space", "h", P, new Set()).ok, true);
    P.move([table], 200, 0);
    assert.equal(L.hired("space", "h", P, new Set()).why, "only");
    assert.equal(L.hired("space", "h", P, T).ok, true);
    P.price(table, 500);
    assert.equal(L.hired("space", "h", P, T).why, "only");
    assert.equal(L.hired("space", "h", P, new Set(["tables", "price"])).ok, true);
    P.remove([door]);
    assert.equal(L.hired("space", "h", P, new Set(["tables", "price", "things", "rows"])).why, "only");
    assert.equal(L.hire("space", "x"), null);
});
void test("two sections with an A1: each place has a name of its own", () => {
    const P = new PlacePlan(), a = P.add("rows", 0, 0, { seats: [2] }), b = P.add("rows", 0, 300, { seats: [3] });
    P.rename(a, "Stalls");
    P.rename(b, "Balcony");
    assert.deepEqual([...P.names().values()], ["Stalls A1", "Stalls A2", "Balcony A1", "Balcony A2", "Balcony A3"]);
});
void test("what everybody sees of a private party's layout holds no guest", () => {
    const P = made("wedding", { n: 40 });
    P.invite([{ name: "Ada Eze", group: "Family", need: "" }]);
    P.place_all();
    const Q = llPublic(P);
    assert.equal(Q.guests.length, 0);
    assert.ok(!Q.book.includes("Ada"));
    assert.equal(Q.totals().places, 40);
    assert.equal(P.guests.length, 1);
});
void test("a layout sold as an event: every seat once, at its price, by the same name, and closed ones never", () => {
    const P = new PlacePlan(), a = P.add("rows", 0, 0, { seats: [6, 6] }), t = P.add("table", 0, 400, { chairs: 4, name: "T1" }), s = P.add("area", 0, 700, { room: 50 });
    P.rename(a, "Front");
    P.price(a, 1000);
    P.zone(t, "Tables");
    P.price(t, 3000);
    P.rename(s, "Standing");
    P.price(s, 500);
    P.part(s).chairs = 2;
    P.mark([`${a}:0-2`], "closed");
    P.mark([`${a}:0-6`], "wheelchair");
    P.mark([`${a}:1-1`], "gone");
    P.mark([`${a}:1-5`, `${a}:1-6`], "sofa");
    P.confirm("ama");
    const l = llBlocks(P);
    assert.deepEqual(l.map((b) => [b.id, b.kind, b.level, b.price, b.room]), [["Tables", "seat", 1, 3000, 0], ["Front", "seat", 2, 1500, 0], ["Front 2", "seat", 3, 1000, 0], ["Front 3", "chair", 3, 1000, 0], ["Standing", "stand", 4, 500, 48], ["Standing 2", "chair", 4, 500, 0]]); // the sofas cost half as much again
    const E = new LiveEvents(() => 0, { code: () => "c", digest: (x) => x });
    E.add({ id: "e", at: 9e9, limit: 60, sections: l.map((b) => ({ id: b.id, level: b.level, kind: b.kind, side: "any", rows: b.rows, room: b.room, phases: [{ n: 0, price: b.price }] })) });
    assert.deepEqual(E.left("e"), { places: 4 + 2 + 7 + 48, chairs: 3 }); // front: twelve, less one closed, one gone, one for a wheelchair and two sofas is seven
    assert.equal(E.hold("e", "Front 2", "x", { seats: ["A2"], key: "1" }).why, "taken");
    assert.equal(E.hold("e", "Front 2", "x", { seats: ["A3"], key: "2" }).total, 1000);
    assert.deepEqual(E.together("e", "Front 2", 2), ["A4", "A5"]);
    assert.equal(E.hold("e", "Front 3", "x", { seats: ["A6"], key: "3", needs_chair: true }).ok, true);
    assert.equal(E.hold("e", "Tables", "x", { seats: ["T1-4"], key: "4" }).ok, true);
    assert.equal(E.hold("e", "Standing 2", "x", { seats: ["Standing 1"], key: "5", needs_chair: true }).ok, true);
    assert.deepEqual(E.together("e", "Front 2", 4), null);
    const all = new Set(P.names().values());
    for (const b of l)
        for (const r of b.rows)
            for (let i = 1; i <= r.seats; i++)
                if (!r.not.includes(i) && b.name !== "Standing")
                    assert.ok(all.has(`${r.id}${i}`), `${r.id}${i}`);
});
void test("another layout for an event on sale: a place stays its owner's by its name, and nobody loses one unnoticed", () => {
    const rows = (n, seats) => { const P = new PlacePlan(), id = P.add("rows", 0, 0, { seats: Array(n).fill(seats) }); P.rename(id, "Hall"); P.price(id, 700); const s = P.add("area", 0, 800, { room: seats }); P.rename(s, "Floor"); P.price(s, 300); P.confirm("ama"); return P; }, secs = (P) => llBlocks(P).map((b) => ({ id: b.id, level: b.level, kind: b.kind, side: "any", rows: b.rows, room: b.room, phases: [{ n: 0, price: b.price }] }));
    const E = new LiveEvents(() => 0, { code: () => "c", digest: (x) => x });
    E.add({ id: "e", at: 9e9, limit: 9, sections: secs(rows(3, 8)) });
    E.hold("e", "Hall", "x", { seats: ["C8"], key: "1" });
    E.paid("1", 700);
    E.hold("e", "Floor", "y", { n: 2, key: "2" });
    E.paid("2", 600);
    assert.deepEqual(E.left("e"), { places: 24 + 8 - 3, chairs: 0 });
    const r = E.relay("e", secs(rows(2, 8)));
    assert.equal(r.why, "lose");
    assert.equal(E.tickets.get(r.lose[0]).seat, "C8");
    assert.equal(E.left("e").places, 29);
    assert.equal(E.relay("e", secs(rows(3, 1))).lose.length, 2);
    assert.equal(E.relay("x", []).why, "no_event"); // only one may stand now, and C8 is gone
    assert.equal(E.relay("e", secs(rows(4, 10))).ok, true);
    assert.equal(E.left("e").places, 40 + 10 - 3);
    assert.equal(E.hold("e", "Hall", "z", { seats: ["C8"], key: "3" }).why, "taken");
    assert.equal(E.back(["t1"]), 700);
    assert.equal(E.hold("e", "Hall", "z", { seats: ["C8"], key: "4" }).ok, true);
});
void test("other seats in a vehicle on a line: a reason, and nobody on a coming trip loses their seat", () => {
    const L = new LiveLine([{ id: "o", role: "owner" }, { id: "d", role: "desk" }], () => 0, { code: () => "c", digest: (x) => x }), seat = (no) => ({ no, kind: "normal", add: 0 }), v = L.addVehicle({ name: "Bus", owner: "o", seats: ["1", "2", "3"].map(seat), lift: false, hold_kg: 1 }, "o").id;
    assert.equal(L.refit(v, [seat("1")], false, "x", "d").why, "not_allowed");
    assert.equal(L.refit(v, [seat("1")], false, "", "o").why, "reason");
    assert.equal(L.refit(v, [seat("1"), seat("1")], false, "x", "o").why, "seats");
    assert.equal(L.refit(v, [{ no: "1", kind: "wheelchair", add: 0 }], false, "x", "o").why, "no_lift");
    assert.equal(L.refit("no", [seat("1")], false, "x", "o").why, "no_route");
    assert.equal(L.refit(v, [seat("1")], false, "Seats out", "o").ok, true);
    assert.equal(L.vehicles.get(v).seats.length, 1);
});
