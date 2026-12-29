import test from "node:test";
import assert from "node:assert/strict";
import { LiveOwn, owCode, owColour, owSite } from "../src/mapown.js";
import { MAP_STYLES } from "../src/mapstyle.generated.js";
import { contrastX100, parseColour } from "../src/branding.js";

test("an own colour can be seen on every style, and a good one is left as it is where it can", () => {
  for (const hex of ["#0A7D4B", "#FFD400", "#000000", "#FFFFFF", "#5B30D6", "#9FD3EE"]) { const c = owColour(hex)!; for (const [k, s] of Object.entries(MAP_STYLES)) for (const g of ["land", "sea", "park"] as const) assert.ok(contrastX100(parseColour(c.on[k as "dark"])!, parseColour((s as unknown as Record<string, string>)[g])!) >= 300, `${hex} ${k} ${g}`); }
  assert.equal(owColour("#000000")!.on.light, "#000000"); assert.equal(owColour("#000000")!.moved, true, "black is made lighter on the dark map"); assert.equal(owColour("green"), null); assert.equal(owColour("0a7d4b")!.colour, "#0A7D4B");
});
test("only a public site's name counts", () => {
  assert.equal(owSite("https://www.Safi.co.ke/shop?x=1"), "www.safi.co.ke"); assert.equal(owSite("safi.co.ke."), "safi.co.ke"); assert.equal(owSite("bücher.de"), "xn--bcher-kva.de"); for (const x of ["", "localhost", "10.0.0.1", "a b.com", "http://me@safi.co.ke", "safi", "shop.internal", "javascript:alert(1)", "-a.com"]) assert.equal(owSite(x), null, x);
});
test("the code to paste is closed against a name that tries to break out, and asks the visitor for nothing", () => {
  const c = owCode("safi.shop", `Safi "><script>`); assert.ok(c.startsWith(`<iframe src="https://shop.lynkomni.com/safi.shop/map?view=embed" title="Safi &quot;&gt;&lt;script&gt;"`)); assert.ok(c.includes('referrerpolicy="no-referrer"') && c.includes('loading="lazy"')); assert.ok(!/allow="/.test(c)); assert.equal(c.split("<").length, 3);
});
test("an owner or a manager decides, on the plan that has it, and it is gone when the plan ends", () => {
  let on = true; const L = new LiveOwn((w) => (w === "ada" ? "owner" : "cashier"), () => on); assert.equal(L.paint("#0A7D4B", "ben").why, "not_allowed"); assert.equal(L.paint("x", "ada").why, "colour"); assert.equal(L.paint("#0A7D4B", "ada").ok, true); assert.equal(L.add("safi.co.ke", "ada").ok, true); assert.equal(L.add("safi", "ada").why, "site"); assert.deepEqual(L.sites, ["safi.co.ke"]);
  for (let i = 0; i < 9; i++) L.add(`s${i}.co.ke`, "ada"); assert.equal(L.add("one.more.ke", "ada").why, "many"); assert.ok(L.on("light")); on = false; assert.equal(L.on("light"), undefined); assert.equal(L.add("a.ke", "ada").why, "plan"); assert.equal(L.drop("safi.co.ke", "ben"), false); assert.equal(L.drop("safi.co.ke", "ada"), true); assert.equal(L.paint(null, "ada").ok, true);
});
