/** LynkFAQ's staff desk (ts/src/helpdesk.ts and helpdeskview.ts; build section 12). Every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HelpDesk, hdBody, hdProblems } from "../src/helpdesk.js";
import type { HdDraft } from "../src/helpdesk.js";
import { helpDeskAct, helpDeskHtml, helpDeskInput, newHdView } from "../src/helpdeskview.js";
import { cpParts } from "../src/controlview.js";

const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = Object.assign({}, read("web/fields"), read("web/shell"), read("web/emulators/control-center"));
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_: string, x: string) => String(v[x])); };
const L = { t, esc: (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", words: "en", service: (x: string) => x, person: (x: string) => x, day: (d: string) => d };
const STAFF = { zoe: "help_writer", ines: "help_editor", eli: "help_editor", kofi: "claims_reviewer", ola: "owner" }, DAY = 864e5, T0 = Date.parse("2026-01-01T09:00:00Z"), at = (n: number): number => T0 + n * DAY;
const art = (id: string, kind: HdDraft["kind"] = "how_to", more: Partial<HdDraft> = {}): HdDraft => ({ id, kind, service: "", audience: "everyone", title: `How do I ${id}?`, summary: `Press ${id}.`, body: ["Then wait."], ...more });
const live = (D: HelpDesk, id: string, day: number, kind: HdDraft["kind"] = "how_to", more: Partial<HdDraft> = {}): void => { D.write("zoe", art(id, kind, more), at(day)); D.submit("zoe", id, at(day)); D.approve("ines", id, at(day)); if (kind === "money" || kind === "safety") D.approve("kofi", id, at(day)); assert.ok(D.publish("ines", id, at(day)).ok); };

test("every move is written down with who, when and which version, and a sent-back article carries its reason", () => {
  const D = new HelpDesk(STAFF, {}); D.write("zoe", art("sell"), at(0)); D.submit("zoe", "sell", at(1));
  assert.deepEqual(D.sendBack("ines", "sell", " ", at(2)), { ok: false, why: "note" }); assert.ok(D.sendBack("ines", "sell", "Say it for cash too", at(2)).ok);
  assert.deepEqual(D.waits("zoe", at(2)), [{ id: "sell", why: "back" }]); assert.ok(D.write("zoe", art("sell"), at(3)).ok); assert.deepEqual(D.waits("zoe", at(3)), []);
  D.submit("zoe", "sell", at(3)); D.approve("ines", "sell", at(4)); assert.deepEqual(D.waits("eli", at(4)), [{ id: "sell", why: "publish" }]); D.publish("eli", "sell", at(4));
  // written, sent, back, written, sent, approved, published: seven moves, all of version 1, because no reader saw it before
  assert.deepEqual(D.moves.get("sell")!.map((m) => [m.did, m.who, m.version]), [["written", "zoe", 1], ["submitted", "zoe", 1], ["sent_back", "ines", 1], ["written", "zoe", 1], ["submitted", "zoe", 1], ["approved", "ines", 1], ["published", "eli", 1]]);
  D.write("zoe", art("sell"), at(5)); assert.equal(D.help.get("sell")!.version, 2); assert.equal(D.help.read("sell", { account: "", signedIn: false, businessStaff: false, partner: false, staff: false }, "2026-01-06")!.version, 1);
});
test("nobody approves what they wrote, also when someone else changed it after them; money needs the claims reviewer too", () => {
  const D = new HelpDesk(STAFF, {}); D.write("ines", art("refund", "money"), at(0)); D.write("eli", art("refund", "money"), at(0)); D.submit("eli", "refund", at(0));
  assert.equal(D.approve("ines", "refund", at(0)).why, "own"); assert.equal(D.approve("eli", "refund", at(0)).why, "own"); assert.equal(D.sendBack("ines", "refund", "x", at(0)).why, "own");
  assert.deepEqual(D.missing("refund"), ["editor", "claims_reviewer"]); assert.ok(D.approve("kofi", "refund", at(0)).ok); assert.deepEqual(D.missing("refund"), ["editor"]); assert.equal(D.publish("ines", "refund", at(0)).why, "move"); assert.equal(D.approve("ola", "refund", at(0)).why, "role");
});
test("review days: a year for a how-to, 90 days for safety, with a warning 14 days before and the person who looks after it", () => {
  const D = new HelpDesk(STAFF, {}); live(D, "sell", 0); live(D, "report", 0, "safety");
  // safety is due on day 90: day 75 is 15 days before (nothing yet), day 76 is 14 days before, day 90 is the day itself, day 100 is 10 days over
  assert.deepEqual(D.due(at(75)), []); assert.deepEqual(D.due(at(76)), [{ id: "report", due: "2026-04-01", days: -14, by: "zoe" }]); assert.equal(D.overdue("report", at(90)), 0); assert.equal(D.overdue("report", at(100)), 10);
  assert.deepEqual(D.waits("zoe", at(100)), [{ id: "report", why: "due" }]); assert.equal(D.give("zoe", "report", "eli", at(100)).why, "role"); assert.equal(D.give("ines", "report", "kofi", at(100)).why, "person"); assert.ok(D.give("ines", "report", "eli", at(100)).ok);
  assert.deepEqual(D.waits("eli", at(100)), [{ id: "report", why: "due" }]); assert.ok(D.stillRight("eli", "report", at(100)).ok); assert.deepEqual(D.due(at(100)), []);
  // 2026-01-01 and 365 days is 2027-01-01, so on day 366 it is one day over
  assert.equal(D.overdue("sell", at(366)), 1);
});
test("articles that do not help: only from 5 answers up and from 40 in 100, the largest share first", () => {
  const D = new HelpDesk(STAFF, {}); for (const id of ["aa", "bb", "cc", "dd"]) live(D, id, 0);
  const say = (id: string, yes: number, no: number): void => { for (let n = 0; n < yes + no; n++) D.help.helpful({ account: `p${n}`, signedIn: true, businessStaff: false, partner: false, staff: false }, id, n < yes, n % 3 === 0 ? "out_of_date" : "hard_to_follow", "2026-01-02"); };
  say("aa", 7, 5); say("bb", 1, 3); say("cc", 6, 4); say("dd", 61, 39);
  // aa: 5 of 12 = 41.66%; bb: only 4 answers; cc: 4 of 10 = 40.00%; dd: 39 of 100 = 39.00%, under the line
  assert.deepEqual(D.notHelping().map((x) => [x.id, x.no, x.n, x.bp]), [["aa", 5, 12, 4_166], ["cc", 4, 10, 4_000]]);
  // aa's five noes are numbers 7 to 11: only 9 divides by 3, so four of them were hard to follow
  assert.equal(D.notHelping()[0]!.reason, "hard_to_follow");
});
test("a search nobody answered is taken on by one person and leaves the list once an article answers it", () => {
  const D = new HelpDesk(STAFF, {}); live(D, "sell", 0); const who = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
  for (let n = 0; n < 6; n++) D.help.search(who, "payroll", "2026-01-02", "en"); for (let n = 0; n < 4; n++) D.help.search(who, "barcode", "2026-01-02", "en");
  assert.deepEqual(D.gaps("en", at(1)), [{ words: "payroll", n: 6, by: "" }]); assert.equal(D.take("kofi", "en", "payroll").why, "role"); assert.ok(D.take("zoe", "en", "payroll").ok); assert.equal(D.take("ines", "en", "payroll").why, "taken"); assert.equal(D.gaps("en", at(1))[0]!.by, "zoe");
  live(D, "payroll", 2); assert.deepEqual(D.gaps("en", at(2)), []); assert.equal(D.help.gaps("en")[0]!.n, 6);
});
test("while writing: typed money and unknown facts are named, paragraphs part at an empty line, an address is free and safe", () => {
  assert.deepEqual(hdProblems({ title: "Price", summary: "It is $5.", body: ["{fact:languages} and {fact:moon}"] }, { languages: "50" }), { typed: true, unknown: ["moon"] }); assert.deepEqual(hdBody(" a\nb \n\n\n c "), ["a b", "c"]);
  const D = new HelpDesk(STAFF, {}); assert.equal(D.newId("How do I sell?"), "how_do_i_sell"); D.write("zoe", art("how_do_i_sell"), at(0)); assert.equal(D.newId("How do I sell?"), "how_do_i_sell_2"); assert.equal(D.newId("كيف أبيع؟"), "article");
});
test("on screen: from an empty form to a published article, nothing offline, and only what each person may do", () => {
  const D = new HelpDesk(STAFF, {}), log: string[] = []; let me = "zoe"; const st = newHdView(), act = (a: string, on = true, day = 0): boolean => helpDeskAct(D, st, L, me, on, at(day), a, (id, did, v) => log.push(`${id} ${did} ${v}`)), html = (day = 0): string => helpDeskHtml(D, L, st, me, at(day)), put = (k: string, v: string): string => helpDeskInput(D, st, me, at(0), `hd:${k}`, v);
  act("hd:new"); act("hd:save"); assert.equal((st.msg!.fix as { focus?: string }).focus, "hdTitle"); put("title", "How do I pay <b>staff</b>?"); put("summary", "It costs $5."); put("rest", "One.\n\nTwo."); assert.equal(put("kind", "money"), "chosen"); assert.ok(html().includes(EN["hd_e_typed"]!) && !html().includes("<b>staff"));
  act("hd:save", false); assert.equal(st.msg!.text, EN["offline"]); assert.equal(D.help.articles.length, 0); act("hd:save"); assert.equal(st.open, "how_do_i_pay_b_staff_b"); act("hd:send"); assert.ok(!html().includes("hd:yes"));
  me = "ines"; assert.ok(html().includes("hd:yes")); act("hd:back"); assert.equal((st.msg!.fix as { focus?: string }).focus, "hdNote"); act("hd:yes"); me = "kofi"; assert.ok(html().includes("hd:yes") && !html().includes("hd:edit")); act("hd:yes");
  me = "ines"; put("from", "2025-12-31"); act("hd:publish"); assert.equal((st.msg!.fix as { focus?: string }).focus, "hdFrom"); put("from", ""); act("hd:publish"); assert.equal(st.msg!.text, EN["hd_e_typed"]);
  act("hd:edit"); put("summary", "It is in your plan."); act("hd:save"); act("hd:send"); me = "eli"; act("hd:yes"); me = "kofi"; act("hd:yes"); me = "eli"; put("from", "2026-01-05"); act("hd:publish"); assert.equal(log.at(-1), "how_do_i_pay_b_staff_b published 1"); assert.ok(html().includes("2026-01-05") && html().includes("hd:down"));
  me = "ola"; assert.ok(!/hd:(yes|publish|edit|down|new|send)/.test(html())); assert.deepEqual(cpParts("help_writer"), ["articles"]); assert.ok(cpParts("owner").includes("articles") && !cpParts("feedback_lead").includes("articles"));
});
