import { plAlike, plApart, plLook } from "../src/picturelook.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkHelpRead, mkItemId, mkItemPart, mkProductCode, mkSpreadBack, mkHelpSuggest, mkHelpSay, mkHelpValue, mkHelpReport, mkShopNext, mkCoach, mkCoachWords, mkPerHundred, mkChange, mkFewer, mkAlertDue, mkBasketWays, mkBuyAgain, mkCompare, mkCounts, mkDeliveryChoices, mkFind, mkMayMove, mkMayRepeat, mkMayReturn, mkMayReview, mkMostBack, mkOpenCategories, mkOwedBack, mkOwnFee, mkProblemKinds, mkPublicPage, mkRegularDay, mkRegularMost, mkRegularPrice, mkReviewProblem, mkShownState, mkTotals, mkWords } from "../src/market.js";
import type { MkListing } from "../src/market.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8"));
const G = V.goods as MkListing[], pick = (ids: string[]): MkListing[] => ids.map((i) => G.find((x) => x.id === i)!);
const same = (name: string, rows: { out: unknown }[], run: (c: any) => unknown): void => { assert.ok(rows.length > 1, name); rows.forEach((c, i) => assert.deepEqual(run(c), c.out, `${name} ${i}`)); };

test("LynkMarket finds, filters and orders like the Python rules", () => {
  same("words", V.words, (c) => mkWords(c.in)); same("find", V.find, (c) => mkFind(G, c.q, c.filters, c.sort, V.labels)); same("public", V.public, (c) => mkPublicPage(c.n));
  assert.deepEqual(mkOpenCategories(), V.open.all); for (const g of Object.keys(V.open.groups)) assert.deepEqual(mkOpenCategories(g), V.open.groups[g]);
  assert.deepEqual(mkCounts(G), V.counts);
});
test("LynkMarket compares, receives, charges and tells like the Python rules", () => {
  same("compare", V.compare, (c) => mkCompare(pick(c.ids))); same("basket", V.basket, (c) => mkBasketWays(pick(c.ids))); same("own_fee", V.own_fee, (c) => mkOwnFee(c.rule, c.goods, c.metres, c.area));
  same("choices", V.choices, (c) => mkDeliveryChoices(c.shop, c.goods, c.metres, null, c.offers, c.share_bps)); same("totals", V.totals, (c) => mkTotals(c.lines, c.way, c.choice));
  same("alerts", V.alerts, (c) => mkAlertDue(c.alert, c.listing, c.now)); same("again", V.again, (c) => mkBuyAgain(c.line, c.listing));
});
test("LynkMarket's orders move, end and pay back like the Python rules", () => {
  same("moves", V.moves, (c) => mkMayMove(c.step, c.to, c.who)); V.ends.forEach((c: any) => assert.deepEqual([mkOwedBack(67000, c.step), mkShownState(c.step)], [c.owed_back, c.shown]));
});
test("problems, returns and reviews follow the Python rules", () => {
  same("kinds", V.problem_kinds, (c) => mkProblemKinds(c.step, c.since, c.now)); same("back", V.most_back, (c) => mkMostBack(c.lines, c.delivery, c.already, c.picked)); same("return", V.may_return, (c) => mkMayReturn(c.rule, c.category, c.received, c.now));
  same("review", V.review, (c) => mkReviewProblem(c.stars, c.text)); same("may", V.may_review, (c) => mkMayReview(c.step, c.received, c.now));
});
test("what the shop may do next and its figures follow the Python rules", () => {
  same("next", V.shop_next, (c) => mkShopNext(c.step, c.way)); same("coach", V.coach, (c) => mkCoach(c.facts)); same("coach words", V.coach_words, (c) => mkCoachWords(c.looked, c.names)); same("hundred", V.per_hundred, (c) => mkPerHundred(c.part, c.whole)); same("change", V.change, (c) => mkChange(c.now, c.before)); same("fewer", V.fewer, (c) => mkFewer(c.n));
});
test("regular orders fall on the same days and prices as the Python rules", () => {
  same("day", V.regular_day, (c) => mkRegularDay(c.first, c.every, c.n)); same("price", V.regular_price, (c) => mkRegularPrice(c.price, c.off)); same("most", V.regular_most, (c) => mkRegularMost(c.total, c.pct)); same("repeat", V.may_repeat, (c) => mkMayRepeat(c.items));
});
test("LynkAssist reads a request, suggests, answers and fills in as the Python rules do", () => {
  same("read", V.help.map((c: any) => ({ ...c, out: c.read })), (c) => mkHelpRead(c.text, G, V.labels, V.help_ways, c.decimals));
  same("part", V.item_parts.map((c: any) => ({ ...c, out: c.part })), (c) => mkItemPart(c)); same("id", V.item_ids, (c) => mkItemId(c.part));
  same("given", V.most_back_given, (c) => mkMostBack(c.lines, c.delivery, c.already, c.picked, c.given)); same("spread", V.spread_back, (c) => mkSpreadBack(c.lines, c.picked, c.amount, c.given));
  same("codes", V.codes, (c) => mkProductCode(c.text)); same("find_code", V.find_code, (c) => mkFind(c.goods, c.query));
  const pic = (p: any) => ({ width: p.w, height: p.h, data: Uint8Array.from({ length: p.w * p.h * 4 }, (_, i) => (i % 4 === 3 ? 255 : parseInt(p.rgb.slice((Math.floor(i / 4) * 3 + (i % 4)) * 2, (Math.floor(i / 4) * 3 + (i % 4)) * 2 + 2), 16))) });
  same("looks", V.looks, (c) => plLook(pic(c.picture))); same("apart", V.apart, (c) => plApart(c.a, c.b)); same("alike", V.alike, (c) => plAlike(c.mine, c.sold, (x) => x.live));
  same("help_local", V.help_local, (c) => mkHelpRead(c.text, [{ ...G[0]!, name: c.name }], {}, {}, 2));
  for (const cur of ["KES", "USD"]) same("suggest", V.help.map((c: any) => ({ ...c, out: c.out[cur] })), (c) => mkHelpSuggest(G, c.read, cur, V.labels));
  same("say", V.help_say, (c) => mkHelpSay(c.q, c.text)); same("value", V.help_value, (c) => mkHelpValue(pick([c.id])[0]!, G));
  same("report", V.help_report.cases, (c) => mkHelpReport(c.text, V.help_report.lines, Object.keys(V.help_report.labels), V.help_report.labels));
});
