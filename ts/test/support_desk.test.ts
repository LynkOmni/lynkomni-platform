/** The support team's desk (build section 6, LynkSupport): what each helper sees and can do. Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import type { SuAsk } from "../src/supportlive.js";
import { LiveHelp } from "../src/helplive.js";
import { LiveStatus } from "../src/statuslive.js";
import { SupportAutomations } from "../src/supportauto.js";
import { CHAT } from "../src/chat.generated.js";
import { newSudState, sudDraft, sudMine, sudSay, supportDeskAct, supportDeskHtml } from "../src/supportdesk.js";
import { supportTalk } from "../src/supporttalk.js";
import type { SudLook } from "../src/supportdesk.js";

const MON = Date.UTC(2026, 11, 21) / 60_000, at = (h: number, m = 0): number => MON + h * 60 + m;       // Monday 21 December 2026
const t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const L: SudLook = { lang: "en", t, esc, reg: CHAT, name: (id) => `<${id}>`, when: (n) => `@${n - MON}`, chat: { t, icon: () => "", chip: (s) => s, clock: (n) => `@${n - MON}`, reducedMotion: true } };
const ask = (x: Partial<SuAsk> = {}): SuAsk => ({ account: "ama", topic: "technical", side: "internal", asks: "business", service: "lynkpos", level: "help", lang: "en", country: "GH", text: "The printer stopped", at: at(9), ...x });
/** A person asks, and asks to talk to someone (the fast lane does that by itself). */
function put(H: LiveSupport, x: SuAsk): string { const id = H.open(x).id!; if (H.find(id)!.step === "assistant") H.person(id, x.at); return id; }
function desk() {
  const H = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }, { id: "sam", desk: "safety", langs: ["en"], lead: true, online: true, last: 0 }]);
  const A = new SupportAutomations(H, new LiveHelp({}, {}), new LiveStatus({}, 0), (account) => ({ account, signedIn: true, businessStaff: false, partner: false, staff: false }));
  return { H, A, st: newSudState("ana", at(10)) };
}

test("a helper sees only their own desk; the safety desk's request never reaches anyone else", () => {
  const { H, A, st } = desk(); put(H, ask()); const s = put(H, ask({ account: "juma", topic: "safety", text: "Someone is in danger" })); H.assign(at(9, 5)); st.open = s;
  const html = supportDeskHtml(H, A, L, st); assert.equal(sudMine(H, "ana").length, 1); assert.ok(html.includes("The printer stopped")); assert.ok(!html.includes("Someone is in danger")); assert.ok(!html.includes("juma"));
  assert.ok(supportDeskHtml(H, A, L, { ...st, me: "sam" }).includes("Someone is in danger"));
});

test("both clocks count business minutes; solving waits for a first answer", () => {
  const { H, A, st } = desk(), id = put(H, ask()); H.assign(at(9, 5)); st.open = id;
  let html = supportDeskHtml(H, A, L, st); assert.ok(html.includes("sud_used 60 480")); assert.ok(html.includes("sud_answer_first"));       // 09:00 to 10:00 of 8 hours
  assert.ok(sudSay(H, st, t, "Fixed")); html = supportDeskHtml(H, A, L, st); assert.ok(html.includes("sud_c_met")); assert.ok(!html.includes("sud_answer_first"));
  st.now = at(11); supportDeskAct(H, A, st, t, "sud:solve"); assert.equal(H.find(id)!.step, "resolved"); assert.equal(st.msg!.text, "sud_ok_solved");
});

test("waiting on the customer stops the time to solve", () => {
  const { H, st } = desk(), id = put(H, ask()); H.assign(at(9, 5)); st.open = id; assert.ok(sudSay(H, st, t, "Which printer?", true));
  const k = H.clocks(id, at(15))!.resolve; assert.equal(k.state, "paused"); assert.equal(k.elapsed, 60);                                    // 09:00 to 10:00 only
});

test("two requests from one person join only with a reason, and both histories stay", () => {
  const { H, A, st } = desk(), a = put(H, ask()), b = put(H, ask({ text: "It stopped again", at: at(9, 40) })); H.assign(at(9, 45)); st.open = a;
  assert.ok(supportDeskHtml(H, A, L, st).includes(`sud:joining:${b}`)); supportDeskAct(H, A, st, t, `sud:joining:${b}`);
  supportDeskAct(H, A, st, t, `sud:join:${b}`); assert.equal(st.msg!.text, "sud_write_why"); assert.notEqual(H.find(b)!.step, "closed");
  st.why = "Same printer"; supportDeskAct(H, A, st, t, `sud:join:${b}`); assert.equal(st.msg!.text, "sud_both"); assert.equal(H.cases.length, 2);
  const html = supportDeskHtml(H, A, L, st); assert.ok(html.includes("sud_h_joined")); assert.ok(html.includes("It stopped again")); assert.equal(sudMine(H, "ana").length, 1);
});

test("another person's request is never offered for joining", () => {
  const { H, A, st } = desk(); st.open = put(H, ask()); put(H, ask({ account: "kofi" })); H.assign(at(9, 5)); assert.ok(!supportDeskHtml(H, A, L, st).includes("sud_others"));
});

test("without a link nothing is sent or claimed, and the words typed stay", () => {
  const { H, A, st } = desk(), id = put(H, ask()); H.assign(at(9, 5)); Object.assign(st, { open: id, online: false, draft: "Fixed", note: "Check cable" });
  assert.equal(sudSay(H, st, t, "Fixed"), false); assert.equal(st.draft, "Fixed"); assert.equal(st.msg!.text, "offline"); assert.equal(H.find(id)!.answered, null);
  for (const a of ["sud:note", "sud:solve", "sud:join:x"]) { supportDeskAct(H, A, st, t, a); assert.equal(st.msg!.text, "offline"); } assert.equal(st.note, "Check cable"); assert.equal(H.find(id)!.messages.length, 1);
});

test("a suggestion never says a sentence twice, nor what the person was already told", () => {
  assert.equal(sudDraft(["Open it.", "Open it.", "Print a page."], []), "Open it. Print a page."); assert.equal(sudDraft(["Open it."], ["Open it."]), ""); assert.equal(sudDraft([], []), "");
});

test("typed words are never read as page code", () => {
  const { H, A, st } = desk(); st.open = put(H, ask({ text: "<img src=x>" })); H.assign(at(9, 5)); assert.ok(!supportDeskHtml(H, A, L, st).includes("<img src=x"));
});

test("the desk and the person's page read one conversation: names with LynkSupport, arrivals as lines, LynkAssist's help for the helper only", () => {
  const { H, st } = desk(), id = put(H, ask()); H.assign(at(9, 5)); st.open = id; assert.ok(sudSay(H, st, t, "Fixed"));
  const c = H.find(id)!, mine = supportTalk(H, c, { name: (x) => `N-${x}`, now: at(11), me: "ana" }), theirs = supportTalk(H, c, { name: (x) => `N-${x}`, now: at(11), me: c.account });
  assert.deepEqual(mine.msgs.map((m) => m.line?.kind ?? m.author), ["customer", "joined", "support"]);
  assert.deepEqual(mine.msgs.map((m) => m.out), [false, false, true]); assert.deepEqual(theirs.msgs.map((m) => m.out), [true, false, false]);
  assert.deepEqual([mine.msgs[2]!.from, mine.live, theirs.msgs[1]!.line!.values], [{ name: "N-ana", supervisor: false }, "ana", { name: "N-ana" }]);
});
