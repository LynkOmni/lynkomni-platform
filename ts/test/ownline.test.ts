import test from "node:test";
import assert from "node:assert/strict";
import { olvButtonLine } from "../src/ownlookview.js";
import type { OlvLook } from "../src/ownlookview.js";
import { newOlMore } from "../src/ownlook.js";
import { SUPPORT_PLANS } from "../src/supportplans.generated.js";

const L: OlvLook = { t: (k) => k, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", num: String }, look = { colour: "#1b6b3a", brand: "main", name: "Kivu", team: "", welcome: {}, footer: true } as never;
test("the button as one line: every shape, no script, and nothing a word could break out of", () => {
  for (let i = 0; i < SUPPORT_PLANS.look.parts.button_shapes.length; i++) {
    const m = newOlMore(); m.chat.shape = i; const x = olvButtonLine(L, look, m, "https://shop.lynkomni.com/kivu/help"); assert.ok(!/script|undefined|NaN/i.test(x), x); assert.match(x, /^<a href="https:\/\/shop\.lynkomni\.com\/kivu\/help"/); assert.match(x, /aria-label="owp_new"/); assert.ok(!x.includes("\n"));
  }
  const m = newOlMore(); m.chat.words = { en: '"><script>x</script>' }; m.chat.side = "start"; const x = olvButtonLine(L, look, m, 'https://a.example/"x'); assert.ok(!x.includes("<script")); assert.ok(!x.includes('/"x')); assert.match(x, /inset-inline-start:20px/); assert.ok(!x.includes("aria-label"));
});
