import test from "node:test";
import assert from "node:assert/strict";
import { MyDocuments, dsSample } from "../src/mydocuments.js";
import { codeOk, type FilesRegister } from "../src/files.js";
import { FILES } from "../src/files.generated.js";

const make = () => { const st = { on: true }, late: (() => void)[] = [], s = dsSample("2026-12-25", (k) => k);
  return { st, late, s, M: new MyDocuments({ t: (k) => k, icon: () => "", lang: () => "en", prefix: "ds:", online: () => st.on, chip: (x) => `[${x}]`, code: () => 123456789n, download: () => undefined, later: (f) => { late.push(f); }, draw: () => undefined }, s.docs, s.sign, "me") }; };

test("documents: signed only after opening and reading that version, with a name or a drawing", () => {
  const { M, s } = make(); assert.equal(M.toSign(), 2); assert.equal(M.place(s.docs[3]!), "shared"); assert.equal(M.place(s.docs[2]!), "signed");
  assert.equal(s.sign.sign(s.docs[0]!.request, "me", s.docs[0]!.hash).why, "sg_why_not_seen");
  M.act("ds:open:d1"); M.act("ds:sign"); assert.equal(M.place(s.docs[0]!), "sign", "not before reading");
  M.act("ds:read"); M.act("ds:sign"); assert.match(M.html(), /fs_draw/); assert.equal(M.place(s.docs[0]!), "sign");
  M.input("ds:name", "Grace Kamau"); M.act("ds:sign"); assert.equal(M.place(s.docs[0]!), "signed"); assert.equal(s.sign.state(s.sign.req(s.docs[0]!.request)!), "partly_signed", "the owner signs next");
  const code = /<bdi>([^<]+)<\/bdi>/.exec(M.html())![1]!; assert.ok(codeOk(FILES as unknown as FilesRegister, code)); assert.doesNotMatch(M.html(), /Grace Kamau"/, "what was typed is gone");
});
test("documents: offline nothing is signed; an identity check counts only on the partner's yes; a refusal ends it", () => {
  const { M, s, st, late } = make(); M.act("ds:open:d2"); M.act("ds:read"); M.input("ds:name", "Grace Kamau"); st.on = false; M.act("ds:sign"); assert.equal(M.place(s.docs[1]!), "sign"); assert.match(M.html(), /fs_online_only/);
  st.on = true; M.act("ds:sign"); assert.equal(M.place(s.docs[1]!), "waiting"); late[0]!(); assert.equal(M.place(s.docs[1]!), "signed");
  M.act("ds:open:d1"); M.act("ds:no"); assert.equal(M.place(s.docs[0]!), "ended"); assert.match(M.html(), /fs_declined/);
});
