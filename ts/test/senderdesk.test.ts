import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Senders } from "../src/chattrust.js";
import { newSdeView, sdeDoor, senderDeskAct, senderDeskHtml } from "../src/senderdesk.js";

const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...read("shell"), ...read("fields"), ...read("emulators/control-center") };
const L = { t: (k: string, v?: Record<string, string | number>) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(v?.[n] ?? "")); }, esc: (s: string) => s, lang: "en" };
const T = 29_600_000;
const make = (): Senders => { const S = new Senders(); S.add("prize.club", ["a"], T - 3 * 1440); S.add("prize.club2", ["a"], T - 1440); S.add("good.shop", ["b"], T - 90 * 1440); S.all.get("prize.club")!.sent = 400; for (let n = 0; n < 10; n++) S.report("prize.club"); return S; };

test("a held sender shows counts only, and one decision holds for its linked accounts", () => {
  const S = make(), v = newSdeView(), log: unknown[] = []; assert.deepEqual(sdeDoor(S).cases(T).map((x) => x.sender), ["prize.club"]);        // 10 of 400 is 2.5 in a hundred, over 2
  const h = senderDeskHtml(sdeDoor(S), L, v, "sami", T); for (const w of ["@prize.club", "People who reported it: 10.", "Messages sent first: 400.", "Here for 3 days.", "Accounts that belong together: 2.", "New people a day: 50."]) assert.ok(h.includes(w), w);
  assert.equal(senderDeskAct(sdeDoor(S), v, L.t, "sami", false, T, "sde:limit:0", (...x) => log.push(x)), true); assert.equal(v.msg!.level, "error"); assert.equal(S.all.get("prize.club")!.state, "held");
  senderDeskAct(sdeDoor(S), v, L.t, "sami", true, T, "sde:limit:0", (...x) => log.push(x)); assert.equal(S.all.get("prize.club")!.state, "limited"); assert.deepEqual(log, [["sender.decided", { sender: "prize.club", outcome: "limited", second: false }]]);
  assert.ok(senderDeskHtml(sdeDoor(S), L, v, "sami", T).includes(EN["sde_none"]!));
});

test("a second look is never by the person who decided", () => {
  const S = make(), v = newSdeView(), log: unknown[] = [], act = (me: string, a: string): boolean => senderDeskAct(sdeDoor(S), v, L.t, me, true, T, a, (...x) => log.push(x)); act("sami", "sde:limit:0"); S.askAgain("prize.club");
  let h = senderDeskHtml(sdeDoor(S), L, v, "sami", T); assert.ok(h.includes(EN["sde_own"]!) && !h.includes("sde:lift")); act("sami", "sde:lift:0"); assert.equal(S.all.get("prize.club")!.state, "limited"); assert.equal(log.length, 1);
  h = senderDeskHtml(sdeDoor(S), L, v, "eva", T); assert.ok(h.includes(EN["sde_second"]!)); act("eva", "sde:lift:0"); assert.equal(S.all.get("prize.club")!.state, "ok"); assert.equal(act("eva", "lrv:next"), false);
});
