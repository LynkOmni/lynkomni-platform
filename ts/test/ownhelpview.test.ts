/** A business's own desk on screen: every press works on the real engine, a helper sees only their work, and nothing typed becomes code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAT } from "../src/chat.generated.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { newOhvState, ohvDoc, ownDeskAct, ownDeskHtml, ownDeskInput, ownDeskSay, ownDeskTabs } from "../src/ownhelpview.js";
import type { OhvLook } from "../src/ownhelpview.js";
import type { Notice } from "../src/errorbox.js";
import type { ChatRegister } from "../src/chat.js";

const AT = Date.UTC(2027, 0, 4, 9) / 60_000, t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const L: OhvLook = { t, esc, lang: "en", dir: "ltr", reg: CHAT as unknown as ChatRegister, business: "Kivu Fresh Market", num: String, when: String, chat: { t, icon: () => "", chip: () => "", clock: String, reducedMotion: true } as OhvLook["chat"] };
const start = (): ReturnType<typeof newOhvState> => { const D = new OwnHelpDesk("plus", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }); D.open({ customer: "jean", name: "Jean <b>", way: "chat", text: "Late <script>", lang: "en", at: AT }); D.assign(AT); return newOhvState(D, "ama", AT + 5); };
/** Where the fix of the message leads: a box or a press. */
const fix = (st: { msg: Notice | null }): string => { const f = (st.msg as { fix?: { focus?: string; act?: string } } | null)?.fix; return f?.focus ?? f?.act ?? ""; };
test("a ticket from the list to solved, and the business's own name on every answer", () => {
  const st = start(), id = st.D.tickets[0]!.id; assert.equal(ownDeskHtml(L, st, "work").includes("<script>"), false); ownDeskAct(L, st, `ohv:open:${id}`);
  let h = ownDeskHtml(L, st, "work"); assert.match(h, /data-act="ohv:solve"[^>]* disabled/); assert.equal(h.includes("Jean <b>"), false);
  assert.equal(ownDeskSay(L, st, "It leaves now"), true); h = ownDeskHtml(L, st, "work"); assert.ok(h.includes("ch_line_business_joined Ama")); st.D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: ["en"] }, AT); st.me = "lea"; assert.ok(ownDeskHtml(L, st, "work").includes("Kivu Fresh Market")); st.me = "ama"; assert.equal(/LynkSupport/.test(h), false); assert.doesNotMatch(h, /data-act="ohv:solve"[^>]* disabled/);
  st.D.write("jean", id, "Where is it?", AT + 6); assert.equal(ownDeskSay(L, st, "Bye"), false); assert.ok(ownDeskHtml(L, st, "work").includes("ohv_since")); ownDeskAct(L, st, "ohv:read"); assert.equal(ownDeskSay(L, st, "Ten minutes"), true);
  ownDeskAct(L, st, "ohv:solve"); assert.equal(st.D.find(id)!.step, "solved"); assert.equal(st.open, "");
});
test("setting up: each kind is added through its form, a missing part names its box, and a limit points to the plan", () => {
  const st = start(), add = (part: string, f: Record<string, string>): void => { ownDeskInput(L, st, "ohv:part", part); ownDeskAct(L, st, "ohv:add"); for (const [k, v] of Object.entries(f)) ownDeskInput(L, st, `ohv:${k}`, v); ownDeskAct(L, st, "ohv:save"); };
  add("teams", { name: "Money" }); const money = st.D.teams[1]!.id; add("people", { name: "Ben", team: money }); assert.equal(st.D.people[1]!.role, "helper"); add("people", { name: "" }); assert.equal(fix(st), "ohvName"); add("people", { name: "Eve" }); assert.equal(fix(st), "ohvTeam");
  add("kinds", { name: "Refund", team: money, words: "money back, remboursement، استرداد" }); assert.deepEqual(st.D.kinds[0]!.words, ["money back", "remboursement", "استرداد"]);
  add("hours", { name: "Night", closed: "2027-02-30" }); assert.equal(fix(st), "ohvClosed"); add("hours", { name: "Night", closed: "2027-12-25" }); assert.deepEqual(st.D.hours[1]!.cal.holidays, ["2027-12-25"]); add("hours", { name: "Odd", from: "600", till: "600" }); assert.equal(fix(st), "ohvTill");
  add("ready", { name: "Late", text: "Hello {name}" }); add("articles", { name: "Return", text: "14 days" }); assert.equal(st.D.articles[0]!.live, false); ownDeskAct(L, st, `ohv:show:${st.D.articles[0]!.id}`); assert.equal(st.D.articles[0]!.live, true);
  add("rules", { then: "ready_answer", ready: st.D.ready[0]!.id, words: "late" }); assert.equal(st.D.rules[0]!.then, "ready_answer"); add("rules", { then: "team" }); assert.equal(fix(st), "ohvTeam"); ownDeskAct(L, st, `ohv:rule:${st.D.rules[0]!.id}`); assert.equal(st.D.rules[0]!.on, false);
  st.D.tier = "free"; add("teams", { name: "Third" }); assert.equal(fix(st), "sow:tab:plan");
});
test("passing on needs a team and a reason, and the report says what the desk did", () => {
  const st = start(), id = st.D.tickets[0]!.id; st.D.addTeam("ama", { name: "Money" }, AT); ownDeskAct(L, st, `ohv:open:${id}`); ownDeskAct(L, st, "ohv:tool:pass"); ownDeskAct(L, st, "ohv:pass"); assert.equal(fix(st), "ohvWhy"); ownDeskInput(L, st, "ohv:why", "About money"); ownDeskAct(L, st, "ohv:pass"); assert.equal(fix(st), "ohvTo"); ownDeskInput(L, st, "ohv:to", st.D.teams[1]!.id); ownDeskAct(L, st, "ohv:pass"); assert.equal(st.D.find(id)!.passed, 1);
  const d = ohvDoc(L, st)!; assert.deepEqual(d.sections[0]!.table!.rows[0], ["ohv_work", "1"]); assert.ok(ownDeskHtml(L, st, "report").includes("ohvout:xlsx"));
});
test("a helper has the tickets and nothing else", () => {
  const st = start(); st.D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, AT); st.me = "ben"; assert.deepEqual(ownDeskTabs(st), ["work"]); assert.equal(ownDeskHtml(L, st, "report").includes("ohv:take"), false); st.me = "ama"; assert.deepEqual(ownDeskTabs(st), ["work", "setup", "report"]);
});
