/** Two languages on one ticket (SUPPORT, "Bold rows" C, 2026-12-29): everybody writes in their own language and reads in their own, with the original one press away.
 *  The one check of LynkChat decides (ts/src/chatread.ts): a translation shows only when names, amounts and numbers came back unchanged, and nothing translated is kept. */
import { crLang, crRead } from "./chatread.js";
import type { CrDoor } from "./chatread.js";
import type { OhMessage, OhTicket } from "./ownhelp.js";

export interface OrdSet { /** LynkOmni's own engine; none on this page: everything stays as written. */ door?: CrDoor; /** The business's own names, never translated. */ kept?: readonly string[]; /** The messages turned round to their other language. */ turned: Set<string> }
export const newOrdSet = (): OrdSet => ({ turned: new Set() });
const ordBase = (l: string): string => l.toLowerCase().split("-")[0]!;
/** The words of one message for one reader, and the line under it. mine: the reader wrote it, so it stands as written until they ask how it reads. */
export function ordShow(L: { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string }, R: OrdSet, T: OhTicket, m: OhMessage, i: number, o: { to: string; mine: boolean; online: boolean; act: string }): { text: string; noteHtml?: string } {
  const from = m.lang ?? T.lang, to = o.mine ? (m.lang ? T.lang : from) : o.to, key = `${T.id}-${i}`; if (m.file || !R.door || ordBase(from) === ordBase(to)) return { text: m.text };
  const turned = R.turned.has(key), got = crRead(m.text, from, to, R.door, { original: o.mine ? !turned : turned, online: o.online, kept: R.kept ?? [] }); if (got.state === "own") return { text: m.text };
  if (got.state === "failed" || got.state === "waiting") return { text: m.text, noteHtml: `<span class="ch-note">${L.esc(L.t(got.state === "failed" ? "could_not_translate" : "will_translate_online"))}</span>` };
  const other = got.state === "translated", label = other ? L.t("translated_from", { lang: crLang(from, L.lang) }) : crLang(from, L.lang);
  return { text: got.text, noteHtml: `<span class="cc-read sup-btns"><span class="ch-note">${L.esc(label)}</span><button type="button" data-act="${L.esc(`${o.act}:turn:${key}`)}">${L.esc(L.t(other ? "show_original" : "cw_translation"))}</button></span>` };
}
export function ordTurn(R: OrdSet, key: string): boolean { if (!R.turned.delete(key)) R.turned.add(key); return true; }
