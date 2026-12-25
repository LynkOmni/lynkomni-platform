// LynkBooking with LynkMap and LynkCart (section 8): the way there, when to leave, and several people paying. Expected figures are worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MapLand } from "../src/mapplace.js";
import { MOTION_STREETS } from "../src/motionstreets.generated.js";
import { bwLeave } from "../src/bookleave.js";
import { BookWay } from "../src/bookway.js";
import { LiveBooking } from "../src/booklive.js";
import { LiveFind } from "../src/bookfind.js";
import { bcAct, bcDue, bcNumbers, bcPartPaid, bcShareLink, bcStart, bcInput } from "../src/bookcust.js";
import type { BcLook, BcWorld } from "../src/bookcust.js";
import { checkResult } from "../src/checks.js";
import { bfMessage } from "../src/bookfind.js";

const host = { t: { in: () => "", out: () => "", all: () => "" }, dark: () => false, locale: () => "en", font: "x", still: () => true };
const W = new BookWay(MOTION_STREETS, "2026-12-24", host);

test("the way follows real streets, is never shorter than the straight line and is refused where no road is near", () => {
  const a = [-1_284_300, 36_821_500] as const, b = [-1_278_100, 36_824_900] as const, walk = W.way(a, b, "walk", 0)!, car = W.way(a, b, "car", 0)!;
  assert.ok(walk.m >= W.away(a, b)); assert.ok(walk.line.length > 2); assert.equal(walk.steps.at(-1)!.do, "arrive");
  assert.ok(walk.s > car.s);                                                              // walking takes longer than driving
  assert.equal(W.way(a, [-1_100_000, 36_900_000], "walk", 0), null);                      // 19 km outside the area: no way, never a straight line
  assert.equal(W.way(a, b, "walk", 0), walk);                                             // asked again: the same answer, not worked out twice
  const names = W.streets().map((x) => x.name); assert.equal(new Set(names).size, names.length); assert.ok(names.includes("Biashara Street"));
  assert.ok(new MapLand({ world: '{"a":[],"l":[]}', towns: '{"z":[],"t":[]}', names: "", roads: "", streets: MOTION_STREETS, made: "2026-12-24" }, () => null).city().net.nodes.size > 1000);
});
test("the time to leave is rounded down to five minutes", () => {
  // start 19:00 = 68,400 s; 27 minutes = 1,620 s; 68,400 - 1,620 = 66,780 s = 18:33, down to 18:30 = 66,600 s
  assert.equal(bwLeave(68_400, 1_620), 66_600); assert.equal(bwLeave(68_400, 1_800), 66_600);
});

function town(long_hold_s: number) {
  let now = Date.UTC(2026, 11, 1, 9) / 1000, n = 0;
  const E = new LiveBooking([{ id: "o", role: "owner" }], () => now, { code: () => `CODE${++n}`, digest: (x) => `#${x}` }), place = E.addPlace("P", "UTC", "o").id!, room = E.addUnit({ place, name: "1", kind: "room", fits: 4, hours: null, by: "o" }).id!;
  const id = E.addService({ place, name: "H", way: "nights", kind: "stay", price: 6500, currency: "USD", needs: [[room]], rule: "flexible", long_hold_s, by: "o" } as unknown as Parameters<LiveBooking["addService"]>[0]).id!;
  const F = new LiveFind(E); F.listings.push({ id: "h", svc: "hotel", service: id, name: "H", handle: "h", metres: null, stars: { n: 0, tenths: null }, source: "direct", checked: true, needs: [] });
  const w: BcWorld = { F, me: "me", online: true, decimals: 2, currency: "USD", codes: new Map(), alerts: true, open: () => true, map: null, stay: null, trips: "", linkCode: () => "secret" };
  const L = { t: (k: string) => k, lang: "en", locale: "en" } as unknown as BcLook, S = bcStart(), codes = new Map<string, string>(), act = (a: string) => bcAct(S, w, a, L, codes, Number);
  act("item:h~2026-12-10"); const r = act("pay") as { booking: string };
  return { S, w, E, act, id: r.booking, pass: (s: number) => { now += s; } };
}
test("three people share 65.00 exactly, the place is kept for a day, and only the last part gives the ticket", () => {
  const { S, w, E, act, id } = town(86_400); S.shareN = 3; act(`share:${id}`);
  // 6500 / 3 = 2166 and 2 left over: 2167 + 2167 + 2166 = 6500
  const x = S.shares[id]!; assert.deepEqual(x.parts.map((p) => p.amount), [2167, 2167, 2166]); assert.equal(x.kind, "collect");
  assert.equal(E.get(id)!.until! - E.get(id)!.made, 86_400); assert.equal(bcDue(S, w, id), 2167); assert.equal(bcShareLink(x), "https://pay.lynkomni.com/link#secret");
  assert.equal(bcPartPaid(S, w, id, "1", "a").code, undefined); assert.equal(E.get(id)!.state, "held");
  assert.equal(bcPartPaid(S, w, id, "1", "a").ok, true); assert.equal(E.paidIn(E.get(id)!), 2167);        // the same answer twice changes nothing
  assert.equal(bcPartPaid(S, w, id, "1", "b").ok, false); assert.equal(bcPartPaid(S, w, id, "9", "c").ok, false);
  bcPartPaid(S, w, id, "2", "d"); assert.equal(E.get(id)!.state, "held");
  assert.ok(bcPartPaid(S, w, id, "3", "e").code!.startsWith("CODE")); assert.equal(E.get(id)!.state, "confirmed");
});
test("not everyone paid in time: the place goes free and all that was paid is owed back", () => {
  const { S, w, E, act, id, pass } = town(86_400); S.shareN = 2; act(`share:${id}`); bcPartPaid(S, w, id, "1", "a"); pass(86_401); E.tick();
  assert.equal(E.get(id)!.state, "released"); assert.equal(E.get(id)!.owed_back, 3250);                    // 6500 / 2
});
test("a business that allows no long hold keeps the place ten minutes, and nobody else can keep or share it", () => {
  const { S, w, E, act, id, pass } = town(0); assert.equal(E.keep(id, "other").ok, false); S.shareN = 1; act(`share:${id}`);
  assert.equal(S.shares[id]!.kind, "pay_link"); assert.deepEqual(S.shares[id]!.parts.map((p) => p.amount), [6500]);
  assert.equal(E.get(id)!.until! - E.get(id)!.made, 600); act(`share:${id}`); assert.equal(Object.keys(S.shares).length, 1);
  pass(601); assert.equal(E.keep(id, "me").why, "hold_over"); assert.equal(w.F.book.get(id)!.id, id);
});
test("what one business offers at one spot shares a number on the map", () => {
  const row = (lat: number) => ({ listing: { at: [lat, 1] } }) as unknown as Parameters<typeof bcNumbers>[0][number];
  assert.deepEqual(bcNumbers([row(5), row(7), row(5), row(9)]), [1, 2, 1, 3]);
});
test("LynkCheck says what an outcome means, and a sign in a message is only please check", () => {
  assert.equal(checkResult("booking.business", "waiting"), "waiting"); assert.equal(checkResult("booking.ticket", "used"), "not_passed");
  assert.equal(checkResult("booking.message", bfMessage("Pay at pay.example/x now").length ? "signs" : "no_sign"), "please_check");
});

test("a chooser takes only what it offers: nothing else a page says goes back into it (code scan, 25 December 2026)", () => {
  const { S, w } = town(86_400), bad = '2026-12-10"><b id="in">x</b>', L = { t: (k: string) => k, lang: "en", locale: "en" } as unknown as BcLook;
  bcInput(S, w, "date", "2026-12-11"); assert.equal(S.ask.date, "2026-12-11"); bcInput(S, w, "date", bad); assert.equal(S.ask.date, "");
  bcInput(S, w, "svc", "hotel"); assert.equal(S.ask.svc, "hotel"); bcInput(S, w, "svc", bad); assert.equal(S.ask.svc, "");
  const was = S.ask.sort; bcInput(S, w, "sort", bad); assert.equal(S.ask.sort, was);
  bcAct(S, w, `item:h~${bad}`, L, new Map(), Number); assert.equal(String(S.ask.date).includes("<"), false);
});
