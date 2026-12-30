import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { addName, addressesOf, armor, certOf, checkBeside, endOwn, endsAt, exportOwn, importOwn, lockFor, lockedFor, makeOwn, openWith, packet, packets, type Packet, readCert, readCerts, sealWith, spoken } from "../src/pgp.js";
import { bytes, text } from "./help.js";
const put = (p: string, x: string | Uint8Array): void => writeFileSync(p, typeof x === "string" ? bytes(x) : x);
const NOW = Date.now() - 60_000, code = (p: Promise<unknown>): Promise<string> => p.then(() => "no error", (e: { code?: string; message: string }) => e.code ?? e.message);

test("A key is made, an email is locked with it, and only its owner opens it", async () => {
  const eve = await makeOwn("Eve <Long>", "eve@out.example", NOW), ama = await makeOwn("Ama Mensah", "ama@bank.example", NOW), kofi = await makeOwn("Kofi", "kofi@bank.example", NOW), E = await readCert(certOf(eve), NOW), A = await readCert(certOf(ama), NOW);
  assert.deepEqual([addressesOf(E), E.names, endsAt(E), E.fp.length], [["eve@out.example"], ["Eve Long <eve@out.example>"], 0, 40]); assert.match(spoken(E.fp), /^([0-9A-F]{4} ){9}[0-9A-F]{4}$/); assert.ok(!eve.cert.includes(eve.parts[0]!.secret[0]!.slice(0, 20)));
  const said = "Größe 价格 4,000", box = await lockFor(bytes(said), [A, E], eve, NOW); assert.ok(!text(box).includes("4,000")); assert.deepEqual(lockedFor(box).length, 2);
  const o = await openWith(armor("MESSAGE", box), [kofi, ama], [E], NOW); assert.equal(text(o.data), said); assert.deepEqual([o.signed.state, o.signed.fp], ["good", E.fp]); assert.equal(text((await openWith(box, [eve], [], NOW)).data), said, "the writer can read it too"); assert.equal((await openWith(box, [ama], [], NOW)).signed.state, "unknown");
  assert.equal(await code(openWith(box, [kofi], [E], NOW)), "pgp_not_for_you"); for (const at of [box.length - 1, box.length - 40, box.length - 90]) { const bent = box.slice(); bent[at]! ^= 1; assert.equal(await code(openWith(bent, [ama], [E], NOW)), "pgp_changed"); }
  assert.equal((await openWith(await lockFor(bytes("x"), [A], null, NOW), [ama], [E], NOW)).signed.state, "none"); const big = new Uint8Array(9_000_000).fill(65); assert.equal((await openWith(await lockFor(big, [A], eve, NOW), [ama], [E], NOW)).data.length, big.length);
});
test("What the key's owner didn't sign is not believed, and a key that is over is not used", async () => {
  const eve = await makeOwn("Eve", "eve@out.example", NOW), bad = await makeOwn("Eve", "eve@out.example", NOW), two = await addName(eve, "Eve", "eve@home.example", NOW + 1000), T = await readCert(certOf(two), NOW + 2000); assert.deepEqual(addressesOf(T).sort(), ["eve@home.example", "eve@out.example"]); assert.equal(T.fp, (await readCert(certOf(eve), NOW)).fp);
  const a = certOf(eve), all = (l: Packet[]): Uint8Array => Uint8Array.from(l.flatMap((p) => [...packet(p.tag, p.body)])), mixed = all([...packets(a).slice(0, 3), ...packets(certOf(bad)).slice(3)]); const M = await readCert(mixed, NOW).catch(() => null); assert.ok(!M || M.subs.length === 0, "a strange part hung onto a key is left out"); if (M) assert.equal(sealWith(M, NOW), null);
  const over = await readCert(new Uint8Array(atob(await endOwn(eve, NOW + 5000)).split("").map((c) => c.charCodeAt(0))), NOW + 6000); assert.equal(over.gone, true); assert.equal(sealWith(over, NOW + 6000), null); assert.equal(await code(lockFor(bytes("x"), [over], null, NOW + 6000)), "pgp_key_over");
  for (const junk of ["", "hello", "-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nAAAA\n-----END PGP PUBLIC KEY BLOCK-----"]) assert.match(await code(readCert(junk, NOW)), /^pgp_/); for (let i = 0; i < 200; i++) { const x = a.slice(0, 1 + Math.floor(Math.random() * a.length)); x[Math.floor(Math.random() * x.length)]! ^= 1 << (i % 8); await readCerts(x, NOW).catch((e: { code?: string }) => assert.ok(e.code, String(e))); }
});
test("The key goes to another program and comes back, locked with the person's own words", async () => {
  const eve = await makeOwn("Eve", "eve@out.example", NOW), file = await exportOwn(eve, "blue door 7", NOW), back = await importOwn(file, "blue door 7", NOW); assert.deepEqual([back.cert, back.parts], [eve.cert, eve.parts]); assert.equal(await code(importOwn(file, "blue door 8", NOW)), "pgp_pass_wrong"); assert.equal(await code(importOwn(armor("PUBLIC KEY BLOCK", certOf(eve)), "x", NOW)), "pgp_not_private");
});
test("GnuPG and we understand each other: every kind of key, both ways, signed", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pgp-")), env = { ...process.env, GNUPGHOME: dir }, f = (n: string): string => join(dir, n), gpg = (...a: string[]): Uint8Array => execFileSync("gpg", ["--batch", "--yes", "--no-tty", "--quiet", "--pinentry-mode", "loopback", "--trust-model", "always", ...a], { env, stdio: ["ignore", "pipe", "pipe"] } as never) as unknown as Uint8Array;
  try {
    execFileSync("chmod", ["700", dir]); const eve = await makeOwn("Eve Long", "eve@out.example", NOW), E = await readCert(certOf(eve), NOW); put(f("eve.asc"), armor("PUBLIC KEY BLOCK", certOf(eve))); gpg("--import", f("eve.asc"));
    const list = text(gpg("--with-colons", "--list-keys", "eve@out.example")); assert.ok(list.includes(E.fp.toUpperCase())); assert.match(list, /^uid:-?[a-z]*:[^\n]*Eve Long <eve@out\.example>/m);
    const kinds: [string, string, string][] = [["rsa", "rsa2048", "rsa2048"], ["new", "ed25519", "cv25519"], ["p256", "nistp256", "nistp256"], ["p521", "nistp521", "nistp521"]];
    for (const [k, a, b] of kinds) {
      const at = `${k}@far.example`; gpg("--passphrase", "words", "--quick-gen-key", `Far ${k} <${at}>`, a, "cert,sign", "never"); const fp = /^fpr:::::::::([0-9A-F]{40})/m.exec(text(gpg("--with-colons", "--list-keys", at)))![1]!; gpg("--passphrase", "words", "--quick-add-key", fp, b, "encr", "1y");
      const F = await readCert(text(gpg("--armor", "--export", at)), Date.now()); assert.deepEqual([addressesOf(F), F.fp, F.subs.length], [[at], fp.toLowerCase(), 1], k); assert.ok(endsAt(F) > Date.now(), k);
      put(f("m"), armor("MESSAGE", await lockFor(bytes(`To ${k} 价格`), [F, E], eve, NOW))); assert.equal(text(gpg("--passphrase", "words", "--status-file", f("st"), "--decrypt", f("m"))), `To ${k} 价格`, k); assert.match(readFileSync(f("st"), "utf8"), /GOODSIG [0-9A-F]+ Eve Long/, k);
      put(f("p"), `From ${k} `.repeat(400)); gpg("--passphrase", "words", "--armor", "-u", at, "-r", "eve@out.example", "--sign", "--encrypt", "-o", f("c"), f("p")); const o = await openWith(readFileSync(f("c"), "utf8"), [eve], [F], Date.now()); assert.equal(text(o.data), `From ${k} `.repeat(400), k); assert.deepEqual([o.signed.state, o.signed.fp], ["good", F.fp], k);
      const mine = await importOwn(text(gpg("--passphrase", "words", "--armor", "--export-secret-keys", at)), "words", Date.now()); put(f("p2"), "To myself"); gpg("-r", at, "--encrypt", "-o", f("c2"), f("p2")); assert.equal(text((await openWith(readFileSync(f("c2")), [mine], [], Date.now())).data), "To myself", `${k}: a key brought over opens`);
      put(f("m2"), await lockFor(bytes("signed"), [E], mine, Date.now())); assert.equal((await openWith(readFileSync(f("m2")), [eve], [F], Date.now())).signed.state, "good", `${k}: and signs`); gpg("--passphrase", "words", "--armor", "-u", at, "--detach-sign", "-o", f("s"), f("p")); assert.equal((await checkBeside(readFileSync(f("p")), readFileSync(f("s"), "utf8"), [F], Date.now())).state, "good"); assert.equal((await checkBeside(bytes("other"), readFileSync(f("s"), "utf8"), [F], Date.now())).state, "bad");
    }
    put(f("priv.asc"), await exportOwn(eve, "blue door 7", NOW)); gpg("--passphrase", "blue door 7", "--import", f("priv.asc")); put(f("m3"), await lockFor(bytes("Home"), [E], null, NOW)); assert.equal(text(gpg("--passphrase", "blue door 7", "--decrypt", f("m3"))), "Home", "our key works in the other program");
  } finally { try { execFileSync("gpgconf", ["--kill", "all"], { env, stdio: "ignore" } as never); } catch { /* it was not running */ } await rm(dir, { recursive: true, force: true }); }
});
