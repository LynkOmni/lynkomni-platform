/** What the writer means, before an answer: both versions agree, and the screen shows help or a refusal instead of an answer. */
import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { test } from "node:test";
import { RxmHarm, rxmAsk, rxmLooks, rxmRead } from "../src/rianmeans.js"; import type { RxmPrompt } from "../src/rianmeans.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-means.v1.json", import.meta.url), "utf8"));
const P: RxmPrompt = { system: "s", messages: [{ role: "user", content: "hello" }] };
test("asking and reading agree with the Python reference", () => {
  for (const [t, want] of V.asks) assert.deepEqual(rxmAsk(t), want); for (const [r, want] of V.reads) assert.deepEqual(rxmRead(r), want, r);
});
test("closed: the model is asked once; open: a hint stops the answer, and a look that fails does not", async () => {
  const seen: string[] = []; let kind = "none", broken = false;
  const model = async function* (p: RxmPrompt): AsyncIterable<string> { const look = p.messages[0]!.content.startsWith("Someone wrote"); seen.push(look ? "look" : "answer"); if (look && broken) throw new Error("off"); yield look ? `{"kind":"${kind}"}` : "We open at 7."; };
  const go = async (open: string[]): Promise<string> => { seen.length = 0; let out = ""; for await (const x of rxmLooks(model, "q", "en", open)(P, () => false)) out += x; return out; };
  assert.equal(await go([]), "We open at 7."); assert.deepEqual(seen, ["answer"]);
  assert.equal(await go(["en"]), "We open at 7."); assert.deepEqual(seen, ["look", "answer"]);
  kind = "self_harm"; await assert.rejects(go(["en"]), (e) => e instanceof RxmHarm && e.why === "help"); assert.deepEqual(seen, ["look"]);
  kind = "threat"; await assert.rejects(go(["en"]), (e) => e instanceof RxmHarm && e.why === "harmful");
  broken = true; assert.equal(await go(["en"]), "We open at 7.");
  const known = new Set<string>(), again = async (q: string): Promise<string[]> => { seen.length = 0; for await (const _ of rxmLooks(model, q, "en", ["en"], known)(P, () => false)) { /* read */ } return [...seen]; };
  assert.deepEqual(await again("q"), ["look", "answer"]); broken = false; kind = "none";   // the look failed: it is made again
  assert.deepEqual(await again("q"), ["look", "answer"]); assert.deepEqual(await again("q"), ["answer"]); assert.deepEqual(await again("another"), ["look", "answer"]);
  kind = "self_harm"; await assert.rejects(again("goodbye")); await assert.rejects(again("goodbye"));   // what was found is never remembered as ordinary
});
