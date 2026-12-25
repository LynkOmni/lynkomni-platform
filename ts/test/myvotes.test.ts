import test from "node:test";
import assert from "node:assert/strict";
import { MyVotes, mvMayVote, mvWaits, myVotesHtml } from "../src/myvotes.js";
import type { MvLook, MvVote } from "../src/myvotes.js";
const o: MvLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join()})` : k), esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: () => "", when: String, prefix: "mv:" };
const v = (x: Partial<MvVote>): MvVote => ({ id: "a", title: "Chair", from: "Co-op", when: "open", opens: 1, closes: 9, voted: false, again: true, receipt: null, results: false, ...x });
test("what waits for the person comes first, soonest to close on top", () => {
  assert.deepEqual([{}, { when: "early" as const }, { voted: true }, { when: "closed" as const }, { when: "soon" as const }].map((x) => mvWaits(v(x))), [true, true, false, false, false]);
  assert.deepEqual([{ voted: true }, { voted: true, again: false }, { when: "soon" as const }].map((x) => mvMayVote(v(x))), [true, false, false]);
  const h = myVotesHtml(new MyVotes([v({ id: "z", title: "Late", closes: 50 }), v({ id: "d", title: "Done", voted: true }), v({ id: "s", title: "Soon <b>", closes: 5 })]), o); assert.ok(h.indexOf("Soon") < h.indexOf("Late") && h.indexOf("Late") < h.indexOf("Done")); assert.doesNotMatch(h, /<b>/);
  assert.match(myVotesHtml(new MyVotes([]), o), /vt_mine_none/);
});
test("the ballot opens at its own address, a receipt goes only after asking twice, and nothing changes offline", () => {
  const M = new MyVotes([v({ voted: true, receipt: "abcdef0123456789" })]); assert.equal(M.act("vote", "a", true), "vote.lynkomni.com/my-ballot"); assert.equal(M.act("check", "a", true), "vote.lynkomni.com/check"); assert.equal(M.act("results", "a", true), "");
  assert.equal(M.act("vote", "a", false), ""); assert.equal(M.told?.word, "pd_err_online"); M.act("drop", "a", true); assert.ok(M.list[0]!.receipt); M.act("keep", "a", true); M.act("drop", "a", true); assert.ok(M.list[0]!.receipt, "keeping it starts the question again"); M.act("drop", "a", true); assert.equal(M.list[0]!.receipt, null); assert.equal(M.list[0]!.voted, true);
  const closed = new MyVotes([v({ when: "closed", again: true })]); assert.equal(closed.act("vote", "a", true), ""); assert.doesNotMatch(myVotesHtml(closed, o), /mv:vote/);
});
