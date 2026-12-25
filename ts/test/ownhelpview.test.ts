/** A business's own desk on screen: every press works on the real engine, a helper sees only their work, and nothing typed becomes code. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHAT } from "../src/chat.generated.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { newOhvState, ohvDoc, ownDeskAct, ownDeskFile, ownDeskHtml, ownDeskInput, ownDeskSay, ownDeskTabs } from "../src/ownhelpview.js";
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
  const st = start(), add = (part: string, f: Record<string, string>, team = ""): void => { ownDeskInput(L, st, "ohv:part", part); ownDeskAct(L, st, "ohv:add"); if (team) ownDeskAct(L, st, `ohv:member:${team}`); for (const [k, v] of Object.entries(f)) ownDeskInput(L, st, `ohv:${k}`, v); ownDeskAct(L, st, "ohv:save"); };
  add("teams", { name: "Money" }); const money = st.D.teams[1]!.id; add("people", { name: "Ben" }, money); assert.equal(st.D.people[1]!.role, "helper"); add("people", { name: "" }); assert.equal(fix(st), "ohvName"); add("people", { name: "Eve" }); assert.equal(fix(st), "ohvTeams");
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
test("one problem behind three tickets: linked, taken apart again, and one answer that is read before it goes", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), ids = ["jean", "kofi", "grace"].map((c) => D.open({ customer: c, name: c, way: "chat", text: `Late ${c}`, lang: "en", at: AT }).id!), st = newOhvState(D, "ama", AT); D.assign(AT);
  ownDeskAct(L, st, `ohv:open:${ids[0]}`); ownDeskAct(L, st, "ohv:tool:tie"); ownDeskAct(L, st, `ohv:choose:${ids[1]}`); ownDeskAct(L, st, `ohv:choose:${ids[2]}`); ownDeskAct(L, st, "ohv:tie"); assert.equal(D.find(ids[2]!)!.main, ids[0]);
  ownDeskAct(L, st, `ohv:untie:${ids[2]}`); assert.equal(D.find(ids[2]!)!.main, null); ownDeskAct(L, st, "ohv:all"); assert.equal(fix(st), "ohvAll"); ownDeskInput(L, st, "ohv:all", "The road is open again"); ownDeskAct(L, st, "ohv:all"); assert.equal(D.find(ids[0]!)!.step, "with_helper"); assert.ok(ownDeskHtml(L, st, "work").includes("ohv_all_ask 2"));
  ownDeskAct(L, st, "ohv:all:yes"); assert.deepEqual(ids.map((x) => D.find(x)!.step), ["solved", "solved", "with_helper"]); assert.equal(D.find(ids[1]!)!.messages.at(-1)!.text, "The road is open again");
});
test("another team answers what it was asked, a lead reads a low rating, and neither is ever about their own work", () => {
  const D = new OwnHelpDesk("max", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), money = D.addTeam("ama", { name: "Money" }, AT).id!; D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: [money], langs: ["en"] }, AT);
  const id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "Paid twice", lang: "en", at: AT }).id!; D.assign(AT); D.ask("ama", id, money, "Was it paid twice?", AT); const a = D.find(id)!.asks[0]!.id;
  const ben = newOhvState(D, "ben", AT); assert.ok(ownDeskHtml(L, ben, "work").includes("ohv_asked")); ownDeskAct(L, ben, `ohv:open:${id}`); ownDeskAct(L, ben, `ohv:reply:${a}`); assert.equal(fix(ben), `ohvReply_${a}`); ownDeskInput(L, ben, `ohv:reply_${a}`, "Yes, twice"); ownDeskAct(L, ben, `ohv:reply:${a}`); assert.equal(D.find(id)!.asks[0]!.answer, "Yes, twice"); assert.equal(D.askedOf("ben").length, 0);
  D.addPerson("ama", { id: "lea", name: "Lea", role: "lead", teams: ["t1"], langs: ["en"] }, AT); D.say("ama", id, "It is on its way back", AT + 1, 1); D.solve("ama", id, AT + 2); D.rate("jean", id, 1); assert.equal(D.toReview("ama").length, 0);
  const lea = newOhvState(D, "lea", AT + 3); assert.ok(ownDeskHtml(L, lea, "work").includes("sud_review")); ownDeskAct(L, lea, `ohv:open:${id}`); ownDeskAct(L, lea, "ohv:review:better"); assert.equal(fix(lea), "ohvRead"); ownDeskInput(L, lea, "ohv:readwhy", "Say when"); ownDeskAct(L, lea, "ohv:review:better"); const st = newOhvState(D, "ama", AT + 4); ownDeskAct(L, st, `ohv:open:${id}`); assert.ok(ownDeskHtml(L, st, "work").includes("Say when"));
});
test("changing and removing: what is still used names what uses it, and nobody's open ticket is lost", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), st = newOhvState(D, "ama", AT), part = (p: string): void => { ownDeskInput(L, st, "ohv:part", p); }, save = (id: string, f: Record<string, string>): void => { ownDeskAct(L, st, `ohv:edit:${id}`); for (const [k, v] of Object.entries(f)) ownDeskInput(L, st, `ohv:${k}`, v); ownDeskAct(L, st, "ohv:save"); };
  const money = D.addTeam("ama", { name: "Money" }, AT).id!, k = D.addKind("ama", { name: "Refund", team: money, words: ["refund"] }, AT).id!; D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: [money], langs: ["en"] }, AT); D.setOnline("ben", true, AT); const id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "My refund", lang: "en", at: AT }).id!; D.assign(AT); assert.equal(D.find(id)!.helper, "ben");
  part("teams"); save(money, { name: "Payments", answer: "60" }); assert.deepEqual([D.teams[1]!.name, D.teams[1]!.answer, D.teams[1]!.solve], ["Payments", 60, 1440]); ownDeskAct(L, st, `ohv:gone:${money}`); assert.equal(D.teams.length, 2); ownDeskAct(L, st, `ohv:remove:${money}`); assert.equal(D.teams.length, 2); assert.ok(ownDeskHtml(L, st, "setup").includes("ohv_in_use Refund"));
  part("hours"); ownDeskAct(L, st, "ohv:remove:h1"); assert.ok(ownDeskHtml(L, st, "setup").includes("ohv_in_use Help")); save("h1", { name: "All week", closed: "2027-12-25" }); assert.equal(D.hours[0]!.name, "All week"); assert.deepEqual(D.hours[0]!.cal.holidays, ["2027-12-25"]);
  part("people"); ownDeskAct(L, st, "ohv:gone:ben"); assert.ok(ownDeskHtml(L, st, "setup").includes("ohv_sure_person")); ownDeskAct(L, st, "ohv:remove:ama"); assert.ok(ownDeskHtml(L, st, "setup").includes("ohv_last_owner")); save("ben", { name: "Benoit", role: "lead" }); assert.equal(D.person("ben")!.role, "lead"); assert.equal(D.find(id)!.helper, "ben");
  ownDeskAct(L, st, "ohv:remove:ben"); assert.equal(D.people.length, 1); assert.equal(D.find(id)!.step, "waiting"); part("kinds"); ownDeskAct(L, st, `ohv:remove:${k}`); assert.equal(D.find(id)!.kind, ""); assert.equal(D.find(id)!.team, money);
  const r = D.addReady("ama", { title: "Late", text: { en: "Soon", fr: "Bientôt" } }, AT).id!; D.addRule("ama", { when: "late", words: [], then: "ready_answer", value: r }, AT); part("ready"); ownDeskAct(L, st, `ohv:remove:${r}`); assert.ok(ownDeskHtml(L, st, "setup").includes("ohv_in_use ohv_rules")); save(r, { text: "Today" }); assert.deepEqual(D.ready[0]!.text, { en: "Today", fr: "Bientôt" });
  part("rules"); save(D.rules[0]!.id, { then: "tell_lead" }); assert.equal(D.rules[0]!.then, "tell_lead"); ownDeskAct(L, st, `ohv:remove:${D.rules[0]!.id}`); part("ready"); ownDeskAct(L, st, `ohv:remove:${r}`); assert.equal(D.ready.length, 0);
});
test("files: refused with the reason before they are sent, seen by the other side only after the check, held ones decided by a lead", () => {
  const D = new OwnHelpDesk("plus", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }), id = D.open({ customer: "jean", name: "Jean", way: "chat", text: "Late", lang: "en", at: AT }).id!; D.assign(AT); D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["en"] }, AT);
  const st = newOhvState(D, "ama", AT), head = (s: string): Uint8Array => new TextEncoder().encode(s), file = (name: string, h: Uint8Array, size = 5000) => ({ name, size, head: h, blob: new Blob([]) }), has = (x: string): boolean => ownDeskHtml(L, st, "work").includes(x); ownDeskAct(L, st, `ohv:open:${id}`);
  assert.equal(ownDeskFile(L, st, "a", file("setup.exe", new Uint8Array([0x4d, 0x5a]))), false); assert.ok(has("ohv_f_program")); assert.equal(ownDeskFile(L, st, "a", file("film.pdf", head("%PDF-1.7"), 501 * 1024 * 1024)), false); assert.ok(has("ohv_f_big 500")); assert.equal(D.find(id)!.messages.length, 1);        // Plus sends up to 500 MB
  assert.equal(ownDeskFile(L, st, "a", file("bill <b>.pdf", head("%PDF-1.7"))), true); assert.ok(has("bill &lt;b&gt;.pdf") && has("ohv_f_waits") && !has("bill <b>")); assert.equal(D.forCustomer("jean", id)!.messages.length, 1); D.checked(id, "a", "safe", AT); assert.equal(D.forCustomer("jean", id)!.messages.length, 2); assert.equal(D.find(id)!.answered, AT);
  D.attach("jean", id, { id: "b", name: "secret-name.jpg", size: 9000 }, AT); assert.equal(has("secret-name"), false); D.checked(id, "b", "held", AT); assert.ok(has("secret-name") && has("ohv:letfile:b")); const ben = newOhvState(D, "ben", AT); ownDeskAct(L, ben, `ohv:open:${id}`); const h = ownDeskHtml(L, ben, "work"); assert.equal(h.includes("secret-name") || h.includes("ohv:letfile"), false);
  ownDeskAct(L, st, "ohv:letfile:b"); assert.equal(D.find(id)!.messages.at(-1)!.file!.state, "warned"); assert.ok(has("ohv_f_warn")); assert.ok(ownDeskHtml(L, ben, "work").includes("secret-name"));
});
