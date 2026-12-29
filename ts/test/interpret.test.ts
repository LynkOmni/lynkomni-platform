// The counter interpreter (catalog/interpreter.v1.json): each side in its own language, nothing kept, money never changed by a translation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Interpreter, ipMinor, type IpHost } from "../src/interpret.js";
import { INTERPRETER } from "../src/interpret.generated.js";

const ROOT = new URL("../../../web/shell/", import.meta.url), read = (p: string): Record<string, string> => { const x = JSON.parse(readFileSync(new URL(p, ROOT), "utf8")); return x.texts ?? x; };
const EN = read("strings.en.json"), FR = read("i18n/fr.json"), JA = read("i18n/ja.json");
function make(over: Partial<IpHost> = {}) {
  const asked: string[][] = [], x = { at: 0, online: true, asked }, packs: Record<string, Record<string, string>> = { en: EN, fr: FR, ja: JA };
  const I: Interpreter = new Interpreter({ t: (l = "en") => (k, v = {}) => (packs[l]![k] ?? k).replace(/\{(\w+)\}/g, (_, n: string) => String(v[n] ?? "")), esc: (s) => s.replace(/</g, "&lt;"), icon: () => "", lang: () => "en", languages: () => ["en", "fr", "ja"].map((code) => ({ code, native: code, dir: "ltr" })),
    online: () => x.online, now: () => x.at, redraw: () => undefined, money: (n, l) => `${l}:${n}`, decimals: () => 2, translate: (...a) => { asked.push(a); }, voice: { speak: () => true, stop: () => undefined }, ...over });
  return { I, x };
}

test("a question is read in the customer's language and the answer in the staff member's", () => {
  const { I } = make(); assert.ok(I.html().includes("ip:lang:fr")); assert.ok(!I.html().includes("ip:lang:en"), "their own language is not offered");
  I.act("ip:lang:fr"); I.act("ip:say:bag"); assert.ok(I.staffHtml().includes(EN["ip_waiting"]!)); assert.ok(I.customerHtml().includes(FR["ip_s_bag"]!)); assert.ok(!I.customerHtml().includes(EN["ip_s_bag"]!));
  I.act("ip:answer:maybe"); assert.equal(I.turns.length, 1, "only the answers offered"); I.act("ip:answer:yes"); assert.equal(I.text(I.turns.at(-1)!, "en"), EN["ln_yes"]); assert.equal(I.waiting(), null);
  I.act("ip:answer:no"); assert.equal(I.turns.length, 2, "one answer to one question"); I.act("ip:tell:price"); assert.ok(I.staffHtml().includes(EN["ip_c_price"]!));
  I.act("ip:say:how_many"); I.act("ip:answer:number"); assert.equal(I.note, "ip_why_number"); I.input("count", "٣"); I.act("ip:answer:number"); assert.equal(I.turns.at(-1)!.answer, "٣");
});
test("an amount is whole minor units, shown each language's own way, never guessed", () => {
  // 12.50 with two decimals is 1,250; three decimals typed are refused, not rounded; a comma and other digits read the same.
  assert.deepEqual([ipMinor("12.50", 2), ipMinor("12,5", 2), ipMinor("١٢٫٥", 2), ipMinor("12.505", 2), ipMinor("12.5", 0), ipMinor("1 200", 0), ipMinor("x", 2), ipMinor("", 2)], [1250, 1250, 1250, null, null, 1200, null, null]);
  const { I } = make(); I.act("ip:lang:fr"); I.act("ip:say:total"); assert.equal(I.turns.length, 0); I.input("amount", "12.50"); I.act("ip:say:total"); assert.ok(I.customerHtml().includes("fr:1250")); assert.ok(I.staffHtml().includes("en:1250"));
});
test("typed words need the internet, are marked, and a late answer never lands in another talk", () => {
  const { I, x } = make(); I.act("ip:lang:fr"); x.online = false; I.input("typed", "The blue one"); I.act("ip:type"); assert.equal(x.asked.length, 0); assert.ok(I.staffHtml().includes(EN["ip_typed_off"]!));
  x.online = true; I.act("ip:type"); assert.deepEqual(x.asked, [["The blue one", "en", "fr"]]); I.heard("Le bleu"); assert.ok(I.customerHtml().includes("Le bleu") && I.customerHtml().includes(FR["ip_by_machine"]!)); assert.ok(!I.staffHtml().includes(EN["ip_by_machine"]!), "the writer sees their own words");
  I.input("theirs", "Trop cher <b>"); I.act("ip:type:them"); assert.deepEqual(x.asked[1], ["Trop cher <b>", "fr", "en"]); I.heard(null); assert.equal(I.note, "ip_not_translated"); assert.equal(I.turns.length, 1);
  I.input("typed", "Later"); I.act("ip:type"); I.act("ip:lang:ja"); I.heard("Plus tard"); assert.equal(I.turns.length, 0);
});
test("nothing stays: End, a new language and a quiet screen clear everything", () => {
  const { I, x } = make(); I.act("ip:lang:fr"); I.act("ip:say:hello"); I.input("typed", "secret"); I.act("ip:end"); assert.deepEqual([I.open, I.turns.length, Object.keys(I.f).length], [false, 0, 0]);
  I.act("ip:lang:fr"); I.act("ip:say:hello"); x.at += INTERPRETER.quiet_seconds * 1000 - 1; assert.equal(I.tick(), false); x.at += 1; assert.equal(I.tick(), true); assert.equal(I.open, false);
  I.act("ip:lang:fr"); for (let i = 0; i < 20; i++) I.act("ip:say:wait"); assert.equal(I.turns.length, INTERPRETER.kept_turns);
  assert.ok(!I.customerHtml(true, false).includes("<button"), "a screen nobody can touch offers nothing to press");
});
