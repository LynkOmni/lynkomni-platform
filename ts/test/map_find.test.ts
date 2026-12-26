/** LynkMap's search and its reference in the cloud (core/map_find.py) order the same places the same way. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveMap } from "../src/maplive.js";
import type { MpSpot } from "../src/maplive.js";

const v = JSON.parse(readFileSync(new URL("../../../contract/vectors/map-find.v1.json", import.meta.url), "utf8")) as { places: { place_id: string; kind: MpSpot["kind"]; name: string; landmark: string; at: [number, number] }[]; finds: { text: string; near: [number, number]; ids: string[] }[] };
test("the same places, best first, for every word and spot", () => {
  const l = new LiveMap([], "pro", () => 0, { digest: (s) => s, code: () => "c" });
  l.places = v.places.map((p) => ({ id: p.place_id, kind: p.kind, name: p.name, names: {}, nicknames: [], at: p.at, gate: null, floor: null, landmark: p.landmark || null, note: null, photo: null, hours: null, seen_at: 0, public: true, by: "x", v: 1, from: "hand" }));
  assert.ok(v.finds.some((f) => f.ids.length === 10) && v.finds.some((f) => !f.ids.length));
  for (const f of v.finds) assert.deepEqual(l.search(f.text, f.near).map((x) => x.place!.id), f.ids, f.text);
});
