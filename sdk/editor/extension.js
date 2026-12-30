"use strict";
// LynkOmni in a code editor. It only calls the command line tool on this computer, so everything here is practice and works without internet;
// nothing is sent anywhere and nothing is counted. The list of APIs is written by sdk/editor/build.mjs from the registers.
const vscode = require("vscode");
const { execFile } = require("node:child_process");
const { apis } = require("./apis.json");

const LANGUAGES = ["csharp", "go", "java", "javascript", "typescript", "php", "python", "ruby"], KEY = /\b(lk_live_|lk_test_|lkwh_)[A-Za-z0-9_-]{16,}/g;
const plain = (word) => word.toLowerCase().replace(/[^a-z]/g, "");          // pos.sales, Pos.Sales and pos->sales are the same words
const KNOWN = new Map(Object.entries(apis).map(([id, a]) => [plain(id), { id, ...a, records: new Map(Object.entries(a.records).map(([r, w]) => [plain(r), { r, w }])) }]));
const WAYS = { l: "list, each", g: "get", m: "make", c: "change", r: "read" };
const tool = () => vscode.workspace.getConfiguration("lynkomni").get("tool") || "lynkdev";
const folder = () => vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

/** Starts the tool. On Windows it is a command file, which needs a shell, so only plain words and paths are let through there. */
function start(args, done) {
  const windows = process.platform === "win32"; if (windows && !args.every((a) => /^[\w./:\\ -]+$/.test(a))) return done({ message: "Use letters, numbers and spaces only." }, "", "");
  execFile(windows ? `"${tool()}"` : tool(), windows ? args.map((a) => `"${a}"`) : args, { cwd: folder(), timeout: 20000, shell: windows }, done);
}
/** One command of the tool, answered as data. */
function ask(args) {
  return new Promise((done) => start([...args, "--json"], (error, out, err) => {
    if (error?.code === "ENOENT") return done({ why: "The command line tool lynkdev is not on this computer yet. Set its place under lynkomni.tool." });
    let answer = null; try { answer = JSON.parse(out || err); } catch { /* said below */ }
    done(error || answer === null ? { why: answer?.error?.message || String(err || out || error?.message || "").trim() || "lynkdev gave no answer." } : { answer });
  }));
}
const said = (r) => { if (r.why) vscode.window.showErrorMessage(r.why); return r.why ? null : r.answer; };

/** The name in front of a dot, an arrow or a question mark with a dot at the end of a line, or null. Read letter by letter from the end, so a long line is as quick as a short one. */
function owner(before) {
  let s = before.trimEnd(); const sign = ["?.", "->", "."].find((x) => s.endsWith(x)); if (!sign) return null;
  s = s.slice(0, -sign.length).trimEnd(); let at = s.length; while (at > 0 && /[A-Za-z_]/.test(s[at - 1])) at -= 1;
  return s.slice(at) || null;
}
/** What an API's name in the code means, or null. */
function meaning(before, word, after = "") {
  const parent = owner(before), child = /^\s*(?:\.|->|\?\.)\s*([A-Za-z_]+)/.exec(after), pairs = [[parent, word], [parent && word, child?.[1]]];   // an API's name counts only with one of its records beside it: list.map is no map
  for (const [a, r] of pairs) { const api = a && r && KNOWN.get(plain(a)), one = api?.records.get(plain(r)); if (one) return { name: api.name, id: api.id, record: one.r, ways: [...one.w].map((w) => WAYS[w]).join(", ") }; }
  return null;
}
const hover = { provideHover(document, position) {
  const range = document.getWordRangeAtPosition(position, /[A-Za-z_]+/); if (!range) return null; const line = document.lineAt(position.line).text, m = meaning(line.slice(0, range.start.character), document.getText(range), line.slice(range.end.character)); if (!m) return null;
  return new vscode.Hover(new vscode.MarkdownString(`**${m.name}** · ${m.record}\n\nWhat you can do: ${m.ways}\n\n[The API's page](https://lynkomni.com/developers/api/${m.id})`), range);
} };

/** A key in the code ends up where others can read it, so it is marked at once. */
function keysIn(text) { return [...text.matchAll(KEY)].map((m) => ({ at: m.index, length: m[0].length, live: m[1] === "lk_live_" })); }
function look(document, marks) {
  if (!LANGUAGES.includes(document.languageId) && document.languageId !== "json") return;
  marks.set(document.uri, keysIn(document.getText()).map((k) => { const d = new vscode.Diagnostic(new vscode.Range(document.positionAt(k.at), document.positionAt(k.at + k.length)), k.live ? "A live key is written here. Take it out, stop it in LynkDev and read a new one from LYNKOMNI_KEY." : "A key is written here. Put it in .env and read it from LYNKOMNI_KEY.", k.live ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning); d.source = "LynkOmni"; return d; }));
}

/** A list that reads itself again: your requests with how to fix those that failed, or the notices with what became of each. */
class Rows {
  constructor(command, none) { this.command = command; this.none = none; this.changed = new vscode.EventEmitter(); this.onDidChangeTreeData = this.changed.event; this.rows = []; this.why = ""; }
  async refresh() { const r = await ask([this.command]), rows = r.answer ?? [], why = r.why ?? ""; if (JSON.stringify([rows, why]) === JSON.stringify([this.rows, this.why])) return; this.rows = rows; this.why = why; this.changed.fire(); }
  getChildren() { return this.why ? [{ text: this.why }] : this.rows.length ? this.rows : [{ text: this.none }]; }
  getTreeItem(row) {
    if (row.text) return new vscode.TreeItem(row.text);
    if (row.type) { const item = new vscode.TreeItem(`${row.number} ${row.type}`); item.description = row.state; item.tooltip = `Tried: ${row.tries}. To: ${row.to}`; item.iconPath = new vscode.ThemeIcon({ confirmed: "pass", failed: "error" }[row.state] ?? "clock"); return item; }
    const item = new vscode.TreeItem(`${row.method} ${row.scope}`); item.description = `${row.status}${row.code ? ` ${row.code}` : ""}`; item.tooltip = row.fix || `${row.id}`;
    item.iconPath = new vscode.ThemeIcon(row.status < 400 ? "pass" : "error"); if (row.code) item.command = { command: "lynkomni.error", title: "How to fix it", arguments: [row.code] }; return item;
  }
}

function terminal(name, words) { const t = vscode.window.createTerminal({ name, cwd: folder() }); t.show(); t.sendText([tool(), ...words].join(" ")); }
async function sample() {
  const project = await vscode.window.showQuickPick([{ label: "sales", detail: "Adds up the sales, for each currency" }, { label: "invoice", detail: "Makes an invoice, even without internet" }, { label: "notices", detail: "Takes the notices LynkOmni sends and checks their signature" }], { title: "Which project?" }); if (!project) return;
  const language = await vscode.window.showQuickPick([["csharp", "C#"], ["go", "Go"], ["java", "Java"], ["javascript", "JavaScript"], ["php", "PHP"], ["python", "Python"], ["ruby", "Ruby"]].map(([id, label]) => ({ id, label })), { title: "Which language?" }); if (!language) return;
  const where = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, title: "Where should its folder be?" }); if (!where?.[0]) return;
  const to = vscode.Uri.joinPath(where[0], `lynk-${project.label}-${language.id}`), made = said(await ask(["sample", project.label, language.id, to.fsPath])); if (made) await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(made.folder), { forceNewWindow: true });
}
async function happen(requests) {
  const all = Object.entries(apis).flatMap(([id, a]) => Object.keys(a.records).map((r) => ({ label: `${id}.${r}`, description: a.name }))), one = await vscode.window.showQuickPick(all, { title: "What happens in the practice shop?" }); if (!one) return;
  const r = said(await ask(["happen", one.label])); if (r) { vscode.window.showInformationMessage(`Done. The new record is ${r.id}.`); await requests.refresh(); }
}
async function docs(words) {
  const text = words ?? await vscode.window.showInputBox({ title: "What are you looking for?", placeHolder: "For example: repeat a request" }); if (!text) return;
  const out = await new Promise((done) => start(["docs", ...text.split(/\s+/).filter((w) => w && !w.startsWith("-"))], (e, o, err) => done(e?.code === "ENOENT" ? "" : o || err))); if (!out) return void said({ why: "The command line tool lynkdev is not on this computer yet. Set its place under lynkomni.tool." });
  await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ content: out, language: "markdown" }), { preview: true });
}

function activate(context) {
  const marks = vscode.languages.createDiagnosticCollection("lynkomni"), requests = new Rows("log", "No requests yet."), notices = new Rows("notices", "No notices yet."), view = vscode.window.createTreeView("lynkomni.requests", { treeDataProvider: requests }), told = vscode.window.createTreeView("lynkomni.notices", { treeDataProvider: notices }), refresh = () => Promise.all([view.visible && requests.refresh(), told.visible && notices.refresh()]), on = (id, work) => vscode.commands.registerCommand(id, work);
  const clock = setInterval(() => void refresh(), 3000);
  context.subscriptions.push(marks, view, told, { dispose: () => clearInterval(clock) }, vscode.languages.registerHoverProvider(LANGUAGES.map((language) => ({ language })), hover),
    vscode.workspace.onDidOpenTextDocument((d) => look(d, marks)), vscode.workspace.onDidChangeTextDocument((e) => look(e.document, marks)), vscode.workspace.onDidCloseTextDocument((d) => marks.delete(d.uri)), view.onDidChangeVisibility(refresh), told.onDidChangeVisibility(refresh),
    on("lynkomni.sample", sample), on("lynkomni.practice", () => terminal("LynkOmni practice", ["run", "--env", ".env", "--notices"])), on("lynkomni.happen", () => happen(requests)), on("lynkomni.docs", () => docs()), on("lynkomni.error", (code) => docs(code)), on("lynkomni.refresh", refresh), on("lynkomni.resend", async () => { const r = said(await ask(["resend"])); if (r) { vscode.window.showInformationMessage(r.again ? `${r.again} notices are sent again.` : "No notice failed."); await notices.refresh(); } }));
  for (const d of vscode.workspace.textDocuments) look(d, marks);
}
module.exports = { activate, deactivate() {}, meaning, keysIn };
