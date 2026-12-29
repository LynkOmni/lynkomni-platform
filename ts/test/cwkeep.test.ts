import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwKeep } from "../src/cwkeep.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("office") };
const make = () => {
  let T = Date.UTC(2026, 11, 22, 9, 0) / 60_000; const I = new LiveInbox(), v = new CwKeep({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const a = I.open("chat", "Aline", "", "en", "Shoes", T - 400_000).id!, b = I.open("chat", "Ben", "", "en", "Rice", T).id!; I.fromCustomer(a, "Blue shoes, size 42?", T - 400_000); I.fromCustomer(b, "Is the rice in?", T);
  return { I, v, a, b, wait: (n: number): void => { T += n; }, put: (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap: (x: string): boolean | null => { v.act(`of:cw:${x}`); return v.note ? v.note.ok : null; }, h: () => v.draw("cht_mine") };
};

test("search, a folder and a quick word on the page", () => {
  const { v, a, b, put, tap, h } = make(); assert.equal(tap("seekmine"), false); put("seekword", "blue shoes"); tap("seekmine"); assert.ok(h().includes("Aline") && h().includes("Blue shoes, size 42?")); put("seekword", "dragon"); tap("seekmine"); assert.ok(h().includes(EN["sd_none"]!));
  put("mconv", a); assert.equal(tap(`keep:${a}`), false); put("keepname", "Family"); assert.ok(tap(`keep:${a}`)); assert.ok(h().includes("Folder: Family")); put("mconv", b); assert.ok(!h().includes("Folder: Family"));
  put("qword", "good"); assert.ok(tap(`quick:${b}`)); assert.equal([...v.mineOf.words.values()][0], "good"); assert.ok(h().includes(EN["cw_quick_rule"]!));
});

test("a locked chat gives no name and no words, a hidden one is not there, and other pages keep theirs", () => {
  const { v, a, b, wait, put, tap, h } = make(); put("mconv", a); put("seekword", "shoes"); tap("seekmine"); assert.ok(tap(`lock:${a}`)); let p = h(); assert.ok(!p.includes("Aline") && !p.includes("Blue shoes") && p.includes(EN["cw_locked"]!) && p.includes(EN["of_hidden"]!));
  put("seekword", "shoes"); tap("seekmine"); assert.ok(!h().includes("Blue shoes")); assert.ok(tap(`unlock:${a}`)); assert.ok(h().includes("Aline")); wait(5); assert.ok(!h().includes("Aline"), "it closes by itself");
  tap(`unlock:${a}`); assert.ok(tap(`free:${a}`)); assert.ok(tap(`lock:${a}:hide`)); p = h(); assert.ok(!p.includes("Aline") && !p.includes(`value="${a}"`) && p.includes("Ben") && p.includes(`unlock:${a}`)); tap(`lock:${b}:hide`); p = h(); assert.ok(!p.includes("Ben") && p.includes("of:cw:unlock:")); assert.ok(v.draw("cht_side").includes("Aline"), "the team's own inbox is not the person's lock");
});
