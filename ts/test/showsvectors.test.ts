/** Events and cinema: the page and the cloud answer every act alike and end with the same orders, tickets and links (contract/vectors/shows.v1.json, core/shows.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveShows } from "../src/showlive.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/shows.v1.json", import.meta.url).pathname, "utf8")) as { people: Record<string, string>; days: { steps: { t: number; op: string; a: never[]; out: unknown }[]; end: unknown }[] };
for (const [n, d] of V.days.entries()) test(`day ${n + 1} of an organiser`, () => {
  let now = 0, c = 0; const S = new LiveShows(Object.entries(V.people).map(([id, role]) => ({ id, role })), () => now, { code: () => `K${++c}`, digest: (x) => `#${x}` });
  const door: Record<string, (...a: never[]) => unknown> = { add_event: S.addEvent, layout: S.layout, hold: S.hold, book: S.book, let_go: S.letGo, codes_of: S.codesOf, cancel: S.cancel, off: S.off, move: S.moveTo, choose: S.choose, give: S.give, ungive: S.ungive, take: S.take, scan: S.scan, gates: S.gates, gate_net: S.gateNet, most: S.most, people_in: S.peopleIn, sweep: S.sweep, taken: S.taken, free: S.free, add_plan: S.addPlan, end_plan: S.endPlan, season_seat: S.seasonSeat, buy: S.buy, book_pass: S.bookPass, cancel_pass: S.cancelPass, left: S.leftOn, add_snack: S.addSnack, end_snack: S.endSnack, hand: S.hand, split: S.split, join: S.join };
  d.steps.forEach((s, i) => { now = s.t; const r = door[s.op]!.apply(S, structuredClone(s.a)); assert.deepEqual(JSON.parse(JSON.stringify(r)), s.out, `${i} ${s.op} ${JSON.stringify(s.a).slice(0, 300)}`); });
  const end = { orders: [...S.orders.values()].map((o) => [o.id, o.state, o.total, o.customer, o.tickets, o.ask, o.give]), tickets: [...S.tickets.values()].map((t) => [t.id, t.seat, t.section, t.phase, t.price, t.owner, t.order, t.state, t.digest]), gives: [...S.gives.values()].map((g) => [g.id, g.state, g.taker]), passes: [...S.passes.values()].map((p) => [p.id, p.state, p.total, p.customer, p.seat, p.ends, p.lost]), events: [...S.events.values()].map((v) => [v.id, v.at, v.stopped, v.moved]), house: S.house }; assert.deepEqual(JSON.parse(JSON.stringify(end)), d.end);
  const free = [...S.events.values()].flatMap((v) => v.sections.map((x) => S.free(v.id, x.id))), all = { events: [...S.events.values()], orders: [...S.orders.values()], tickets: [...S.tickets.values()], gives: [...S.gives.values()], plans: [...S.plans.values()], passes: [...S.passes.values()], house: S.house }; S.load(structuredClone(all)); assert.deepEqual([...S.events.values()].flatMap((v) => v.sections.map((x) => S.free(v.id, x.id))), free, "what is kept elsewhere says the same");
});
