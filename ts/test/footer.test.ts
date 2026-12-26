import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { outLinkHtml } from "../src/outlink.js";
const OUT = (href: string, label: string): string => outLinkHtml({ href, label });
import { FOOTER_KEYS, buildFooter, columns, copyright, currentYear, mainFooterHtml, paymentMarks, shortFooter, shortFooterHtml, footerText, SOCIAL, SOCIAL_LINKS, type Pack } from "../src/footer.js";

const pack = (c: string): Pack => JSON.parse(readFileSync(`${process.cwd()}/../contract/country-packs/${c}.json`, "utf8"));
const FIXED = "© 2026 CruxOmni Group. All rights reserved. LynkOmni is a product of CruxOmni Group.";

test("the copyright line is fixed text and only the year changes", () => {
  assert.equal(copyright(2026), FIXED);
  assert.equal(shortFooter(new Date("2026-07-01T12:00:00Z"), "Africa/Kigali"), FIXED);
  assert.equal(copyright(2027), FIXED.replace("2026", "2027"));
});
test("the year flips at the viewer's local midnight", () => {
  const instant = new Date("2026-12-31T22:30:00Z");                      // still 2026 in UTC, already 2027 in Kigali (UTC+2)
  assert.equal(currentYear(instant, "UTC"), 2026); assert.equal(currentYear(instant, "Africa/Kigali"), 2027);
  assert.equal(buildFooter({ now: instant, pack: pack("RW"), lang: "en" }).legal.copyright, copyright(2027));
  assert.equal(currentYear(instant, "Not/AZone"), 2026);                  // a bad zone falls back to UTC instead of failing
});
test("menus use the ecosystem names and the cleaned structure", () => {
  const cols = columns("en"), ids = (c: string) => cols.find((x) => x.id === c)!.items.map((i) => i.label);
  assert.deepEqual(ids("developers"), ["LynkDev", "LynkHub", "LynkDoc", "LynkAPI", "LynkSDK"]);
  assert.ok(ids("solutions").includes("LynkBooking") && ids("solutions").includes("LynkEssential"));
  assert.ok(ids("products").includes("LynkVCard") && !ids("products").includes("LynkSuite") && !ids("products").includes("LynkOps") && ids("products").includes("LynkAssist"));
  assert.ok(ids("support").includes("LynkStatus") && ids("support").includes("LynkFAQ"));
  assert.ok(!ids("company").includes("Founder") && !ids("company").includes("Press"));                     // folded into Leadership and Newsroom
  const hrefs = cols.flatMap((c) => c.items.map((i) => i.href));
  const hosts = new Set(hrefs.filter((h) => h.startsWith("https://")).map((h) => new URL(h).hostname));   // compare whole host names, never a piece of an address
  for (const bad of ["support.lynkomni.com", "docs.lynkomni.com", "bookings.lynkomni.com", "essentials.lynkomni.com", "flow.lynkomni.com"]) assert.ok(!hosts.has(bad), bad);
  for (const retired of ["doc.lynkomni.com", "hub.lynkomni.com", "sdk.lynkomni.com", "booking.lynkomni.com", "essential.lynkomni.com", "exchange.lynkomni.com", "job.lynkomni.com"]) assert.ok(!hosts.has(retired), retired);   // ADDRESS SYSTEM: retired hosts forward forever and are never linked
  for (const good of ["/booking", "/essential", "/exchange", "/jobs", "/cards", "/loyalty", "/marketing", "/assistant", "/betting", "/developers/docs", "/developers/sdks"]) assert.ok(hrefs.includes(good), good);
  assert.ok(hrefs.includes("/support"));
  assert.deepEqual([...SOCIAL], ["linkedin", "x", "facebook", "instagram", "youtube", "tiktok"]);
  for (const id of SOCIAL) assert.ok(SOCIAL_LINKS[id].startsWith("https://"), id);
});
test("payment methods follow the country pack and are never a global list", () => {
  assert.deepEqual(paymentMarks(pack("RW")), ["visa", "mastercard", "mobile_money", "bank_transfer", "qr"]);   // mobile money named once (owner, 8 December 2026)
  assert.deepEqual(paymentMarks(pack("KE")), ["visa", "mastercard", "mobile_money", "bank_transfer", "qr"]);
  assert.ok(paymentMarks(pack("IN")).includes("upi") && !paymentMarks(pack("IN")).includes("mobile_money"));
  assert.deepEqual(paymentMarks(null), ["visa", "mastercard", "mobile_money", "bank_transfer"]);   // the global view lists every kind LynkOmni takes
});
test("language follows the visitor with per-string fallback to English", () => {
  assert.equal(footerText("fr", "products"), "Produits"); assert.equal(footerText("sw", "products"), "Bidhaa"); assert.equal(footerText("sw", "appstore"), "App Store"); assert.equal(footerText("xx", "products"), "Products");
  const f = buildFooter({ now: new Date(), pack: pack("RW"), lang: "fr" });
  assert.equal(f.newsletter.button, "S'abonner"); assert.equal(f.legal.copyright.startsWith("© "), true); assert.ok(f.legal.copyright.includes("All rights reserved. LynkOmni is a product of CruxOmni Group."));
  assert.equal(buildFooter({ now: new Date(), pack: null, lang: "zz" }).lang, "en");
});
test("the newsletter is double opt-in, nothing pre-ticked, and honest about confirmation", () => {
  const n = buildFooter({ now: new Date(), pack: pack("RW"), lang: "en" }).newsletter;
  assert.equal(n.preticked, false); assert.equal(n.doubleOptIn, true); assert.ok(n.note.includes("not subscribed until you confirm")); assert.equal(n.topics.length, 4);
});

test("the footer's words live in one file for every language (web/footer/strings.en.json)", () => {
  const file = JSON.parse(readFileSync(`${process.cwd()}/../web/footer/strings.en.json`, "utf8")) as Record<string, string>;
  assert.deepEqual(Object.keys(file).sort(), FOOTER_KEYS.map((k) => `ft_${k}`).sort());
  for (const k of FOOTER_KEYS) assert.equal(file[`ft_${k}`], footerText("en", k), k);
});
test("the main footer is drawn from the model: fixed copyright, unticked newsletter, method icons with names as text", () => {
  const words = (k: string): string | undefined => (k === "ft_products" ? "Produits" : undefined);
  const f = buildFooter({ now: new Date("2026-11-09T12:00:00Z"), pack: pack("RW"), lang: "fr", words });
  const html = mainFooterHtml(f, (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), (id) => `<svg data-i="${id}"></svg>`, OUT);
  assert.ok(html.includes("© 2026 CruxOmni Group. All rights reserved. LynkOmni is a product of CruxOmni Group."));
  assert.ok(html.includes("<h3>Produits</h3>"));                                  // words come from the language pack
  assert.ok(!/checked/.test(html));                                                // nothing pre-ticked
  assert.ok(html.includes("Mobile Money") && !html.includes("MTN MoMo") && html.includes('data-i="ui-pay-mobile-money"'));
  assert.ok(!/Africa|Afrique|Afrika/.test(html));                                  // nothing built for one region (section 5 positioning line only)
  assert.equal(footerText("en", "tagline"), "Run it all. Anywhere. Nonstop.");                   // the approved tag phrase (company profile, owner 19 November 2026)
});
test("the short footer inside apps is one line: the fixed copyright", () => {
  const h = shortFooterHtml(new Date("2026-11-09T12:00:00Z"), "UTC");
  assert.equal(h, '<footer class="shortfoot" role="contentinfo"><p>© 2026 CruxOmni Group. All rights reserved. LynkOmni is a product of CruxOmni Group.</p></footer>');
});
test("the full logo stands above the tagline, one artwork per theme (owner, 9 November 2026)", () => {
  const f = buildFooter({ now: new Date(), pack: null, lang: "en" });
  const html = mainFooterHtml(f, (s) => s, () => "", OUT, { light: "<svg id=L></svg>", dark: "<svg id=D></svg>" });
  assert.ok(html.indexOf('class="flogo"') < html.indexOf('class="ftag"'));
  assert.ok(html.includes('<span class="on-light"><svg id=L></svg></span><span class="on-dark"><svg id=D></svg></span>'));
  assert.ok(html.includes('aria-label="LynkOmni home"'));
});
test("long lists wrap into sub-columns so no column runs taller than the rest; new items follow the same rule", () => {
  for (const c of columns("en")) {
    assert.equal(c.span, Math.max(1, Math.min(3, Math.ceil(c.items.length / 6))), c.id);
    assert.ok(Math.ceil(c.items.length / c.span) <= 6, `${c.id} runs taller than six links in a sub-column`);
  }
  assert.equal(columns("en").find((c) => c.id === "products")!.span, 3);
});
test("every product short name carries a plain word for it", () => {
  for (const c of columns("en")) for (const i of c.items) if (i.brand) {
    assert.ok(i.plain && !i.plain.startsWith("plain_"), `${i.label} has no plain name`);
  }
  const acc = columns("en").flatMap((c) => c.items).find((i) => i.id === "acc")!;
  assert.equal(acc.plain, "Accounting");
  const html = mainFooterHtml(buildFooter({ now: new Date(), pack: null, lang: "en" }), (s) => s, () => "", OUT);
  assert.ok(html.includes('<span class="fname">LynkAcc</span> <span class="fplain">(Accounting)</span>'));
});
test("individuals, companies and organisations each have their solution page", () => {
  const hrefs = columns("en").find((c) => c.id === "solutions")!.items.map((i) => i.href);
  for (const h of ["/solutions/individuals", "/solutions/companies", "/solutions/organisations"]) assert.ok(hrefs.includes(h), h);
});

test("the social channels leave LynkOmni only through the outside-link part: new tab, no opener, no referrer, notice first", () => {
  const html = mainFooterHtml(buildFooter({ now: new Date(), pack: null, lang: "en" }), (s) => s, () => "", OUT);
  for (const id of SOCIAL) assert.ok(html.includes(`href="${SOCIAL_LINKS[id]}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-outlink`), id);
  assert.ok(!/rel="noopener"[^ ]/.test(html));
});

test("LynkOmni Lite is under Download, by its name in every language (owner, 8 December 2026)", () => {
  for (const lang of ["en", "fr", "ar"]) {
    const f = buildFooter({ now: new Date(), pack: null, lang });
    assert.deepEqual(f.download.map((d) => d.id), ["appstore", "gplay", "pwa", "lite"]);
    assert.equal(f.download.at(-1)!.label, "LynkOmni Lite");
  }
  assert.ok(mainFooterHtml(buildFooter({ now: new Date(), pack: null, lang: "en" }), (s) => s, () => "", OUT).includes('<a href="/download#lite">LynkOmni Lite</a>'));
});
