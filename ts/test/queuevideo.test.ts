import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QV_BACK_S, QV_WAIT_S, QV_WAYS, QueueVideo, QvPlace } from "../src/queuevideo.js"; import type { QvSide, QvTicket } from "../src/queuevideo.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/queuevideo.v1.json", import.meta.url).pathname, "utf8")) as { wait_s: number; back_s: number; ways: string[]; steps: [string, unknown[], unknown][] };
test("the same steps and answers as the reference", () => {
  assert.deepEqual([V.wait_s, V.back_s, V.ways], [QV_WAIT_S, QV_BACK_S, QV_WAYS]); const P = new QvPlace(), C = new Map<string, QvSide>([["p", "person"], ["c", "counter"]]);
  V.steps.forEach(([op, a, r], i) => { const [id, ...x] = a as [string, ...never[]], R = P.rooms.get(id)!; const got = op === "enter" ? R.enter(...(x as unknown as [string, string, number])) : op === "drop" ? R.drop(...(x as unknown as [QvSide, number])) : op === "says" ? R.says(x[0] as unknown as number) : op === "called" ? P.called(id, x[0] as unknown as string, C, x[1] as unknown as number) !== null : (P as unknown as Record<string, (...y: unknown[]) => unknown>)[op]!(...a); assert.deepEqual(got, r, `${i} ${op}`); });
});
test("the queue's own steps are followed; nothing is offered before a partner is signed", () => {
  let now = 0, ready = false, may = true; const k: QvTicket = { id: "t", section: "SRV", via: "smartphone", state: "waiting", calls: 0 }; const Q = new QueueVideo({ t: (x) => x, now: () => now * 1000, ready: () => ready, find: () => k, may: () => may });
  may = false; Q.act("qv:sec:SRV"); assert.equal(Q.phoneHtml("t"), ""); may = true; Q.act("qv:sec:SRV"); assert.match(Q.phoneHtml("t"), /coming_soon/); Q.act("qv:on:t"); assert.equal(Q.P.asked.size, 0);
  ready = true; Q.act("qv:on:t"); assert.match(Q.phoneHtml("t"), /qv_stay/); assert.equal(Q.counterHtml("t"), ""); k.state = "called"; k.calls = 1; assert.match(Q.counterHtml("t"), /qv_waiting/); assert.match(Q.phoneHtml("t"), /qv_join/); Q.act("qv:join:t"); assert.match(Q.counterHtml("t"), /qv_open/);
  now = 50; Q.act("qv:drop:t"); assert.match(Q.phoneHtml("t"), /qv_dropped/); Q.act("qv:join:t"); k.section = "PAY"; k.state = "waiting"; k.calls = 0; assert.match(Q.phoneHtml("t"), /qv_come_in/); k.state = "served"; assert.equal(Q.phoneHtml("t"), ""); assert.equal(Q.P.rooms.get("t")!.says(60), "over");
});
