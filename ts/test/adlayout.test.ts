/** Ready layouts (ADS piece 13): nothing leaves its place in any size, words are never cut, and what does not fit is said. Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AD_LAYOUTS } from "../src/adlayouts.generated.js";
import { adFilmLength, adFitWords, adLayoutIds, adLayoutPlan, adPaint } from "../src/adlayout.js";
import type { LayBox, LayPen } from "../src/adlayout.js";
import { palette } from "../src/branding.js";
import { readVideo } from "../src/videoread.js";

const all = [...AD_LAYOUTS.banners.sizes, AD_LAYOUTS.picture, AD_LAYOUTS.paper.pixels, AD_LAYOUTS.film.pixels] as unknown as [number, number][];
const meet = (a: LayBox | null, b: LayBox | null): boolean => Boolean(a && b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]);
test("in 23 sizes and 5 layouts, both ways round, every part stays inside and none covers another", () => {
  assert.equal(all.length, 23); for (const [w, h] of all) for (const id of adLayoutIds()) for (const rtl of [false, true]) {
    const p = adLayoutPlan(id, w, h, { photo: true, price: true, button: true, logo: true, qr: true, rtl }), name = `${w}x${h} ${id} ${rtl}`;
    for (const b of [p.photo, p.panel, p.words, p.button, p.logo, p.qr]) if (b) assert.ok(b[0] >= 0 && b[1] >= 0 && b[0] + b[2] <= w && b[1] + b[3] <= h && b[2] > 0 && b[3] > 0, `${name} ${String(b)}`);
    for (const b of [p.words, p.button, p.logo, p.qr]) assert.equal(meet(p.photo, b), false, `${name}: words never stand on the photo`); assert.equal(meet(p.words, p.button), false, name); assert.equal(meet(p.words, p.logo), false, name); assert.equal(meet(p.button, p.qr), false, name);
    if (p.badge) assert.ok(p.badge[0] - p.badge[2] >= 0 && p.badge[0] + p.badge[2] <= w && p.badge[1] - p.badge[2] >= 0, name);
  }
});
test("words get the biggest letters that fit, break only between words, and are never cut", () => {
  const m = (s: string, px: number): number => [...s].length * px * 0.5;      // every letter half as wide as it is high
  assert.deepEqual(adFitWords(m, "Fresh bread", 100, 100, 40, 9), { px: 40, lines: ["Fresh", "bread"] });      // 5 letters at 40 are 100 wide
  assert.deepEqual(adFitWords(m, "Fresh bread", 99, 100, 40, 9)!.lines, ["Fresh", "bread"]); assert.equal(adFitWords(m, "Fresh bread", 99, 100, 40, 9)!.px, 37);      // 40, then 40 x 0.94 = 37
  assert.equal(adFitWords(m, "Donaudampfschifffahrt", 60, 100, 40, 9), null); assert.deepEqual(adFitWords(m, "新鲜面包每天早上", 60, 200, 30, 9, "zh")!.lines.join(""), "新鲜面包每天早上");
});
test("what does not fit is named, and words are painted only in colours that can be read", () => {
  const said: [string, string][] = []; const g = { fillStyle: "", font: "", direction: "ltr", textAlign: "left", textBaseline: "alphabetic", measureText: (s: string) => ({ width: [...s].length * Number(/ (\d+)px/.exec(` ${g.font}`)![1]) * 0.55 }), fillText: (s: string) => { said.push([s, String(g.fillStyle)]); }, ...Object.fromEntries(["fillRect", "beginPath", "moveTo", "lineTo", "arc", "arcTo", "closePath", "fill", "save", "restore", "clip", "drawImage"].map((k) => [k, () => undefined])) } as unknown as LayPen & { font: string; fillStyle: string };
  const c = palette("#FFD400")!.light, parts = { head: "Fresh bread", text: "Every morning", price: "1,000 FRw", until: "Until 3 January", tag: "Sale", shop: "Imena", button: "", qr: null, rtl: false };
  assert.deepEqual(adPaint(g, "sale", 1080, 1080, parts, { photo: null, logo: null }, c, "en"), []); assert.equal(said.map(([s]) => s).join(" "), "Imena Sale Fresh bread · 1,000 FRw Every morning Until 3 January"); assert.ok(said.every(([, x]) => x === c.on_fill));
  assert.deepEqual(adPaint(g, "sale", 320, 50, parts, { photo: null, logo: null }, c, "en"), ["until"]);      // a strip of 50 has room for the first words only, and says so
});
test("a recorded video without a length gets one, and the reader then takes it", () => {
  const info = [0x15, 0x49, 0xa9, 0x66, 0x87, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40], track = [0x16, 0x54, 0xae, 0x6b, 0x95, 0xae, 0x93, 0xd7, 0x81, 0x01, 0x83, 0x81, 0x01, 0x86, 0x85, 0x56, 0x5f, 0x56, 0x50, 0x39, 0xe0, 0x84 + 0, 0xb0, 0x81, 0x40, 0xba, 0x81];
  const video = [0xe0, 0x88, 0xb0, 0x82, 0x02, 0xd0, 0xba, 0x82, 0x05, 0x00], entry = [0xd7, 0x81, 0x01, 0x83, 0x81, 0x01, 0x86, 0x85, 0x56, 0x5f, 0x56, 0x50, 0x39, ...video], tr = [0x16, 0x54, 0xae, 0x6b, 0x80 + entry.length + 2, 0xae, 0x80 + entry.length, ...entry]; void track;
  const b = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...info, ...tr, 0x1f, 0x43, 0xb6, 0x75, 0x80]);
  assert.deepEqual(readVideo(b), { refused: "damaged" }); assert.deepEqual(readVideo(adFilmLength(b, 6_000)!), { type: "webm", w: 720, h: 1280, ms: 6_000, codec: "vp9", sound: false }); assert.equal(adFilmLength(new Uint8Array(200), 1), null);
});
