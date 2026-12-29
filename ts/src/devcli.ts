/** LynkDev's command line tool (build section 11): everything a developer does on a practice shop, typed. It works on its own and offline,
 *  on ts/src/devlive.ts; cli/lynkdev.mjs gives it the clock, the file and the network of the developer's own computer. A practice key may be
 *  remembered, a live key never is. Notices go only to the developer's own computer from here. Its words are English: they are read by
 *  scripts and copied into code, like the API's own answers. */
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_SAYS } from "./devcli.generated.js";
import { LiveDoor, doorHeaders, doorOld } from "./devdoor.js";
import type { DevAgent, DoorLevel } from "./devdoor.js";
import { LiveFiles } from "./devfile.js";
import type { DevJob, DfStep } from "./devfile.js";
import { DEV_EVENTS, devApi, devVerify, devWrites } from "./devrules.js";
import { devKnownKind, devTyped } from "./devplaces.js";
import { devReason } from "./devfields.js";
import type { DevFields } from "./devplaces.js";
import { LiveDev, devOwnComputer } from "./devlive.js";
import type { DevAnswer, DevApp, DevDone, DevHook, DevSend, DevSpot, DevWhy } from "./devlive.js";

export interface CliOut { code: 0 | 1 | 2; text: string; json: unknown }
export interface CliDue { hook: string; send: string; url: string; headers: Record<string, string>; body: string; type: string; number: number }
interface Kept { x: string; app: string; place: string; key: string; agent?: string }
const CLI_ME = "me", CLI_WHY: Record<DevWhy, string> = {
  join_first: "The business joins the app on LynkHub first.", rule_name: "Give the automation a name of 1 to 50 characters.", rule_never: "This is never done by itself: a person has to do it.", rule_same: "Only the record that started it can be changed.",
  rule_fields: "Give it the fields this permission takes. See the list on its page of the documentation.", rule_loop: "This would start itself again and again.", rule_first: "The business allows the permissions it uses first.",
  name: "A name has 1 to 50 characters.", rights: "Your role in this app does not allow it.", scopes: "There is no such permission. See: lynkdev scopes", many: "You reached the most allowed. Stop or delete one first.", prove: "A live key is made on lynkomni.com, where you prove it is you.",
  gone: "It is not there.", in_use: "A key still uses it. Change the key first.", own_role: "Nobody changes their own role.", person: "That is not a username.", days: "Choose 1 to 365 days.", network: "That is not a network address.", events: "The app has no permission for that event. See: lynkdev events", off: "Switch the address on first.", cents: "Write a whole number of cents.", plan: "The plan does not include this.",
  url_https: "The address must start with https.", url_private: "The address is not on the public internet.", url_bad: "The address cannot be used.", place_name: "Give the practice place a name of its own, 1 to 50 characters.", place_many: `An app has at most ${DEVELOPERS.practice.per_app} practice places. Delete one first.`, place_gone: "There is no such practice place. See: lynkdev places",
  time: `A clock moves 1 second to ${DEVELOPERS.practice.longest_step_days} days at a time, and only forward.`, practice_only: "This looks like a real card number. Use made-up data only.", calls: `Choose 1 to ${DEVELOPERS.door.most_calls_a_day} calls a day.`, cloud_soon: "Real notices into your cloud are coming soon. Practice works now.", file: "The file has problems. Nothing was changed.", moved: "The app changed since the steps were shown. Look at them again.", last_scope: "An app keeps at least one permission.", alarm: `Choose how many, from 1 to ${DEVELOPERS.more.alarms.most}, and 1 or 24 hours.`, event: "Use small letters, numbers and full stops, like report.sent.", window: "Choose a start before the end, within the last 30 days.", no_fields: "Write at least one field=value.", too_big: "This is more than a practice place holds." };
export const CLI_HELP: readonly (readonly [string, string])[] = [
  ["start [name]", "Make an app, a practice shop and a key, ready to use"], ["apps", "Your apps"], ["app <name> [permission...]", "Make an app, or choose one that is there"], ["scopes [api]", "Every permission you can ask for"], ["events", "The events your app may be told about"],
  ["places", "The practice places of this app"], ["place <name> [--sample shop|empty] [--copy <place>]", "Make a practice place, or choose one that is there"], ["reset [--sample shop|empty]", "Start this place again"], ["forward <n>s|m|h|d", "Move this place's clock forward"], ["delete <place>", "Delete a practice place and stop its keys"],
  ["key", "Make a key for this place and remember it"], ["get <api>/<records>[/<record>]", "Read records, or one record"], ["post <api>/<records> field=value...", "Make a record"], ["patch <api>/<records>/<record> field=value...", "Change a record"], ["fill <file.json>", "Add many records at once, all or none"],
  ["happen <api>.<records> [field=value...]", "Something happens in the shop itself"], ["record <record>", "Everything about one record"], ["log [--errors]", "Your requests, and how to fix those that failed"],
  ["listen <http://localhost:...> [event...]", "Send this app's notices to your own computer"], ["agent <name> [look|ask] [permission...]", "Let an AI tool work in this practice place, for you only"], ["agents", "Your agents, what they did and what waits for your yes"], ["yes <number>", "Say yes to a change an agent asked for"], ["no <number>", "Say no to it"], ["remove <agent>", "Take an agent away"], ["door", "The agents' door on this computer, for an AI tool to start by itself"],
  ["settings", "This app's settings as a file: lynkdev settings > lynkdev.json"], ["preview <file> [--remove]", "The steps from the app as it is to what the file says; nothing changes"], ["apply <file> [--remove]", "Do those steps. --remove also takes away what the file does not name"], ["batch <file>|results", "Many requests from one file, one a line, checked whole first"],
  ["docs [page or error or words]", "Read the documentation here: a page, an error, or what fits your words"], ["notices", "The notices of this app, newest first, and what became of each"], ["resend", "Send the failed notices again"], ["verify <secret> <signature> <file>", "Is this notice really signed by LynkOmni?"], ["serve [--port 8787]", "Answer your own code at http://localhost, like the real API"], ["sample [sales|invoice|notices] [language] [folder]", "Make a small project that already works, with its kit and your practice key"], ["run [--notices] [--port 8787] <your command>", "Start your program with the practice shop beside it"], ["shell", "Type commands one after another"], ["help [command]", "This list"]];

/** Splits what was typed in the shell, with quotes kept together. */
export function cliWords(line: string): string[] { const out: string[] = []; let now = "", on = false, q = ""; for (const c of line) { if (q) { if (c === q) q = ""; else now += c; } else if (c === "'" || c === '"') { q = c; on = true; } else if (/\s/.test(c)) { if (on) out.push(now); now = ""; on = false; } else { now += c; on = true; } } if (on) out.push(now); return out; }
/** field=value: whole numbers, yes and no become what they are; field==value stays text. */
export function cliFields(words: readonly string[]): DevFields | string {
  const f: DevFields = {};
  for (const w of words) {
    const i = w.indexOf("="); if (i < 1) return w; const text = w[i + 1] === "=", v = w.slice(i + (text ? 2 : 1)), k = w.slice(0, i);
    f[k] = text ? v : devTyped(v);
  }
  return f;
}
/** api/records/record as a permission: GET reads, everything else writes. */
export function cliScope(method: string, path: string): { scope: string; path: string } | null {
  const [p = "", q = ""] = path.replace(/^\/?(v1\/)?/, "").split("?"), [api = "", rec = "", id = "", more] = p.split("/"), a = devApi(api); if (!a || !rec || more !== undefined) return null;
  const s = a.scopes.find((x) => x.slice(0, x.lastIndexOf(".")) === rec && devWrites(`${api}:${x}`) === (method !== "GET")); return s ? { scope: `${api}:${s}`, path: `/v1/${api}/${rec}${id ? `/${id}` : ""}${q ? `?${q}` : ""}` } : null;
}
const CLI_NAMED: Record<string, true> = { sample: true, copy: true, port: true, repeat: true };

export class DevCli {
  X: LiveDev; private at: Omit<Kept, "x"> = { app: "", place: "", key: "", agent: "" }; private n = 0;
  /** Who types: on the page it is the person signed in. */
  me: string = CLI_ME;
  constructor(kept: string | null, now: () => number, private random?: (n: number) => string) {
    if (kept) { const k = JSON.parse(kept) as Kept; this.X = LiveDev.from(k.x, now, random); this.at = { app: k.app, place: k.place, key: k.key, agent: k.agent ?? "" }; } else this.X = random ? new LiveDev(now, random) : new LiveDev(now);
  }
  /** Works on what the page shows: its app and its practice place. */
  on(X: LiveDev, me: string, app: string, place: string): this { this.X = X; this.me = me; if (this.at.app !== app || this.at.place !== place) this.at = { app, place, key: "", agent: "" }; return this; }
  /** Where the last command left it. */
  get where(): { app: string; place: string } { return { app: this.at.app, place: this.at.place }; }
  private get own(): DevApp[] { return this.X.apps.filter((a) => this.X.role(a, this.me)); }
  keep(): string { return JSON.stringify({ x: this.X.keep(), ...this.at }); }
  get door(): LiveDoor { return new LiveDoor(this.X, (c) => DEV_SAYS[c] ?? ["Refused.", ""]); }
  /** One message for the agents' door: from this computer's pipe with the agent made last, or over http with its key and headers. */
  agentSays(msg: unknown, old: boolean, over?: { key: string; headers: Record<string, string | undefined> }): { status: number; body: Record<string, unknown> | null } {
    const x = this.door.by(over ? over.key : this.at.agent ?? ""), m = !!msg && typeof msg === "object" && !Array.isArray(msg) ? (msg as Record<string, unknown>) : null, id = m && "id" in m ? { id: m["id"] } : {};
    if (!x) return { status: 401, body: { jsonrpc: "2.0", ...id, error: { code: 401, message: 'No agent opens this door. Make one first: lynkdev agent "My agent"' } } };
    const was = over ? doorOld(over.headers["mcp-protocol-version"]) : old;
    if (over && !was && m && m["method"] !== "initialize" && "id" in m) { const bad = doorHeaders(m, over.headers); if (bad) return { status: 400, body: { jsonrpc: "2.0", ...id, error: { code: -32020, message: `Header mismatch: ${bad}` } } }; }
    return this.door.answer(x, msg, was);
  }
  /** What waits for a yes, from every agent, oldest first. */
  private asks(a: DevApp): { g: DevAgent; n: number }[] { return this.door.list(a).flatMap((g) => g.waits.filter((w) => w.state === "waiting" && w.at > this.X.now() - DEVELOPERS.door.waits_hours * 3600).map((w) => ({ g, n: w.n, at: w.at }))).sort((x, y) => x.at - y.at); }
  private files = (): LiveFiles => new LiveFiles(this.X);
  private step(x: DfStep): string[] { return [x.do, x.what, x.name, x.to === null ? "" : typeof x.to === "string" ? x.to : JSON.stringify(x.to)]; }
  private jobSaid(j: DevJob): CliOut { const n = (f: (s: number | null) => boolean): number => j.rows.filter((r) => f(r.status)).length, d = { state: j.state, lines: j.rows.length, done: n((s) => s !== null && s < 400), refused: n((s) => s !== null && s >= 400), waiting: n((s) => s === null) }; return { code: d.refused ? 1 : 0, text: `${d.done} done, ${d.refused} refused, ${d.waiting} waiting.${d.waiting ? "" : " See each answer: lynkdev batch results"}`, json: d }; }
  /** The next lines of a batch that waits for the speed limit; the tool asks again each second. */
  batchGo(): CliOut | null { const a = this.app, j = a?.jobs.at(-1); if (!a || !j) return null; this.files().run(a.id, this.me); return this.jobSaid(j); }
  private get app(): DevApp | undefined { return this.X.app(this.at.app); }
  private spot(a: DevApp, id = this.at.place): DevSpot | undefined { return a.places.find((p) => p.id === id || p.doc.name.toLowerCase() === id.toLowerCase()); }
  private ok(text: string, json: unknown = { ok: true }): CliOut { return { code: 0, text, json }; }
  private no(text: string, why = "refused"): CliOut { return { code: 1, text, json: { error: { code: why, message: text } } }; }
  private how(cmd: string): CliOut { const h = CLI_HELP.find(([c]) => c.split(" ")[0] === cmd); return { code: 2, text: h ? `Use: lynkdev ${h[0]}` : "There is no such command. See: lynkdev help", json: { error: { code: "usage", message: h ? h[0] : "help" } } }; }
  private said(r: DevDone<object>, text: string, json?: unknown): CliOut { return r.ok ? this.ok(text, json) : this.no(CLI_WHY[r.why], r.why); }
  private table(rows: readonly (readonly string[])[]): string { const w = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => [...(r[i] ?? "")].length))); return rows.map((r) => r.map((c, i) => (i === r.length - 1 ? c : c + " ".repeat(w[i]! - [...c].length))).join("  ")).join("\n"); }
  private time(t: number): string { return new Date(t * 1000).toISOString().slice(0, 19).replace("T", " ") + " UTC"; }
  private answer(a: DevAnswer): CliOut {
    if (a.status < 400) return this.ok(JSON.stringify(a.body, null, 2) + (a.again ? "\n(The same answer again: nothing was done twice.)" : ""), a.body);
    const e = (a.body as { error: { code: string; message?: string; fields?: string[] } }).error, code = e.code, [m0, fix] = DEV_SAYS[code] ?? ["Refused.", ""], m = devReason(m0, e); return { code: 1, text: `${a.status} ${code}\n${m} ${fix}`, json: { error: { code, message: m, fix, ...(e.fields ? { fields: e.fields } : {}), request_id: a.id } } };
  }
  /** The front door of `serve`: the developer's own code is answered as the real API answers it. */
  front(method: string, url: string, auth: string, repeat: string, body: string): { status: number; body: unknown; id: string } {
    const key = /^Bearer (\S+)$/.exec(auth)?.[1] ?? "", s = cliScope(method, url); let b: unknown = null;
    if (body) { try { b = JSON.parse(body); } catch { return { status: 400, body: { error: { code: "refused", message: "The body is not JSON.", fix: "Send a JSON object." } }, id: "" }; } }
    const a = this.X.call(key, s?.scope ?? "nothing:here", "practice", method, b, repeat, "127.0.0.1", s?.path ?? ""); if (a.status < 400) return { status: a.status, body: a.body, id: a.id };
    const e = (a.body as { error: { code: string; message?: string; fields?: string[] } }).error, [m, fix] = DEV_SAYS[e.code] ?? ["Refused.", ""]; return { status: a.status, body: { error: { code: e.code, message: devReason(m, e), fix, ...(e.fields ? { fields: e.fields } : {}), request_id: a.id } }, id: a.id };
  }
  /** What a program on this computer needs to run beside the practice shop; what is missing is made. `notices` is the address it listens at. */
  given(notices: string | null): { key: string; secret: string; hook: string } | CliOut {
    for (const [missing, cmd] of [[!this.app, ["start", "Sample"]], [!this.at.place, ["place", "Practice shop"]], [!this.at.key, ["key"]]] as [boolean, string[]][]) if (missing && !(cmd[0] !== "start" && this.at.key)) { const r = this.run(cmd); if (r.code) return r; }
    if (!notices) return { key: this.at.key, secret: "", hook: "" }; const r = this.run(["listen", notices]); if (r.code) return r; const j = r.json as { secret: string; listening: string }; return { key: this.at.key, secret: j.secret, hook: j.listening };
  }
  /** The notices that are due for one address on this computer, signed; `settled` says what became of each. */
  due(hook: string, now = this.X.now()): CliDue[] {
    const h = this.app?.hooks.find((x) => x.id === hook); if (!h || h.on !== "on") return [];
    return h.sends.filter((s) => (s.state === "queued" || s.state === "sent") && s.next !== null && s.next <= now).map((s) => { this.X.sign(h, s); return { hook, send: s.id, url: h.url, headers: { "Content-Type": "application/json", "LynkOmni-Delivery": s.id, "LynkOmni-Signature": s.signed }, body: s.body, type: s.type, number: s.n }; });
  }
  settled(hook: string, send: string, said: number | string): string {
    const h = this.app?.hooks.find((x) => x.id === hook), s = h?.sends.find((x) => x.id === send); if (!h || !s || s.next === null) return "";
    const ok = this.X.settle(h, s, said); return `${this.time(this.X.now())}  ${s.n}  ${s.type}  ${said}  ${ok ? "confirmed" : s.next === null ? "failed" : `next try in ${s.next - this.X.now()} s`}`;
  }

  /** The documentation, handed in by whoever opens this tool: ts/src/docslive.ts docTerminal, in the words it has. */
  docs: ((asked: readonly string[]) => { ok: boolean; text: string; json: unknown }) | null = null;
  run(argv: readonly string[]): CliOut {
    const flags: Record<string, string> = {}, w: string[] = [];
    for (let i = 0; i < argv.length; i++) { const x = argv[i]!; if (!x.startsWith("--")) { w.push(x); continue; } const [k = "", v] = [x.slice(2).split("=")[0]!, x.includes("=") ? x.slice(x.indexOf("=") + 1) : undefined]; if (!CLI_NAMED[k] && !["errors", "json", "remove"].includes(k)) return { code: 2, text: `There is no --${k}. See: lynkdev help`, json: { error: { code: "usage", message: k } } }; if (CLI_NAMED[k] && v === undefined && argv[i + 1] === undefined) return this.how(w[0] ?? ""); flags[k] = CLI_NAMED[k] ? v ?? argv[++i]! : "yes"; }
    const [cmd = "help", one = "", ...rest] = w, X = this.X;
    if (cmd === "help") { const l = one ? CLI_HELP.filter(([c]) => c.split(" ")[0] === one) : CLI_HELP; return l.length ? this.ok(`${one ? "" : "LynkDev on this computer. Everything here is practice: no real business is reached, and it works offline.\n\n"}${this.table(l.map(([c, d]) => [`lynkdev ${c}`, d]))}${one ? "" : "\n\nAdd --json for an answer a script can read."}`, l.map(([c, d]) => ({ command: c, does: d }))) : this.how(one); }
    if (cmd === "docs") { const d = this.docs?.([one, ...rest].filter(Boolean)); return d ? { code: d.ok ? 0 : 1, text: d.text, json: d.json } : this.no("The documentation is at https://lynkomni.com/developers/docs", "no_docs"); }
    if (cmd === "scopes") { const l = DEVELOPERS.apis.filter((a) => !one || a.id === one); return l.length ? this.ok(this.table(l.map((a) => [a.name, a.scopes.map((s) => `${a.id}:${s}`).join(" ")])), l.flatMap((a) => a.scopes.map((s) => `${a.id}:${s}`))) : this.no("There is no such API.", "unknown_api"); }
    if (cmd === "verify") { const [sig = "", body] = rest; return !one || !sig || body === undefined ? this.how(cmd) : devVerify(one, sig, body, X.now()) ? this.ok("Yes. LynkOmni signed this notice within the last 5 minutes.", { signed: true }) : { code: 1, text: "No. The secret, the text or the time does not match.", json: { signed: false } }; }
    if (cmd === "start") {
      const want = ["pos:sales.read", "pos:catalog.read", "pos:catalog.write", "stock:stock.read", "invoicing:invoices.read", "invoicing:invoices.write"], a = X.create(this.me, one || "My app", want); if (!a.ok) return this.no(CLI_WHY[a.why], a.why);
      this.at = { app: a.app.id, place: "", key: "" }; const p = X.newPlace(a.app.id, this.me, "Practice shop"); if (!p.ok) return this.no(CLI_WHY[p.why], p.why); this.at.place = p.place.id; const k = this.key(a.app);
      return k.code ? k : this.ok(`Ready. "${a.app.name}" has a practice shop with ${p.place.doc.records.length} records.\n${k.text}\n\nTry: lynkdev get invoicing/invoices`, { app: a.app.name, place: p.place.doc.name, key: this.at.key });
    }
    if (cmd === "apps") return this.ok(this.own.length ? this.table(this.own.map((a) => [a.id === this.at.app ? "*" : " ", a.name, a.scopes.join(" ")])) : "No apps yet. Try: lynkdev start", this.own.map((a) => ({ name: a.name, scopes: a.scopes, chosen: a.id === this.at.app })));
    if (cmd === "app") {
      if (!one) return this.how(cmd); const old = this.own.find((a) => a.name.toLowerCase() === one.toLowerCase());
      if (old) { if (rest.length) { const r = X.askMore(old.id, this.me, rest); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); } if (this.at.app !== old.id) this.at = { app: old.id, place: old.places[0]?.id ?? "", key: "" }; return this.ok(`Now working on "${old.name}".`, { app: old.name, scopes: old.scopes }); }
      const r = X.create(this.me, one, rest); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); this.at = { app: r.app.id, place: "", key: "" }; return this.ok(`"${r.app.name}" is made.`, { app: r.app.name, scopes: r.app.scopes });
    }
    const a = this.app; if (!CLI_HELP.some(([c]) => c.split(" ")[0] === cmd)) return this.how(cmd); if (!a) return this.no("Make an app first: lynkdev start", "no_app");
    const p = this.at.place ? this.spot(a) : undefined, noPlace = (): CliOut => this.no("Make a practice place first: lynkdev place \"My shop\"", "no_place");
    switch (cmd) {
      case "events": { const l = X.eventsFor(a); return this.ok(l.join("\n") || "This app has no permission that brings events.", l); }
      case "places": return this.ok(a.places.length ? this.table(a.places.map((x) => [x.id === p?.id ? "*" : " ", x.doc.name, `${x.doc.records.length} records`, this.time(X.now() + x.doc.ahead)])) : "No practice places yet.", a.places.map((x) => ({ name: x.doc.name, records: x.doc.records.length, ahead_seconds: x.doc.ahead, chosen: x.id === p?.id })));
      case "place": {
        if (!one) return this.how(cmd); const old = this.spot(a, one); if (old) { if (old.id !== this.at.place) this.at = { ...this.at, place: old.id, key: "" }; return this.ok(`Now working in "${old.doc.name}".`, { place: old.doc.name }); }
        const c = flags["copy"] ? this.spot(a, flags["copy"]) : null; if (c === undefined) return this.no(CLI_WHY.place_gone, "place_gone"); if (flags["sample"] && !(flags["sample"] in DEVELOPERS.practice.samples)) return this.how(cmd);
        const r = X.newPlace(a.id, this.me, one, flags["sample"] ?? "shop", c?.id ?? null); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); this.at = { ...this.at, place: r.place.id, key: "" }; return this.ok(`"${one}" is ready with ${r.place.doc.records.length} records. Make its key: lynkdev key`, { place: r.place.doc.name, records: r.place.doc.records.length });
      }
      case "delete": { const d = one ? this.spot(a, one) : undefined; if (!one) return this.how(cmd); if (!d) return this.no(CLI_WHY.place_gone, "place_gone"); const r = X.deletePlace(a.id, this.me, d.id); if (r.ok && this.at.place === d.id) this.at = { ...this.at, place: a.places[0]?.id ?? "", key: "" }; return this.said(r, `"${d.doc.name}" is deleted and its keys no longer work.`); }
      case "reset": { if (!p) return noPlace(); const s = flags["sample"] ?? "shop"; return s in DEVELOPERS.practice.samples ? this.said(X.resetPlace(a.id, this.me, p.id, s), `"${p.doc.name}" starts again.`) : this.how(cmd); }
      case "forward": { if (!p) return noPlace(); const m = /^(\d{1,9})([smhd])$/.exec(one); if (!m) return this.how(cmd); const r = X.forwardPlace(a.id, this.me, p.id, Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as "s" | "m" | "h" | "d"]); return this.said(r, `It is now ${this.time(X.now() + p.doc.ahead)} in "${p.doc.name}".`, { ahead_seconds: p.doc.ahead }); }
      case "key": return p ? this.key(a) : noPlace();
      case "get": case "post": case "patch": {
        const m = cmd.toUpperCase(), s = cliScope(m, one); if (!one) return this.how(cmd); if (!s) return this.no("There is nothing at that address. See: lynkdev scopes", "unknown_scope"); if (!this.at.key) return this.no("Make a key first: lynkdev key", "no_key");
        const f = cliFields(rest); if (typeof f === "string") return this.no(`Write it as field=value: ${f}`, "usage"); if (m === "GET" && rest.length) return this.how(cmd);
        return this.answer(X.call(this.at.key, s.scope, "practice", m, m === "GET" ? null : f, flags["repeat"] ?? (m === "POST" ? `cli-${X.now()}-${++this.n}-${X.log.length}` : ""), "127.0.0.1", s.path));
      }
      case "fill": {
        if (!p) return noPlace(); let rows: unknown; try { rows = JSON.parse(one); } catch { return this.no("The file is not JSON.", "not_json"); } if (!Array.isArray(rows)) return this.no('The file holds a list, such as [["pos.catalog", {"name": "Rice"}]].', "not_a_list");
        const r = X.fillPlace(a.id, this.me, p.id, rows); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); return r.bad.length ? { code: 1, text: `Nothing was added.\n${r.bad.map((b) => `Row ${b.row}: ${b.why === "unknown_scope" ? "there is no such kind of record." : CLI_WHY[b.why as DevWhy]}`).join("\n")}`, json: { added: 0, problems: r.bad } } : this.ok(`${r.added} records added.`, { added: r.added, problems: [] });
      }
      case "happen": { if (!p) return noPlace(); if (!one) return this.how(cmd); if (!devKnownKind(one)) return this.no("There is no such kind of record. Write it like pos.sales", "unknown_scope"); const f = cliFields(rest.length ? rest : ["note=sample"]); if (typeof f === "string") return this.no(`Write it as field=value: ${f}`, "usage"); const r = X.happenIn(a.id, this.me, p.id, one, f); return r.ok ? this.ok(`Done. The new record is ${r.record.id}.`, { id: r.record.id }) : this.no(CLI_WHY[r.why], r.why); }
      case "record": {
        if (!p) return noPlace(); if (!one) return this.how(cmd); const r = X.about(a, p.id, one); if (!r) return this.no(DEV_SAYS["not_found"]!.join(" "), "not_found"); const who = (by: string): string => { const k = a.keys.find((x) => x.id === by); return k ? `key …${k.hint}` : by; };
        const part = (h: string, l: string[][]): string => (l.length ? `\n\n${h}\n${this.table(l)}` : "");
        return this.ok(`${r.record.id}  ${r.record.kind}\n${JSON.stringify(r.record.fields, null, 2)}${part("History", r.record.history.map((h) => [this.time(h.at), who(h.by), h.did, h.fields.join(", ")]))}${part("Belongs with", r.related.map((x) => [x.id, x.kind, x.how === "names" ? "this record names it" : "it names this record"]))}${part("Requests", r.requests.map((q) => [this.time(q.at), q.method, q.scope, String(q.status)]))}${part("Notices", r.notices.map((s) => [String(s.n), s.type, s.state, `tried: ${s.tries}`]))}`,
          { id: r.record.id, kind: r.record.kind, fields: r.record.fields, history: r.record.history, related: r.related, requests: r.requests.map((q) => ({ id: q.id, method: q.method, scope: q.scope, status: q.status, at: q.at })), notices: r.notices.map((s) => ({ number: s.n, type: s.type, state: s.state, tries: s.tries })) });
      }
      case "log": { const l = X.requests(a.id, flags["errors"] === "yes").slice(0, 50); return this.ok(l.length ? this.table(l.map((q) => [this.time(q.at), q.method, q.scope, String(q.status), q.code ? (DEV_SAYS[q.code] ?? ["", ""]).join(" ") : ""])) : "No requests yet.", l.map((q) => ({ id: q.id, at: q.at, method: q.method, scope: q.scope, status: q.status, code: q.code, ...(q.code ? { fix: DEV_SAYS[q.code]?.[1] } : {}) }))); }
      case "listen": {
        if (!one) return this.how(cmd); if (!devOwnComputer(one)) return this.no("Only an address on this computer, such as http://localhost:3000/notices", "not_this_computer");
        const can = X.eventsFor(a), ev = rest.length ? rest : can, bad = ev.find((e) => !DEV_EVENTS[e]); if (bad) return this.no(`${bad} is not an event. See: lynkdev events`, "events");
        a.hooks = a.hooks.filter((h) => h.url !== one); const r = X.addHook(a.id, this.me, "test", one, ev, true); return r.ok ? this.ok(`Listening for ${ev.length} events.\nSecret: ${r.secret}`, { listening: r.hook.id, secret: r.secret, events: r.hook.events }) : this.no(CLI_WHY[r.why], r.why);
      }
      case "agent": {
        if (!p) return noPlace(); if (!one) return this.how(cmd); const lv = rest[0] === "look" || rest[0] === "ask" ? (rest.shift() as DoorLevel) : "ask", r = this.door.make(a.id, this.me, one, rest.length ? rest : a.scopes, lv, p.id); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); this.at.agent = r.key;
        return this.ok(`"${r.agent.name}" may work in "${p.doc.name}"${lv === "ask" ? ", and each change waits for your yes" : " and only looks"}.\nKey: ${r.key}\n\nAn AI tool on this computer starts its door with: lynkdev door`, { agent: r.agent.name, key: r.key, level: lv });
      }
      case "agents": {
        const l = this.door.list(a), w = this.asks(a).map((x, i) => ({ i: i + 1, name: x.g.name, y: x.g.waits.find((z) => z.n === x.n)! })); if (!l.length) return this.ok('No agents yet. Try: lynkdev agent "My agent"', { agents: [], waiting: [] });
        return this.ok(`${this.table(l.map((g) => [g.name, g.level === "ask" ? "asks before each change" : "only looks", g.on ? "on" : "stopped", `${g.log.length} calls`]))}${w.length ? `\n\nWaiting for your yes\n${this.table(w.map((x) => [String(x.i), x.name, x.y.tool, JSON.stringify(x.y.args)]))}` : ""}`, { agents: l.map((g) => ({ name: g.name, level: g.level, on: g.on, log: g.log })), waiting: w.map((x) => ({ number: x.i, agent: x.name, tool: x.y.tool, args: x.y.args })) });
      }
      case "yes": case "no": { if (!/^[1-9]\d*$/.test(one)) return this.how(cmd); const x = this.asks(a)[Number(one) - 1]; if (!x) return this.no("Nothing waits with that number. See: lynkdev agents", "gone"); const r = this.door.decide(a.id, this.me, x.g.id, x.n, cmd === "yes"); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); return r.state === "refused" ? this.ok("It was not done.", { state: r.state }) : this.answer({ status: r.state === "done" ? 200 : 422, body: r.answer, again: false, id: "" }); }
      case "remove": { if (!one) return this.how(cmd); const g = this.door.list(a).find((x) => x.name.toLowerCase() === one.toLowerCase()); return g ? this.said(this.door.remove(a.id, this.me, g.id), `"${g.name}" is gone and its key no longer works.`) : this.no("There is no such agent. See: lynkdev agents", "gone"); }
      case "settings": { const t = this.files().write(a); return this.ok(t.trimEnd(), JSON.parse(t)); }
      case "preview": case "apply": {
        if (!one) return this.how(cmd); const gone = flags["remove"] === "yes", v = this.files().preview(a, one, gone);
        if (v.problems.length) return { code: 1, text: `Nothing was changed.\n${this.table(v.problems.map(([at, why]) => [at || "file", why]))}`, json: { problems: v.problems } };
        const l = v.steps.length ? this.table(v.steps.map((x) => this.step(x))) : "The app already matches the file.", stay = v.left.length ? `\n\nNot in the file, so it stays (--remove takes it away)\n${this.table(v.left.map((x) => [x.what, x.name]))}` : "";
        if (cmd === "preview") return this.ok(l + stay, { steps: v.steps, left: v.left }); const r = this.files().apply(a.id, this.me, one, v.mark, gone); if (!r.ok) return this.no(CLI_WHY[r.why], r.why);
        return this.ok(`${l}${stay}\n\n${r.done} steps done.${Object.entries(r.secrets).map(([u, x]) => `\nSecret for ${u}: ${x}`).join("")}`, { done: r.done, secrets: r.secrets });
      }
      case "batch": {
        if (!one) return this.how(cmd); if (one === "results") { const j = a.jobs.at(-1); return j ? this.ok(LiveFiles.results(j).trimEnd(), j.rows.map((x) => ({ ref: x.ref, status: x.status, answer: x.answer }))) : this.no("No file was sent yet.", "gone"); } if (!p) return noPlace();
        const r = this.files().start(a.id, this.me, p.id, one); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); if (!r.job) return { code: 1, text: `Nothing was sent.\n${this.table(r.problems.map(([n, why]) => [n ? `line ${n}` : "file", why]))}`, json: { problems: r.problems } }; return this.batchGo()!;
      }
      case "notices": { const l = a.hooks.flatMap((h) => h.sends.map((s) => ({ number: s.n, type: s.type, state: s.state, tries: s.tries, to: h.url, said: s.said }))).sort((x, y) => y.number - x.number).slice(0, 50); return this.ok(l.length ? this.table(l.map((x) => [String(x.number), x.type, x.state, `tried: ${x.tries}`, x.to])) : "No notices yet. Try: lynkdev run --notices", l); }
      case "resend": { let n = 0; for (const h of a.hooks) { const r = X.resend(a.id, this.me, h.id); if (r.ok) n += r.n; } return this.ok(n ? `${n} notices are sent again.` : "No notice failed.", { again: n }); }
      default: return this.how(cmd);
    }
  }
  private key(a: DevApp): CliOut { const r = this.X.newKey(a.id, this.me, "test", false, { place: this.at.place }); if (!r.ok) return this.no(CLI_WHY[r.why], r.why); this.at.key = r.key; return this.ok(`Key: ${r.key}\nIt is remembered here and works only in this practice place.`, { key: r.key }); }
}
export type { DevHook, DevSend };
