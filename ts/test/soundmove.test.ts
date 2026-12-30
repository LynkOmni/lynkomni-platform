import { test } from "node:test";
import assert from "node:assert/strict";
import { readSoundsFile, soundsFile } from "../src/soundmove.js";
import type { SoundPrefsFor } from "../src/sounds.js";

const buf = (n: number): ArrayBuffer => Uint8Array.from({ length: n }, (_, i) => i % 251).buffer, file = { original: buf(20_000), ready: buf(9_000), recipe: { gain_db: 6 }, vibration: [200, 100] };
test("sounds arrive on the other device exactly as they left", () => {
  const prefs: SoundPrefsFor = { all: { source: "lynk", volume: 60 }, night: true, group: { orders: { source: "file", id: "orders-1", volume: 90, repeat: "three", length_ms: 3000, loudness_db: -15 } } };
  assert.deepEqual(readSoundsFile(soundsFile(prefs, { "orders-1": file })), { prefs, files: { "orders-1": file } });
});
test("a strange or bad file changes nothing, and danger is never silenced by one", () => {
  for (const x of ["", "{}", "[]", "null", "<svg>", '{"is":"other","v":1}', '{"is":"lynkomni-sounds","v":2}']) assert.equal(readSoundsFile(x), null, x);
  const evil = { is: "lynkomni-sounds", v: 1, prefs: { all: { source: "radio" }, group: { danger: { source: "silent" }, security: { source: "file", id: "gone" }, "__proto__x y": { source: "lynk" }, orders: { source: "lynk", volume: 900, extra: "<img>" } } }, files: { "../x": { original: "AA==", ready: "AA==", recipe: {}, vibration: [] }, ok: { original: "%%", ready: "", recipe: {} } } };
  assert.deepEqual(readSoundsFile(JSON.stringify(evil)), { prefs: { group: { orders: { source: "lynk", volume: 100 } } }, files: {} });
});
