/** Johnny's tasks for LynkEssential's choosing and sending (every option on screen, piece 1). LynkEssential alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { esPlans } from "../src/essential.js";
import { EssentialLinks } from "../src/essentialmore.js";
import { LiveEssential, esSample } from "../src/essentiallive.js";
import type { EsQuote } from "../src/essentiallive.js";
import { EssentialView } from "../src/essentialview.js";
import type { EsLook } from "../src/essentialview.js";

const H = (V: EssentialView): string => V.html().replaceAll("&quot;", "\"");
const T0 = 1_800_000_000, D = 86400, DAY = Math.floor(T0 / D);
const make = (): { k: LiveEssential; L: EssentialLinks; go: (s: number) => void; buy: (detail: string, service?: "airtime" | "voucher", offer?: string) => string } => {
  let t = T0, n = 0, c = 0; const k = new LiveEssential(esSample("RW", "USD", 100, DAY), "me", () => t);
  return { k, L: new EssentialLinks(k, () => t, () => `code${++c}`), go: (s) => { t += s; }, buy: (detail, service = "airtime", offer = "a10") => { const q = k.quote({ provider: service === "voucher" ? "sv" : "sa", service, country: "RW", detail, offer }) as EsQuote, r = k.buy(q.id, `k${++n}`, { confirmed: q.must }) as { purchase: string }; k.paid(r.purchase, true); return r.purchase; } };
};
/** The page as a person meets it: words come back as their names, so a missing one shows at once. */
const view = (phone: { n: string | null }): { V: EssentialView; press: (a: string) => void } => {
  let c = 0; const k = new LiveEssential(esSample("RW", "USD", 100, DAY), "me", () => T0);
  const V = new EssentialView(k, { t: (w, v) => `${w}${v ? JSON.stringify(v) : ""}`, icon: () => "", lang: () => "en", prefix: "es:", online: () => true, country: () => "RW", now: () => T0, money: (n, cur) => `${cur} ${(n / 100).toFixed(2)}`, decimals: () => 2, phone: (id) => `<input id="${id}">`, number: () => phone.n, chip: (s) => s, pay: (_b, answer) => answer(true), stepUp: (f) => f(), draw: () => undefined, own: { code: () => `c${++c}`, share: null, contact: () => null, keep: null, rtl: () => false, scan: null } } as EsLook);
  return { V, press: (a) => { assert.ok(V.doAct(`es:${a}`)); } };
};

test("ESS-21: the network comes from the providers, and plans are chosen by what they hold", () => {
  const { k, L } = make(); assert.deepEqual(L.network("data", "RW", "0780000004"), ["sa"], "the sample's first network has the numbers that end even"); assert.deepEqual(L.network("data", "RW", "0780000005"), ["sb"]); assert.deepEqual(L.network("data", "RW", ""), [], "no number, no guess");
  const all = k.find("data", "RW").flatMap((p) => p.offers("data")); assert.deepEqual(esPlans(all, "all").map((o) => o.id), ["d3", "b5"]); assert.deepEqual(esPlans(all, "data", 28).map((o) => o.id), ["d10"], "30 days is at least 28; 7 days is not");
});
test("ESS-22: a bill is added before anything is paid, and the provider is asked first", () => {
  const { k, L } = make(); assert.deepEqual(L.add("Home", "power_bill", "sp", "RW", "20260777", true), { refused: "not_known" }); assert.deepEqual(L.add(" ", "power_bill", "sp", "RW", "20260101", true), { refused: "name" });
  const r = L.add("Home", "power_bill", "sp", "RW", "20260101", true); assert.equal("holder" in r && r.holder, "A•• S•••"); assert.equal(k.buys.size, 0); assert.deepEqual(k.billsDue().map((x) => [x.total, x.day - DAY]), [[4200, 2]], "42.00, due in two days"); assert.ok(k.rename(k.saved[0]!.id, " Shop ")); assert.equal(k.saved[0]!.name, "Shop"); assert.equal(k.rename(k.saved[0]!.id, " "), false);
});
test("ESS-23: somebody pays for a number they never see whole, once", () => {
  const { k, L, go } = make(), r = L.ask("Amina", "power_token", "RW", "79927398713", "Thank you"); assert.ok("link" in r); const x = L.open(r.link.code); assert.ok(x.state === "open"); assert.equal(x.end, "•••• 713"); assert.ok(!JSON.stringify(x).includes("79927398"));
  const q = L.quote(r.link.code, "sp", null, 2000) as EsQuote, q2 = L.quote(r.link.code, "sp", null, 2000) as EsQuote; assert.equal(q.total, 2025, "20.00 and the fee of 0.25"); const b = L.buy(q.id, "a", q.must) as { purchase: string }; assert.deepEqual(L.buy(q2.id, "b", q2.must), { refused: "link" }, "the payment is on its way: nobody pays twice");
  k.paid(b.purchase, false); assert.equal(L.open(r.link.code).state, "open", "it did not go through"); const c = L.buy(q2.id, "b", q2.must) as { purchase: string }; k.paid(c.purchase, true); assert.equal(k.buys.get(c.purchase)!.state, "delivered"); assert.equal(L.open(r.link.code).state, "used");
  const s = L.ask("Amina", "power_token", "RW", "79927398713"); assert.ok("link" in s); go(7 * D); assert.equal(L.open(s.link.code).state, "open"); go(D); assert.equal(L.open(s.link.code).state, "ended", "seven days and no more"); for (const [a, why] of [["", "name"], ["x".repeat(41), "long"]] as const) assert.deepEqual(L.ask(a, "power_token", "RW", "79927398713"), { refused: why }); assert.deepEqual(L.ask("A", "transfer", "RW", "x"), { refused: "service" });
});
test("ESS-24: a voucher as a present opens on its day, once for each voucher", () => {
  const { k, L, go, buy } = make(), b = buy("", "voucher", "v25"); assert.deepEqual(L.gift(b, "Ama", "", DAY + 61), { refused: "day" }, "60 days ahead at most"); const r = L.gift(b, "Ama", "Happy birthday", DAY + 2); assert.ok("link" in r); assert.deepEqual(L.open(r.link.code), { state: "waits", kind: "gift", name: "Ama", service: "voucher", day: DAY + 2 }, "before the day: neither the words nor the code");
  go(2 * D); const x = L.open(r.link.code); assert.ok(x.state === "open"); assert.equal(x.note, "Happy birthday"); assert.equal(x.purchase!.result!.text, k.buys.get(b)!.result!.text); assert.deepEqual(L.gift(b, "Ama"), { refused: "service" }); L.stop(r.link.id); assert.equal(L.open(r.link.code).state, "ended");
});
test("ESS-25: number first on screen, then only its network's plans, with what is added until when", () => {
  const phone = { n: null as string | null }, { V, press } = view(phone); press("service:data"); assert.match(H(V), /es_net_first/); press("net"); assert.match(H(V), /es_n_missing/); phone.n = "+250780000004"; press("net"); const h = H(V); assert.match(h, /es_net_is\{"name":"Sample Mobile A"\}/); assert.doesNotMatch(h, /Sample Mobile B/); assert.match(h, /es_more\{"p":"20"/, "2,000 hundredths of a percent are 20 %");
  press("kind:data"); assert.doesNotMatch(H(V), /data-act="es:offer:sa:d3"/); press("lasts:28"); assert.match(H(V), /es:offer:sa:d10/); assert.doesNotMatch(H(V), /es:offer:sa:d1"/);
});
test("ESS-26: the whole way of a request and of a present on screen", () => {
  const phone = { n: "+250780001234" as string | null }, { V, press } = view(phone); press("x:ask"); V.input("es:x-service", "data"); press("x:doask"); assert.match(H(V), /es_name_first/); V.input("es:x-from", "Amina"); press("x:doask"); assert.match(H(V), /essential#c1/);
  V.openLink("c1"); let h = H(V); assert.match(h, /es_for\{"name":"Amina"\}/); assert.match(h, /•••• 234/); assert.doesNotMatch(h, /0001234/); press("viaoffer:sa:d3"); h = H(V); assert.match(h, /•••• 234/); assert.doesNotMatch(h, /0001234/, "the number stays hidden on the page before paying"); for (const s of V.quote!.must) press(`agree:${s}`); press("pay"); h = H(V); assert.match(h, /es_t_delivered/); assert.doesNotMatch(h, /0001234/); V.openLink("c1"); assert.match(H(V), /es_l_used/);
  press("home"); press("service:voucher"); press("offer:sv:v25"); press("check"); for (const s of V.quote!.must) press(`agree:${s}`); press("pay"); assert.match(H(V), /es_how_voucher_1/); press("x:gift"); V.input("es:x-from", "Ama"); V.input("es:x-day", "2027-02-30"); press(`x:dogift:${V.one}`); assert.match(H(V), /es_e_day/, "30 February does not exist"); V.input("es:x-day", ""); press(`x:dogift:${V.one}`); assert.match(H(V), /essential#c2/); V.openLink("c2"); assert.match(H(V), /es_gift_from\{"name":"Ama"\}/);
});
