/** LynkStatus signals, figures and notices (build section 6). Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStatus, stWorks } from "../src/statuslive.js";
import { StatusSignals } from "../src/statussignals.js";
import type { SgReading } from "../src/statussignals.js";

const D = 20000 * 1440;
const make = () => { const S = new LiveStatus({ eng: "engineer_on_call", signal: "signal" }, D); return { S, G: new StatusSignals(S) }; };
const slow = (value: number, m: number, x: Partial<SgReading> = {}): SgReading => ({ metric: "page_open", services: ["pos"], country: "RW", partner: "", value, at: D + m, ...x });

test("three readings in a row over the line suggest once; a person confirms", () => {
  const { S, G } = make(); assert.equal(G.read(slow(3001, 1)), null); assert.equal(G.read(slow(3000, 2)), null); assert.equal(G.read(slow(4000, 3)), null); assert.equal(G.read(slow(4000, 4)), null);     // 3000 is on the line, not over it
  const id = G.read(slow(4000, 5))!; assert.equal(id, "inc1"); assert.equal(S.incidents[0]!.from, D + 3); assert.equal(S.stateOf("pos", "RW", D + 5), "normal"); assert.equal(G.hook(id), null);
  assert.equal(G.read(slow(5000, 6)), null); S.confirm("eng", id, D + 7); assert.equal(S.stateOf("pos", "RW", D + 7), "slow"); assert.equal(S.stateOf("pos", "KE", D + 7), "normal");
});
test("readings too far apart, out of order or not whole never suggest; good readings start again", () => {
  const { S, G } = make(); for (const m of [1, 9, 17]) assert.equal(G.read(slow(9000, m)), null);        // 16 minutes apart, more than 15
  assert.equal(G.read(slow(9000, 16)), null); assert.equal(G.read(slow(9000.5, 18)), null); const a = G.read(slow(9000, 18))!; S.dismiss("eng", a, D + 19);
  for (const m of [19, 20, 21]) assert.equal(G.read(slow(9000, m)), null);                                  // dismissed: not suggested again while it lasts
  for (const m of [22, 23, 24]) G.read(slow(100, m)); assert.equal(G.read(slow(9000, 25)), null); assert.equal(G.read(slow(9000, 26)), null); assert.equal(G.read(slow(9000, 27)), "inc2");
});
test("a partner is rested by the same readings and used again after three good ones", () => {
  const { S, G } = make(), p = (value: number, m: number) => G.read(slow(value, m, { metric: "partner_failed_bp", partner: "payments" })); assert.equal(G.read(slow(9999, 1, { metric: "partner_failed_bp" })), null);   // no partner named
  p(6000, 1); p(6000, 2); assert.equal(G.route("payments", "RW", D + 2), true); const id = p(6000, 3)!; assert.equal(G.route("payments", "RW", D + 3), false); assert.equal(G.route("payments", "KE", D + 3), true); assert.equal(G.route("cards", "RW", D + 3), true);
  p(0, 4); p(0, 5); assert.equal(G.route("payments", "RW", D + 5), false); p(0, 6); assert.equal(G.route("payments", "RW", D + 6), true);
  S.confirm("eng", id, D + 7); assert.equal(G.route("payments", "RW", D + 7), false); S.update("eng", id, "resolved", D + 8); assert.equal(G.route("payments", "RW", D + 8), true);
});
test("a figure is the middle of real measurements of the last hour, or not measured yet", () => {
  const { G } = make(); for (const [i, ms] of [900, 300, 500, 700].entries()) G.measure("page_open", ms, D + i); assert.deepEqual(G.figures(D + 5)[0], { figure: "page_open", ms: null, at: null });
  G.measure("page_open", 400, D + 4); assert.deepEqual(G.figures(D + 5)[0], { figure: "page_open", ms: 500, at: D + 4 }); G.measure("page_open", 600, D + 5); assert.equal(G.figures(D + 5)[0]!.ms, 600);     // 300 400 500 600 700 900: of 500 and 600 the higher
  assert.equal(G.figures(D + 61)[0]!.ms, null); assert.equal(G.measure("page_open", 1.5, D + 6), false); assert.deepEqual(G.figures(D + 5).slice(1).map((x) => x.ms), [null, null]);     // at 61 only 4 of them are under an hour old
});
test("those who asked are told once per step, by their own way, and the webhook says nothing about people", () => {
  const { S, G } = make(), id = S.suggest("signal", { kind: "payments_waiting", services: ["pos"], countries: ["RW"], partner: "payments", state: "partly_down", at: D + 1 }).id!; S.follow("ama", "service", "pos", "email"); S.follow("ama", "country", "RW", "push"); S.follow("obi", "country", "KE", "bell"); assert.deepEqual(G.notices(id), []);
  S.confirm("eng", id, D + 2); assert.deepEqual(G.notices(id), [{ account: "ama", channel: "email", incident: id, kind: "payments_waiting", step: "investigating", state: "partly_down", works: ["offline", "cash", "queued"], stop: "service:pos" }]); assert.deepEqual(G.notices(id), []);
  S.update("eng", id, "resolved", D + 9); assert.equal(G.notices(id)[0]!.state, "normal"); assert.deepEqual(G.hook(id), { event: "status.incident", incident: id, kind: "payments_waiting", step: "resolved", state: "normal", services: ["lynkpos"], countries: ["RW"], at: D + 9 });
  S.unfollow("ama", "service", "pos"); S.unfollow("ama", "country", "RW"); assert.deepEqual(G.notices(id), []);
});
test("maps that do not load are suggested as partly down, and the maps kept on the device still work (MAP 66)", () => {
  const { S, G } = make(), m = (value: number, at: number) => G.read(slow(value, at, { metric: "map_source_failed_bp", services: ["map"] }));       // one piece in five failing is the line, not over it
  assert.equal(m(2000, 1), null); assert.equal(m(2001, 2), null); assert.equal(m(2001, 3), null); const id = m(2001, 4)!; assert.equal(S.incidents[0]!.kind, "map_source"); assert.equal(S.stateOf("map", "RW", D + 4), "normal", "only a person makes it public");
  S.confirm("eng", id, D + 5); assert.equal(S.stateOf("map", "RW", D + 5), "partly_down"); assert.deepEqual(stWorks("map_source"), ["offline", "cash", "kept_maps"]);
});
