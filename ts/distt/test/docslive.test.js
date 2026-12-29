import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { DOC_ASKS, DOC_LANGS, DocReaders, docAll, docAnswer, docCheck, docCode, docKit, docSignin, docFind, docIds, docIndex, docOpenApi, docPath, docAt, docRequests, docText } from "../src/docslive.js";
import { DIR, EN, ROOT, RUN, have, practice, run, runKit, t, words } from "./docs_help.js";
import { devSign, devVerify } from "../src/devrules.js";
test("every sample runs in every language against the practice server and does what its page says", async () => {
    const P = await practice();
    assert.ok(P.key, "a practice key");
    let ran = 0;
    for (const lang of DOC_LANGS) {
        if (!have(RUN[lang].needs))
            continue;
        ran++;
        const first = await run(lang, docCode(lang, DOC_ASKS["list"], P.url), { LYNKOMNI_KEY: P.key });
        assert.match(first, /Sample coffee/, lang);
        const n = P.seen.length, made = await run(lang, docCode(lang, DOC_ASKS["make"], P.url), { LYNKOMNI_KEY: P.key });
        assert.match(made, /Sample soap/, lang);
        assert.match(P.seen[n].repeat, /^\S{16,}$/, lang);
        assert.match(P.seen[n].type, /application\/json/, lang);
        assert.doesNotMatch(await run(lang, docCode(lang, DOC_ASKS["more"], P.url), { LYNKOMNI_KEY: P.key }), /"id":"sample-1"/, lang);
    }
    assert.ok(ran >= 3);
    assert.equal(new Set(P.seen.filter((x) => x.method === "POST").map((x) => x.repeat)).size, ran);
    P.close();
});
test("the kit's samples run in every language: every product, a new one, and the outbox", async () => {
    const P = await practice();
    let ran = 0;
    for (const lang of DOC_LANGS) {
        if (!have(RUN[lang].needs) || (lang === "curl" && !have("node")))
            continue;
        ran++;
        assert.match(await runKit(lang, docKit(lang, "kit", P.url), { LYNKOMNI_KEY: P.key }), /Sample coffee 250 g 4500[^]*sample-\d+/, lang);
        assert.equal((await runKit(lang, docKit(lang, "box", P.url), { LYNKOMNI_KEY: P.key })).trim(), "1 0 0", lang);
        assert.doesNotMatch(docKit(lang, "kit") + docKit(lang, "box"), /127\.0|lk_/);
    }
    assert.ok(ran >= 3);
    assert.equal(P.seen.filter((x) => x.method === "POST").length, ran * 2);
    P.close();
});
test("the sign-in sample swaps its code in every language, with every value in its place", async () => {
    const seen = [], s = createServer((q, a) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { seen.push({ ...Object.fromEntries(new URLSearchParams(b)), type: String(q.headers["content-type"] ?? ""), way: `${q.method} ${q.url}` }); a.writeHead(200, { "Content-Type": "application/json" }); a.end('{"token_type":"Bearer","id_token":"sample.signed.answer"}'); }); });
    await new Promise((go) => s.listen(0, "127.0.0.1", go));
    s.unref();
    const url = `http://127.0.0.1:${s.address().port}`, env = { CODE: "c&1+ x", CODE_VERIFIER: "v".repeat(43), LYNKOMNI_APP: "app1", LYNKOMNI_APP_SECRET: "sec=ret" };
    let ran = 0;
    for (const lang of DOC_LANGS) {
        if (!have(RUN[lang].needs))
            continue;
        ran++;
        assert.match(await run(lang, docSignin(lang, url), env), lang === "curl" ? /sample\.signed\.answer/ : /^200 .*sample\.signed\.answer/, lang);
        const { type, ...got } = seen.at(-1);
        assert.match(type ?? "", /x-www-form-urlencoded/, lang);
        assert.deepEqual(got, { way: "POST /token", grant_type: "authorization_code", redirect_uri: "https://app.example.com/back", code: env.CODE, code_verifier: env.CODE_VERIFIER, client_id: "app1", client_secret: "sec=ret" }, lang);
        assert.doesNotMatch(docSignin(lang), /127\.0|lks_/);
    }
    assert.ok(ran >= 3);
    s.close();
});
const TAIL = { Go: (h, b) => `\n\nfunc main() { println(trusted("whsec", ${JSON.stringify(h)}, ${JSON.stringify(b)})) }`, Java: (h, b) => `\nclass Go2 {}`, JavaScript: (h, b) => `\nconsole.error(trusted("whsec", ${JSON.stringify(h)}, ${JSON.stringify(b)})); console.log(trusted("whsec", ${JSON.stringify(h)}, ${JSON.stringify(b)}));`, PHP: (h, b) => `\necho trusted("whsec", '${h}', '${b}') ? "true" : "false";`, Python: (h, b) => `\nprint(str(trusted("whsec", ${JSON.stringify(h)}, ${JSON.stringify(b)})).lower())`, Ruby: (h, b) => `\nputs trusted("whsec", ${JSON.stringify(h)}, '${b}')` };
test("the signature check on the page agrees with LynkOmni's own in every language, good and forged", async () => {
    const at = Math.floor(Date.now() / 1000), body = '{"id":"e1","é":1}', good = devSign(["old", "whsec"], at, body), cases = [[good, true], [devSign(["whsec"], at - 3600, body), false], [devSign(["other"], at, body), false], ["t=,v1=", false], ["", false], [good.replace("v1=", "v0=").replace("v1=", "v0="), false]];
    for (const [h, ok] of cases)
        assert.equal(devVerify("whsec", h, body, at), ok);
    for (const lang of ["Go", "JavaScript", "PHP", "Python", "Ruby"]) {
        if (!have(RUN[lang].needs))
            continue;
        for (const [h, ok] of cases) {
            const f = join(DIR, RUN[lang].file);
            writeFileSync(f, docCheck(lang) + TAIL[lang](h, body));
            const [c, a] = RUN[lang].cmd(f), r = spawnSync(c, a, { env: { ...process.env, GOTOOLCHAIN: "local" }, encoding: "utf8" }), said = lang === "Go" ? r.stderr : r.stdout;
            assert.equal(said.trim().split("\n").at(-1), String(ok), `${lang} ${h.slice(0, 30)} ${r.stderr.slice(0, 200)}`);
        }
    }
    if (have("java"))
        for (const [h, ok] of cases) {
            const code = docCheck("Java").replace("class Notices {", `class Notices {\n  public static void main(String[] a) throws Exception { System.out.println(trusted("whsec", ${JSON.stringify(h)}, ${JSON.stringify(body)})); }`);
            const f = join(DIR, "Notices.java");
            writeFileSync(f, code);
            assert.equal(spawnSync("java", ["-Dfile.encoding=UTF-8", f], { encoding: "utf8" }).stdout.trim(), String(ok), `Java ${h.slice(0, 30)}`);
        }
});
test("every page has a name, an address of its own and links that lead somewhere", () => {
    const all = docAll(t);
    assert.equal(new Set(all.map((p) => p.path)).size, docIds().length);
    for (const p of all) {
        assert.equal(docAt(p.path), p.id);
        assert.ok(p.title && p.blocks.length, p.id);
        for (const s of p.see)
            assert.ok(docIds().includes(s), `${p.id} -> ${s}`);
        assert.doesNotMatch(docText(p, t), /\{(days|minutes|hours|page)\}|undefined/, p.id);
    }
    assert.equal(docAt("/developers/docs/nothing"), null);
    assert.equal(docPath("api/pos"), "/developers/api/pos");
});
test("the answer is only ever a line of the pages, or nothing", () => {
    const X = docIndex(t), lines = new Set(X.lines.map((l) => l.text));
    const A = JSON.parse(readFileSync(join(ROOT, "contract/vectors/devdocs-asks.v1.json"), "utf8")).asks;
    for (const [q, page] of A) {
        const a = docAnswer(X, q);
        assert.equal(a.length > 0, page !== null, `${q}: ${a.map((x) => x.line).join(" / ")}`);
        if (page) {
            assert.ok(a.length <= 3 && a.some((x) => x.page.id === page), `${q}: ${a.map((x) => x.page.id).join()}`);
            for (const x of a)
                assert.ok(lines.has(x.line));
        }
    }
    for (const q of ["明日の天気はどうですか？", "พรุ่งนี้ฝนตกไหม"])
        assert.deepEqual(docAnswer(X, q), [], q);
});
test("the API description names only requests that answer, each with its permission", () => {
    const o = docOpenApi(t), ids = Object.values(o.paths).flatMap((p) => Object.values(p).map((x) => x.operationId));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(o.paths["/v1/pos/catalog"]["post"]);
    assert.equal(docRequests("cctv").length > 0, "/v1/cctv/cameras" in o.paths);
});
test("what readers look for in vain is counted by people, never with numbers or addresses", () => {
    const R = new DocReaders();
    for (let i = 0; i < 5; i++)
        assert.ok(R.missed("Refund webhook", `p${i}`));
    R.missed("refund webhook", "p1");
    assert.equal(R.missed("mail me at a@b.com", "x"), false);
    assert.equal(R.missed("4111 1111", "x"), false);
    for (let i = 0; i < 4; i++)
        R.missed("rare thing", `q${i}`);
    for (let i = 0; i < 6; i++)
        R.vote("keys", i > 1, `v${i}`);
    R.vote("keys", true, "v0");
    assert.deepEqual(R.report(), { lost: [{ words: "refund webhook", n: 5 }], pages: [{ page: "keys", yes: 5, no: 1 }] });
});
test("every language finds and answers in its own words", () => {
    for (const l of ["fr", "ar", "ja", "zh-Hans", "th", "ta", "sw", "ko"]) {
        const W = { ...EN, ...JSON.parse(readFileSync(join(ROOT, `web/devdocs/i18n/${l}.json`), "utf8")).texts }, X = docIndex(words(W), l);
        assert.ok(docFind(X, W["dc_ask_eg"]).slice(0, 3).some((x) => x.page.id === "notices"), `${l} find`);
        assert.ok(docAnswer(X, W["dc_ask_eg"]).some((x) => x.page.id === "notices"), `${l} answer`);
    }
});
test("the files for AI tools are the ones these pages make", () => { const r = spawnSync("node", [join(ROOT, "tools/devdocs_files.mjs"), "--check"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout); });
