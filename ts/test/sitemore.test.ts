/** The website against its leader: search, the barcode maker, the picture resizer and the letter that opens in a person's own email. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { barMake, barSvg, type Bar } from "../src/barmake.js";
import { readBar } from "../src/barread.js";
import { staysHere } from "../src/outlink.js";
import { writeAddress } from "../src/site.js";
import { oneSlip, SiteFind } from "../src/sitefind.js";
import { logoColour, logoLetters, logoOnDark } from "../src/logomaker.js";
import { contrastX100 } from "../src/branding.js";
import { policyDoc, policyMissing } from "../src/shoppolicy.js";
import { photoPlan } from "../src/sitephoto.js";

const pixels = (b: Bar): { data: Uint8Array; width: number; height: number } => { const k = 3, w = (b.bars.length + 22) * k, h = 60, data = new Uint8Array(w * h * 4).fill(255); for (let y = 0; y < h; y++) for (let i = 0; i < b.bars.length * k; i++) if (b.bars[Math.floor(i / k)] === "1") data.fill(0, (y * w + 11 * k + i) * 4, (y * w + 11 * k + i) * 4 + 3); return { data, width: w, height: h }; };
test("a product barcode works out its last figure, refuses a wrong one, and our own reader reads it back", () => {
  // 4006381333931: the check figure of 400638133393 is 1 (worked by hand: 3 x (0+6+8+3+3+3) = 69, 4+0+3+1+3+9 = 20, 89, to 90 is 1)
  for (const [typed, full] of [["400638133393", "4006381333931"], ["4006381333931", "4006381333931"], ["9638507", "96385074"], ["03600029145", "036000291452"]] as const) { const b = barMake(typed) as Bar; assert.deepEqual([b.kind, b.text], ["product", full]); assert.equal(readBar(pixels(b)), full.length === 12 ? `0${full}` : full); }
  assert.equal(barMake("4006381333932"), "check"); assert.equal(barMake("96385075"), "check");
});
test("any other text becomes Code 128: 11 steps a sign, 13 for the end, dark first and last", () => {
  const b = barMake("Shelf 12") as Bar; assert.equal(b.kind, "text"); assert.equal(b.bars.length, 11 * (1 + 8 + 1) + 13); assert.ok(b.bars.startsWith("11010010000")); assert.ok(b.bars.endsWith("1100011101011"));
  for (const bad of ["", "   ", "Café", "x".repeat(33)]) assert.equal(barMake(bad), null, bad); assert.ok(!barSvg(barMake('<a "b">') as Bar, "x", (s) => s.replace(/</g, "&lt;").replace(/"/g, "&quot;")).includes("<a "));
});
test("search finds by name, plain word and a slip of the finger, in any script, products first", () => {
  const F = new SiteFind([{ path: "/invoicing", title: "LynkInv: Invoices", about: "Send invoices", weight: 8 }, { path: "/glossary/invoice", title: "Invoice", about: "What a customer owes" }, { path: "/cafe", title: "Café", about: "" }, { path: "/x", title: "نقطة البيع", about: "" }, { path: "/x", title: "Twice", about: "" }]);
  assert.deepEqual(F.find("invoice").items.map((x) => x.path).sort(), ["/glossary/invoice", "/invoicing"]);
  assert.equal(F.find("lynkinv").items[0]!.path, "/invoicing"); assert.equal(F.find("cafe").items[0]!.path, "/cafe"); assert.equal(F.find("البيع").items[0]!.path, "/x"); assert.equal(F.find("twice").items.length, 0);
  const n = F.find("invioce"); assert.equal(n.near, "invoice"); assert.equal(n.items.length, 2); assert.deepEqual(F.find("zzzz"), { items: [], near: "" }); assert.deepEqual(F.find("  "), { items: [], near: "" }); assert.equal(oneSlip("abcd", "abdc"), true); assert.equal(oneSlip("abcd", "badc"), false);
});
test("a picture gets the size of its place, never bigger than it is; a logo stays whole", () => {
  assert.deepEqual(photoPlan(4000, 3000, "product_photo", 0), { w: 2048, h: 2048, sx: 500, sy: 0, sw: 3000, sh: 3000 }); assert.deepEqual(photoPlan(800, 600, "product_photo", 0), { w: 600, h: 600, sx: 100, sy: 0, sw: 600, sh: 600 });
  assert.deepEqual(photoPlan(1024, 512, "logo", 0), { w: 512, h: 256, sx: 0, sy: 0, sw: 1024, sh: 512 }); assert.deepEqual(photoPlan(4000, 3000, "own", 1000), { w: 1000, h: 750, sx: 0, sy: 0, sw: 4000, sh: 3000 }); assert.deepEqual(photoPlan(500, 400, "own", 1000), { w: 500, h: 400, sx: 0, sy: 0, sw: 500, sh: 400 });
});
test("Tell us what you need becomes the person's own email, with only what they filled in", () => {
  const u = new URL(writeAddress("enterprise@lynkomni.com", (k) => k, { org: "Amani & Co", need: "A till\nfor 12 shops" }, "Rwanda")); assert.equal(u.protocol, "mailto:"); assert.equal(u.pathname, "enterprise@lynkomni.com");
  assert.equal(u.searchParams.get("subject"), "LynkOmni: Amani & Co"); assert.equal(u.searchParams.get("body"), "side_organisation: Amani & Co\r\nws_en_need: A till\nfor 12 shops\r\nws_lt_country: Rwanda");
});
test("a picture the page drew is saved and a letter to LynkOmni opens; nothing else slips past the leaving notice", () => {
  assert.equal(staysHere("data:image/svg+xml,%3Csvg", true), true); assert.equal(staysHere("mailto:enterprise@lynkomni.com?subject=x", false), true);
  for (const [h, s] of [["data:image/svg+xml,%3Csvg", false], ["data:text/html,<b>", true], ["mailto:x@example.org", false], ["mailto:x@lynkomni.com.example.org", false], ["javascript:alert(1)", true], ["https://example.org", true]] as const) assert.equal(staysHere(h, s), false, h);
});
test("the shop policy says what was chosen, whole days only, and a faulty item always counts", () => {
  const t = (k: string, v?: Record<string, string | number>): string => k + (v ? `:${v["n"]}` : ""), o = { lang: "en", dir: "ltr" as const, num: String }; assert.deepEqual(policyMissing({}), ["shop", "days", "money", "delivery", "reach"]); assert.deepEqual(policyMissing({ shop: "A", days: "2.5", money: "0", delivery: "366", reach: "x" }), ["days", "money", "delivery"]);
  const v = { shop: "Amani", days: "٠", money: "7", delivery: "3", reach: "078" }; assert.deepEqual(policyDoc(v, t, o)!.sections.map((s) => s.lines), [["ws_po_none", "ws_po_faulty", "ws_po_shop_pays", "ws_po_back:7"], ["ws_po_takes:3"], ["078"]]);
  assert.deepEqual(policyDoc({ ...v, days: "14", payer: "customer" }, t, o)!.sections[0]!.lines!.slice(0, 3), ["ws_po_yes:14", "ws_po_faulty", "ws_po_customer_pays"]); assert.equal(policyDoc({ ...v, shop: " " }, t, o), null);
});
test("a logo's colour is read whole, made lighter for dark pages until it reads, and its letters come from the name in any script", () => {
  assert.deepEqual(logoColour("#0F766E"), [15, 118, 110]); assert.deepEqual(logoColour("0f766e"), [15, 118, 110]); for (const x of ["", "teal", "#12345", "#1234567"]) assert.equal(logoColour(x), null);
  for (const c of [[15, 118, 110], [0, 0, 0], [90, 0, 120]] as [number, number, number][]) assert.ok(contrastX100(logoOnDark(c), [18, 18, 22]) >= 450, String(c)); assert.deepEqual(logoOnDark([255, 255, 255]), [255, 255, 255]);
  assert.deepEqual(["corner shop today", "amani", "متجر الزاوية", "दुकान घर", ""].map(logoLetters), ["CS", "A", "م", "दुघ", ""]);
});
test("the search and the tools never send or keep anything", () => {
  for (const f of ["sitefind", "barmake", "sitephoto", "logomaker", "shoppolicy", "sitetools"]) assert.doesNotMatch(readFileSync(new URL(`../../src/${f}.ts`, import.meta.url), "utf8"), /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|indexedDB|keepValue/, f);
});
