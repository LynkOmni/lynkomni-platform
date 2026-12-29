import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as nodeCrypto from "node:crypto";
import { argon2id, blake2b, COST, keepPassword, passwordFits } from "../src/argon2.js";
import { hex } from "../src/bytes.js";
const fill = (n: number, v: number): Uint8Array => new Uint8Array(n).fill(v);
test("Argon2id gives the published answer, and its inner hash agrees with Node's at every length", () => {
  assert.equal(hex(argon2id(fill(32, 1), fill(16, 2), 32, { memory: 32, times: 3, lanes: 4 }, fill(8, 3) as Uint8Array<ArrayBuffer>, fill(12, 4) as Uint8Array<ArrayBuffer>)), "0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659");
  for (const n of [0, 1, 63, 64, 127, 128, 129, 255, 256, 257, 1000, 4096]) { const b = Uint8Array.from({ length: n }, (_x, i) => (i * 7 + n) & 255); assert.equal(hex(blake2b(b, 64)), createHash("blake2b512").update(b).digest("hex"), String(n)); }
});
test("It agrees with Node's own Argon2id at LynkOmni's cost, where Node has one (from version 24)", () => {
  const node = (nodeCrypto as unknown as { argon2Sync?: (a: string, o: object) => Uint8Array }).argon2Sync; if (!node) return;
  for (const [memory, times, lanes] of [[19456, 2, 1], [64, 1, 1], [1024, 3, 2], [100, 2, 3]] as const) for (const w of ["", "Straße 9, une longue phrase", "x".repeat(200)]) assert.equal(hex(argon2id(new TextEncoder().encode(w), fill(16, 9), 32, { memory, times, lanes })), hex(new Uint8Array(node("argon2id", { message: new TextEncoder().encode(w), nonce: fill(16, 9), parallelism: lanes, tagLength: 32, memory, passes: times }))), `${memory} ${times} ${lanes} ${w.length}`);
});
test("A password is kept scrambled, fits only itself, and takes under two seconds", () => {
  const t = Date.now(), k = keepPassword("four plain words here"); assert.ok(Date.now() - t < 2000, `${Date.now() - t} ms`); assert.match(k, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w+/]{22}\$[\w+/]{43}$/); assert.ok(passwordFits("four plain words here", k)); assert.ok(!passwordFits("four plain words Here", k)); assert.ok(!passwordFits("x", "plain")); assert.ok(!passwordFits("x", k.replace("m=19456", "m=99999999"))); assert.notEqual(k, keepPassword("four plain words here", COST)); assert.ok(passwordFits("e\u0301tage du jour bien long", keepPassword("\u00e9tage du jour bien long")));
});
