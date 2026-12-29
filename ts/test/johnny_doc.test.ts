/** Johnny's tasks for LynkDoc on the reader's side (catalog/requirements.v1.json DOC-01 to DOC-12; the beat the leader rule). Johnny builds for a
 *  company in many countries and has only the documentation. Every expected figure is worked by hand and written beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { DOC_ASKS, DOC_LANGS, docAll, docAnswer, docCheck, docCode, docFind, docIds, docIndex, docOpenApi, docPage, docRequests, docSkill, docText } from "../src/docslive.js";
import { DocsView } from "../src/docsview.js";
import { devSign } from "../src/devrules.js";
import { DIR, EN, ROOT, RUN, csCheck, have, practice, run, t, words } from "./docs_help.js";

const pack = (at: string, l: string): Record<string, string> => (JSON.parse(readFileSync(join(ROOT, at, l === "en" ? "strings.en.json" : `i18n/${l}.json`), "utf8")) as { texts?: Record<string, string> } & Record<string, string>), texts = (at: string, l: string): Record<string, string> => { const p = pack(at, l); return (l === "en" ? p : p["texts"]) as Record<string, string>; };
const LANGS = ["en", ...readdirSync(join(ROOT, "web/devdocs/i18n")).map((f) => f.slice(0, -5))];
const front = (P: { cli: { front: (m: string, u: string, a: string, r: string, b: string) => { status: number; body: unknown } }; key: string }, m: string, u: string, r = "", b = "", key = P.key): { status: number; body: any } => P.cli.front(m, u, `Bearer ${key}`, r, b);

test("DOC-01 From nothing to a product made, with only the first page, in eight languages", async () => {
  const P = await practice(), page = docPage("start", t), langs = DOC_LANGS.filter((l) => have(RUN[l]!.needs)); assert.equal(page.blocks.filter((b) => b.kind === "code").length, 2); let made = 0;
  for (const l of langs) { const [a, b] = docPage("start", t, l).blocks.filter((x) => x.kind === "code").map((x) => x.code!.replace("https://api.lynkomni.com", P.url)); assert.match(await run(l, a!, { LYNKOMNI_KEY: P.key }), /200/.test(l) ? /200/ : /Sample coffee/, l); assert.match(await run(l, b!, { LYNKOMNI_KEY: P.key }), /Sample soap/, l); made++; }
  const l = front(P, "GET", "/v1/pos/catalog").body.records as { name: string }[]; assert.equal(l.length, 2 + made); assert.ok(langs.length < 8 || made === 8); P.close();      // the sample shop has 2 products; one more for each language
});
test("DOC-02 The network breaks in the middle, as the page on sending once says", async () => {
  const P = await practice(), body = '{"name":"Sample soap","price_minor":1500}', r = [1, 2, 3].map(() => front(P, "POST", "/v1/pos/catalog", "same-value", body)); assert.equal(new Set(r.map((x) => x.body.id)).size, 1); const no = front(P, "POST", "/v1/pos/catalog", "same-value", body.replace("1500", "1600")); assert.equal(no.body.error.code, "repeat_key_changed"); assert.equal(front(P, "GET", "/v1/pos/catalog").body.records.length, 3); P.close();      // 2 + 1, however often it was sent
  assert.match(docPage("repeat", t).blocks[0]!.text!, /nothing is done twice/); assert.ok(docPage("errors", t).blocks[0]!.rows!.some((x) => x[0] === "repeat_key_changed" && x[1] === String(no.status)));
});
test("DOC-03 Eight forged notices against the page's own check, in every language", () => {
  const at = Math.floor(Date.now() / 1000), body = '{"id":"e1"}', S = "whsec_a", good = devSign([S], at, body), cases: [string, string, boolean][] = [[good, body, true], [devSign(["whsec_old", S], at, body), body, true], [good, '{"id":"e2"}', false], [devSign([S], at - 301, body), body, false], [devSign([S], at + 400, body), body, false], [good.replace(/t=\d+/, `t=${at - 1}`), body, false], [good.split(",")[0]!, body, false], [`t=${at},v1=${"0".repeat(64)}`, body, false], ["", body, false], [good.replace("v1", "v0"), body, false]]; let right = 0, ran = 0;
  const tail: Record<string, (c: [string, string, boolean][]) => string> = { Go: (c) => `\n\nfunc main() {\n${c.map(([h, b]) => `\tprintln(trusted("${S}", ${JSON.stringify(h)}, ${JSON.stringify(b)}))`).join("\n")}\n}`, JavaScript: (c) => c.map(([h, b]) => `\nconsole.log(trusted("${S}", ${JSON.stringify(h)}, ${JSON.stringify(b)}));`).join(""), PHP: (c) => c.map(([h, b]) => `\necho trusted("${S}", '${h}', '${b}') ? "true\\n" : "false\\n";`).join(""), Python: (c) => c.map(([h, b]) => `\nprint(str(trusted("${S}", ${JSON.stringify(h)}, ${JSON.stringify(b)})).lower())`).join(""), Ruby: (c) => c.map(([h, b]) => `\nputs trusted("${S}", ${JSON.stringify(h)}, '${b}')`).join("") };
  for (const l of Object.keys(tail)) { if (!have(RUN[l]!.needs)) continue; ran++; const f = join(DIR, RUN[l]!.file); writeFileSync(f, docCheck(l) + tail[l]!(cases)); const [c, a] = RUN[l]!.cmd(f), r = spawnSync(c, a, { env: { ...process.env, GOTOOLCHAIN: "local" }, encoding: "utf8" }), said = (l === "Go" ? r.stderr : r.stdout).trim().split("\n"); cases.forEach((x, i) => { if (said[i] === String(x[2])) right++; else assert.fail(`${l} case ${i}: ${said[i]} ${r.stderr.slice(0, 200)}`); }); }
  if (have("dotnet")) { ran++; csCheck(docCheck("C#"), S, cases).forEach((x, i) => { assert.equal(x, String(cases[i]![2]), `C# case ${i}`); right++; }); }
  assert.equal(right, ran * 10); assert.ok(ran >= 2);                     // 2 good and 8 forged or old ones for each language
});
test("DOC-04 Read 137 products by the page on long lists", async () => {
  const P = await practice(); for (let i = 0; i < 135; i++) front(P, "POST", "/v1/pos/catalog", `r${i}`, `{"name":"P${i}","price_minor":${i + 1}}`); let after = "", pages: number[] = [], sum = 0; do { const b = front(P, "GET", `/v1/pos/catalog${after ? `?after=${after}` : ""}`).body; pages.push(b.records.length); sum += (b.records as { price_minor: number }[]).reduce((a, x) => a + x.price_minor, 0); after = b.next ?? ""; } while (after); P.close();
  assert.deepEqual([pages, sum], [[50, 50, 37], 15680]); assert.match(docPage("numbers", t).blocks.find((b) => b.text?.includes("after"))!.text!, /^A list shows 50 records/);      // 135 made + 2 samples; 135 x 136 / 2 = 9,180 and the samples 4,500 + 2,000
});
test("DOC-05 Every refusal met on the way is on the errors page with the same status", async () => {
  const P = await practice(), row = new Map(docPage("errors", t).blocks[0]!.rows!.map((r) => [r[0]!, r[1]!])), met = [front(P, "GET", "/v1/pos/catalog", "", "", ""), front(P, "GET", "/v1/pos/catalog", "", "", "lk_test_" + "x".repeat(32)), front(P, "POST", "/v1/pos/catalog", "", '{"name":"x"}'), front(P, "GET", "/v1/pos/catalog/none"), front(P, "POST", "/v1/pos/catalog", "a", "{}"), front(P, "POST", "/v1/pos/catalog", "b", '{"note":"4111 1111 1111 1111"}'), front(P, "PATCH", "/v1/pos/catalog", "c", '{"price_minor":1}'), front(P, "GET", "/v1/nothing/here")]; P.close();
  const codes = met.map((x) => x.body.error.code as string); for (const x of met) { assert.equal(row.get(x.body.error.code), String(x.status), x.body.error.code); assert.ok(docAnswer(docIndex(t), x.body.error.code).some((a) => a.page.id === "errors") || x.body.error.code === "unknown_api", x.body.error.code); } assert.equal(new Set(codes).size, 8, codes.join());
});
test("DOC-06 The same question in every language of LynkOmni", () => { let right = 0; for (const l of LANGS) { const W = texts("web/devdocs", l); if (docAnswer(docIndex(words(W), l), W["dc_ask_eg"]!).some((x) => x.page.id === "notices")) right++; } assert.equal(right, LANGS.length); assert.ok(LANGS.length >= 52); });
test("DOC-07 Four questions about something else, in every language: never a made-up answer", () => { let made = 0; for (const l of LANGS) { const X = docIndex(words(texts("web/devdocs", l)), l), S = texts("web/emulators/website", l); for (const k of ["ws_dv_1", "ws_dv_j3", "ws_dv_title", "ws_dv_3"]) made += docAnswer(X, S[k]!).length; } assert.equal(made, 0); });
test("DOC-08 A machine reads the API description and calls everything in it", async () => {
  const P = await practice(), o = docOpenApi(t) as { paths: Record<string, Record<string, { security: { key: string[] }[] }>> }; assert.equal(Object.entries(o.paths).filter(([p]) => p.startsWith("/v1/pos/")).reduce((a, [, x]) => a + Object.keys(x).length, 0), 12);      // catalog 4, orders 4, sales 2, shifts 2
  let ok = 0, all = 0; for (const [path, x] of Object.entries(o.paths)) { if (!x["get"] || path.includes("{")) continue; all++; const r = front(P, "GET", path); if (r.status === 200 || r.body.error?.code === "scope_missing") ok++; else assert.fail(`${path} ${JSON.stringify(r.body)}`); } P.close(); assert.equal(ok, all);
});
test("DOC-09 Find it in capitals, half typed, or by its code", () => {
  const X = docIndex(t), top = (q: string): string[] => docFind(X, q).slice(0, 3).map((x) => x.page.id);
  for (const [q, page] of [["SIGNATURE", "notices"], ["signatu", "notices"], ["no_consent", "errors"], ["SaleRecorded", "events"], ["versions", "versions"], ["Retry-After", "limits"], ["429", "errors"], ["GET /v1/pos/sales", "api/pos"]] as const) assert.ok(top(q).includes(page), `${q}: ${top(q).join()}`); assert.deepEqual(top("zzzz"), []);      // eight ways to look, each in the first three; nothing for nothing
});
test("DOC-10 The text for AI tools says exactly what the screen says", () => { let lines = 0; for (const p of docAll(t)) { const s = docText(p, t); for (const b of p.blocks) { if (b.text) { assert.ok(s.includes(b.text), p.id); lines++; } if (b.code) assert.ok(s.includes(b.code), p.id); for (const r of b.rows ?? []) assert.ok(s.includes(`| ${r.join(" | ")} |`), p.id); } } assert.ok(lines > 100); const k = docSkill(t); for (const w of ["Idempotency-Key", "whole number", "LYNKOMNI_KEY", "Retry-After", "signature"]) assert.ok(k.includes(w), w); assert.ok(k.length < 20_000); });
test("DOC-11 Arabic from right to left, and a search box used as a weapon", () => {
  const V = new DocsView(), W = { ...texts("web/fields", "ar"), ...texts("web/devdocs", "ar") }, h = { t: words(W), lang: "ar", act: "dx:", title: true, go: (id: string, label: string) => `<button data-act="dx:go:${id}">${label}</button>` }; for (const id of docIds()) { const s = V.page(h, id); assert.equal((s.match(/<pre/g) ?? []).length, (s.match(/<pre[^>]*dir="ltr"/g) ?? []).length, id); }
  V.q = V.ask = '"><img src=x onerror=alert(1)>'; V.act(h, null, "ask"); const s = V.home(h); assert.ok(!s.includes("<img")); assert.deepEqual(V.answers, []); assert.ok(s.includes(W["dc_ask_none"]!));
});
test("DOC-12 Every API's page is honest about what answers today", () => { const kinds = docIds().filter((i) => i.startsWith("api/")); let open = 0; for (const i of kinds) { const p = docPage(i, t), n = docRequests(i.slice(4)).length; assert.equal(p.blocks[0]!.text, EN[n ? "dc_works" : "dc_not_open"], i); assert.equal(p.blocks.some((b) => b.kind === "code"), n > 0, i); if (n) open++; } assert.ok(open > 0); assert.equal(docCode("curl", DOC_ASKS["list"]!).includes("lk_"), false); });
