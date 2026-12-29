import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pmPlaceSays } from "../src/permissions.js";
import type { AccessState, PlaceFix } from "../src/permissions.js";
import { MapWhere } from "../src/mapwhere.js";
import type { MwDoor } from "../src/mapwhere.js";
import { msCut, msDaylight, msOld, msOpen } from "../src/mapsave.js";
import type { MsArea } from "../src/mapsave.js";
import { MapMore } from "../src/mapmore.js";
import type { MxHost } from "../src/mapmore.js";
import { MpNet } from "../src/mapnet.js";
import { LiveMap } from "../src/maplive.js";
import { mpSun } from "../src/mapgeo.js";
import type { LocPlace } from "../src/location.js";

const wait = async (): Promise<void> => { await new Promise((r) => setTimeout(r, 0)); };
test("what is said about a missing or rough position agrees with the Python reference", () => {
  const v = (JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/permissions.v1.json`, "utf8")) as { place: string[] }).place; assert.ok(v.length >= 600);
  for (const x of v) { const [s, e, a, p, b, w, out] = x.split("|") as [AccessState, string, string, string, string, "always" | "while_using", string]; assert.equal(pmPlaceSays(s, Number(e) as 0 | 1 | 2 | 3, a === "None" ? null : Number(a), p === "1", b === "1", w), out, x); }
});
test("the position is asked for only by a tap, and each reason it is missing is told apart", async () => {
  let state: AccessState = "ask", need: "use" | "instead" = "instead", on: (f: PlaceFix) => void = () => undefined, bad: (e: 1 | 2 | 3) => void = () => undefined, asked = 0, off = 0; const said: string[] = [];
  const door: MwDoor = { need: async () => { asked++; return need; }, state: async () => state, watch: (a, b) => { on = a; bad = b; return () => { off++; }; } }, w: MapWhere = new MapWhere(() => door, () => { said.push(w.says); });
  assert.equal(w.says, "off"); assert.equal(asked, 0);
  await w.find(); assert.equal(w.says, "refused"); state = "blocked"; await w.find(); assert.equal(w.says, "blocked"); state = "allowed"; await w.find(); assert.equal(w.says, "switched_off");
  need = "use"; await w.find(); on({ t: 1, at: [1, 2], acc_m: 900, speed_mms: null }); assert.equal(w.says, "rough"); assert.ok(w.near && !w.guides); on({ t: 2, at: [1, 2], acc_m: 60, speed_mms: null }); assert.ok(w.guides);
  bad(2); await wait(); assert.equal(w.says, "switched_off"); assert.equal(w.fix, null); w.stop(); assert.equal(off, 1); on({ t: 3, at: [1, 2], acc_m: 5, speed_mms: null }); assert.equal(w.says, "off");      // after stopping, nothing is heard
  assert.equal(asked, 4);
});

/** A small town by hand: a square of four crossings 1,112 m apart (a hundredth of a degree), one street one way. */
const net = (): MpNet => new MpNet([{ id: 1, at: [0, 0] }, { id: 2, at: [0, 10_000] }, { id: 3, at: [10_000, 10_000] }, { id: 4, at: [10_000, 0] }, { id: 5, at: [50_000, 50_000] }], [{ id: "a", a: 1, b: 2, kind: "main", name: "Lake Road" }, { id: "b", a: 2, b: 3, kind: "street", oneway: true }, { id: "c", a: 3, b: 4, kind: "street", name: "Lake Road" }, { id: "d", a: 4, b: 1, kind: "street" }, { id: "e", a: 3, b: 5, kind: "main" }], 1_798_000_000);
test("MAP-21: with location off a person searches, plans and saves an area with no prompt; then starts, sees why, switches it on and keeps the route", async () => {
  const N = net(), cut = msCut(N, { south: -1_000, north: 11_000, west: -1_000, east: 11_000 }, "Lake", 1_798_100_000, 30_000) as MsArea;
  assert.equal(cut.roads, 4);                                                     // the road that leaves the area stays behind
  const K = msOpen(cut); assert.equal(K.made, 1_798_000_000); const near = (p: LocPlace): number => K.nearest(p, "car")!.node, r = K.route({ from: near([0, 0]), to: near([10_000, 10_000]), mode: "car", at: 0 });
  assert.ok(r.ok); assert.ok(Math.abs(r.m - 2_224) < 10);                          // two sides of 1,112 m each, from the saved area alone
  const L = new LiveMap([{ id: "me", role: "owner" }], "free", () => 1_798_100_000, { digest: (s) => s, code: () => "" }); L.add({ kind: "home", name: "Grace's house", at: [0, 0], landmark: "Blue gate", by: "me" }); assert.equal(L.search("blu gate", null)[0]!.place!.name, "Grace's house");
  let asked = 0, state: AccessState = "allowed", need: "use" | "instead" = "instead", on: (f: PlaceFix) => void = () => undefined; const w = new MapWhere(() => ({ need: async () => { asked++; return need; }, state: async () => state, watch: (a) => { on = a; return () => undefined; } }), () => undefined);
  assert.equal(asked, 0); await w.find(); assert.equal(w.says, "switched_off"); assert.ok(!w.guides);
  need = "use"; await w.find(); on({ t: 1, at: [0, 0], acc_m: 8, speed_mms: 0 }); assert.ok(w.guides); assert.ok(r.ok && Math.abs(r.m - 2_224) < 10); state = "allowed";
});
test("a saved area says when it is old, is refused when too large, and names an empty one", () => {
  const N = net(), b = { south: -1_000, north: 11_000, west: -1_000, east: 11_000 }; assert.equal(msCut(N, b, "x", 0, 50), "too_large"); assert.equal(msCut(N, { south: 90, north: 99, west: 90, east: 99 }, "x", 0, 9_999), "empty");
  assert.ok(!msOld({ saved: 0 }, 30 * 86_400)); assert.ok(msOld({ saved: 0 }, 31 * 86_400));
});
test("when to leave to arrive in daylight, worked by hand", () => {
  const sun = (t: number): number => (t % 86_400 >= 21_600 && t % 86_400 < 64_800 ? 30 : -30);      // light from 06:00 to 18:00
  assert.deepEqual(msDaylight(72_000, 7_200, sun), { from: 86_400 + 14_400, to: 86_400 + 57_300 });  // it is 20:00, the road takes 2 h: from 04:00, at the latest 15:55 the next day
  assert.deepEqual(msDaylight(0, 3_600, () => -30), null); assert.ok(msDaylight(1_798_099_461, 3_600, (t) => mpSun([-1_284_100, 36_821_900], t)));
});

const host = (kept: Record<string, string>, box = { south: -1_000, north: 11_000, west: -1_000, east: 11_000 }): { h: MxHost; L: LiveMap } => {
  const L = new LiveMap([{ id: "me", role: "owner" }], "pro", () => 1_798_100_000, { digest: (s) => s, code: () => "" }), P: { name: string; at: LocPlace }[] = [{ name: "A", at: [0, 0] }, { name: "B", at: [0, 10_000] }, { name: "C", at: [10_000, 10_000] }, { name: "D", at: [10_000, 0] }];
  return { L, h: { hours: (p) => p.hours, today: () => 1, weekday: (n) => `d${n}`, clock_min: (m) => `${m}`, route: () => undefined, print: () => undefined, t: (k, v) => (v ? `${k}${JSON.stringify(v)}` : k), esc: (s) => s, link: (c) => `#${c}`, locale: () => "en", now: () => 1_798_100_000, live: L, km: (m) => `${m} m`, long: (s) => `${s} s`, pace: (x) => `${x}`, money: () => "KES", clock: (t) => `${t}`, btn: (a, x) => `[${a}|${x}]`, field: () => "", select: () => "", typed: {}, me: () => [0, 0], seconds: (a, b) => Math.round((Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) / 10), net, road: () => "a", roadName: () => "Lake Road", box: () => box, look: () => undefined, find: () => undefined, mark: (s) => `#${s}`, keep: (k, v) => { kept[k] = v; }, kept: (k) => kept[k] ?? null, places: P } };
};
test("sharing where I am ends in one tap, a meeting waits for every yes, and the fairest place is the one with the shortest longest trip", () => {
  const { h, L } = host({}), M = new MapMore(h); M.act("share", "900", ""); assert.match(M.html(), /mp_sm_need/); M.act("seer", "Amina", ""); M.act("share", "900", ""); assert.match(M.html(), /mp_s_on[\s\S]*mp_sm_only/); assert.ok(L.whereIs("s1")); M.act("unshare", "", ""); assert.equal(L.whereIs("s1"), null);
  M.act("meet", "", ""); M.act("yes", "Amina", ""); assert.doesNotMatch(M.html(), /mp_t_at/); M.act("yes", "Paul", ""); assert.match(M.html(), /mp_t_at\{"place":"A","time":"1000 s"\}/);      // me at A, Amina at B, Paul at D: at A the longest is 1,000 s; at B, C and D someone needs 2,000 s
});
test("places, lists and saved areas come back; history starts off and is forgotten on request", () => {
  const kept: Record<string, string> = {}, a = host(kept), M = new MapMore(a.h); a.L.add({ kind: "home", name: "Home", at: [5, 5], landmark: "Blue gate", by: "me" }); a.h.typed["list"] = "Weekend"; M.act("list", "", ""); M.act("in", "0", a.L.places[0]!.id); M.act("area", "", "");
  const b = host(kept), N = new MapMore(b.h); assert.equal(b.L.places[0]!.name, "Home"); assert.match(N.html(), /Weekend/); assert.equal(N.areas.length, 1);
  M.arrived("Home", [5, 5]); assert.equal(M.history.items.length, 0); M.act("keep", "", ""); M.arrived("Home", [5, 5]); assert.equal(M.history.items.length, 1); M.act("forget", "all", ""); assert.equal(M.history.items.length, 0);
});
test("measuring, road news from a phone nearby, and a hidden home", () => {
  const { h, L } = host({}), M = new MapMore(h); assert.equal(M.tap([0, 0]), false); M.act("measure", "", ""); for (const p of [[0, 0], [0, 10_000], [10_000, 10_000]] as LocPlace[]) M.tap(p); assert.match(M.html(), /22(19|2\d) m/);
  M.act("hear", "", ""); assert.match(M.html(), /mp_d_got/); assert.equal(L.news().length, 1); M.act("hear", "", ""); assert.equal(L.news().length, 1);
  L.add({ kind: "home", name: "Home", at: [5, 5], landmark: "Blue gate", by: "me" }); const id = L.places[0]!.id; M.act("hide", id, ""); assert.equal(L.shown().length, 0); assert.equal(L.search("home", null).length, 0); M.act("hide", id, ""); assert.equal(L.shown().length, 1);
});
test("a list says what is open at the day and hour asked, open ones first, past midnight too", () => {
  const { h, L } = host({}), M = new MapMore(h); const a = L.add({ kind: "home", name: "Late bar", at: [1, 1], by: "me", hours: [{ day: 1, open: 1200, close: 1560 }] } as never), b = L.add({ kind: "home", name: "Shop", at: [2, 2], by: "me", hours: [{ day: 1, open: 480, close: 1080 }] } as never), c = L.add({ kind: "home", name: "Hill", at: [3, 3], by: "me" }); h.typed["list"] = "Trip"; M.act("list", "", ""); for (const x of [a, b, c]) M.act("in", "0", x.id!);
  M.act("lopen", "0", ""); assert.equal(M.choose("x-lhour", "10"), true); const order = (): string => [...M.html().slice(M.html().indexOf("mpThen0")).matchAll(/<b>([^<]+)<\/b><small>(\w+)/g)].slice(0, 3).map((x) => `${x[1]} ${x[2]}`).join(", ");
  assert.equal(order(), "Shop mp_lo_open, Hill mp_h_unknown, Late bar mp_lo_closed"); M.choose("x-lhour", "1"); M.choose("x-lday", "2"); assert.equal(order(), "Late bar mp_lo_open, Hill mp_h_unknown, Shop mp_lo_closed"); assert.equal(M.choose("other", "1"), false);
});
