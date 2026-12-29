import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { APL_LEAST_M, APL_MOST_M, APL_ROUGH_M, APL_START_M, AttendPlace, aplBook, aplProblem, aplRead, aplSays } from "../src/attendplace.js"; import type { LocPlace } from "../src/location.js"; import type { MwDoor } from "../src/mapwhere.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/attendplace.v1.json", import.meta.url).pathname, "utf8"));
test("the same answers as the reference", () => {
  assert.deepEqual(V.numbers, { least_m: APL_LEAST_M, most_m: APL_MOST_M, start_m: APL_START_M, rough_m: APL_ROUGH_M });
  for (const c of V.says) assert.equal(aplSays(c.door, c.radius_m, c.at, c.acc_m), c.says); for (const c of V.problems) assert.equal(aplProblem(c.at, c.radius_m), c.problem);
});
const said = (P: AttendPlace, a: string): string => { P.act(a); return P.tell()!.text; };
const DOOR: LocPlace = [4_051_100, 9_767_900];
function made(at: LocPlace, acc: number, need: "use" | "no" = "use", may = true) {
  let stops = 0; const sent: string[] = []; const door = { need: async () => need, state: async () => "allowed", watch: (on: (f: unknown) => void) => { on({ t: 1, at, acc_m: acc, speed_mms: null }); return () => { stops++; }; } } as unknown as MwDoor;
  const P = new AttendPlace({ t: (k) => k, ns: "ap", slot: "ap", places: aplBook(), root: () => null, draw: () => { /* */ }, may: () => may, who: () => "ama", now: () => 5, clock: () => "08:00", devices: () => [{ id: "d1", name: "Front door" }], mine: () => "d1", door: () => door, send: (d, s) => { sent.push(`${d} ${s}`); } });
  return { P, sent, stops: () => stops };
}
test("a device is read once, only the answer is kept, and the reading stops", async () => {
  const m = made(DOOR, 8); await m.P.check(); assert.equal(m.P.tell()!.text, "wm_at_none"); m.P.sample([["Harbour", DOOR, 50]]); await m.P.check(); assert.deepEqual(m.sent, ["d1 there"]); assert.equal(m.stops(), 2);
  assert.ok(!JSON.stringify([...m.P.said]).includes("9767900")); assert.match(m.P.html(), /wm_at_s_there/);
  const far = made([4_100_000, 9_767_900], 8); far.P.sample([["Harbour", DOOR, 50]]); await far.P.check(); assert.equal(far.P.tell()!.text, "Front door: wm_at_s_away");
  const no = made(DOOR, 8, "no"); no.P.sample([["Harbour", DOOR, 50]]); await no.P.check(); assert.equal(no.P.tell()!.text, "wm_at_failed"); assert.equal(no.P.said.size, 0);
});
test("any door of the business counts", () => { const { P } = made(DOOR, 8); P.sample([["Hill", [4_100_000, 9_767_900], 50], ["Harbour", DOOR, 50]]); assert.equal(P.answer({ at: DOOR, acc_m: 8 }), "there"); });
test("a door is put where the manager stands, never by staff and never from a rough reading", async () => {
  const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
  const m = made(DOOR, 8); assert.equal(said(m.P, "ap:here"), "wm_why_place"); m.P.input("ap:sname", "Harbour"); m.P.input("ap:sradius", "40"); m.P.act("ap:here"); await tick(); assert.deepEqual(m.P.doors, [{ place: "Harbour", radius: 40, by: "ama" }]);
  const rough = made(DOOR, 400); rough.P.input("ap:sname", "Harbour"); rough.P.act("ap:here"); await tick(); assert.equal(rough.P.tell()!.text, "wm_at_failed"); assert.equal(rough.P.doors.length, 0);
  const staff = made(DOOR, 8, "use", false); staff.P.input("ap:sname", "Harbour"); assert.equal(said(staff.P, "ap:site"), "fd_ask_manager"); assert.equal(staff.P.doors.length, 0);
  m.P.input("ap:sname", "Harbour"); m.P.input("ap:sradius", "5"); assert.equal(said(m.P, "ap:site"), "wm_why_radius");
});
test("a device that gives no place is not waited for without end", async () => { const d = { need: async () => "use", state: async () => "allowed", watch: () => () => { /* */ } } as unknown as MwDoor; assert.equal(await aplRead(d, 10), null); });
