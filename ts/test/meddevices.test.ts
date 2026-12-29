import test from "node:test";
import assert from "node:assert/strict";
import { MedDevicesView, MedJoinView, MedSandDevices } from "../src/meddevices.js";
import type { MedDevicesHost } from "../src/meddevices.js";

(globalThis as unknown as { document: unknown }).document = { getElementById: () => null };
const settle = async (): Promise<void> => { for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r)); };
const make = (me: string, o: Partial<MedDevicesHost> = {}) => {
  const t = { n: 1000 }, f: Record<string, string> = {}, said: string[] = [];
  const cloud = new MedSandDevices((by) => ({ olu: "owner", cleo: "clinical_lead", nia: "nurse" })[by] ?? null, () => t.n, () => "K7P2M9QRT4", [{ device: "t1", name: "Desk <1>", kind: "staff", code: "d1", since: 1, seen: 2 }, { device: "t2", name: "", kind: "kiosk", code: "d2", since: 1, seen: 3 }], "t1");
  const h: MedDevicesHost = { t: (k) => k, esc: (x) => x.replace(/</g, "&lt;"), moment: (s) => `m${s}`, me: () => me, open: () => true, hidden: () => false, online: () => true, screen: () => null, draw: () => undefined, f: () => f, saved: (x) => { said.push(x); }, hint: () => "Room 2", ...o };
  return { t, f, said, cloud, h, v: new MedDevicesView(h, cloud, "t1") };
};

test("the list says which device this is, and never lets it take itself out", async () => {
  const { v, cloud, said } = make("olu"); v.tick(60_000, true); await settle(); const h = v.html();
  assert.match(h, /Desk &lt;1> · d1/); assert.match(h, /hd_kiosk · d2/); assert.match(h, /hd_this/); assert.ok(!h.includes("hd:sure:t1")); await assert.rejects(cloud.deviceEnd("olu", "t1"), /device_itself/);
  v.act("hd:sure:t2"); assert.match(v.html(), /hd_sure/); assert.equal(cloud.all.length, 2, "nothing happens before the second look"); v.act("hd:back"); assert.ok(!v.html().includes("hd_sure"));
  v.act("hd:sure:t2"); v.act("hd:end:t2"); assert.deepEqual(said, []); await settle(); assert.equal(cloud.all.length, 1); assert.deepEqual(said, ["hc_saved"]);
});
test("a code is shown to who made it, works once and for ten minutes, and is gone at Lock", async () => {
  const { v, f, t, cloud, h } = make("cleo"); v.tick(60_000, true); await settle(); f["hd_name"] = " Room 3 "; v.act("hd:kind:kiosk"); v.act("hd:add"); await settle();
  assert.match(v.html(), /K7P2M 9QRT4/); let joined = 0; const j = new MedJoinView(h, (c) => cloud.join(c), () => { joined++; });
  j.start(); j.act("hd:join"); assert.match(j.html(), /hc_need/); f["hd_code"] = "wrong"; j.act("hd:join"); await settle(); assert.match(j.html(), /hd_unknown/); assert.ok(j.on);
  f["hd_code"] = " k7p2m-9qrt4 "; j.act("hd:join"); await settle(); assert.equal(joined, 1); assert.ok(!j.on); assert.equal(f["hd_code"], undefined);
  assert.deepEqual(cloud.all.at(-1), { device: "new-3", name: "Room 3", kind: "kiosk", code: "d3", since: 1000, seen: 1000 }); await assert.rejects(cloud.join("K7P2M9QRT4"));
  await cloud.deviceInvite("cleo", "staff", ""); t.n += 600; await assert.rejects(cloud.join("K7P2M9QRT4"), /unknown/); v.clear(); assert.ok(!v.html().includes("K7P2M"));
});
test("nobody else sees the list, and without internet nothing changes", async () => {
  const { v, cloud } = make("nia"); v.tick(60_000, true); await settle(); assert.ok(!v.html().includes("d1")); await assert.rejects(cloud.deviceInvite("nia", "staff", ""));
  let on = true; const o = make("olu", { online: () => on }); o.v.tick(60_000, true); await settle(); on = false; o.v.act("hd:end:t2"); await settle(); assert.equal(o.cloud.all.length, 2); assert.match(o.v.html(), /fd_go_online/);
});
