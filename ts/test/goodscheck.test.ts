/** LynkMarket's checks for fake goods (ts/src/goodscheck.ts; catalog/goods-checks.v1.json). Every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SafetyDesk } from "../src/safetydesk.js";
import { GoodsCheck, gcSays } from "../src/goodscheck.js";
import type { GcOffer } from "../src/goodscheck.js";
import { readFileSync } from "node:fs";
import { gcAct, gcBrandsHtml, gcInput, gcSignsHtml, newGcView } from "../src/goodscheckview.js";

const T = 29_000_000, DAY = 1440, PEOPLE = { nia: "safety_lead", tom: "safety_lead", omar: "safety_staff", sue: "security_staff", ola: "owner" };
const make = (): GoodsCheck => { let n = 0; return new GoodsCheck(new SafetyDesk(PEOPLE, () => `LORPT-${++n}`, () => "LOLST-")); };
const offer = (id: string, shop: string, x: Partial<GcOffer> = {}): GcOffer => ({ id: `LOLST-${id}`, shop, handle: shop, name: "Leather bag", text: "", category: "fashion", price: 10_000, currency: "RWF", code: "", picture: "", at: T, live: true, lang: "en", ...x });
const amara = (G: GoodsCheck, sellers = ["@Amara.Shop"]): string => { const r = G.addBrand("nia", { name: "Amara", words: ["Amara Paris"], sellers, proof: "LODOC-1", days: 365 }, T); assert.ok(r.ok, r.why); return r.id!; };

test("a word counts only as a whole word, in any script and any capitals", () => {
  assert.ok(gcSays("New AMARA bag", "amara")); assert.ok(!gcSays("Amaranth seeds", "amara")); assert.ok(gcSays("super  copy, cheap", "super copy")); assert.ok(gcSays("حقيبة أمارا جديدة", "أمارا")); assert.ok(!gcSays("anything", " "));
});
test("a brand protects only after a second person approved it, until its day, and its own sellers are never looked at", () => {
  const G = make(), x = offer("1", "s1", { name: "Amara bag" }); assert.equal(G.addBrand("omar", { name: "Amara", words: [], sellers: [], proof: "x", days: 9 }, T).why, "role"); assert.equal(G.addBrand("nia", { name: "Amara", words: [], sellers: [], proof: " ", days: 9 }, T).why, "proof"); assert.equal(G.addBrand("nia", { name: "Amara", words: [], sellers: [], proof: "x", days: 731 }, T).why, "days");
  const id = amara(G); assert.deepEqual(G.run([x], T), []); assert.equal(G.approveBrand("nia", id).why, "same_person"); assert.equal(G.approveBrand("ola", id).why, "role"); assert.ok(G.approveBrand("omar", id).ok); assert.equal(G.addBrand("nia", { name: "amara", words: [], sellers: [], proof: "x", days: 9 }, T).why, "twice");
  assert.deepEqual(G.look(offer("2", "amara.shop", { name: "Amara bag" }), [], T).signs, []); assert.deepEqual(G.look(x, [], T + 365 * DAY).signs, []); assert.equal(G.look(x, [], T + 365 * DAY - 1).brand, "Amara");
  assert.equal(G.run([x], T).length, 1); assert.ok(G.stopBrand("nia", id).ok); assert.deepEqual(G.look(x, [], T).signs, []);
});
test("a price is compared only with at least 5 other shops, and alone never opens a case", () => {
  // five other shops ask 10,000 12,000 14,000 9,000 11,000: the middle is 11,000 and 40 in 100 of it is 4,400
  const G = make(), code = "4006381333931", five = [10_000, 12_000, 14_000, 9_000, 11_000].map((price, i) => offer(`o${i}`, `shop${i}`, { price, code, category: "electronics" })), x = (price: number) => offer("x", "sx", { price, code, category: "electronics" });
  assert.equal(G.look(x(4_399), five, T).middle, 11_000); assert.deepEqual(G.look(x(4_399), five, T).signs, ["far_below"]); assert.deepEqual(G.look(x(4_400), five, T).signs, []); assert.equal(G.look(x(1), five.slice(1), T).middle, null); assert.deepEqual(G.run([x(4_399), ...five], T), []);
  // two offers of one shop count once, with its lower price; another currency never counts
  assert.equal(G.look(x(1), [...five.slice(1), offer("o9", "shop1", { price: 8_000, code })], T).middle, null); assert.equal(G.look(x(1), [...five.slice(1), offer("o8", "s8", { price: 1, code, currency: "KES" })], T).middle, null);
  // with a picture another shop showed first there are two weak signs, and a case
  const y = { ...x(4_399), picture: "p1", at: T + 5 }, all = [y, { ...five[0]!, picture: "p1" }, ...five.slice(1)]; assert.deepEqual(G.look(y, all, T + 5).signs, ["far_below", "same_picture"]); assert.equal(G.run(all, T + 5).length, 1); assert.deepEqual(G.look(all[1]!, all, T + 5).signs, []);
});
test("a case is opened once, hides nothing, and comes back only for a new sign", () => {
  const G = make(), D = G.desk, x = offer("1", "s1", { text: "First copy, best price" }), [id] = G.run([x], T); const c = D.live.find(id!)!;
  assert.equal(c.foundBy, "own_check"); assert.equal(c.reason, "counterfeit"); assert.equal(D.live.held(c.id, T), null); assert.equal(x.live, true); assert.deepEqual(D.notices(), []); assert.equal(D.sorted.length, 1); assert.deepEqual(G.run([x], T + 1), []);
  D.live.take("omar", c.id, T + 2); assert.ok(D.decide("omar", c.id, { decision: "no_action", rule: "counterfeit", facts: "" }, T + 3).ok); assert.equal(c.decided!.decision, "no_action"); assert.deepEqual(G.run([x], T + 4), []);
  G.approveBrand("omar", amara(G)); assert.equal(G.run([{ ...x, name: "Amara bag" }], T + 5).length, 1); assert.equal(D.live.cases.length, 2);
  assert.deepEqual(G.run([offer("2", "s2", { text: "replica", category: "lessons" }), offer("3", "s3", { text: "replica", live: false })], T), []);
});
test("two people remove a copy; what comes back is seen, unless another look gave it back", () => {
  const G = make(), D = G.desk, x = offer("1", "s1", { text: "replica" }), id = G.run([x], T)[0]!; D.live.take("omar", id, T);
  assert.ok(D.decide("omar", id, { decision: "remove", rule: "counterfeit", facts: "The maker says it is a copy" }, T).ok); assert.equal(D.live.find(id)!.decided, null); assert.ok(D.live.second("nia", id, true, T + 1).ok); assert.deepEqual(D.live.find(id)!.decided!.by, ["omar", "nia"]);
  const gone = { ...x, live: false }, again = offer("2", "s1", { at: T + 9 }), other = offer("3", "s1", { name: "Red shoes", at: T + 9 }), all = [gone, again, other];
  assert.deepEqual(G.look(again, all, T + 9).signs, ["back_again", "removed_before"]); assert.deepEqual(G.look(other, all, T + 9).signs, ["removed_before"]); assert.deepEqual(G.look(again, all, T + 1 + 365 * DAY).signs, []); assert.equal(G.run(all, T + 9).length, 1);
  D.live.appeal("s1", id, "I have the receipt", T + 20); assert.equal(D.answer("nia", id, true, "The receipt is real", T + 21).why, "same_person"); assert.ok(D.answer("tom", id, true, "The receipt is real", T + 21).ok); assert.deepEqual(G.look(again, all, T + 22).signs, []);
});
test("on the desk: what the check saw, a brand entered by one person and approved by another", () => {
  const read = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>, EN = Object.assign({}, read("web/fields"), read("web/shell"), read("web/emulators/control-center"));
  const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (_: string, x: string) => String(v[x])); }, L = { t, esc: (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), lang: "en", person: (x: string) => x, when: (m: number) => `m${m}` };
  const G = make(), st = newGcView(), steps: string[] = [], act = (me: string, a: string, online = true): boolean => gcAct(G, st, L, me, online, T, a, (_, w) => steps.push(w));
  assert.equal(gcBrandsHtml(G, L, st, "ola", T), ""); assert.ok(gcBrandsHtml(G, L, st, "nia", T).includes("gcs:add")); assert.ok(!gcBrandsHtml(G, L, st, "omar", T).includes("gcs:add"));
  act("nia", "gcs:add"); act("nia", "gcs:save"); assert.equal(st.msg!.text, EN["gcs_e_name"]); gcInput(st, "gcs:name", "Amara"); act("nia", "gcs:save"); assert.equal(st.msg!.text, EN["gcs_e_proof"]); gcInput(st, "gcs:proof", "LODOC-7"); gcInput(st, "gcs:sellers", "@Amara.shop، second_shop"); act("nia", "gcs:save", false); assert.equal(st.name, "Amara"); act("nia", "gcs:save");
  const b = G.brands[0]!; assert.deepEqual(b.sellers, ["amara.shop", "second_shop"]); assert.equal(b.until, T + 365 * DAY); assert.ok(!gcBrandsHtml(G, L, st, "nia", T).includes("gcs:yes")); assert.ok(gcBrandsHtml(G, L, st, "omar", T).includes("gcs:yes:brand1")); act("omar", "gcs:yes:brand1"); assert.equal(b.yes, "omar"); assert.deepEqual(steps, ["save", "yes"]);
  const id = G.run([offer("1", "s1", { name: "Amara bag" })], T)[0]!, h = gcSignsHtml(G, L, id); assert.ok(h.includes("It uses the name Amara, and this shop")); assert.ok(h.includes(EN["gcs_note"]!)); assert.equal(gcSignsHtml(G, L, "case99"), "");
});
