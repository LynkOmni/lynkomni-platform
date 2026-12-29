/** LynkChat's page "Chat figures" (ts/src/cwfigures.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwFigures } from "../src/cwfigures.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("shell"), ...words("office") }, NOON = 20830 * 1440 + 720;   // Tuesday 12 January 2027
const make = () => { const I = new LiveInbox(), v = new CwFigures({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `${n}`, today: "2027-01-12", lang: () => "en", inbox: () => I, now: () => NOON, business: () => "Kivu Fresh Market", currency: () => "USD" }); I.addAgent({ id: "ama", name: "Ama Mensah" }); return { I, v, h: () => v.draw("cht_figures") }; };

test("few customers show no figures, and five show how long they waited, never who answered", () => {
  const { I, v, h } = make(); assert.ok(h().includes(EN["cw_fg_start"]!)); const promise = I.targets.normal.first_reply;
  for (let n = 0; n < 5; n++) { const at = NOON - 1440 - (n === 4 ? 2 * promise : 0), c = I.open("chat", `Guest ${n}`, "", "en", "Shoes", at).id!; I.fromCustomer(c, "Hello", at); if (n < 3) assert.ok(I.write(c, "ama", "public", "Hi", at + 1 + n, true).ok); }
  const page = h(); assert.match(page, />5</); assert.ok(!page.includes(EN["cw_fg_none"]!), "somebody waited too long, and the page never says nobody did"); assert.ok(!page.includes("Ama") && !page.includes("Guest"), "no name of either side");
  v.input("of:cw:f:fgdays", "28"); assert.ok(h().includes("28 days"));
});

test("the sample says that it is one, finds the slow hour and goes away again", () => {
  const { v, h } = make(); v.act("of:cw:fgsample"); const page = h(); assert.ok(page.includes(EN["of_sample_note"]!)); assert.match(page, /<li>Monday, 12:00–13:00: \d+ of \d+ waited too long<\/li>/); assert.ok(page.includes("French") && page.includes("bd-bar")); v.act("of:cw:fgsample"); assert.ok(h().includes(EN["cw_fg_start"]!));
});

test("people needed by the hour wait for four weeks, and follow what one person can handle", () => {
  const { v, I, h } = make(); for (let n = 0; n < 6; n++) I.fromCustomer(I.open("chat", `c${n}`, "", "en", "Rice", NOON - n).id!, "Hello", NOON - n); assert.ok(h().includes(EN["cw_st_wait"]!)); v.act("of:cw:fgsample"); const a = h(); assert.ok(a.includes(EN["cw_st_rule"]!) && a.includes("Monday") && /12:00–13:00: <strong>\d/.test(a), a.slice(-900));
  v.input("of:cw:f:fgan", "2"); const b = h(), sum = (x: string): number => [...x.matchAll(/: <strong>(\d+)<\/strong>/g)].reduce((s, m) => s + Number(m[1]), 0); assert.ok(sum(b) > sum(a), "slower work needs more people");
});
