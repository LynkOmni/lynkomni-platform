import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { screenName, screenNames } from "../src/screenname.js";
import type { NameHow } from "../src/screenname.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/shared-screens.v1.json", import.meta.url), "utf8")) as { names: [[string, string], NameHow, string][]; lists: [[string, string][], NameHow, string[]][] };
test("a shared screen shows the same names on the device and in the cloud", () => {
  for (const [[name, display], how, want] of V.names) assert.equal(screenName({ name, display }, how), want, `${name} / ${display} / ${how}`);
  for (const [l, how, want] of V.lists) assert.deepEqual(screenNames(l.map(([name, display]) => ({ name, display })), how), want);
});
test("a whole name from a record or a contact detail never shows", () => {
  assert.equal(screenName({ name: "Ama Mensah" }), "Ama"); assert.equal(screenName({ name: "王小明" }), "王"); assert.equal(screenName({ name: "Ama", display: "ama@shop.com" }), "Ama");
  assert.deepEqual(screenNames([{ name: "Ama Mensah" }, { name: "Ama Owusu" }]), ["Ama M.", "Ama O."]);
});
