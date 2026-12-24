import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MD_KINDS, MD_STEPS, MyDataPage, mdDue, mdKeepProblem, mdMayDelete, mdStepState, myDataHtml } from "../src/mydata.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/my-data.v1.json", import.meta.url), "utf8")) as { days: { kind: string; days: number | null; expect: string | null }[]; may: { kind: string; one: boolean; expect: boolean }[]; steps: { seen_at: number | null; seen: string[]; value: string[]; now: number; expect: string }[]; due: { at: number; days: number | null; now: number; expect: boolean }[] };
const W = Object.assign({}, ...["fields", "emulators/account-site"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const DAY = 86400, NOW = 1_800_000_000;
function page(): { P: MyDataPage; mem: { id: string; what: string; at: number }[]; msgs: { id: string; what: string; at: number; stays: boolean }[]; html: () => string } {
  const mem = [{ id: "1", what: "Saturdays <b>", at: NOW }], msgs = [{ id: "a", what: "Order sent", at: NOW - 40 * DAY, stays: false }, { id: "s", what: "New sign-in", at: NOW - 40 * DAY, stays: true }, { id: "n", what: "Hello", at: NOW, stays: false }];
  const drop = <T extends { id: string; stays?: boolean }>(l: T[]) => (id: string): boolean => { const i = l.findIndex((x) => x.id === id && !x.stays); if (i < 0) return false; l.splice(i, 1); return true; };
  let cleared = 0;
  const P = new MyDataPage({ memory: { lines: () => mem, drop: drop(mem) }, messages: { lines: () => msgs, drop: drop(msgs) }, assist: { lines: () => [] }, searches: { clear: () => { cleared++; } }, sign_ins: { count: () => 2 }, checks: { count: () => 0 }, orders: {} },
    (s, p) => s === "memory" ? { lines: p.lines("memory").map((l) => l.what), marks: [String(p.memoryOn)] } : s === "kept" ? { lines: [], marks: [`m${p.days("messages")}`] } : { lines: [], marks: [] }, () => NOW);
  return { P, mem, msgs, html: () => { const h = myDataHtml(P, { t, icon: () => "", day: () => "today", prefix: "md:", go: "go:" }); assert.ok(!h.includes("MISSING:"), h.match(/MISSING:\w+/)?.[0]); assert.ok(!h.includes("<b>")); return h; } };
}
test("the device and the reference agree on times, deletions and the checkup's states", () => {
  for (const c of V.days) assert.equal(mdKeepProblem(c.kind, c.days), c.expect); for (const c of V.may) assert.equal(mdMayDelete(c.kind, c.one), c.expect);
  for (const c of V.steps) assert.equal(mdStepState(c.seen_at, c.seen, c.value, c.now), c.expect); for (const c of V.due) assert.equal(mdDue(c.at, c.days, c.now), c.expect);
  assert.equal(MD_KINDS.length, 8); assert.equal(MD_STEPS.length, 6);
});
test("deleting: one line, all after asking once more, an unread safety message stays, and nothing without the internet but this device's searches", () => {
  const { P, mem, msgs, html } = page(); html(); P.act("all:messages", false); assert.equal(P.told?.word, "pd_err_online"); P.act("all:searches", false); assert.equal(P.told?.word, "pd_ok_deleted");
  P.act("all:messages", true); assert.equal(msgs.length, 3); assert.match(html(), /They cannot come back/); P.act("keep", true); P.act("all:messages", true); assert.equal(msgs.length, 3); P.act("all:messages", true);
  assert.deepEqual(msgs.map((m) => m.id), ["s"]); assert.equal(P.told?.word, "pd_ok_some"); P.act("drop:messages:s", true); assert.equal(P.told?.word, "pd_err_unread"); html();
  P.act("open:memory", true); html(); P.act("drop:memory:1", true); assert.equal(mem.length, 0); for (const k of ["sign_ins", "orders", "checks"]) { P.act(`all:${k}`, true); P.act(`all:${k}`, true); } assert.ok(!html().includes("md:all:orders"));
});
test("a chosen time takes what is already older, never an unread safety message", () => {
  const { P, msgs } = page(); assert.equal(P.keepFor("messages", "45", true), false); assert.equal(P.keepFor("messages", "", true), false); assert.equal(P.keepFor("messages", "30", true), true); assert.deepEqual(msgs.map((m) => m.id), ["s", "n"]); assert.equal(P.days("messages"), 30);
});
test("the checkup: a step is quiet once looked at and comes back when something is added", () => {
  const { P, html } = page(); assert.equal(P.left(), 6); assert.match(html(), /Still to look at: 6/); for (const s of MD_STEPS) P.act(`looked:${s.id}`, true); assert.equal(P.left(), 0); assert.match(html(), /All looked at/);
  P.act("memory", true); assert.equal(P.state("memory"), "changed"); P.keepFor("messages", "30", true); assert.equal(P.left(), 2); P.act("looked:made_up", true); assert.equal(P.left(), 2);
});
