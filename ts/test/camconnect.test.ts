/** Connecting a camera on the recorder's screen: one try for one press, and a fix for every trouble. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CC_WORDS, LiveConnect, SandboxCameraDoor } from "../src/camconnect.js";
import { CCTV_RULES } from "../src/cctv.generated.js";

test("a camera is looked for, chosen and connected, and a password is tried once for each press", () => {
  const door = new SandboxCameraDoor(), L = new LiveConnect(door); let tries = 0; const real = door.connect.bind(door); door.connect = () => { tries += 1; return real(); };
  assert.equal(L.go("admin", "x"), false); assert.equal(tries, 0);
  L.look(); L.choose("f1"); assert.equal(L.go("admin", ""), false); assert.deepEqual([L.said, tries], [{ ok: false, why: "no_password" }, 0]);      // an empty password never reaches the camera
  door.why = "wrong_password"; assert.equal(L.go("admin", "one"), false); assert.equal(tries, 1); door.why = null; assert.equal(L.go("admin", "two"), true); assert.ok(L.ready); assert.equal(tries, 2);
  assert.ok(!JSON.stringify(L).includes("two")); L.choose("f2"); assert.equal(L.ready, false);
});
test("every trouble of the register has its words", () => { assert.deepEqual(Object.keys(CC_WORDS).sort(), [...CCTV_RULES.connect.fixes].sort()); });
