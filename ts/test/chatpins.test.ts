/** Pins for the team in LynkChat's inbox (ts/src/inboxlive.ts pin): a few at most, by who answers there, and never seen by the customer. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";

test("the team pins up to three messages, a watcher pins nothing, and the customer sees no note", () => {
  const I = new LiveInbox(); I.addAgent({ id: "ama", name: "Ama" }); I.addAgent({ id: "eye", name: "Eye", role: "observer" }); const c = I.open("chat", "Jane", "", "en", "Rice", 1).id!; for (let n = 0; n < 4; n++) I.fromCustomer(c, `Line ${n}`, n + 1); I.write(c, "ama", "note", "Allergic to nuts (sample)", 9, true);
  const ids = I.staffView(c).map((m) => m.id), note = ids.at(-1)!; assert.equal(I.pin(c, note, "eye", 9, 3).why, "role"); assert.ok(I.pin(c, note, "ama", 9, 3).ok); assert.ok(I.pin(c, note, "ama", 9, 3).again); assert.ok(I.pin(c, ids[0]!, "ama", 9, 3).ok && I.pin(c, ids[1]!, "ama", 9, 3).ok); assert.equal(I.pin(c, ids[2]!, "ama", 9, 3).why, "pins");
  I.unpin(c, ids[0]!); assert.ok(I.pin(c, ids[2]!, "ama", 9, 3).ok); assert.equal(I.pin(c, "elsewhere", "ama", 9, 9).why, "conversation"); assert.ok(!JSON.stringify(I.customerView(c)).includes("nuts"));
});
