/** The staff review of display names and pictures agrees with core/look_review.py on every step. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LookDesk } from "../src/lookreview.js";
import { lookReviewAct, lookReviewHtml, lookReviewInput, newLrvView } from "../src/lookreviewview.js";
import type { LrvLook } from "../src/lookreviewview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/look-review.v1.json", import.meta.url), "utf8"));
test("every report, look, decision and other look", () => {
  for (const r of V.runs) { const d = new LookDesk(V.people); for (const s of r.steps) assert.deepEqual((d as unknown as Record<string, (...a: unknown[]) => unknown>)[s.do]!(...s.with), s.out); assert.deepEqual([...d.cases.values()], r.end); }
});

const T = (k: string, v?: Record<string, string | number>): string => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), E = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), AT = 29_900_000;
const L: LrvLook = { t: T, esc: E, lang: "en", when: (m) => String(m), seen: (id) => (id.startsWith("n") ? { name: "<b>Bank</b>", username: "bank.help", earlier: ["Eric"] } : { of: "logo", src: "", found: ["text"] }) };
test("the screen: one at a time, never who reported it, and a decision needs its reason and words", () => {
  const D = new LookDesk({ ada: "check_lead", sami: "check_reviewer" }), v = newLrvView(), log: string[] = [], act = (who: string, a: string, on = true): boolean => lookReviewAct(D, v, T, who, on, AT, a, (x) => log.push(x)), html = (who: string, role: string): string => lookReviewHtml(D, L, v, who, role, AT);
  D.tell("n1", "name", "copies", AT, "secret-person", "owner-code"); D.tell("p1", "picture", "asked", AT + 5, "", "owner-code");
  assert.equal(html("x", "cashier"), ""); assert.match(html("ada", "check_lead"), /lrv_b_pictures/); assert.doesNotMatch(html("sami", "check_reviewer"), /lrv_b_pictures/);
  act("sami", "lrv:next", false); assert.equal(v.msg?.text, "offline"); act("sami", "lrv:next"); const h = html("sami", "check_reviewer"); assert.match(h, /&lt;b>Bank/); assert.match(h, /@bank\.help/); assert.match(h, /lrv_shows/); assert.doesNotMatch(h, /secret-person|owner-code/);
  act("sami", "lrv:decide"); assert.equal(v.msg?.text, "crv_choose"); assert.equal(lookReviewInput(v, "lrv:out", "not_fine"), "chosen"); assert.doesNotMatch(html("sami", "check_reviewer"), /lrv_r_adult/);
  lookReviewInput(v, "lrv:reason", "copies"); act("sami", "lrv:decide"); assert.equal(v.msg?.text, "aw_need"); lookReviewInput(v, "lrv:words", "It is a bank"); act("sami", "lrv:decide"); assert.equal(D.cases.get("n1")!.outcome, "not_fine"); assert.equal(v.words, "");
  act("sami", "lrv:next"); assert.match(html("sami", "check_reviewer"), /bd_why_text/); act("sami", "lrv:danger:child"); assert.equal(D.cases.get("p1")!.outcome, "safety"); act("sami", "lrv:next"); assert.equal(v.msg?.text, "lrv_none");
  assert.deepEqual(log, ["look.opened", "look.decided", "look.opened", "look.to_safety"]); assert.equal(act("sami", "ck:x"), false);
});
