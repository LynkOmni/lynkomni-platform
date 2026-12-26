/** LynkLayout's further rules (SEAT points 22 to 53; ts/src/placeplan.ts and planpick.ts): floors, places put aside, companions, limits, guests who answer, and the day itself. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PlacePlan } from "../src/placeplan.js";
import { PlanPick } from "../src/planpick.js";
import { pdView } from "../src/plandraw.js";

let now = Date.UTC(2026, 0, 1) / 1000;
const hall = (): { P: PlacePlan; id: string; sec: string } => { const P = new PlacePlan(() => now, (n) => `Table ${n}`), sec = P.section("Stalls", 1000), id = P.add("rows", 0, 0, { seats: [6, 6], section: sec }); P.add("thing", 0, -200, { what: "stage", w: 300, h: 70 }); P.add("thing", 0, 200, { what: "exit", w: 130, h: 24 }); return { P, id, sec }; };
const pick = (P: PlacePlan, more = {}): PlanPick => new PlanPick({ t: (k) => k, esc: (s) => s, num: String, money: String, act: "x", ...more }, P);

test("places put aside are sold only from their day on", () => {
  const { P, id } = hall(); P.mark([`${id}:0-1`, `${id}:0-2`], "kept"); assert.equal(P.keep("Sponsors", "2026-02-01"), "ok"); assert.equal(P.totals().places, 10); assert.equal(pick(P).press(`${id}:0-1`), false);
  now = Date.UTC(2026, 1, 1) / 1000; assert.equal(P.totals().places, 12); assert.equal(pick(P).press(`${id}:0-1`), true); assert.equal(P.keep("x", "2026-13-01"), "number"); now = Date.UTC(2026, 0, 1) / 1000;
});
test("a companion's place goes only with its wheelchair place, and never by itself among the best places", () => {
  const { P, id } = hall(); P.mark([`${id}:0-1`], "wheelchair"); assert.equal(P.companions(), 1); assert.equal(P.companions(), 0); assert.equal(P.part(id)!.marks["0-2"], "companion"); const K = pick(P);
  assert.equal(K.press(`${id}:0-2`), false); assert.equal(K.note, "pp_k_companion"); assert.ok(K.press(`${id}:0-1`)); assert.ok(K.press(`${id}:0-2`)); K.press(`${id}:0-1`); assert.equal(K.count(), 0); assert.ok(!P.best(4, new Set())!.includes(`${id}:0-2`));
});
test("a place for women asks the page whether it is for this person", () => { const { P, id } = hall(); P.mark([`${id}:1-3`], "women"); assert.equal(pick(P, { woman: () => false }).press(`${id}:1-3`), false); assert.equal(pick(P, { woman: () => true }).press(`${id}:1-3`), true); });
test("a section is never sold past its limit", () => { const { P, id, sec } = hall(); assert.equal(P.section_limit(sec, 3), "ok"); assert.ok(P.checks().some((c) => c.why === "section_many" && c.n === 9)); const K = pick(P); K.taken.add(`${id}:1-1`); assert.ok(K.press(`${id}:0-1`)); assert.ok(K.press(`${id}:0-2`)); assert.equal(K.press(`${id}:0-3`), false); assert.equal(K.note, "pp_k_section"); });
test("floors: parts of two floors are never on top of each other, and only an empty floor goes away", () => {
  const { P, id } = hall(); assert.equal(P.add_floor("Ground", "Balcony"), "ok"); assert.equal(P.floor, 1); const b = P.add("rows", 0, 0, { seats: [5] }); assert.equal(P.part(b)!.floor, 1); assert.equal(P.seen.length, 1); assert.ok(!P.checks().some((c) => c.why === "overlap")); assert.equal(P.drop_floor(1), "full"); assert.equal(P.to_floor([b], 0), "ok"); assert.ok(P.checks().some((c) => c.why === "overlap")); assert.equal(P.drop_floor(1), "ok"); assert.equal(P.floors.length, 0); assert.ok(P.part(id));
});
test("guests: together, apart, who does not come, and the kitchen's list", () => {
  const P = new PlacePlan(() => now, (n) => `Table ${n}`); P.add("table", 0, 0, { chairs: 4 }); P.add("table", 300, 0, { chairs: 4 }); const [a, b, c, d] = P.invite(["Ama", "Ben", "Cy", "Dee"].map((name) => ({ name, group: "", need: "" }))) as [string, string, string, string];
  P.pair(a, b, "near"); P.pair(a, c, "apart"); P.guest(d, { reply: "no" }); assert.equal(P.place_all(), 0); const T = P.b.at_table; assert.equal(T[a], T[b]); assert.notEqual(T[a], T[c]); assert.equal(T[d], undefined); P.sit(c, T[a]!); assert.ok(P.checks().some((x) => x.why === "apart"));
  assert.equal(P.answer("ben ", "yes", "Vegetarian"), "ok"); assert.equal(P.answer("Nobody", "yes"), "none"); assert.equal(P.kitchen()[0]!.food.get("Vegetarian"), 1); P.pair(a, c, "apart"); assert.ok(!P.checks().some((x) => x.why === "apart"));
  P.confirm("host"); P.stay("host"); assert.equal(P.answer("Ben", "no"), "ok"); assert.equal(P.fixed?.who, "host"); assert.equal(P.b.at_table[b], undefined);
});
test("two guests with one name are never answered for by a guess", () => { const P = new PlacePlan(); P.invite([{ name: "Ama", group: "", need: "" }, { name: "Ama", group: "", need: "" }]); assert.equal(P.answer("Ama", "yes"), "none"); });
test("the day: who is here, somebody moves, and everybody out", () => {
  const { P, id, sec } = hall(), sold = new Set([`${id}:0-1`, `${id}:0-2`]); P.here.add(`${id}:0-1`); assert.deepEqual(P.counts(sold), [{ id: sec, name: "Stalls", come: 1, of: 2, help: 0 }]); assert.equal(P.shift(`${id}:0-1`, `${id}:0-2`, sold), "full"); assert.equal(P.shift(`${id}:0-1`, `${id}:1-6`, sold), "ok"); assert.ok(sold.has(`${id}:1-6`) && !sold.has(`${id}:0-1`) && P.here.has(`${id}:1-6`)); assert.equal(P.way_out(sec)!.part.what, "exit");
});
test("a price is suggested only from 20 sold places on", () => {
  const P = new PlacePlan(), a = P.section("Front", 5000), b = P.section("Back", 2000), f = P.add("rows", 0, 0, { seats: [10, 10], section: a }); P.add("rows", 0, 300, { seats: [10, 10, 10], section: b }); const sold = new Set(P.places().filter((x) => x.part === f).map((x) => x.id)); const l = P.selling(sold); assert.equal(l[0]!.bp, 1000); assert.equal(l.find((x) => x.id === b)!.bp, -1000); sold.delete(`${f}:0-1`); assert.deepEqual(P.selling(sold), []);
});
test("the view from a place shows the stage, and nothing where no stage is", () => { const { P, id } = hall(), x = P.places().find((q) => q.id === `${id}:1-3`)!, w = { esc: (s: string) => s, t: (k: string) => k, label: "x" }; assert.ok(pdView(P, x, w).includes("pp-dark")); P.remove([P.parts.find((p) => p.what === "stage")!.id]); assert.equal(pdView(P, x, w), ""); });
