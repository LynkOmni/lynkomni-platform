import test from "node:test";
import assert from "node:assert/strict";
import { LiveGate } from "../src/gatelive.js";
import { LiveGateGuard } from "../src/gateguardlive.js";
import { LiveGateAsks } from "../src/gatehomelive.js";

const MON = Date.UTC(2026, 0, 5, 8) / 1000, D = 86_400;
function place() { let t = MON; const g = new LiveGate([{ id: "o", role: "owner" }, { id: "x", role: "guard" }, { id: "ama", role: "resident" }], "key", () => t), site = g.addSite({ name: "Palm Court", kind: "private", currency: "KES" }, "o").id!, lane = g.addLane({ site, name: "1", dir: "in", types: ["plate", "qr", "manual"] }, "o").id!; g.addAccount({ name: "Amá Mensah", kind: "allowed", site, plates: ["LK 1 A"] }, "o"); return { g, site, lane, u: new LiveGateGuard(g), k: new LiveGateAsks(g), at: (n: number) => { t = n; } }; }
test("finding: by part of a name or the whole plate, never everybody", () => { const { u, site, g, lane } = place(); assert.equal(u.find(site, "").length, 0); assert.equal(u.find(site, "a").length, 0); assert.equal(u.find(site, "ama").length, 1); assert.equal(u.find(site, "lk1a")[0]!.inside, false); assert.equal(u.find(site, "1A").length, 0); g.arrive(lane, { plate: "LK 1 A" }); g.through(g.open(lane).id!, 1); assert.equal(u.find(site, "LK 1 A")[0]!.inside, true); });
test("a visitor nobody expected: asked first, or let in with the guard's own reason", () => {
  const { g, u, k, site, lane } = place(); assert.equal(k.ask(site, "Yaw", "nobody", "x").why, "no_person"); const a = k.ask(site, "Yaw", "ama", "x").id!; assert.equal(k.answer(a, true, "o").why, "not_yours"); assert.ok(k.answer(a, true, "ama").ok); const p = k.asks[0]!.pass!; const r = g.arrive(lane, { qr: g.passQr(p)! }); assert.ok("answer" in r && r.answer === "open"); g.turnBack(lane, "x");
  assert.equal(u.write(site, { name: "Efua", why: "" }, "x").why, "reason_missing"); assert.equal(u.write(site, { name: "Efua", why: "Plumber for a burst pipe" }, "ama").why, "not_allowed"); assert.ok(u.write(site, { name: "Efua", why: "Plumber for a burst pipe", plate: "LK 9 P" }, "x").ok); const q = g.arrive(lane, { plate: "LK 9 P" }); assert.ok("answer" in q && q.how === "pass");
});
test("what happened, and pictures only managers open and that go by themselves", () => {
  const { g, u, site, lane, at } = place(); assert.equal(u.happened(site, { kind: "damage", text: " ", pics: [] }, "x").why, "text_missing"); assert.equal(u.happened(site, { kind: "damage", text: "Hit", pics: ["1", "2", "3", "4", "5"] }, "x").why, "too_many"); assert.ok(u.happened(site, { kind: "damage", text: "The barrier was hit", pics: ["a"] }, "x").ok);
  g.arrive(lane, { plate: "LK 1 A" }); const o = g.open(lane).id!; assert.equal(u.picture("gv999", "b", "x").why, "no_passage"); assert.ok(u.picture(o, "b", "x").ok); assert.equal(u.seen(site, "x").pics[0]!.src, ""); assert.equal(u.seen(site, "o").pics[0]!.src, "b"); at(MON + 30 * D); assert.equal(u.seen(site, "o").pics.length, 0); assert.equal(u.seen(site, "o").notes.length, 1); at(MON + 180 * D); assert.equal(u.seen(site, "o").notes.length, 0);
});
