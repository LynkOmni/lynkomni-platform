import test from "node:test";
import assert from "node:assert/strict";
import { LiveInside, inPublic } from "../src/mapinside.js";
import { PlacePlan } from "../src/placeplan.js";
import { LAYOUTS } from "../src/layouts.generated.js";

const U = (m: number): number => Math.round((m * 100) / LAYOUTS.unit_cm);
type Put = [kind: "table" | "thing" | "area", what: string, name: string, x: number, y: number, w: number, h: number, floor?: number];
/** A building in metres. */
function built(l: Put[], floors = 1): { P: PlacePlan; id: Record<string, string> } {
  const P = new PlacePlan(); const id: Record<string, string> = {}; P.b.name = "Corner market"; if (floors > 1) P.b.floors = ["Ground", "First"];
  l.forEach(([kind, what, name, x, y, w, h, floor], i) => { const k = `p${i + 1}`; id[name || what] = k; P.b.parts.push({ id: k, kind, name, x: U(x), y: U(y), turn: 0, lock: false, section: "s0", seats: [], walks: [], bend: 0, gap: 0, by: "letter", from: 0, chairs: 0, shape: "long", size: 100, whole: false, room: 0, w: U(w), h: U(h), what: what as never, marks: {}, ...(what === "object" ? { obj: "other" } : {}), ...(floor ? { floor } : {}) }); });
  P.b.ok = true; return { P, id };
}
const live = (plan = true): LiveInside => new LiveInside({ role: (w) => (w === "ada" ? "owner" : w === "ben" ? "cashier" : ""), has: () => plan });
// A room 20 m wide: the door in the middle of the south wall, a wall 12 m long across it with a gap at the right, bread behind it.
const SHOP: Put[] = [["thing", "door", "Main door", 0, 10, 2, 0.4], ["thing", "wall", "", -4, 0, 12, 0.2], ["thing", "object", "Bakery", -4, -6, 3, 1], ["thing", "object", "Milk and eggs", 8, -6, 3, 1], ["thing", "wall", "", -10, 0, 0.2, 20.4], ["thing", "wall", "", 10, 0, 0.2, 20.4], ["thing", "wall", "", 0, -10, 20, 0.2], ["thing", "object", "Store room", 7, 6, 3, 3]];

test("only a confirmed layout with a door, opened by an owner or manager on a plan with it", () => {
  const { P } = built(SHOP), L = live(); assert.equal(L.show("shop", "g1", P, "ben").why, "not_allowed"); assert.equal(live(false).show("shop", "g1", P, "ada").why, "plan");
  P.b.ok = false; assert.equal(L.show("shop", "g1", P, "ada").why, "not_confirmed"); P.b.ok = true; assert.equal(L.show("shop", "g1", built(SHOP.slice(1)).P, "ada").why, "no_door");
  assert.equal(L.show("shop", "g1", P, "ada").ok, true); assert.equal(L.show("other", "g1", P, "ada").why, "not_allowed", "another organisation's place"); assert.ok(L.seen("g1")); assert.equal(L.close("shop", "g1", "ben").why, "not_allowed"); assert.equal(L.close("shop", "g1", "ada").ok, true); assert.equal(L.seen("g1"), null);
});
test("the plan ends, the inside is gone; guests, prices and hidden parts never leave the organisation", () => {
  let on = true; const { P, id } = built(SHOP), L = new LiveInside({ role: () => "owner", has: () => on }); P.b.guests.push({ id: "g9", name: "Grace", group: "", need: "" }); P.b.sections[0]!.price = 5000; L.show("shop", "g1", P, "ada", [id["Store room"]!]);
  const book = L.seen("g1")!.book; for (const x of ["Grace", "5000", "Store room"]) assert.ok(!book.includes(x), x); assert.deepEqual(L.find("g1", "store room"), []); assert.equal(L.way("g1", id["Store room"]!), null); assert.ok(inPublic(P, new Set()).book.includes("Store room")); on = false; assert.equal(L.seen("g1"), null);
});
test("a product is found where it stands, also misspelt, and never how many there are", () => {
  const { P, id } = built(SHOP), L = live(); L.show("shop", "g1", P, "ada", [id["Store room"]!]);
  assert.deepEqual(L.goods("shop", "g1", [{ name: "White bread", at: "Bakery" }, { name: "Eggs", at: "milk and eggs" }, { name: "Ghost", at: "Nowhere" }, { name: "Safe key", at: "Store room" }], "ada"), { ok: true, left: ["Ghost"] }); assert.equal(L.goods("shop", "g1", [], "ben").why, "not_allowed");
  assert.deepEqual(L.find("g1", "bred"), [{ part: id["Bakery"], name: "Bakery", floor: 0, good: "White bread" }]); assert.equal(L.find("g1", "eggs")[0]!.part, id["Milk and eggs"]); assert.deepEqual(L.find("g1", "safe key"), [], "at a hidden part"); assert.deepEqual(L.find("g1", "toilet", (p) => (p.what === "door" ? "Entrance" : "")), []); assert.equal(L.find("g1", "entrance", (p) => (p.what === "door" ? "Entrance" : "")).length, 1);
});
test("the way goes round the wall, and its length agrees with the one worked out by hand", () => {
  const { P, id } = built(SHOP), L = live(); L.show("shop", "g1", P, "ada"); const w = L.way("g1", id["Bakery"]!)!;
  // door (0, 10) to the wall's end (2.25, 0): 10.25 m; on to the near side of the bakery, reached within 1.2 m of its corner (-2.5, -5.5): about 4.75 across and 5.5 up, 7.27 m less 1.2 = 6.1 m; together 16.3 m
  assert.ok(Math.abs(w.m - 16) <= 1, String(w.m)); assert.ok(Math.abs(w.s - 16_300 / 1100) <= 2, String(w.s)); assert.deepEqual(w.steps.map((s) => s.k), ["start", "left", "there"]);
  const cross = w.points.slice(1).some((b, i) => { const a = w.points[i]!; if ((a.y > 0) === (b.y > 0)) return false; const x = a.x + ((b.x - a.x) * a.y) / (a.y - b.y); return x < U(2) && x > U(-10); }); assert.equal(cross, false, "never through the wall");
});
test("shut in on all sides: no way, never one made up; a shelf is not reached through a wall", () => {
  const box: Put[] = [["thing", "wall", "", 5, -8, 4.2, 0.2], ["thing", "wall", "", 5, -4, 4.2, 0.2], ["thing", "wall", "", 3, -6, 0.2, 4.2], ["thing", "wall", "", 7, -6, 0.2, 4.2]], { P, id } = built([["thing", "door", "Door", 0, 5, 2, 0.4], ["thing", "object", "Vault", 5, -6, 1, 1], ...box, ["thing", "object", "Rice", 3.8, -5, 1, 1]]), L = live(); L.show("shop", "g1", P, "ada");
  assert.equal(L.way("g1", id["Vault"]!), null); assert.equal(L.way("g1", id["Rice"]!), null);
});
test("another floor: by the stairs, or by the lift for who asks for no stairs, or not at all", () => {
  const F: Put[] = [["thing", "door", "Door", 0, 10, 2, 0.4], ["thing", "stairs", "Stairs", -4, 4, 2, 3], ["thing", "stairs", "Stairs", -4, 4, 2, 3, 1], ["thing", "object", "Shoes", 0, -8, 3, 1, 1]], lift: Put[] = [["thing", "lift", "Lift", 9, -8, 2, 2], ["thing", "lift", "Lift", 9, -8, 2, 2, 1]];
  let { P, id } = built(F, 2), L = live(); L.show("shop", "g1", P, "ada"); assert.deepEqual(L.way("g1", id["Shoes"]!)!.steps.filter((s) => s.to !== undefined), [{ k: "stairs", m: 0, to: 1 }]); assert.equal(L.way("g1", id["Shoes"]!, null, true), null, "no lift: said, not guessed");
  ({ P, id } = built([...F, ...lift], 2)); L = live(); L.show("shop", "g1", P, "ada"); const flat = L.way("g1", id["Shoes"]!, null, true)!; assert.deepEqual(flat.steps.filter((s) => s.to !== undefined), [{ k: "lift", m: 0, to: 1 }]); assert.ok(flat.s > 45); assert.equal(L.way("g1", id["Shoes"]!)!.steps.some((s) => s.k === "stairs"), true, "the stairs are quicker here");
});
test("a building of 200 by 120 metres with 600 shelves answers in under a second", () => {
  const l: Put[] = [["thing", "door", "Door", 0, 62, 3, 0.4]]; for (let r = 0; r < 20; r++) for (let c = 0; c < 30; c++) l.push(["thing", "object", `Shelf ${r}-${c}`, -96 + c * 6.6, -57 + r * 5.8, 5, 1]); const { P, id } = built(l), L = live(); L.show("shop", "g1", P, "ada"); const t = Date.now(), w = L.way("g1", id["Shelf 0-0"]!)!; assert.ok(Date.now() - t < 1000, String(Date.now() - t)); assert.ok(w.m > 140 && w.m < 230, String(w.m));
});
