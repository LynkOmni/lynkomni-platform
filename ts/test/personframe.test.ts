import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { payLeaveAsks, payMove, personPlaceOf, readCode } from "../src/personscan.js";
import { focusHeadHtml, oneScanHtml, payHtml, personBarHtml, placeMenuHtml, watchCode, PLACE_START } from "../src/personframe.js";
import { DEVICES } from "../src/interfaces.generated.js";
import { layoutFor } from "../src/interfaces.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/person-app.v1.json", import.meta.url), "utf8")) as { codes: { text: string; expect: unknown }[] };
const look = { t: (k: string, v?: Record<string, string | number>) => `[${k}${v ? " " + Object.values(v).join(" ") : ""}]`, icon: (id: string) => `<i data-ic="${id}"></i>`, lang: "en" };
const of = (p: string) => ({ label: p, icon: "ui-grid" });
const upright = layoutFor(DEVICES, { interface: "phone.touch", width: 390, height: 844 });

test("a code reads the same as the reference in every case", () => {
  for (const c of V.codes) assert.deepEqual(readCode(c.text), c.expect, c.text.slice(0, 80));
});
test("the bar marks the place of the open page and is gone during a payment", () => {
  assert.ok(/data-tab="track" aria-current="page"/.test(personBarHtml(look, { layout: upright, screen: "home", page: "tickets" })));
  assert.equal(personBarHtml(look, { layout: upright, screen: "pay", page: "pay" }), "");
  assert.deepEqual(PLACE_START, { home: "overview", track: "orders", scan: "scan", chats: "messages", me: "me" });
  assert.equal(personPlaceOf("nowhere"), null);
});
test("a place's pages are A to Z after its start page; a place with one page has no menu", () => {
  const ids = [...placeMenuHtml(look, { page: "trips", look: "row", of }).matchAll(/nav:([a-z]+)/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["orders", "collect", "tickets", "transactions", "trips"]);
  assert.equal(placeMenuHtml(look, { page: "scan", look: "row", of }), "");
  assert.ok(!placeMenuHtml(look, { page: "me", look: "list", of }).includes('nav:me"'), "the Me page does not list itself");
});
test("a scan only offers the next step; outside goes through the leaving notice and offline waits", () => {
  const show = (text: string, online = true) => oneScanHtml(look, { text, read: readCode(text), camera: "off", online, samples: [] });
  assert.ok(/data-act="scan:go">/.test(show("https://pay.lynkomni.com/listings/LOLST-2026-1222-0014")));
  assert.ok(/data-act="scan:go" disabled/.test(show("https://pay.lynkomni.com/listings/LOLST-2026-1222-0014", false)));
  const out = show("https://example.com/x");
  assert.ok(out.includes("data-outlink") && !out.includes("scan:go"));
  assert.ok(!show('"><img src=x onerror=1>').includes("<img"), "typed text is never drawn as markup");
});
test("the pay frame: the device sends, only an answer finishes, and leaving asks only before sending", () => {
  assert.equal(payMove("review", "done"), "review");
  assert.equal(payMove("review", "waiting"), "waiting");
  assert.equal(payMove("waiting", "failed"), "failed");
  assert.deepEqual([payLeaveAsks("review"), payLeaveAsks("waiting")], [true, false]);
  const v = { step: "waiting" as const, name: "Shop", handle: "shop.one", what: "Box", amount: "10", ways: [], way: "", online: true };
  assert.ok(!payHtml(look, v).includes("pn_pay_done"));
  assert.ok(focusHeadHtml(look, { chip: "<b>chip</b>", act: "x", cancel: true }).includes("[cancel]"));
});
test("a browser without a code reader says so instead of waiting", () => { assert.equal(watchCode(() => null, () => undefined), null); });
