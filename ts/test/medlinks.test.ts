import test from "node:test";
import assert from "node:assert/strict";
import { MedLinksView, MedSandLinks } from "../src/medlinks.js";
import type { MedLinksHost } from "../src/medlinks.js";

const ROLE: Record<string, string> = { olu: "owner", cleo: "clinical_lead", rosa: "reception", paul: "pharmacist", leo: "laboratory" };
const cloud = (): MedSandLinks => new MedSandLinks((by) => ROLE[by] ?? null, [
  { kind: "staff", theirs: "s1", name: "Nia <K>", seen: 1, n: 1, starts: null }, { kind: "item", theirs: "i1", name: "Soap", seen: 2, n: 3, starts: null }, { kind: "customer", theirs: "c:1", name: null, seen: 3, n: 2, starts: 99 }]);
const settle = (): Promise<void> => new Promise((r) => setTimeout(r));
const view = (d: MedSandLinks, me: string, o: Partial<MedLinksHost> = {}): { v: MedLinksView; f: Record<string, string>; said: string[] } => {
  const f: Record<string, string> = {}, said: string[] = [];
  const h: MedLinksHost = { t: (k, x) => `${k}${x ? JSON.stringify(x) : ""}`, esc: (x) => x.replace(/</g, "&lt;"), num: String, date: (s) => `d${s}`, moment: (s) => `m${s}`, me: () => me, open: () => true, hidden: () => false, online: () => true, screen: () => null, draw: () => undefined,
    ours: (k) => (k === "customer" ? [{ id: "P1", label: "Alma" }] : [{ id: "x", label: "X" }]), f: () => f, saved: (x) => { said.push(x); }, ...o };
  return { v: new MedLinksView(h, d), f, said };
};
(globalThis as unknown as { document: unknown }).document = { getElementById: () => null };

test("each role sees its own part, and only the owner has switches", async () => {
  for (const [me, n, sw] of [["olu", 3, 3], ["cleo", 3, 0], ["rosa", 1, 0], ["paul", 1, 0]] as const) {
    const { v } = view(cloud(), me); v.tick(60_000, true); await settle(); const h = v.html();
    assert.equal(v.tab(), `hl_tab · ${n}`, me); assert.equal((h.match(/role="switch"/g) ?? []).length, sw, me); assert.ok(!h.includes("<K>"));
  }
  const { v } = view(cloud(), "leo"); v.tick(60_000, true); await settle(); assert.equal(v.tab(), "hl_tab"); assert.ok(!v.html().includes("Soap"));
});

test("nothing is matched before somebody chose, and a match counts only when the cloud has it", async () => {
  const d = cloud(), { v, f, said } = view(d, "rosa"); v.tick(60_000, true); await settle();
  v.act("hl:pair:customer:c:1"); await settle(); assert.match(v.html(), /hc_need/); assert.equal(d.done.length, 0);
  f["hl_v_c:1"] = "somebody else"; v.act("hl:pair:customer:c:1"); await settle(); assert.equal(d.done.length, 0, "only one of our own people");
  f["hl_v_c:1"] = "P1"; v.act("hl:pair:customer:c:1"); assert.deepEqual(said, []); await settle(); await settle();
  assert.deepEqual(d.done, [{ kind: "customer", theirs: "c:1", name: null, ours: "P1" }]); assert.deepEqual(said, ["hc_saved"]); assert.match(v.html(), /Alma/); assert.equal(v.tab(), "hl_tab"); assert.equal(f["hl_v_c:1"], undefined);
  v.act("hl:undo:customer:c:1"); await settle(); await settle(); assert.deepEqual(d.done, []);
});

test("a customer is never 'not ours', the internet is needed, and Lock forgets the page", async () => {
  const d = cloud(); await assert.rejects(d.notOurs("olu", "customer", "c:1")); await assert.rejects(d.switch("cleo", "hr-health", false));
  let on = true; const { v, f } = view(d, "olu", { online: () => on }); v.tick(60_000, true); await settle();
  v.act("hl:sw:hr-health:0"); await settle(); await settle(); assert.equal(d.on["hr-health"], false); assert.match(v.html(), /aria-checked="false"[^>]*data-act="hl:sw:hr-health:1"/);
  on = false; v.act("hl:sw:hr-health:1"); await settle(); assert.equal(d.on["hr-health"], false); assert.match(v.html(), /fd_go_online/);
  f["hl_v_s1"] = "x"; v.clear(); assert.ok(!v.html().includes("Soap")); assert.deepEqual(f, {});
});
