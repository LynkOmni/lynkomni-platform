/** The one-file checking tools on the developer pages are packed from these compiled rules, so they are compared here, where the rules are built. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

for (const tool of ["vote-check", "track-pass", "helper-check", "editor"]) test(`${tool}: the published file is the present one`, () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../../../sdk/${tool}/build.mjs`, import.meta.url)), "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr);
});
