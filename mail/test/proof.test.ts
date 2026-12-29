import { test } from "node:test";
import assert from "node:assert/strict";
import { canonBody, checkSeals, newSeal, openSeal, parts, canonField, sign } from "../src/dkim.js";
import { NotNow, inside, ipBytes, inRange, type Dns } from "../src/dns.js";
import { dmarc, fill, prove, spf } from "../src/proof.js";
import { addTop } from "../src/parcel.js";
import { judge } from "../src/guard.js";
import { toParcel, NO_PROOF } from "../src/parcel.js";
import { T0, bytes, mail, text, who } from "./help.js";

type Zone = Record<string, { txt?: string[]; a?: string[]; aaaa?: string[]; mx?: [string, number][] }>;
export const dnsOf = (z: Zone, dead: string[] = []): Dns & { asked: string[] } => {
  const asked: string[] = [], get = async <T>(n: string, f: (r: Zone[string]) => T[] | undefined): Promise<T[]> => { asked.push(n); if (dead.some((d) => n === d || n.endsWith("." + d))) throw new NotNow(n); return (z[n] && f(z[n]!)) ?? []; };
  return { asked, txt: (n) => get(n, (r) => r.txt), a: (n) => get(n, (r) => r.a), aaaa: (n) => get(n, (r) => r.aaaa), mx: (n) => get(n, (r) => r.mx?.map(([host, order]) => ({ host, order }))) };
};

test("Seal: the standard's own examples of how text is made even (RFC 6376, 3.4.5)", () => {
  const body = bytes(" C \r\nD \t E\r\n\r\n\r\n");
  assert.equal(text(canonBody(body, "relaxed")), " C\r\nD E\r\n"); assert.equal(text(canonBody(body, "simple")), " C \r\nD \t E\r\n");
  assert.equal(canonField("A: X\r\n", "relaxed"), "a:X\r\n"); assert.equal(canonField("B : Y\t\r\n\tZ  \r\n", "relaxed"), "b:Y Z\r\n");
  assert.equal(text(canonBody(bytes(""), "simple")), "\r\n"); assert.equal(text(canonBody(bytes(""), "relaxed")), "");
});
test("Seal: both kinds of key, every field that matters, and nothing can be changed or added on the way", async () => {
  const a = await newSeal("ama.example", "k1"), b = await newSeal("ama.example", "k2", "ed25519-sha256"), again = await openSeal("ama.example", "k1", "rsa-sha256", a.secret);
  const dns = dnsOf({ "k1._domainkey.ama.example": { txt: [a.record] }, "k2._domainkey.ama.example": { txt: [b.record] } });
  const raw = mail({ from: who("ama@ama.example", "Ama Köhler"), to: [who("kofi@x.example", "Kofi")], subject: "Größe und Preis — 价格", text: "Hello\n\n.\nlast line   \n\n\n" }), sealed = await sign(raw, [again, b.seal], T0);
  assert.deepEqual((await checkSeals(sealed, dns, T0)).seals, [{ domain: "ama.example", ok: true, why: "" }, { domain: "ama.example", ok: true, why: "" }]);
  assert.ok(text(sealed).split("\r\n").every((l) => l.length <= 200));
  const s = text(sealed), first = async (x: string): Promise<string> => (await checkSeals(bytes(x), dns, T0)).seals[0]!.why;
  assert.equal(await first(s.replace("last line", "last lime")), "body_changed"); assert.equal(await first(s + "more\r\n"), "body_changed");
  assert.equal(await first(s.replace("ama@ama.example>", "eve@ama.example>")), "seal_broken"); assert.equal(await first(s.replace("Message-ID:", "Subject: Pay me\r\nMessage-ID:")), "seal_broken");
  assert.equal(await first(s.replace("\r\nTo:", "\r\nFrom: eve@x.example\r\nTo:")), "seal_broken", "a second From");
  assert.equal(await first(s.replace("d=ama.example", "d=bank.example")), "no_key");
  assert.equal(await first(text(addTop(sealed, ["Received: from a by b", "X-Added: on the way"])).replace(/\r\nMIME-Version: 1.0/, "\r\nMIME-Version:   1.0")), "", "what servers add on the way is fine");
  assert.deepEqual((await checkSeals(sealed, dnsOf({ "k1._domainkey.ama.example": { txt: ["v=DKIM1; p="] } }), T0)).seals.map((x) => x.why), ["key_withdrawn", "no_key"]);
  const off = await checkSeals(sealed, dnsOf({}, ["ama.example"]), T0); assert.equal(off.again, true); assert.equal(off.seals[0]!.why, "no_answer");
});
test("Seal: a weak key, an old kind, a promise of only the first words, and a seal that ran out are not proof", async () => {
  const a = await newSeal("ama.example", "k1"), dns = dnsOf({ "k1._domainkey.ama.example": { txt: [a.record] } }), s = text(await sign(mail({ from: who("ama@ama.example") }), [a.seal], T0));
  const why = async (x: string): Promise<string> => (await checkSeals(bytes(x), dns, T0)).seals[0]!.why;
  assert.equal(await why(s.replace("a=rsa-sha256", "a=rsa-sha1")), "too_old"); assert.equal(await why(s.replace("v=1;", "v=1; x=1000;")), "too_late"); assert.equal(await why(s.replace("v=1;", "v=1; l=5;") + "and more\r\n"), "body_added");
  assert.equal(await why(s.replace(/h=from:from:/, "h=")), "from_not_sealed");
  const many = "DKIM-Signature: v=1; a=rsa-sha256; d=x.example; s=a; h=from; bh=x; b=y\r\n".repeat(500) + s, t = Date.now(); assert.equal((await checkSeals(bytes(many), dns, T0)).seals.length, 8); assert.ok(Date.now() - t < 500);
});
test("Machines: addresses old and new, and the ones that must never be called", () => {
  assert.deepEqual(ipBytes("::ffff:10.0.0.1"), [10, 0, 0, 1]); assert.equal(ipBytes("2001:db8::1")!.length, 16); for (const x of ["1.2.3", "1.2.3.400", "::1::", "g::1", "1:2:3", ""]) assert.equal(ipBytes(x), null);
  assert.ok(inRange(ipBytes("2001:db8:1::5")!, "2001:db8::", 32)); assert.ok(!inRange(ipBytes("10.1.0.1")!, "10.0.0.0", 16)); assert.ok(inRange(ipBytes("10.1.0.1")!, "10.0.0.0", 15));
  for (const x of ["127.0.0.1", "10.2.3.4", "169.254.169.254", "192.168.1.1", "::1", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0", "not"]) assert.ok(inside(x), x);
  for (const x of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.ok(!inside(x), x);
});
test("Machines: who may send for a domain, every word of the standard, and never more than ten questions", async () => {
  const dns = dnsOf({
    "x.example": { txt: ["other", "v=spf1 ip4:198.51.100.0/24 a mx:mail.x.example include:_s.x.example ~all"], a: ["203.0.113.9"] }, "mail.x.example": { mx: [["m1.x.example", 10]] }, "m1.x.example": { a: ["203.0.113.20"], aaaa: ["2001:db8::20"] }, "_s.x.example": { txt: ["v=spf1 ip6:2001:db8:9::/48 -all"] },
    "two.example": { txt: ["v=spf1 -all", "v=spf1 +all"] }, "re.example": { txt: ["v=spf1 redirect=x.example"] }, "ex.example": { txt: ["v=spf1 exists:%{ir}.%{l1r-}.ok.example -all"] }, "4.3.2.1.shop.ok.example": { a: ["127.0.0.2"] },
    "loop.example": { txt: ["v=spf1 include:loop.example -all"] }, "bad.example": { txt: ["v=spf1 ipv4:1.2.3.4 -all"] }, "none.example": { txt: ["hello"] }, "n.example": { txt: ["v=spf1 ?all"] },
    "lots.example": { txt: ["v=spf1 " + Array.from({ length: 12 }, (_x, i) => `a:h${i}.example`).join(" ") + " -all"] }, ...Object.fromEntries(Array.from({ length: 12 }, (_x, i) => [`h${i}.example`, { a: ["9.9.9.9"] }])), "void.example": { txt: ["v=spf1 a:q1.example a:q2.example a:q3.example -all"] },
  });
  const ask = async (ip: string, d: string, from = `ama@${d}`): Promise<string> => (await spf(dns, ip, from, "helo.example")).says;
  for (const ip of ["198.51.100.7", "203.0.113.9", "203.0.113.20", "2001:db8::20", "2001:db8:9::1"]) { assert.equal(await ask(ip, "x.example"), "pass", ip); assert.equal(await ask(ip, "re.example"), "pass", ip); }
  assert.equal(await ask("8.8.8.8", "x.example"), "softfail"); assert.equal(await ask("8.8.8.8", "two.example"), "error"); assert.equal(await ask("1.2.3.4", "ex.example", "shop-ama@ex.example"), "pass"); assert.equal(await ask("1.2.3.5", "ex.example"), "fail");
  for (const d of ["loop.example", "bad.example", "lots.example", "void.example"]) assert.equal(await ask("8.8.8.8", d), "error", d);
  assert.equal(await ask("8.8.8.8", "none.example"), "none"); assert.equal(await ask("8.8.8.8", "n.example"), "neutral"); await assert.rejects(() => spf(dnsOf({}, ["x.example"]), "8.8.8.8", "a@x.example", "h"), /no_answer/);
  // the standard's own examples (RFC 7208, 7.4)
  const q = { ip: [192, 0, 2, 3], ipText: "192.0.2.3", sender: "strong-bad@email.example.com", helo: "h" }, f = (s: string): string => fill(s, q, "email.example.com");
  assert.equal(f("%{s}"), "strong-bad@email.example.com"); assert.equal(f("%{d4}"), "email.example.com"); assert.equal(f("%{d1}"), "com"); assert.equal(f("%{dr}"), "com.example.email"); assert.equal(f("%{d2r}"), "example.email"); assert.equal(f("%{l-}"), "strong.bad"); assert.equal(f("%{lr-}"), "bad.strong"); assert.equal(f("%{l1r-}"), "strong"); assert.equal(f("%{ir}.%{v}._spf.%{d2}"), "3.2.0.192.in-addr._spf.example.com");
});
test("The address people see: only a proof for the same house counts", async () => {
  const dns = dnsOf({ "_dmarc.bank.example": { txt: ["v=DMARC1; p=reject; sp=quarantine"] }, "_dmarc.strict.example": { txt: ["v=DMARC1; p=quarantine; adkim=s; aspf=s"] }, "_dmarc.try.example": { txt: ["v=DMARC1; p=reject; t=y"] }, "_dmarc.city.example": { txt: ["v=DMARC1; p=none; psd=y"] }, "_dmarc.a.city.example": { txt: ["v=DMARC1; p=reject"] } });
  const ask = async (from: string, s: string, k: string[] = []): Promise<string> => { const r = await dmarc(dns, from, s, k); return `${r.says} ${r.policy}`; };
  assert.equal(await ask("bank.example", "bank.example"), "pass reject"); assert.equal(await ask("bank.example", "mail.bank.example"), "pass reject"); assert.equal(await ask("news.bank.example", "", ["bank.example"]), "pass quarantine");
  assert.equal(await ask("bank.example", "evil.example", ["evil.example"]), "fail reject"); assert.equal(await ask("bank.example", "notbank.example"), "fail reject"); assert.equal(await ask("strict.example", "mail.strict.example"), "fail quarantine"); assert.equal(await ask("try.example", ""), "fail quarantine");
  assert.equal(await ask("a.city.example", "b.city.example"), "fail reject", "neighbours under one public ending are strangers"); assert.equal(await ask("free.example", ""), "none none");
});
test("All together: a real email passes, a stranger with our name on top goes to spam even with proof of his own", async () => {
  const a = await newSeal("ama.example", "k1"), evil = await newSeal("evil.example", "e"), zone: Zone = { "k1._domainkey.ama.example": { txt: [a.record] }, "e._domainkey.evil.example": { txt: [evil.record] }, "evil.example": { txt: ["v=spf1 +all"] }, "ama.example": { txt: ["v=spf1 ip4:198.51.100.1 -all"] } };
  const raw = mail({ from: who("ama@ama.example") }), good = await prove(await sign(raw, [a.seal], T0), { ip: "198.51.100.1", helo: "mx.ama.example", from: "ama@ama.example" }, dnsOf(zone), T0);
  assert.deepEqual([good.spf, good.dkim, good.dmarc, good.seals], ["pass", "pass", "none", ["ama.example"]]);
  const fake = await sign(raw, [evil.seal], T0), p = await prove(fake, { ip: "9.9.9.9", helo: "evil.example", from: "x@evil.example" }, dnsOf(zone), T0); assert.deepEqual([p.spf, p.dkim], ["pass", "pass"]);
  const at = async (r: Uint8Array, from: string, q: typeof p): Promise<string> => judge((await toParcel(r, from, q, T0)).parcel, ["ama.example"]).why;
  assert.equal(await at(fake, "x@evil.example", p), "fake_ours"); assert.equal(await at(raw, "ama@ama.example", good), ""); assert.equal(await at(raw, "ama@ama.example", NO_PROOF), "fake_ours");
  const unsure = await prove(raw, { ip: "9.9.9.9", helo: "h", from: "ama@ama.example" }, dnsOf({ ...zone, "_dmarc.ama.example": { txt: ["v=DMARC1; p=reject"] } }, ["ama.example"]), T0); assert.equal(unsure.dmarc, "error");
  assert.equal(parts(bytes("A: 1\nB: 2\n\nbody")).fields.length, 2);
});
