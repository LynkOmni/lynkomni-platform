import { test } from "node:test";
import assert from "node:assert/strict";
import { CLI_HELP, DevCli, cliFields, cliScope, cliWords } from "../src/devcli.js";
import { devTyped, devTypedBack } from "../src/devplaces.js";
import { devVerify } from "../src/devrules.js";

const T = 1_790_000_000;
function tool(at = { t: T }): { c: DevCli; at: { t: number }; run: (line: string) => ReturnType<DevCli["run"]> } { let n = 0; const c = new DevCli(null, () => at.t, (k) => String(++n).padStart(k, "k")); return { c, at, run: (l) => c.run(cliWords(l)) }; }

test("lynkdev: what is typed becomes words, fields and a permission", () => {
  assert.deepEqual(cliWords(`post a/b name="Long rice" note='x y' e=""`), ["post", "a/b", "name=Long rice", "note=x y", "e="]);
  assert.deepEqual(cliFields(["a=5", "b==5", "c=true", "d=null", "e=007", "f=1=2"]), { a: 5, b: "5", c: true, d: null, e: "007", f: "1=2" });
  assert.equal(cliFields(["=5"]), "=5"); for (const x of ["5", 5, true, "true", null, "Rice", "007", "a b"]) assert.equal(devTyped(devTypedBack(x)), x);
  assert.deepEqual(cliScope("GET", "/v1/pos/catalog/x1?limit=2"), { scope: "pos:catalog.read", path: "/v1/pos/catalog/x1?limit=2" });
  assert.equal(cliScope("POST", "pos/catalog")?.scope, "pos:catalog.write"); assert.equal(cliScope("GET", "pos/none"), null); assert.equal(cliScope("GET", "pos/catalog/a/b"), null);
});
test("lynkdev: start, make, change, look up and keep in a file", () => {
  const { c, run, at } = tool(); assert.equal(run("get pos/catalog").code, 1); assert.equal(run("start Till").code, 0);
  const made = run('post pos/catalog name="Long rice" price_minor=900'); assert.equal(made.code, 0, made.text); const id = (made.json as { id: string }).id;
  assert.equal(run(`patch pos/catalog/${id} price_minor=950`).code, 0);
  const again = new DevCli(c.keep(), () => at.t), r = again.run(["record", id]).json as { fields: Record<string, unknown>; history: unknown[]; requests: unknown[] };
  assert.equal(r.fields["price_minor"], 950); assert.equal(r.history.length, 2); assert.ok(r.requests.length >= 1);
  assert.equal(again.run(["get", `pos/catalog/${id}`]).code, 0); assert.equal(again.keep().includes("lk_live_"), false);
  assert.equal(run("post pos/catalog name=A price_minor=900 --repeat k1").code, 0); assert.ok(run("post pos/catalog name=A price_minor=900 --repeat k1").text.includes("nothing was done twice"));
});
test("lynkdev: every refusal says what to do, and a script can read it", () => {
  const { run } = tool(); run("start Till");
  const bad = run("get pos/catalog/none"); assert.equal(bad.code, 1); assert.ok((bad.json as { error: { fix: string } }).error.fix.length > 5);
  for (const l of ["nothing", "get", "forward soon", "get pos/catalog --loud", "reset --sample moon", "delete"]) assert.equal(run(l).code, 2, l);
  assert.equal(run("post pos/catalog card=4111111111111111").code, 1); assert.equal(run("record none").code, 1); assert.equal(run("fill {}").code, 1);
  for (const [cmd] of CLI_HELP) { const r = run(`help ${cmd.split(" ")[0]}`); assert.equal(r.code, 0); }
  for (const [cmd] of CLI_HELP) assert.ok(typeof run(cmd.split(" ")[0]!).text === "string");
});
test("lynkdev: places, their clocks and many records at once, all or none", () => {
  const { run } = tool(); run("start Till"); assert.equal(run("place Second --sample empty").code, 0); assert.equal(run("get pos/catalog").code, 1); assert.equal(run("key").code, 0);
  assert.equal(run("forward 3d").code, 0); assert.equal((run("forward 1h").json as { ahead_seconds: number }).ahead_seconds, 3 * 86400 + 3600); assert.equal(run("forward 999d").code, 1);
  const mixed = run(`fill '[["pos.catalog",{"name":"A"}],["pos.moon",{"name":"B"}]]'`); assert.equal(mixed.code, 1); assert.ok(mixed.text.includes("Row 2")); assert.equal((run("get pos/catalog").json as { records: unknown[] }).records.length, 0);
  assert.equal(run(`fill '[["pos.catalog",{"name":"A"}],["pos.catalog",{"name":"B"}]]'`).code, 0); assert.equal((run("get pos/catalog").json as { records: unknown[] }).records.length, 2);
  assert.equal(run("place Third --copy second").code, 0); assert.equal(run("delete Second").code, 0); assert.equal((run("places").json as unknown[]).length, 2);
});
test("lynkdev: notices go only to this computer, signed, tried again and never lost", () => {
  const { c, run, at } = tool(); run("start Till");
  for (const u of ["https://example.com/n", "http://10.0.0.1/n", "http://localhost.example.com/n", "file:///etc/x", "http://a:b@localhost/n"]) assert.equal(run(`listen ${u}`).code, 1, u);
  const l = run("listen http://localhost:3000/n InvoiceIssued").json as { listening: string; secret: string }; assert.equal(run("happen invoicing.invoices total_minor=5").code, 0);
  const [d] = c.due(l.listening); assert.ok(d); assert.ok(devVerify(l.secret, d!.headers["LynkOmni-Signature"]!, d!.body, at.t)); assert.equal(devVerify(l.secret, d!.headers["LynkOmni-Signature"]!, `${d!.body} `, at.t), false);
  assert.equal(c.run(["verify", l.secret, d!.headers["LynkOmni-Signature"]!, d!.body]).code, 0); at.t += 301; assert.equal(c.run(["verify", l.secret, d!.headers["LynkOmni-Signature"]!, d!.body]).code, 1);
  assert.ok(c.settled(l.listening, d!.send, "not_running").includes("next try")); assert.equal(c.due(l.listening).length, 0); at.t += 3600;
  const [e] = c.due(l.listening); assert.equal(e!.send, d!.send); assert.ok(c.settled(l.listening, e!.send, 200).includes("confirmed")); assert.equal(c.settled(l.listening, e!.send, 200), ""); at.t += 90000; assert.equal(c.due(l.listening).length, 0);
});
test("lynkdev: serve answers the developer's own code like the real API", () => {
  const { c, run } = tool(); const key = (run("start Till").json as { key: string }).key;
  assert.equal(c.front("GET", "/v1/pos/catalog", `Bearer ${key}`, "", "").status, 200); assert.equal(c.front("GET", "/v1/pos/catalog", "", "", "").status, 401);
  assert.equal(c.front("POST", "/v1/pos/catalog", `Bearer ${key}`, "r1", "{").status, 400); const a = c.front("POST", "/v1/pos/catalog", `Bearer ${key}`, "r1", '{"name":"A","price_minor":900}'), b = c.front("POST", "/v1/pos/catalog", `Bearer ${key}`, "r1", '{"name":"A","price_minor":900}'); assert.ok(a.status < 300); assert.deepEqual(a.body, b.body);
});
test("lynkdev: an AI tool asks and the developer says yes or no", () => {
  const { c, run } = tool(); run("start Till"); assert.equal(c.agentSays({ jsonrpc: "2.0", id: 1, method: "tools/list" }, true).status, 401); assert.equal(run("agent Helper").code, 0); assert.equal(run("agent Reader look pos:catalog.write").code, 1);
  const use = (name: string, args: object): Record<string, unknown> => (c.agentSays({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, true).body as { result: { structuredContent: Record<string, unknown> } }).result.structuredContent;
  use("pos_catalog_make", { fields: { name: "Rice", price_minor: 900 } }); use("pos_catalog_make", { fields: { name: "Tea", price_minor: 900 } }); assert.equal((run("agents").json as { waiting: unknown[] }).waiting.length, 2);
  const id = (run("yes 1").json as { id: string }).id; assert.ok(id); assert.equal(run("no 1").code, 0); assert.equal(run("yes 1").code, 1); assert.equal(use("waiting", { number: 1 })["state"], "done"); assert.equal(use("waiting", { number: 2 })["state"], "refused");
  assert.equal(new DevCli(c.keep(), () => T).agentSays({ jsonrpc: "2.0", id: 1, method: "ping" }, true).status, 200); assert.equal(run("remove helper").code, 0); assert.equal(c.agentSays({ jsonrpc: "2.0", id: 1, method: "ping" }, true).status, 401);
});
test("lynkdev: settings as a file and many requests from one", () => {
  const { c, run } = tool(); run("start Till"); const file = run("settings").text; assert.equal((c.run(["preview", file]).json as { steps: unknown[] }).steps.length, 0);
  const d = JSON.parse(file) as Record<string, unknown>, want = JSON.stringify({ ...d, places: [{ name: "Other", sample: "empty" }] }); assert.equal((c.run(["preview", want, "--remove"]).json as { steps: unknown[] }).steps.length, 2); assert.equal((run("places").json as unknown[]).length, 1);
  assert.equal(c.run(["apply", want]).code, 0); assert.equal((run("places").json as unknown[]).length, 2); assert.equal(c.run(["apply", "{"]).code, 1);
  const rows = Array.from({ length: 60 }, (_, i) => JSON.stringify({ ref: `r${i}`, do: "make", in: "pos/catalog", fields: { name: `Item ${i}`, price_minor: i } })).join("\n"); assert.equal(c.run(["batch", `${rows}\nno`]).code, 1); const r = c.run(["batch", rows]).json as { done: number; waiting: number }; assert.equal(r.done + r.waiting, 60); assert.ok(r.done > 0); assert.ok(run("batch results").text.includes('"r0"'));
});
// The tool itself, as a developer runs it: its file, its lock, a real server on this computer.
const file = "../../../cli/lynkdev.test.mjs"; await import(file);
