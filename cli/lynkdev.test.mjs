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
    const many = await Promise.all(Array.from({ length: 6 }, (_, i) => run(dir, "post", "pos/catalog", `name=Item ${i}`, "price_minor=900", "--json"))); assert.ok(many.every((r) => r.code === 0), JSON.stringify(many));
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
    const r = await fetch(`${url}/invoicing/invoices`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Idempotency-Key": "a1", "Content-Type": "application/json" }, body: '{"customer":"sample-4","lines":[{"quantity_thousandths":1000,"unit_minor":500}]}' }); assert.ok(r.ok); assert.ok(r.headers.get("lynkomni-request"));
    assert.ok(await until(() => got.length === 1 && L.text.includes("confirmed"))); writeFileSync(join(home, "body"), got[0][1]); assert.equal((await run(home, "verify", secret, got[0][0], join(home, "body"))).code, 0);
    assert.equal((await fetch(`${url}/pos/catalog`, { headers: { Authorization: `Bearer ${key}`, Origin: "https://example.com" } })).status, 403);
  } finally { for (const k of kids) k.kill(); S.close(); rmSync(home, { recursive: true, force: true }); }
});
test("lynkdev door: an AI tool works over a pipe and over http, by the open protocol", async () => {
  const home = mkdtempSync(join(tmpdir(), "lynkdev-")), kids = [], start = (...a) => { const k = spawn(process.execPath, [TOOL, ...a], { env: { ...process.env, LYNKDEV_HOME: home } }); k.text = ""; k.stdout.on("data", (d) => (k.text += d)); kids.push(k); return k; };
  const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
  try {
    await run(home, "start", "Till"); const key = JSON.parse((await run(home, "agent", "Helper", "--json")).out).key, D = start("door"), say = (m) => D.stdin.write(`${JSON.stringify(m)}\n`), lines = () => D.text.trim().split("\n").filter(Boolean).map((x) => JSON.parse(x));
    say({ jsonrpc: "2.0", id: 1, method: "server/discover", params: { _meta: meta } }); say({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2025-11-25" } }); say({ jsonrpc: "2.0", method: "notifications/initialized" }); say({ jsonrpc: "2.0", id: 3, method: "tools/list" }); D.stdin.write("nonsense\n");
    assert.ok(await until(() => lines().length === 4), D.text); assert.deepEqual(lines().map((x) => x.id ?? null), [1, 2, 3, null]); assert.ok(lines()[2].result.tools.length > 3); D.stdin.end(); assert.ok(await until(() => D.exitCode === 0));
    const A = start("serve", "--port", "0"); assert.ok(await until(() => A.text.includes("/agents"))); const url = /http:\S+agents/.exec(A.text)[0], head = { Authorization: `Bearer ${key}`, "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/call", "Mcp-Name": "pos_catalog_list" }, body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "pos_catalog_list", arguments: {}, _meta: meta } });
    const r = await fetch(url, { method: "POST", headers: head, body }); assert.equal(r.status, 200); assert.ok((await r.json()).result.structuredContent.data.records.length); assert.equal((await fetch(url, { method: "POST", headers: { ...head, "Mcp-Name": "x" }, body })).status, 400); assert.equal((await fetch(url)).status, 405); assert.equal((await fetch(url, { method: "POST", body })).status, 401);
  } finally { for (const k of kids) k.kill(); rmSync(home, { recursive: true, force: true }); }
});
test("lynkdev batch and apply read files and wait for the speed limit by themselves", async () => {
  const home = mkdtempSync(join(tmpdir(), "lynkdev-")); try {
    await run(home, "start", "Till"); writeFileSync(join(home, "many.jsonl"), Array.from({ length: 60 }, (_, i) => JSON.stringify({ ref: `r${i}`, do: "make", in: "pos/catalog", fields: { name: `Item ${i}`, price_minor: i } })).join("\n")); const r = await run(home, "batch", join(home, "many.jsonl"), "--json"); assert.equal(r.code, 0, r.err); assert.deepEqual(JSON.parse(r.out), { state: "done", lines: 60, done: 60, refused: 0, waiting: 0 });
    writeFileSync(join(home, "lynkdev.json"), (await run(home, "settings")).out.replace('"places": [', '"places": [{"name": "Second"},')); assert.equal((await run(home, "apply", join(home, "lynkdev.json"))).code, 0); assert.equal(JSON.parse((await run(home, "places", "--json")).out).length, 2);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
