import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addedAt, featureKeys, planCompareHtml, resolveTiers, valueText, whatYouGetHtml, type TierFeatures } from "../src/plans.js";

const words: Record<string, string> = JSON.parse(readFileSync(`${process.cwd()}/../web/plans/strings.en.json`, "utf8"));
const t = (k: string, v: Record<string, string | number> = {}): string => (words[k] ?? k).replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? ""));
const icon = (id: string): string => `<i data-icon="${id}"></i>`;
const LIST: TierFeatures[] = [
  [["devices", 1], ["ads", true], ["support", "help"], ["receipts", ["print", "qr"]]],
  [["devices", 2], ["ads", false], ["receipts", ["print", "qr", "message"]], ["promoted_listing_from_cents", 1000]],
  [["devices", null], ["custom_roles", true]],
];
const TIERS = ["free", "plus", "pro"];

test("a tier has everything before it plus its own changes, in billing's order", () => {
  const all = resolveTiers(LIST);
  assert.equal(all[2]?.get("devices"), null);
  assert.equal(all[2]?.get("support"), "help");
  assert.deepEqual(featureKeys(LIST), ["devices", "ads", "support", "receipts", "promoted_listing_from_cents", "custom_roles"]);
});
test("Free lists what it has; a higher plan only what it adds, and no ads counts as gained", () => {
  assert.deepEqual(addedAt(LIST, 0), ["devices", "support", "receipts"]);
  assert.deepEqual(addedAt(LIST, 1), ["devices", "ads", "receipts", "promoted_listing_from_cents"]);
  assert.deepEqual(addedAt(LIST, 2), ["devices", "custom_roles"]);
});
test("no value means Unlimited for a count but Not included for a kind named in words", () => {
  const list: TierFeatures[] = [[["org_tree", null], ["places", 1]], [["org_tree", "branches"], ["places", null]]];
  const all = resolveTiers(list);
  assert.equal(all[0]?.get("org_tree"), false);
  assert.equal(all[1]?.get("places"), null);
  assert.deepEqual(addedAt(list, 0), ["places"]);
  assert.match(planCompareHtml(list, ["free", "plus"], t, "en", icon, "plus"), /Not included/);
});
test("values read as words, money and the reader's digits", () => {
  assert.equal(valueText("devices", null, t, "en"), "Unlimited");
  assert.equal(valueText("promoted_listing_from_cents", 1000, t, "en"), "$10");
  assert.equal(valueText("receipts", ["print", "qr"], t, "en"), "Print, QR code");
  assert.equal(valueText("devices", 1200, t, "en"), "1,200");
});
test("plan cards and the comparison carry every word, never a raw name", () => {
  const card = whatYouGetHtml(LIST, TIERS, 1, t, "en", icon);
  assert.match(card, /Everything in ws_tier_free, plus/);
  assert.match(card, /No ads/);
  const table = planCompareHtml(LIST, TIERS, t, "en", icon, "pro");
  assert.match(table, /Compare every feature \(6\)/);
  assert.doesNotMatch(table + card, /\bp[flv]_[a-z]/);
});
