/** People to call (MED-31). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { LiveCallBacks } from "../src/medcalls.js";

const T0 = 20_000 * 1440 + 600, TEAM = [{ id: "nia", role: "nurse" }, { id: "ama", role: "doctor" }, { id: "pia", role: "pharmacist" }, { id: "rex", role: "reception" }] as const, LINE = ["nia", "ama"];
const desk = () => { const c = { t: T0 }, M = new LiveMed("k", TEAM, () => c.t), B = new LiveCallBacks(M), ask = (p: string, back: string, why: string) => M.put("machine", p, "call_back", { back, why }); return { c, M, B, ask }; };
const why = (x: { ok: boolean; why?: string }): string | undefined => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };

test("who feels ill comes first, then the longest waiting, and a repeat is one", () => {
  const { c, B, ask } = desk(); ask("P1", "B1", "year"); c.t += 5; ask("P2", "B2", "missed"); c.t += 5; ask("P3", "B3", "ill"); ask("P3", "B3", "ill");
  assert.deepEqual(B.open().map((x) => [x.id, x.why]), [["B3", "ill"], ["B1", "year"], ["B2", "missed"]]); assert.deepEqual(B.ill(LINE).map((x) => x.id), ["B3"]);
});

test("nobody answers: the nurse is called at once and once more, then the doctor", () => {
  const { c, B, ask } = desk(); ask("P1", "B1", "ill");
  const now = (m: number) => { c.t = T0 + m; const s = B.ill(LINE)[0]!.st; return [s.call[0], s.calls]; };
  // the register: a call every 5 minutes, one step up after 2 calls. At 0 and 5 the nurse, at 10 and 15 the doctor
  assert.deepEqual([now(0), now(5), now(10), now(15)], [["nia", 1], ["nia", 2], ["ama", 3], ["ama", 4]]);
});

test("it ends only when a person says what was done", () => {
  const { c, B, ask } = desk(); ask("P1", "B1", "ill"); c.t += 2;
  assert.equal(why(B.answer("rex", "B1", "going")), "role"); assert.equal(why(B.answer("nia", "B9", "going")), "unknown");
  assert.ok(B.answer("nia", "B1", "going").ok); assert.equal(B.ill(LINE)[0]!.st.state, "going");
  assert.equal(why(B.answer("nia", "B1", "pass", { to: "rex" })), "no_person"); assert.ok(why(B.answer("nia", "B1", "done", { text: " " })));
  c.t += 11; assert.equal(B.ill(LINE)[0]!.st.again, true, "11 minutes on the way without a word is past the 10 of the register");
  assert.ok(B.answer("nia", "B1", "done", { text: "Sent to the clinic" }).ok); assert.deepEqual(B.open(), []); assert.equal(B.all()[0]!.st.state, "done"); assert.equal(why(B.answer("ama", "B1", "going")), "unknown");
});
