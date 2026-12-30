/** Reaching a customer (ts/src/crmreach.ts): email, calls, several steps as one button and a business card. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveCrmDay } from "../src/crmday.js";
import { LiveCrmReach } from "../src/crmreach.js";
import type { CxCard } from "../src/crmreach.js";

function make() {
  const people = [{ id: "o", role: "owner" }, { id: "s", role: "staff" }, { id: "z", role: "staff" }], C = new LiveCRM(people, () => "2026-12-30"), a = C.addAccount({ name: "Halden" }, "o").id!, p = C.addContact({ name: "Ama", email: "ama@example.com", phone: "+233 555 0100", accounts: [{ account: a, role: "" }] }, "o").id!, D = new LiveCrmDay(C, () => "2026-12-30");
  const out: string[] = [], box = new Set(["s"]); let card: CxCard | null = null; const X = new LiveCrmReach(C, D, () => "2026-12-30", { mail: (m) => { out.push(`${m.email}|${m.text}`); return true; }, mailboxOf: (w) => box.has(w), call: () => true, card: () => card }); return { C, D, X, a, p, out, setCard: (c: CxCard | null) => { card = c; } };
}
test("an email goes only where they said yes, from the writer's own mailbox, with the signature, and only the partner moves it on", () => {
  const { C, D, X, p, out } = make(), m = { to: p, subject: "Price", text: "Here it is." }; assert.equal(X.mail(m, "s").why, "crx_why_yes"); C.consent(p, "email", true, "o"); assert.equal(X.mail(m, "z").why, "crx_why_mailbox"); assert.equal(X.mail({ ...m, subject: " " }, "s").why, "crx_why_subject"); assert.equal(X.mail({ ...m, text: "" }, "s").why, "crx_why_text");
  X.sign("Sam\nHalden Shop", "s"); const id = X.mail(m, "s").id!; assert.deepEqual(out, ["ama@example.com|Here it is.\n\nSam\nHalden Shop"]); assert.deepEqual(D.about([p]).map((e) => [e.type, e.text]), [["email", "Price"]]);
  X.mailAnswer(id, "confirmed"); X.mailAnswer(id, "accepted"); X.mailAnswer(id, "failed"); assert.equal(X.mails[0]!.state, "confirmed", "never back, and confirmed is the end"); C.consent(p, "email", false, "o"); assert.equal(X.mail(m, "s").why, "crx_why_yes"); assert.equal(X.sign("x".repeat(501), "s").why, "crx_why_sign");
});
test("a call is written down once when it ends; nobody is called after saying no", () => {
  const { C, D, X, p } = make(), id = X.call(p, "s").id!; assert.equal(X.call(p, "s").why, "crx_why_ringing"); assert.equal(D.about([p]).length, 0, "not before it ended"); X.callAnswer(id, 185, "3 min 5 s"); X.callAnswer(id, null, "again"); assert.deepEqual(D.about([p]).map((e) => [e.type, e.text, e.by]), [["call", "3 min 5 s", "s"]]);
  C.consent(p, "phone", false, "o"); assert.equal(X.call(p, "s").why, "crx_why_no_calls");
});
test("a button does its steps for many, names who was refused, and belongs to its maker unless shared", () => {
  const { C, D, X, a, p } = make(); assert.equal(X.setButton({ name: "x", shared: false, steps: [] }, "s").why, "crx_why_steps"); assert.equal(X.setButton({ name: "x", shared: false, steps: [{ do: "task", text: "x", days: 400 }] }, "s").why, "crx_why_days");
  const id = X.setButton({ name: "After the fair", shared: false, steps: [{ do: "write", type: "meeting", text: "Met at the fair" }, { do: "task", text: "Send prices", days: 3 }, { do: "label", label: "Fair" }, { do: "stage", stage: "customer" }, { do: "follow" }] }, "s").id!;
  assert.equal(X.press(id, [a], "z").why, "crw_why_view"); const r = X.press(id, [a, p, "nobody"], "s"); assert.equal(r.done, 2); assert.deepEqual(r.refused, [{ rec: "nobody", why: "crl_why_missing" }]);
  assert.equal(C.account(a)!.lifecycle, "customer"); assert.deepEqual(D.labelsOf(p), ["Fair"]); assert.equal(D.open({ owner: "s" }).filter((t) => t.due === "2027-01-02").length, 2, "three days after 30 December"); assert.ok(D.following(a, "s")); X.press(id, [a], "s"); assert.ok(D.following(a, "s"), "pressed twice still follows"); assert.deepEqual(D.labelsOf(a), ["Fair"]);
  assert.equal(X.setButton({ id, name: "Mine now", shared: true, steps: [{ do: "follow" }] }, "o").why, "crw_why_view"); X.setButton({ id, name: "Ours", shared: true, steps: [{ do: "follow" }] }, "s"); assert.equal(X.buttonsFor("z").length, 1); assert.ok(X.dropButton(id, "o").ok);
});
test("a business card is checked before it becomes a person, and nobody is added twice", () => {
  const { C, X, a, setCard } = make(), b = new Uint8Array([1]); assert.equal(X.read(b).why, "crx_why_card"); setCard({ name: "Kofi", email: "kofi@example.com", phone: "", title: "Buyer", company: "halden" }); const card = X.read(b).card!; assert.equal(C.liveContacts().length, 1, "reading keeps nothing");
  const id = X.keepCard(card, "s").id!; assert.equal(C.contact(id)!.accounts[0]!.account, a, "the company was there"); assert.equal(X.keepCard(card, "s").why, "crx_why_known"); const n = C.liveAccounts().length; assert.equal(X.keepCard({ ...card, email: "bad", company: "New Co" }, "s").why, "crl_why_email"); assert.equal(C.liveAccounts().length, n, "no company is left behind");
});
