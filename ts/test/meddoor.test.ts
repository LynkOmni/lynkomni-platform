/** The device's side of the door (contract/vectors/health-door.v1.json; services/health_door.py). The whole way, with the real cloud
 *  behind it, is run by tests/test_health_door.py. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { MedDoor, MedMyDoor, medDoorAddress, medDoorKey, medDoorText } from "../src/meddoor.js";
import type { MedDoorWire } from "../src/meddoor.js";

const root = existsSync("contract/vectors") ? "." : "..";
const V = JSON.parse(readFileSync(`${root}/contract/vectors/health-door.v1.json`, "utf8")) as { my: { fields: Record<string, string | number>; text: string }; ask: { what: string; body: string; address: string; ts: number; nonce: string; token: string; text: string }[]; hello: { fields: Record<string, string | number>; text: string }; join: { fields: Record<string, string | number>; text: string } };

test("what the device signs is the same text as in the cloud", async () => {
  for (const x of V.ask) { const a = await medDoorAddress(x.what, x.body); assert.equal(a, x.address); assert.equal(medDoorText({ token_tail: x.token.slice(-8), method: "POST", address: a, ts: x.ts, nonce: x.nonce }), x.text); }
  assert.equal(medDoorText(V.my.fields), V.my.text); assert.equal(medDoorText(V.hello.fields), V.hello.text); assert.equal(medDoorText(V.join.fields), V.join.text);
});

const cloud = (o: { real?: number } = {}) => {
  const c = { hellos: 0, asks: 0, live: "", ended: false, down: false, why: "" };
  const wire: MedDoorWire = async (what, body, proof) => {
    if (c.down) throw new Error("no internet"); const now = o.real ?? 1000;
    if (what === "hello") { c.hellos++; const x = JSON.parse(body) as { ts: number }; if (Math.abs(x.ts - now) > 120) return { status: 403, answer: { why: "proof_too_old", now } }; if (c.ended) return { status: 403, answer: { why: "device", now } }; c.live = `token-${c.hellos}-xxxxxxxx`; return { status: 200, answer: { ok: { token: c.live } } }; }
    c.asks++; if (proof?.token !== c.live) return { status: 401, answer: { why: "session_ended", now } }; if (Math.abs(proof.ts - now) > 120) return { status: 401, answer: { why: "proof_too_old", now } };
    return c.why ? { status: 403, answer: { why: c.why, now } } : { status: 200, answer: { ok: { what } } };
  };
  return { c, wire };
};

test("a session is opened once for many requests, and again by itself when it ended", async () => {
  const { c, wire } = cloud(), d = new MedDoor("hd-1", await medDoorKey(), wire, () => 1_000_000);
  await Promise.all([d.names(), d.give(0), d.rules()]); assert.equal(c.hellos, 1);
  c.live = "restarted"; await d.names(); assert.equal(c.hellos, 2); assert.equal(c.asks, 5);
});
test("a device whose clock is wrong still gets in, on the cloud's time", async () => {
  const { c, wire } = cloud({ real: 90_000 }), d = new MedDoor("hd-1", await medDoorKey(), wire, () => 5_000);
  await d.names(); assert.equal(c.hellos, 2); await d.names(); assert.equal(c.hellos, 2);
});
test("a refusal keeps its word, no internet throws, and a device that was taken out says so once and stops", async () => {
  const { c, wire } = cloud(); let gone = 0; const d = new MedDoor("hd-1", await medDoorKey(), wire, () => 1_000_000, () => { gone++; });
  c.why = "role"; await assert.rejects(d.tasks("x"), /^Error: role$/); c.why = ""; c.down = true; await assert.rejects(d.names()); c.down = false;
  c.ended = true; c.live = "x"; await assert.rejects(d.names(), /^Error: device$/); assert.equal(gone, 1);
});
test("a person's phone shows its own session, and signing out ends it", async () => {
  let out = 0, live = true; const seen: { what: string; body: string }[] = [], key = await medDoorKey();
  const wire: MedDoorWire = async (what, body) => { seen.push({ what, body }); return what === "my" ? (live ? { status: 200, answer: { ok: { token: "token-xxxxxxxx" } } } : { status: 401, answer: { why: "signed_out", now: 1000 } }) : live ? { status: 200, answer: { ok: [] } } : { status: 401, answer: { why: "signed_out", now: 1000 } }; };
  const d = new MedMyDoor(() => "account-session-1", key, wire, () => 1_000_000, () => { out++; });
  assert.deepEqual(await d.mine(), []); const b = JSON.parse(seen[0]!.body) as Record<string, unknown>; assert.deepEqual([b.session, b.key, b.ts], ["account-session-1", key.pub, 1000]);
  live = false; await assert.rejects(d.looks(), /^Error: signed_out$/); assert.equal(out, 1);
});
