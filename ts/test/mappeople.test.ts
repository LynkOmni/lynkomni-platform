import { test } from "node:test";
import assert from "node:assert/strict";
import { MapPeople } from "../src/mappeople.js";
import type { MpeHost, MpPerson } from "../src/mappeople.js";
import { mcShared } from "../src/mapcloud.js";
import type { McAnswer } from "../src/mapcloud.js";

test("who shows me where they are: how old, until when, off my map and back, and gone when it ends", async () => {
  let t = 1000, kept = 0, fail = false; const shown: number[] = [], all: MpPerson[] = [{ id: "a", name: "Ama", at: [1, 2], t: 940, ends: 2000 }, { id: "b", name: "Ben", at: null, t: 1000, ends: 5000 }];
  const h: MpeHost = { t: (k, v) => (v ? `${k}(${Object.values(v).join()})` : k), esc: (s) => s, now: () => t, long: (s) => `${s}s`, day: (x) => `${x}`, btn: (a, x) => `[${a}|${x}]`, people: () => (fail ? Promise.reject(new Error("x")) : Promise.resolve(all)), show: (p) => { shown.push(p.length); }, again: () => undefined, keep: () => { kept++; } }, P = new MapPeople(h);
  assert.deepEqual(P.pins(), []); await P.look(); assert.deepEqual(P.pins().map((x) => x.name), ["Ama"]); assert.match(P.html(), /Ama[\s\S]*mp_op_seen\(60s\)[\s\S]*mp_op_until\(2000\)[\s\S]*Ben[\s\S]*mp_pe_none_yet/);
  P.act("peoff", "a"); assert.deepEqual([P.pins().length, kept], [0, 1]); assert.match(P.html(), /mp_op_look/); P.act("peoff", "a"); assert.equal(P.pins().length, 1); P.act("peat", "a"); assert.deepEqual(shown, [1, 1]);
  t = 2000; assert.deepEqual(P.pins(), [], "an ended sharing is gone without asking"); assert.doesNotMatch(P.html(), /Ama/); t = 6000; assert.match(P.html(), /mp_pe_nobody/); fail = true; await P.look(); assert.match(P.html(), /mp_op_offline/); assert.equal(P.act("other", ""), false);
});
test("the page asks the cloud's own operations and shows only what comes back", async () => {
  const ops: string[] = [], call = (op: string, a: Record<string, unknown>): Promise<McAnswer> => { ops.push(`${op} ${Object.keys(a).join()}`); return Promise.resolve(op === "list_vote" ? { ok: false } : op === "shows_me" ? { ok: true, people: [{ id: "a" }] } : { ok: true, thing: op === "open_any" ? { kind: "list" } : undefined }); }, S = mcShared(call);
  assert.deepEqual(await S.open("c"), { kind: "list" }); assert.equal((await S.people()).length, 1); assert.equal(await S.ask("c", { op: "vote", item: "1", on: true }), null); assert.deepEqual(await S.ask("c", { op: "note", item: "1", text: "x" }), { kind: "list" }); await S.ask("c", { op: "add", name: "n", at: [1, 1] }); await S.ask("c", { op: "off", id: "i" });
  assert.deepEqual(ops, ["open_any code", "shows_me ", "list_vote code,item,on", "list_note code,item,text", "open_any code", "list_add code,name,at", "open_any code", "list_note_off id", "open_any code"]);
});
