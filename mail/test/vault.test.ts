import assert from "node:assert/strict";
import { test } from "node:test";
import { FileSql, MemoryBlobs } from "../hosts/node/store.js";
import { House } from "../hosts/node/house.js";
import { SmtpCarrier } from "../hosts/node/carrier.js";
import { SmtpServer } from "../hosts/node/smtp.js";
import { LockedBlobs, freshKey, openRing } from "../src/vault.js";
import type { Question } from "../src/letter.js";
import { T0, bytes, text, who, PASS } from "./help.js";
import { company, home, says, v } from "./home.js";

test("Everything stored lies under our own lock: a copy of the storage tells nothing, and one company's key opens nobody else's mail", async () => {
  const b = new MemoryBlobs(), k1 = freshKey(), k2 = freshKey(), ring = openRing(JSON.stringify({ now: "k1", k1 })), l = new LockedBlobs(b, ring), at = "co/bank/mail/a/1", said = "The price is 4,000";
  await Promise.all([l.put(at, bytes(said)), l.put("co/bank/mail/a/2", bytes(said)), l.put("co/shop/mail/a/1", bytes(said)), l.put("lists/x", bytes(said))]);
  for (const k of await b.list("")) assert.ok(!text((await b.get(k))!).includes("price"), k); assert.equal(text((await l.get(at))!), said); assert.equal(text((await l.get("lists/x"))!), said); assert.equal(await l.get("co/bank/none"), null);
  assert.deepEqual((await l.list("co/bank/")).sort(), [at, "co/bank/mail/a/2"], "the key itself is never listed as mail"); assert.ok(text((await b.get(at))!) !== text((await b.get("co/bank/mail/a/2"))!), "the same words never look the same");
  await b.put("co/shop/mail/a/9", (await b.get(at))!); await assert.rejects(() => l.get("co/shop/mail/a/9"), /vault_broken/); await b.put("co/bank/mail/a/3", (await b.get(at))!); await assert.rejects(() => l.get("co/bank/mail/a/3"), /vault_broken/);
  const bent = (await b.get(at))!.slice(); bent[20]! ^= 1; await b.put("co/bank/mail/a/4", bent); await assert.rejects(() => l.get("co/bank/mail/a/4"), /vault_broken/);
  await b.put("co/bank/mail/a/5", bytes("From before the lock")); assert.equal(text((await l.get("co/bank/mail/a/5"))!), "From before the lock"); await l.putNew(at, bytes("other")); assert.equal(text((await l.get(at))!), said);
  const next = new LockedBlobs(b, openRing(JSON.stringify({ now: "k2", k1, k2 }))); assert.equal(text((await next.get(at))!), said); const later = new LockedBlobs(b, openRing(JSON.stringify({ now: "k2", k2 }))); assert.equal(text((await later.get(at))!), said, "one look with both keys and the company's key lies under the new one"); await assert.rejects(() => later.get("co/shop/mail/a/1"), /vault_key_unknown/);
  const twin = new LockedBlobs(b, ring); await Promise.all([twin.put("co/new/1", bytes("a")), new LockedBlobs(b, ring).put("co/new/2", bytes("b"))]); assert.equal(text((await twin.get("co/new/2"))!), "b", "two at once make one key");
  await later.forget("bank"); await later.put("co/bank/mail/a/7", bytes("new")); await assert.rejects(() => later.get(at), /vault_broken/); await assert.rejects(() => openRing(JSON.stringify({ now: "k1", k1: "c2hvcnQ=" })), /vault_key_wrong/); await assert.rejects(() => new LockedBlobs(b, openRing("{}")).put("x", bytes("a")), /vault_key_wrong/);
});
test("An open line is seen, remembered and said; a company that asks for a locked line never sends over an open one", async () => {
  const got: string[] = [], server = new SmtpServer({ name: "mx.ama.example", post: { largest: 1e7, knows: async () => true, receive: async () => { got.push("mail"); return { ok: true, family: "f1" }; } } as never, now: () => T0, proof: async () => PASS }); let port = 0; try { port = await server.listen(); } catch { /* the test below says so */ }
  const dns = { txt: async () => [], mx: async () => [{ order: 10, host: "mx.ama.example" }], a: async () => ["127.0.0.1"], aaaa: async () => [] }, carrier = new SmtpCarrier({ name: "out.example", dns: dns as never, port, home: true, quiet: 5000 }); assert.equal(carrier.locks, true);
  const h = new House({ sql: () => new FileSql(":memory:"), blobs: new MemoryBlobs(), carrier, now: () => T0 }); h.registryHere.take("out.example", "out"); const c = h.companyHere("out"); c.addDomain("out.example"); c.addMailbox("eve", "eve@out.example", "Eve"); const box = h.mailboxHere("out", "eve");
  const send = async (subject: string): Promise<string[]> => { box.sendLetter(box.saveLetter("", { from: "eve@out.example", to: [who("ama@ama.example")], subject, text: "Hi" }, T0).id, { now: T0, who: "Eve", mine: ["eve@out.example"], undo: 0 }); await h.clock(T0); const m = box.list("sent").rows.find((r) => r.subject === subject)!; return box.trips(box.thread(m.thread)[0]!.id).map((t) => `${t.state} ${t.locked}${t.words === "no_lock" ? " no_lock" : ""}`); };
  try {
    assert.deepEqual(await send("One"), ["there false"]); assert.deepEqual(c.lines(["ama.example", "far.example"]), { "ama.example": false }); assert.deepEqual(c.openLines().map((x) => x.domain), ["ama.example"]);
    c.setLineRule({ must: "some", to: ["https://www.Other.example/x"] }); assert.deepEqual(c.lineRule(), { must: "some", to: ["other.example"] }); assert.deepEqual(await send("Two"), ["there false"]); const n = got.length; c.setLineRule({ must: "some", to: ["ama.example"] }); assert.deepEqual(await send("Three"), ["refused undefined no_lock"]); c.setLineRule({ must: "all", to: [] }); assert.deepEqual(await send("Four"), ["refused undefined no_lock"]); assert.equal(got.length, n, "nothing went out");
    assert.throws(() => c.setLineRule({ must: "some", to: [] }), /line_nobody/); assert.throws(() => c.setLineRule({ must: "some", to: ["no place"] }), /address_wrong/);
  } finally { await server.stop(200); }
});
test("The writer sees the lock before sending, and is asked when the last email there went over an open line", async () => {
  const x = home("own"), a = await company(x, "c1", "bank.example"), c = x.h.companyHere("c1"); c.linesSeen([{ domain: "far.example", locked: false }, { domain: "good.example", locked: true }], T0);
  assert.deepEqual(v(await x.ask("mail.lines", a.token, { box: a.box, to: ["Al@far.example", "b@good.example", "c@new.example", "d@bank.example", "half"] })), { "al@far.example": "open", "b@good.example": "locked", "c@new.example": "unknown", "d@bank.example": "house" });
  const id = v<{ id: string }>(await x.ask("letter.save", a.token, { box: a.box, letter: { from: "ama@bank.example", to: [who("al@far.example", "Al"), who("b@good.example")], subject: "Hi", text: "Hello" } })).id, q = v<Question[]>(await x.ask("letter.ask", a.token, { box: a.box, id })).filter((y) => y.ask === "open_line"); assert.deepEqual(q, [{ ask: "open_line", address: "al@far.example", count: 1 }]);
  assert.deepEqual(v(await x.ask("run.lines", a.token)), { rule: { must: "none", to: [] }, open: [{ domain: "far.example", at: T0 }], can: false, vault: false, full: true }); says(await x.ask("run.lines.set", a.token, { must: "all" }), "line_cannot"); x.w.safe = { lines: true, vault: true };
  v(await x.ask("run.lines.set", a.token, { must: "some", to: ["far.example"] })); assert.deepEqual(v<{ rule: unknown; vault: boolean }>(await x.ask("run.lines", a.token)).rule, { must: "some", to: ["far.example"] }); assert.ok(v<{ rows: { what: string }[] }>(await x.ask("run.record", a.token)).rows.some((d) => d.what === "run.lines.set"));
});
