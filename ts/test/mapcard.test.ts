/** The card of a place on the map (MAP; the leader's options, 29 December 2026). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { MapCard, mcdMayReview, mcdWeek } from "../src/mapcard.js";
import { LiveMap } from "../src/maplive.js";
import type { MbShop } from "../src/mapshops.js";

const S: MbShop = { id: "s1", name: "Safi", at: [0, 0], offers: ["Bread"], hours: [{ day: 1, open: 480, close: 720 }, { day: 1, open: 780, close: 1020 }, { day: 3, open: 0, close: 1440 }], reviews: 5, stars_sum: 20, dist: [0, 0, 2, 1, 2], phone: "+254 700 000 000", items: [{ name: "Bread", minor: 6500, currency: "KES" }], has: ["cash"], bought: true };
const make = (): { c: MapCard; live: LiveMap; typed: Record<string, string> } => { const live = new LiveMap([{ id: "me", role: "owner" }], "pro", () => 1_000, { digest: (s) => s, code: () => "x" }), typed: Record<string, string> = {}; return { live, typed, c: new MapCard({ t: (k, v) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), locale: () => "en", now: () => 1_000, live: () => live, typed, clock_min: (m) => `${Math.floor(m / 60)}h`, weekday: (n) => `day${n}`, money: (m, c) => `${c} ${m / 100}`, copy: (n, v) => `[${n}=${v}]`, btn: (a, x) => `<b data-act="map:${a}">${x}</b>`, field: (i) => `<i id="${i}">`, select: (i) => `<s id="${i}">` }) }; };

test("the week starts on Monday, with a break shown and a day without hours closed; unknown hours are not made up", () => {
  const w = mcdWeek(S.hours, 1)!; assert.deepEqual(w.map((d) => d.day), [1, 2, 3, 4, 5, 6, 0]); assert.deepEqual(w[0]!.spans, [[480, 720], [780, 1020]]); assert.deepEqual(w[1]!.spans, []); assert.equal(mcdWeek(null, 1), null);
});

test("only a person who bought or visited writes one review, never the business itself", () => {
  assert.equal(mcdMayReview({ bought: true }, false), true); assert.equal(mcdMayReview({}, false), false); assert.equal(mcdMayReview({ bought: true }, true), false); assert.equal(mcdMayReview({ bought: true, mine: true }, false), false);
  const { c, typed } = make(); typed["ca-stars"] = "4"; typed["ca-text"] = "Good <b>bread"; c.act("review", "s1", S, S.at); let h = c.html(S, "line"); assert.match(h, /mp_ca_after/); assert.match(h, /★★★★<\/b>/); assert.match(h, /Good &lt;b>bread/); assert.doesNotMatch(h, /ca-review:/, "one review a person");
  c.act("unreview", "s1", S, S.at); h = c.html(S, "line"); assert.match(h, /ca-review:s1/); const { c: d } = make(); d.act("review", "s1", { ...S, bought: false }, S.at); assert.match(d.html({ ...S, bought: false }, "line"), /mp_ca_only/);
});

test("the card shows what the business wrote and opens the service that owns each step", () => {
  const { c } = make(), h = c.html(S, "line"); assert.match(h, /mp_ca_phone=\+254 700 000 000/); assert.match(h, /tel:\+254700000000/); assert.match(h, /KES 65/); assert.match(h, /mp_ca_cash/); assert.doesNotMatch(h, /mp_ca_parking/); assert.doesNotMatch(h, /ca-open:book/, "a shop that takes no bookings has no button for them");
  c.act("open", "order", S, S.at); assert.match(c.html(S, "line"), /mp_ca_opens\(LynkMarket,Safi\)/); assert.match(c.html({ ...S, reviews: 4, stars_sum: 20 }, "line"), /mp_bz_few/);
});

test("a filter keeps only shops that said they have it", () => { const { c } = make(); assert.equal(c.keep([S]).length, 1); c.act("filter", "parking", null, null); assert.equal(c.keep([S]).length, 0); c.act("filter", "parking", null, null); assert.equal(c.keep([S]).length, 1); });

test("what is wrong is told once with what is right, and the person sees where it stands", () => {
  const { c, live, typed } = make(); c.act("fix", "", S, S.at); assert.equal(live.fixes.length, 0); assert.match(c.fixHtml(true), /mp_ca_say/); typed["ca-right"] = "Open from 7"; typed["ca-what"] = "hours"; c.act("fix", "", S, S.at);
  assert.equal(live.fixes[0]!.kind, "hours"); assert.equal(live.fixes[0]!.target, "s1"); assert.match(c.mineHtml(), /mp_ca_w_hours/); assert.match(c.mineHtml(), /mp_ca_sent/);
  typed["ca-what"] = "road_missing"; typed["ca-right"] = "A lane behind the school"; c.act("fix", "", null, [1, 2]); assert.equal(live.fixes[1]!.kind, "road_missing"); assert.equal(live.fixes[1]!.target, "1,2");
});

test("a question is kept for the business and its words are escaped", () => { const { c, typed } = make(); typed["ca-ask"] = "Is <i> open?"; c.act("ask", "s1", S, S.at); const h = c.html(S, "line"); assert.match(h, /Is &lt;i> open\?/); assert.match(h, /mp_ca_asked\(Safi\)/); });
