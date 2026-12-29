/** Where a domain's records are kept, and how that place writes them. Made-up domains; the machines are shaped like the real ones. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { keeperOf, quoted, shortOf, zoneOf } from "../src/providers.js"; import { dns, zone } from "./home.js";

test("the place is known by its machines, and never guessed", () => {
  const of = (...ns: string[]): string | undefined => keeperOf(ns)?.id;
  assert.equal(of("ns13.domaincontrol.com.", "NS14.DOMAINCONTROL.COM"), "godaddy"); assert.equal(of("dns1.registrar-servers.com", "dns2.registrar-servers.com"), "namecheap"); assert.equal(of("ana.ns.cloudflare.com", "bob.ns.cloudflare.com"), "cloudflare");
  assert.equal(of("ns-2048.awsdns-64.com", "ns-2049.awsdns-65.net", "ns-2050.awsdns-66.org", "ns-2051.awsdns-67.co.uk"), "route53"); assert.equal(of("dns200.anycast.me", "ns200.anycast.me"), "ovh"); assert.equal(of("ns1.dns-parking.com"), "hostinger"); assert.equal(of("ns1045.ui-dns.de", "ns1045.ui-dns.biz"), "ionos");
  for (const x of [["ns1.nobody.example"], [], ["evil-domaincontrol.com"], ["ns1.domaincontrol.com.evil.example"], ["ns1.domaincontrol.com", "ns1.other.example"]]) assert.equal(keeperOf(x), null, x.join());
  assert.equal("ns" in keeperOf(["ns1.wixdns.net"])!, false);
});
test("the name is typed as that place wants it", () => {
  assert.equal(shortOf("shop.example", "shop.example", "@"), "@"); assert.equal(shortOf("shop.example", "shop.example", ""), ""); assert.equal(shortOf("shop.example", "shop.example"), "@"); assert.equal(shortOf("_dmarc.shop.example", "shop.example", ""), "_dmarc"); assert.equal(shortOf("k1._domainkey.mail.shop.example", "shop.example", "@"), "k1._domainkey.mail"); assert.equal(shortOf("myshop.example", "shop.example", "@"), "myshop.example");
  assert.equal(quoted("v=spf1 ~all"), '"v=spf1 ~all"'); assert.equal(quoted("a".repeat(400)), `"${"a".repeat(255)}" "${"a".repeat(145)}"`);
});
test("a branch without machines of its own is kept with the domain above it", async () => {
  zone["ns shop.example"] = ["ns1.domaincontrol.com"]; assert.deepEqual(await zoneOf(dns, "eu.mail.shop.example"), { zone: "shop.example", ns: ["ns1.domaincontrol.com"] }); assert.deepEqual(await zoneOf(dns, "none.example"), { zone: "none.example", ns: [] });
  zone["ns shop.example"] = ["?"]; assert.deepEqual((await zoneOf(dns, "shop.example")).ns, [], "no answer just now is no guess"); delete zone["ns shop.example"];
});
