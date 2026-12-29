/** The place plan (ts/src/placeplan.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { PL_KINDS, plKind, plPut, plStart, plTidy } from "../src/placekinds.js";
import { PlacePlan, ppBox, ppLetter, ppOver } from "../src/placeplan.js";
const W = (k, v) => `${k}${v ? ` ${Object.values(v).join(" ")}` : ""}`;
const made = (k, a = {}) => { const P = new PlacePlan(() => 0, (n) => W("pp_table_n", { name: n })); assert.equal(plPut(P, k, plStart(k, a), "Mine", W), "ok"); return P; };
void test("all 50 templates and every kind from 1 to 2,000 places: exactly as many as asked, and nothing wrong", () => {
    let n = 0;
    for (const k of PL_KINDS)
        for (const t of plKind(k).templates) {
            const P = made(k, t.answers);
            n++;
            assert.equal(P.totals().places, t.answers["n"], `${k} ${t.id}`);
            assert.deepEqual(P.checks().map((c) => [c.why, c.parts.map((i) => P.title(P.part(i)))]), [], `${k} ${t.id}`);
            const w = P.answers["wc"];
            if (typeof w === "number")
                assert.equal(P.totals().wheelchair, w, `${k} ${t.id} wheelchair`);
        }
    assert.equal(n, 50);
    for (const k of PL_KINDS)
        if (k !== "empty")
            for (const m of [1, 7, 36, 53, 200, 1999]) {
                const P = made(k, { n: m }), least = Math.max(m, plKind(k).least);
                assert.equal(P.totals().places, least, `${k} ${m}`);
                assert.deepEqual(P.checks().filter((c) => c.why !== "no_table").map((c) => [c.why, c.parts.map((i) => P.title(P.part(i)))]), [], `${k} ${m}`);
                assert.equal(new Set(P.places().map((x) => x.id)).size, P.places().length);
            }
});
void test("the approved measurements: seats 34 apart, rows 38, a walkway 30, tables that grow with their chairs", () => {
    const P = new PlacePlan(), r = P.add("rows", 0, 0, { seats: [2, 2] }), l = P.places();
    assert.deepEqual(l.map((x) => [x.x, x.y]), [[-17, -19], [17, -19], [-17, 19], [17, 19]]);
    const b = ppBox(P.part(r));
    assert.deepEqual([b.x0, b.y0, b.x1, b.y1], [-63, -61, 63, 39]); // 17 and 46 for the row's name; 19 and 42 above for the section's; 19 and 20 below
    const t = P.add("table", 0, 500, { chairs: 10 });
    assert.equal(ppBox(P.part(t)).w, 143);
    P.set(t, { shape: "long" });
    assert.equal(ppBox(P.part(t)).w, 182); // round: ten times 30 round the edge is 47.7 from the middle, less 10 is 37.7, and 34 for the chairs, both sides; long: five times 34, and 12
});
void test("a layout is used only after yes; the user's own stays as it is; a provider's is never changed here", () => {
    const P = made("cinema");
    assert.equal(P.ok, false);
    assert.equal(P.stay("Ama"), "none");
    assert.equal(P.confirm("Ama"), "ok");
    assert.equal(P.ok, true);
    assert.equal(P.versions.length, 1);
    assert.equal(P.stay("Ama"), "ok");
    const id = P.parts[1].id;
    assert.equal(P.move([id], 10, 0), "fixed");
    assert.equal(P.undo(), false);
    assert.equal(P.release("Leo"), "fixed");
    P.may.add("Leo");
    assert.equal(P.release("Leo"), "ok");
    assert.equal(P.move([id], 10, 0), "ok");
    const Q = made("flight", { n: 40 });
    Q.fixed = { by: "provider", who: "Sample Air" };
    assert.equal(Q.release("Sample Air"), "fixed");
    assert.equal(Q.remove([Q.parts[0].id]), "fixed");
    const last = Q.places().at(-1);
    Q.sold.add(last.id);
    Q.sold.add(Q.places()[0].id);
    assert.deepEqual(Q.arrive(made("flight", { n: 36 })), [last.label]);
    assert.equal(Q.sold.size, 1);
    assert.equal(Q.totals().places, 36); // a smaller plane came: whoever had the last seat is told
});
void test("new answers make the layout again, Undo brings back what was changed by hand, and a kept one opens again", () => {
    const P = made("wedding");
    P.move([P.parts.at(-1).id], 40, 0);
    const was = P.book;
    assert.equal(plPut(P, "wedding", { ...P.answers, n: 60 }, "Mine", W), "ok");
    assert.equal(P.totals().places, 60);
    assert.equal(P.undo(), true);
    assert.equal(P.book, was);
    const Q = PlacePlan.from(was);
    assert.equal(Q.totals().places, 120);
    assert.equal(new Set(["p1", Q.add("table", 0, 900)]).size, 2);
    assert.equal(Q.places().length, new Set(Q.places().map((x) => x.id)).size);
    assert.deepEqual(plTidy("wedding", { ...plStart("wedding"), n: 5, high: 30, per: 99 })["high"], 5);
    assert.equal(plStart("concert", { n: 600 })["vip"], 72);
    assert.equal(plStart("concert", { n: 600 })["price"], 0);
    assert.equal(plStart("concert", {}, { unit: 100 })["price"], 3500); // 12 of a hundred; no invented price in a real one
});
void test("a section's name, price and colour, a table's zone, and copies that go on by themselves", () => {
    const P = new PlacePlan(), a = P.add("rows", 0, 0, { seats: [4] });
    P.rename(a, "Balcony");
    P.price(a, 1000);
    const [c] = P.copy(a);
    assert.equal(P.title(P.part(c)), "Balcony 2");
    P.price(c, 500);
    assert.equal(P.totals().worth, 6000);
    P.mark([`${a}:0-1`], "sofa");
    assert.equal(P.totals().worth, 6500); // 4 at 10.00 and 4 at 5.00; a sofa costs half as much again
    const t = P.add("table", 0, 400), u = P.add("table", 300, 400);
    P.zone(t, "Family");
    P.zone(u, "family");
    assert.equal(P.part(t).section, P.part(u).section);
    assert.equal(P.near(0, 400), null);
    P.add("thing", 0, 900, { what: "stage", w: 100, h: 100 });
    assert.equal(P.near(0, 400).m, 8); // 450 steps of 1.8 cm
});
void test("rows of different length, a walkway, names, and a mark that goes along with the end of its row", () => {
    const P = new PlacePlan(), id = P.add("rows", 0, 0, { seats: [3, 4] });
    assert.deepEqual(P.places().map((x) => x.label), ["A1", "A2", "A3", "B1", "B2", "B3", "B4"]);
    assert.deepEqual(P.places().slice(0, 3).map((x) => x.x), [-34, 0, 34]);
    assert.equal(P.walk(id, 2), "ok");
    assert.deepEqual(P.places().slice(0, 3).map((x) => x.x), [-49, -15, 49]); // 0, 34 and 98 around their middle
    assert.equal(P.mark([`${id}:1-4`], "wheelchair"), "ok");
    assert.equal(P.seats(id, 6, 1), "ok");
    assert.equal(P.part(id).marks["1-6"], "wheelchair");
    assert.equal(P.part(id).marks["1-4"], undefined);
    assert.equal(P.seats(id, 2), "ok");
    assert.deepEqual(P.part(id).marks, { "1-2": "wheelchair" });
    assert.equal(P.rows(id, 1), "ok");
    assert.deepEqual(P.part(id).marks, {});
    P.set(id, { by: "number" });
    assert.equal(P.places()[1].label, "1-2");
    assert.deepEqual([0, 25, 26, 701, 702].map(ppLetter), ["A", "Z", "AA", "ZZ", "AAA"]);
    assert.equal(P.seats(id, 0), "number");
    assert.equal(P.set(id, { gap: 81 }), "number");
});
void test("a sold place stays, by every way of changing the plan", () => {
    const P = new PlacePlan();
    plPut(P, "cinema", plStart("cinema", { n: 60 }), "Hall", W);
    const id = P.parts.find((p) => p.kind === "rows").id, last = P.places().at(-1).id;
    P.save("Ama");
    P.sold.add(last);
    assert.equal(P.remove([id]), "sold");
    assert.equal(P.rows(id, 1), "sold");
    assert.equal(P.seats(id, 1), "sold");
    assert.equal(P.mark([last], "gone"), "sold");
    assert.equal(P.mark([last], "closed"), "sold");
    assert.equal(P.undo(), false);
    assert.equal(plPut(P, "empty", {}, "", W), "sold");
    assert.equal(P.totals().places, 60);
    assert.equal(P.move([id], 100, 0), "ok");
    P.mark([last], "sofa");
    assert.equal(P.places().find((x) => x.id === last).mark, "sofa");
    assert.equal(P.open(1), "ok");
    assert.equal(P.open(9), "none");
    const Q = P.again();
    assert.equal(Q.sold.size, 0);
    assert.equal(Q.remove([id]), "ok");
    assert.equal(P.totals().places, 60);
});
void test("moving, turning, locking, copying, changing places, and taking each step back", () => {
    const P = new PlacePlan(), a = P.add("table", 0, 0, { chairs: 8 }), b = P.add("table", 500, 0, { chairs: 6 });
    assert.deepEqual([P.part(a).name, P.part(b).name], ["1", "2"]);
    P.invite([{ name: "Ama Osei", group: "", need: "" }]);
    P.sit(P.guests[0].id, a);
    assert.equal(P.swap(a, b), "ok");
    assert.equal(P.part(a).x, 500);
    assert.deepEqual(P.find("ama osei"), [{ table: "1" }]);
    assert.deepEqual(P.find("a"), []);
    assert.deepEqual(P.find("Leo"), []);
    assert.equal(P.move([a], 14, -6), "ok");
    assert.deepEqual([P.part(a).x, P.part(a).y], [515, -5]);
    assert.equal(P.lock(a, true), "ok");
    assert.equal(P.move([a, b], 10, 0), "locked");
    assert.equal(P.remove([a]), "locked");
    P.lock(a, false);
    const c = P.copy(a, 3);
    assert.deepEqual(c.map((x) => P.part(x).name), ["3", "4", "5"]);
    assert.equal(P.line_up([a, b, ...c], "row"), "ok");
    assert.equal(new Set([a, b, ...c].map((x) => P.part(x).y)).size, 1);
    assert.equal(P.turn(a, 362), "ok");
    assert.equal(P.part(a).turn, 0);
    assert.equal(P.turn(a, -45), "ok");
    assert.equal(P.part(a).turn, 315);
    let n = 0;
    while (P.undo())
        n++;
    assert.equal(P.parts.length, 0);
    while (P.redo())
        n--;
    assert.equal(n, 0);
    assert.equal(P.parts.length, 5);
    assert.equal(P.set(b, { size: 150 }), "ok");
    assert.equal(P.same_for_all(b), "ok");
    assert.ok(P.parts.every((p) => p.size === 150 && p.chairs === 6));
    assert.equal(P.set(b, { size: 301 }), "number");
    assert.equal(ppBox(P.part(b)).w, 152); // six chairs: 28, half as large again is 42, and 34 for the chairs, both sides
});
void test("what is wrong is named, and Fix Everything puts right what it can", () => {
    const P = new PlacePlan(), a = P.add("table", 0, 0, { chairs: 4, name: "Rose" }), b = P.add("table", 60, 0, { chairs: 4, name: "rose" }), s = P.add("thing", 0, 40, { what: "stage" });
    P.limit(6);
    P.invite([..."abcde"].map((x) => ({ name: `Guest ${x}`, group: x < "d" ? "one" : "", need: "" })));
    assert.deepEqual(P.checks().map((c) => [c.why, c.n]), [["overlap", 0], ["overlap", 0], ["overlap", 0], ["no_wheelchair", 0], ["no_door", 0], ["same_name", 2], ["too_many", 2], ["no_table", 5]]);
    assert.ok(ppOver(P.part(a), P.part(b)));
    assert.deepEqual(P.fix().map((c) => [c.why, c.n]), [["too_many", 2]]);
    assert.ok(!ppOver(P.part(a), P.part(s)));
    assert.equal(P.undo(), true);
    assert.equal(P.checks().length, 8);
    P.redo();
    const one = P.guests.filter((g) => g.group === "one").map((g) => [a, b].find((t) => P.at(t).includes(g)));
    assert.equal(new Set(one).size, 1); // three who belong together sit at one table
});
void test("a full table refuses, and a table never gets fewer chairs than guests", () => {
    const P = new PlacePlan(), t = P.add("table", 0, 0, { chairs: 2 }), g = P.invite(["Ama", "Leo", "Nia"].map((name) => ({ name, group: "", need: "" })));
    assert.deepEqual(g.map((x) => P.sit(x, t)), ["ok", "ok", "full"]);
    assert.equal(P.chairs(t, 1), "full");
    assert.equal(P.chairs(t, 3), "ok");
    assert.equal(P.sit(g[2], t), "ok");
    P.mark([`${t}:3`], "gone");
    assert.deepEqual(P.checks().filter((c) => c.why === "full_table"), [{ why: "full_table", parts: [t], n: 1 }]);
});
void test("the best places together, the money, and how far the stage is", () => {
    const P = new PlacePlan();
    P.add("thing", 0, 0, { what: "stage", w: 300, h: 100 });
    const r = P.add("rows", 0, 300, { seats: [5, 5] }), taken = new Set();
    const s = P.section("Gold", 2500);
    P.set(r, { section: s });
    assert.deepEqual(P.best(2, taken), [`${r}:0-1`, `${r}:0-2`]);
    assert.equal(P.best(6, taken), null);
    P.walk(r, 2);
    assert.deepEqual(P.best(3, taken), [`${r}:0-3`, `${r}:0-4`, `${r}:0-5`]);
    for (const x of [3, 4, 5])
        taken.add(`${r}:0-${x}`);
    assert.deepEqual(P.best(3, taken), [`${r}:1-3`, `${r}:1-4`, `${r}:1-5`]); // two at the end, because 2 and 3 would leave 1 alone; three do not sit across the walkway
    P.mark([`${r}:1-1`], "closed");
    const T = P.totals();
    assert.equal(T.places, 9);
    assert.equal(T.worth, 22500);
    assert.equal(P.far(`${r}:0-3`), 4); // nine at 25.00; the row is 231 steps behind the stage, 4.2 metres
    const Q = new PlacePlan(), a = Q.add("table", 0, 0, { chairs: 8 }), b = Q.add("table", 400, 0, { chairs: 4 });
    assert.ok(Q.best(4, new Set()).every((x) => x.startsWith(b)));
    assert.ok(Q.best(5, new Set()).every((x) => x.startsWith(a))); // four take the small table
});
void test("two thousand people are laid out, checked and searched at once", () => { const t = Date.now(), P = new PlacePlan(); plPut(P, "wedding", plStart("wedding", { n: 2000 }), "", W); P.checks(); P.best(4, new Set()); assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`); });
void test("choosing: a press, a whole table, an open area, the most in one order, and one seat that would stay alone", async () => {
    const { PlanPick } = await import("../src/planpick.js"), P = new PlacePlan(), s = P.sections[0].id;
    P.set_section(s, { price: 1000 });
    const r = P.add("rows", 0, 0, { seats: [5] }), t = P.add("table", 0, 600, { chairs: 4 }), a = P.add("area", 0, 1200, { room: 3 });
    P.set(t, { whole: true });
    const K = new PlanPick({ t: (k, v) => `${k}(${Object.values(v ?? {}).join()})`, esc: (x) => x, num: String, money: (n) => `$${n / 100}`, act: "x", most: 6 }, P, new Set([`${r}:0-5`]));
    assert.equal(K.press(`${r}:0-5`), false);
    assert.equal(K.note, "pp_k_taken");
    K.press(`${r}:0-2`);
    K.press(`${r}:0-3`);
    assert.deepEqual(K.lonely(), ["A1", "A4"]); // 1 and 4 have nobody free beside them
    K.press(`${r}:0-1`);
    K.press(`${r}:0-4`);
    assert.deepEqual(K.lonely(), []);
    assert.equal(K.press(`${t}:1`), false);
    assert.equal(K.note, "pp_k_most");
    K.act("clear");
    assert.equal(K.press(`${t}:2`), true);
    assert.equal(K.count(), 4);
    assert.equal(K.total(), 4000);
    K.act(`area:${a}:1`);
    K.act(`area:${a}:1`);
    K.act(`area:${a}:1`);
    assert.equal(K.count(), 6);
    assert.equal(K.total(), 6000);
    K.press(`${t}:4`);
    assert.equal(K.count(), 2); // the whole table goes together
    K.n = 4;
    assert.equal(K.best(), true);
    assert.equal([...K.mine].length, 4);
    assert.ok(/pp_k_all\(4\).*\$40/su.test(K.html()));
    K.n = 6;
    assert.equal(K.best(), false);
    assert.equal(K.note, "pp_k_none");
});
void test("rows of their own length and walkways, each inside its limits", () => { const P = new PlacePlan(), r = P.add("rows", 0, 0, { seats: [5, 5] }); P.mark([`${r}:0-5`], "wheelchair"); assert.equal(P.lengths(r, [7, 3, 4]), "ok"); assert.deepEqual(P.part(r).marks, { "0-7": "wheelchair" }); assert.equal(P.lengths(r, []), "number"); assert.equal(P.walks(r, [2, 9]), "number"); assert.equal(P.walks(r, [4, 2, 2]), "ok"); assert.deepEqual(P.part(r).walks, [2, 4]); P.undo(true); assert.equal(P.steps.on, 0); });
void test("a hall or a vehicle whose seats are already known keeps their names, and a fixed number of people changes the oldest choice", async () => {
    const { ppHall } = await import("../src/placeplan.js"), { PlanPick } = await import("../src/planpick.js"), B = ppHall("front", [{ n: 4, count: 2, price: 0, by: "vehicle" }], [2]);
    assert.deepEqual(B.places().map((x) => x.label), ["1A", "1B", "1C", "1D", "2A", "2B", "2C", "2D"]);
    const H = ppHall("stage", [{ n: 10, count: 2, price: 3200 }, { n: 3, price: 1800, from: 22, mark: "wheelchair" }], [5], [{ room: 120, price: 1800, name: "Lawn" }]);
    assert.ok(H.places().some((x) => x.label === "B10" && x.price === 3200));
    assert.ok(H.places().some((x) => x.label === "W3" && x.mark === "wheelchair" && x.price === 1800));
    assert.equal(H.totals().places, 143);
    assert.equal(H.checks().filter((c) => c.why === "overlap").length, 0);
    const K = new PlanPick({ t: (k) => k, esc: (x) => x, num: String, money: String, act: "x", people: () => 2 }, B, new Set([B.places()[0].id]));
    K.seats = ["1B", "2A"];
    K.press(B.places().find((x) => x.label === "2B").id);
    assert.deepEqual(K.seats, ["2A", "2B"]);
    assert.equal(K.best(), true);
    assert.equal(K.seats.length, 2);
});
