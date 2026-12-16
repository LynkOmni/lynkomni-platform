import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sgAdvise, sgCandidates, sgChoose, sgMayShow, sgPick } from "../src/suggest.js";
import type { SgCard, SgChoice, SgCtx, SgState } from "../src/suggest.js";

const root = `${process.cwd()}/..`;
const vec = JSON.parse(readFileSync(`${root}/contract/vectors/suggest.v1.json`, "utf8")) as {
  candidates: { service: string; on: string[]; counts: Record<string, number>; in_plan: string[]; moment: string; kind: string | null; out: SgCard[] }[];
  gates: { ctx: SgCtx; out: string }[];
  picks: { state: SgState; lite: boolean; card: SgCard | null; why: string }[];
  chooses: { choice: SgChoice; days: number | null; out: SgState }[];
  advice: { service: string; other: string; on: string[]; counts: Record<string, number>; out: string }[];
};

test("ranked suggestions agree with the Python reference", () => {
  assert.ok(vec.candidates.length >= 100);
  for (const c of vec.candidates) assert.deepEqual(sgCandidates(c.service, c.on, c.counts, c.in_plan, c.moment, c.kind), c.out, JSON.stringify(c));
});

test("when a card may show agrees with the Python reference", () => {
  for (const c of vec.gates) assert.equal(sgMayShow(c.ctx), c.out, JSON.stringify(c.ctx));
});

test("the one card picked agrees, and choices change the state the same way", () => {
  for (const c of vec.picks) {
    const got = sgPick("lynkinv", { moment: "after_save", role: "owner", today: 10, lite: c.lite }, [], { "inv-acc": 5, "crm-inv": 4 }, [], c.state);
    assert.deepEqual({ card: got.card, why: got.why }, { card: c.card, why: c.why });
  }
  for (const c of vec.chooses) {
    const start = { declined: { lynkacc: 1 }, never: [], remind_until: {}, tried: [], off_services: [], asked_on_open: [] };
    assert.deepEqual(sgChoose(start, "lynkacc", c.choice, 10, c.days), c.out);
  }
});

test("never on a protected screen, never to a customer screen, never while typing", () => {
  assert.equal(sgMayShow({ moment: "after_save", screen: "payment", role: "owner" }), "protected");
  assert.equal(sgMayShow({ moment: "after_save", audience: "customer_screen", role: "owner" }), "audience");
  assert.equal(sgMayShow({ moment: "typing", role: "owner" }), "moment");
  assert.equal(sgMayShow({ moment: "after_save", role: "cashier" }), "send_to_owner");
});

test("LynkAssist's honest answer agrees with the Python reference", () => {
  assert.ok(vec.advice.length >= 100);
  for (const c of vec.advice) assert.equal(sgAdvise(c.service, c.other, c.on, c.counts), c.out, JSON.stringify(c));
});
