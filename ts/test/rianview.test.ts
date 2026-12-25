import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { RianView } from "../src/rianview.js"; import type { RnHost } from "../src/rianview.js"; import { rcNewMeter } from "../src/rianchoice.js";
const W = JSON.parse(readFileSync(fileURLToPath(new URL("../../../web/rian/strings.en.json", import.meta.url)), "utf8")) as Record<string, string>;
const make = (reply: string, over: Partial<RnHost> = {}): { v: RianView; asked: string[] } => {
  const asked: string[] = [], say = (who: string) => async function* () { asked.push(who); for (const w of reply.split(/(?<=\s)/)) yield w; };
  const h: RnHost = { t: (k, v) => { assert.ok(k in W || k.startsWith("ch_"), k); return (W[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v![x])); }, icon: () => "", picture: () => "", number: (x) => x, day: () => "2026-12-25", dayText: (d) => d, change: () => void v.html(),
    me: { id: "ama", adult: true, role: "owner", branch: "main", today: 0 }, plan: "max", lang: "en", langName: "English", country: "RW", trade: "shop", canRead: ["invoices"], pack: [{ id: "p", qs: ["What is LynkPOS?"], a: "The till.", source: "names" }], business: () => [], own: [], stores: { chats: {} } as never, meter: rcNewMeter(), rules: {},
    now: () => ({ online: true, off: [], flex: ["en"], volt: ["en"], own: {}, server: ["volt", "crux"], ceiling: { limit: null, used: 0 } }), models: { flex: say("flex"), volt: say("volt") }, records: () => [{ name: "Records", text: "Sales: 500 RWF." }], offer: () => ({}), onDraft: () => {}, flags: () => [], copy: () => {}, pickFile: () => {}, person: () => {}, help: () => {}, cruxPlace: () => "lynkomni_server", ...over };
  const v = new RianView(h); return { v, asked };
};
test("a ready answer never reaches a model; an open question does", async () => {
  const { v, asked } = make("Sales were 500 RWF."); await v.send("What is LynkPOS?"); assert.match(v.html(), /The till\./); assert.deepEqual(asked, []);
  await v.send("how did we do"); assert.deepEqual(asked, ["flex"]); assert.match(v.html(), /Every figure checked/);
});
test("a made-up figure is not shown, and a larger model answers beside the first answer", async () => {
  const { v, asked } = make("All is well. Sales will be 900 RWF."); await v.send("guess our sales"); assert.doesNotMatch(v.html(), /900/); assert.match(v.html(), /stands nowhere/);
  v.act("rn:bigger"); await new Promise((r) => setTimeout(r, 20)); assert.deepEqual(asked, ["flex", "volt"]); assert.match(v.html(), /Answer 2 of 2/);
  v.act(`rn:version:${v.chat.turns.length - 1}.0`); assert.doesNotMatch(v.html(), /From LynkOmni's server/);
});
test("typed words never become page code, only the owner changes choices, and a chat that is not kept is not stored", async () => {
  const { v } = make("Fine."); v.act("rn:private"); await v.send("<img src=x onerror=alert(1)>"); assert.doesNotMatch(v.html(), /<img/); assert.deepEqual(Object.keys(v.h.stores.chats), []);
  v.h.me.role = "cashier"; v.act("rn:on"); assert.deepEqual(v.h.rules, {}); v.h.me.role = "owner"; v.act("rn:on"); assert.equal(v.h.rules.on, false); v.act("rn:new"); await v.send("tell me a story"); assert.match(v.html(), /switched open chat off/);
});
test("a hard question on LynkOmni's server is not started without questions left", () => { const { v } = make("", { plan: "free" }); v.crux.q = "How much?"; v.crux.docs = "It costs 5 RWF."; v.act("rn:see"); assert.equal(v.crux.step, "ask"); v.screen = "crux"; assert.match(v.html(), /Max plan/); });
