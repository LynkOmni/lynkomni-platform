import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as L from "../src/location.js";

const vec = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/location.v1.json`, "utf8")) as {
  now: number; distances: { a: L.LocPlace; b: L.LocPlace; mm: number }[]; zones: { zone: L.LocZone; problems: string[] }[]; zone_list: L.LocZone[];
  inside: { p: L.LocPlace; zone: number; in: boolean }[]; off_line: { p: L.LocPlace; mm: number }[]; line: L.LocPlace[];
  refusals: { fix: L.LocFix; why: string | null }[];
  runs: { kind: L.LocKind; fixes: L.LocFix[]; states: [string, number, string][]; refused: unknown[]; zone: L.LocZone; moves: unknown[]; trips: unknown[]; idling: unknown[] }[];
  store: { subject: string; f: object; out: string }[]; see: { viewer: string; subject: string; f: object; out: string }[];
  report: { tier: "free"; moving: boolean; battery: number | null; sos: boolean; out: number }[];
  battery: { before: number | null; now: number; out: string | null }[]; silence: { every: number; gone: number; battery: number | null; out: string }[];
};

test("distances agree with the Python reference to the millimetre", () => {
  assert.ok(vec.distances.length > 100);
  for (const c of vec.distances) { assert.equal(L.locDistanceMm(c.a, c.b), c.mm, JSON.stringify(c)); assert.equal(L.locDistanceMm(c.b, c.a), c.mm); }
});

test("zones agree: problems, inside, and how far off a line", () => {
  for (const c of vec.zones) assert.deepEqual(L.locZoneProblems(c.zone), c.problems, JSON.stringify(c.zone));
  for (const c of vec.inside) assert.equal(L.locInZone(c.p, vec.zone_list[c.zone]!), c.in, JSON.stringify(c));
  for (const c of vec.off_line) assert.equal(L.locOffLineMm(c.p, vec.line), c.mm);
});

test("whole runs agree: what is kept, zone moves, trips and idling", () => {
  assert.ok(vec.runs.some((r) => r.trips.length > 1) && vec.runs.some((r) => r.moves.length > 0) && vec.runs.some((r) => r.idling.length > 0));
  for (const r of vec.runs) {
    const j = L.locJoin(r.fixes, r.kind, vec.now, 86_400);
    assert.deepEqual(j.kept.map((x) => [x.device, x.seq, x.state]), r.states);
    assert.deepEqual(j.refused, r.refused);
    assert.deepEqual(L.locZoneMoves(j.kept, r.zone, 600), r.moves);
    assert.deepEqual(L.locTrips(j.kept, r.kind), r.trips);
    assert.deepEqual(L.locIdling(j.kept, r.kind), r.idling);
  }
});

test("what is kept, who sees it, how often, battery and silence agree", () => {
  for (const c of vec.refusals) assert.equal(L.locRefuse(c.fix, vec.now, 86_400), c.why, JSON.stringify(c));
  for (const c of vec.store) assert.equal(L.locMayStore(c.subject, c.f), c.out, JSON.stringify(c));
  for (const c of vec.see) assert.equal(L.locMaySee(c.viewer, c.subject, c.f), c.out, JSON.stringify(c));
  for (const c of vec.report) assert.equal(L.locReportEvery(c.tier, c.moving, c.battery, c.sos), c.out, JSON.stringify(c));
  for (const c of vec.battery) assert.equal(L.locBatterySays(c.before, c.now), c.out, JSON.stringify(c));
  for (const c of vec.silence) assert.equal(L.locSilence(vec.now - c.gone, c.every, vec.now, c.battery), c.out, JSON.stringify(c));
  assert.equal(L.locKeepDays(365, 90), 90);
  assert.equal(L.locKeepDays(7), 7);
});
