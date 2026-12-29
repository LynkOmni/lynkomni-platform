/** The everyday steps of LynkChat's inbox: give, urgency, labels, correct, take back, lists and their order. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { dkFixWhy, dkInList, dkOrder } from "../src/chatdesk.js";
import type { DkConv } from "../src/chatdesk.js";

function shop(): { b: LiveInbox; c: string } {
  const b = new LiveInbox(); for (const [id, role] of [["ama", "agent"], ["ben", "agent"], ["zed", "observer"]] as const) b.addAgent({ id, name: id, role });
  return { b, c: b.open("chat", "kofi", "org", "en", "Order", 100).id! };
}
test("an answer taken back leaves the customer waiting again, and its clock runs on", () => {
  const { b, c } = shop(); b.fromCustomer(c, "Where is my order?", 100);
  const a = b.write(c, "ama", "public", "It left yesterday.", 105).id!; assert.equal(b.reply(b.conv(c)!, 106), null);
  b.setState(c, "pending", "ama", 106); assert.deepEqual(b.takeBack(c, a, "ama", 110), { ok: true, id: a, waits: true });
  assert.equal(b.unanswered(c).length, 1); assert.equal(b.conv(c)!.state, "open"); assert.equal(b.reply(b.conv(c)!, 111)!.metric, "first_reply"); assert.equal(b.firstAnswer(c), null);
  assert.equal(b.staffView(c).at(-1)!.text, ""); assert.equal(b.takeBack(c, a, "ama", 111).why, "gone");
});
test("when a better answer already stands, taking the first one back leaves nobody waiting", () => {
  const { b, c } = shop(); b.fromCustomer(c, "When?", 100); const a = b.write(c, "ama", "public", "Today.", 101).id!, d = b.write(c, "ama", "public", "Sorry, tomorrow.", 102).id!;
  assert.deepEqual(b.takeBack(c, a, "ama", 103), { ok: true, id: a }); assert.equal(b.unanswered(c).length, 0); assert.equal(b.of(c)[0]!.answeredBy, d);
});
test("only one's own words, for 15 minutes, and never once the customer has answered them; card numbers stay hidden", () => {
  const { b, c } = shop(); b.fromCustomer(c, "When?", 100); const a = b.write(c, "ama", "public", "Today.", 101).id!;
  assert.equal(b.correct(c, a, "ben", "No.", 102).why, "not_yours"); assert.equal(b.correct(c, a, "zed", "No.", 102).why, "observer"); assert.equal(b.correct(c, a, "ama", "Dear {name}", 102).why, "placeholder");
  assert.deepEqual(b.correct(c, a, "ama", "Tomorrow. 4111 1111 1111 1111", 116).masked, ["card"]); assert.equal(b.of(c)[1]!.edited, 116); assert.ok(!b.of(c)[1]!.text.includes("4111 1111"));
  assert.equal(b.correct(c, a, "ama", "Today.", 117).why, "too_late"); const d = b.write(c, "ama", "public", "Between 8 and 10.", 120).id!; b.fromCustomer(c, "Good, I am there at 9.", 121);
  assert.equal(b.correct(c, d, "ama", "Between 12 and 14.", 122).why, "answered"); assert.equal(dkFixWhy({ mine: true, words: true, at: 1, removed: false, answered: false }, " ", 2, { fix_minutes: 15 }), "empty");
});
test("a chat is taken or given by name, never to someone who only writes notes; labels keep their capitals and never double", () => {
  const { b, c } = shop(); assert.equal(b.giveTo(c, "zed", "ama", 100).why, "agent"); assert.ok(b.giveTo(c, "ben", "ama", 100).ok); assert.equal(b.conv(c)!.assignee, "ben"); assert.equal(b.giveTo(c, "zed", "zed", 100).why, "observer");
  assert.ok(b.addLabel(c, " Late  parcel ", "ben").ok); assert.ok(b.addLabel(c, "late parcel", "ben").ok); assert.deepEqual(b.conv(c)!.tags, ["Late parcel"]); assert.equal(b.addLabel(c, "x".repeat(31), "ben").why, "label");
  for (let i = 0; i < 9; i++) b.addLabel(c, `L${i}`, "ben"); assert.equal(b.addLabel(c, "One more", "ben").why, "label"); b.dropLabel(c, "Late parcel", "ben"); assert.equal(b.conv(c)!.tags.length, 9);
  assert.ok(b.setPriority(c, "urgent", "ben", 101).ok); assert.equal(b.conv(c)!.priority, "urgent"); b.setState(c, "solved", "ben", 102); assert.equal(b.setPriority(c, "low", "ben", 103).why, "closed");
});
test("lists and their order", () => {
  const c = (id: string, seq: number, x: Partial<DkConv>): DkConv => ({ id, seq, last: seq, due: null, priority: "normal", assignee: null, open: true, ours: true, late: false, ...x });
  const l = [c("a", 0, { due: 9, assignee: "ama" }), c("b", 1, { due: 5, priority: "urgent", late: true }), c("d", 2, { ours: false }), c("e", 3, { open: false })], ids = (x: DkConv[]): string => x.map((y) => y.id).join("");
  assert.equal(ids(dkOrder(l, "due")), "bade"); assert.equal(ids(dkOrder(l, "new")), "edba"); assert.equal(ids(dkOrder(l, "old")), "abde"); assert.equal(ids(dkOrder(l, "urgent")), "bade");
  assert.equal(ids(l.filter((x) => dkInList("mine", x, "ama"))), "a"); assert.equal(ids(l.filter((x) => dkInList("nobody", x, "ama"))), "bd"); assert.equal(ids(l.filter((x) => dkInList("ours", x, "ama"))), "ab"); assert.equal(ids(l.filter((x) => dkInList("late", x, "ama"))), "b");
});
