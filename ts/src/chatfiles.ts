/** Photos, files and small pictures in a chat, the same for a customer and for the team (ATTACH UPDATE 94; catalog/attachments.v1.json). A file is
 *  looked at by its bytes on the device before anything leaves; a photo is drawn again, which leaves out where, when and with what it was taken. */
import { ATTACHMENTS } from "./attachments.generated.js";
import { attachLimitMb, fileTile, judgeFile } from "./attachments.js";
import { sniffPicture } from "./brandview.js";
import { pictureHtml } from "./placeholder.js";

/** A photo or a file on its way; src is a picture's own data, already without where and with what it was taken; print is the fingerprint of its bytes. */
export interface ChatFile { id: string; kind: "photo" | "file"; name: string; size: number; src: string; ratio: string; print: string }
export interface ChatFileIn { name: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> }
export type PictureAgain = (f: Blob) => Promise<{ src: string; ratio: string }>;
/** Small pictures for a message, each with its name in the reader's language (<prefix>e_<name>). */
export const CHAT_SIGNS = [["thumb", "👍"], ["heart", "❤️"], ["smile", "😊"], ["laugh", "😂"], ["please", "🙏"], ["clap", "👏"], ["party", "🎉"], ["sad", "😢"], ["wow", "😮"], ["think", "🤔"], ["fire", "🔥"], ["done", "✅"]] as const;
const CF_SIDE = 1280, CF_MB = 1024 * 1024;

/** The file, ready to go, or why it cannot go: too_big (with the most it may have) or refused. */
export async function readChatFile(id: string, f: ChatFileIn, role: "person" | "staff", again: PictureAgain = pictureAgain): Promise<{ file: ChatFile } | { why: "too_big" | "refused"; most: number }> {
  const most = attachLimitMb(ATTACHMENTS, role), no = (why: "too_big" | "refused"): { why: "too_big" | "refused"; most: number } => ({ why, most }); if (f.size > most * CF_MB) return no("too_big");
  const bytes = new Uint8Array(await f.arrayBuffer()), pic = !("refused" in sniffPicture(bytes.slice(0, 16)));
  if (!pic) { const j = judgeFile(ATTACHMENTS, f.name, bytes.slice(0, 4096), f.size, most); if (j.result !== "safe" && j.result !== "warned") return no(j.why === "too_big" ? "too_big" : "refused"); }
  const print = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  let look = { src: "", ratio: "" }; if (pic) { try { look = await again(f as unknown as Blob); } catch { return no("refused"); } }
  return { file: { id, kind: pic ? "photo" : "file", name: f.name, size: f.size, ...look, print } };
}
/** The picture drawn again at a size for reading: a new file with the picture alone, nothing of where, when or with what. */
export async function pictureAgain(f: Blob): Promise<{ src: string; ratio: string }> {
  const b = await createImageBitmap(f), k = Math.min(1, CF_SIDE / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height); b.close(); return { src: c.toDataURL("image/webp", 0.82), ratio: `${c.width} / ${c.height}` };
}
/** A photo or a file inside a message. */
export function chatFileHtml(f: Pick<ChatFile, "kind" | "name" | "size" | "src" | "ratio">, o: { photo: string; bytes: (n: number) => string; esc: (s: string) => string }): string {
  if (f.kind === "photo" && f.src) return `<span class="pc-card oc-photo">${pictureHtml(f.src, o.photo, f.ratio)}</span>`;
  const x = fileTile(ATTACHMENTS, f.name); return `<span class="pc-card oc-file"><span class="oc-tile" aria-hidden="true">${o.esc(x.short)}</span><span><span class="oc-name" dir="auto">${o.esc(f.name)}</span><span class="oc-size">${o.esc(o.bytes(f.size))}</span></span></span>`;
}
/** The buttons of the small pictures; act is what stands before the picture's name. */
export const chatSignsHtml = (t: (k: string) => string, esc: (s: string) => string, prefix: string, act: string): string => `<div class="oc-box oc-signs" role="group" aria-label="${esc(t(`${prefix}signs`))}">${CHAT_SIGNS.map(([id, x]) => `<button type="button" class="oc-sign" data-act="${esc(act)}:${id}" aria-label="${esc(t(`${prefix}e_${id}`))}">${x}</button>`).join("")}</div>`;
export const chatSign = (id: string): string => CHAT_SIGNS.find(([x]) => x === id)?.[1] ?? "";
/** A size as people write it, in the reader's own digits. */
export const chatBytes = (n: number, locale: string): string => { const kb = n < CF_MB, v = kb ? Math.max(1, n / 1024) : n / CF_MB; return new Intl.NumberFormat(locale, { style: "unit", unit: kb ? "kilobyte" : "megabyte", maximumFractionDigits: v < 10 ? 1 : 0 }).format(v); };
