import { swPage } from "../src/showlive.js";
import { swFilm } from "../src/showlive.js";
/** Somebody on stage, followed by name, on the page (ts/src/fancloud.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { FanCloud, fnList, fnStage, PracticeFans } from "../src/fancloud.js";
import { swActs } from "../src/showlive.js";

test("following a name: the button turns, what is on sale is listed, and only this page's events open", async () => {
  const P = new PracticeFans(() => [{ with: ["Mara Lind"], what: "Day", by: "Hall", at: 20, id: "h:v2", in: "show" }, { with: ["Mara Lind", "Pete"], what: "Night", by: "Club", at: 10, id: "c/s1", in: "listing" }]); let drawn = 0; const F = new FanCloud(async (op, a) => P.answer(op, a), () => void drawn++), look = { t: (k: string, v?: Record<string, string>) => `${k}${v ? `(${v["name"]})` : ""}`, e: (s: string) => s, when: (t: number) => String(t), btn: (a: string, w: string) => `[${a}|${w}]`, open: (x: { in: string; id: string }) => (x.in === "show" ? `mp:one:${x.id}` : "") };
  assert.ok(fnStage(F, ["Mara Lind"], look).includes("[fan:1:Mara Lind|")); assert.equal(fnList(F, look), ""); await F.set("mara lind", true); assert.ok(drawn > 0); assert.ok(fnStage(F, ["Mara Lind"], look).includes("[fan:0:Mara Lind|")); const l = fnList(F, look); assert.ok(l.indexOf("Night") < l.indexOf("Day")); assert.equal(l.split("data-act=\"mp:one:").length - 1, 1); await F.set("Mara Lind", false); assert.equal(fnList(F, look), ""); assert.equal(fnStage(F, [], look), "");
  assert.deepEqual(swActs([" A  b ", "A b", "", "C"]), ["A b", "C"]);
});

test("LynkBooking: a film's address is a safe web address, nothing else", () => {
  for (const [ok, u] of [[true, "https://films.example/night"], [false, "http://films.example/x"], [false, "javascript:alert(1)"], [false, "https://nodot"], [false, "https://a b.example"]] as const) assert.equal(swFilm(u), ok, u);
});

test("LynkBooking: what customers read about an event is checked, and what is empty is left out", () => {
  assert.deepEqual(swPage("event", { cat: "concert", about: " Songs ", area: "", doors: 60, from_age: 0, facts: ["parking", "indoor"], film: "", with: ["Mara  Lind", ""] }), { with: ["Mara Lind"], cat: "concert", about: "Songs", doors: 60, facts: ["indoor", "parking"] });
  assert.deepEqual([swPage("event", { cat: "action" }), swPage("cinema", { doors: 241 }), swPage("event", { facts: ["three_d"] }), swPage("event", { film: "http://x.example" })], ["cat", "number", "facts", "link"]);
});
