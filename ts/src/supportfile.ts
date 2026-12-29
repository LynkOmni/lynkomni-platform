/** A real file in a ticket of LynkOmni's own support, for the person's page and the team's desk alike (every option the leaders have; the check is the one attachment
 *  engine's, services/attachments.py). A file is judged on the device by its bytes first, so what can never go says why at once; the other side sees its name and opens
 *  it only after the check. A held one waits for a lead who did not send it. Words: ohv_f_. */
import { ATTACHMENTS } from "./attachments.generated.js";
import { attachLimitMb, judgeFile } from "./attachments.js";
import type { AttachmentRegister } from "./attachments.js";
import type { Notice } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import type { SuFile, SuMessage } from "./supportlive.js";

type SfT = (k: string, v?: Record<string, string | number>) => string;
const SF_REG = ATTACHMENTS as unknown as AttachmentRegister;
const SF_SAYS: Readonly<Partial<Record<SuFile["state"], string>>> = { checking: "ohv_f_waits", held: "ohv_f_held", refused: "ohv_f_refused", warned: "ohv_f_warn" };
export const sfiSeen = (f: SuFile): boolean => f.state === "safe" || f.state === "warned";
/** What stands in the conversation for a file: its name for whoever may see it, how its check went, and the buttons this reader has. */
export function sfiLine(t: SfT, esc: (s: string) => string, m: SuMessage, me: string, lead: boolean): { text: string; noteHtml: string } {
  const f = m.file!, may = m.who === me || sfiSeen(f), decide = f.state === "held" && lead && m.who !== me, btn = (act: string, key: string): string => `<button type="button" class="btn ghost" data-act="sfi:${act}:${esc(f.id)}" aria-label="${esc(`${t(key)}: ${may || decide ? f.name : t("ohv_f_files")}`)}">${esc(t(key))}</button>`, says = SF_SAYS[f.state];
  const btns = `${(may && f.state !== "refused") || decide ? btn("open", "ohv_open") : ""}${decide ? `${btn("let", "ohv_f_let")}${btn("refuse", "ohv_refuse")}` : ""}`;
  if (m.who === me && f.state === "checking") return { text: f.name, noteHtml: `${uploadHtml(f.name, 100, "sent", t)}<span class="ch-note">${esc(t("ohv_f_waits"))}</span>` };
  return { text: may || decide ? f.name : t(says ?? "ohv_f_waits"), noteHtml: `${(may || decide) && says ? `<span class="ch-note">${esc(t(says))}</span>` : ""}${btns ? `<span class="sup-btns sud-acts">${btns}</span>` : ""}` };
}
/** The box the paper button opens; it is never drawn as a field of its own. */
export const sfiBoxHtml = (t: SfT, esc: (s: string) => string): string => `<input type="file" id="sfiFile" class="sfi-file" data-in="sfi:file" tabindex="-1" aria-label="${esc(t("ohv_f_add"))}">`;
/** Why this file can never go, or how its check will end. most: a smaller limit, such as what an email carries. */
export async function sfiJudge(t: SfT, num: (n: number) => string, file: File, role: "person" | "staff", tier: "free" | "plus" | "pro" | "max", most = Infinity): Promise<{ notice: Notice } | { state: "safe" | "warned" | "held" }> {
  const max = Math.min(attachLimitMb(SF_REG, role, tier), most), r = judgeFile(SF_REG, file.name, new Uint8Array(await file.slice(0, 64).arrayBuffer()), file.size, max);
  return r.result === "refused" ? { notice: { level: "error", text: r.why === "too_big" ? t("ohv_f_big", { n: num(max) }) : t(r.why === "empty" ? "ohv_f_empty" : "ohv_f_program"), fix: { label: t("ohv_f_add"), act: "ch:attach" } } } : { state: r.result };
}
/** A file is only ever saved, never opened as a page. */
export function sfiSave(name: string, b: Blob): void { const u = URL.createObjectURL(new Blob([b], { type: "application/octet-stream" })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
