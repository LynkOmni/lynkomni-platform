import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { VoiceWords } from "../src/voicewords.js"; import type { VwAnswer } from "../src/voicewords.js";
const W = JSON.parse(readFileSync(fileURLToPath(new URL("../../../web/rian/strings.en.json", import.meta.url)), "utf8")) as Record<string, string>, wait = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
const make = (answer: VwAnswer): { v: VoiceWords; fixed: string[]; asked: string[] } => {
  const fixed: string[] = [], asked: string[] = []; let now = answer;
  return { fixed, asked, v: new VoiceWords({ t: (k, x) => { assert.ok(k in W, k); return W[k]!.replace(/\{(\w+)\}/g, (_, n: string) => String(x![n])); }, icon: () => "", change: () => undefined, ask: async (id) => { asked.push(id); return now; }, correct: async (_, text) => { fixed.push(text); now = { ...now, text, state: "corrected", look: [] } as VwAnswer; return true; } }) };
};
test("the words come only when asked for, say who wrote them, and list the figures to hear again", async () => {
  const { v, asked } = make({ ok: true, text: "👋 <b>Pay</b> 12,500 by 3 May", look: [[13, 19], [23, 24]], state: "written", lang: "en", translated: { lang: "fr", text: "Payer 12 500 avant le 3 mai" } });
  assert.ok(/Show as text/.test(v.html("m1", false))); assert.deepEqual(asked, []); v.act("vw:show:m1"); assert.ok(/Writing it down/.test(v.html("m1", false))); v.act("vw:show:m1"); await wait(); assert.deepEqual(asked, ["m1"]);
  const h = v.html("m1", false); assert.ok(/Written by LynkAssist\. It can be wrong\. Listen to these figures again: 12,500 · 3/.test(h), h); assert.ok(/Payer 12 500/.test(h) && !/<b>/.test(h) && !/Correct the words/.test(h));
  v.act("vw:hide:m1"); assert.ok(/Show as text/.test(v.html("m1", false))); assert.equal(v.act("rn:send"), false);
});
test("only the speaker is offered to put the words right, and nothing empty is saved", async () => {
  const { v, fixed } = make({ ok: true, text: "Pay 500", look: [[4, 7]], state: "written", lang: "en", translated: null }); v.act("vw:show:m1"); await wait(); assert.ok(/Correct the words/.test(v.html("m1", true)));
  v.act("vw:fix:m1"); assert.ok(/<textarea/.test(v.html("m1", true))); v.input("vw:text:m1", "  "); v.act("vw:save:m1"); assert.deepEqual(fixed, []); v.input("vw:text:m1", "Pay 600"); v.act("vw:save:m1"); await wait();
  assert.deepEqual(fixed, ["Pay 600"]); assert.ok(/Pay 600/.test(v.html("m1", false)) && /Corrected by the speaker/.test(v.html("m1", false)));
});
test("when there are no words the message is there to listen to", async () => { for (const [why, say] of [["language", /Not possible in this language/], ["nothing", /No words were heard/]] as const) { const { v } = make({ ok: false, why }); v.act("vw:show:m1"); await wait(); assert.ok(say.test(v.html("m1", true))); } });
