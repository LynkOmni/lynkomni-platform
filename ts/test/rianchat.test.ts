import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as R from "../src/rianchat.js";
import { rtmDays } from "../src/riancontract.js"; import type { RcPlan } from "../src/rianchoice.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-chat.v1.json", import.meta.url)), "utf8"));
test("whole chats agree step by step", () => {
  for (const [name, steps] of Object.entries(V.runs as Record<string, [unknown[], unknown, unknown][]>)) {
    const c = R.rhNew("c1", "ama", "2026-12-25");
    for (const [s, want, after] of steps) {
      const [k, a, b] = s as [string, never, never];
      const r = k === "say" ? R.rhSay(c, a, "2026-12-26", true) : k === "write" ? R.rhWrite(c, a, "money", V.records) : k === "finish" ? R.rhFinish(c, "money", "flex", "device", V.records) : k === "stop" ? R.rhStop(c) : k === "again" ? R.rhAgain(c) : k === "doubt" ? (R.rhDoubt(c, a, b, V.records), (c.turns[c.turns.length - 1] as { doubt?: string }).doubt ?? null) : k === "change" ? R.rhChange(c, a, b, "2026-12-27", true) : R.rhFile(c, a, b);
      assert.deepEqual(r, want, `${name} ${k}`); assert.deepEqual(c, after, `${name} ${k}`);
    }
  }
});
test("every figure of an answer is looked up once more, and a changed record shows", () => {
  for (const [k, i, records, want] of V.where) assert.deepEqual(R.rhWhere(V.ends[k], i, records), want, `${k} ${i}`); assert.ok(V.where.length > 6);
});
test("what the person asks to remember is kept word for word, and stands beside a question about it", () => {
  const M = V.memory; for (const [k, t, want] of M.said) assert.equal(R.rhToRemember(t, M.leads[k]), want, t); for (const [q, u, want] of M.asks) assert.deepEqual(R.rhRemembered(q, M.lines, new Set(u)), want, q);
  assert.equal(M.said[0][2], "our supplier delivers on Tuesdays"); assert.equal(M.said[3][2], null); assert.deepEqual(M.asks[0][2], [0, 4]);
});
test("a figure of the question is never passed over, and no profit is worked out without costs", () => {
  for (const [c, recs, want, asked] of V.other_day) { assert.deepEqual(R.rhAsked(c, 1, recs), asked, c.turns[1].text); assert.deepEqual(R.rhOtherDay(c, 1, "yesterday, hier", recs), want, c.turns[0].text); }
  for (const [k, i, want] of V.asked) assert.deepEqual(R.rhAsked(V.ends[k], i, V.records), want, `${k} ${i}`);
  assert.deepEqual(V.asked.find((x: unknown[]) => x[0] === "asked")[2], [{ value: "230000", name: "Kivu Paper", line: "Owes 230,000 RWF since 12 May." }, { value: "400000" }]);
  assert.equal(V.ends.profit.turns[1].state, "held"); assert.match(V.ends.profit.turns[3].text, /130,000 RWF/); assert.equal(V.ends.percent.turns[1].text, "It is 207,000 RWF, or 207,000 RWF.");
  assert.deepEqual(R.rhPrompt(V.doubt_prompt[0], "English", V.records), V.doubt_prompt[1]);
});
test("an answer that goes round in circles stops, and someone else's figure is no answer about Alice", () => {
  for (const [t, want] of V.circles) assert.equal(R.rhCircling(t), want, t.slice(0, 40)); assert.ok(V.circles[0][1] < 80); assert.equal(V.circles[3][1], null);
  assert.equal(V.ends.circles.turns[1].repeats, undefined); const stopped = V.runs.circles.find((x: [string[], unknown, { turns: { repeats?: boolean; text?: string }[] }]) => x[2].turns[1]?.repeats)[2].turns[1]; assert.equal(stopped.text, "Dear Alice."); assert.equal(stopped.state, "held");
  for (const [c, recs, want, beside] of V.other_name) { assert.deepEqual(R.rhOtherName(c, 1, recs), want, c.turns[0].text); assert.deepEqual(R.rhBeside(c, 1, recs), beside, c.turns[1].text); } assert.match(V.other_name.find((x: [{ turns: { text: string }[] }]) => x[0].turns[0]!.text.includes("sugar"))[3].line, /Grace Banda/); assert.match(V.other_name[0][2].line, /Alice Uwase 84,000/); assert.equal(V.other_name[1][2], null);
});
test("the model is told when no passage holds a word of the question", () => {
  for (const [q, [known, unknown, rest], want] of V.papers) { assert.deepEqual(R.rhCodes(q, V.papers_shop), { known, unknown, rest }, q); assert.deepEqual(R.rhStanding(q, V.papers_shop), want, q); }
  for (const [c, want] of V.papers_asked) assert.deepEqual(R.rhAsked(c, 1, [{ name: "Today", text: V.papers_shop[0] }]), want);
  for (const [q, t, want] of V.standing) assert.deepEqual(R.rhStanding(q, t), want, q);
  for (const [q, t, want] of V.unnamed) assert.equal(R.rhUnnamed(q, t), want, q); assert.deepEqual(V.unnamed.map((x: unknown[]) => x[2]), [true, false, false, true, true, false, false, false, false]);
});
test("the days a question speaks of are counted by LynkOmni, and a wrong count is held back", () => {
  for (const [q, want] of V.dates) assert.deepEqual(rtmDays(q, "2026-12-29"), want, q);
  for (const [q, a, asks, want, where, beside] of V.counted) {
    const c = R.rhNew("c", "u", "2026-12-29"); R.rhSay(c, q, "2026-12-29", true); assert.deepEqual(R.rhPrompt(c, "English", V.counted_shop), asks, q);
    R.rhWrite(c, a, "records", V.counted_shop); R.rhFinish(c, "records", "volt", "device", V.counted_shop); assert.deepEqual(c, want, q); assert.deepEqual(R.rhWhere(c, 1, V.counted_shop), where, q); assert.deepEqual(R.rhDaysBeside(c, 1), beside, a);
  }
  assert.deepEqual(V.counted.map((x: [string, string, unknown, { turns: { state: string }[] }]) => x[3].turns[1]!.state), ["done", "held", "done", "done", "done", "done", "done", "done", "done", "done", "done", "held"]);
});
test("a change by a percent is written out for the model, in either order of the sign", () => {
  for (const [q, want] of V.percent) assert.deepEqual(R.rhPercentNotes(q), want, q); assert.deepEqual(V.percent.map((x: [string, string[]]) => x[1].length), [1, 1, 1, 2, 1, 0, 0, 1]); assert.match(V.percent[0][1][0], /10% less is FIGURE \* 0\.9;/);
});
test("sentences, the room of a long chat and the prompt agree", () => {
  for (const [t, w, want] of V.sentences) assert.deepEqual(R.rhSentences(t, w), want, t);
  for (const [room, want] of V.contexts) assert.deepEqual(R.rhContext(V.long, room), want, String(room));
  assert.deepEqual(R.rhPrompt(V.file_chat, "English", V.records), V.prompts[0][1]); assert.deepEqual(R.rhPrompt(R.rhNew("n", "ama", "2026-12-25"), "Kiswahili", V.records), V.prompts[2][1]); assert.deepEqual(R.rhPrompt(V.asked_wrong, "Francais", V.records), V.prompts[1][1]);
});
test("history, deleting and drafts agree", () => {
  for (const [w, p, s, want] of V.history) assert.deepEqual(R.rhHistory(V.chats, w, p, "2026-12-25", s), want);
  for (const [p, want] of V.expired) assert.deepEqual(R.rhExpired(V.stores, { ama: p as RcPlan, joe: "free" }, "2026-12-25"), want);
  const s = structuredClone(V.stores); for (const [i, w, want] of V.deletes) assert.equal(R.rhDelete(s, i, w), want); assert.deepEqual(s, V.gone);
  for (const [k, o, r, want] of V.drafts) assert.deepEqual(R.rhTurnInto(V.chats.g, k, o, r), want);
  const c = structuredClone(V.chats.a); assert.equal(R.rhRename(c, "joe", "x"), false); assert.equal(R.rhRename(c, "ama", "  Rent   talk "), true); assert.equal(c.title, "Rent talk"); assert.deepEqual(R.rhSay(c, "hi", "2026-12-25", false), { ok: false, why: "adults_only" });
});
test("figures written with a comma are read, and a wrong one is held back in every way of writing", () => {
  for (const [a, turn, where] of V.comma) { const c = R.rhNew("p", "x", "2026-12-29", true, ","); R.rhSay(c, "Wer schuldet uns was, und bei 10% weniger?", "2026-12-29", true); R.rhWrite(c, `${a} `, "records", V.comma_shop); R.rhFinish(c, "records", "volt", "device", V.comma_shop); assert.deepEqual(c.turns[1], turn, a); assert.deepEqual(R.rhWhere(c, 1, V.comma_shop), where, a); }
  assert.deepEqual(V.comma.map((x: [string, { state: string }]) => x[1].state), ["done", "held", "done", "held", "done", "done", "done", "done", "held", "done", "done", "held", "done"]);
});
test("LynkOmni's own sums stand beside an answer about a percent that holds none of them", () => {
  for (const [q, a, want] of V.percent_beside) { const c = R.rhNew("p", "x", "2026-12-29"); R.rhSay(c, q, "2026-12-29", true); R.rhWrite(c, `${a} `, "records", V.percent_shop); R.rhFinish(c, "records", "volt", "device", V.percent_shop); assert.deepEqual(R.rhPercentBeside(c, 1, V.percent_shop), want, q); }
});
test("one invoice with the figure of another is no checked answer", () => {
  for (const [a, state, want] of V.other_paper) { const c = R.rhNew("p", "x", "2026-12-29"); R.rhSay(c, "Who is late?", "2026-12-29", true); R.rhWrite(c, `${a} `, "records", V.owed); R.rhFinish(c, "records", "volt", "device", V.owed); assert.equal((c.turns[1] as { state: string }).state, state, a); assert.deepEqual(R.rhOtherPaper(c, 1, V.owed), want, a); }
  for (const [a, turn, want] of V.arab) { const c = R.rhNew("p", "x", "2026-12-29"); R.rhSay(c, "Contoso?", "2026-12-29", true); R.rhWrite(c, `${a} `, "records", V.arab_shop); R.rhFinish(c, "records", "volt", "device", V.arab_shop); assert.deepEqual(JSON.parse(JSON.stringify(c.turns[1])), turn, a); assert.deepEqual(R.rhOtherPerson(c, 1, V.arab_shop), want, a); }
  for (const [a, want] of V.person_all) { const c = R.rhNew("p", "x", "2026-12-29"); R.rhSay(c, "Write to Contoso", "2026-12-29", true); R.rhWrite(c, `${a} `, "records", V.person_shop); R.rhFinish(c, "records", "volt", "device", V.person_shop); assert.deepEqual(R.rhOtherPerson(c, 1, V.person_shop, ["Northwind", "Contoso", " "]), want, a); }
  for (const [a, want] of V.named_in) assert.deepEqual([...R.rhNamed(a, ["Ama", "Contoso Foods Ltd", "Contoso Paper", "Northwind Bikes", "\u5927\u7c73\u516c\u53f8"])].sort(), want, a);
  for (const [a, state, want] of V.other_person) { const c = R.rhNew("p", "x", "2026-12-29"); R.rhSay(c, "Write to the one who is late", "2026-12-29", true); R.rhWrite(c, `${a} `, "records", V.owed); R.rhFinish(c, "records", "volt", "device", V.owed); assert.equal((c.turns[1] as { state: string }).state, state, a); assert.deepEqual(R.rhOtherPerson(c, 1, V.owed), want, a); }
  assert.deepEqual(V.other_paper.map((x: [string, string, { value: string } | null]) => x[2]?.value ?? null), [null, "INV-201", "INV-202", null, null, null, null, null, "INV-202"]);
});
test("a chat is pinned, archived, kept, branched and taken along only by its own person, as the reference says", () => {
  const k = structuredClone(V.kept_start) as Record<string, R.RhChat>, stores = { chats: k } as unknown as Parameters<typeof R.rhDelete>[0], plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));
  for (const [act, a, want, lists] of V.keeping) {
    let got: unknown; if (act === "mark") got = R.rhMark(k[a[0]]!, a[1], a[2], a[3]); else if (act === "branch") { const c = R.rhBranch(k[a[0]]!, a[1], a[2], "2026-12-29"); got = c; if (c) k[a[2]] = structuredClone(c); } else if (act === "drop_file") got = R.rhDropFile(k[a[0]]!, a[1]); else if (act === "keep") got = R.rhKeep(k[a[0]]!, a[1]);
    else if (act === "mark_all") got = R.rhMarkAll(k, a[0], a[1]); else if (act === "as_text") got = R.rhAsText((a[0] as string[]).map((x) => k[x]!), "You", "LynkAssist"); else got = R.rhDeleteAll(stores, a[0]);
    assert.deepEqual(plain(got), want, act + JSON.stringify(a)); assert.deepEqual([["", false], ["rent", false], ["", true]].map(([q, x]) => R.rhHistory(k, "ama", "max", "2026-12-29", q as string, x as boolean)), lists, act + JSON.stringify(a));
  }
});
const GO_REC = [{ name: "Kivu Paper", text: "Owes 230,000 RWF since 12 May." }];
test("an answer that stopped goes on with what stands there kept, as the reference says", () => {
  for (const [q, first, then, ok, asks, turns, again, late] of V.going) {
    const c = R.rhNew("p", "ama", "2026-12-29"); R.rhSay(c, q, "2026-12-29", true); R.rhPart(c, q === "Rent?" ? "  the   rent\nof May " : ""); R.rhWrite(c, `${first} `, "records", GO_REC); R.rhStop(c);
    assert.equal(R.rhGoOn(c), ok); assert.deepEqual(R.rhPrompt(c, "English", GO_REC, undefined, R.rhOwnWords({ length: "short", about: "I sell desks" }, { id: "", by: "", name: "", files: [], how: "Prices in RWF" })), asks);
    R.rhWrite(c, then, "records", GO_REC); R.rhFinish(c, "records", "volt", "device", GO_REC); assert.deepEqual(JSON.parse(JSON.stringify(c.turns)), turns); assert.equal(R.rhGoOn(c), again); assert.equal(R.rhPart(c, "x"), late);
  }
});
test("what to ask next, how to answer, and projects agree with the reference", () => {
  for (const [a, usual, got] of V.nexts) { const c = structuredClone(V.next_talk); c.turns[1].text = a; assert.deepEqual(R.rhNext(c, 1, V.next_asks, new Set(usual)), got); }
  for (const [n, x, got] of V.ways) assert.deepEqual(R.rhWay(n, x), got);
  const projects = {}, chats = structuredClone(V.chats);
  for (const [act, a, got, after, list] of V.projects) {
    const is = act === "save" ? R.rhProjectSave(projects, a[0], a[1], a[2], a[3], a[4]) : act === "file" ? R.rhFile((projects as Record<string, never>)[a[0]]!, a[1], a[2]) : act === "put" ? R.rhProjectPut(chats[a[0]], projects, a[1], a[2]) : R.rhProjectDelete(projects, chats, a[0], a[1], a[2]);
    assert.deepEqual(is, got, `${act} ${a}`); assert.deepEqual(projects, after); assert.deepEqual(R.rhHistory(chats, "ama", "max", "2026-12-25"), list);
  }
});
test("a question about a picture agrees with the reference", () => {
  const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x)), c = R.rhNew("p", "ama", "2026-12-29"); R.rhSay(c, "Are these 3 desks?", "2026-12-29", true); assert.deepEqual([R.rhPictured(c, "  my  desk.jpg "), R.rhPictured(R.rhNew("q", "ama", "2026-12-29"), "x")], V.seen[0]); assert.deepEqual(plain(R.rhPrompt(c, "English")), V.seen[1]);
  R.rhWrite(c, "Yes, I see 3 brown desks and 12 chairs. The card says 4111 1111 1111 1111. More. ", "ideas", []); R.rhFinish(c, "ideas", "volt", "business_computer", []); R.rhSay(c, "And the wall?", "2026-12-29", true); R.rhWrite(c, "It is white. ", "ideas", []); R.rhFinish(c, "ideas", "volt", "business_computer", []); assert.deepEqual(plain(c.turns), V.seen[2]);
  for (const [a, want] of V.added) { const p = R.rhNew("p", "ama", "2026-12-30"); R.rhSay(p, "Is the total right?", "2026-12-30", true); R.rhPictured(p, "bill.jpg"); R.rhWrite(p, `${a} `, "ideas"); R.rhFinish(p, "ideas", "volt", "business_computer"); assert.deepEqual(plain(p.turns[1]), want, a); assert.deepEqual(plain(R.rhAdded(p, 1)), ((want as { sums?: [string, string][] }).sums ?? []).map(([x, y]) => [x.replace("1,200.00", "1200").replace(/\.00/g, ""), y])); }
  const f = R.rhNew("p", "ama", "2026-12-29"); R.rhSay(f, "What happens?", "2026-12-29", true); R.rhPictured(f, "shop.mp4", 9); assert.deepEqual([plain(R.rhPrompt(f, "English")), plain(f.turns[0])], V.seen.slice(3));
});
test("a chat shared with the team agrees with the reference", () => {
  const stores = { chats: structuredClone(V.share_start) } as unknown as R.RhStores, plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));
  for (const [act, a, got, left] of V.sharing) { const is = act === "share" ? R.rhShare(stores, stores.chats[a[0]]!, a[1], a[2], a[3], a[4]) : act === "for" ? R.rhSharesFor(stores, a[0], a[1], a[2]) : act === "on" ? R.rhShareOn(stores, a[0], a[1], a[2], a[3], a[4]) : act === "unshare" ? R.rhUnshare(stores, a[0], a[1], a[2]) : R.rhDelete(stores, a[0], a[1]); assert.deepEqual(plain(is), got, `${act} ${a}`); assert.deepEqual(Object.keys(stores["shares"]!).sort(), left); }
});
test("helpers, votes, questions at a set time and changing a text agree with the reference", () => {
  const helpers = {}, chats = structuredClone(V.chats); chats.n = R.rhNew("n", "joe", "2026-12-29");
  for (const [act, a, got, after, n] of V.helpers) { const is = act === "save" ? R.rhHelperSave(helpers, a[0], a[1], a[2], a[3], a[4], a[5]) : act === "use" ? R.rhHelperUse(chats[a[0]], helpers, a[1], a[2]) : R.rhHelperDelete(helpers, chats, a[0], a[1], a[2]); assert.deepEqual(is, got, `${act} ${a}`); assert.deepEqual(helpers, after); assert.deepEqual(chats.n, n); }
  const stores = { chats: structuredClone(V.kept_start) } as unknown as R.RhStores; for (const [who, i, up, why, got, sums] of V.votes) { assert.deepEqual(R.rhVote(stores, stores.chats[who]!, i, up, why), got); assert.deepEqual(R.rhVotes(stores), sums); } R.rhDelete(stores, "a", "ama"); assert.deepEqual(R.rhVotes(stores), V.voted);
  const plans = {}; for (const [act, a, got, after] of V.plans) { assert.deepEqual(act === "save" ? R.rhPlanSave(plans, a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7]) : R.rhPlansDue(plans, a[0], a[1], a[2]), got, `${act} ${a}`); assert.deepEqual(plans, after); }
  const c = R.rhNew("p", "ama", "2026-12-29"); R.rhSay(c, "Make it friendlier", "2026-12-29", true); R.rhEdits(c, " Dear Jean, you owe 95,000 RWF. "); assert.deepEqual(R.rhPrompt(c, "English"), V.edit[0]); R.rhWrite(c, "Dear Jean, kindly pay the 95,000 RWF. And 7,777 RWF more. ", "records", []); R.rhFinish(c, "records", "volt", "device", []); assert.deepEqual(JSON.parse(JSON.stringify(c.turns)), V.edit[1]);
});
test("the tone, learning, looking back at earlier chats and a marked part agree with the reference", () => {
  for (const [text, got] of V.heads) assert.equal(R.rhHeading(text), got);
  for (const [a, got, words] of V.tones) { const w = R.rhWay(a[0], a[1], a[2], a[3]); assert.deepEqual(w, got); assert.equal(R.rhOwnWords(w.ok ? w.way : null, null, null, a[3]), words); }
  for (const [q, usual, got] of V.backs) assert.deepEqual(R.rhLookBack(V.old, "ama", "Now", q, new Set(usual)), got);
  const c = R.rhNew("p", "ama", "2026-12-29"); R.rhSay(c, "Shorter", "2026-12-29", true); R.rhEdits(c, "Dear Jean, please pay soon.", "please pay soon"); assert.deepEqual(R.rhPrompt(c, "English"), V.marked);
});
