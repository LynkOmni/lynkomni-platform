import { test } from "node:test";
import assert from "node:assert/strict";
import { CameraDoor } from "../src/camdoor.js";
test("only the owner chooses, only the business's own cameras, and one tap shuts it", () => {
  const log: string[] = [], d = new CameraDoor([{ id: "a", name: "A", ai: true, cameras: [], last: null }, { id: "b", name: "B", ai: false, cameras: ["c1"], last: 5 }], () => ["c1", "c2"], (w, app, n) => log.push(`${w} ${app} ${n}`));
  assert.equal(d.choose("a", "c1", "manager"), false); assert.equal(d.choose("a", "c9", "owner"), false); assert.equal(d.choose("z", "c1", "owner"), false); assert.equal(d.choose("a", "c1", "owner"), true); assert.equal(d.choose("a", "c2", "owner"), true); assert.equal(d.choose("a", "c1", "owner"), true); assert.deepEqual(d.apps[0]!.cameras, ["c2"]);
  assert.equal(d.shut("guard"), 0); assert.equal(d.shut("manager"), 2); assert.equal(d.open(), false); assert.deepEqual(log, ["chosen a 1", "chosen a 2", "chosen a 1", "shut a 0", "shut b 0"]);
});
