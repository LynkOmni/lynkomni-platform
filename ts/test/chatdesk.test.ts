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

test("two chats of one customer become one, in order, and the old one points there", () => {
  const X = new LiveInbox(); X.addAgent({ id: "ana", name: "ana" }); X.addAgent({ id: "max", name: "max", role: "lead" });
  const a = X.open("chat", "c-1", "o", "en", "", 100).id!, b = X.open("email", "c-1", "o", "en", "", 90).id!, z = X.open("chat", "c-2", "o", "en", "", 95).id!; X.fromCustomer(a, "First", 100); X.fromCustomer(b, "Earlier 4821x", 90); X.fromCustomer(z, "Other", 95);
  assert.equal(X.join(a, z, "ana", 110).why, "customer"); assert.equal(X.join(a, a, "ana", 110).why, "same"); X.pin(b, X.of(b)[0]!.id, "ana", 105, 3); assert.ok(X.join(a, b, "ana", 110).ok); assert.deepEqual(X.of(a).map((m) => m.at), [90, 100]); assert.equal(X.of(b).length, 0); assert.equal(X.conv(a)!.opened, 90); assert.equal(X.pins.get(a)!.length, 1);
  assert.equal(X.fromCustomer(b, "Again", 120).conv, a); assert.equal(X.join(a, b, "ana", 121).why, "joined"); assert.deepEqual(X.slaAll(b, "resolution", 130), []);
  const m = X.of(a)[0]!; assert.equal(X.hidePart(a, m.id, "4821x", "card", "ana", 130).why, "role"); assert.equal(X.hidePart(a, m.id, "nope", "card", "max", 130).why, "part"); assert.equal(X.hidePart(a, m.id, "4821x", "because", "max", 130).why, "reason"); assert.ok(X.hidePart(a, m.id, "4821x", "card", "max", 130).ok); assert.ok(!JSON.stringify([X.messages, X.convs]).includes("4821x"));
  assert.equal(X.forget([b]), 1, "a customer's words go from the chat they went into"); assert.ok(X.of(a).every((x) => !x.text));
});
test("own lists are their owner's alone and go when they leave", () => {
  const X = new LiveInbox(); X.addAgent({ id: "ana", name: "ana" }); X.addAgent({ id: "max", name: "max", role: "lead" });
  assert.equal(X.addList("ana", "Late", {}).why, "empty"); assert.ok(X.addList("ana", "Late", { words: "late" }).ok); assert.ok(X.addList("ana", "late", { words: "later" }).ok); assert.equal(X.listsFor("ana").length, 1); assert.equal(X.listsFor("ana")[0]!.ask.words, "later"); assert.equal(X.listsFor("max").length, 0); assert.equal(X.dropList("max", X.listsFor("ana")[0]!.id).why, "list");
  for (let i = 0; i < 9; i++) X.addList("ana", `L${i}`, { state: "open" }); assert.equal(X.addList("ana", "One more", { state: "open" }).why, "full"); X.leave("ana", "max", 10); assert.equal(X.lists.length, 0);
});
