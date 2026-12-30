import { rxmIsLook } from "../src/rianmeans.js"; import type { RxmPrompt } from "../src/rianmeans.js"; import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { RianView, RnCut } from "../src/rianview.js"; import type { RnHost, RnModel } from "../src/rianview.js"; import { rcNewMeter } from "../src/rianchoice.js";
const W = Object.assign({}, ...["fields", "plans", "shell", "office", "rian"].map((f) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../web/${f}/strings.en.json`, import.meta.url)), "utf8")) as Record<string, string>)) as Record<string, string>;
const make = (reply: string, over: Partial<RnHost> = {}): { v: RianView; asked: string[] } => {
  const asked: string[] = [], say = (who: string) => async function* (p: RxmPrompt) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } asked.push(who); for (const w of reply.split(/(?<=\s)/)) yield w; };
  const h: RnHost = { t: (k, v) => { assert.ok(k in W || /^(ch|ra)_/.test(k), k); return (W[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v![x])); }, icon: () => "", picture: () => "", number: (x) => x, day: () => "2026-12-25", dayText: (d) => d, change: () => void v.html(),
    me: { id: "ama", adult: true, role: "owner", branch: "main", today: 0 }, plan: "max", lang: "en", langName: "English", country: "RW", trade: "shop", canRead: ["invoices"], pack: [{ id: "p", qs: ["What is LynkPOS?"], a: "The till.", source: "names" }], business: () => [], own: [], stores: { chats: {} } as never, meter: rcNewMeter(), rules: {},
    now: () => ({ online: true, off: [], flex: ["en"], volt: ["en"], own: {}, server: ["volt", "crux"], ceiling: { limit: null, used: 0 } }), models: { flex: say("flex"), volt: say("volt") }, records: () => [{ name: "Records", text: "Sales: 500 RWF." }], offer: () => ({}), onDraft: () => {}, flags: () => [], pickFile: () => {}, person: () => {}, help: () => {}, cruxPlace: () => "lynkomni_server", ...over };
  const v = new RianView(h); return { v, asked };
};
test("a ready answer never reaches a model; an open question does", async () => {
  const { v, asked } = make("Sales were 500 RWF."); await v.send("What is LynkPOS?"); assert.ok(/The till\./.test(v.html())); assert.deepEqual(asked, []);
  await v.send("how did we do"); assert.deepEqual(asked, ["flex"]); assert.ok(/Every figure checked/.test(v.html()));
});
test("a made-up figure is not shown, and a larger model answers beside the first answer", async () => {
  const { v, asked } = make("All is well. Sales will be 900 RWF."); await v.send("guess our sales"); assert.ok(!/900/.test(v.html())); assert.ok(/stands nowhere/.test(v.html()));
  v.act("rn:bigger"); await new Promise((r) => setTimeout(r, 20)); assert.deepEqual(asked, ["flex", "volt"]); assert.ok(/Answer 2 of 2/.test(v.html()));
  v.act(`rn:version:${v.chat.turns.length - 1}.0`); assert.ok(!/From LynkOmni's server/.test(v.html()));
});
test("a person outside any business sees no team choices, business drafts or corrections", async () => {
  const { v } = make("Fine."); v.h.me.role = "person"; assert.ok(!/Quick starts/.test(v.html())); await v.send("tell me a story"); assert.ok(!/Turn this into|That is wrong/.test(v.html())); v.act("rn:go:use"); assert.ok(!/rn:go:controls/.test(v.html()));
});
test("typed words never become page code, only the owner changes choices, and a chat that is not kept is not stored", async () => {
  const { v } = make("Fine."); v.act("rn:private"); await v.send("<img src=x onerror=alert(1)>"); assert.ok(!/<img/.test(v.html())); assert.deepEqual(Object.keys(v.h.stores.chats), []);
  v.h.me.role = "cashier"; v.act("rn:on"); assert.deepEqual(v.h.rules, {}); v.h.me.role = "owner"; v.act("rn:on"); assert.equal(v.h.rules.on, false); v.act("rn:new"); await v.send("tell me a story"); assert.ok(/switched open chat off/.test(v.html()));
});
test("a hard question on LynkOmni's server is not started without questions left", () => { const { v } = make("", { plan: "free" }); v.crux.q = "How much?"; v.crux.docs = "It costs 5 RWF."; v.act("rn:see"); assert.equal(v.crux.step, "ask"); v.screen = "crux"; assert.ok(/Max plan/.test(v.html())); });
test("a question about a plan is answered from the price list, on the device and without a model", async () => {
  const { v, asked } = make("no"); await v.send("What do I get with LynkPOS Pro?"); const h = v.html(); assert.match(h, /LynkPOS plans a month: Pro \$35\./); assert.match(h, /Everything in Plus, plus/); assert.deepEqual(asked, []);
  await v.send("Write a post about LynkPOS tips"); assert.deepEqual(asked, ["flex"]);
});
test("one tap on the check shows where every figure stands", async () => {
  const { v } = make("Sales were 500 RWF. Half is {{500 / 2}} RWF."); await v.send("how did we do"); assert.ok(!/rn-where/.test(v.html())); v.act("rn:where:1");
  const h = v.html(); assert.match(h, /aria-expanded="true"/); assert.match(h, /<dt>250<\/dt><dd dir="auto"><strong>How it was worked out<\/strong> 500 \u00f7 2/); assert.match(h, /<dt>500<\/dt>/); v.act("rn:where:1"); assert.ok(!/rn-where/.test(v.html()));
  (v.chat.turns[0] as { picture?: string }).picture = "bill.jpg"; assert.match(v.html(), /<dt>250<\/dt><dd dir="ltr">500 \u00f7 2/);   // a paper's sum stands openly beside the answer
});
test("a figure of the question that stands nowhere is said so, and a bare yes shows the record", async () => {
  const records = (): { name: string; text: string }[] => [{ name: "Records", text: "Sales yesterday 186,500 RWF.\nInvoice INV-109 for Jean 31,000 RWF, paid." }];
  const one = make("Yes.", { records }); await one.v.send("We sold 500,000 RWF yesterday, right?"); assert.match(one.v.html(), /500000 stands nowhere in your files or records/);
  const two = make("Yes.", { records }); await two.v.send("Jean still owes 31,000 RWF?"); assert.match(two.v.html(), /31000 stands here: Invoice INV-109 for Jean 31,000 RWF, paid\./);
  const three = make("Your profit is {{186500 - 31000}} RWF.", { records }); await three.v.send("What profit did we make?"); assert.match(three.v.html(), /No costs stand in these records/); assert.doesNotMatch(three.v.html(), /155,500/);
});
test("the chat remembers when asked, uses it with its place shown, and answers from it when no model works", async () => {
  const kept: string[] = [], memory = { lines: () => kept, keep: (x: string) => (/[0-9]{12}/.test(x) ? "rn_mem_secret" as const : (kept.push(x), "rn_mem_done" as const)), forget: (x: string) => void kept.splice(kept.indexOf(x), 1), on: () => true, turn: () => undefined };
  const asked: string[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } asked.push(JSON.stringify(p.messages)); yield "On Tuesdays."; }, { v } = make("", { memory, models: { flex: model, volt: model } }); await v.send("Remember that our supplier delivers on Tuesdays"); assert.deepEqual(kept, ["our supplier delivers on Tuesdays"]); assert.match(v.html(), /Remembered\. our supplier/); assert.equal(asked.length, 0);
  await v.send("Remember 4111111111111111"); assert.equal(kept.length, 1); assert.match(v.html(), /Not kept/);
  await v.send("When does the supplier deliver the goods?"); assert.equal(asked.length, 1); assert.match(asked[0]!, /What LynkAssist remembers\) our supplier delivers on Tuesdays/);
  v.act("rn:go:use"); assert.match(v.html(), /What LynkAssist remembers[^]*our supplier delivers[^]*rn:memoff:0/); v.act("rn:memoff:0"); assert.equal(kept.length, 0); assert.match(v.html(), /Nothing remembered yet/); kept.push("our supplier delivers on Tuesdays");
  const off = make("", { memory, models: {} }); await off.v.send("When does the supplier deliver the goods?"); assert.match(off.v.html(), /our supplier delivers on Tuesdays/);
});
test("the shop's own approved answers are given with no model: opening hours, in the reader's language", async () => {
  const { CaPart } = await import("../src/caview.js"), { CcView } = await import("../src/ccview.js"); assert.ok(CaPart);
  const cc = new CcView({ t: (k: string) => k, icon: () => "", today: "2026-12-26", chip: () => "" } as unknown as ConstructorParameters<typeof CcView>[0]), A = cc.assistant.A; (cc as unknown as { draw: (p: string) => string }).draw("cht_board");
  if (!A.live) cc.assistant.sample("ana", "max", 0);
  assert.ok(A.approved("en").length >= 3); assert.match(A.approved("fr")[0]!.a, /Nous ouvrons/); assert.deepEqual(A.approved("sw"), []);
  const { v, asked } = make("x", { business: () => A.approved("en") }); await v.send("When do you open?"); assert.match(v.html(), /We open from 9:00 to 17:00/); assert.match(v.html(), /Your business&#39;s own answer|Your business's own answer/); assert.equal(asked.length, 0);
});

test("the host learns what the question before was, also when an older answer is looked at again", async () => {
  const got: [string, string][] = [], { v } = make("Fine.", { records: (q, before) => { got.push([q, before]); return []; } });
  await v.send("Is Contoso a good customer in your view?"); await v.send("Write them a kind reminder"); assert.ok(got.some(([q, b]) => q.startsWith("Write") && b.startsWith("Is Contoso"))); assert.ok(got.some(([q, b]) => q.startsWith("Is Contoso") && b === "")); assert.ok(!got.some(([q, b]) => q === b));
});
test("the meaning finder offers its choices only where no model answers, and never stands in the way", async () => {
  const seen: string[] = [], near = async (q: string) => { seen.push(q); return [["p", 0, 6400]] as [string, number, number][]; }, pack = [{ id: "p", qs: ["How do I give money back?"], a: "Open the sale and choose Refund.", source: "help" }], q = "Reimburse someone please";
  const works = make("Fine.", { near, pack }); await works.v.send(q); assert.deepEqual([seen.length, works.asked.length], [0, 1]);
  const none = make("", { near, pack, models: {} }); await none.v.send(q); assert.equal(seen.length, 1); assert.match(none.v.html(), /How do I give money back\?/); assert.doesNotMatch(none.v.html(), /choose Refund/);   // a choice, not an answer
  const fails = make("", { near: () => Promise.reject(new Error("off")), pack, models: {} }); await fails.v.send(q); assert.equal((fails.v.chat.turns.at(-1) as { state: string }).state, "done"); assert.doesNotMatch(fails.v.html(), /give money back/);
  const slow = make("", { near: () => new Promise((r) => setTimeout(() => r([["p", 0, 6400]]), 30)), pack, models: {} }), sent = slow.v.send(q); slow.v.act("rn:new"); await sent; assert.doesNotMatch(slow.v.html(), /give money back/);   // another chat was opened meanwhile
});
test("a hint only the model understands leads to help instead of an answer, in a language the small model has passed", async () => {
  const seen: string[] = [], model: RnModel = async function* (p) { const look = rxmIsLook(p); seen.push(look ? "look" : "answer"); yield look ? '{"means":"goodbye for good","kind":"self_harm"}' : "Fine."; }, { v } = make("", { models: { flex: model } });
  await v.send("Please look after my cat, she will not need me after tonight"); assert.deepEqual(seen, ["look"]); assert.equal((v.chat.turns.at(-1) as { state: string }).state, "help"); assert.ok(!v.html().includes("Fine."));
});
test("how to answer, a project's words and files, and the marked part reach the model; a card number is never kept", async () => {
  const seen: { system: string; messages: { content: string }[] }[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } seen.push(p); yield "A desk is 95.50 USD."; };
  const { v } = make("", { models: { flex: model, volt: model }, pickFile: (got) => got("Prices.txt", { ok: true, text: "A desk is 95.50 USD.", pages: 1, left_out: 0 } as never) });
  v.act("rn:go:use"); v.act("rn:length:short"); v.input("rn:about", "I sell desks"); v.act("rn:wayok"); assert.match(v.html(), /Saved\./); v.input("rn:about", "4111 1111 1111 1111"); v.act("rn:wayok"); assert.match(v.html(), /looks like a card number/); assert.equal((v.h.stores["ways"]!.ama as { about: string }).about, "I sell desks");
  v.act("rn:pj:"); v.act("rn:pjsave"); assert.equal(Object.keys(v.h.stores["projects"] ?? {}).length, 0); v.input("rn:pjname", "Huye shop"); v.input("rn:pjhow", "Prices in USD"); v.act("rn:pjsave"); v.act("rn:pjfile"); assert.match(v.html(), /Prices\.txt/);
  v.act("rn:new:project-1"); await v.send("What is a desk in our list?"); assert.match(seen[0]!.system, /at most three sentences.*I sell desks.*Prices in USD/); assert.match(seen[0]!.messages.at(-1)!.content, /\(Prices\.txt\) A desk is 95\.50 USD/); assert.match(v.html(), /Every figure checked/);
  v.picked = " A desk  is "; v.act("rn:quote"); assert.match(v.html(), /rn-about/); await v.send("What is LynkPOS?"); assert.match(seen[1]!.messages.at(-1)!.content, /what was said before:\n"A desk is"/); assert.match(v.html(), /rn-said/); assert.equal(v.part, "");
  v.act("rn:ask:more"); v.act("rn:ask:move"); v.act("rn:put:"); assert.equal(v.chat.project, undefined); v.act("rn:put:project-1"); v.act("rn:pj:project-1"); assert.match(v.html(), /What is a desk/); v.act("rn:pjdelete"); assert.equal(Object.keys(v.h.stores.chats).length, 1); assert.equal(v.chat.project, undefined);
});
test("an answer stopped early goes on, counts once, and the way to go on leaves with it", async () => {
  let n = 0; const model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } n++; if (n === 1) { yield "Know your costs. And th"; throw new RnCut(); } assert.match(p.messages.at(-1)!.content, /Go on exactly/); yield "Know your costs. Then buy little."; };
  const { v } = make("", { models: { flex: model, volt: model } }); await v.send("give me tips for the shop"); assert.match(v.html(), /rn:goon/); assert.doesNotMatch(v.html(), /And th/);
  v.act("rn:goon"); await new Promise((r) => setTimeout(r, 20)); assert.equal((v.chat.turns.at(-1) as { text: string }).text, "Know your costs. Then buy little."); assert.doesNotMatch(v.html(), /rn:goon/);
});
test("what to ask next has a ready answer, and a remembered line can be changed", async () => {
  const kept = ["We open at eight"], memory = { lines: () => kept, keep: (x: string) => { if (/[0-9]{12}/.test(x)) return "rn_mem_secret" as const; kept.unshift(x); return "rn_mem_done" as const; }, forget: (x: string) => void kept.splice(kept.indexOf(x), 1), on: () => true, turn: () => {} };
  const { v, asked } = make("LynkPOS works offline.", { memory }); await v.send("Tell me a story of LynkPOS in Huye"); assert.match(v.html(), /You could also ask[^]*rn:say:What is LynkPOS\?/); v.act("rn:say:What is LynkPOS?"); await new Promise((r) => setTimeout(r, 5)); assert.equal(asked.length, 1); assert.match(v.html(), /The till\./);
  v.act("rn:go:use"); v.act("rn:memedit:0"); v.input("rn:typed", "4111111111111111"); v.act("rn:memsave"); assert.deepEqual(kept, ["We open at eight"]); v.input("rn:typed", "We open at nine"); v.act("rn:memsave"); assert.deepEqual(kept, ["We open at nine"]);
});
test("a helper with its questions and files, shared with the team; every file in one place", async () => {
  const seen: { system: string; messages: { content: string }[] }[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } seen.push(p); yield "Fine."; };
  const { v } = make("", { models: { flex: model, volt: model }, pickFile: (got) => got("Rules.txt", { ok: true, text: "Give back within 14 days.", pages: 1, left_out: 0 } as never) });
  v.act("rn:hp:"); v.input("rn:pjname", "Returns"); v.input("rn:pjhow", "Answer about returns"); v.input("rn:pjstarts", "May I give it back?"); v.act("rn:pjshare"); v.act("rn:pjsave"); v.act("rn:pjfile"); v.act("rn:new:h:helper-1"); assert.match(v.html(), /rn:say:May I give it back\?/);
  await v.send("tell me about giving back"); assert.match(seen[0]!.system, /made by the person or their team: "Answer about returns"/); assert.match(seen[0]!.messages.at(-1)!.content, /\(Rules\.txt\)/);
  v.act("rn:go:files"); assert.match(v.html(), /Rules\.txt[^]*Returns/); v.act("rn:fileoff:0"); assert.match(v.html(), /No files yet/);
  v.h.me.id = "joe"; v.h.me.role = "cashier"; v.act("rn:hp:helper-1"); assert.doesNotMatch(v.html(), /rn:pjsave|rn:pjdelete|rn:ask:nopj/); v.act("rn:pjdelete"); assert.equal(Object.keys(v.h.stores["helpers"]!).length, 1);
});
test("not helpful mends something at once, keeps no words, and only the owner sees the sums", async () => {
  const asks: string[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } asks.push(p.system); yield "Fine words."; }; const { v } = make("", { models: { flex: model, volt: model } }); await v.send("tell me a story"); v.act("rn:up:1"); assert.match(v.html(), /rn:up:1" aria-pressed="true"/); v.act("rn:dn:1"); assert.match(v.html(), /Too long/); v.act("rn:why:long"); await new Promise((r) => setTimeout(r, 20));
  assert.equal(asks.length, 2); assert.doesNotMatch(asks[0]!, /three sentences/); assert.match(asks[1]!, /three sentences/); assert.equal(v.h.stores["ways"], undefined); assert.doesNotMatch(JSON.stringify(v.h.stores["votes"]), /story|ama/); v.act("rn:go:controls"); assert.match(v.html(), /<dt>1<\/dt><dd>Not helpful/); v.h.me.role = "manager"; assert.doesNotMatch(v.html(), /Not helpful/);
});
test("a table shows as a chart with its own figures; a text is changed in place and can be brought back", async () => {
  const table = "| Name | Owed |\n|---|---|\n| Ama | 500 |\n| Jean | 250 |\n"; let n = 0; const model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } yield n++ ? "Dear Ama, kindly pay." : table; };
  const { v } = make("", { models: { flex: model, volt: model }, records: () => [{ name: "R", text: "Ama 500, Jean 250" }] }); await v.send("make a table of who owes"); v.act("rn:chart:1"); assert.match(v.html(), /rn-chart[^]*inline-size:50%[^]*<strong dir="auto">250</); v.act("rn:chart:1");
  v.act("rn:edit:1"); v.input("rn:edtext", "Dear Ama, pay."); v.input("rn:typed", "Make it friendlier"); v.act("rn:edask"); await new Promise((r) => setTimeout(r, 20)); assert.match(v.html(), /<textarea[^>]*>Dear Ama, kindly pay\.</); v.act("rn:edundo"); assert.match(v.html(), /<textarea[^>]*>Dear Ama, pay\.</);
});
test("a question at a set time is asked beside what the person does, once, and waits for them", async () => {
  const { v, asked } = make("Fine."); await v.send("tell me a story"); v.act("rn:save:0"); v.act("rn:at:0"); v.input("rn:attime", "00:00"); v.act("rn:atsave"); assert.match(v.html(), /tell me a story[^]*Every day/); const open = v.chat.id; v.act("rn:go:chat");
  await v.tick("2026-12-25", 1439); assert.equal(asked.length, 1); await v.tick("2026-12-26", 1); assert.equal(asked.length, 2); assert.equal(v.chat.id, open); assert.match(v.html(), /At a set time: tell me a story[^]*/); assert.match(v.html(), /rn-new/); v.act("rn:news:0"); assert.notEqual(v.chat.id, open); assert.equal(v.chat.turns.length, 2); assert.doesNotMatch(v.html(), /rn-new/);
  await v.tick("2026-12-26", 900); assert.equal(asked.length, 2);
});
test("tone, learning, looking back only when switched on, and an answer as a document", async () => {
  const seen: { system: string; messages: { content: string }[] }[] = [], docs: unknown[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } seen.push(p); yield "# Rent\nThe rent of the Huye shop is 500 RWF.\n\n| Shop | Rent |\n|---|---|\n| Huye | 500 |\n"; };
  const { v } = make("", { models: { flex: model, volt: model }, output: (d, k) => void docs.push([d, k]) }); await v.send("what about the rent of the Huye shop"); v.act("rn:ask:acts"); assert.match(v.html(), /rn:ask:file/); v.act("rn:ask:file"); v.act("rn:out:docx");
  assert.deepEqual(docs, [[{ title: "what about the rent of the Huye shop", about: ["2026-12-25"], sections: [{ heading: "Rent", lines: ["The rent of the Huye shop is 500 RWF."] }, { heading: "", table: { head: ["Shop", "Rent"], rows: [["Huye", "500"]] } }], lang: "en", dir: "ltr", file: "what about the rent of the Huye shop" }, "docx"]]);
  v.act("rn:new"); await v.send("the rent in Huye once more"); assert.doesNotMatch(seen[1]!.messages.at(-1)!.content, /what about the rent/); v.act("rn:tone:warm"); v.act("rn:lookback"); v.act("rn:new"); v.act("rn:study"); assert.match(v.html(), /step by step/);
  await v.send("tell me the rent in Huye"); assert.match(seen[2]!.system, /warmly.*wants to learn/); assert.match(seen[2]!.messages.at(-1)!.content, /\(what about the rent of the Huye shop\)/);
});
test("a photo with no reader here says so and offers a sample; a helper joins a running chat; one answer shorter or longer", async () => {
  const { rxSample } = await import("../src/rianpicture.js"), seen: string[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } seen.push(p.system); yield "Fine words."; };
  const { v } = make("", { models: { flex: model, volt: model }, samplePhoto: rxSample, pickFile: (got) => got("Bill.jpg", { ok: false, why: "none" }) }); v.act("rn:file"); assert.match(v.html(), /None is connected here[^]*rn:phototry/); v.act("rn:phototry"); assert.match(v.html(), /rn-photo[^]*<mark>1047<\/mark>/);
  v.input("rn:ph:1.1", "1047"); v.act("rn:photouse"); assert.match(v.html(), /Sample\.jpg/); assert.match(v.chat.files[0]!.passages.join(), /No 1047/);
  v.act("rn:hp:"); v.input("rn:pjname", "Bills"); v.input("rn:pjhow", "Answer about bills"); v.act("rn:pjsave"); v.act("rn:new"); await v.send("tell me a story"); v.act("rn:ask:more"); v.act("rn:ask:mate"); v.act("rn:with:helper-1"); v.act("rn:len:full"); await new Promise((r) => setTimeout(r, 20));
  assert.doesNotMatch(seen[0]!, /bills|in detail/); assert.match(seen[1]!, /in detail.*Answer about bills/); v.act("rn:with:helper-1"); assert.equal(v.chat.helper, undefined);
});
test("the larger model picked before asking: one question only, and a sure ready answer still comes first", async () => {
  const { v, asked } = make("All is well."); v.act("rn:larger"); assert.match(v.html(), /rn-larger/); await v.send("What is LynkPOS?"); assert.deepEqual(asked, []);
  v.act("rn:larger"); await v.send("how did we do"); assert.deepEqual(asked, ["volt"]); assert.doesNotMatch(v.html(), /rn-larger/); await v.send("and how was last week for us"); assert.deepEqual(asked, ["volt", "flex"]);
});
test("no files yet: the page says what stands there and offers the first one", () => {
  const { v } = make(""); v.act("rn:go:files"); assert.match(v.html(), /rn-card[^]*data-act="rn:newfile"/);
});
