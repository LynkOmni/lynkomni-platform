/** LynkCheck's three checks for LynkProperty. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveAhead } from "../src/propertyahead.js";
import { LiveUpkeep } from "../src/propertycare.js";
import type { LcItem } from "../src/propertycare.js";
import { pkAgreement, pkApplicant, pkMoveOut } from "../src/propertychecks.js";
import { LivePropertyLinks } from "../src/propertylinks.js";
import { LiveProperty } from "../src/propertylive.js";

test("a real agreement, a home beside how it was, and somebody who wants to rent", () => {
  let day = "2026-01-01"; const h = new LiveProperty([{ id: "man", name: "man", role: "manager" }, { id: "own", name: "own", role: "owner" }], () => day), K = new LiveUpkeep(h, () => Date.parse(`${day}T08:00:00Z`) / 1000), L = new LivePropertyLinks(h, new LiveAhead(h, () => 0));
  const place = h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: day }).id!, unit = h.addUnit("man", { place, name: "1", kind: "home", area: 5000 }).id!, two = h.addUnit("man", { place, name: "2", kind: "home", area: 5000 }).id!;
  const l = h.write("man", { unit, tenants: ["Nadia"], kind: "home", from: "2026-01-05", to: "2026-06-30", rent: 100_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "" }).id!; h.agree(l, "own"); h.sign(l, "Nadia", h.hash(h.lease(l)!));
  const code = L.code("Nadia", l).code!; assert.equal(pkAgreement(L, code).result, "waiting"); day = "2026-01-05"; const a = pkAgreement(L, code); assert.equal(a.result, "passed"); assert.ok(!/Nadia|River|100/.test(JSON.stringify(a))); assert.equal(pkAgreement(L, "nonsense").result, "not_passed");
  const items = (door: LcItem["found"], floor: LcItem["found"]): LcItem[] => [{ room: "Hall", item: "Door", found: door, note: door === "good" ? "" : "seen", photos: ["p"] }, { room: "Kitchen", item: "Floor", found: floor, note: floor === "good" ? "" : "seen", photos: ["p"] }];
  assert.equal(pkMoveOut(K, l).result, "waiting"); assert.ok(K.look("man", { unit, kind: "move_in", items: items("good", "good") }).ok); day = "2026-06-30"; assert.ok(K.look("man", { unit, kind: "move_out", items: items("good", "worn") }).ok); assert.equal(pkMoveOut(K, l).result, "passed", "wear is not damage");
  K.look("man", { unit, kind: "move_out", items: items("damaged", "worn") }); const m = pkMoveOut(K, l); assert.deepEqual([m.result, m.rooms], ["please_check", ["Hall"]]);
  h.setAsks("man", two, ["reference"]); const p = h.apply("Lucy", two, { reference: "1" }).id!; assert.equal(pkApplicant(h, p), null); h.screen(p, "Lucy"); assert.equal(pkApplicant(h, p)!.result, "waiting"); h.screened(p, "refused", "Not enough on file"); assert.equal(pkApplicant(h, p)!.result, "please_check", "a person decides");
});
