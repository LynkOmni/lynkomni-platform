/** LynkFAQ engine: every score below is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveHelp, hlpClose, hlpFacts, hlpFill, hlpScore, hlpSentences, hlpTypedMoney, hlpWords } from "../src/helplive.js";
import type { HlpReader } from "../src/helplive.js";

const staff = { wren: "writer", eda: "editor", cal: "claims_reviewer" } as const;
const facts = { pos_plus_price: "$15 a month", pin_tries: "5" };
const anyone: HlpReader = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
const ana: HlpReader = { account: "ana", signedIn: true, businessStaff: true, partner: false, staff: false };
const D = "2026-12-23";
function ready(): LiveHelp {
  const h = new LiveHelp(staff, facts);
  h.write("wren", { id: "sell_offline", kind: "how_to", service: "pos", audience: "everyone", title: "Selling when the internet is off", summary: "You can keep selling offline. Sales are saved on the device and sent later.", body: ["Cash sales are never blocked.", "When the connection returns, queued sales are sent by themselves."] });
  h.write("wren", { id: "refund_card", kind: "money", service: "pos", audience: "business_staff", title: "Refunding a card payment", summary: "A refund is confirmed only when the provider confirms it.", body: ["Open the sale and choose Refund.", "The LynkPOS Plus plan costs {fact:pos_plus_price}."] });
  h.write("wren", { id: "pin_locked", kind: "account", service: "pos", audience: "signed_in", title: "My staff PIN is locked", summary: "After {fact:pin_tries} wrong tries the PIN waits, it is never wiped.", body: ["An owner or a manager can reset a staff PIN on the device."] });
  for (const id of ["sell_offline", "refund_card", "pin_locked"]) h.submit("wren", id);
  return h;
}

test("words, close words and scores", () => {
  assert.deepEqual(hlpWords("Can I sell if Wi-Fi is OFF?"), ["can", "sell", "off"]);      // "i", "if", "wi", "fi", "is" are under 3 letters
  // vowel signs stay inside their word (Tamil, Bengali, Devanagari, Thai), so these languages can be searched
  assert.deepEqual(hlpWords("இணையமின்றி விற்பனை"), ["இணையமின்றி", "விற்பனை"]);
  assert.deepEqual(hlpWords("ইন্টারনেট ছাড়া বিক্রি"), ["ইন্টারনেট", "ছাড়া", "বিক্রি"]);
  assert.equal(hlpClose("விற்பனை", "விற்பனைகள்"), 2);
  // writing without spaces is split into its words, which count from 2 letters
  assert.ok(hlpWords("ขายโดยไม่มีอินเทอร์เน็ต").includes("อินเทอร์เน็ต"));
  assert.ok(hlpScore(hlpWords("ขายโดยไม่มีอินเทอร์เน็ต"), "ฉันขายต่อได้ไหมถ้าไม่มีอินเทอร์เน็ต") >= 3);
  assert.ok(hlpScore(hlpWords("没有网络时销售"), "没有网络时还能继续销售吗？") >= 3);
  assert.ok(hlpScore(hlpWords("インターネットなしで販売"), "インターネットがなくても販売を続けられますか？") >= 3);
  assert.equal(hlpClose("refund", "refund"), 3);
  assert.equal(hlpClose("refund", "refunding"), 2);
  assert.equal(hlpClose("selling", "sells"), 1);                                          // same first four letters
  assert.equal(hlpClose("pay", "pin"), 0);
  assert.equal(hlpScore(["refund", "card"], "Refunding a card payment"), 5);              // refund~refunding 2 + card 3
  assert.deepEqual(hlpSentences("Open the sale. Choose Refund!  Done?"), ["Open the sale.", "Choose Refund!", "Done?"]);
  assert.deepEqual(hlpFacts({ title: "a {fact:x}", summary: "{fact:y} {fact:x}", body: [] }), ["x", "y"]);
  assert.equal(hlpFill("costs {fact:p} and {fact:q}", { p: "$5" }), "costs $5 and {fact:q}");
  assert.equal(hlpTypedMoney("It costs $15 a month."), true);
  assert.equal(hlpTypedMoney("It costs USD 15."), true);
  assert.equal(hlpTypedMoney("After 5 wrong tries the PIN waits."), false);
});

test("the writer never approves; money needs the editor and the claims reviewer", () => {
  const h = ready();
  assert.equal(h.approve("wren", "sell_offline").why, "role");
  const own = new LiveHelp({ eda: "editor" }, {});
  own.write("eda", { id: "a", kind: "how_to", service: "pos", audience: "everyone", title: "T", summary: "S.", body: ["B."] }); own.submit("eda", "a");
  assert.equal(own.approve("eda", "a").why, "own");
  assert.equal(h.publish("eda", "sell_offline", D).why, "move");                          // not approved yet
  h.approve("eda", "sell_offline");
  assert.equal(h.get("sell_offline")!.state, "approved");
  h.approve("eda", "refund_card");
  assert.equal(h.get("refund_card")!.state, "in_review");                                 // money: the claims reviewer too
  assert.equal(h.approve("eda", "refund_card").why, "twice");
  h.approve("cal", "refund_card");
  assert.equal(h.get("refund_card")!.state, "approved");
});

test("facts are filled when drawn; an unknown fact or typed money stops publishing", () => {
  const h = ready();
  for (const id of ["sell_offline", "refund_card", "pin_locked"]) { h.approve("eda", id); h.approve("cal", id); }
  assert.equal(h.publish("eda", "refund_card", D).ok, true);
  assert.equal(h.read("refund_card", ana, D)!.body[1], "The LynkPOS Plus plan costs $15 a month.");
  h.write("wren", { id: "typed", kind: "how_to", service: "pos", audience: "everyone", title: "Price", summary: "It costs $15 a month.", body: ["See plans."] });
  h.submit("wren", "typed"); h.approve("eda", "typed");
  assert.equal(h.publish("eda", "typed", D).why, "typed");
  h.write("wren", { id: "nofact", kind: "how_to", service: "pos", audience: "everyone", title: "Limit", summary: "The limit is {fact:unknown_limit}.", body: ["See plans."] });
  h.submit("wren", "nofact"); h.approve("eda", "nofact");
  assert.equal(h.publish("eda", "nofact", D).why, "fact");
});

test("audiences and days: a reader never sees a title that is not theirs", () => {
  const h = ready();
  for (const id of ["sell_offline", "refund_card", "pin_locked"]) { h.approve("eda", id); h.approve("cal", id); }
  h.publish("eda", "sell_offline", D); h.publish("eda", "refund_card", D); h.publish("eda", "pin_locked", D, "2026-12-25", "2026-12-31");
  assert.deepEqual(h.list(anyone, D).map((a) => a.id), ["sell_offline"]);
  assert.deepEqual(h.list(ana, D).map((a) => a.id), ["sell_offline", "refund_card"]);     // pin_locked starts on the 25th
  assert.deepEqual(h.list(ana, "2026-12-25").map((a) => a.id), ["sell_offline", "refund_card", "pin_locked"]);
  assert.deepEqual(h.list(ana, "2027-01-01").map((a) => a.id), ["sell_offline", "refund_card"]);   // ended on the 31st
  assert.equal(h.read("refund_card", anyone, D), null);
  assert.deepEqual(h.search(anyone, "refund card", D, "en"), []);                         // not theirs: not even a title
  assert.equal(h.publish("eda", "sell_offline", D).why, "move");
  assert.deepEqual(h.pack(D).articles.map((a) => a.id), ["sell_offline"]);
  assert.equal(h.structured(D).mainEntity[0]!.name, "Selling when the internet is off");
});

test("search scores and the answer, by hand", () => {
  const h = ready();
  for (const id of ["sell_offline", "refund_card", "pin_locked"]) { h.approve("eda", id); h.approve("cal", id); h.publish("eda", id, D); }
  // "refund a card" -> asked words: refund, card ("a" is too short).
  // refund_card: title "Refunding a card payment" = refund~refunding 2 + card 3 = 5, times 3 = 15;
  //   summary "A refund is confirmed only when the provider confirms it." = refund 3 + card 0 = 3, times 2 = 6;
  //   body "Open the sale and choose Refund. The LynkPOS Plus plan costs $15 a month." = refund 3 + card 0 = 3, once = 3. Total 24.
  // sell_offline and pin_locked have neither word: 0, below the least score of 3.
  const hits = h.search(ana, "refund a card", D, "en");
  assert.deepEqual(hits.map((x) => [x.id, x.score]), [["refund_card", 24]]);
  // The answer: sentences scored by the asked words. Summary sentence: refund 3. "Open the sale and choose Refund.": refund 3. The price sentence: 0.
  // Two best in their own order: the summary, then "Open the sale and choose Refund."
  assert.deepEqual(h.answer(ana, "refund a card", D, "en"), { id: "refund_card", title: "Refunding a card payment", sentences: ["A refund is confirmed only when the provider confirms it.", "Open the sale and choose Refund."] });
  // "offline" -> sell_offline: title 0 ("off" begins "offline": 2!) -> words: selling, when, the, internet, off: offline~off 2, times 3 = 6;
  //   summary "... selling offline ...": offline 3, times 2 = 6; body: no close word ("queued", "cash"...): 0. Total 12.
  assert.deepEqual(h.search(anyone, "offline", D, "en").map((x) => [x.id, x.score]), [["sell_offline", 12]]);
  // "internet": only the title has the word (3, times 3 = 9), no sentence does: the summary is the answer.
  assert.deepEqual(h.answer(anyone, "internet", D, "en"), { id: "sell_offline", title: "Selling when the internet is off", sentences: ["You can keep selling offline.", "Sales are saved on the device and sent later."] });
  assert.equal(h.answer(anyone, "printer paper", D, "en"), null);
});

test("Was this helpful: once per person per version, hidden below 5; misses only as totals from 5", () => {
  const h = ready(); h.approve("eda", "sell_offline"); h.publish("eda", "sell_offline", D);
  const who = (n: number): HlpReader => ({ ...ana, account: `u${n}` });
  assert.equal(h.helpful(anyone, "sell_offline", true, "", D).why, "account");
  assert.equal(h.helpful(who(1), "sell_offline", false, "", D).why, "reason");
  assert.equal(h.helpful(who(1), "sell_offline", false, "out_of_date", D).ok, true);
  assert.equal(h.helpful(who(1), "sell_offline", true, "", D).why, "twice");
  for (const n of [2, 3, 4]) h.helpful(who(n), "sell_offline", true, "", D);
  assert.equal(h.totals("sell_offline"), null);                                           // 4 answers: hidden
  h.helpful(who(5), "sell_offline", false, "out_of_date", D);
  assert.deepEqual(h.totals("sell_offline"), { yes: 3, no: 2, reasons: { out_of_date: 2 } });
  for (let n = 0; n < 4; n += 1) h.search(who(n), "printer paper", D, "en");
  assert.deepEqual(h.gaps("en"), []);
  h.search(who(9), "Paper printer!", D, "en");                                            // the same words in another order: the fifth
  assert.deepEqual(h.gaps("en"), [{ words: "paper printer", n: 5 }]);
  assert.deepEqual(h.gaps("fr"), []);
});

test("review days by kind; a new version starts in draft and a new count", () => {
  const h = ready();
  for (const id of ["sell_offline", "refund_card"]) { h.approve("eda", id); h.approve("cal", id); h.publish("eda", id, "2026-01-01"); }
  // money: 90 days after 1 January 2026 is 1 April 2026; how_to: 365 days after is 1 January 2027.
  assert.deepEqual(h.reviewDue("2026-04-01"), []);
  assert.deepEqual(h.reviewDue("2026-04-02"), [{ id: "refund_card", due: "2026-04-01" }]);
  h.confirm("eda", "refund_card", "2026-04-02");
  assert.deepEqual(h.reviewDue("2026-06-30"), []);                                        // 2 April + 90 days = 1 July
  assert.deepEqual(h.reviewDue("2027-01-02").map((x) => x.id), ["refund_card", "sell_offline"]);
  h.helpful({ ...ana, account: "u1" }, "sell_offline", true, "", "2026-02-01");
  h.write("wren", { id: "sell_offline", kind: "how_to", service: "pos", audience: "everyone", title: "Selling offline", summary: "Keep selling.", body: ["Cash is never blocked."] });
  assert.equal(h.get("sell_offline")!.version, 2);
  assert.equal(h.get("sell_offline")!.state, "draft");
  assert.equal(h.answered("u1", "sell_offline"), false);
  // the draft is not shown: readers keep version 1 until version 2 is published (Johnny's HLP-02), and it still comes up for review
  assert.equal(h.read("sell_offline", anyone, "2026-03-01")!.version, 1);
  assert.equal(h.answered("u1", "sell_offline", "2026-03-01"), true);
  assert.deepEqual(h.reviewDue("2027-01-02").map((x) => x.id), ["refund_card", "sell_offline"]);
});
