/** The business's own emails on a customer's page (ts/src/c360.ts c360Emails): read each time, by subject and day, never a word, and frozen. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { c360, c360Emails, type C360Mail } from "../src/c360.js";

test("emails stand last on the page, the newest ten, and only when the mail is shared and somebody has an address", () => {
  const asked: string[][] = [], rows: C360Mail[] = Array.from({ length: 12 }, (_x, k) => ({ at: `2027-01-${String(20 - k).padStart(2, "0")}`, mine: k % 2 === 1, subject: k ? `Email ${k}` : "" }));
  let answer: readonly C360Mail[] | null = rows; const door = c360Emails((l) => { asked.push([...l]); return answer; }, () => "2027-01-21"), who = { name: "Northwind (sample)", emails: ["amina@northwind.example"] };
  const [f] = c360({ emails: door }, who); assert.deepEqual([f!.area, f!.from, f!.at, f!.lines.length], ["emails", "mail", "2027-01-21", 10]); assert.deepEqual(f!.lines.slice(0, 2), [{ label: "\u2013", own: true, value: "2027-01-20", words: ["acl_col_received"] }, { label: "Email 1", own: true, value: "2027-01-19", words: ["gr_col_sent"] }]);
  assert.throws(() => { (f!.lines as unknown[]).push(1); }); answer = null; assert.deepEqual(c360({ emails: door }, who), []); answer = []; assert.deepEqual(c360({ emails: door }, who), []); assert.deepEqual(c360({ emails: door }, { name: "x", emails: [] }), []); assert.equal(asked.length, 3);
});
