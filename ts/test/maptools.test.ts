/** The settings every map shares (ts/src/maptools.ts, MAP): measuring, heat, layers, near me, areas for no internet and replay. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MapOffer, mtCrosses, MapTools, mtCellFor, mtHeat, mtShown } from "../src/maptools.js";
import { mwLand } from "../src/mapworld.js";
import type { LocPlace } from "../src/location.js";

const T = (k: string, v?: Record<string, string | number>): string => (v ? `${k}${JSON.stringify(v)}` : k), btn = (a: string, x: string, o?: { on?: boolean }): string => `[${a}|${x}${o?.on ? "|on" : ""}]`;
const base = { t: T, esc: (s: string) => s, locale: () => "en", km: (m: number) => `${m} m`, btn };

test("a heat square with fewer than five is never shown, and only their number is told", () => {
  const four: LocPlace[] = Array.from({ length: 4 }, () => [1_000, 1_000]), twenty: LocPlace[] = Array.from({ length: 20 }, () => [9_000, 1_000]), five: LocPlace[] = Array.from({ length: 5 }, () => [17_000, 1_000]);
  const s = mtShown(mtHeat([...four, ...twenty, ...five])); assert.equal(s.squares.length, 2); assert.equal(s.left_out, 1); assert.deepEqual(s.squares.map((x) => x.dark), [5, 2], "20 of 20 is the darkest; 5 of 20 is a quarter: 1.25, so step 2");
  assert.equal(mtShown(mtHeat([[1_000, 1_000]], 4_000, [30])).squares.length, 1, "one place may stand for thirty answers"); assert.deepEqual(mtShown([]), { squares: [], left_out: 0 });
  assert.equal(mtCellFor(64_000), 4_000); assert.equal(mtCellFor(64_001), 8_000); assert.equal(mtCellFor(360_000_000), 32_768_000);
});

test("measuring counts the points and the area, and stops when it is put away", () => {
  let kept: string | null = null, seen: LocPlace | null = null; const net = mwLand().city().net, h = { ...base, now: () => 1_800_000_000, net: () => net, box: () => ({ south: -1_290_000, north: -1_280_000, west: 36_815_000, east: 36_830_000 }), look: (at: LocPlace) => { seen = at; }, keep: (_k: "areas", v: string) => { kept = v; }, kept: () => kept, places: [{ name: "Centre", at: [-1_285_000, 36_822_000] as LocPlace }] };
  const M = new MapTools(h); assert.equal(M.tap([0, 0]), false); M.act("measure", ""); for (const p of [[0, 0], [0, 10_000], [10_000, 10_000], [10_000, 0]] as LocPlace[]) assert.ok(M.tap(p));
  assert.match(M.measureHtml(), /3336 m|333\d m/, "three sides of 1,112 m"); assert.match(M.measureHtml(), /1\.24 km²/, "1.112 km x 1.112 km"); M.act("undo", ""); assert.equal(M.points.length, 3); M.act("clear", ""); assert.equal(M.points.length, 0); assert.equal(M.measuring, false);
  M.act("area", ""); assert.equal(M.saved.length, 1); assert.ok(M.told); const other = new MapTools(h); assert.equal(other.saved.length, 1, "kept on one map, there on the other"); other.act("see", "0"); assert.ok(seen); other.act("drop", "0"); M.again(); assert.equal(M.saved.length, 0);
});

test("near me only after the person asked; layers go off and on; a gap in a trip is said, never drawn", () => {
  let me: LocPlace | null = null; const O = new MapOffer({ ...base, me: () => me, clock: (t) => `t${t}`, when: (t) => `d${t}` }), marks = [{ at: [0, 20_000] as LocPlace, name: "Far", act: "p:far" }, { at: [0, 10_000] as LocPlace, name: "Close", act: "p:close" }];
  assert.ok(!O.html({}, marks).includes("Far"), "nothing is offered that the service did not give"); O.act("near", ""); assert.ok(!O.html({ near: true }, marks).includes("Close")); me = [0, 0]; const h = O.html({ near: true }, marks); assert.ok(h.indexOf("Close") < h.indexOf("Far")); assert.ok(h.includes("1112 m") || h.includes("1113 m"));
  assert.ok(O.shows("zones")); O.act("layer", "zones"); assert.ok(!O.shows("zones")); assert.ok(O.shows()); O.act("layer", "zones"); assert.ok(O.shows("zones"));
  const o = { replay: { track: [{ t: 0, at: [0, 0] as LocPlace, acc_m: 5 }, { t: 100, at: [0, 1_000] as LocPlace, acc_m: 5 }, { t: 5_000, at: [0, 9_000] as LocPlace, acc_m: 5 }], gap_s: 600, say: () => "10 km/h" } };
  assert.equal(O.moment(o), null); O.at = 50; assert.deepEqual(O.moment(o)!.at, [0, 500]); assert.ok(O.saysHtml(o).includes("mp_worked")); O.at = 100; assert.ok(O.saysHtml(o).includes("10 km/h")); O.at = 2_000; assert.equal(O.moment(o)!.at, null); assert.ok(O.saysHtml(o).includes("mp_unknown"));
});

test("road news: the newest first, who says so, and gone from the map when it is switched off", () => {
  const O = new MapOffer({ ...base, me: () => null, clock: (t) => `t${t}`, when: (t) => `d${t}` }), o = { news: [{ at: [1, 2] as LocPlace, kind: "flood" as const, t: 5, sure: false }, { at: [3, 4] as LocPlace, kind: "closed" as const, t: 9, sure: true }] }, h = O.html(o, []);
  assert.ok(h.indexOf("mp_r_closed") < h.indexOf("mp_r_flood")); assert.ok(h.includes('mp_news_sure{"time":"d9"}')); assert.ok(h.includes('mp_news_one{"time":"d5"}')); assert.ok(h.includes('data-near="3,4"'));
  O.act("news", ""); assert.equal(O.road, false); assert.ok(!O.html(o, []).includes("mp_r_flood")); assert.ok(!O.html({}, []).includes("mp_news"));
});

test("a person's own area: named, never crossing itself, kept beside the maps for no internet, and all in it chosen with one press", () => {
  let kept: string | null = JSON.stringify([{ name: "Town", box: { south: 0, north: 1, west: 0, east: 1 }, saved: 1, roads: 2, text: "x" }]); let shown = 0; const net = mwLand().city().net, h = { ...base, now: () => 1_800_000_000, net: () => net, box: () => ({ south: 0, north: 1, west: 0, east: 1 }), look: () => undefined, fit: (p: readonly LocPlace[]) => { shown = p.length; }, keep: (_k: "areas", v: string) => { kept = v; }, kept: () => kept, places: [] };
  const M = new MapTools(h), items = [{ id: "in", at: [5_000, 5_000] as LocPlace }, { id: "on", at: [6_000, 4_000] as LocPlace }, { id: "out", at: [15_000, 5_000] as LocPlace }];
  M.act("draw", ""); for (const p of [[0, 0], [10_000, 10_000], [10_000, 0], [0, 10_000]] as LocPlace[]) M.tap(p); assert.ok(mtCrosses(M.points)); M.act("dsave", ""); assert.ok(M.drawHtml().includes("mp_d_name")); M.name = " North "; M.act("dsave", ""); assert.ok(M.drawHtml().includes("mp_d_cross")); assert.equal(M.drawn.length, 0);
  M.points = [[0, 0], [0, 10_000], [10_000, 10_000], [10_000, 0]]; assert.equal(mtCrosses(M.points), false); M.act("dsave", ""); assert.equal(M.drawn[0]!.name, "North"); assert.equal(M.drawing, false); assert.equal(M.measuring, false);
  assert.ok(M.drawnHtml({ items, act: "p:cust" }).includes('data-act="p:cust:in+on"')); assert.ok(M.drawnHtml({ items, act: "p:cust" }).includes('mp_d_n{"n":"2"}')); assert.ok(!M.drawnHtml({ items }).includes("mp_d_all")); M.act("dsee", "0"); assert.equal(shown, 4);
  const other = new MapTools(h); assert.equal(other.drawn.length, 1); assert.equal(other.saved.length, 1, "the map for no internet is still there"); other.act("ddrop", "0"); M.again(); assert.equal(M.drawn.length, 0); assert.equal(M.saved.length, 1);
});
