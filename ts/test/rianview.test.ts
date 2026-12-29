import { rxmIsLook } from "../src/rianmeans.js"; import type { RxmPrompt } from "../src/rianmeans.js"; import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { RianView } from "../src/rianview.js"; import type { RnHost, RnModel } from "../src/rianview.js"; import { rcNewMeter } from "../src/rianchoice.js";
const W = Object.assign({}, ...["plans", "shell", "rian"].map((f) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../web/${f}/strings.en.json`, import.meta.url)), "utf8")) as Record<string, string>)) as Record<string, string>;
const make = (reply: string, over: Partial<RnHost> = {}): { v: RianView; asked: string[] } => {
  const asked: string[] = [], say = (who: string) => async function* (p: RxmPrompt) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } asked.push(who); for (const w of reply.split(/(?<=\s)/)) yield w; };
  const h: RnHost = { t: (k, v) => { assert.ok(k in W || /^(ch|ra)_/.test(k), k); return (W[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v![x])); }, icon: () => "", picture: () => "", number: (x) => x, day: () => "2026-12-25", dayText: (d) => d, change: () => void v.html(),
    me: { id: "ama", adult: true, role: "owner", branch: "main", today: 0 }, plan: "max", lang: "en", langName: "English", country: "RW", trade: "shop", canRead: ["invoices"], pack: [{ id: "p", qs: ["What is LynkPOS?"], a: "The till.", source: "names" }], business: () => [], own: [], stores: { chats: {} } as never, meter: rcNewMeter(), rules: {},
    now: () => ({ online: true, off: [], flex: ["en"], volt: ["en"], own: {}, server: ["volt", "crux"], ceiling: { limit: null, used: 0 } }), models: { flex: say("flex"), volt: say("volt") }, records: () => [{ name: "Records", text: "Sales: 500 RWF." }], offer: () => ({}), onDraft: () => {}, flags: () => [], copy: () => {}, pickFile: () => {}, person: () => {}, help: () => {}, cruxPlace: () => "lynkomni_server", ...over };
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

test("a question that names no record goes on with the records of the one before it", async () => {
  const asked: string[] = [], model: RnModel = async function* (p) { if (rxmIsLook(p)) { yield '{"kind":"none"}'; return; } asked.push(JSON.stringify(p.messages.at(-1))); yield "Done."; }, { v } = make("", { models: { flex: model, volt: model }, records: (q) => (/Contoso/.test(q) ? [{ name: "Owed to you", text: "Invoice INV-7 · Contoso · 120 EUR" }] : []) });
  await v.send("Is Contoso a good customer in your view?"); await v.send("Write them a kind reminder"); assert.equal(asked.length, 2); assert.match(asked[1]!, /INV-7/); await v.send("Now tell me a joke"); assert.doesNotMatch(asked[2]!, /INV-7/);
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
