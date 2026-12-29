import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Socket } from "node:net";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prove } from "../src/proof.js";
import { SmtpCarrier, dotted } from "../hosts/node/carrier.js";
import { SmtpServer } from "../hosts/node/smtp.js";
import { FileSql, MemoryBlobs } from "../hosts/node/store.js";
import { House } from "../hosts/node/house.js";
import { Outbox, type Answer, type Load } from "../src/outbox.js";
import { apart, noLetter, questions, type Letter } from "../src/letter.js";
import { checkSeals, newSeal } from "../src/dkim.js";
import { readMail } from "../src/mime.js";
import type { Dns } from "../src/dns.js";
import { PASS, T0, bytes, mail, text, who } from "./help.js";

const MIN = 60_000, DAY = 86_400_000;
type Carry = (l: Load, raw: Uint8Array) => Promise<Answer[]>;
const yes = (l: Load): Answer[] => l.to.map((address) => ({ address, how: "there", code: 250, words: "OK" }));
function home(carry: Carry = async (l) => yes(l), more: Partial<ConstructorParameters<typeof House>[0]> = {}): { h: House; blobs: MemoryBlobs; clock: { now: number }; alerts: string[] } {
  const blobs = new MemoryBlobs(), clock = { now: T0 }, alerts: string[] = [], h = new House({ sql: () => new FileSql(":memory:"), blobs, carrier: { carry }, now: () => clock.now, alert: async (_c, b, f) => { alerts.push(`${b}:${f}`); }, ...more });
  h.registryHere.take("ama.example", "ama"); const c = h.companyHere("ama"); c.addDomain("ama.example"); for (const [id, a, n] of [["ama", "ama@ama.example", "Ama Mensah"], ["kofi", "kofi@ama.example", "Kofi"]] as const) c.addMailbox(id, a, n);
  return { h, blobs, clock, alerts };
}
const write = (l: Partial<Letter>): Partial<Letter> => ({ from: "ama@ama.example", subject: "Offer", text: "Good morning", ...l });
const go = { now: T0, who: "Ama", mine: ["ama@ama.example"], free: ["ama.example"] };

test("Drafts: saved as you write, and two devices never write over each other", () => {
  const b = home().h.mailboxHere("ama", "ama"), a = b.saveLetter("", write({ text: "one" }), T0), two = b.saveLetter(a.id, write({ text: "one two" }), T0 + 1, a.version); assert.deepEqual([two.version, two.split], [2, false]);
  const other = b.saveLetter(a.id, write({ text: "from the phone" }), T0 + 2, a.version); assert.equal(other.split, true); assert.notEqual(other.id, a.id); assert.equal(b.letter(a.id)!.letter.text, "one two"); assert.equal(b.letter(other.id)!.letter.text, "from the phone"); assert.equal(b.letters("draft").length, 2);
  b.dropLetter(other.id, T0 + 3); assert.equal(b.letters("draft").length, 1);
});
test("Sending: called back in time it is a draft again; then it leaves once, sealed, without the hidden names", async () => {
  const out: { l: Load; raw: string }[] = [], s = await newSeal("ama.example", "k1"), { h, blobs } = home(async (l, raw) => { out.push({ l, raw: text(raw) }); return yes(l); }, { seals: async (_c, d) => d === "ama.example" ? [s.seal] : [] }), b = h.mailboxHere("ama", "ama");
  const { id } = b.saveLetter("", write({ to: [who("kofi@ama.example"), who("eve@out.example", "Eve")], cc: [who("bob@out.example")], bcc: [who("boss@secret.example")] }), T0);
  const sent = b.sendLetter(id, { ...go, undo: 10 }); assert.equal(sent.due, T0 + 10_000); assert.equal(b.sendLetter(id, go).due, sent.due, "asked twice"); await h.clock(T0 + 9_000); assert.equal(out.length, 0);
  assert.ok(b.callBack(id, T0 + 9_000)); await h.clock(T0 + 60_000); assert.equal(out.length, 0); assert.equal(b.letter(id)!.state, "draft"); assert.deepEqual(b.left(T0, { day: 50, month: 500 }), { day: 50, month: 500 });
  b.sendLetter(id, { ...go, now: T0 + MIN }); await h.clock(T0 + 2 * MIN); await h.clock(T0 + 3 * MIN); assert.equal(b.callBack(id, T0 + 3 * MIN), false); assert.equal(b.letter(id), null);
  assert.deepEqual(out.map((o) => [o.l.domain, o.l.to, o.l.from]).sort(), [["out.example", ["bob@out.example", "eve@out.example"], "ama@ama.example"], ["secret.example", ["boss@secret.example"], "ama@ama.example"]]);
  for (const o of out) { assert.doesNotMatch(o.raw, /secret|^[\w-]*bcc:/im); assert.equal((await checkSeals(bytes(o.raw), { txt: async (n: string) => n === "k1._domainkey.ama.example" ? [s.record] : [] } as unknown as Dns, T0)).seals[0]!.ok, true); }
  const row = b.list("sent").rows[0]!, m = b.thread(row.thread)[0]!; assert.deepEqual(b.trips(m.id).map((t) => [t.address, t.state, t.hidden]), [["bob@out.example", "there", false], ["eve@out.example", "there", false], ["kofi@ama.example", "there", false], ["boss@secret.example", "there", true]]);
  assert.equal(h.mailboxHere("ama", "kofi").list("inbox").rows.length, 1, "a colleague has it without leaving the house"); assert.equal(h.mailboxHere("ama", "kofi").trips(m.id).length, 0); assert.equal([...blobs.kept.keys()].filter((k) => k.includes("/out/")).length, 0);
});
test("Sending later, files, answers: files go with the email and are cleaned away, and the conversation holds together", async () => {
  const out: string[] = [], { h, blobs } = home(async (l, raw) => { out.push(text(raw)); return yes(l); }), b = h.mailboxHere("ama", "ama"), k = h.keeper("ama", "main");
  await h.post.receive({ from: "eve@out.example", to: ["ama@ama.example"], raw: mail({ from: who("eve@out.example", "Eve"), subject: "Price?", mid: "q1@out.example" }), proof: PASS, at: T0 }); const q = b.message(b.search("price", { now: T0 }).rows[0]!.id)!;
  const key = await k.saveFile(bytes("%PDF price list")), { id } = b.saveLetter("", write({ to: [who("eve@out.example")], subject: "Re: Price?", answers: q.id, refs: [q.info.mid], files: [{ key, name: "Preise für Eve.pdf", type: "application/pdf", size: 15 }] }), T0);
  assert.throws(() => b.sendLetter(id, { ...go, at: T0 - 1 }), /time_past/); b.sendLetter(id, { ...go, at: T0 + DAY }); assert.equal(b.letters("waiting").length, 1); await h.clock(T0 + DAY - MIN); assert.equal(out.length, 0); await h.clock(T0 + DAY + MIN); assert.equal(out.length, 1);
  const m = readMail(bytes(out[0]!)); assert.equal(m.files[0]!.name, "Preise für Eve.pdf"); assert.deepEqual(m.refs, ["q1@out.example"]); assert.equal(b.thread(q.thread).length, 2); assert.equal(b.message(q.id)!.answered, true); assert.equal(await k.readFile(key), null); assert.equal([...blobs.kept.keys()].some((x) => x.includes("/files/")), false);
  assert.equal(await h.keeper("other", "main").readFile(key), null);
});
test("Sending: not in somebody else's name, not to nobody, not past the limit; colleagues cost nothing", () => {
  const b = home().h.mailboxHere("ama", "ama"), send = (l: Partial<Letter>, x = {}): unknown => b.sendLetter(b.saveLetter("", write(l), T0).id, { ...go, limits: { day: 3, month: 4 }, ...x });
  assert.throws(() => send({ from: "boss@ama.example", to: [who("a@x.example")] }), /from_not_yours/); assert.throws(() => send({}), /nobody/); assert.throws(() => send({ to: [who("not an address")] }), /address_wrong/); assert.throws(() => send({ to: Array.from({ length: 501 }, (_x, i) => who(`a${i}@x.example`)) }), /people_too_many/);
  send({ to: [who("a@x.example"), who("b@x.example"), who("kofi@ama.example")] }); assert.throws(() => send({ to: [who("c@x.example"), who("d@x.example")] }), /day_full/); send({ to: [who("kofi@ama.example")] }); send({ to: [who("c@x.example")] });
  assert.throws(() => send({ to: [who("d@x.example"), who("e@x.example")] }, { now: T0 + DAY }), /month_full/); send({ to: [who("d@x.example")] }, { now: T0 + DAY });
});
test("The way out: tries again more slowly for five days, then says why; a refusal brings the conversation back", async () => {
  let n = 0; const times: number[] = [], { h, clock, alerts } = home(async (l) => { n++; times.push(clock.now); return l.to.map((address) => address.startsWith("slow") ? { address, how: "later" as const, code: 451, words: "Please wait" } : { address, how: "never" as const, code: 550, words: "No such\r\nperson" }); }), b = h.mailboxHere("ama", "ama");
  b.sendLetter(b.saveLetter("", write({ to: [who("slow@x.example"), who("gone@x.example")] }), T0).id, { ...go, undo: 0 }); await h.clock(T0); const id = b.thread(b.list("sent").rows[0]!.thread)[0]!.id;
  assert.deepEqual(b.trips(id).map((t) => [t.address, t.state, t.code, t.words]), [["gone@x.example", "refused", 550, "No such person"], ["slow@x.example", "going", 0, ""]]); assert.deepEqual([b.list("inbox").rows.length, b.list("inbox").rows[0]?.unread], [1, 1]); assert.equal(alerts.length, 1);
  assert.deepEqual([b.list("out").rows.length, b.counts().unread["out"]], [1, 1], "still on its way stands under Outbox");
  for (clock.now = T0; clock.now < T0 + 6 * DAY; clock.now += 10 * MIN) { await h.clock(clock.now); if (clock.now === T0 + 9 * 3_600_000) assert.equal(b.trips(id)[1]!.state, "late"); }
  assert.deepEqual(b.trips(id)[1]!.state, "refused"); assert.ok(n > 20 && n < 60, String(n)); assert.ok(times[times.length - 1]! < T0 + 5 * DAY + 1); assert.equal(alerts.length, 2); assert.deepEqual([b.list("out").rows.length, b.counts().unread["out"]], [0, 0]);
});
test("The way out: a stop at any moment never sends a second email, and never loses one", async () => {
  for (let cut = 1; cut <= 40; cut++) {
    let calls = 0, armed = true; const got: string[] = [], fails = (): void => { if (armed && ++calls === cut) { armed = false; throw new Error("stopped"); } };
    const { h, blobs, clock } = home(async (l) => { got.push(l.to.join()); return yes(l); }), b = h.mailboxHere("ama", "ama"), put = blobs.put.bind(blobs), get = blobs.get.bind(blobs), del = blobs.del.bind(blobs); blobs.put = async (k, x) => { fails(); await put(k, x); fails(); }; blobs.get = async (k) => { fails(); return get(k); }; blobs.del = async (k) => { fails(); await del(k); fails(); };
    b.sendLetter(b.saveLetter("", write({ to: [who("eve@out.example"), who("kofi@ama.example")] }), T0).id, { ...go, undo: 0 });
    for (let i = 0; i < 8; i++) { clock.now = T0 + i * 20 * MIN; try { await h.clock(clock.now); } catch (e) { assert.match(String(e), /stopped/); } }
    assert.deepEqual(got, ["eve@out.example"], `cut ${cut}`); assert.equal(h.mailboxHere("ama", "kofi").counts().emails, 1, `cut ${cut}`); assert.equal(b.counts().emails, 1); assert.ok(b.trips(b.thread(b.list("sent").rows[0]!.thread)[0]!.id).every((t) => t.state === "there"), `cut ${cut}`);
  }
});
test("The way out: two workers never carry the same load, and the same key is written down once", () => {
  const o = new Outbox(new FileSql(":memory:")), x = { key: "k", mailbox: "a", from: "a@a.example", to: ["b@b.example", "c@c.example", "b@b.example"], raw: "r", size: 1 }; assert.ok(o.add(x, T0)); assert.ok(!o.add(x, T0));
  assert.equal(o.take(T0).length, 2); assert.equal(o.take(T0).length, 0); assert.equal(o.take(T0 + 16 * MIN).length, 2, "after a stop it goes on"); assert.equal(o.nextWake(), T0 + 31 * MIN);
});
const dnsHome = (ports: Record<string, string>): Dns => ({ txt: async () => [], aaaa: async () => [], a: async (n) => n in ports ? ["127.0.0.1"] : [], mx: async (n) => n === "none.example" ? [{ host: ".", order: 0 }] : n === "gone.example" ? [] : [{ host: `mx.${n}`, order: 10 }] });
test("Carrier: from our server to another of ours over a real line, dots and large emails arrive exactly", async () => {
  const there = home(), server = new SmtpServer({ name: "mx.ama.example", post: there.h.post, now: () => T0 }), port = await server.listen(), c = new SmtpCarrier({ name: "out.test", dns: dnsHome({ "mx.ama.example": "" }), port, home: true, quiet: 5000 });
  const raw = mail({ from: who("eve@out.example"), text: "x" }), odd = new Uint8Array([...raw, ...bytes("\r\n.\r\n..two\nlone line end\r\n.last"), ...new Uint8Array(3_000_000).fill(65)]), load = (to: string[], domain = "ama.example"): Load => ({ out: 1, key: "k", from: "eve@out.example", raw: "", domain, to });
  const a = await c.carry(load(["ama@ama.example", "nobody@ama.example"]), odd); assert.deepEqual(a.map((x) => [x.address, x.how, x.code]), [["ama@ama.example", "there", 250], ["nobody@ama.example", "never", 550]]);
  const m = there.h.mailboxHere("ama", "ama").search("from:eve in:all", { now: T0 }).rows[0] ?? there.h.mailboxHere("ama", "ama").thread(1)[0]!, kept = text((await there.h.keeper("ama", "main").read(m.raw))!); assert.ok(kept.includes("\r\n.\r\n..two\r\nlone line end\r\n.last" + "A".repeat(100))); await server.stop(200);
  const off = await c.carry(load(["ama@ama.example"]), raw); assert.equal(off[0]!.how, "later"); assert.equal((await c.carry(load(["a@none.example"], "none.example"), raw))[0]!.how, "never"); assert.equal((await c.carry(load(["a@gone.example"], "gone.example"), raw))[0]!.how, "never");
  assert.equal((await new SmtpCarrier({ name: "o", dns: dnsHome({ "mx.ama.example": "" }), port }).carry(load(["ama@ama.example"]), raw))[0]!.words, "no_way_there", "never to a machine inside our own house"); assert.equal(text(dotted(bytes("a\r\n.b"))), "a\r\n..b\r\n.\r\n"); assert.equal(text(dotted(bytes("a\r\n"))), "a\r\n.\r\n");
});
test("Carrier: bad servers. Silence, a cut line, strange words, endless words: always an honest answer, never a hang", async () => {
  const run = async (f: (s: Socket, line: string, n: number) => void, hello = "220 hi\r\n"): Promise<Answer[]> => {
    const s = createServer({}, (k) => { let n = 0; k.on("error", () => undefined); if (hello) k.write(hello); k.on("data", (b) => { for (const l of text(b).split("\r\n").filter(Boolean)) f(k, l, n++); }); }), port = await new Promise<number>((r) => { s.listen(0, "127.0.0.1", () => { r(s.address().port); }); });
    const a = await new SmtpCarrier({ name: "o", dns: dnsHome({ "mx.b.example": "" }), port, home: true, quiet: 300 }).carry({ out: 1, key: "k", from: "a@a.example", raw: "", domain: "b.example", to: ["x@b.example", "y@b.example"] }, mail({ from: who("a@a.example") })); s.close(); return a;
  };
  const polite = (after: (s: Socket, l: string) => void) => (s: Socket, l: string): void => { if (/^EHLO/.test(l)) s.write("250-b\r\n250 SIZE 100000\r\n"); else if (/^MAIL/.test(l)) s.write("250 ok\r\n"); else if (/^RCPT TO:<x/.test(l)) s.write("250 ok\r\n"); else if (/^RCPT/.test(l)) s.write("452 later\r\n"); else after(s, l); }, how = (a: Answer[]): string[] => a.map((x) => x.how);
  assert.deepEqual(how(await run(() => undefined, "")), ["later", "later"]); assert.deepEqual(how(await run((s) => { s.destroy(); })), ["later", "later"]); assert.deepEqual(how(await run(() => undefined, "hello there\r\n")), ["later", "later"]); assert.deepEqual(how(await run((s) => { s.write("250-x\r\n".repeat(40_000)); })), ["later", "later"]);
  assert.deepEqual(how(await run(polite((s, l) => { if (l === "DATA") s.write("354 go\r\n"); else if (l === ".") s.write("250 taken\r\n"); }))), ["there", "later"]); assert.deepEqual(how(await run(polite((s, l) => { if (l === "DATA") s.write("354 go\r\n"); else if (l === ".") s.write("554 spam\r\n"); }))), ["never", "later"]);
  assert.deepEqual(how(await run(polite((s, l) => { if (l === "DATA") s.write("354 go\r\n"); else if (l === ".") s.destroy(); }))), ["later", "later"]); assert.deepEqual(how(await run(() => undefined, "554 go away\r\n")), ["later", "later"]);
});
test("Questions before it goes: a forgotten file, a name one letter away, a stranger, everybody", () => {
  const people = [{ address: "ama.mensah@bank.example", went: 40 }, { address: "eve@out.example", went: 3 }], ask = (l: Partial<Letter>): string[] => questions({ ...noLetter(), subject: "Hi", text: "Hello", ...l }, { ours: ["ama.example"], people, fileWords: ["attached", "anhang", "附件"] }).map((q) => q.ask + (q.near ? ":" + q.near : ""));
  assert.deepEqual(ask({ to: [who("eve@out.example")] }), []); assert.deepEqual(ask({ to: [who("ama.mensha@bank.example")] }), ["look_alike:ama.mensah@bank.example"]); assert.deepEqual(ask({ to: [who("new@far.example")] }), ["first_time"]); assert.deepEqual(ask({ to: [who("eve@out.example"), who("kofi@ama.example")] }), ["outside"]);
  assert.deepEqual(ask({ to: [who("eve@out.example")], text: "See attached." }), ["file_forgotten"]); assert.deepEqual(questions({ ...noLetter(), subject: "Hi", to: [who("eve@out.example")], text: "Voir la pièce-jointe, merci." }, { ours: [], people, fileWords: ["pièce-jointe"] }).map((q) => q.ask), ["file_forgotten"]); assert.deepEqual(ask({ to: [who("eve@out.example")], text: "ok\n> see attached" }), []); assert.deepEqual(ask({ to: [who("eve@out.example")], text: "请看附件" }), ["file_forgotten"]); assert.deepEqual(ask({ to: [who("eve@out.example")], text: "unattached" }), []); assert.deepEqual(ask({ to: [who("eve@out.example")], subject: " ", text: "" }), ["subject_empty", "empty"]);
  assert.equal(apart("ab", "ba"), 1); assert.equal(apart("abc", "abd"), 1); assert.equal(apart("abc", "ab"), 1); assert.equal(apart("abcd", "badc"), 3);
});
test("Two of our servers over a locked line: sealed on one side, checked on the other; a domain that asks for a real lock gets one", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mail-")), at = (f: string): string => join(dir, f); execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=mx.ama.example", "-keyout", at("k"), "-out", at("c")], { stdio: "ignore" });
  const tls = { key: readFileSync(at("k"), "utf8"), cert: readFileSync(at("c"), "utf8") }; await rm(dir, { recursive: true, force: true });
  const s = await newSeal("out.example", "k1", "ed25519-sha256"), zone: Record<string, string[]> = { "k1._domainkey.out.example": [s.record], "out.example": ["v=spf1 ip4:127.0.0.1 -all"], "_dmarc.out.example": ["v=DMARC1; p=reject"] }, dns: Dns = { ...dnsHome({ "mx.ama.example": "" }), txt: async (n) => zone[n] ?? [] };
  const there = home(), locks: boolean[] = [], server = new SmtpServer({ name: "mx.ama.example", post: there.h.post, tls, now: () => T0, proof: (c, raw) => { locks.push(c.tls); return prove(raw, c, dns, T0); } }), port = await server.listen();
  const from = (mustLock: boolean): House => { const h = new House({ sql: () => new FileSql(":memory:"), blobs: new MemoryBlobs(), carrier: new SmtpCarrier({ name: "out.example", dns, port, home: true, quiet: 5000, mustLock: () => mustLock }), seals: async () => [s.seal], now: () => T0 }); h.registryHere.take("out.example", "out"); const c = h.companyHere("out"); c.addDomain("out.example"); c.addMailbox("eve", "eve@out.example", "Eve"); return h; };
  const send = async (h: House): Promise<string[]> => { const b = h.mailboxHere("out", "eve"); b.sendLetter(b.saveLetter("", { from: "eve@out.example", to: [who("ama@ama.example")], subject: "Größe 价格", text: "A line\n.\n.dot" }, T0).id, { now: T0, who: "Eve", mine: ["eve@out.example"], undo: 0 }); await h.clock(T0); return b.trips(b.thread(b.list("sent").rows[0]!.thread)[0]!.id).map((t) => t.state + (t.locked === undefined ? "" : t.locked ? " locked" : " open")); };
  try {
    assert.deepEqual(await send(from(false)), ["there locked"]); assert.deepEqual(locks, [true]); const m = there.h.mailboxHere("ama", "ama").thread(there.h.mailboxHere("ama", "ama").list("inbox").rows[0]!.thread)[0]!;
    assert.deepEqual([m.subject, m.info.proof.spf, m.info.proof.dkim, m.info.proof.dmarc, m.info.proof.seals], ["Größe 价格", "pass", "pass", "pass", ["out.example"]]); assert.deepEqual([m.info.proof.locked, m.info.by], [true, "out.example"], "the email remembers that its way was locked, and who handed it over"); assert.deepEqual(await send(from(true)), ["going"], "a certificate nobody vouches for is not a real lock"); assert.equal(locks.length, 1);
  } finally { await server.stop(200); }
});
test("Sending: an email that waits while the key is changed leaves with the new one; without a key it waits, and nothing is lost", async () => {
  const one = await newSeal("ama.example", "k1"), two = await newSeal("ama.example", "k2"), got: string[] = []; let now = [one.seal], none = false, busy = true;
  const { h, clock } = home(async (l, raw) => { if (busy) return l.to.map((address) => ({ address, how: "later", code: 451, words: "later" })); got.push(text(raw)); return yes(l); }, { seals: async () => { if (none) throw new Error("no key just now"); return now; } }), b = h.mailboxHere("ama", "ama");
  const { id } = b.saveLetter("", write({ to: [who("eve@out.example"), who("bob@far.example")] }), T0); b.sendLetter(id, go); await h.clock(clock.now += MIN); assert.equal(got.length, 0); now = [two.seal]; none = true; busy = false; await h.clock(clock.now += DAY / 4); assert.equal(got.length, 0); none = false; await h.clock(clock.now += DAY / 4);
  assert.equal(got.length, 2); const dns = { txt: async (n: string) => n === "k2._domainkey.ama.example" ? [two.record] : [] } as unknown as Dns; for (const raw of got) { assert.equal(raw.match(/^DKIM-Signature:/gm)!.length, 1); assert.equal((await checkSeals(bytes(raw), dns, clock.now)).seals[0]!.ok, true); }
});
