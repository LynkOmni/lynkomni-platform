/** The map is never down (MAP 66). The fingerprint here is the text turned round. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MapSources } from "../src/mapsource.js";
import type { MsDoor, MsKept } from "../src/mapsource.js";

const print = (x: string): string => [...x].reverse().join(""), never = (): Promise<void> => new Promise(() => undefined), list = { day: "2026-12-26", pieces: { a: print("streets a"), b: print("streets b") } };
const door = (id: string, f: (p: string) => string | null | Promise<string | null>): MsDoor & { asked: number } => { const d = { id, asked: 0, async get(p: string) { d.asked++; return f(p); } }; return d; }, good = (p: string): string => `streets ${p}`;
const out = (): never => { throw new Error("no answer"); };
test("the second source takes over, the first rests longer each time and comes back by itself", async () => {
  let t = 1000, down = true; const one = door("one", (p) => (down ? out() : good(p))), two = door("two", good), m = new MapSources([one, two], list, print, () => null, () => t, never);
  assert.deepEqual([(await m.piece("a"))!.from, (await m.piece("b"))!.from, one.asked], ["two", "two", 1], "a resting source is not asked");
  assert.deepEqual(m.status(0), { state: "second", fails: { one: 1 } }); t += 60; await m.piece("a"); assert.equal(one.asked, 2); t += 60; await m.piece("a"); assert.equal(one.asked, 2, "now it rests 120 s"); t += 60; down = false;
  assert.equal((await m.piece("a"))!.from, "one"); assert.deepEqual(m.status(t), { state: "well", fails: {} });
});
test("a broken or a slow answer never reaches the map", async () => {
  const bad = door("one", () => "another map"), two = door("two", good); assert.equal((await new MapSources([bad, two], list, print, () => null, () => 0, never).piece("a"))!.text, "streets a");
  const slow = door("one", () => new Promise(() => undefined)); let first = true; const s = new MapSources([slow, two], list, print, () => null, () => 0, () => { if (first) { first = false; return Promise.resolve(); } return never(); });
  assert.equal((await s.piece("a"))!.from, "two"); assert.deepEqual(s.status(0).fails, { one: 1 });
});
test("with neither, the kept piece shows with its own day; the same piece is never fetched twice; an older list never replaces a newer", async () => {
  const kept: Record<string, MsKept> = { a: { text: "streets a, last week", day: "2026-12-19" }, b: { text: "streets b", day: "2026-12-19" } }, one = door("one", out), two = door("two", out), m = new MapSources([one, two], list, print, (p) => kept[p] ?? null, () => 0, never);
  assert.deepEqual(await m.piece("a"), { text: "streets a, last week", from: "device", day: "2026-12-19", old: true }); assert.equal(m.status(0).state, "saved"); const n = one.asked;
  assert.deepEqual(await m.piece("b"), { text: "streets b", from: "device", day: "2026-12-26", old: false }); assert.equal(one.asked, n); delete kept["a"]; assert.equal(await m.piece("a"), null); assert.equal(m.status(0).state, "out"); assert.equal(await m.piece("nowhere"), null);
  assert.deepEqual([m.newer({ ...list, day: "2026-12-25" }), m.newer({ ...list, day: "2026-12-27" })], [false, true]);
});
