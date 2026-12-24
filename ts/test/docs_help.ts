/** What the LynkDoc tests share: the words, a runner for each language and a server that answers as the practice server does. */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DevCli } from "../src/devcli.js";

export const ROOT = join(process.cwd(), existsSync("web") ? "." : ".."), EN = JSON.parse(readFileSync(join(ROOT, "web/devdocs/strings.en.json"), "utf8")) as Record<string, string>;
export const words = (W: Record<string, string>) => (k: string, v: Record<string, string | number> = {}): string => { if (!(k in W)) throw new Error(`no word ${k}`); return W[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? `{${x}}`)); }, t = words(EN);
export const DIR = mkdtempSync(join(tmpdir(), "docs-")), have = (c: string): boolean => spawnSync("sh", ["-c", `command -v ${c}`]).status === 0;
export const RUN: Record<string, { file: string; cmd: (f: string) => [string, string[]]; needs: string }> = { curl: { file: "a.sh", cmd: (f) => ["sh", [f]], needs: "curl" }, Go: { file: "main.go", cmd: (f) => ["go", ["run", f]], needs: "go" }, Java: { file: "Example.java", cmd: (f) => ["java", [f]], needs: "java" }, JavaScript: { file: "a.mjs", cmd: (f) => ["node", [f]], needs: "node" }, PHP: { file: "a.php", cmd: (f) => ["php", [f]], needs: "php" }, Python: { file: "a.py", cmd: (f) => ["python3", [f]], needs: "python3" }, Ruby: { file: "a.rb", cmd: (f) => ["ruby", [f]], needs: "ruby" } };
export const run = (lang: string, code: string, env: Record<string, string>, more = ""): Promise<string> => new Promise((done, fail) => { const r = RUN[lang]!, f = join(DIR, r.file); writeFileSync(f, code + more); const [c, a] = r.cmd(f), p = spawn(c, a, { env: { ...process.env, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", GOFLAGS: "", GOTOOLCHAIN: "local", ...env } }); let out = "", bad = ""; p.stdout.on("data", (x) => (out += x)); p.stderr.on("data", (x) => (bad += x)); p.on("close", (n) => (n === 0 ? done(out) : fail(new Error(`${lang}: ${bad}`)))); });
/** A small server that answers exactly as the practice server does, and remembers what it was sent. */
export async function practice(): Promise<{ cli: DevCli; url: string; key: string; seen: { method: string; path: string; repeat: string; type: string }[]; close: () => void }> {
  let now = 1_800_000_000; const cli = new DevCli(null, () => now++), seen: { method: string; path: string; repeat: string; type: string }[] = [], key = /lk_test_[\w-]+/.exec(JSON.stringify(cli.run(["start", "Docs"]).json) + cli.run(["key"]).text)?.[0] ?? "";
  const s = createServer((q, a) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { const repeat = String(q.headers["idempotency-key"] ?? ""); seen.push({ method: q.method!, path: q.url!, repeat, type: String(q.headers["content-type"] ?? "") }); const r = cli.front(q.method!, q.url!, String(q.headers["authorization"] ?? ""), repeat, b); a.writeHead(r.status, { "Content-Type": "application/json" }); a.end(JSON.stringify(r.body)); }); });
  await new Promise<void>((go) => s.listen(0, "127.0.0.1", go)); s.unref(); return { cli, url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, key, seen, close: () => s.close() };
}
