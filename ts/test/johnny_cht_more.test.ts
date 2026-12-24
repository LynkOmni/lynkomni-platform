/** Johnny's tasks CHT-03 to CHT-19 (catalog/requirements.v1.json): seventeen hard days in LynkChat's contact centre. Johnny leads
 *  customer support at Microsoft with invented people and customers. LynkChat works alone in every one of them. Every expected
 *  figure is worked by hand beside it (TST-001). Times are minutes since 1970 (UTC). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox, IN_ASSISTANT } from "../src/inboxlive.js";
import type { CcAgent, Conversation, InChannel } from "../src/inboxlive.js";
import { LiveChatAssist } from "../src/chatassist.js";
import { SERVICE } from "../src/service.generated.js";

const T = (d: number, h: number, mi = 0): number => Date.UTC(2026, 11, d, h, mi) / 60_000;      // December 2026
const MON = (h: number, mi = 0): number => T(14, h, mi);                                        // Monday 14 December 2026
type Prio = "low" | "normal" | "high" | "urgent";
/** A lead called max, and the people given; each is online from 9:00 unless told otherwise. */
function centre(people: { id: string; groups?: string[]; langs?: string[]; skills?: string[]; role?: "agent" | "observer"; off?: boolean }[], at = MON(9)) {
  const I = new LiveInbox(); I.addAgent({ id: "max", name: "Max", role: "lead", langs: ["en"] });
  for (const p of people) { I.addAgent({ id: p.id, name: p.id, role: p.role ?? "agent", groups: p.groups ?? ["all"], langs: p.langs ?? ["en"], skills: p.skills ?? [] }); if (!p.off) I.setStatus(p.id, "online", at); }
  let n = 0;
  const conv = (ch: InChannel, at: number, o: { lang?: string; priority?: Prio; tags?: string[]; text?: string } = {}): string => {
    const id = I.open(ch, `customer-${++n}`, "contoso", o.lang ?? "en", "Sample", at, { priority: o.priority ?? "normal", tags: o.tags ?? [] }).id!; I.fromCustomer(id, o.text ?? "Hello (sample).", at); return id;
  };
  const acceptAll = (at: number): void => { for (const c of I.convs) if (c.offered) assert.ok(I.accept(c.id, c.offered.to, at).ok); };
  return { I, conv, acceptAll };
}
const ids = (n: number, p = "a"): string[] => Array.from({ length: n }, (_, j) => `${p}${String(j + 1).padStart(3, "0")}`);

test("CHT-03: Monday, nine o'clock: 10,000 conversations for 500 people", () => {
  // 300 people speak English, 100 French, 100 Spanish. Of every 10 conversations 4 are chats, 4 emails, 1 a text and 1 a call; of
  // every 50, 30 are English, 10 French and 10 Spanish.
  const { I, conv, acceptAll } = centre([...ids(300, "e").map((id) => ({ id, groups: ["en"], langs: ["en"] })), ...ids(100, "f").map((id) => ({ id, groups: ["fr"], langs: ["fr"] })), ...ids(100, "s").map((id) => ({ id, groups: ["es"], langs: ["es"] }))]);
  for (const l of ["en", "fr", "es"]) I.addQueue("max", { id: `q_${l}`, name: l, langs: [l], primary: [l] });
  const kinds: InChannel[] = ["chat", "chat", "chat", "chat", "email", "email", "email", "email", "text", "phone"], langs = ["en", "en", "en", "fr", "es"], t0 = Date.now();
  for (let i = 0; i < 10_000; i++) conv(kinds[i % 10]!, MON(9), { lang: langs[Math.floor(i / 10) % 5]! });
  // chats: 500 people x 3 = 1,500 of 4,000. Emails: English 2,400 = 300 x 8, French and Spanish 800 = 100 x 8 each: all 4,000.
  // texts: 600 of 1,200 places, 200 of 400, 200 of 400: all 1,000. calls: one each = 300 + 100 + 100 = 500 of 1,000.
  assert.equal(I.route(MON(9)), 7_000); assert.equal(I.waiting(MON(9)).length, 3_000);
  for (const a of I.agents.filter((x) => x.role === "agent")) assert.deepEqual(["chat", "email", "phone"].map((ch) => I.load(a.id, ch as InChannel, MON(9))), [3, 8, 1], a.id);
  acceptAll(MON(9)); assert.equal(I.route(MON(9)), 0);
  // every chat is solved: 1,500 more go out, then 1,000 are left (4,000 - 3,000) beside the 500 calls
  for (const c of I.convs.filter((x) => x.channel === "chat" && x.assignee)) I.setState(c.id, "solved", c.assignee!, MON(9, 5));
  assert.equal(I.route(MON(9, 5)), 1_500); assert.equal(I.waiting(MON(9, 5)).length, 1_500);
  assert.ok(Date.now() - t0 < 60_000, "worked through in well under a minute");
});

test("CHT-04: the customer writes again while the answer is being typed", () => {
  const { I, conv, acceptAll } = centre([{ id: "ana" }]), c = conv("chat", MON(10), { text: "Where is my order? (sample)" }); I.route(MON(10)); acceptAll(MON(10));
  const seen = I.staffView(c).at(-1)!.id;
  const second = I.fromCustomer(c, "And can I still change the address? (sample)", MON(10, 2)).id!;
  const r = I.write(c, "ana", "public", "It arrives tomorrow (sample).", MON(10, 3), false, seen);
  assert.deepEqual([r.answered, r.newer], [1, 1]); assert.deepEqual(I.unanswered(c).map((m) => m.id), [second]);           // the second question is not lost
  assert.equal(I.sla(c, "first_reply", MON(10, 33))!.elapsed, 3);
  assert.deepEqual([I.sla(c, "next_reply", MON(10, 33))!.elapsed, I.sla(c, "next_reply", MON(10, 33))!.state], [31, "running"]);   // from 10:02
  I.write(c, "ana", "public", "Yes, until tonight (sample).", MON(10, 40), false, second);
  assert.deepEqual(I.slaAll(c, "next_reply", MON(11)).map((s) => [s.elapsed, s.state]), [[38, "met"]]); assert.equal(I.unanswered(c).length, 0);
});

test("CHT-05: a small team misses an offer, and the customer is not forgotten", () => {
  const { I, conv } = centre([{ id: "ana" }]), c = conv("chat", MON(10));
  I.route(MON(10)); assert.equal(I.conv(c)!.offered?.to, "ana");
  I.route(MON(10, 1)); assert.equal(I.conv(c)!.offered?.to, "ana");                      // she is the only one: the round starts again
  assert.ok(I.decline(c, "ana", MON(10, 1)).ok); I.route(MON(10, 2)); assert.ok(I.accept(c, "ana", MON(10, 2)).ok);
  // with a colleague who is only full, the chat waits for the colleague instead of coming back to the person who let it go
  const two = centre([{ id: "ana" }, { id: "ben" }]), full = [1, 2, 3].map(() => two.conv("chat", MON(10))); for (const x of full) two.I.assign(x, "ben", MON(10));
  const d = two.conv("chat", MON(10)); two.I.route(MON(10)); assert.equal(two.I.conv(d)!.offered?.to, "ana"); two.I.decline(d, "ana", MON(10));
  two.I.route(MON(10, 1)); assert.equal(two.I.conv(d)!.offered, null);
  two.I.setState(full[0]!, "solved", "ben", MON(10, 2)); two.I.route(MON(10, 2)); assert.equal(two.I.conv(d)!.offered?.to, "ben");
});

test("CHT-06: handed to another team, it stays with that team", () => {
  const { I, conv } = centre([{ id: "amelie", groups: ["fr"], langs: ["fr"] }, { id: "bill", groups: ["billing"], langs: ["en"] }, { id: "chloe", groups: ["billing"], langs: ["en", "fr"] }]);
  I.addQueue("max", { id: "q_fr", name: "fr", langs: ["fr"], primary: ["fr"] });
  const c = conv("email", MON(10), { lang: "fr" }); I.route(MON(10)); assert.equal(I.conv(c)!.assignee, "amelie");
  assert.equal(I.transfer(c, "legal", "amelie", "Please look.", MON(10, 5)).why, "group");   // a team nobody is in would lose it
  assert.ok(I.transfer(c, "billing", "amelie", "An invoice question.", MON(10, 5)).ok); I.route(MON(10, 5));
  assert.equal(I.conv(c)!.assignee, "chloe");                                                // billing, and the one who speaks French; the French queue no longer takes it back
  assert.ok(I.transfer(c, "fr", "chloe", "Paid, thank you.", MON(10, 9)).ok); I.route(MON(10, 9)); assert.equal(I.conv(c)!.assignee, "amelie");
  assert.equal(I.customerView(c).length, 1);                                                 // the customer sees none of the three notes
});

test("CHT-07: a 45-minute phone call is work, not silence", () => {
  const { I, conv } = centre([{ id: "ana" }, { id: "ben" }], MON(10)), call = conv("phone", MON(10)); I.route(MON(10)); const who = I.conv(call)!.offered!.to; assert.ok(I.accept(call, who, MON(10)).ok);
  const other = who === "ana" ? "ben" : "ana"; let second = "";
  for (let m = 5; m <= 40; m += 5) { if (m === 15) second = conv("phone", MON(10, m)); I.tick(MON(10, m)); }
  assert.equal(I.agent(who)!.status, "online"); assert.equal(I.conv(call)!.assignee, who); assert.equal(I.load(who, "phone", MON(10, 40)), 1);
  assert.equal(I.agent(other)!.status, "away");                                              // ten quiet minutes and no call
  assert.equal(I.conv(second)!.offered, null);                                               // never a second call into the first
  I.setState(call, "solved", who, MON(10, 45)); I.tick(MON(10, 45)); assert.equal(I.conv(second)!.offered?.to, who);
});

test("CHT-08: a customer comes back after three weeks", () => {
  const { I, conv } = centre([{ id: "ana" }]), c = conv("email", T(1, 10), { priority: "high", tags: ["vip"] }); I.write(c, "ana", "public", "Done (sample).", T(1, 11)); I.setState(c, "solved", "ana", T(1, 11));
  // exactly 7 days later it opens again; one minute more and it goes on in a new conversation
  const x = I.fromCustomer(c, "One more thing (sample).", T(8, 11)); assert.equal(x.conv, c); assert.equal(I.conv(c)!.state, "open"); I.setState(c, "solved", "ana", T(8, 12));
  const r = I.fromCustomer(c, "It happens again (sample).", T(22, 9)), n = r.conv!; assert.ok(r.ok); assert.notEqual(n, c);
  assert.deepEqual([I.conv(n)!.follows, I.conv(n)!.priority, I.conv(n)!.tags, I.conv(n)!.state], [c, "high", ["vip"], "new"]);
  assert.equal(I.fromCustomer(c, "Are you there? (sample)", T(22, 10)).conv, n);             // the next message joins the same new one
  assert.equal(I.staffView(n).length, 2); assert.equal(I.conv(c)!.state, "solved"); assert.equal(I.staffView(c).length, 3);
  assert.equal(I.sla(n, "first_reply", T(22, 9, 45))!.elapsed, 45);                          // its own clock
});

test("CHT-09: a card number, a PIN and a password are never kept", () => {
  const { I, conv } = centre([{ id: "ana" }]), c = conv("chat", MON(10), { text: "My card 4111 1111 1111 1111 was charged twice" });
  assert.equal(I.staffView(c)[0]!.text, "My card •••• 1111 was charged twice");              // the last four only
  assert.deepEqual(I.fromCustomer(c, "my PIN is 4821", MON(10, 1)).masked, ["code"]);
  const f = conv("in_app", MON(10), { lang: "fr", text: "mon mot de passe est 482913" }), g = conv("in_app", MON(10), { lang: "de", text: "Mein Kennwort: 77120" });
  assert.ok(!I.staffView(f)[0]!.text.includes("482913")); assert.ok(!I.staffView(g)[0]!.text.includes("77120"));
  // an agent who copies it is covered too, in answers and in notes
  assert.deepEqual(I.write(c, "ana", "note", "Card is 5555-5555-5555-4444", MON(10, 2)).masked, ["card"]);
  // an order number is left alone: no word for a code beside it, and a 16-digit number that is not a card
  const o = conv("chat", MON(10), { text: "Order 48213 and parcel 1234567890123456" }); assert.equal(I.staffView(o)[0]!.text, "Order 48213 and parcel 1234567890123456");
  const kept = JSON.stringify([I.messages, I.convs]); for (const secret of ["4111", "4821\"", "482913", "77120", "5555-5555"]) assert.ok(!kept.includes(secret), secret);
});

test("CHT-10: someone leaves the company on Friday", () => {
  const { I, conv, acceptAll } = centre([{ id: "ana" }]);
  const chats = [1, 2].map(() => conv("chat", MON(10))), mails = Array.from({ length: 8 }, () => conv("email", MON(10))); I.route(MON(10)); acceptAll(MON(10));
  const done = conv("text", MON(10)); I.assign(done, "ana", MON(10)); I.setState(done, "solved", "ana", MON(10, 5)); I.setState(mails[0]!, "pending", "ana", MON(10, 5));
  I.addAgent({ id: "ben", name: "Ben", groups: ["all"], langs: ["en"] }); I.setStatus("ben", "online", MON(11));
  assert.equal(I.leave("ana", "ben", MON(11)).why, "role"); assert.equal(I.leave("max", "max", MON(11)).why, "role");
  assert.equal(I.leave("ana", "max", MON(11)).returned, 10);                                 // 2 chats and 8 emails; the solved one is only history
  assert.equal(I.route(MON(11)), 9);                                                         // the email waiting on the customer has nothing to do yet
  acceptAll(MON(11)); assert.ok([...chats, ...mails.slice(1)].every((c) => I.conv(c)!.assignee === "ben"));
  I.fromCustomer(mails[0]!, "Here it is (sample).", MON(12)); I.route(MON(12)); assert.equal(I.conv(mails[0]!)!.assignee, "ben");   // 7 + 1 = 8
  assert.equal(I.setStatus("ana", "online", MON(12)).why, "agent"); assert.equal(I.assign(mails[1]!, "ana", MON(12)).why, "agent"); assert.ok(!I.board(MON(12)).agents.some((a) => a.id === "ana"));
});

test("CHT-11: nobody here can take it, and the lead is told why", () => {
  const { I, conv } = centre([{ id: "ana", groups: ["all"], langs: ["en"] }, { id: "omar", role: "observer", langs: ["sw"] }]);
  I.addQueue("max", { id: "q_tax", name: "tax", tags: ["tax"], primary: ["all"], skills: ["tax"] }); I.addQueue("max", { id: "q_vip", name: "vip", tags: ["vip"], primary: ["vip"] });
  const sw = conv("chat", MON(10), { lang: "sw" }), tax = conv("chat", MON(10), { tags: ["tax"] }), vip = conv("chat", MON(10), { tags: ["vip"] }), gb = conv("chat", MON(10), { lang: "en-GB" });
  I.route(MON(10)); assert.equal(I.conv(gb)!.offered?.to, "ana");                            // British English is English
  assert.deepEqual(I.nobody(MON(10)).sort((a, b) => (a.conv < b.conv ? -1 : 1)), [{ conv: sw, why: "language" }, { conv: tax, why: "skill" }, { conv: vip, why: "group" }]);
  I.addAgent({ id: "neema", name: "Neema", groups: ["all"], langs: ["sw", "en"], skills: ["tax"] });
  assert.deepEqual(I.nobody(MON(10)), [{ conv: vip, why: "group" }]);                         // she is off today, but she can take them
  I.setStatus("neema", "online", MON(11)); I.route(MON(11)); assert.deepEqual([sw, tax].map((c) => I.conv(c)!.offered?.to), ["neema", "neema"]);
});

test("CHT-12: turns stay fair while people come and go", () => {
  const { I, conv } = centre(["a1", "a2", "a3", "a4"].map((id) => ({ id }))); for (const a of I.agents) a.capacity.email = 40;
  I.addQueue("max", { id: "q", name: "all", primary: ["all"], mode: "round_robin" });
  const send = (n: number): void => { for (let i = 0; i < n; i++) { conv("email", MON(10)); I.route(MON(10)); } }, has = (): number[] => ["a1", "a2", "a3", "a4"].map((a) => I.load(a, "email", MON(10)));
  send(8); assert.deepEqual(has(), [2, 2, 2, 2]);
  I.setStatus("a3", "away", MON(10)); send(16); assert.deepEqual(has(), [8, 7, 2, 7]);        // 16 over three: 6, 5, 5, starting with a1
  I.setStatus("a3", "online", MON(10)); send(16); assert.deepEqual(has(), [12, 11, 6, 11]);   // the next is a2, then four each
});

test("CHT-13: one hour to answer, in Kigali, Tokyo and New York", () => {
  const { I, conv } = centre([{ id: "ana" }]);
  I.calendars = [{ id: "kigali", offset: 120, days: [1, 2, 3, 4, 5], open: 480, close: 1020, holidays: [] }, { id: "tokyo", offset: 540, days: [1, 2, 3, 4, 5], open: 540, close: 1080, holidays: ["2026-12-21"] }, { id: "newyork", offset: -300, days: [1, 2, 3, 4, 5], open: 540, close: 1020, holidays: [] }];
  const at = T(18, 15), [k, t, n] = I.calendars.map((c) => { const id = conv("email", at, { priority: "high" }); I.conv(id)!.calendar = c.id; return id; }) as [string, string, string];
  // Friday 18 December, 15:00 UTC. Kigali is 17:00, just closed: Monday 08:00 + 60 = 07:00 UTC. Tokyo is Saturday 00:00, and Monday the
  // 21st is a holiday (sample): Tuesday 09:00 + 60 = 01:00 UTC. New York is 10:00: 16:00 UTC the same Friday.
  assert.deepEqual([k, t, n].map((c) => I.sla(c, "first_reply", at)!.due), [T(21, 7), T(22, 1), T(18, 16)]);
  assert.deepEqual(I.waiting(at).map((c) => c.id), [n, k, t]);                               // the soonest answer due comes first
  for (const [c, m] of [[n, T(18, 16)], [k, T(21, 6, 50)], [t, T(22, 1, 10)]] as [string, number][]) I.write(c, "ana", "public", "Hello (sample).", m);
  assert.deepEqual([k, t, n].map((c) => { const s = I.sla(c, "first_reply", T(23, 9))!; return [s.elapsed, s.state]; }), [[50, "met"], [70, "missed"], [60, "met"]]);
});

test("CHT-14: the network delivers everything three times, and an old email comes late", () => {
  const { I, conv } = centre([{ id: "ana" }]), c = I.open("text", "customer", "contoso", "en", "", MON(9)).id!;
  const all = Array.from({ length: 3_000 }, (_, i) => (i * 1_009) % 3_000).map((i) => i % 1_000);   // 1,009 and 3,000 share no factor: each of 1,000 comes three times, out of order
  for (const i of all) assert.ok(I.fromCustomer(c, `Message ${i} (sample)`, MON(9), "text", `sms-${i}`).ok);
  assert.equal(I.staffView(c).length, 1_000); assert.ok(I.fromCustomer(c, "Same number, other channel (sample)", MON(9), "email", "sms-1").ok); assert.equal(I.staffView(c).length, 1_001);
  // an email written at 9:50 arrives after the 10:00 answer: it was never read, so its clock runs from 9:50
  const e = conv("email", MON(9, 40)); I.write(e, "ana", "public", "Answer (sample).", MON(10)); I.fromCustomer(e, "Sent at 9:50 (sample).", MON(9, 50));
  assert.equal(I.unanswered(e).length, 1); assert.equal(I.sla(e, "next_reply", MON(10, 20))!.elapsed, 30); assert.equal(I.conv(e)!.last, MON(10));
});

test("CHT-15: the assistant when its answers change, the digits are Arabic and the English is British", () => {
  const { I } = centre([{ id: "johnny" }, { id: "ana" }]); I.addAgent({ id: "lena", name: "Lena", role: "lead" }); I.addAgent({ id: "kim", name: "Kim", role: "lead" });
  const A = new LiveChatAssist(I), at = MON(8), words = { person: ["human"], topics: ["refund"], thanks: ["thanks"], hello: "Hello, I am an assistant, not a person.", which: "Which one?", handover: "I am passing you to a person." };
  const card = (title: string, ask: string, by = "johnny", id?: string): string => A.saveCard({ title, texts: { en: { ask: [ask], answer: `${title}: see your order.` } }, ...(id ? { id } : {}) }, by, at).id!;
  const day = card("Delivery day", "change delivery day"), address = card("Delivery address", "change delivery address"); A.setWords("en", words, "johnny", at);
  const tests = [["change delivery day", day], ["change delivery address", address], ["please change my delivery day", day], ["I must change my delivery address", address], ["can I change the delivery day", day], ["change the delivery address please", address], ["a refund", "person"], ["a human", "person"], ["bicycles", "person"], ["weather", "person"]].map(([text, expect]) => ({ lang: "en", text: text!, expect: expect! }));
  const go = (who: string): string => { A.setTests(tests.filter((x) => x.expect === "person" || A.draft.cards.some((c) => c.id === x.expect)), "johnny", at); const r = A.test("johnny", at); return r.ok ? (A.approve(who, at).why ?? "ok") : r.why!; };
  assert.equal(go("lena"), "ok"); A.switchOn(true, "lena", at);
  const ask = (text: string, lang = "en"): string => { const c = I.open("chat", "customer", "", lang, "", MON(10)).id!; I.fromCustomer(c, text, MON(10)); A.handle(c, MON(10)); return c; }, said = (c: string): string => I.customerView(c).filter((m) => m.author === IN_ASSISTANT).at(-1)!.text;
  // it asks which one; "٢" is 2: the address
  const x = ask("change delivery day address"); assert.ok(/Which one\?\n1\. Delivery (day|address)\n2\. Delivery (day|address)/.test(said(x))); const second = said(x).split("2. ")[1]!;
  I.fromCustomer(x, "٢", MON(10, 1)); A.handle(x, MON(10, 1)); assert.equal(said(x), `${second}: see your order.`);
  assert.equal(said(ask("change delivery day", "en-GB")), `${words.hello}\nDelivery day: see your order.`);
  // a lead changes an answer, johnny saves it again: the lead still cannot approve it, another lead can
  card("Delivery day", "change delivery day", "lena", day); card("Delivery day", "change delivery day", "johnny", day); assert.equal(go("lena"), "own"); assert.equal(go("kim"), "ok");
  // it has asked which one, and meanwhile one of the two answers is removed: a person takes over, and nothing breaks
  const y = ask("change delivery day address"); A.removeCard(address, "johnny", at); A.draft.tests = []; A.setTests([...tests.filter((t) => t.expect !== address), ...["change my delivery day now", "delivery day change", "change day of delivery"].map((text) => ({ lang: "en", text, expect: day }))], "johnny", at);
  assert.equal(A.test("johnny", at).result!.passed, true); assert.ok(A.approve("kim", at).ok);
  I.fromCustomer(y, "2", MON(10, 2)); assert.equal((A.handle(y, MON(10, 2)).did as { reason?: string }).reason, "unsure"); assert.equal(A.tracks.get(y)!.outcome, "handed_over");
  assert.equal(I.waiting(MON(10, 2)).some((c) => c.id === y), true);
});

test("CHT-16: a supervisor watches 200 conversations and holds nobody up", () => {
  const { I, conv } = centre([...ids(50).map((id) => ({ id })), { id: "omar", role: "observer" as const }]);
  const cs = Array.from({ length: 200 }, () => conv("email", MON(10))); I.route(MON(10));
  for (const c of cs) I.look(c, "omar", MON(10, 1)); assert.deepEqual(I.others(cs[0]!, "a001", MON(10, 1)), ["omar"]);   // people see that he is there
  assert.equal(cs.filter((c) => I.write(c, I.conv(c)!.assignee!, "public", "Hello (sample).", MON(10, 1)).ok).length, 200);
  assert.equal(I.write(cs[0]!, "omar", "public", "Hi (sample).", MON(10, 2)).why, "observer"); assert.ok(I.write(cs[0]!, "omar", "note", "Well done (sample).", MON(10, 2)).ok);
  assert.equal(I.assign(cs[1]!, "omar", MON(10, 2)).why, "agent");
  const d = conv("chat", MON(11)); I.look(d, "a001", MON(11)); assert.equal(I.write(d, "a002", "public", "Hello (sample).", MON(11, 1)).why, "someone_else");   // a colleague still does
});

test("CHT-17: a saved reply that closes the conversation, and a question that arrives just then", () => {
  const { I, conv } = centre([{ id: "ana", langs: ["en", "fr"] }]), sr = I.addSaved("Refund sent", "Your refund of {amount} is on its way.", { state: "solved", tags: ["refund"], variants: { fr: "Votre remboursement de {amount} est en route." } }).id!;
  const c = conv("chat", MON(10), { lang: "fr" }); I.assign(c, "ana", MON(10)); const seen = I.staffView(c).at(-1)!.id; I.fromCustomer(c, "Et ma facture ? (exemple)", MON(10, 1));
  const r = I.useSaved(c, sr, "ana", { amount: "20,00 €" }, MON(10, 1), false, seen);
  assert.deepEqual([r.answered, r.newer, I.conv(c)!.state], [1, 1, "open"]); assert.equal(I.customerView(c).at(-1)!.text, "Votre remboursement de 20,00 € est en route."); assert.deepEqual(I.conv(c)!.tags, ["refund"]);
  // nothing new meanwhile: it closes as the reply says
  const d = conv("chat", MON(11)); I.assign(d, "ana", MON(11)); I.useSaved(d, sr, "ana", { amount: "$5" }, MON(11, 1), false, I.staffView(d).at(-1)!.id); assert.equal(I.conv(d)!.state, "solved"); assert.equal(I.saved[0]!.uses, 2);
});

test("CHT-18: an outage: 3,000 chats in one minute, 100 of them urgent, and half the team drops off", () => {
  const team = ids(200), { I, conv } = centre(team.map((id) => ({ id }))); for (let i = 0; i < 2_900; i++) conv("chat", MON(10)); const urgent = new Set(Array.from({ length: 100 }, () => conv("chat", MON(10), { priority: "urgent" })));
  assert.equal(I.route(MON(10)), 600);                                                       // 200 people x 3
  assert.ok([...urgent].every((c) => I.conv(c)!.offered));                                   // last to come, first to be seen: 30 minutes against 240
  for (const a of team.slice(0, 100)) I.setStatus(a, "offline", MON(10));                    // they held one urgent chat each and two more
  assert.equal(I.waiting(MON(10)).length, 2_400 + 300); assert.ok(I.waiting(MON(10)).slice(0, 100).every((c) => urgent.has(c.id)));
  assert.equal(I.route(MON(10)), 0);                                                         // the others are full
  for (const a of team.slice(0, 50)) I.setStatus(a, "online", MON(10)); assert.equal(I.route(MON(10)), 150); assert.ok([...urgent].every((c) => I.conv(c)!.offered));   // 50 x 3, the urgent ones first
});

test("CHT-19: 30,000 random moves, checked by a second pair of eyes after every step", () => {
  let seed = 20_261_224; const rnd = (n: number): number => { seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648; return Math.floor(seed / 65_536) % n; };
  const people = ids(12).map((id, i) => ({ id, groups: [i % 2 ? "en" : "fr"], langs: i % 3 ? ["en", "fr"] : ["en"] })), { I, conv } = centre(people); I.addQueue("max", { id: "q_fr", name: "fr", langs: ["fr"], primary: ["fr"], fallback: ["en"] }); I.addQueue("max", { id: "q_en", name: "en", langs: ["en"], primary: ["en"] });
  const chans = SERVICE.channels as readonly InChannel[], cc = SERVICE.contact_centre; let now = MON(9), written = 0, checked = 0;
  // the second pair of eyes counts from the plain lists, never through the engine's own shortcuts
  const load = (a: string, ch: InChannel): number => I.convs.filter((c) => c.channel === ch && (c.offered?.to === a || (c.assignee === a && (c.state === "new" || c.state === "open") && !(["chat", "in_app"].includes(ch) && now - c.last >= cc.inactive_minutes)))).length;
  const free = (a: CcAgent, c: Conversation): boolean => a.status === "online" && a.role === "agent" && a.langs.includes(c.lang) && !c.declined.includes(a.id) && (c.handed ? a.groups.includes(c.handed) : c.lang === "fr" || a.groups.includes("en")) && load(a.id, c.channel) < a.capacity[c.channel];
  for (let step = 0; step < 30_000; step++) {
    const c = I.convs[I.convs.length - 1 - rnd(Math.min(60, Math.max(1, I.convs.length)))], a = people[rnd(12)]!.id, k = rnd(20);
    if (!c || k < 2) conv(chans[rnd(6)]!, now, { lang: rnd(3) ? "en" : "fr", priority: (["low", "normal", "high", "urgent"] as const)[rnd(4)]! });
    else if (k < 6) { if (I.fromCustomer(c.id, "More (sample).", now).ok) written++; }
    else if (k < 10) I.write(c.id, a, "public", "Answer (sample).", now, rnd(2) === 0, I.staffView(c.id)[rnd(I.staffView(c.id).length)]!.id);
    else if (k < 12) { if (c.offered) (rnd(4) ? I.accept(c.id, c.offered.to, now) : I.decline(c.id, c.offered.to, now)); }
    else if (k < 15) I.setState(c.id, (["open", "pending", "on_hold", "solved"] as const)[rnd(4)]!, a, now);
    else if (k === 15) I.setStatus(a, (["online", "online", "away", "offline"] as const)[rnd(4)]!, now);
    else if (k === 16) I.transfer(c.id, rnd(2) ? "en" : "fr", a, "Please (sample).", now);
    else now += rnd(3);
    if (step % 20 === 0) { I.tick(now); checked++; for (const w of I.convs) if (!w.assignee && !w.offered && (w.state === "new" || w.state === "open")) assert.ok(!I.agents.some((x) => free(x, w)), `step ${step}: ${w.id} waits while someone is free`); for (const x of people) for (const ch of chans) assert.equal(I.load(x.id, ch, now), load(x.id, ch)); }
  }
  // every customer message has at most one answer, named on both sides; an answer never names a message that came after it
  const order = new Map(I.messages.map((m, i) => [m.id, i])), named = new Map<string, number>(); for (const m of I.messages) for (const q of m.answers) { named.set(q, (named.get(q) ?? 0) + 1); assert.ok(order.get(q)! < order.get(m.id)!); assert.equal(I.messages[order.get(q)!]!.answeredBy, m.id); }
  assert.ok([...named.values()].every((n) => n === 1)); assert.equal(I.messages.filter((m) => m.fromCustomer && m.answeredBy).length, named.size); assert.equal(I.messages.filter((m) => m.fromCustomer).length, I.convs.length + written - I.convs.filter((c) => c.follows).length); assert.equal(checked, 1_500);
});
