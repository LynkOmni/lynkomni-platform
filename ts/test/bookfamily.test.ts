import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { FamilyPart } from "../src/bookfamily.js";
import { HirePages } from "../src/hireview.js";
import { PlacePlan, ppShared } from "../src/placeplan.js";
import type { MpHost } from "../src/bookmore.js";

const W = Object.assign({}, ...["web/bookcust", "web/office", "web/shell", "web/fields"].map((d) => JSON.parse(readFileSync(new URL(`../../../${d}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
W["back"] = "Back"; W["bc_offline"] ??= "Offline"; const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(W[k] !== undefined, k); return W[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? `{${x}}`)); };
let online = true, clock = 1_800_000_000;
const host = { look: () => ({ t, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: String, money: String }), me: "me", by: "o1", online: () => online, now: () => clock, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => "X" } as unknown as MpHost;

test("the family chooses between two layouts, changes it, and the link ends", () => {
  const F = new FamilyPart(host); F.start(); assert.match(F.html(), /Votes: 2[\s\S]*Votes: 1/); F.act("like:1"); assert.match(F.html(), /Votes: 2[\s\S]*Votes: 2/); F.act("like:0"); assert.match(F.html(), /Votes: 3[\s\S]*Votes: 1/);
  online = false; F.act("like:1"); assert.equal(F.mine, 0); assert.match(F.html(), /disabled data-why/); online = true;
  assert.match(F.html(), /Made with LynkLayout/); F.look!.made_with = false; assert.doesNotMatch(F.html(), /Made with/); clock += 22 * 86400; F.act("like:1"); assert.equal(F.mine, 0); assert.match(F.html(), /This link has ended/);
});
test("a shared layout carries no guest", () => {
  const P = new PlacePlan(); P.add("table", 0, 0, { name: "1", chairs: 4 }); const b = JSON.parse(ppShared(JSON.stringify({ ...P.b, guests: [{ id: "g", name: "Ama Osei", group: "", need: "nuts" }], at_table: { g: "p1" } }))) as { guests: unknown[]; at_table: object };
  assert.deepEqual([b.guests, b.at_table], [[], {}]); assert.ok(HirePages);
});
