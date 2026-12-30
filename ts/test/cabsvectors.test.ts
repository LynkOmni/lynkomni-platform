/** Local rides and airport transfers: the page and the cloud answer every act alike and end with the same rides, drivers and transfers (contract/vectors/cabs.v1.json, core/cabs.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveCabs } from "../src/cablive.js";
import type { CbDriver } from "../src/cablive.js";
import { CabWays } from "../src/cabways.js";
import { LiveTransfers } from "../src/xferlive.js";

type Any = Record<string, unknown>;
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/cabs.v1.json", import.meta.url).pathname, "utf8")) as { people: Record<string, string>; days: { zone: string; ways: [string, string, number, number][]; steps: { t: number; op: string; a: never[]; out: unknown }[]; end: Any }[] };
for (const [n, d] of V.days.entries()) test(`day ${n + 1} of a taxi desk in ${d.zone}`, () => {
  let now = 0, c = 0; const M = new CabWays(), way = (a: string, b: string) => M.way(a, b), C = new LiveCabs(Object.entries(V.people).map(([id, role]) => ({ id, role })), () => now, { currency: "", fares: [], law_most_bp: null, own_most_bp: 0, detour_most_bp: 0, free_cancel_s: 0, cancel_fee: 0 }, way), X = new LiveTransfers(() => now, way, () => `K${++c}`), no = { ok: false, why: "not_allowed" }, may = (by: string, what: "set_up" | "desk" | "see", f: () => unknown): unknown => (C.may(by, what) ? f() : no); X.next = () => C.next("x"); C.ownCar = (i) => X.cars.get(i)?.own === true; for (const [a, b, m, s] of d.ways) M.set(a, b, m, s);
  const door: Record<string, (...a: never[]) => unknown> = {
    ride_along: (x: Parameters<LiveTransfers["rideAlong"]>[0], zone: string) => X.rideAlong(x, C.rules.shuttle ?? [], zone), runs: (zone: string) => X.runs(C.rules.shuttle ?? [], zone),
    rate: C.rate, thanks: C.thanks, liked: C.liked, split: C.split, split_in: C.splitIn, set_rules: C.setRules, ask: C.ask, use_credit: C.useCredit, match: C.match, drop: C.driverDrops, cancel_fee: C.cancelFee, cancel: C.cancel, at_door: C.atDoor, start: C.start, end: C.end, closed_road: C.closedRoad, lose: C.lose, lost_seen: C.lostSeen, bring: C.bring, lost_back: C.lostBack, say: C.say, answered: C.answered, change: C.change, agree: C.agree, cash: C.cash, worked: C.worked, can: C.can, looked: C.looked, back_on: C.backOn, move: C.move, face: C.face, paper: C.paper,
    add_driver: (x: CbDriver, by: string) => may(by, "set_up", () => ({ ok: true, id: C.addDriver({ ...x, papers: new Map() }) })), add_xcar: (x: { id: string; at: string }, by: string) => may(by, "set_up", () => { C.number++; X.addCar(x); return { ok: true, id: x.id }; }), x_book: X.book.bind(X), x_paid: X.paid.bind(X), x_fee: X.cancelFee.bind(X), x_cancel: X.cancel.bind(X), x_agree: X.agree.bind(X), x_go: (i: string, w: "done", by: string) => may(by, "see", () => X.go(i, w)), snow: X.snow.bind(X),
    x_flight: (i: string, lands: number, air: string) => { const t = X.trips.get(i)!; return X.flight(i, lands, air, (a, b) => { const w = way(a, b); return w ? Math.round((t.price * w.m) / Math.max(1, way(t.from, t.to)!.m)) : 0; }); },
  };
  d.steps.forEach((s, i) => { now = s.t; const r = door[s.op]!.apply(C, structuredClone(s.a)); assert.deepEqual(JSON.parse(JSON.stringify(r)), s.out, `${i} ${s.op} ${JSON.stringify(s.a).slice(0, 300)}`); });
  C.sweep(); assert.deepEqual(JSON.parse(JSON.stringify({ rides: [...C.rides.values()].map((r) => [r.id, r.state, r.driver, r.arrives, r.price.total, r.credit, r.hold, r.there ?? null, r.split ?? null, r.steps.map((x) => x.what)]), drivers: [...C.drivers.values()].map((x) => [x.id, x.at, x.free_at, x.idle_since, x.stopped]), trips: [...X.trips.values()].map((t) => [t.id, t.state, t.car, t.at, t.from, t.price, t.paid, t.code]), credits: Object.fromEntries([...C.credits].filter(([, x]) => x)) })), d.end);
});
