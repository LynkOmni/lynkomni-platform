/** A health device and the cloud (MED, section 121). The cloud here is a small stand-in with the same answers as services/health.py, whose
 *  own tests take in the day this file checks (contract/vectors/health-cloud.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { LiveMed } from "../src/medcare.js";
import type { MedOp } from "../src/medcare.js";
import { LiveMedSync } from "../src/medcloud.js";

const TEAM = [{ id: "rex", role: "reception" }, { id: "nia", role: "nurse" }] as const;
const cloud = () => {
  const log: MedOp[] = [], c = { online: true, dropAnswer: false, calls: 0, most: 500, log, refuse: (_: MedOp): string | null => null,
    async take(l: readonly MedOp[]) { c.calls++; if (!c.online) throw new Error("no internet"); const got: string[] = [], aside: { id: string; why: string }[] = []; for (const o of l) { const w = c.refuse(o); if (w) aside.push({ id: o.id, why: w }); else { if (!log.some((x) => x.id === o.id)) log.push(o); got.push(o.id); } } if (c.dropAnswer) { c.dropAnswer = false; throw new Error("lost on the way back"); } return { got, aside, clock_ahead: false }; },
    async give(after: number) { if (!c.online) throw new Error("no internet"); const entries = log.slice(after, after + c.most); return { entries, at: after + entries.length, more: after + entries.length < log.length }; } }; return c;
};
const pair = () => { const t = { n: 1000 }, C = cloud(), mk = (d: string) => { const M = new LiveMed(d, TEAM, () => t.n++); return { M, S: new LiveMedSync(M, C, () => t.n) }; }; return { t, C, a: mk("d1"), b: mk("d2") }; };
const reg = (M: LiveMed) => { const r = M.register("rex", { ref: "v" }); assert.ok(r.ok); return r.p; };

test("two devices that never meet end with the same record", async () => {
  const { C, a, b } = pair(); C.most = 3; const p = reg(a.M); for (let i = 0; i < 5; i++) assert.ok(a.M.allergy("nia", p, `x${i}`).ok); reg(b.M); assert.equal(a.S.queue().length, 6); assert.equal(a.S.state("d1:1"), "queued");
  assert.equal(await a.S.round(), true); assert.equal(await b.S.round(), true); assert.equal(await a.S.round(), true); assert.deepEqual(a.M.log.all(), b.M.log.all()); assert.equal(C.log.length, 7); assert.equal(a.S.queue().length + b.S.queue().length, 0); assert.equal(a.S.state("d1:1"), "accepted");
  const n = C.calls; await a.S.round(); assert.equal(C.calls, n, "nothing new, nothing is sent");
});
test("an answer that is lost on the way sends again and writes nothing twice; without internet it waits longer each time", async () => {
  const { t, C, a } = pair(); reg(a.M); C.dropAnswer = true; assert.equal(await a.S.round(), false); assert.equal(a.S.state("d1:1"), "queued"); assert.equal(a.S.due(), false); t.n += 5_000; assert.equal(a.S.due(), true); C.online = false; assert.equal(await a.S.round(), false); t.n += 5_000; assert.equal(a.S.due(), false, "ten seconds after the second time"); t.n += 5_000; assert.equal(a.S.due(), true);
  C.online = true; assert.equal(await a.S.round(), true); assert.equal(C.log.length, 1); assert.equal(a.S.due(), true);
});
test("what the cloud sets aside is shown with its reason, does not hold up the rest, and comes back once it is taken in", async () => {
  const { C, a } = pair(), p = reg(a.M); a.M.put("rex", p, "note", { text: "x" }); a.M.arrive("rex", p); C.refuse = (o) => (o.kind === "note" ? "role" : null);
  assert.equal(await a.S.round(), true); assert.deepEqual(a.S.setAside(), [{ id: "d1:2", why: "role" }]); assert.equal(a.S.state("d1:2"), "failed"); assert.equal(a.M.log.size, 3, "it stays on the device"); assert.equal(C.log.length, 2);
  C.log.push(a.M.log.all().find((o) => o.id === "d1:2")!); await a.S.round(); assert.equal(a.S.state("d1:2"), "accepted"); assert.equal(a.S.setAside().length, 0);
});
test("a restart goes on where it was, and two rounds never run at once", async () => {
  const { t, C, a } = pair(); reg(a.M); await a.S.round(); const S = new LiveMedSync(a.M, C, () => t.n, JSON.parse(JSON.stringify(a.S.keep()))); assert.equal(S.queue().length, 0); reg(a.M); const n = C.calls; await Promise.all([S.round(), S.round()]); assert.equal(C.calls, n + 1); assert.equal(C.log.length, 2);
});
test("an entry a colleague's device carried here goes to the cloud too", async () => { const { C, a, b } = pair(); reg(b.M); a.M.join(b.M.log.all()); await a.S.round(); assert.deepEqual(C.log.map((o) => o.id), ["d2:1"]); await b.S.round(); assert.equal(C.log.length, 1); });
test("the day the Python cloud is tested with is the one the engines write today", () => { const tool = ["../tools/health_day.mjs", "tools/health_day.mjs"].find((f) => existsSync(f)); assert.ok(tool); const r = spawnSync(process.execPath, [tool, "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); });
