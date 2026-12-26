import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { rjLookAt, rjMayHear, rjSamples } from "../src/rianspeech.js"; import { RianView } from "../src/rianview.js"; import type { RnHost } from "../src/rianview.js"; import { rcNewMeter } from "../src/rianchoice.js";
const at = (p: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL("../../../" + p, import.meta.url)), "utf8")), W = at("web/rian/strings.en.json") as Record<string, string>;
const V = at("contract/vectors/rian-speech.v1.json") as { look: [string, [number, number][]][]; may: [string, boolean][] };
test("which languages may be spoken in, and the figures to look at: the same as the Python reference", () => {
  for (const [s, want] of V.look) assert.deepEqual(rjLookAt(s), want, s); for (const [l, want] of V.may) assert.equal(rjMayHear(l), want, l);
  assert.deepEqual([...rjSamples(new Float32Array([0, 0.5, -1, 2]))], [0, 16384, -32767, 32767]);
});
test("no microphone is shown in a language that is not open; what is heard is read before it is sent", async () => {
  const log: string[] = [], h = { t: (k: string, v: Record<string, unknown> = {}) => { assert.ok(k in W || /^(ch|ra)_/.test(k), k); return (W[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])); }, icon: () => "", picture: () => "", number: (x: string) => x, day: () => "2027-01-05", dayText: (d: string) => d, change: () => undefined,
    me: { id: "ama", adult: true, role: "owner", branch: null, today: 0 }, plan: "free", lang: "en", langName: "English", country: "RW", trade: "shop", canRead: [], pack: [], business: () => [], own: [], stores: { chats: {} }, meter: rcNewMeter(), rules: {},
    now: () => ({ online: true, off: [], flex: [], volt: [], own: {}, server: [], ceiling: { limit: null, used: 0 } }), models: {}, records: () => [], offer: () => ({}), onDraft: () => undefined, flags: () => [], copy: () => undefined, pickFile: () => undefined, person: () => undefined, help: () => undefined, cruxPlace: () => "",
    ear: { listen: async () => ({ stop: async () => { log.push("stop"); return new Int16Array(4); }, drop: () => { log.push("drop"); } }), hear: async () => ({ ok: true, text: "Pay 12,500 francs by 3 May." }) } } as unknown as RnHost;
  const v = new RianView(h), wait = (): Promise<void> => new Promise((r) => setTimeout(r, 5)); if (!rjMayHear("en")) assert.ok(!v.html().includes("rn:mic"));
  Object.defineProperty(v, "micShown", { get: () => true }); assert.ok(v.html().includes("rn:mic")); v.act("rn:mic"); await wait(); assert.ok(v.html().includes("Listening.")); v.act("rn:mic"); await wait();
  assert.equal(v.text, "Pay 12,500 francs by 3 May."); assert.ok(v.html().includes("Check these figures before you send: 12,500 · 3")); assert.equal(v.chat.turns.length, 0);
  v.act("rn:mic"); await wait(); v.act("rn:micdrop"); assert.deepEqual(log, ["stop", "drop"]); assert.equal(v.mic, "");
  h.ear!.hear = async () => ({ ok: false }); v.act("rn:mic"); await wait(); v.act("rn:mic"); await wait(); assert.ok(v.html().includes("not heard clearly"));
  h.ear!.listen = async () => null; v.act("rn:mic"); await wait(); assert.ok(v.html().includes("There is no microphone here"));
});
