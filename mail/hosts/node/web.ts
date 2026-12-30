/** The mail app on an ordinary server: the page, the door behind it, and pictures from outside. It stands behind the machine that locks the line (TLS). */
import { createServer, request as plainAsk, type Incoming, type Server } from "node:http";
import { request as lockedAsk } from "node:https";
import { resolve4, resolve6 } from "node:dns/promises";
import { inside, ipBytes } from "../../src/dns.js";
import { MOST_FILE } from "../../src/api.js";
import type { Fetcher, Poster } from "../../src/outside.js";
import type { PushAsk } from "../../src/push.js";
import type { Front } from "../../src/front.js";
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
export function web(front: Front, o: { site: string; /** The largest question it takes. */ most?: number; behind?: boolean; broke?: (e: unknown) => void }): Server {
  const home = new URL(o.site), most = o.most ?? MOST_FILE + 1024;
  return createServer((q: Incoming, a) => {
    void (async () => {
      if (Number(q.headers["content-length"] ?? 0) > most) { a.writeHead(413); a.end(); q.destroy(); return; } const parts: Uint8Array[] = []; let n = 0; for await (const b of q) { n += b.length; if (n > most) { a.writeHead(413); a.end(); q.destroy(); return; } parts.push(b); }
      const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v !== undefined && !/^(host|connection|keep-alive|transfer-encoding|upgrade)$/.test(k)) h.set(k, Array.isArray(v) ? v.join(", ") : v); const body = new Uint8Array(n); let at = 0; for (const p of parts) { body.set(p, at); at += p.length; }
      const host = String(q.headers["host"] ?? ""), ip = (o.behind ? String(q.headers["x-forwarded-for"] ?? "").split(",").pop()!.trim() : "") || q.socket.remoteAddress || "", r = await front.answer(new Request(`${home.protocol}//${/^[a-z0-9.:-]+$/i.test(host) ? host : "none.invalid"}${q.url?.startsWith("/") && !q.url.startsWith("//") ? q.url : "/"}`, { method: q.method ?? "GET", headers: h, ...(n && q.method === "POST" ? { body } : {}) }), ip);
      const out: Record<string, string | string[]> = {}; r.headers.forEach((v, k) => { if (k !== "set-cookie") out[k] = v; }); const jar = r.headers.getSetCookie(); if (jar.length) out["set-cookie"] = jar; a.writeHead(r.status, out); a.end(q.method === "HEAD" ? undefined : new Uint8Array(await r.arrayBuffer()));
    })().catch((e: unknown) => { (o.broke ?? ((x) => console.error("mail", x)))(e); if (!a.headersSent) a.writeHead(500); a.end(); });
  });
}
