/** The owner's rules for a section and a place (LynkQueue, EVERY OPTION piece 1); the shared cases come from core/queue_rules.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as X from "../src/queuerules.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/queue-rules.v1.json`, "utf8")) as Record<string, any[]>;
test("the page and the cloud agree on every shared case", () => {
  for (const [r, out] of V["wrong"]!) assert.deepEqual(X.quRuleWrong(r), out, JSON.stringify(r)); for (const [p, out] of V["place"]!) assert.deepEqual(X.quPlaceWrong(p), out, JSON.stringify(p));
  for (const [[s, d, w, m], out] of V["left"]!) assert.equal(X.quMinutesLeft(s.opens_min, s.closes_min, d ?? undefined, w, m), out, JSON.stringify([d, w, m])); for (const [[s, d, w, m], out] of V["opens"]!) assert.equal(X.quOpensIn(s.opens_min, d ?? undefined, w, m), out);
  for (const [v, out] of V["visit"]!) assert.equal(X.quVisitWrong(v, ["SRV", "PAY", "A", "B", "C", "D", "E", "F"]), out); for (const [a, out] of V["paper"]!) assert.equal(X.quPaperwork(a[0] ?? undefined, a[1], a[2]), out);
  for (const [v, out] of V["notice"]!) assert.deepEqual(X.quNoticeWrong(v), out, JSON.stringify(v)); for (const [a, out] of V["on"]!) assert.equal(X.quNoticeOn(a[0], a[1], a[2]), out); for (const [a, out] of V["party"]!) assert.equal(X.quPartyOk(a[0], a[1]), out); for (const [v, out] of V["screen"]!) assert.deepEqual(X.quScreenWrong(v, ["SRV", "PAY"]), out); for (const [rows, by, out] of V["report"]!) assert.deepEqual(X.quReport(rows, by), out, by);
  for (const [t, c, own, line, may] of V["counter"]!) { const h = { ...t, notBefore: t.not_before }; assert.equal(X.quInLine(h, 100), line); assert.equal(X.quAtCounter(h, c, own, 100), may, JSON.stringify([t, own])); }
  for (const [[s, r, left, n], out] of V["why"]!) assert.equal(X.quRuleWhy(s.last_ticket_before_min, r, left, n), out); for (const [p, m, out] of V["way"]!) assert.equal(X.quWay(p, m), out); for (const [l, w, out] of V["order"]!) assert.deepEqual(X.quCounterOrder(l, w), out, JSON.stringify([l, w]));
});
