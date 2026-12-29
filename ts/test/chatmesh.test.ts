/** LynkChat's answers without internet through LynkMesh. The last test uses LynkMesh's own devices and cloud, and runs wherever they are joined in. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cqGive, cqHear, cqTake, cqWord } from "../src/chatmesh.js";
import type { CqMesh } from "../src/chatmesh.js";
import { OfflineDesk } from "../src/chatreach.js";
import { LiveInbox } from "../src/inboxlive.js";

const at = 29_900_000;
const shop = (): { I: LiveInbox; conv: string } => { const I = new LiveInbox(); I.addAgent({ id: "ana", name: "Ana" }); I.addAgent({ id: "ben", name: "Ben" }); const conv = I.open("chat", "Aline", "kivu", "en", "", at).id!; I.fromCustomer(conv, "Do you have rice? (sample)", at, undefined, "q1"); return { I, conv }; };
type Box = CqMesh & { out: Map<string, string>; said: Map<string, boolean> };
const box = (): Box => { const out = new Map<string, string>(), said = new Map<string, boolean>(); return { out, said, batch: (id, t) => { out.set(id, t); }, state: (id) => (said.has(id) ? (said.get(id) ? "accepted" : "failed") : out.has(id) ? "sent" : null) }; };
const own = (I: LiveInbox, conv: string): string[] => I.of(conv).filter((m) => !m.fromCustomer).map((m) => m.text);

test("two answers go with a nearby device, arrive in any order and twice, and each is in once", () => {
  const { I, conv } = shop(), D = new OfflineDesk(), m = box(); D.write({ ref: "a1", conv, person: "ana", text: "Yes, ten bags (sample)", at: at + 1, seen: "q1" }); D.hear({ ref: "q2", conv, text: "And beans? (sample)", at: at + 2 }); D.write({ ref: "a2", conv, person: "ana", text: "Beans too (sample)", at: at + 3, seen: "q2" });
  assert.equal(cqWord(m, "a1"), "queued"); assert.equal(cqGive(D, m), 2); assert.equal(cqGive(D, m), 0, "given once"); assert.equal(cqWord(m, "a1"), "sent"); assert.equal(D.waiting.length, 2, "still waiting until the cloud says so");
  for (const id of ["chat-a2", "chat-a1", "chat-a2"]) m.said.set(id, cqTake(I, m.out.get(id)!, at + 10)); assert.deepEqual(own(I, conv).sort(), ["Beans too (sample)", "Yes, ten bags (sample)"]); assert.equal(I.of(conv).filter((x) => x.fromCustomer).length, 2, "the question that only this device heard came along, once"); assert.deepEqual(cqHear(D, m), { sent: 2, held: 0 }); assert.equal(D.waiting.length, 0); assert.equal(OfflineDesk.settle(I, [D], at + 20).sent, 0); assert.equal(I.of(conv).length, 4, "back online, nothing comes twice");
});
test("a colleague answered meanwhile: the answer comes back to its writer; a broken packet changes nothing; no card number travels", () => {
  const { I, conv } = shop(), D = new OfflineDesk(), m = box(); D.write({ ref: "a1", conv, person: "ana", text: "Yes, pay with 4111 1111 1111 1111", at: at + 1, seen: "q1" }); I.write(conv, "ben", "public", "Yes, we do (sample)", at + 2, true); cqGive(D, m); assert.ok(!m.out.get("chat-a1")!.includes("4111 1111 1111 1111"));
  m.said.set("chat-a1", cqTake(I, m.out.get("chat-a1")!, at + 5)); assert.deepEqual(cqHear(D, m), { sent: 0, held: 1 }); assert.equal(D.held[0]!.why, "answered_meanwhile"); assert.deepEqual(own(I, conv), ["Yes, we do (sample)"]); for (const bad of ["", "{}", "[]", "null", '{"v":1,"heard":[{"ref":"x"}],"answers":[]}', '{"v":2,"heard":[],"answers":[]}']) assert.equal(cqTake(I, bad, at), false); assert.equal(I.of(conv).length, 2);
});
test("joined with LynkMesh: over another device's phone to the cloud, and the signed answer back", async () => {
  const load = async (f: string): Promise<Record<string, any> | null> => { try { return (await import(new URL(`../src/${f}.js`, import.meta.url).href)) as Record<string, any>; } catch { return null; } }, L = await load("meshlive"), S = await load("meshsample"); if (!L || !S) return;   // LynkMesh is not joined in on this branch yet
  const { I, conv } = shop(); let now = 1_800_000_000; const cloud = new S["SandboxMeshCloud"](() => now), dev = (id: string): any => new L["LiveMesh"]({ id, name: id, business: "shop", place: "p1", ways: ["bluetooth"] }, cloud.pass(id, "shop", "p1", ["sales"]), cloud.keys(id), () => now), till = dev("till"), phone = dev("phone"); cloud.refuse = (x: string) => !cqTake(I, x, at + 5);
  const D = new OfflineDesk(); D.write({ ref: "a1", conv, person: "ana", text: "Yes, ten bags (sample)", at: at + 1, seen: "q1" }); cqGive(D, till); assert.equal(cqWord(till, "a1"), "queued"); L["meMeet"](till, phone, "bluetooth"); assert.equal(cqWord(till, "a1"), "sent"); now += 600; phone.upload("wifi", cloud.take); assert.deepEqual(own(I, conv), ["Yes, ten bags (sample)"]); assert.deepEqual(cqHear(D, till), { sent: 0, held: 0 }, "the till does not know yet"); L["meMeet"](phone, till, "bluetooth"); assert.deepEqual(cqHear(D, till), { sent: 1, held: 0 });
});
