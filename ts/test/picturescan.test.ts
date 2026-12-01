import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scanPicture, fingerprintDistance } from "../src/picturescan.js";
import { pictureProblems } from "../src/branding.js";

const zlibName = "node:zlib";
const { inflateSync } = (await import(zlibName)) as { inflateSync(b: unknown): Uint8Array };
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/picture-scan.v1.json`, "utf8"));

test("the picture scanner on the device gives exactly the cloud's answer (core/picture_scan.py)", () => {
  for (const p of V.pictures) {
    const px = new Uint8Array(inflateSync(Buffer.from(p.rgba_z, "base64") as unknown));
    assert.deepEqual(scanPicture(p.kind, p.w, p.h, px), p.expect, p.name);
  }
  for (const c of V.distance) assert.equal(fingerprintDistance(c.a[0], c.a[1]), c.expect);
});

test("every size rule broken is found, with its numbers (core/branding.py picture_problems)", () => {
  for (const c of V.picture_problems) assert.deepEqual(pictureProblems(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
});
