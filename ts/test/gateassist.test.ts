/** LynkAssist at the gates: only facts from the gates' own records, worst first, and never who is right. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { gaAnswer, gaToday } from "../src/gateassist.js";
import { LiveGate } from "../src/gatelive.js";
import type { GtRes } from "../src/gatelive.js";

const H = 3_600, D = 86_400, MON = Date.UTC(2026, 10, 9) / 1000, PEOPLE = [{ id: "olu", role: "owner" }, { id: "mia", role: "manager" }, { id: "cat", role: "cashier" }];
const must = <T extends GtRes>(r: T): T & { id: string } => { assert.ok(r.ok, r.why); return r as T & { id: string }; };

test("what needs a person comes worst first, with its record, and names nobody", () => {
  let t = MON + 8 * H; const g = new LiveGate(PEOPLE, "k", () => t), site = must(g.addSite({ name: "Bridge", kind: "toll", currency: "USD", toll: { classes: { car: 200 } } }, "olu")).id;
  const lane = (name: string): string => must(g.addLane({ site, name, dir: "in", types: ["tag", "manual"] }, "olu")).id, a = lane("Lane 1"), b = lane("Lane 2");
  assert.deepEqual(gaToday(g), []);
  const sam = must(g.addAccount({ name: "Sam", kind: "postpaid", tags: ["S1"], cls: "car" }, "olu")).id;
  const go = (): string => { g.arrive(a, { tag: "S1", cls: "car" }); const id = must(g.open(a)).id; g.through(id, 1); return id; };
  const first = go(); t += 2 * H; const second = go(); g.passed.find((p) => p.id === second)!.flags.push("cloned_tag");
  const d = must(g.dispute(second, sam, "charged twice")).id; must(g.openDrawer(site, "cat", 1_000));
  must(g.shut(b, t, t + 9 * D, "repair", "mia"));
  assert.deepEqual(gaToday(g).map((f) => [f.what, f.about, f.n, f.signs]), [["wrong_charge", "Lane 1", 0, []], ["please_check", "Lane 1", 1, ["cloned_tag"]], ["lane_closed", "Lane 2", 1, []]]);
  t += 2 * D; g.urgent([a], "ambulance");
  assert.deepEqual(gaToday(g).map((f) => [f.what, f.n]), [["emergency", 1], ["wrong_charge", 2], ["drawer_open", 2], ["lane_closed", 1]]);   // the sign is over a day old
  assert.ok(!JSON.stringify(gaToday(g)).includes("Sam"));
  const x = gaAnswer(g, d)!; assert.deepEqual([x.lane, x.price, x.words, x.near.map((n) => [n.id, n.price])], ["Lane 1", 200, "charged twice", [[first, 200]]]);
  assert.ok(!Object.keys(x).some((k) => /right|decision|advice/.test(k)));
  must(g.settle(d, true, "two passages, one car", "mia")); assert.equal(gaAnswer(g, d), null); assert.equal(gaAnswer(g, "nothing"), null);
});
