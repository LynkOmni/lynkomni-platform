import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KD_FLOWS, KD_REASONS, LiveChecks, kdLevel, type KdSeat } from "../src/checklive.js";
import { KdView } from "../src/checkview.js";
import { CHECKS_REG } from "../src/checks.generated.js";

const seats: KdSeat[] = [{ id: "o", name: "O", role: "owner" }, { id: "m", name: "M", role: "manager" }, { id: "r", name: "R", role: "reviewer" }, { id: "q", name: "Q", role: "reviewer" }, { id: "s", name: "S", role: "staff" }];
const mk = () => { let at = 1000; const X = new LiveChecks(seats, () => at); return { X, later: (h: number) => { at += h * 3600; } }; };
const go = (X: LiveChecks, flow: string, ans: Record<string, "passed" | "failed" | "unclear">, who = "s"): string => { const r = X.ask(who, "Ana", "ana", "Job", flow); assert.ok(r.ok); X.agreed(r.id!); for (const [k, v] of Object.entries(ans)) X.answered(r.id!, k, v); return r.id!; };

test("nothing is answered before the person agreed, and asking needs who and why", () => {
  const { X } = mk(), r = X.ask("s", "Ana", "ana", "Job", "new_tenant"); assert.ok(r.ok); X.answered(r.id!, "identity", "passed"); assert.equal(X.get(r.id!).steps[0]!.result, "waiting");
  assert.deepEqual(X.ask("s", " ", "a", "Job", "new_staff"), { ok: false, why: "kd_err_missing" }); assert.deepEqual(X.ask("r", "Ana", "a", "Job", "new_staff"), { ok: false, why: "kd_err_role" });
});
test("a doubtful case is decided once, by someone who did not ask for it", () => {
  const { X } = mk(), id = go(X, "new_tenant", { identity: "unclear", address: "passed", reference: "passed" }, "m"); assert.equal(X.get(id).state, "review");
  assert.deepEqual(X.decide("m", id, true, "matches"), { ok: false, why: "kd_err_own" }); assert.deepEqual(X.decide("s", id, true, "matches"), { ok: false, why: "kd_err_role" }); assert.deepEqual(X.decide("r", id, true, "because"), { ok: false, why: "kd_err_missing" });
  assert.deepEqual(X.decide("r", id, true, "matches"), { ok: true, id, word: "kd_decided" }); assert.equal(X.get(id).state, "passed"); assert.equal(X.decide("q", id, false, "other").ok, false);
});
test("a sensitive step never fails a person by itself and needs two who say the same", () => {
  const { X } = mk(), id = go(X, "school_staff", { identity: "passed", qualification: "passed", child_clearance: "failed" }); assert.equal(X.get(id).state, "review"); assert.equal(X.people(X.get(id)), 2);
  assert.equal((X.decide("r", id, true, "explained") as { word: string }).word, "kd_one_more"); assert.equal(X.decide("r", id, true, "explained").ok, false); assert.equal((X.decide("q", id, false, "does_not_match") as { word: string }).word, "kd_one_more"); X.decide("m", id, true, "explained"); assert.equal(X.get(id).state, "passed");
  X.dispute(id, "Wrong day"); assert.equal(X.people(X.get(id)), 2); assert.equal(X.cannot("r", X.get(id)), "kd_err_own"); assert.equal(X.cannot("o", X.get(id)), null);
});
test("waiting moves a case up and never decides it, and looks are written down", () => {
  const { X, later } = mk(), id = go(X, "event_entry", { identity: "unclear" }); later(23); assert.equal(X.overdue().length, 0); later(1); assert.equal(X.with(X.overdue()[0]!), "manager"); for (let i = 0; i < 4; i++) { later(24); X.overdue(); } assert.equal(X.with(X.get(id)), "owner"); assert.equal(X.get(id).state, "review");
  assert.equal(X.see("s", id), false); assert.equal(X.see("r", id), true); assert.deepEqual(X.looks.map((l) => l.seen), [false, true]); assert.deepEqual([kdLevel([]), kdLevel(["many_tries"]), kdLevel(["many_tries", "shared_face"])], ["low", "medium", "high"]); assert.equal(X.figures().review, 1);
});
test("every word the desk can show exists, and names are escaped", () => {
  const w = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")) as Record<string, string>, words = { ...w("fields"), ...w("office"), ...w("check") }, missing = new Set<string>();
  const t = (k: string): string => { if (!(k in words)) missing.add(k); return words[k] ?? k; };
  for (const x of [...KD_FLOWS.map((k) => `kd_fl_${k}`), ...KD_REASONS.map((r) => `kd_r_${r}`), ...CHECKS_REG.cases.signs.map((s) => `kd_sg_${s}`), ...CHECKS_REG.cases.levels.slice(1).map((l) => `kd_lv_${l}`), ...CHECKS_REG.cases.steps.map((s) => `mc_s_${s.id}`)]) t(x);
  const V = new KdView({ t, icon: () => "", now: () => 1000, day: String, online: () => true, lang: () => "en", redraw: () => undefined }); V.draw("ck_desk"); V.act("of:kd:sample"); for (const c of V.X.desk()) { V.act(`of:kd:open:${c.id}`); V.draw("ck_desk"); } V.act("of:kd:yes:k1"); V.draw("ck_desk"); V.input("of:kd:who", "amina"); V.act("of:kd:open:k2"); V.draw("ck_desk");
  V.input("of:kd:f:person", "<b>"); V.input("of:kd:f:reason", "x"); V.act("of:kd:ask"); assert.ok(!V.draw("ck_all").includes("<b>")); assert.deepEqual([...missing], []);
});
