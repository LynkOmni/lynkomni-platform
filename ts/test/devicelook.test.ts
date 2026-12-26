import test from "node:test";
import assert from "node:assert/strict";
import { BRANDING } from "../src/branding.generated.js";
import { DL_OWN, dlHead, dlOwn, dressDevice } from "../src/devicelook.js";

const shop = { name: "Kivu <Market>", colour: "#15803D" };
const screen = (n: number) => ({ children: Array.from({ length: n }, () => ({ style: { cssText: "color:red;" } })) as unknown as Element[] });
const css = (s: ReturnType<typeof screen>): string[] => s.children.map((c) => (c as unknown as { style: { cssText: string } }).style.cssText);

test("a business's own steps take its colour and name, on places the register themes", () => {
  for (const p of Object.keys(DL_OWN)) assert.ok((BRANDING.themed_places as readonly string[]).includes(p), p);
  const s = screen(2); dressDevice(s, "kiosk", "home", shop, "light"); for (const c of css(s)) { assert.match(c, /^color:red;/); assert.match(c, /--brand-primary:var\(--brand-fill\)/); }
  assert.match(dlHead("kiosk", "home", shop), /Kivu &lt;Market&gt;/);
});
test("payment, staff, support and settings steps never take it, nor a business with no colour or look", () => {
  for (const [p, step] of [["kiosk", "provider"], ["kiosk", "bet"], ["kiosk", "door"], ["kiosk", "help"], ["kiosk", "check"], ["customer_display", "pay"], ["customer_display", ""], ["queue_screen", "bet"]] as const) {
    const s = screen(1); dressDevice(s, p, step, shop, "dark"); assert.deepEqual(css(s), ["color:red;"], `${p} ${step}`); assert.equal(dlHead(p, step, shop), ""); assert.equal(dlOwn(p, step, shop), null);
  }
  const s = screen(1); dressDevice(s, "kiosk", "home", { name: "Plain" }, "light"); assert.deepEqual(css(s), ["color:red;"]); dressDevice(s, "kiosk", "home", null, "light"); assert.equal(dlHead("kiosk", "home", null), "");
});
