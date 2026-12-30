/** LynkOmni's kit for JavaScript (LynkSDK). For a server or a till, never for a page in a customer's browser: the key is a secret.
 *  Money is a whole number in the smallest unit of its currency; quantities are thousandths; time is seconds since 1970. */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import * as http from "node:http";
import * as https from "node:https";
import { connect } from "node:tls";
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from "node:fs";

// <register>
// Written by tools/sdk_kits.py from LynkOmni's registers: do not edit by hand.
export const API_VERSION = "2026-12-23";
export const KIT_VERSION = "1.1.0";
const TRIES = 4;
const FIRST_WAIT_MS = 500;
const LONGEST_WAIT_MS = 8000;
const TOLD_WAIT_S = 60;
const TIMEOUT_S = 30;
const KEPT = 100;
const TOLERANCE_S = 300;
const RETRY = [429, 500, 502, 503, 504];
const RETRY_CODES = ["repeat_running"];
const NEVER = ["coming_soon", "day_used_up", "agent_day", "rule_day"];
const SAYS = {"no_connection": ["LynkOmni could not be reached.", "Check the connection. A change can be put in the outbox and sent later."], "not_whole": ["Only whole numbers are sent.", "Write money in its smallest unit and quantities in thousandths."], "no_key": ["There is no key.", "Put the key in LYNKOMNI_KEY."], "bad_notice": ["This notice was not signed by LynkOmni, or it is too old.", "Refuse it. Check that the secret and the untouched body are used."], "not_this_way": ["These records cannot be used that way.", "Look at the permission's page in the documentation."], "bad_answer": ["The answer could not be read.", "Try again. A change is safe to send again."]};
const APIS = {
  "pos": {"catalog": "lgmc", "orders": "lgmc", "sales": "lg", "shifts": "lg"},
  "accounting": {"books": "lg", "journal": "m", "reports": "r"},
  "invoicing": {"invoices": "lgm", "credit_notes": "m"},
  "crm": {"contacts": "lgmc", "partners.registrations": "mc", "partners.updates": "lg", "tasks": "lgm"},
  "stock": {"stock": "lg", "holds": "lgmc", "transfers": "lgm", "reorders": "m"},
  "rewards": {"points": "lgmc"},
  "analytics": {"reports": "r", "exports": "lg"},
  "growth": {"campaigns": "lg", "audiences": "lg"},
  "chat": {"conversations": "lgmc", "messages": "m", "queues": "lg", "statuses": "lgm", "notices": "m"},
  "support": {"tickets": "lgmc", "articles": "lgmc"},
  "payments": {"payments": "lgmc", "refunds": "mc"},
  "recovery": {"retries": "lgmc"},
  "checkout": {"paylinks": "lgmc"},
  "assistant": {"assist": "m", "drafts": "m"},
  "cards": {"cards": "mc", "limits": "mc", "statements": "lg"},
  "developer": {"apps": "lgmc", "plans": "lg"},
  "bookings": {"availability": "lg", "bookings": "mc", "layouts": "lg"},
  "essentials": {"purchases": "lgmc"},
  "motion-land": {"units": "lg", "trips": "lg", "places": "lg", "routes": "lg", "maps": "lg"},
  "motion-sea": {"units": "lg", "voyages": "lg", "places": "lg", "maps": "lg"},
  "motion-air": {"units": "lg", "flights": "lg", "places": "lg", "maps": "lg"},
  "map": {"maps": "lg", "places": "lgmc", "areas": "lgmc"},
  "trace": {"shipments": "lgm", "proof": "lg", "passes": "lgmc"},
  "guard": {"assets": "lg", "rules": "lg"},
  "sentry": {"alerts": "lg", "incidents": "lg"},
  "cctv": {"cameras": "lg", "clips": "lg", "alarms": "lg"},
  "gate": {"lanes": "lg", "passages": "lg", "passes": "lgm"},
  "ops": {"apps": "lg", "records": "lgmc"},
  "storefront": {"listings": "lgmc", "orders": "lg", "reviews": "lg", "returns": "lg", "problems": "lg", "deliveries": "lgmc"},
  "translation": {"texts": "m"},
  "identity": {"identity": "lgmc"},
  "usernames": {"shops": "lg"},
  "documents": {"files": "lgm", "documents": "lgmc", "signatures": "mc"},
  "attendance": {"people": "lgmc", "checkins": "lg", "visitors": "lg", "hours": "lg"},
  "queue": {"places": "lg", "tickets": "lgm", "waits": "lg"},
  "survey": {"surveys": "lgm", "answers": "lg", "results": "lg"},
  "exchange": {"rates": "lg", "quotes": "m", "requests": "lgmc", "transfers": "lgmc", "recipients": "lg"},
  "bet": {"shops": "lg", "bets": "lg", "tickets": "lg", "payouts": "lg", "referrals": "lg", "settlements": "lg"},
  "voting": {"votes": "lgm", "rolls": "mc", "results": "lg", "proofs": "lg"},
  "check": {"checks": "lgm", "codes": "lgmc", "helpers": "m"},
  "hr": {"staff": "lgm", "leave": "lgm"},
  "projects": {"projects": "lgmc", "tasks": "lgmc", "time": "lg"},
  "school": {"classes": "lg", "timetable": "lg", "attendance": "lg", "marks": "lg", "fees": "lg"},
  "academy": {"courses": "lgm", "learners": "lg", "results": "lg"},
  "property": {"properties": "lg", "units": "lg", "leases": "lg", "repairs": "lgm"},
  "jobs": {"jobs": "lgmc", "applications": "lg", "offers": "mc"},
  "devices": {"devices": "lg", "connections": "lgmc"},
};
// </register>

export class LynkOmniError extends Error {
  constructor(status, code, message, fix, fields = [], requestId = "") { super(`${message} ${fix}`.trim()); this.name = "LynkOmniError"; Object.assign(this, { status, code, reason: message, fix, fields, requestId }); }
}
const own = (code) => new LynkOmniError(0, code, ...SAYS[code]);
const whole = (v) => { if (typeof v === "number" ? !Number.isSafeInteger(v) : typeof v === "bigint") throw own("not_whole"); if (v && typeof v === "object") Object.values(v).forEach(whole); };

/** The same request through a proxy: https goes through a tunnel, so the proxy never sees the key. */
function through(proxy, url, { method, headers, body, signal }) {
  const p = new URL(proxy), u = new URL(url), who = p.username ? { "Proxy-Authorization": `Basic ${Buffer.from(`${decodeURIComponent(p.username)}:${decodeURIComponent(p.password)}`).toString("base64")}` } : {}, host = p.hostname, port = Number(p.port) || 80, length = body === undefined ? {} : { "Content-Length": Buffer.byteLength(body) };
  return new Promise((done, fail) => {
    const send = (lib, options, close = () => {}) => { const q = lib.request({ method, signal, ...options }, (r) => { const l = []; r.on("data", (x) => l.push(x)); r.on("error", fail); r.on("aborted", () => fail(new Error("cut"))); r.on("end", () => { close(); done({ status: r.statusCode, headers: { get: (k) => r.headers[k] ?? null }, text: async () => Buffer.concat(l).toString("utf8") }); }); }); q.on("error", (e) => { close(); fail(e); }); q.end(body); };
    if (u.protocol === "http:") return send(http, { host, port, path: url, headers: { ...headers, ...who, ...length, Host: u.host } });
    const at = `${u.hostname}:${u.port || 443}`, c = http.request({ host, port, method: "CONNECT", path: at, signal, headers: { ...who, Host: at } }); c.on("error", fail);
    c.on("connect", (r, socket) => { if (r.statusCode !== 200) { socket.destroy(); fail(new Error("refused")); return; } send(https, { host: u.hostname, path: u.pathname + u.search, headers: { ...headers, ...length, Host: u.host }, createConnection: () => connect({ socket, servername: u.hostname }) }, () => socket.destroy()); }); c.end();
  });
}

class Records {
  #kit; #api; #name; #ways;
  constructor(kit, api, name, ways) { this.#kit = kit; this.#api = api; this.#name = name; this.#ways = ways; }
  #ask(way, method, id, query, fields, repeatKey) {
    if (!this.#ways.includes(way) || (id !== undefined && ["", ".", "..", "undefined", "null"].includes(String(id)))) throw own("not_this_way");
    return this.#kit.request(method, `/v1/${this.#api}/${this.#name}${id === undefined ? "" : `/${encodeURIComponent(id)}`}`, { query, fields, repeatKey });
  }
  /** One page: { records, next }. Ask for fewer fields with { only: "id,total_minor" }. */
  async list(query = {}) { return this.#ask("l", "GET", undefined, query); }
  async get(id, query = {}) { return this.#ask("g", "GET", id, query); }
  /** A report has no list: it is read as one answer. */
  async read(query = {}) { return this.#ask("r", "GET", undefined, query); }
  async make(fields, { repeatKey } = {}) { return this.#ask("m", "POST", undefined, {}, fields, repeatKey); }
  async change(id, fields, { repeatKey } = {}) { return this.#ask("c", "PATCH", id, {}, fields, repeatKey); }
  /** Every record, page after page. */
  async *each(query = {}) {
    for (let after = query.after, seen; ; seen = after) { const page = await this.list(after === undefined ? query : { ...query, after }); yield* page.records; after = page.next; if (after === null || after === undefined || after === seen) return; }
  }
}

export class LynkOmni {
  #key; #kept = new Map();
  constructor({ key = process.env.LYNKOMNI_KEY, base = "https://api.lynkomni.com", business = "", version = API_VERSION, tries = TRIES, timeoutMs = TIMEOUT_S * 1000, firstWaitMs = FIRST_WAIT_MS, proxy = "", watch = null, app = "", fetch = null } = {}) {
    if (!key) throw own("no_key"); this.#key = key; Object.assign(this, { base: base.replace(/\/+$/, ""), business, version, tries, timeoutMs, firstWaitMs, proxy, watch, app, fetch });
    for (const [api, records] of Object.entries(APIS)) this[api.replaceAll("-", "_")] = Object.fromEntries(Object.entries(records).map(([n, ways]) => [n.replaceAll(".", "_"), new Records(this, api, n, ways)]));
  }
  /** The same kit with something else for one call or one business: kit.with({ timeoutMs: 5000 }).pos.sales.list(). The first one stays as it was. */
  with(other) { const { base, business, version, tries, timeoutMs, firstWaitMs, proxy, watch, app, fetch } = this; return new LynkOmni({ key: this.#key, base, business, version, tries, timeoutMs, firstWaitMs, proxy, watch, app, fetch, ...other }); }
  /** One request, tried again when that is safe: a change always carries one repeat key, so it is never done twice. */
  async request(method, path, { query = {}, fields, repeatKey } = {}) {
    if (fields !== undefined) whole(fields); if (/[\r\n]/.test(repeatKey ?? "")) throw own("not_this_way");
    const q = new URLSearchParams(Object.entries({ ...(this.business ? { business: this.business } : {}), ...query }).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString(), url = `${this.base}${path}${q ? `?${q}` : ""}`, kept = method === "GET" ? this.#kept.get(url) : undefined;
    const headers = { Authorization: `Bearer ${this.#key}`, "LynkOmni-Version": this.version, "User-Agent": `lynkomni-javascript/${KIT_VERSION}${this.app ? ` ${this.app.replace(/[^ -~]/g, "")}` : ""}`, ...(fields === undefined ? {} : { "Content-Type": "application/json" }), ...(method === "GET" ? {} : { "Idempotency-Key": repeatKey ?? randomUUID() }), ...(kept ? { "If-None-Match": kept.mark } : {}) };
    for (let n = 1; ; n++) {
      let problem, told = null, status = 0, id = ""; const began = performance.now();
      try {
        const ask = { method, headers, body: fields === undefined ? undefined : JSON.stringify(fields), signal: AbortSignal.timeout(this.timeoutMs), redirect: "error" }, r = await (this.fetch ? this.fetch(url, ask) : this.proxy ? through(this.proxy, url, ask) : fetch(url, ask)), text = await r.text(); status = r.status; id = r.headers.get("request-id") ?? ""; told = r.headers.get("retry-after");
        if (r.status === 304 && kept) return JSON.parse(kept.text);
        let out = null; try { out = JSON.parse(text); } catch { /* said below */ }
        if (r.status < 300 && out !== null) { const mark = r.headers.get("etag"); if (method === "GET" && mark) { this.#kept.delete(url); this.#kept.set(url, { mark, text }); if (this.#kept.size > KEPT) this.#kept.delete(this.#kept.keys().next().value); } return out; }
        const e = out?.error; problem = r.status < 300 ? own("bad_answer") : new LynkOmniError(r.status, e?.code ?? "refused", e?.message ?? `The answer was ${r.status}.`, e?.fix ?? "", e?.fields ?? [], e?.request_id ?? r.headers.get("request-id") ?? "");
      } catch { problem = own("no_connection"); } finally { if (this.watch) try { this.watch({ method, path, status, ms: Math.round(performance.now() - began), try: n, requestId: id }); } catch { /* a watcher never breaks a request */ } }
      const again = !NEVER.includes(problem.code) && (problem.status === 0 || RETRY.includes(problem.status) || RETRY_CODES.includes(problem.code)), wait = /^\d+$/.test(told ?? "") ? Number(told) : null;
      if (!again || n >= this.tries || (wait !== null && wait > TOLD_WAIT_S)) throw problem;
      await new Promise((go) => setTimeout(go, wait !== null ? wait * 1000 : Math.min(LONGEST_WAIT_MS, this.firstWaitMs * 2 ** (n - 1)) * (0.5 + Math.random() / 2)));
    }
  }
  /** Changes made without a connection, kept in one file and sent later in their order, each only once. */
  outbox(file) { return new Outbox(this, file); }
}

class Outbox {
  #kit; #file;
  constructor(kit, file) { this.#kit = kit; this.#file = file; }
  #read() { return existsSync(this.#file) ? JSON.parse(readFileSync(this.#file, "utf8")) : { waiting: [], refused: [] }; }
  #keep(d) { const f = `${this.#file}.new`, h = openSync(f, "w", 0o600); writeSync(h, JSON.stringify(d)); fsyncSync(h); closeSync(h); renameSync(f, this.#file); }
  /** Keeps a change to send later and gives back its repeat key. The state is queued until the cloud has answered. */
  put(method, path, fields) { whole(fields); const d = this.#read(), repeat = randomUUID(); d.waiting.push({ method, path, fields, repeat }); this.#keep(d); return repeat; }
  get waiting() { return this.#read().waiting; }
  get refused() { return this.#read().refused; }
  /** Sends what waits. It stops at the first one that finds no connection; one that is refused is set aside with its reason. */
  async send() {
    const accepted = [];
    for (let d = this.#read(); d.waiting.length; d = this.#read()) {
      const x = d.waiting[0]; let answer, no = null;
      try { answer = await this.#kit.request(x.method, x.path, { fields: x.fields, repeatKey: x.repeat }); } catch (e) { if (!(e instanceof LynkOmniError)) throw e; no = e; }
      if (no && (no.status === 0 || [401, 402, 429].includes(no.status) || no.status >= 500)) break; d.waiting.shift(); if (no) d.refused.push({ ...x, code: no.code, why: no.message }); else accepted.push({ repeat: x.repeat, answer }); this.#keep(d);
    }
    const d = this.#read(); return { accepted, waiting: d.waiting.length, refused: d.refused.length };
  }
}

/** Whether a notice was signed by LynkOmni in the last five minutes. Give the body exactly as it came, before it is read as JSON. */
export function trusted(secret, header, body, now = Date.now() / 1000) {
  const parts = String(header ?? "").split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, Math.max(0, i)), p.slice(i + 1)]; }), t = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!/^[0-9]{1,15}$/.test(t) || Math.abs(Math.trunc(now) - Number(t)) > TOLERANCE_S) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${Number(t)}.${body}`).digest("hex")); return parts.some(([k, v]) => k === "v1" && Buffer.byteLength(v) === want.length && timingSafeEqual(Buffer.from(v), want));
}
/** A signature as LynkOmni makes it, for your own tests: send your server a notice with this header. */
export function sign(secret, body, now = Date.now() / 1000) { const t = Math.trunc(now); return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`; }
/** The notice itself, once its signature is right. */
export function notice(secret, header, body, now) { if (!trusted(secret, header, body, now)) throw own("bad_notice"); return JSON.parse(body); }
