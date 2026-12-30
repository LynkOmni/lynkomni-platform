import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveAir } from "../src/airlive.js";
import { LiveGroundHelp } from "../src/groundhelp.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000, H = 3600;
const make = () => { const c = { t: T }, A = new LiveAir([{ id: "owe", role: "owner" }, { id: "pat", role: "pilot" }], () => c.t), craft = A.addCraft({ name: "9XR-AB", kind: "aircraft", by: "owe" }).id!, f = A.plan({ craft, ref: "F-1", pilot: "pat", from: "HRYR", to: "HKNW", leave: T + 2 * H, deadline: T + 4 * H, endurance_s: 5 * H, souls: 2, by: "owe" }).id!, sent: string[] = [], G = new LiveGroundHelp(() => A, (a) => { sent.push(a.state); }); return { c, A, f, G, sent }; };

test("asked once for each company and end, certain only on its answer, and a price or another time waits for a yes", () => {
  const { G, f, sent } = make(), d = { flight: f, end: "from" as const, company: "Handlers", wants: ["fuel" as const] }; assert.equal(G.ask("pat", d).why, "not_allowed"); assert.equal(G.ask("owe", { ...d, wants: [] }).why, "gh_wants"); assert.equal(G.ask("owe", { ...d, company: " " }).why, "gh_company"); const id = G.ask("owe", d).id!; assert.equal(G.asks[0]!.at, T + 2 * H); assert.equal(G.ask("owe", { ...d, company: "handlers" }).why, "gh_twice"); assert.ok(G.ask("owe", { ...d, end: "to" }).ok);
  assert.equal(G.answer(id, { price: { minor: 12.5, currency: "USD" } }).why, "state", "never a part of a cent"); assert.ok(G.answer(id, { at: T + 2 * H + 1800, price: { minor: 12_000, currency: "USD" } }).ok); assert.equal(G.asks[0]!.state, "offered"); assert.equal(G.answer(id, { ok: true }).why, "state"); assert.ok(G.agree("owe", id).ok); assert.equal(G.asks[0]!.state, "confirmed"); assert.equal(sent.length, 2);
});
test("an old yes never stands for a new time, and a cancelled flight says so", () => {
  const { A, G, f } = make(), id = G.ask("owe", { flight: f, end: "from", company: "Handlers", wants: ["fuel"] }).id!; G.answer(id, { ok: true }); assert.equal(G.moved(G.asks[0]!), false); assert.ok(A.retime([{ flight: f, by_s: H }], "owe").ok); assert.equal(G.moved(G.asks[0]!), true, "an hour later"); assert.ok(G.again("owe", id).ok);
  assert.deepEqual([G.asks[0]!.state, G.asks[0]!.at], ["asked", T + 3 * H]); assert.equal(G.again("owe", id).why, "state"); A.cancel(f, "owe"); assert.equal(G.gone(G.asks[0]!), true); assert.equal(G.ask("owe", { flight: f, end: "to", company: "X", wants: ["food"] }).why, "gh_flight"); assert.ok(G.callOff("owe", id).ok);
});
