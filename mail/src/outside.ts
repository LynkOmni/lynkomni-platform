/** Pictures of an email that lie somewhere on the internet. Our server fetches them, so the sender learns neither who looked, nor when exactly, nor from where.
 * It fetches only what the email itself names, only real pictures, never anything on our own machines, and it carries nothing about the person. */
import { MailError } from "./company.js";
import { inside, ipBytes } from "./dns.js";
import { readPicture } from "./picture.js";
/** One question to one address. It follows nothing by itself; `to` is where the other side points instead. */
export type Fetcher = (url: string, most: number) => Promise<{ status: number; to: string; bytes: Uint8Array }>;
/** Hands a short text to one address and tells only the number that came back. It follows nothing. */
export type Poster = (url: string, type: string, body: string, more?: Record<string, string>) => Promise<number>;
/** Asks a list, on the standard way for programs (RFC 8058), to write no more. It carries nothing about the person but the link the list itself gave them. */
export async function askToStop(url: string, post: Poster): Promise<boolean> { if (!/^https:/i.test(url) || !mayAsk(url)) return false; try { const n = await post(url, "application/x-www-form-urlencoded", "List-Unsubscribe=One-Click"); return n >= 200 && n < 300; } catch { return false; } }
export const MOST_PICTURE = 10 * 1024 * 1024;
/** Whether an address may be asked at all: an ordinary web address out in the world. */
export function mayAsk(url: string): boolean {
  let u: URL; try { u = new URL(url); } catch { return false; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || (u.port && u.port !== "80" && u.port !== "443")) return false; const h = u.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase(); if (ipBytes(h)) return !inside(h);
  return h.includes(".") && !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa|test|invalid)$/.test(h) && !/^[\d.]+$/.test(h);
}
export async function pictureFrom(url: string, ask: Fetcher): Promise<{ type: string; bytes: Uint8Array }> {
  for (let hop = 0, at = url; hop < 4; hop++) {
    if (!mayAsk(at)) throw new MailError("picture_gone"); let r; try { r = await ask(at, MOST_PICTURE); } catch { throw new MailError("picture_gone"); }
    if (r.status >= 300 && r.status < 400 && r.to) { try { at = new URL(r.to, at).href; } catch { throw new MailError("picture_gone"); } continue; } if (r.status !== 200) throw new MailError("picture_gone");
    try { return { type: readPicture(r.bytes, MOST_PICTURE).type, bytes: r.bytes }; } catch { throw new MailError("picture_gone"); }
  }
  throw new MailError("picture_gone");
}
/** Reads an answer up to a size and stops there. */
export async function readUpTo(body: ReadableStream<Uint8Array> | null, most: number): Promise<Uint8Array> { const parts: Uint8Array[] = []; let n = 0; if (body) { const r = body.getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { await r.cancel(); throw new Error("too_large"); } parts.push(value); } } const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; }
