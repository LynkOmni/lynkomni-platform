/** The gate control room's live alerts: every second worked by hand; the waits are open 10 s, close 60 s, quiet 300 s; urgent calls again every 120 s, due ones every 600 s. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGate } from "../src/gatelive.js";
import type { GtRes } from "../src/gatelive.js";
import { LiveGateWatch } from "../src/gatewatchlive.js";

const MON = Date.UTC(2026, 10, 9) / 1000, PEOPLE = [{ id: "olu", role: "owner" }, { id: "mia", role: "manager" }, { id: "gus", role: "guard" }, { id: "ben", role: "control" }];
const must = <T extends GtRes>(r: T): T & { id: string } => { assert.ok(r.ok, r.why); return r as T & { id: string }; };
function world() {
  const c = { t: MON }, g = new LiveGate(PEOPLE, "k", () => c.t), site = must(g.addSite({ name: "Yard", kind: "private", currency: "USD" }, "olu")).id;
  const lane = (name: string): string => must(g.addLane({ site, name, dir: "in", types: ["plate", "manual"] }, "olu")).id;
  must(g.addAccount({ name: "Staff", kind: "allowed", plates: ["AB 1"] }, "olu"));
  return { c, g, a: lane("1"), b: lane("2"), w: new LiveGateWatch(g, () => ["ben", "mia"]) };
}
const kinds = (w: LiveGateWatch): string[] => w.open().map((x) => `${x.kind}@${x.lane}`);

test("a gate that opened for a vehicle is no alert; one that moved by itself was forced", () => {
  const { c, g, a, b, w } = world();
  g.arrive(a, { plate: "AB 1" }); const p = must(g.open(a)).id; w.asked(a); c.t += 2; w.says(a, "opened"); g.through(p, 1); c.t += 5; w.says(a, "closed"); w.look(); assert.deepEqual(kinds(w), []);
  c.t += 100; w.says(b, "opened"); assert.deepEqual(kinds(w), [`forced@${b}`]); c.t += 3; w.says(b, "closed"); w.look(); assert.deepEqual(kinds(w), [`forced@${b}`]);          // closing again is not "done"
  assert.deepEqual([w.health(a).opens, w.health(b).opens], [1, 1]);
  c.t += 100; g.urgent([a], "fire"); w.says(a, "opened"); c.t += 600; w.says(a, "ok"); w.says(b, "ok"); w.look(); assert.deepEqual(kinds(w), [`forced@${b}`]);                                                // an emergency keeps it open on purpose
});

test("a gate that does not open, or does not close, is said once, and says so when it works again", () => {
  const { c, g, a, w } = world();
  w.asked(a); c.t += 9; w.look(); assert.deepEqual(kinds(w), []); c.t += 1; w.look(); w.look(); assert.deepEqual(kinds(w), [`stuck@${a}`]); assert.equal(w.alerts[0]!.open, false);
  assert.equal(w.alerts[0]!.works, null); g.arrive(a, { plate: "AB 1" }); const p = must(g.open(a)).id; w.says(a, "opened"); assert.equal(w.alerts[0]!.works, c.t); assert.equal(w.open().length, 1);   // it still needs a person's word
  assert.equal(w.step("gw1", "done", "ben", { text: "x" }), "not_yours"); assert.equal(w.step("gw1", "going", "ben"), ""); assert.equal(w.step("gw1", "done", "ben"), "note_missing"); assert.equal(w.step("gw1", "done", "ben", { text: "Cleaned the arm" }), "");
  c.t += 300; w.says(a, "ok"); w.look(); assert.deepEqual(kinds(w), []);                                                                                                 // a vehicle is still under it: nobody is told it should close
  g.through(p, 1); c.t += 59; w.look(); assert.deepEqual(kinds(w), []); c.t += 1; w.look(); assert.deepEqual(kinds(w), [`stuck@${a}`]); assert.equal(w.open()[0]!.open, true); c.t += 60; w.look(); assert.equal(w.health(a).faults, 2); assert.equal(w.open().length, 1);
});

test("a quiet lane is told once until it speaks again", () => {
  const { c, a, w } = world(); w.look(); c.t += 9_999; w.look(); assert.deepEqual(kinds(w), []);                                                                         // a lane that never spoke has no device yet
  w.says(a, "ok"); c.t += 299; w.look(); assert.deepEqual(kinds(w), []); c.t += 1; w.look(); c.t += 300; w.look(); assert.equal(w.alerts.length, 1); w.says(a, "ok"); assert.equal(w.alerts[0]!.works, c.t);
  c.t += 300; w.look(); assert.equal(w.alerts.length, 1); assert.equal(w.alerts[0]!.steps.filter((s) => s.what === "raised").length, 2); assert.equal(w.alerts[0]!.works, null);
});

test("signs at one lane share one alert, and what a person already looked at raises none", () => {
  const { c, g, a, b, w } = world();
  const go = (lane: string, by: string | null, flags: ("cloned_tag" | "tailgate")[]): void => { g.arrive(lane, { plate: "AB 1" }); const id = must(g.open(lane, "gus", "looked at it")).id; g.through(id, 1); const p = g.passed.at(-1)!; p.flags = flags; p.how = by ? "person" : "account"; p.by = by; };
  go(a, null, ["cloned_tag"]); go(b, "gus", ["tailgate"]); w.look(); c.t += 5; go(a, null, ["tailgate"]); w.look(); assert.deepEqual(kinds(w), [`look@${a}`]); assert.deepEqual(w.alerts[0]!.signs, ["cloned_tag", "tailgate"]); assert.equal(w.alerts[0]!.passage, g.passed.at(-1)!.id);
});

test("a call for help calls the next person every two minutes until somebody goes, and comes back when they go silent", () => {
  const { c, a, w } = world(), id = w.help(a), call = (): string[] => w.state(id)!.call;
  assert.deepEqual(call(), ["ben"]); c.t += 120; assert.deepEqual(call(), ["mia"]); c.t += 120; assert.deepEqual(call(), ["ben"]);
  assert.equal(w.step(id, "going", "gus"), ""); assert.deepEqual(call(), []); assert.equal(w.step(id, "pass", "gus", { to: "nobody" }), "no_person"); assert.equal(w.step(id, "pass", "gus", { to: "mia" }), ""); assert.deepEqual(call(), ["mia"]); assert.equal(w.step(id, "accept", "ben"), "not_yours"); assert.equal(w.step(id, "accept", "mia"), "");
  c.t += 600; assert.equal(w.state(id)!.again, true); c.t += 600; assert.equal(w.state(id)!.state, "open"); assert.deepEqual(call(), ["ben"]);                               // silent twice as long as agreed
  assert.equal(w.step(id, "going", "stranger"), "not_yours"); assert.equal(w.step(id, "done", "olu", { text: "Helped at the kiosk" }), ""); assert.equal(w.open().length, 0);
  c.t += 90 * 86_400; assert.equal(w.forget(), 0); c.t += 1; assert.equal(w.forget(), 1); assert.equal(w.alerts.length, 0);
});

test("a service is due after the site's number of openings, and a closed lane opens again by a person of the control room", () => {
  const { g, a, w } = world(); w.says(a, "ok"); w.lanes.get(a)!.opens = 100_000; assert.equal(w.health(a).due, true); assert.equal(w.serviced(a, "gus"), false); assert.equal(w.serviced(a, "mia"), true); assert.deepEqual(w.health(a), { opens: 0, faults: 0, due: false });
  assert.equal(g.openAgain(a, "ben").why, "nothing"); must(g.shut(a, MON, MON + 3_600, "New arm", "ben")); assert.equal(g.isOpen(a), false); assert.equal(g.openAgain(a, "gus").why, "not_allowed"); must(g.openAgain(a, "ben")); assert.equal(g.isOpen(a), true);
});
