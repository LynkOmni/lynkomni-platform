import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as R from "../src/rianchat.js"; import type { RcPlan } from "../src/rianchoice.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-chat.v1.json", import.meta.url)), "utf8"));
test("whole chats agree step by step", () => {
  for (const [name, steps] of Object.entries(V.runs as Record<string, [unknown[], unknown, unknown][]>)) {
    const c = R.rhNew("c1", "ama", "2026-12-25");
    for (const [s, want, after] of steps) {
      const [k, a, b] = s as [string, never, never];
      const r = k === "say" ? R.rhSay(c, a, "2026-12-26", true) : k === "write" ? R.rhWrite(c, a, "money", V.records) : k === "finish" ? R.rhFinish(c, "money", "flex", "device", V.records) : k === "stop" ? R.rhStop(c) : k === "again" ? R.rhAgain(c) : k === "change" ? R.rhChange(c, a, b, "2026-12-27", true) : R.rhFile(c, a, b);
      assert.deepEqual(r, want, `${name} ${k}`); assert.deepEqual(c, after, `${name} ${k}`);
    }
  }
});
test("every figure of an answer is looked up once more, and a changed record shows", () => {
  for (const [k, i, records, want] of V.where) assert.deepEqual(R.rhWhere(V.ends[k], i, records), want, `${k} ${i}`); assert.ok(V.where.length > 6);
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
