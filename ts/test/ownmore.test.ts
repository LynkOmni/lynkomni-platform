import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnMore, omMay } from "../src/ownmore.js";
import type { ChatMsg } from "../src/chatview.js";

let clock = Date.parse("2026-12-30T10:00:00Z"), online = true, open = ["a", "b", "c", "d", "e", "f", "g"];
const more = (): OwnMore => new OwnMore({ t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), icon: () => "", esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), lang: () => "en", clock: () => "today", now: () => clock, chip: (s) => s, code: () => "abc", link: (c) => `https://x/#join=${c}`, money: (n) => String(n), online: () => online,
  chats: () => open.map((id) => ({ id, name: `Shop ${id}` })), name: (c) => `Shop ${c}`, said: () => ({ lang: "fr", text: "Nous ouvrons à 8 heures aujourd'hui." }), reads: (x) => (x.startsWith("Nous ouvrons à 8 heures") ? "We open at 8 today." : null) });
const msg = (o: Partial<ChatMsg> = {}): ChatMsg => ({ id: "m1", author: "business", out: false, text: "Hi", at: clock, state: "accepted", ...o });

test("only words, a photo or a file go on; never a bill, a vote, a place, a line or a removed message", () => {
  assert.ok(omMay(msg())); for (const kind of ["photo", "file"]) assert.ok(omMay(msg({ text: "", card: { kind, label: "x" } }))); for (const kind of ["invoice", "poll", "place", "vote_invitation", "text"]) assert.ok(!omMay(msg({ card: { kind, label: "x" } })), kind);
  assert.ok(!omMay(msg({ removed: true }))); assert.ok(!omMay(msg({ line: { kind: "left" } }))); assert.ok(!omMay(msg({ text: " " }))); assert.ok(!omMay(msg({ agentOnly: true })));
});
test("a message goes to at most five chats, never back to its own, and never to one that closed meanwhile", () => {
  const v = more(); v.act("on:m1", "a"); assert.ok(!v.onHtml("a", "Hi").includes("oc:onto:a")); assert.deepEqual(v.act("onsend", "a"), {}); v.act("onto:a", "a"); v.act("onto:zz", "a"); assert.equal(v.onTo.size, 0);
  for (const x of ["b", "c", "d", "e", "f", "g"]) v.act(`onto:${x}`, "a"); assert.deepEqual([...v.onTo], ["b", "c", "d", "e", "f"]); v.act("onto:c", "a"); open = open.filter((x) => x !== "d"); assert.deepEqual(v.act("onsend", "a").on, { msg: "m1", to: ["b", "e", "f"] }); assert.ok(v.onHtml("a", "").includes("Shop b, Shop e, Shop f")); v.act("call", "a"); assert.equal(v.onHtml("a", ""), "");
  open = ["a", "b", "c", "d"]; v.sentOn.add("n"); assert.ok(v.onNote(msg({ id: "n" })).includes("oc_on_note")); assert.equal(v.onNote(msg({ id: "n", removed: true })), "");
});
test("one practice call: captions only when asked, checked translation, a dropped line goes on for 30 minutes, nothing left at the end", () => {
  const v = more(); online = false; v.act("callnow", "a"); assert.equal(v.live(), undefined, "never offline"); online = true; v.act("call", "a"); assert.ok(v.callHtml("a").includes("cw_cl_soon")); v.act("callnow", "a"); v.act("callvideo", "b"); assert.equal(v.desk.calls.size, 1, "one call at a time"); assert.ok(v.callHtml("b").includes("Shop a"), "the call says who it is with");
  assert.ok(!v.callHtml("a").includes("Nous")); v.act("callcap", "a"); v.act("callnext", "a"); assert.ok(v.callHtml("a").includes("cw_sp_live")); v.act("callnext", "a"); assert.ok(v.callHtml("a").includes("We open at 8 today.") && v.callHtml("a").includes("Nous ouvrons"));
  clock += 5 * 60_000; v.act("calldrop", "a"); clock += 10 * 60_000; assert.ok(v.callHtml("a").includes("cw_cl_dropped(20)")); v.act("callon", "a"); clock += 2 * 60_000; assert.ok(v.callHtml("a").includes("cw_cl_now(7)")); v.act("callend", "a"); assert.ok(!v.callHtml("a").includes("Nous")); assert.ok(v.callHtml("a").includes("7 minutes"));
  v.act("callnow", "a"); v.act("calldrop", "a"); clock += 31 * 60_000; v.act("callon", "a"); assert.equal(v.live(), undefined, "after a long break it is a new call"); v.act("callnow", "a"); v.endHere("b"); assert.ok(v.live()); v.endHere("a"); assert.equal(v.live(), undefined);
});
test("being called back: one time for a chat, and it can be taken back", () => {
  const v = more(); v.act("call", "a"); v.act("backin:45", "a"); assert.equal(v.desk.backs.length, 0, "only the times shown"); v.act("backin:30", "a"); v.act("backin:60", "a"); assert.equal(v.desk.backs.length, 1); assert.ok(v.callHtml("a").includes("cw_cl_backs(60)")); v.act("backno", "a"); assert.equal(v.desk.backs.length, 0);
});
test("asking everyone: two different answers, one vote each, only the asker ends it, and who left no longer counts", () => {
  const v = more(), first = v.sample("s", { record: "Lunch", opener: "Grace", friend: "Paul", staff: "Ama", me: "You", question: "What?", options: ["Pizza", "Rice", "Salad"], order: [["g1", "p", 1200], ["g2", "r", 900], ["me", "s", 1100]], shared: 500 }); assert.ok(v.groupHead("s").includes("oc_g_sub(4)")); assert.ok(v.pollHtml(first).includes("oc_p_lead(Pizza)")); assert.ok(!v.pollHtml(first).includes("pollend"), "not the asker"); v.act(`pollend:${first}`, "s"); v.act(`vote:${first}:1`, "s"); assert.ok(v.pollHtml(first).includes("oc_p_tie")); v.act(`vote:${first}:0`, "s"); assert.ok(v.pollHtml(first).includes("pp_n_votes(2)"));
  v.act("poll", "s"); v.typed("pq", "Where?"); v.typed("po:0", "Office"); v.typed("po:1", "Office"); assert.deepEqual(v.act("pollsend", "s"), {}); assert.ok(v.groupBefore("s").includes("oc_p_why_how")); v.typed("po:1", "Park"); for (let i = 0; i < 9; i++) v.act("pollmore", "s"); assert.equal(v.asking!.o.length, 6); const id = v.act("pollsend", "s").card!.label; assert.equal(v.asking, null); v.others(id); assert.ok(v.pollHtml(id).includes("oc_p_tie"));
  v.act(`pollend:${id}`, "s"); v.act(`vote:${id}:0`, "s"); assert.ok(v.pollHtml(id).includes("oc_p_over") && v.pollHtml(id).includes("disabled")); v.act("gleave", "s"); assert.ok(v.groupChoices("s").includes("oc_g_leave_ask")); v.act("gleaveyes", "s"); assert.ok(!v.isIn("s")); assert.ok(v.groupBefore("s").includes("oc_g_left")); assert.ok(!v.groupChoices("s").includes("oc:poll")); assert.ok(v.pollHtml(first).includes("pp_n_votes(1)"), "my vote went with me");
});
test("who pays what adds up, stays the same whoever leaves, and only the provider's answer makes it paid; the link can be stopped", () => {
  const v = more(); v.sample("s", { record: "Lunch", opener: "Grace", friend: "Paul", staff: "Ama", me: "You", question: "What?", options: ["A", "B"], order: [["g1", "p", 1200], ["g2", "r", 900], ["me", "s", 1100]], shared: 500 });
  const id = v.groups.get("s")!; assert.deepEqual(v.shared.owe(id).map((x) => x.owes), [1367, 1067, 1266], "1200+167, 900+167, 1100+166"); assert.equal(v.mine("s"), 1266); assert.ok(v.groupChoices("s").includes("oc:pay:s"));
  v.act("ginvite", "s"); assert.ok(v.groupChoices("s").includes("oc_g_link(today)")); const code = v.shared.chats.get(id)!.link!.code; v.act("ginvite", "s"); v.act("ginvite", "s"); assert.equal(v.shared.chats.get(id)!.link!.code, code, "opening it again keeps the link"); v.act("gunlink", "s"); assert.equal(v.shared.peek(code, 0), null); assert.ok(!v.groupChoices("s").includes("oc_g_link"));
  v.act("gleaveyes", "s"); assert.equal(v.mine("s"), 1266, "leaving does not cancel what was ordered"); assert.ok(v.groupChoices("s").includes("oc:pay:s")); v.mePaid("s", 1266, "r1"); v.mePaid("s", 1266, "r1"); assert.equal(v.mine("s"), 0); assert.ok(!v.groupChoices("s").includes("oc:pay"));
});
test("a link to a shared chat: who asks and what it is about, a yes first, only what is new, and one same answer for every link that does not work", () => {
  const v = more(), code = v.sampleLink("Nadia", "Trip"); v.opening = code; const h = v.joinHtml(); assert.ok(h.includes("oc_j_who(Nadia)") && h.includes("oc_ab_trip") && !h.includes("Trip</"));
  v.act("joinno", ""); assert.equal(v.joinHtml(), ""); v.opening = "wrong"; const bad = v.joinHtml(); assert.ok(bad.includes("oc_j_bad")); assert.deepEqual(v.act("joinyes", ""), {}); assert.equal(v.groups.size, 0);
  v.opening = code; const j = v.act("joinyes", "").joined!; assert.deepEqual([j.about, j.from], ["trip", "Nadia"]); assert.ok(v.isIn(j.id)); v.opening = code; assert.equal(v.act("joinyes", "").joined!.id, j.id, "a second press joins nobody twice"); assert.equal(v.shared.chats.get(j.id)!.people.length, 2);
  v.shared.stopLink(j.id, "g9"); v.opening = code; assert.equal(v.joinHtml(), bad);
});
