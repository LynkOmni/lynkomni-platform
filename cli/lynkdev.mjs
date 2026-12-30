#!/usr/bin/env node
// LynkDev's command line tool on the developer's own computer: the clock, the file, the network of this computer. The rules are ts/src/devcli.ts.
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { NOTICES, PORT, envText, makeSample, practiceEnv } from "./samples.mjs";

const built = "../ts/dist/src/devcli.js", here = existsSync(new URL(built, import.meta.url)) ? built : "./dist/devcli.js";   // in the repository the fresh build, in the package its own copy
const { DevCli, cliWords } = await import(here), { docTerminal } = await import(here.replace("devcli", "docslive"));
const EN = JSON.parse(readFileSync(new URL(here === built ? "../web/devdocs/strings.en.json" : "./dist/words.json", import.meta.url), "utf8")), word = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? `{${x}}`));
const DIR = process.env.LYNKDEV_HOME || join(homedir(), ".lynkdev"), FILE = join(DIR, "practice.json"), LOCK = join(DIR, "lock");
const now = () => Math.floor(Date.now() / 1000), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One command at a time on the file, however many windows are open. The file is readable by this person only. */
async function withFile(work) {
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  for (let i = 0; ; i++) {
    try { closeSync(openSync(LOCK, "wx", 0o600)); break; } catch (e) {
      if (e.code !== "EEXIST") throw e;
      try { if (Date.now() - statSync(LOCK).mtimeMs > 10000) unlinkSync(LOCK); } catch { /* another window took it away */ }
      if (i > 400) throw new Error("Another lynkdev window is busy. Try again.");
      await sleep(25);
    }
  }
  try {
    let kept = null; if (existsSync(FILE)) kept = readFileSync(FILE, "utf8");
    let c; try { c = new DevCli(kept, now); } catch { throw new Error(`${FILE} cannot be read. Move it away to start again.`); }
    c.docs = (w) => docTerminal(word, w);
    const r = work(c); writeFileSync(`${FILE}.new`, c.keep(), { mode: 0o600 }); renameSync(`${FILE}.new`, FILE); return r;
  } finally { try { unlinkSync(LOCK); } catch { /* already gone */ } }
}
const show = (r, json) => { (r.code ? process.stderr : process.stdout).write(`${json ? JSON.stringify(r.json) : r.text}\n`); return r.code; };
/** Commands that name a file get what the file holds. */
function opened(argv) {
  const w = argv.filter((x) => !x.startsWith("--")), at = ["fill", "preview", "apply"].includes(w[0]) || (w[0] === "batch" && w[1] !== "results") ? 1 : w[0] === "verify" ? 3 : 0, f = at && w[at]; if (!f) return argv;
  let text; try { text = readFileSync(f, "utf8"); } catch { throw new Error(`There is no file ${f}`); }
  return argv.map((x, i) => (x === f && i === argv.lastIndexOf(f) ? text : x));
}
async function send(d) {
  try { const r = await fetch(d.url, { method: "POST", headers: d.headers, body: d.body, redirect: "manual", signal: AbortSignal.timeout(10000) }); await r.arrayBuffer(); return r.status; } catch (e) { return e?.name === "TimeoutError" ? "no_answer" : "not_running"; }
}
async function listen(argv, json) {
  const r = await withFile((c) => c.run(argv)); if (r.code) return show(r, json); show(r, json);
  if (!json) process.stdout.write("Waiting for notices. Use another window for commands. Press Ctrl+C to stop.\n");
  return hand(r.json.listening, () => true, (d, said, line) => process.stdout.write(`${json ? JSON.stringify({ number: d.number, type: d.type, said }) : line}\n`));
}
/** Hands the notices that are due to the program that listens, for as long as `on` says. */
async function hand(hook, on, told) {
  while (on()) { for (const d of await withFile((c) => c.due(hook))) { const said = await send(d), line = await withFile((c) => c.settled(d.hook, d.send, said)); if (line) told(d, said, line); } await sleep(400); }
}
/** The practice API on this computer only: no other computer, and no web page, reaches it. */
async function serve(argv, json) {
  const i = argv.findIndex((x) => x.startsWith("--port")), raw = i < 0 ? String(PORT) : argv[i].includes("=") ? argv[i].split("=")[1] : argv[i + 1], port = Number(raw);
  if (!/^\d+$/.test(raw ?? "") || port > 65535) return show({ code: 2, text: "Use: lynkdev serve [--port 8787]", json: { error: { code: "usage" } } }, json);
  const S = front(json); return new Promise((done) => { S.on("error", (e) => done(show(busy(e, port, "serve"), json))); S.listen(port, "127.0.0.1", () => show(SERVING(S.address().port), json)); });
}
const SERVING = (port) => ({ code: 0, text: `The practice API answers at http://localhost:${port}/v1\nThe agents' door is http://localhost:${port}/agents\nPress Ctrl+C to stop.`, json: { url: `http://localhost:${port}/v1` } });
const busy = (e, port, cmd) => ({ code: 1, text: e.code === "EADDRINUSE" ? `Port ${port} is in use. Choose another: lynkdev ${cmd} --port ${port + 1}` : e.message, json: { error: { code: "port" } } });
function front(json) {
  const answer = (res, status, body, id = "") => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...(id ? { "LynkOmni-Request": id } : {}) }); res.end(JSON.stringify(body)); };
  const S = createServer((req, res) => {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? "") || req.headers.origin) return answer(res, 403, { error: { code: "refused", message: "Only programs on this computer.", fix: "Call it from your own server code, never from a web page." } });
    const parts = []; let size = 0, big = false;
    req.on("data", (b) => { size += b.length; if (size > 100000) big = true; else parts.push(b); });
    req.on("end", async () => {
      if (big) return answer(res, 413, { error: { code: "too_big", message: "The body is too big.", fix: "Send less at once." } });
      if (req.url.split("?")[0] === "/agents") {
        if (req.method !== "POST") return answer(res, 405, { error: { code: "wrong_method", message: "The agents' door takes POST.", fix: "Send one message in a POST." } });
        let msg; try { msg = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return answer(res, 400, { jsonrpc: "2.0", error: { code: -32700, message: "Not JSON" } }); }
        try { const r = await withFile((c) => c.agentSays(msg, false, { key: /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "", headers: req.headers })); if (!r.body) { res.writeHead(r.status); return res.end(); } return answer(res, r.status, r.body); } catch { return answer(res, 500, { jsonrpc: "2.0", error: { code: -32603, message: "The door could not answer. Try again." } }); }
      }
      try { const a = await withFile((c) => c.front(req.method, req.url, req.headers.authorization ?? "", String(req.headers["idempotency-key"] ?? ""), Buffer.concat(parts).toString("utf8"))); answer(res, a.status, a.body, a.id); if (!json) process.stdout.write(`${req.method} ${req.url.split("?")[0]}  ${a.status}\n`); }
      catch { answer(res, 500, { error: { code: "refused", message: "The practice API could not answer.", fix: "Try again." } }); }
    });
  });
  return S;
}
/** Starts a program of the developer with the practice shop beside it, and stops both together. Without a command it stays, for a code editor. */
async function runBeside(argv, json) {
  const o = { port: PORT, notices: null, env: "" }; let i = 0; const how = () => show({ code: 2, text: "Use: lynkdev run [--notices] [--port 8787] <your command>, for example: lynkdev run node app.mjs", json: { error: { code: "usage" } } }, json);
  for (; i < argv.length && argv[i].startsWith("--"); i++) { const [k, v] = argv[i].split("="); if (k === "--") { i++; break; } if (k === "--json") continue; if (k === "--notices") { o.notices = v ?? NOTICES; continue; } if (k !== "--port" && k !== "--env") return how(); const x = v ?? argv[++i]; if (!x || (k === "--port" && (!/^\d+$/.test(x) || Number(x) > 65535))) return how(); o[k.slice(2)] = k === "--port" ? Number(x) : x; }
  const [program, ...words] = argv.slice(i); if (!program && !o.env) return how(); process.stderr.write("Starting the practice shop\n");
  const g = await withFile((c) => c.given(o.notices)); if ("code" in g) return show(g, json); const S = front(true); try { await new Promise((ok, no) => { S.on("error", no); S.listen(o.port, "127.0.0.1", ok); }); } catch (e) { return show(busy(e, o.port, "run"), json); }
  const env = practiceEnv(g.key, g.secret, S.address().port); let on = true, end; const over = new Promise((r) => (end = r)); for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { if (!program) end(0); });
  if (o.env) writeFileSync(o.env, envText(env), { mode: 0o600 }); process.stderr.write(`Ready. The practice shop answers at ${env.LYNKOMNI_BASE}${o.notices ? `, and its notices go to ${o.notices}` : ""}\n`); if (o.notices) void hand(g.hook, () => on, () => {}).catch((e) => process.stderr.write(`${e.message}\n`));
  if (program) { const p = spawn(process.platform === "win32" && program === "python3" ? "python" : program, words, { stdio: "inherit", env: { ...process.env, ...env } }); for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => p.kill(s)); p.on("error", (e) => { process.stderr.write(e.code === "ENOENT" ? `There is no program "${program}" on this computer.\n` : `${e.message}\n`); end(127); }); p.on("exit", (code) => end(code ?? 1)); }
  const code = await over; on = false; S.close(); S.closeAllConnections(); return code;
}
/** The agents' door over a pipe: one message a line, as the open protocol says. Only messages go to standard output. */
async function door() {
  let old = false; const R = createInterface({ input: process.stdin });
  for await (const line of R) {
    if (!line.trim()) continue; let msg, r; try { msg = JSON.parse(line); } catch { process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", error: { code: -32700, message: "Not JSON" } })}\n`); continue; }
    try { r = await withFile((c) => c.agentSays(msg, old && !msg?.params?._meta?.["io.modelcontextprotocol/protocolVersion"])); } catch (e) { process.stderr.write(`${e.message}\n`); r = { body: { jsonrpc: "2.0", ...(msg?.id === undefined ? {} : { id: msg.id }), error: { code: -32603, message: "The door could not answer. Try again." } } }; }
    if (msg?.method === "initialize") old = true; if (r.body) process.stdout.write(`${JSON.stringify(r.body)}\n`);
  }
  return 0;
}
async function shell() {
  process.stdout.write("Type a command, or help. Type exit to leave.\n"); const R = createInterface({ input: process.stdin, output: process.stdout, prompt: "lynkdev> " }); R.prompt();
  for await (const line of R) { const w = cliWords(line); if (w[0] === "lynkdev") w.shift(); if (["exit", "quit"].includes(w[0])) break; if (["shell", "listen", "serve", "door", "run"].includes(w[0])) process.stdout.write("Use another window for that.\n"); else if (w.length) await one(w, w.includes("--json")).catch((e) => process.stderr.write(`${e.message}\n`)); R.prompt(); }
  R.close(); return 0;
}
const one = async (argv, json) => {
  const w = opened(argv); let r = await withFile((c) => c.run(w));
  while (w[0] === "batch" && r.json?.waiting) { await sleep(1000); r = (await withFile((c) => c.batchGo())) ?? r; }   // the speed limit counts by the second
  return show(r, json);
};
const argv = process.argv.slice(2), json = argv.includes("--json");
try { const cmd = argv.find((x) => !x.startsWith("--")); process.exitCode = await (argv[0] === "run" ? runBeside(argv.slice(1), argv[1] === "--json") : cmd === "sample" ? withFile((c) => makeSample(argv.filter((x) => !x.startsWith("--")).slice(1), () => { const g = c.given(null); if ("code" in g) throw new Error(g.text); return practiceEnv(g.key); })).then((r) => show(r, json)) : cmd === "listen" ? listen(argv, json) : cmd === "serve" ? serve(argv, json) : cmd === "door" ? door() : cmd === "shell" ? shell() : one(argv, json)); }
catch (e) { process.stderr.write(`${e.message}\n`); process.exitCode = 1; }
