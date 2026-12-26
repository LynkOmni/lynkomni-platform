import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crLang, crRead } from "../src/chatread.js";
import { CcView } from "../src/ccview.js";

test("a message is read in the reader's language, and a changed number, amount or kept word is never shown", () => {
  const T: Record<string, string> = { "Avez-vous 3 sacs à 45,50 ?": "Do you have 3 bags at 45.50?", "Il en reste 12.": "There are 21 left.", "Bonjour Kivu": "Hello Lake", "Quoi ?": "" };
  const door = (x: string): string | null | undefined => (x === "Plus tard" ? undefined : T[x] ?? null), to = (x: string, o = {}) => crRead(x, "fr", "en", door, o);
  assert.deepEqual(to("Avez-vous 3 sacs à 45,50 ?"), { text: "Do you have 3 bags at 45.50?", from: "fr", state: "translated" }); assert.deepEqual(to("Avez-vous 3 sacs à 45,50 ?", { original: true }), { text: "Avez-vous 3 sacs à 45,50 ?", from: "fr", state: "original" });
  assert.deepEqual(to("Il en reste 12."), { text: "Il en reste 12.", from: "fr", state: "failed" }); assert.equal(to("Bonjour Kivu", { kept: ["Kivu"] }).state, "failed"); assert.equal(to("Quoi ?").state, "failed"); assert.equal(to("Inconnu").state, "failed");
  assert.equal(to("Plus tard").state, "own"); assert.equal(to("Plus tard", { online: false }).state, "waiting"); assert.equal(crRead("Bonjour", "fr-CM", "fr", door).state, "own"); assert.equal(crRead("Bonjour", "fr", "en", undefined).state, "own"); assert.equal(crLang("fr", "en"), "French");
});

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("shell"), ...words("work"), ...words("chat"), ...words("fields"), ...words("office") };
test("the team inbox shows the customer's French in English, with the original one tap away", () => {
  let lang = "en"; const v = new CcView({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", today: "2026-12-22", lang: () => lang });
  v.act("of:cc:sample"); const c = v.X.convs.find((x) => x.lang === "fr" && x.channel === "in_app")!, h = (): string => v.draw("cht_inbox"), id = v.X.of(c.id)[0]!.id; v.act(`of:cc:open:${c.id}`);
  assert.ok(h().includes("I cannot find my receipt (sample).") && h().includes("Translation · French")); v.act(`of:cc:orig:${id}`); assert.ok(h().includes('dir="auto">Je ne trouve pas mon reçu (exemple).</span>') && !h().includes("I cannot find my receipt")); v.act(`of:cc:orig:${id}`); assert.ok(h().includes("I cannot find my receipt"));
  assert.equal(v.X.of(c.id)[0]!.text, "Je ne trouve pas mon reçu (exemple).", "what was written never changes"); lang = "fr"; assert.ok(!h().includes("Translation · "), "a French reader needs no translation");
});
