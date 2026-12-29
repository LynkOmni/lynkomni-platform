/** The signs an owner prints (LynkCCTV and LynkGate; ts/src/sitesign.ts): only what is true at the place, in several languages, on one sheet. */
import test from "node:test";
import assert from "node:assert/strict";
import { SN_LANGS, SignDesk, snFits, snGateLines, snHost, snHours, snPrintHtml, type SnSign } from "../src/sitesign.js";
import { LiveGate } from "../src/gatelive.js";

const packs = { en: { native: "English", dir: "ltr" as const, texts: { sn_rules: "Gate rules", sn_scan_gate: "Scan", sn_free: "First {n} minutes free", sn_lost: "Lost: {x}", sn_pay_out: "Pay first", sn_wait: "Wait", sn_heavy: "Not over {x}", sn_hours: "Open: {x}", sn_private: "Private", sn_price: "Price" } }, ar: { native: "العربية", dir: "rtl" as const, texts: { sn_rules: "قواعد" } }, fr: { native: "Français", dir: "ltr" as const, texts: {} }, de: { native: "Deutsch", dir: "ltr" as const, texts: {} } };
const H = snHost({ t: (k) => k, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), icon: () => "", num: String, lang: () => "fr", packs, zone: () => ({ country: "GB", currency: "GBP" }), local: () => ["en", "xx"], money: (m, c) => `${c} ${(m / 100).toFixed(2)}` });
const sign: SnSign = { id: "rules", title: "sn_rules", picture: "", lines: () => ["One"], page: "shop.lynkomni.com/a/cctv", scan: "sn_scan_gate" }, note = { who: "A <b> & Co", why: "x", contact: "desk" };

test("a gate's sign says only what the gate does", () => {
  const e = H.tongue("en"); assert.deepEqual(snGateLines({ kind: "private" }, e), ["Private", "Wait"]);
  assert.deepEqual(snGateLines({ kind: "parking", parking: { free_s: 900, day_max: 1500 }, max_grams: 3_500_000 }, e), ["First 15 minutes free", "Pay first", "Lost: GBP 15.00", "Not over 3,500 kg", "Wait"]);
  assert.ok(!snGateLines({ kind: "parking", parking: { free_s: 0, day_max: 1500 } }, e).some((l) => l.includes("free")));
  assert.equal(snHours([{ days: [1, 2, 3, 4, 5], from_min: 360, to_min: 1320 }, { days: [0, 6], from_min: 480, to_min: 1200 }], e), "Mon – Fri: 06:00 – 22:00; Sun, Sat: 08:00 – 20:00");
  assert.equal(snHours([{ days: [0, 1, 2, 3, 4, 5, 6], from_min: 0, to_min: 1439 }], e), "00:00 – 23:59");
});
test("languages: the reader's and the place's first, never more than three, never none", () => {
  const d = new SignDesk(H); assert.deepEqual(d.chosen(), ["fr", "en"]); d.input("sn:add", "ar"); d.input("sn:add", "de"); assert.equal(d.chosen().length, SN_LANGS); const no = (): boolean => false;
  for (const l of ["fr", "en", "ar"]) d.act(`sn:off:${l}`, [sign], note, no); assert.deepEqual(d.chosen(), ["ar"]); assert.match(d.sheet([sign], note), /lang="ar" dir="rtl"/);
});
test("what the owner typed is printed as typed and can never become part of the page; one sheet holds eight stickers", () => {
  const p = snPrintHtml(sign, [H.tongue("en")], note, "a4", (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;")); assert.match(p, /A &lt;b> &amp; Co/); assert.match(p, /size: A4/); assert.match(p, /shop\.lynkomni\.com\/a\/cctv/);
  assert.equal(snPrintHtml(sign, [H.tongue("en")], note, "small", (s) => s).split("<main>").length - 1, 8); assert.match(snPrintHtml(sign, [H.tongue("en")], note, "a3", (s) => s), /size: A3/);
  assert.ok(!snPrintHtml({ ...sign, page: null }, [H.tongue("en")], note, "a4", (s) => s).includes("lynkomni.com"));
  assert.equal(snFits([{ title: "Short", lines: [] }], 86, 60, 10, 4, 3), 1); assert.ok(snFits([{ title: "A very long heading ".repeat(5), lines: ["words ".repeat(60)] }], 86, 60, 10, 4, 3) < 1);
});
test("nothing prints before the owner wrote who, why and how to be reached; a guard cannot write it", () => {
  const d = new SignDesk(H), got: string[] = [], save = (n: { who: string }): boolean => { got.push(n.who); return true; }; assert.match(d.html([sign], null), /snWho/); assert.doesNotMatch(d.html([sign], null), /sn:print/);
  d.act("sn:save", [sign], null, save); assert.equal(d.bad, "snWho"); d.input("sn:who", " Ama "); d.input("sn:why", "safety"); d.act("sn:save", [sign], null, save); assert.equal(d.bad, "snAt"); d.input("sn:contact", "desk"); d.act("sn:save", [sign], null, save); assert.deepEqual(got, ["Ama"]);
  const G = new LiveGate([{ id: "m", role: "manager" }, { id: "g", role: "guard" }], "k", () => 1), s = G.addSite({ name: "Yard", kind: "private", currency: "GBP" }, "m").id!, x = { who: "A", why: "b", contact: "c" };
  assert.equal(G.setNotice(s, x, "g").why, "not_allowed"); assert.equal(G.setNotice(s, { ...x, why: " " }, "m").why, "reason_missing"); assert.ok(G.setNotice(s, x, "m").ok); assert.equal(G.notices[s]?.who, "A");
});
