import test from "node:test";
import assert from "node:assert/strict";
import { SA_REST_S, SA_SHOW_S, SignAds } from "../src/signads.js";
import { ADS } from "../src/ads.generated.js";

const C = { screen: "home", country_on: true, hosting: true };
function set(): { w: { now: number }; seen: [string, number][]; s: SignAds } { const w = { now: 0 }, seen: [string, number][] = []; return { w, seen, s: new SignAds("customer_display_idle", { now: () => w.now, ads: () => [{ id: "a", text: "A", sample: false }, { id: "b", text: "B", sample: false }], seen: (id, ms) => { seen.push([id, ms]); } }) }; }
const L = { t: (k: string): string => k, esc: (x: string): string => x, icon: (): string => "" };
test("the business's own content first, then one advert for a short while, then its own content again", () => {
  const { w, seen, s } = set(); assert.equal(s.current(C, true), null); w.now = SA_REST_S * 1000; assert.equal(s.current(C, true)!.id, "a"); w.now += SA_SHOW_S * 1000; assert.equal(s.current(C, true), null); assert.deepEqual(seen, [["a", SA_SHOW_S * 1000]]); w.now += SA_REST_S * 1000; assert.equal(s.current(C, true)!.id, "b");
});
test("the screen's own work takes it back at once, and less than a second is never counted", () => { const { w, seen, s } = set(); s.show(); w.now = 900; assert.equal(s.current(C, false), null); assert.deepEqual(seen, []); });
test("off unless the business joined, the country is open and the plan has adverts", () => { const { s } = set(); for (const x of [{ hosting: false }, { country_on: false }, { ad_free: true }, { lite: true }, { workspace: "school" }, { audience: "child" }]) { s.show(); assert.equal(s.current({ ...C, ...x }, true), null, JSON.stringify(x)); } });
test("never more in an hour than the register allows", () => { const { w, s } = set(); let n = 0, was = false; for (w.now = 0; w.now < 3_600_000; w.now += 1000) { const on = s.current(C, true) !== null; if (on && !was) n++; was = on; } assert.equal(n, ADS.per_device_per_hour); });
test("a reported advert goes and does not come back on this screen; why says it is not about the person", () => { const { w, s } = set(); s.show(); s.act("ad:why:a"); assert.match(s.html(s.current(C, true), L), /ad_why_text/); s.act("ad:report:a"); w.now += SA_REST_S * 1000; assert.equal(s.current(C, true)!.id, "b"); });
