/** LynkCRM's daily work, piece 1. Every expected day and count is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveCrmDay, cdStep } from "../src/crmday.js";

const people = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "s", role: "staff" }, { id: "z", role: "staff" }];
const start = (day = "2026-12-30"): { C: LiveCRM; D: LiveCrmDay; a: string; b: string; p: string; at: (d: string) => void } => { let d = day; const C = new LiveCRM(people, () => d), a = C.addAccount({ name: "Halden", country: "DE" }, "o").id!, b = C.addAccount({ name: "Halden GmbH", country: "DE" }, "o").id!, p = C.addContact({ name: "Mia", email: "mia@halden.example" }, "o").id!; return { C, D: new LiveCrmDay(C, () => d), a, b, p, at: (x) => { d = x; } }; };

test("Notes and calls: a day in the future is refused, only the writer changes one, one is pinned on top, own kinds, found by words", () => {
  const { D, a } = start(); assert.equal(D.write({ rec: a, type: "call", text: "x", day: "2026-12-31" }, "s").why, "crd_why_past"); assert.equal(D.write({ rec: a, type: "demo", text: "x" }, "s").why, "crd_why_type"); assert.equal(D.setKinds(["demo"], "s").why, "crd_why_role"); assert.ok(D.setKinds(["demo", "demo "], "m").ok); assert.deepEqual(D.kinds, ["demo"]);
  const n1 = D.write({ rec: a, type: "call", text: "Asked for a price", day: "2026-12-28" }, "s").id!, n2 = D.write({ rec: a, type: "demo", text: "Showed the board" }, "z").id!; assert.deepEqual(D.about([a]).map((e) => e.id), [n2, n1]); D.pin(n1, "s"); assert.deepEqual(D.about([a]).map((e) => e.id), [n1, n2]); D.pin(n2, "s"); assert.deepEqual(D.entries.map((e) => e.pinned), [false, true]);
  assert.equal(D.rewrite(n1, "y", "z").why, "crd_why_writer"); assert.ok(D.rewrite(n1, "Asked for the price", "s").ok); assert.deepEqual(D.about([a], { words: "PRICE" }).map((e) => e.id), [n1]); assert.deepEqual(D.about([a], { type: "demo", by: "s" }), []); assert.equal(D.remove(n1, "z").why, "crd_why_writer"); assert.ok(D.remove(n1, "m").ok);
});
test("Tasks: late, today and next; a repeat keeps the 31st and never comes back on a day gone by; reminders", () => {
  assert.deepEqual([1, 2, 3].map((k) => cdStep("2026-12-31", k, { unit: "month", n: 1 })), ["2027-01-31", "2027-02-28", "2027-03-31"]); assert.equal(cdStep("2028-02-29", 1, { unit: "year", n: 1 }), "2029-02-28");
  const { D, a, at } = start(); assert.equal(D.addTask({ text: "Call", due: "2026-02-30" }, "s").why, "crd_why_day"); assert.equal(D.addTask({ text: "Call", due: "2026-12-30", time: "24:00" }, "s").why, "crd_why_time"); assert.equal(D.addTask({ text: "Call", due: "2026-12-30", owner: "nobody" }, "s").why, "crd_why_owner"); assert.equal(D.addTask({ text: "Call", due: "2026-12-30", repeat: { unit: "day", n: 0 } }, "s").why, "crd_why_repeat");
  const l = D.addTask({ rec: a, text: "Send the offer", due: "2026-12-29" }, "s").id!, t = D.addTask({ text: "Report", due: "2026-12-31", repeat: { unit: "month", n: 1 }, remind: 1 }, "s").id!, n = D.addTask({ text: "Ring", due: "2026-12-30", time: "09:30", owner: "s" }, "m").id!, f = D.addTask({ text: "Far", due: "2027-01-07" }, "s").id!;
  const M = D.mine("s"); assert.deepEqual([M.late, M.today, M.next, M.soon].map((L) => L.map((x) => x.id)), [[l], [n], [t], [t]]);   // 7 January is eight days away; the reminder comes one day before the 31st
  assert.equal(D.finish(l, "z").why, "crd_why_mine"); at("2027-03-02"); const r = D.finish(t, "s"); assert.equal(r.next, "2027-03-31"); assert.equal(D.finish(r.id!, "s").next, "2027-04-30"); assert.equal(D.open({ owner: "s" }).some((x) => x.id === f), true); assert.equal(D.giveAll("s", "z", "s").why, "crd_why_role"); assert.equal(D.giveAll("s", "z", "m").id, 4);
});
test("The month: whole weeks from Monday or Sunday, each day with its tasks", () => {
  const { D } = start(); D.addTask({ text: "A", due: "2027-02-10" }, "s"); const mon = D.month("2027-02", 1), sun = D.month("2027-02", 0); assert.deepEqual([mon.length, mon[0]!.day, mon.at(-1)!.day], [28, "2027-02-01", "2027-02-28"]); assert.deepEqual([sun.length, sun[0]!.day, sun.at(-1)!.day], [35, "2027-01-31", "2027-03-06"]);   // 1 February 2027 is a Monday
  assert.equal(mon.find((x) => x.day === "2027-02-10")!.tasks.length, 1); assert.deepEqual(D.month("2027-13"), []);
});
test("Merged records keep what was written; an erased person takes everything with them", () => {
  const { C, D, a, b, p } = start(); D.write({ rec: b, type: "note", text: "Old name" }, "s"); D.setLabels(b, ["Key", "key", " Vip "], "s"); D.keepFile(b, { name: "plan.pdf", size: 10, program: false }, "s"); assert.equal(D.keepFile(b, { name: "x.exe", size: 10, program: true }, "s").why, "ivd_why_file"); D.addTask({ rec: b, text: "Ask", due: "2026-12-30" }, "s");
  const m = C.merge("account", [a, b], "o"); assert.ok(m.ok); const keep = C.liveAccounts()[0]!.id; assert.equal(D.about([keep]).length, 1); assert.deepEqual(D.labelsOf(keep), ["Key", "Vip"]); assert.equal(D.filesOf(keep).length, 1); assert.equal(D.open({ recs: [keep] }).length, 1);
  D.write({ rec: p, type: "note", text: "Private" }, "s"); D.follow(p, "s"); assert.ok(C.eraseContact(p, "o").ok); assert.equal(D.about([p]).length, 0); assert.equal(D.entries.some((e) => e.text === "Private"), false); assert.equal(D.following(p, "s"), false);
});
test("Following shows what others changed since the last look, never one's own; what is missing is named", () => {
  const { C, D, a, p } = start(); D.follow(a, "s"); C.editAccount(a, "industry", "Tools", "s"); assert.deepEqual(D.news("s"), []); C.editAccount(a, "territory", "North", "m"); assert.deepEqual(D.news("s"), [{ rec: a, n: 1, last: "2026-12-30" }]); assert.deepEqual(D.news("m"), []); D.looked(a, "s"); assert.deepEqual(D.news("s"), []);
  assert.deepEqual(D.missing(a), ["address", "contact"]); C.link(p, a, "Buyer", "o"); assert.deepEqual(D.missing(a), ["address"]); assert.deepEqual(D.missing(p), ["phone", "title", "lang"]);
});
