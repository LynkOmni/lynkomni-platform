/** What the LynkDoc tests share: the words, a runner for each language and a server that answers as the practice server does. */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DevCli } from "../src/devcli.js";

export const ROOT = join(process.cwd(), existsSync("web") ? "." : ".."), EN = JSON.parse(readFileSync(join(ROOT, "web/devdocs/strings.en.json"), "utf8")) as Record<string, string>;
/** The copy icon brings its own words from the shared field words, as on the page. */
const FIELDS = JSON.parse(readFileSync(join(ROOT, "web/fields/strings.en.json"), "utf8")) as Record<string, string>;
export const words = (own: Record<string, string>) => (k: string, v: Record<string, string | number> = {}): string => { const W = k.startsWith("fd_") ? FIELDS : own; if (!(k in W)) throw new Error(`no word ${k}`); return W[k]!.replace(/\{(\w+)\}/g, (_, x: string) => String(v[x] ?? `{${x}}`)); }, t = words(EN);
export const DIR = mkdtempSync(join(tmpdir(), "docs-")), have = (c: string): boolean => spawnSync("sh", ["-c", `command -v ${c}`]).status === 0;
export const RUN: Record<string, { file: string; cmd: (f: string) => [string, string[]]; needs: string }> = { curl: { file: "a.sh", cmd: (f) => ["sh", [f]], needs: "curl" }, Go: { file: "main.go", cmd: (f) => ["go", ["run", f]], needs: "go" }, Java: { file: "Example.java", cmd: (f) => ["java", [f]], needs: "java" }, JavaScript: { file: "a.mjs", cmd: (f) => ["node", [f]], needs: "node" }, PHP: { file: "a.php", cmd: (f) => ["php", [f]], needs: "php" }, Python: { file: "a.py", cmd: (f) => ["python3", [f]], needs: "python3" }, Ruby: { file: "a.rb", cmd: (f) => ["ruby", [f]], needs: "ruby" } };
export const run = (lang: string, code: string, env: Record<string, string>, more = ""): Promise<string> => new Promise((done, fail) => { const r = RUN[lang]!, f = join(DIR, r.file); writeFileSync(f, code + more); const [c, a] = r.cmd(f), p = spawn(c, a, { env: { ...process.env, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", GOFLAGS: "", GOTOOLCHAIN: "local", ...env } }); let out = "", bad = ""; p.stdout.on("data", (x) => (out += x)); p.stderr.on("data", (x) => (bad += x)); p.on("close", (n) => (n === 0 ? done(out) : fail(new Error(`${lang}: ${bad}`)))); });
/** A small server that answers exactly as the practice server does, and remembers what it was sent. */
export async function practice(): Promise<{ cli: DevCli; url: string; key: string; seen: { method: string; path: string; repeat: string; type: string }[]; close: () => void }> {
  let now = 1_800_000_000; const cli = new DevCli(null, () => now++), seen: { method: string; path: string; repeat: string; type: string }[] = [], key = /lk_test_[\w-]+/.exec(JSON.stringify(cli.run(["start", "Docs"]).json) + cli.run(["key"]).text)?.[0] ?? "";
  const s = createServer((q, a) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { const repeat = String(q.headers["idempotency-key"] ?? ""); seen.push({ method: q.method!, path: q.url!, repeat, type: String(q.headers["content-type"] ?? "") }); const r = cli.front(q.method!, q.url!, String(q.headers["authorization"] ?? ""), repeat, b); a.writeHead(r.status, { "Content-Type": "application/json" }); a.end(JSON.stringify(r.body)); }); });
  await new Promise<void>((go) => s.listen(0, "127.0.0.1", go)); s.unref(); return { cli, url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, key, seen, close: () => s.close() };
}
/** C# needs a project around a program: one is kept for the samples, with LynkSDK's kit in it, built from what is on this computer only. */
const CS = join(DIR, "cs"), KITS = join(ROOT, "sdk", "kits");
function csProject(): string {
  if (!existsSync(CS)) { mkdirSync(CS); writeFileSync(join(CS, "nuget.config"), "<configuration><packageSources><clear /></packageSources></configuration>"); writeFileSync(join(CS, "a.csproj"), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable><UseAppHost>false</UseAppHost><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>'); copyFileSync(join(KITS, "csharp", "LynkOmni.cs"), join(CS, "LynkOmni.cs")); }
  return CS;
}
RUN["C#"] = { file: "Program.cs", cmd: (f) => ["sh", ["-c", `cp "${f}" "${csProject()}/Program.cs" && cd "${CS}" && DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 dotnet run -v q`]], needs: "dotnet" };
/** The page's own signature check in C#, with these cases, one answer a line. */
export function csCheck(code: string, secret: string, cases: readonly (readonly [string, string, boolean])[]): string[] {
  writeFileSync(join(csProject(), "Notices.cs"), code.replace("static class Notices", "static class PageNotices")); const f = join(DIR, "Program.cs"); writeFileSync(f, cases.map(([h, b]) => `Console.WriteLine(PageNotices.Trusted("${secret}", ${JSON.stringify(h)}, ${JSON.stringify(b)}).ToString().ToLowerInvariant());`).join("\n"));
  const [c, a] = RUN["C#"]!.cmd(f), r = spawnSync(c, a, { encoding: "utf8" }); rmSync(join(CS, "Notices.cs")); return r.stdout.trim().split("\n");
}
/** A sample that uses the kit, run as a developer would: the kit's file beside it. */
export async function runKit(lang: string, code: string, env: Record<string, string>): Promise<string> {
  for (const [l, f] of [["javascript", "lynkomni.mjs"], ["php", "lynkomni.php"], ["python", "lynkomni.py"], ["ruby", "lynkomni.rb"]] as const) copyFileSync(join(KITS, l, f), join(DIR, f)); rmSync(join(DIR, "changes.json"), { force: true });
  const shell = (cmd: string): Promise<string> => new Promise((done, fail) => { const p = spawn("sh", ["-c", cmd], { cwd: DIR, env: { ...process.env, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1", GOFLAGS: "", GOTOOLCHAIN: "local", ...env } }); let out = "", bad = ""; p.stdout.on("data", (x) => (out += x)); p.stderr.on("data", (x) => (bad += x)); p.on("close", (n) => (n === 0 ? done(out) : fail(new Error(`${lang}: ${bad}${out}`)))); }), f = RUN[lang]!.file;
  if (lang === "Go") { mkdirSync(join(DIR, "g"), { recursive: true }); writeFileSync(join(DIR, "g", "main.go"), code); writeFileSync(join(DIR, "g", "go.mod"), `module sample\n\ngo 1.24\n\nrequire lynkomni.com/kit v0.0.0\n\nreplace lynkomni.com/kit => ${join(KITS, "go")}\n`); return shell("cd g && go run ."); }
  writeFileSync(join(DIR, f), code); if (lang === "C#") csProject();
  return shell(lang === "C#" ? `cp Program.cs cs/ && cd cs && rm -f changes.json && DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 dotnet run -v q` : lang === "Java" ? `javac -d jc "${join(KITS, "java", "LynkOmni.java")}" ${f} && java -cp jc Example` : lang === "curl" ? `cp ${f} kit.mjs && node kit.mjs` : `${RUN[lang]!.needs} ${f}`);
}
