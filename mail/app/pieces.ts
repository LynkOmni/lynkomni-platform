/** Large files on their way up. */
import type { Answer } from "./door.js";
export const PIECE = 8 * 1024 * 1024, BIG = 25 * 1024 * 1024;
export const sizeOf = (n: number): string => { const u = ["B", "KB", "MB", "GB", "TB"]; let k = 0; while (n >= 1000 && k < 4) { n /= 1024; k++; } return `${n < 10 && k ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)} ${u[k]}`; };
/** Sends a file piece by piece. A piece that got lost is sent again; the ones that arrived are never sent twice. */
export async function inPieces(f: Blob, missing: number[], send: (n: number, b: Blob) => Promise<Answer>, step: (bytes: number) => void): Promise<Answer> { let done = f.size - missing.reduce((x, n) => x + Math.min(PIECE, f.size - n * PIECE), 0); for (const n of missing) { const b = f.slice(n * PIECE, (n + 1) * PIECE); let a: Answer = { error: "offline" }; for (let k = 0; k < 4; k++) { a = await send(n, b); if (!a.error || !["offline", "our_side"].includes(a.error)) break; await new Promise((r) => setTimeout(r, 500 * 2 ** k)); } if (a.error) return a; done += b.size; step(done); } return { v: true }; }
/** The name a picture in the words is known by, and the words as they are kept: each such picture by its name, never by its bytes. */
export const picturesIn = (html: string): string[] => [...html.matchAll(/<img\b[^>]*\bdata-cid="([\w.-]{1,80})"/g)].map((m) => m[1]!);
export const namedPictures = (html: string): string => html.replace(/<img\b[^>]*\bdata-cid="([\w.-]{1,80})"[^>]*>/g, (m, cid: string) => m.replace(/\bsrc="[^"]*"/, `src="cid:${cid}"`));
export const shownPictures = (html: string, at: (cid: string) => string): string => html.replace(/<img\b[^>]*\bsrc="cid:([\w.-]{1,80})"[^>]*>/g, (m, cid: string) => { const to = at(cid); return to ? m.replace(/\bsrc="[^"]*"/, `src="${to.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`).replace(/^<img(?![^>]*data-cid)/, `<img data-cid="${cid}"`) : ""; });
