/** LynkAssist's quality desk agrees with core/assist_quality.py on every case, and its screen keeps its rules. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AqSwitches, LiveQuality, aqCard, aqLanguageOk, aqRelease, aqSkill } from "../src/assistquality.js";
import type { AqTotals } from "../src/assistquality.js";
import { AQ_NAME, AQ_WORD, newAqView, qualityAct, qualityDeskHtml, qualityInput } from "../src/qualityview.js";
import type { AqLook } from "../src/qualityview.js";
import { ASSIST } from "../src/parts.generated.js";
import { NAMES_REG } from "../src/names.generated.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/assist-quality.v1.json", import.meta.url), "utf8"));
const L: AqLook = { t: (k, v = {}) => `${k}${Object.keys(v).length ? `(${Object.values(v).join("|")})` : ""}`, esc: (s) => s, lang: "en", name: (i) => `N-${i}`, language: (c) => `lang ${c}`, country: (c) => `land ${c}`, person: (p) => p, day: () => "day" };
const tot = (answers: number, solved: number, read = 0, wrong = 0): AqTotals => ({ answers, solved, handed: 0, said: 0, read, wrong, rated: 0, happy: 0 });
const desk = (): LiveQuality => { const Q = new LiveQuality(); Q.services = [{ id: "queue", now: tot(1000, 700, 20), before: tot(1000, 700, 20) }]; Q.languages = [{ id: "sw", now: tot(1000, 700, 20), before: tot(1000, 700, 20) }];
  Q.answers = ["a", "b"].map((id) => ({ id, service: "queue", language: "sw", title: id, question: `q-${id}`, sentences: ["s."], read: "" })); return Q; };

test("every shared case", () => {
  for (const c of V.cards) assert.deepEqual(aqCard(c.row), c.expect, c.row.id);
  for (const c of V.release) assert.deepEqual(aqRelease(c.rows), c.expect);
  for (const c of V.languages) assert.equal(aqLanguageOk(c.x), c.expect);
  for (const c of V.skills) assert.equal(aqSkill(c.x), c.expect);
  const S = new AqSwitches(); for (const s of V.steps) { assert.equal(s.do === "off" ? S.off(s.who, s.role, s.target, s.why, 0) : S.on(s.who, s.role, s.target, s.why, s.ready), s.expect); assert.deepEqual([...S.off_.keys()].sort(), s.off); }
});
test("every area of the register has a name, and every name exists", () => {
  assert.deepEqual([...new Set([...Object.keys(AQ_NAME), ...Object.keys(AQ_WORD)])].sort(), [...new Set(Object.values(ASSIST.actions).map((a) => a.area))].sort());
  const ids = new Set((NAMES_REG as unknown as { names: { id: string }[] }).names.map((n) => n.id)); for (const id of Object.values(AQ_NAME)) assert.ok(ids.has(id), id);
});
test("reading: right goes on, wrong asks why, is handed on and counts at once", () => {
  const Q = desk(), st = newAqView(), said: string[] = [], go = (a: string, online = true): boolean => qualityAct(Q, st, L, "theo", "assist_staff", online, 1, a, (i, r) => said.push(`${i}:${r}`));
  assert.ok(go("aq:right", false)); assert.equal(st.msg?.text, "offline"); assert.equal(Q.toRead().length, 2);
  go("aq:right"); assert.equal(Q.services[0]!.now.read, 21); assert.equal(Q.services[0]!.now.wrong, 0);
  go("aq:ask"); assert.match(qualityDeskHtml(Q, L, st, "theo", "assist_staff"), /aq:say:unsafe/); go("aq:say:unsafe");
  assert.deepEqual(said, ["b:unsafe"]); assert.equal(Q.languages[0]!.now.wrong, 1); assert.deepEqual(Q.harm(), ["queue"]); assert.equal(Q.release().go, false);
  const h = qualityDeskHtml(Q, L, st, "theo", "assist_staff"); assert.match(h, /aq_harm\(N-queue\)/); assert.match(h, /aq_read_none/); assert.match(h, /aq_hold\(N-queue and lang sw\)/);
  go("aq:pick:queue"); qualityInput(st, "aq:off", "wrong times"); go("aq:off"); assert.deepEqual(Q.harm(), []); assert.equal(st.msg?.level, "success");
});
test("only someone else who may switches it back on", () => {
  const Q = desk(), st = newAqView(["RW"]), go = (me: string, role: string, a: string): string | undefined => { qualityAct(Q, st, L, me, role, true, 1, a, () => undefined); return st.msg?.text; };
  assert.equal(go("mina", "assist_lead", "aq:off"), "aq_choose"); qualityInput(st, "aq:kind", "language"); qualityInput(st, "aq:what", "language:sw"); assert.equal(go("mina", "assist_lead", "aq:off"), "aw_need");
  qualityInput(st, "aq:off", "odd words"); assert.equal(go("mina", "assist_lead", "aq:off"), "aq_off_done(lang sw)");
  assert.doesNotMatch(qualityDeskHtml(Q, L, st, "mina", "assist_lead"), /aq:on:/); assert.doesNotMatch(qualityDeskHtml(Q, L, st, "theo", "assist_staff"), /aq:on:/); assert.match(qualityDeskHtml(Q, L, st, "ola", "owner"), /aq:on:language:sw/);
  Q.languages[0]!.now = tot(1000, 599, 20); qualityInput(st, "aq:on~language:sw", "better"); assert.equal(go("ola", "owner", "aq:on:language:sw"), "aq_lang_no");
  Q.languages[0]!.now = tot(1000, 600, 20); assert.equal(go("ola", "owner", "aq:on:language:sw"), "aq_on_done(lang sw)"); assert.equal(Q.switches.off_.size, 0);
  qualityInput(st, "aq:kind", "all"); qualityInput(st, "aq:off", "stop"); assert.equal(go("theo", "assist_staff", "aq:off"), "aq_off_done(aq_all)");
  assert.equal(qualityDeskHtml(Q, L, st, "noor", "feedback_lead"), "");
});
