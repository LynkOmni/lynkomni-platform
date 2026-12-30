import { test } from "node:test";
import assert from "node:assert/strict";
import { base64, fromLatin, quotePrintable, unbase64, unquote } from "../src/bytes.js";
import { asciiDomain, isAddress, plain, readPeople, withoutPlus } from "../src/address.js";
import { fileOf, htmlWords, readMail, safeName, withParams, words } from "../src/mime.js";
import { buildMail, encodeWords, headerLine, writePerson } from "../src/build.js";
import { previewOf, riskOf, toParcel, NO_PROOF } from "../src/parcel.js";
import { bytes, mail, T0, text, who } from "./help.js";

const raw = (s: string): Uint8Array => bytes(s.replace(/\r?\n/g, "\r\n"));

test("base64 and quoted-printable come back as they were, for every length and byte", () => {
  for (let n = 0; n < 300; n++) { const b = new Uint8Array(n).map((_, i) => (i * 37 + n) & 255); assert.deepEqual([...unbase64(bytes(base64(b, true)))], [...b]); }
  for (const s of ["plain", "ends in space ", "a=b", "é".repeat(100), ".starts with a dot", "x".repeat(300), "日本語 " + "ا".repeat(60), "tab\t"]) { const q = quotePrintable(s); assert.equal(text(unquote(bytes(q))), s); assert.ok(q.split("\r\n").every((l) => l.length <= 76)); }
  assert.equal(text(unbase64(bytes("SGVs bG8=\r\nV29ybGQ="))), "HelloWorld");
});

test("addresses: names, quotes, comments, groups, other alphabets", () => {
  assert.deepEqual(readPeople('"Ngo, Ama" <Ama@Example.COM>, bob@x.example (Bob), Team: a@x.example, b@x.example;, =?x?=').people.slice(0, 4), [who("ama@example.com", "Ngo, Ama"), who("bob@x.example", "Bob"), who("a@x.example"), who("b@x.example")].map((p, i) => i > 1 ? { name: "", address: p.address } : p));
  assert.equal(readPeople("undisclosed-recipients:;").people.length, 0);
  assert.equal(plain("Ama@BÜCHER.example"), "ama@xn--bcher-kva.example");
  assert.equal(asciiDomain("bad domain.com"), ""); assert.equal(asciiDomain("-a.com"), "");
  assert.deepEqual(withoutPlus("ama+shop@x.example"), { address: "ama@x.example", tag: "shop" });
  for (const a of ["a b@x.example", "a..b@x.example", ".a@x.example", "a@x", "a@", "@x.example", "a@x.example\r\nBcc: z@z.example"]) assert.ok(!isAddress(a), a);
  assert.ok(isAddress("ama.ngo+x@mail.x.example"));
});

test("header words in every spelling, also a letter cut in half between two pieces", () => {
  assert.equal(words("=?utf-8?B?SGVsbG8=?= =?utf-8?Q?_world=21?= end"), "Hello world! end");
  const b = bytes("é日"); assert.equal(words(`=?utf-8?B?${base64(b.subarray(0, 3))}?= =?utf-8?B?${base64(b.subarray(3))}?=`), "é日");
  assert.equal(words("=?iso-2022-jp?B?GyRCRnxLXBsoQg==?="), "日本"); assert.equal(words("=?windows-1251?B?z/Do4uXy?="), "Привет");
  assert.equal(words("=?nonsense?B?SGk=?="), "Hi"); assert.equal(words("no =? words"), "no =? words");
  assert.deepEqual(withParams(`attachment; filename*0*=utf-8''r%C3%A9; filename*1="sum.pdf"`).params, { filename: "résum.pdf" });
  assert.equal(withParams('text/plain; charset="utf-8"; name="a;b.txt"').params["name"], "a;b.txt");
});

test("what is written is read back the same, in many alphabets, with files and pictures inside", () => {
  const files = [{ name: "تقرير 2026.pdf", type: "application/pdf", bytes: new Uint8Array(5000).map((_, i) => i & 255) }, { name: "logo.png", type: "image/png", bytes: bytes("PNG"), cid: "logo@x" }];
  for (const subject of ["Invoice 7", "Facture n° 7 à payer", "請求書のご案内 " + "長い".repeat(40), "فاتورة رقم ٧", "🎉 Party"]) {
    const b = buildMail({ from: who("ama@x.example", 'Ama "A" Ngô, Ltd'), to: [who("bob@y.example", "Bøb"), who("c@y.example")], cc: [who("d@y.example")], subject, text: "Hi\n.\nBye é", html: "<p>Hi <img src=cid:logo@x></p>", date: T0, mid: "1@x.example", refs: ["0@x.example"], files });
    const m = readMail(b);
    assert.equal(m.subject, subject); assert.deepEqual(m.from, [who("ama@x.example", 'Ama "A" Ngô, Ltd')]); assert.deepEqual(m.to, [who("bob@y.example", "Bøb"), who("c@y.example")]);
    assert.equal(m.text.replace(/\r/g, ""), "Hi\n.\nBye é"); assert.match(m.html, /cid:logo/); assert.equal(m.date, T0); assert.deepEqual(m.refs, ["0@x.example"]); assert.deepEqual(m.problems, []);
    assert.deepEqual(m.files.map((f) => [f.name, f.inline, f.size]), [["logo.png", true, 3], ["تقرير 2026.pdf", false, 5000]]);
    assert.deepEqual([...fileOf(b, m.files[1]!.path)!.bytes], [...files[0]!.bytes]);
    assert.ok(text(b).split("\r\n").every((l) => l.length <= 100), "lines stay short");
  }
});

test("nothing a person types can add a line to the top of an email", () => {
  const evil = "Hi\r\nBcc: spy@z.example\r\n\r\n<b>x", b = buildMail({ from: who("a@x.example", evil), to: [who("b@y.example", evil)], subject: evil, text: "t", date: T0, mid: `1${evil}@x`, refs: [evil], more: [["X-Note", evil], ["Bad Name:", "x"]] });
  const m = readMail(b); assert.ok(!m.headers.some(([k]) => /^bcc$/i.test(k)), "no Bcc"); assert.equal(m.text, "t"); assert.equal(m.to.length, 1);
  assert.equal(encodeWords("a\u2028b\nc"), "a b c"); assert.equal(writePerson(who("a@x.example\r\nX: y", "")), "a@x.exampleX:y"); assert.ok(headerLine("X", "word ".repeat(100)).split("\r\n").every((l) => l.length < 80));
});

test("damaged and hostile emails never stop the reader, and say what was wrong", () => {
  let deep = "Content-Type: text/plain\n\nbottom"; for (let i = 0; i < 100; i++) deep = `Content-Type: multipart/mixed; boundary=b${i}\n\n--b${i}\n${deep}\n--b${i}--`;
  const cases: [string, Uint8Array, string][] = [
    ["a hundred boxes in boxes", raw("From: a@x.example\nDate: Mon, 28 Dec 2026 09:00:00 +0000\n" + deep), "too_deep"],
    ["ten thousand parts", raw("From: a@x.example\nContent-Type: multipart/mixed; boundary=b\n\n" + "--b\n\nx\n".repeat(10_000) + "--b--"), "too_many_parts"],
    ["a list of names without end", raw("From: a@x.example\nTo: " + "z@z.example, ".repeat(15_000) + "\n\nx"), "too_many_people"],
    ["headers without end", raw("From: a@x.example\nX: " + "y".repeat(400_000) + "\n\nx"), "headers_cut"],
    ["no end mark", raw("From: a@x.example\nContent-Type: multipart/mixed; boundary=b\n\n--b\n\nhello"), "no_end"],
    ["a date that is no date", raw("From: a@x.example\nDate: yesterday\n\nx"), "date_wrong"],
    ["two senders", raw("From: boss@x.example\nFrom: thief@z.example\n\nx"), "from_many"], ["nobody", raw("Subject: x\n\nx"), "from_missing"], ["empty", new Uint8Array(0), "from_missing"],
    ["only noise", new Uint8Array(100_000).map((_, i) => (i * 7919) & 255), "from_missing"],
  ];
  for (const [name, b, problem] of cases) { const t = Date.now(), m = readMail(b); assert.ok((m.problems as string[]).includes(problem), `${name}: ${m.problems}`); assert.ok(Date.now() - t < 1500, `${name} took ${Date.now() - t} ms`); }
  let seed = 7; const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const good = mail({ from: who("a@x.example"), html: "<p>x</p>", files: [{ name: "f.pdf", type: "application/pdf", bytes: bytes("x".repeat(200)) }] });
  for (let i = 0; i < 2000; i++) { const b = good.slice(0, rnd(good.length) + 1); for (let j = 0; j < 8; j++) b[rnd(b.length)] = rnd(256); const m = readMail(b); htmlWords(m.html); }
});

test("words of a web-style email, without its hidden parts; the first line without the old email under it", () => {
  assert.equal(htmlWords("<head><title>no</title></head><style>x{}</style><p>Hello&nbsp;<b>Ama</b> &amp; Bob&#33;</p><!-- no --><script>no()</script><div>Bye<br>now</div>"), "Hello Ama & Bob!\nBye\nnow");
  assert.equal(htmlWords("a < b <"), "a < b <".trim()); const t = Date.now(); htmlWords("<".repeat(500_000)); htmlWords("<!--".repeat(100_000)); assert.ok(Date.now() - t < 1500);
  assert.equal(previewOf("Yes, Friday.\n\nOn Monday Bob wrote:\n> old\n> older"), "Yes, Friday.");
});

test("file names are made safe, and programs are seen under any name", () => {
  assert.equal(safeName("..\\..\\win\\evil.exe"), "evil.exe"); assert.equal(safeName("ann\u202Efdp.exe"), "annfdp.exe"); assert.equal(safeName("", "application/pdf"), "file.pdf");
  assert.equal(riskOf({ name: "a.pdf", type: "application/pdf" }), ""); assert.equal(riskOf({ name: "a.exe", type: "" }), "program"); assert.equal(riskOf({ name: "bill.pdf.exe", type: "" }), "hidden_name");
  assert.equal(riskOf({ name: "bill.pdf          .scr", type: "" }), "hidden_name"); assert.equal(riskOf({ name: "photo.jpg", type: "image/jpeg" }, bytes("MZ\x90\x00\x03")), "program"); assert.equal(riskOf({ name: "form.html", type: "text/html" }), "careful");
});

test("one name for one email: the same after a retry, different for any difference", async () => {
  const b = mail({ from: who("a@x.example"), subject: "One" }), again = new Uint8Array([...bytes("Received: from retry\r\n by us; now\r\n"), ...b]), other = bytes(text(b).replace("Hello there", "Hello There"));
  const f = async (x: Uint8Array): Promise<string> => (await toParcel(x, "a@x.example", NO_PROOF, T0)).parcel.family;
  assert.equal(await f(b), await f(again)); assert.notEqual(await f(b), await f(other), "the same Message-ID with other words is another email");
  assert.equal((await toParcel(fromLatin("Subject: x\r\nDate: Fri, 01 Jan 2100 00:00:00 +0000\r\n\r\nx"), "z@x.example", NO_PROOF, T0)).parcel.date, T0, "no email comes from the future");
});

test("the words of a page in any language: no line of code, letters by name, joiners inside a word, and a Turkish capital moves nothing", () => {
  assert.equal(htmlWords('<!DOCTYPE html><?xml version="1.0"?><!-- <b>no</b> --><html><body><p>Hello</p></body></html>'), "Hello");
  assert.equal(htmlWords("<p>&Eacute;t&eacute; &agrave; K&ouml;ln, &alpha;&Omega; &frac12; &sup2; &nosuch;</p>"), "Été à Köln, αΩ ½ ² &nosuch;");
  assert.equal(htmlWords("<p>می&zwnj;خواهم क्\u200dष 👩\u200d💻 pass\u200bword p\u200cay &zwnj;&nbsp;&zwnj;&nbsp;</p>"), "می\u200cخواهم क्\u200dष 👩\u200d💻 password pay");
  assert.equal(htmlWords(`<p>${"İ".repeat(40)}</p><style>.a{color:red}</style><p>son</p>`), `${"İ".repeat(40)}\nson`);
  const long = "あなたを守るため、これは決して開示されません。".repeat(3), q = [...bytes(long)].map((b) => `=${b.toString(16).toUpperCase()}`).join(""), m = readMail(raw(`From: =?UTF-8?Q?${q}?= <a@far.example>\nSubject: x\n\nhi`)); assert.equal(m.from[0]!.name, long);
});
