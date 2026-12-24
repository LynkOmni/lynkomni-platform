import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
const TOOL = fileURLToPath(new URL("./lynkdev.mjs", import.meta.url));
const run = (home, ...a) => new Promise((done) => execFile(process.execPath, [TOOL, ...a], { env: { ...process.env, LYNKDEV_HOME: home } }, (e, out, err) => done({ code: e ? e.code : 0, out, err })));
const until = async (ok, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) if (ok()) return true; return false; };

test("lynkdev on a computer: its file is private, windows never lose each other's work, files are read", async () => {
  const home = mkdtempSync(join(tmpdir(), "lynkdev-")), dir = join(home, "d");
  try {
    assert.equal((await run(dir, "start", "Till")).code, 0); assert.equal(statSync(join(dir, "practice.json")).mode & 0o77, 0);
    const many = await Promise.all(Array.from({ length: 6 }, (_, i) => run(dir, "post", "pos/catalog", `name=Item ${i}`, "--json"))); assert.ok(many.every((r) => r.code === 0), JSON.stringify(many));
    assert.equal(JSON.parse((await run(dir, "log", "--json")).out).length, 6); assert.equal(new Set(many.map((r) => JSON.parse(r.out).id)).size, 6);
    writeFileSync(join(home, "rows.json"), '[["pos.catalog",{"name":"From a file"}]]'); assert.equal((await run(dir, "fill", join(home, "rows.json"))).code, 0); assert.equal((await run(dir, "fill", join(home, "none.json"))).code, 1);
    writeFileSync(join(dir, "practice.json"), "broken"); const b = await run(dir, "apps"); assert.equal(b.code, 1); assert.ok(b.err.includes("cannot be read"));
  } finally { rmSync(home, { recursive: true, force: true }); }
});
test("lynkdev listen and serve: a signed notice arrives, the practice API answers, a web page is refused", async () => {
  const home = mkdtempSync(join(tmpdir(), "lynkdev-")), got = [], S = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push([q.headers["lynkomni-signature"], b]); r.end(); }); });
  await new Promise((r) => S.listen(0, "127.0.0.1", r)); const kids = [], start = (...a) => { const k = spawn(process.execPath, [TOOL, ...a], { env: { ...process.env, LYNKDEV_HOME: home } }); k.text = ""; k.stdout.on("data", (d) => (k.text += d)); kids.push(k); return k; };
  try {
    const key = JSON.parse((await run(home, "start", "Till", "--json")).out).key, L = start("listen", `http://localhost:${S.address().port}/n`), A = start("serve", "--port", "0");
    assert.ok(await until(() => L.text.includes("Secret:") && A.text.includes("/v1"))); const url = /http:\S+/.exec(A.text)[0], secret = /lkwh_\S+/.exec(L.text)[0];
    const r = await fetch(`${url}/invoicing/invoices`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Idempotency-Key": "a1", "Content-Type": "application/json" }, body: '{"total_minor":500}' }); assert.ok(r.ok); assert.ok(r.headers.get("lynkomni-request"));
    assert.ok(await until(() => got.length === 1 && L.text.includes("confirmed"))); writeFileSync(join(home, "body"), got[0][1]); assert.equal((await run(home, "verify", secret, got[0][0], join(home, "body"))).code, 0);
    assert.equal((await fetch(`${url}/pos/catalog`, { headers: { Authorization: `Bearer ${key}`, Origin: "https://example.com" } })).status, 403);
  } finally { for (const k of kids) k.kill(); S.close(); rmSync(home, { recursive: true, force: true }); }
});
