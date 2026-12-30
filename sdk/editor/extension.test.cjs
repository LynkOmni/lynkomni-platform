"use strict";
// The extension as it is packed, in a stand-in for the editor, with the real command line tool behind it: node --test extension.test.cjs <folder of the extension>
const assert = require("node:assert/strict"), { mkdtempSync, rmSync, readFileSync, writeFileSync, chmodSync } = require("node:fs"), { join } = require("node:path"), { tmpdir } = require("node:os"), { after, test } = require("node:test"), Module = require("node:module");
const HERE = process.env.EXTENSION, TOOL = process.env.LYNKDEV_TOOL, home = mkdtempSync(join(tmpdir(), "editor-")); process.env.LYNKDEV_HOME = join(home, "dev");
const bin = join(home, "lynkdev"); writeFileSync(bin, `#!/bin/sh\nexec "${process.execPath}" "${TOOL}" "$@"\n`); chmodSync(bin, 0o755);
const E = { tool: bin, commands: {}, errors: [], infos: [], picks: [], typed: [], open: [], terminals: [], marks: new Map(), ran: [], hover: null, tree: null, shown: [] };
class Emitter { constructor() { this.l = []; this.event = (f) => { this.l.push(f); return { dispose() {} }; }; } fire(x) { for (const f of this.l) f(x); } }
class Range { constructor(a, b, c, d) { if (typeof a === "number") { this.start = { line: a, character: b }; this.end = { line: c, character: d }; } else { this.start = a; this.end = b; } } }
const uri = (p) => ({ fsPath: p, toString: () => p });
const vscode = {
  Range, EventEmitter: Emitter, Hover: class { constructor(c, r) { this.contents = c; this.range = r; } }, MarkdownString: class { constructor(v) { this.value = v; } }, Diagnostic: class { constructor(r, m, s) { Object.assign(this, { range: r, message: m, severity: s }); } }, DiagnosticSeverity: { Error: 0, Warning: 1 }, ThemeIcon: class { constructor(id) { this.id = id; } }, TreeItem: class { constructor(l) { this.label = l; } },
  Uri: { file: uri, joinPath: (u, ...p) => uri(join(u.fsPath, ...p)) },
  workspace: { getConfiguration: () => ({ get: () => E.tool }), workspaceFolders: [{ uri: uri(home) }], textDocuments: [], onDidOpenTextDocument: (f) => ((E.opened = f), {}), onDidChangeTextDocument: (f) => ((E.changed = f), {}), onDidCloseTextDocument: (f) => ((E.closed = f), {}), openTextDocument: async (o) => o },
  languages: { createDiagnosticCollection: () => ({ set: (u, l) => E.marks.set(String(u), l), delete: (u) => E.marks.delete(String(u)) }), registerHoverProvider: (l, h) => ((E.hover = h), {}) },
  window: { showErrorMessage: (m) => E.errors.push(m), showInformationMessage: (m) => E.infos.push(m), createTreeView: (id, o) => ((E.trees ??= {})[id] = o.treeDataProvider, (E.tree ??= o.treeDataProvider), { visible: true, onDidChangeVisibility: () => ({}) }), createTerminal: (o) => { const t = { ...o, text: "", show() {}, sendText(x) { t.text += x; } }; E.terminals.push(t); return t; }, showOpenDialog: async () => E.open.shift(), showInputBox: async () => E.typed.shift(), showTextDocument: async (d) => E.shown.push(d.content) },
  commands: { registerCommand: (id, f) => ((E.commands[id] = f), {}), executeCommand: async (...a) => E.ran.push(a) },
};
vscode.window.showQuickPick = async (l) => { const want = E.picks.shift(); return want && l.find((x) => x.label === want || x.id === want); };
const load = Module._load; Module._load = (id, ...a) => (id === "vscode" ? vscode : load(id, ...a));
const X = require(join(HERE, "extension.js")), context = { subscriptions: [] }; X.activate(context);
const doc = (text, languageId = "javascript") => ({ languageId, uri: uri(`/x.${languageId}`), getText: (r) => (r ? text.split("\n")[r.start.line].slice(r.start.character, r.end.character) : text), positionAt: (i) => { const b = text.slice(0, i).split("\n"); return { line: b.length - 1, character: b.at(-1).length }; }, lineAt: (n) => ({ text: text.split("\n")[n] }), getWordRangeAtPosition: (p, re) => { for (const m of text.split("\n")[p.line].matchAll(new RegExp(re, "g"))) if (m.index <= p.character && p.character <= m.index + m[0].length) return new Range(p.line, m.index, p.line, m.index + m[0].length); return undefined; } });

after(() => { for (const s of context.subscriptions) s?.dispose?.(); rmSync(home, { recursive: true, force: true }); });

test("pointing at an API says what can be done, in the spelling of every language, and never at a word that only looks like one", () => {
  for (const line of ["kit.pos.sales.each()", "await kit.Pos.Sales.EachAsync()", "$kit->pos->sales->each()", "kit.invoicing.credit_notes.make({})", "kit.Invoicing.CreditNotes.MakeAsync(x)"]) {
    const at = line.search(/sales|credit/i), h = E.hover.provideHover(doc(line), { line: 0, character: at + 1 }); assert.ok(h, line); assert.match(h.contents.value, /credit/i.test(line) ? /LynkInv[^]*What you can do: make\n[^]*\/developers\/api\/invoicing/ : /LynkPOS[^]*What you can do: list, each, get\n[^]*\/developers\/api\/pos/);
    assert.ok(E.hover.provideHover(doc(line), { line: 0, character: line.search(/pos|invoicing/i) + 1 }), line);
  }
  for (const line of ["list.map((x) => x)", "const sales = 1;", "this.chat.open()", "queue.push(1)"]) for (let i = 0; i < line.length; i++) assert.equal(E.hover.provideHover(doc(line), { line: 0, character: i }), null, line);
});
test("a key in the code is marked at its place, a live one as an error, and the mark goes with it", () => {
  const live = `lk_${"live"}_${"a".repeat(24)}`, d = doc(`const a = 1;\nconst key = "${live}";`); E.changed({ document: d }); const [m] = E.marks.get("/x.javascript"); assert.deepEqual([m.severity, m.range.start, m.range.end.character - m.range.start.character], [0, { line: 1, character: 13 }, live.length]); assert.ok(!m.message.includes(live));
  E.opened(doc(`k = "lkwh_${"b".repeat(24)}"`, "python")); assert.equal(E.marks.get("/x.python")[0].severity, 1); E.changed({ document: doc("process.env.LYNKOMNI_KEY") }); assert.deepEqual(E.marks.get("/x.javascript"), []); E.closed(d); assert.ok(!E.marks.has("/x.javascript"));
  E.opened(doc(live, "markdown")); assert.ok(!E.marks.has("/x.markdown"));
});
test("a project is made and opened, something happens, the requests and the way to fix one are there", async () => {
  await E.tree.refresh(); assert.match(E.tree.getTreeItem(E.tree.getChildren()[0]).label, /lynkdev start/);                                  // no app yet: the tool says the next step
  E.picks.push("invoice", "python"); E.open.push([uri(home)]); await E.commands["lynkomni.sample"](); assert.deepEqual(E.errors, []); assert.equal(E.ran[0][0], "vscode.openFolder"); assert.match(readFileSync(join(E.ran[0][1].fsPath, ".env"), "utf8"), /^LYNKOMNI_KEY=lk_test_/);
  E.picks.push("invoice", "python"); E.open.push([uri(home)]); await E.commands["lynkomni.sample"](); assert.match(E.errors.pop(), /already there/); assert.equal(E.ran.length, 1);
  E.picks.push("pos.sales"); await E.commands["lynkomni.happen"](); assert.match(E.infos[0], /^Done\. The new record is /);
  const { execFileSync } = require("node:child_process"); execFileSync(bin, ["get", "pos/catalog"]); try { execFileSync(bin, ["post", "invoicing/invoices", "customer=5"], { stdio: "ignore" }); } catch { /* it is refused, as it should be */ }
  await E.tree.refresh(); const rows = E.tree.getChildren(), bad = rows.find((r) => r.code), item = E.tree.getTreeItem(bad); assert.equal(rows.length, 2); assert.equal(item.iconPath.id, "error"); assert.match(item.description, /^422 wrong_fields/); assert.ok(item.tooltip.length > 10);
  await E.commands[item.command.command](...item.command.arguments); assert.match(E.shown[0], /wrong_fields/); E.typed.push("repeat a request"); await E.commands["lynkomni.docs"](); assert.ok(E.shown[1].length > 60);
  const N = E.trees["lynkomni.notices"]; await N.refresh(); assert.equal(N.getTreeItem(N.getChildren()[0]).label, "No notices yet."); execFileSync(bin, ["scopes"]); const p = require("node:child_process").spawn(bin, ["listen", "http://localhost:9/notices"], { stdio: "ignore" }); await new Promise((r) => setTimeout(r, 900)); execFileSync(bin, ["happen", "pos.sales"]); await new Promise((r) => setTimeout(r, 1200)); p.kill();
  await E.commands["lynkomni.refresh"](); const n = N.getChildren()[0], shown = N.getTreeItem(n); assert.match(shown.label, /^\d+ \w+$/); assert.ok(["queued", "sent"].includes(shown.description)); assert.match(shown.tooltip, /localhost:9\/notices/); await E.commands["lynkomni.resend"](); assert.equal(E.infos.pop(), "No notice failed.");
  E.commands["lynkomni.practice"](); assert.match(E.terminals[0].text, /lynkdev run --env \.env --notices$/);
});
test("without the tool it says what to do, and a cancelled choice does nothing", async () => {
  E.tool = join(home, "none"); E.picks.push("pos.sales"); await E.commands["lynkomni.happen"](); assert.match(E.errors.pop(), /lynkomni\.tool/); E.typed.push("keys"); await E.commands["lynkomni.docs"](); assert.match(E.errors.pop(), /lynkomni\.tool/);
  await E.commands["lynkomni.happen"](); await E.commands["lynkomni.sample"](); await E.commands["lynkomni.docs"](); assert.deepEqual(E.errors, []);
});
