import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { marBands, marGuide, marTopic } from "../src/marketaround.js";
import { mavTap, type MavList } from "../src/marketaroundview.js";
import { mkAct, mkHtml, mkStart, type MkLook, type MkWorld } from "../src/marketview.js";

const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).around;
test("topics, price ranges and the guide follow the cloud's rules", () => {
  for (const c of V.topics) assert.deepEqual(marTopic(V.goods, c.id), c.out);
  for (const c of V.bands) assert.deepEqual(marBands(c.prices.map((price: number, i: number) => ({ id: String(i), price }))), c.out);
  for (const c of V.guide) assert.deepEqual(marGuide(V.goods, c.category, c.currency, c.band, c.way), c.out);
});
test("a list made together: add, take off only one's own, mark as got", () => {
  const l: MavList = { id: "g", name: "x", items: ["a"], adds: true, got: [], mine: [] }; mavTap(l, "l_add", "b", 3); assert.deepEqual([l.items, l.mine], [["a", "b"], ["b"]]); mavTap(l, "l_off", "a", 3); assert.deepEqual(l.items, ["a", "b"]);
  mavTap(l, "l_got", "a", 3); assert.deepEqual(l.got, ["a"]); mavTap(l, "l_add", "c", 3); assert.equal(mavTap(l, "l_add", "d", 3), "full"); mavTap(l, "l_off", "b", 3); assert.deepEqual([l.items, l.mine], [["a", "c"], ["c"]]);
  l.adds = false; mavTap(l, "l_add", "e", 9); assert.deepEqual(l.items, ["a", "c"]);
});
test("the owner's switch goes off with the link", () => {
  const w = { listings: V.goods, shops: [], offers: [], currency: "KES", shareBps: 0, online: true } as unknown as MkWorld, s = mkStart(); const o = { t: (k: string) => k, esc: (x: string) => x, icon: () => "", money: String, num: String, lang: "en", btn: { primary: "p", secondary: "s" } } as unknown as MkLook;
  mkAct(s, w, "keep:first~a"); mkAct(s, w, "adds:first"); assert.equal(!!s.lists[0]!.adds, false); s.lists[0]!.share = "https://x"; mkAct(s, w, "adds:first"); assert.equal(s.lists[0]!.adds, true); s.place = { at: "saved", list: "first" }; assert.match(mkHtml(s, w, o), /mko_l_adds_how/);
  mkAct(s, w, "unshare:first"); assert.equal(s.lists[0]!.adds, false);
});
