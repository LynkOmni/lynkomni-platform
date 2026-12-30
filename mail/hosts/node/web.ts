/** The mail app on an ordinary server: the page, the door behind it, and pictures from outside. It stands behind the machine that locks the line (TLS). */
import { createServer, request as plainAsk, type Incoming, type Server } from "node:http";
import { request as lockedAsk } from "node:https";
import { resolve4, resolve6 } from "node:dns/promises";
import { inside, ipBytes } from "../../src/dns.js";
import { MOST_FILE } from "../../src/api.js";
import type { Fetcher, Poster } from "../../src/outside.js";
import type { PushAsk } from "../../src/push.js";
import type { Front } from "../../src/front.js"; import { Pages, Turns } from "./turns.js";
type Found = { address: string; family: number };
/** The address book is asked once and only an address out in the world is called, so a name can't lead us to our own machines, not even by changing in between. */
async function lookOut(host: string): Promise<Found[]> { const got = await Promise.all([resolve4(host).catch(() => []), resolve6(host).catch(() => [])]), all = got.flat(); if (!all.length || all.some(inside)) throw new Error("not_out_there"); return all.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })); }
export const nodeFetcher: Fetcher = (url, most) => new Promise((ok, bad) => {
  const u = new URL(url), host = u.hostname.replace(/^\[|\]$/g, ""); if (ipBytes(host) && inside(host)) { bad(new Error("not_out_there")); return; }
  const q = (u.protocol === "https:" ? lockedAsk : plainAsk)(u, { method: "GET", headers: { accept: "image/*", "user-agent": "Mozilla/5.0" }, timeout: 10_000, lookup: (h, o, done) => { lookOut(h).then((l) => { if (o.all) done(null, l); else done(null, l[0]!.address, l[0]!.family); }, (e: Error) => { done(e, "", 0); }); } }, (r) => {
    const parts: Uint8Array[] = []; let n = 0; r.on("data", (b) => { n += b.length; if (n > most) { q.destroy(); bad(new Error("too_large")); return; } parts.push(b); }); r.on("end", () => { const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } ok({ status: r.statusCode ?? 0, to: String(r.headers["location"] ?? ""), bytes: out }); }); r.on("error", bad);
  }); const late = setTimeout(() => { q.destroy(); bad(new Error("too_slow")); }, 15_000); late.unref(); q.on("timeout", () => { q.destroy(); bad(new Error("too_slow")); }); q.on("error", bad); q.end();
});
/** Carries an alert to the maker of a browser; only out into the world, and it reads no answer but the number. */
export const nodePush: PushAsk = (url, headers, body) => new Promise((ok, bad) => { const q = lockedAsk(new URL(url), { method: "POST", headers: { ...headers, "content-length": String(body.length) }, timeout: 10_000, lookup: (h, o, done) => { lookOut(h).then((l) => { if (o.all) done(null, l); else done(null, l[0]!.address, l[0]!.family); }, (e: Error) => { done(e, "", 0); }); } }, (r) => { r.on("data", () => undefined); r.on("end", () => ok(r.statusCode ?? 0)); r.on("error", bad); }); q.on("timeout", () => { q.destroy(); bad(new Error("too_slow")); }); q.on("error", bad); q.end(body); });
/** Asks a newsletter to stop: only out into the world, and nothing of the answer is kept but its number. */
export const nodePoster: Poster = (url, type, body, more = {}) => nodePush(url, { ...more, "content-type": type, "user-agent": "Mozilla/5.0" }, new TextEncoder().encode(body));
/** `site` is the address people type. `behind` says that our own machine in front tells who is calling; without it that word is not believed. */
export function web(front: Front, o: { site: string; /** The largest question it takes. */ most?: number; /** How many lines it holds at once: fewer than the machine can, so that files can always still be opened. */ lines?: number; turns?: Turns; behind?: boolean; broke?: (e: unknown) => void }): Server {
  const home = new URL(o.site), most = o.most ?? MOST_FILE + 1024, turns = o.turns ?? new Turns(), pages = new Pages();
  /* half of the lines are for everybody; from there on nobody takes more than a fair part */ const all = o.lines ?? 20_000, held = new Map<string, number>(); let lines = 0; const server = createServer((q: Incoming, a) => { if (lines > 1000) a.setHeader("connection", "close");                    // in a crowd nobody keeps a line that isn't used
    void (async () => {
      if (Number(q.headers["content-length"] ?? 0) > most) { a.writeHead(413); a.end(); q.destroy(); return; } const parts: Uint8Array[] = []; let n = 0; for await (const b of q) { n += b.length; if (n > most) { a.writeHead(413); a.end(); q.destroy(); return; } parts.push(b); }
      const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v !== undefined && !/^(host|connection|keep-alive|transfer-encoding|upgrade)$/.test(k)) h.set(k, Array.isArray(v) ? v.join(", ") : v); const body = new Uint8Array(n); let at = 0; for (const p of parts) { body.set(p, at); at += p.length; }
      const host = String(q.headers["host"] ?? ""), ip = (o.behind ? String(q.headers["x-forwarded-for"] ?? "").split(",").pop()!.trim() : "") || q.socket.remoteAddress || ""; if (!await turns.enter(placeOf(ip))) { a.writeHead(503, { "retry-after": "5" }); a.end(); return; } let r: Response, ready: Uint8Array | null = null, page: (() => Promise<Uint8Array | null>) | null = null; const ask = (method: string): Promise<Response> => front.answer(new Request(`${home.protocol}//${/^[a-z0-9.:-]+$/i.test(host) ? host : "none.invalid"}${q.url?.startsWith("/") && !q.url.startsWith("//") ? q.url : "/"}`, { method, headers: h, ...(n && method === "POST" ? { body } : {}) }), ip); try { if (q.socket.destroyed) return;
        if (q.method !== "GET" || /^[^?]*\/api\//.test(q.url ?? "")) r = await ask(q.method ?? "GET"); else {                                                       // the page is large and always the same: it is pressed small once, and afterwards only carried out
          r = await ask("HEAD"); const tag = r.headers.get("etag") ?? ""; if (r.status !== 200 || !tag || !r.headers.get("content-type")?.startsWith("text/html")) r = r.status === 200 ? await ask("GET") : r;
          else if (!pages.may(placeOf(ip), Date.now())) { a.writeHead(503, { "retry-after": "4", refresh: "4", "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'" }); a.end(WAIT); return; }
          else { const how = /\bbr\b/.test(String(q.headers["accept-encoding"] ?? "")) ? "br" : /\bgzip\b/.test(String(q.headers["accept-encoding"] ?? "")) ? "gzip" : ""; page = () => pages.get(tag, how, async () => { const g = await ask("GET"); return g.headers.get("etag") === tag ? new Uint8Array(await g.arrayBuffer()) : null; }); if (how) r.headers.set("content-encoding", how); r.headers.set("vary", "accept-encoding"); }
        } } finally { turns.leave(); }
      if (page) { ready = await page(); if (!ready) { r = await ask("GET"); } }                    // whoever waits for it takes nobody's turn
      const out: Record<string, string | string[]> = {}; r.headers.forEach((v, k) => { if (k !== "set-cookie") out[k] = v; }); const jar = r.headers.getSetCookie(); if (jar.length) out["set-cookie"] = jar; a.writeHead(r.status, out); a.end(q.method === "HEAD" ? undefined : ready ?? new Uint8Array(await r.arrayBuffer()));
    })().catch((e: unknown) => { (o.broke ?? ((x) => console.error("mail", x)))(e); if (!a.headersSent) a.writeHead(500); a.end(); });
  }); server.on("connection", (s) => { const ip = s.remoteAddress ?? "", n = (held.get(ip) ?? 0) + 1; if (!o.behind && lines > all / 2 && n > Math.max(20, all / 2 / held.size)) { s.destroy(); return; } lines++; held.set(ip, n); s.on("close", () => { lines--; const k = held.get(ip)! - 1; if (k) held.set(ip, k); else held.delete(ip); }); }); Object.assign(server, { headersTimeout: 15_000, requestTimeout: 300_000, keepAliveTimeout: 10_000, maxHeadersCount: 100, maxConnections: all }); return server;                    // whoever only holds the line open loses it
}
/** What somebody sees when thousands want the page in the same second: it asks again by itself. */ const WAIT = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>One moment</title><p>One moment, please. The page opens by itself.</p></html>';
/** People at home share one number; in the newer kind each home has a whole street of them, so there the street counts. */
export const placeOf = (ip: string): string => ip.includes(":") && !ip.startsWith("::ffff:") ? ip.split(":").slice(0, 4).join(":") : ip.replace(/^::ffff:/, "");
