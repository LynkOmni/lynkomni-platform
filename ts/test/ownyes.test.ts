import test from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk } from "../src/ownhelp.js";

const MON = 29985660;
test("asking for a yes: never one's own, no needs a reason, and nothing is solved while it is open", () => {
  const D = new OwnHelpDesk("max", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Day", offset: 0 }); D.setOnline("ama", true, MON);
  for (const [id, role] of [["ben", "helper"], ["lea", "lead"], ["sam", "helper"]] as const) assert.ok(D.addPerson("ama", { id, name: id, role, teams: ["t1"], langs: ["en"] }, MON, true).ok, id);
  const id = D.open({ customer: "jean", name: "Jean", way: "help_page", text: "I want my money back", lang: "en", at: MON }).id!; D.assign(MON); D.say("ama", id, "I look into it.", MON + 1, 9);
  assert.equal(D.askYes("ben", id, "lea", "May I?", MON).why, "not_yours"); assert.equal(D.askYes("ama", id, "ama", "May I?", MON).why, "not_found"); assert.equal(D.askYes("ama", id, "lea", " ", MON).why, "empty");
  const a = D.askYes("ama", id, "lea", "May I give 20 back?", MON + 2).id!; assert.equal(D.solve("ama", id, MON + 3).why, "step"); assert.equal(D.answerAsk("lea", id, a, "Fine", MON + 3).why, "not_found");
  assert.equal(D.sayYes("ama", id, a, true, "", MON + 3).why, "own_ticket"); assert.equal(D.sayYes("ben", id, a, true, "", MON + 3).why, "rights"); assert.equal(D.sayYes("lea", id, a, false, "", MON + 3).why, "no_reason");
  assert.ok(D.sayYes("lea", id, a, true, "", MON + 4).ok); assert.equal(D.find(id)!.asks[0]!.said, true); assert.equal(D.sayYes("lea", id, a, false, "Late", MON + 5).why, "step"); assert.equal(D.dropAsk("ama", id, a, MON + 5).why, "step");
  const b = D.askYes("ama", id, "sam", "And 30?", MON + 6).id!; assert.ok(D.dropAsk("ama", id, b, MON + 7).ok); assert.ok(D.solve("ama", id, MON + 8).ok);
});
test("a status of one's own: by hand on an open ticket, for the team only, and gone when the ticket moves on", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Day", offset: 0 }); D.setOnline("ama", true, MON); const a = D.setMark("ama", "", " At the  workshop ", MON).id!; assert.equal(D.setMark("ama", "", "at the workshop", MON).why, "same");
  const id = D.open({ customer: "jean", name: "Jean", way: "help_page", text: "My card is broken", lang: "en", at: MON }).id!; D.assign(MON); assert.equal(D.mark("ama", id, "y9", MON).why, "not_found"); assert.ok(D.mark("ama", id, a, MON).ok); assert.deepEqual(D.matches("ama", { mark: a }, MON), [id]);
  assert.ok(!JSON.stringify(D.forCustomer("jean", id)).includes("workshop")); D.say("ama", id, "It is there.", MON + 1, 9); assert.equal(D.find(id)!.mark, a); D.waitFor("ama", id, MON + 2); assert.equal(D.find(id)!.mark, undefined);
  D.mark("ama", id, a, MON + 3); D.removeMark("ama", a, MON + 4); assert.equal(D.find(id)!.mark, undefined);
});
