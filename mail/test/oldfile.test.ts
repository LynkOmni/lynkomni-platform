import { test } from "node:test";
import assert from "node:assert/strict";
import { findOld, folderOf, Pour, readText, zipIn, type Found, type Inside, type PourHost, type Pouring } from "../app/oldfile.js";
import { unpacked } from "../src/bring.js";
import { bytes, text } from "./help.js";

const blob = (s: string | Uint8Array): Blob => new Blob([(typeof s === "string" ? bytes(s) : s) as BlobPart]);
const all = async (f: Inside): Promise<string> => { let s = ""; for await (const b of f.open()) s += text(b); return s; };
async function squeezed(b: Uint8Array): Promise<Uint8Array> { const r = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw")); return new Uint8Array(await new Response(r).arrayBuffer()); }
/** A zip made here, small or in the form for more than four gigabytes. */
async function zip(l: { name: string; body: string; how?: number; locked?: boolean }[], large = false): Promise<Uint8Array> {
  const out: Uint8Array[] = [], dir: Uint8Array[] = []; let at = 0; const put = (to: Uint8Array[], n: number, f: (d: DataView) => void, ...more: Uint8Array[]): number => { const b = new Uint8Array(n); f(new DataView(b.buffer)); to.push(b, ...more); return n + more.reduce((a, x) => a + x.length, 0); }, big = (d: DataView, p: number, v: number): void => { d.setUint32(p, v % 2 ** 32, true); d.setUint32(p + 4, Math.floor(v / 2 ** 32), true); };
  let size = 0; for (const { name, body, how = 8, locked } of l) { const n = bytes(name), raw = bytes(body), b = how === 8 ? await squeezed(raw) : raw, from = at; at += put(out, 30, (d) => { d.setUint32(0, 0x04034b50, true); d.setUint16(8, how, true); d.setUint16(26, n.length, true); }, n, b);
    const x = new Uint8Array(large ? 28 : 0); if (large) { const d = new DataView(x.buffer); d.setUint16(0, 1, true); d.setUint16(2, 24, true); big(d, 4, raw.length); big(d, 12, b.length); big(d, 20, from); }
    size += put(dir, 46, (d) => { d.setUint32(0, 0x02014b50, true); d.setUint16(8, locked ? 1 : 0, true); d.setUint16(10, how, true); d.setUint32(20, large ? 0xffffffff : b.length, true); d.setUint32(24, large ? 0xffffffff : raw.length, true); d.setUint16(28, n.length, true); d.setUint16(30, x.length, true); d.setUint32(42, large ? 0xffffffff : from, true); }, n, x); }
  const start = at; if (large) { const e = start + size; put(dir, 56, (d) => { d.setUint32(0, 0x06064b50, true); big(d, 32, l.length); big(d, 40, size); big(d, 48, start); }); put(dir, 20, (d) => { d.setUint32(0, 0x07064b50, true); big(d, 8, e); }); }
  put(dir, 22, (d) => { d.setUint32(0, 0x06054b50, true); d.setUint16(10, large ? 0xffff : l.length, true); d.setUint32(12, large ? 0xffffffff : size, true); d.setUint32(16, large ? 0xffffffff : start, true); }); return new Uint8Array(await new Blob([...out, ...dir] as BlobPart[]).arrayBuffer());
}
const letter = (n: number): string => `From x@old.example Mon Jan  5 10:00:00 2026\nFrom: X <x@old.example>\nSubject: Number ${n}\nMessage-ID: <${n}@old.example>\n\nHello ${n}\n\n`;
const box = (n: number): string => Array.from({ length: n }, (_x, i) => letter(i + 1)).join("");

test("A zip is read on the device, small or enormous in form; what is locked or packed in a rare way is counted, never guessed", async () => {
  for (const large of [false, true]) { const z = await zipIn(blob(await zip([{ name: "Takeout/Mail/Inbox.mbox", body: box(3) }, { name: "Takeout/Contacts/Grüße.vcf", body: "BEGIN:VCARD", how: 0 }, { name: "secret.eml", body: "x", locked: true }, { name: "odd.eml", body: "x", how: 12 }, { name: "Folder/", body: "", how: 0 }], large))); assert.ok(z); assert.deepEqual(z.files.map((f) => [f.path, f.size]), [["Takeout/Mail/Inbox.mbox", box(3).length], ["Takeout/Contacts/Grüße.vcf", 11]]); assert.equal(z.shut, 2); assert.equal(await all(z.files[0]!), box(3)); assert.equal(await all(z.files[1]!), "BEGIN:VCARD"); }
  const whole = await zip([{ name: "a.eml", body: "x" }]); assert.equal(await zipIn(blob(whole.subarray(0, whole.length - 30))), null, "half a download is not a zip"); assert.equal(await zipIn(blob("")), null); assert.equal(await zipIn(blob("no zip at all, only words that go on for a while")), null);
});
test("Every kind of saved file is known by its name or its beginning, and what isn't mail stays out", async () => {
  const f = await findOld([["Inbox.mbox", box(1)], ["Sent", box(1)], ["Notes", "just words"], ["one.EML", "Subject: a\n\nb"], ["people.vcf", "BEGIN:VCARD"], ["list.csv", "Name,E-mail 1 - Value\nA,a@old.example"], ["sums.csv", "a,b\n1,2"], ["dates.ics", "BEGIN:VCALENDAR"], ["old.pst", "!BDN"], ["Inbox.msf", "From x"], ["photo.jpg", "From x"], [".DS_Store", "From x"], ["empty.eml", ""]].map(([name, s]) => ({ name: name!, blob: blob(s!) })));
  assert.deepEqual(f.mail.map((x) => [x.f.path, x.kind]), [["Inbox.mbox", "mbox"], ["Sent", "mbox"], ["one.EML", "eml"]]); assert.deepEqual(f.contacts.map((x) => x.path), ["people.vcf", "list.csv"]); assert.equal(f.calendar.length, 1); assert.equal(f.outlook, 1); assert.equal(f.size, box(1).length * 2 + 13);
  const torn = await findOld([{ name: "takeout.zip", blob: blob("half") }]); assert.equal(torn.shut, 1); assert.equal(torn.mail.length, 0);
});
test("Folders keep the names they had in the old program", () => {
  assert.deepEqual(folderOf("Takeout/Mail/All mail Including Spam and Trash.mbox", "mbox"), ["All mail Including Spam and Trash"]); assert.deepEqual(folderOf("Mail/Clients.sbd/Orders", "mbox"), ["Clients", "Orders"]); assert.deepEqual(folderOf("Clients.mbox/mbox", "mbox"), ["Clients"]); assert.deepEqual(folderOf("Clients.mbox/Messages/12.emlx", "emlx"), ["Clients"]); assert.deepEqual(folderOf("a.eml", "eml"), []); assert.deepEqual(folderOf("Inbox.mbox", "mbox"), ["Inbox"]);
  assert.equal(readText(new Uint8Array([0x47, 0x72, 0xfc, 0xdf, 0x65])), "Grüße"); assert.equal(readText(new Uint8Array([0xff, 0xfe, 0x41, 0])).replace("\ufeff", ""), "A"); assert.equal(readText(bytes("Grüße")), "Grüße");
});
const found = (name: string, s: string): Promise<Found> => findOld([{ name, blob: blob(s) }]);
class Up implements PourHost { got: number[] = []; counts: number[] = []; states: string[] = []; faults: string[] = []; before: (() => void) | null = null; ended = -1; waited: number[] = [];
  async pour(_id: string, b: Uint8Array, n: number): Promise<{ v?: unknown; error?: string }> { this.before?.(); const x = this.faults.shift(); if (x === "gone") throw new Error("the line broke"); if (x) return { error: x }; for (const { raw } of unpacked(b)!) this.got.push(Number(/Number (\d+)/.exec(text(raw))![1])); this.counts.push(n); return { v: { got: this.got.length, same: 0, bad: 0 } }; }
  async end(_id: string, bad: number): Promise<{ v?: unknown }> { this.ended = bad; return { v: { bad } }; } tell(p: Pouring): void { if (this.states.at(-1) !== p.state) this.states.push(p.state); } async wait(ms: number): Promise<void> { this.waited.push(ms); } }
const upTo = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_x, i) => a + i);
test("Two hundred and thirty emails go up a hundred at a time, a broken line is waited for, and each goes up once", async () => {
  const h = new Up(); h.faults = ["offline", "gone", "please_wait"]; const e = await new Pour(await found("Inbox.mbox", box(230)), h, "m1", "Inbox.mbox").run(); assert.equal(e.state, "done"); assert.equal(e.done, e.size); assert.deepEqual(h.got, upTo(1, 230)); assert.deepEqual(h.counts, [100, 200, 230]); assert.deepEqual(h.waited, [1000, 2000, 4000]); assert.deepEqual(h.states, ["waits", "going", "done"]); assert.equal(h.ended, 0);
});
test("Held, it waits and goes on; chosen again another day, it begins after what is up already", async () => {
  const h = new Up(), p = new Pour(await found("Inbox.mbox", box(230)), h, "m1", "x"); let once = false; h.before = () => { if (!once) { once = true; p.hold(); setTimeout(() => p.goOn(), 20); } }; assert.equal((await p.run()).state, "done"); assert.deepEqual(h.got, upTo(1, 230)); assert.ok(h.states.includes("stopped"));
  const again = new Up(); await new Pour(await found("Inbox.mbox", box(230)), again, "m1", "x", 200).run(); assert.deepEqual(again.got, upTo(201, 230)); assert.deepEqual(again.counts, [230]);
  const left = new Up(), q = new Pour(await found("Inbox.mbox", box(230)), left, "m1", "x"); left.before = () => q.stop(); assert.equal((await q.run()).state, "stopped"); assert.equal(left.ended, -1); assert.ok(left.got.length <= 100);
});
test("A refusal ends it and is kept with its reason; a file that breaks off is counted and the rest comes", async () => {
  const h = new Up(); h.faults = ["full"]; const e = await new Pour(await found("Inbox.mbox", box(5)), h, "m1", "x").run(); assert.equal(e.state, "failed"); assert.equal(e.error?.error, "full"); assert.equal(h.ended, -1);
  const f = await found("Inbox.mbox", box(2)); f.mail.unshift({ kind: "eml", f: { path: "torn.eml", size: 10, open: async function* () { throw new Error("zip_broken"); } } }); const b = new Up(), d = await new Pour(f, b, "m2", "x").run(); assert.equal(d.state, "done"); assert.equal(d.bad, 1); assert.deepEqual(b.got, [1, 2]);
});
