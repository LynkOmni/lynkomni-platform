import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AskDesk, bannerNow, lockedWords, mayShowPopup, noticeFamily, noticeLevel, pickPopup, presentNotice, stillUseful, usefulUntil } from "../src/notice.js";
import type { AskMemory, Busy, Family, LockMode, Presented, Waiting } from "../src/notice.js";

interface Vec { at: number; waiting: Waiting[]; until: [string, number, number | null][]; show: string[]; pick: { waiting: string[]; screen: string | null; busy: Busy | null; asked: number; out: string | null }[];
  kinds: { kind: string; family: string; level: string; useful_until: number | null; locked: string[]; present: Presented[] }[] }
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/notice.v1.json`, "utf8")) as Vec;

test("every message is shown the same way by both languages", () => {
  assert.ok(V.kinds.length >= 205);
  for (const c of V.kinds) {
    assert.equal(noticeFamily(c.kind), c.family); assert.equal(noticeLevel(c.kind), c.level); assert.equal(usefulUntil(c.kind, V.at), c.useful_until, c.kind);
    (["none", "neutral", "full"] as LockMode[]).forEach((m, i) => assert.equal([lockedWords(c.kind, m), lockedWords(c.kind, m, true), lockedWords(c.kind, m, false, true), lockedWords(c.kind, m, false, false, true)].join("|"), c.locked[i], c.kind));
    const got = [...(["open", "closed", "locked"] as const).map((w) => presentNotice(c.kind, w, { chosen: "full" })), presentNotice(c.kind, "closed", { sharingScreen: true }), presentNotice(c.kind, "locked", { shared: true })];
    assert.deepEqual(got, c.present, c.kind);
  }
  for (const [k, u, out] of V.until) assert.equal(usefulUntil(k, V.at, V.at + u), out, k);
});
test("which pop-up may show, and which one of several, agrees with the Python reference", () => {
  assert.ok(V.show.length > 1000 && V.pick.length > 400);
  for (const row of V.show) {
    const [family, screen, busy, asked, askedThisVisit, said, out] = row.split("|").map((x) => JSON.parse(x) as unknown) as [Family, string | null, Busy | null, boolean, number, number[], string];
    assert.equal(mayShowPopup(family, { screen, busy, asked, askedThisVisit, said, now: V.at }), out, row);
  }
  for (const p of V.pick) assert.equal(pickPopup(V.waiting.filter((w) => p.waiting.includes(w.id)), { screen: p.screen, busy: p.busy, askedThisVisit: p.asked, now: V.at }), p.out, JSON.stringify(p));
});
test("only one line shows inside LynkOmni, danger first, and nothing but danger and security during a payment", () => {
  const lines = [{ nid: "a", kind: "payout_failed", at: 1 }, { nid: "b", kind: "new_sign_in", at: 2 }, { nid: "c", kind: "protection_alert", at: 3 }, { nid: "d", kind: "order_step", at: 0 }];
  assert.equal(bannerNow(lines)?.nid, "c");
  assert.equal(bannerNow(lines.slice(0, 2))?.nid, "b");
  assert.equal(bannerNow(lines.slice(0, 1))?.nid, "a");
  assert.equal(bannerNow(lines.slice(0, 1), { screen: "payment" }), null);
  assert.equal(bannerNow(lines.slice(3)), null);
});
test("a turn that was called an hour ago no longer rings; a real-life alert always does", () => {
  assert.equal(stillUseful("queue_your_turn", 0, 900), true);
  assert.equal(stillUseful("queue_your_turn", 0, 901), false);
  assert.equal(stillUseful("protection_alert", 0, 10 ** 9), true);
});
test("a page asks once a visit, never two at once, and Not now is kept: 14 days, then 60, then never", () => {
  const kept = new Map<string, number[]>(); let now = 1000;
  const memory: AskMemory = { get: (id) => kept.get(id) ?? [], add: (id, at) => { kept.set(id, [...(kept.get(id) ?? []), at]); } };
  const visit = (): AskDesk => new AskDesk(memory, () => now), day = 86400;
  let d = visit();
  assert.equal(d.ask("install_card", { screen: "payment" }), false);
  assert.equal(d.ask("install_card"), true); assert.equal(d.ask("install_card"), true);
  assert.equal(d.ask("privacy_card"), false); d.notNow("install_card");
  assert.equal(d.ask("privacy_card"), false, "one question a visit");
  assert.equal(d.ask("install_card", { opened: true }), true, "the person may always open it");
  now += 13 * day; d = visit(); assert.equal(d.ask("install_card"), false);
  now += day; d = visit(); assert.equal(d.ask("install_card"), true); d.notNow("install_card");
  now += 5000 * day; d = visit(); assert.equal(d.ask("install_card"), false, "twice means only from settings");
  assert.throws(() => d.ask("not_listed"));
});
