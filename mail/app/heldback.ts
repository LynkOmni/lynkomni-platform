/** An email that was held back because it could be a trick: why, what to do first, and the way into the inbox for whoever is sure. */
import type { Conv, Msg } from "./door.js"; import type { Word } from "./words.js"; import { esc } from "./app.js";
const WHY: Record<string, Word> = { program: "hb_program", hidden_program: "hb_hidden", alike_stop: "hb_alike", trap_near: "hb_near", trap_money: "hb_money", trap_file: "hb_file", trap_proof: "hb_proof" };
export const trapWord = (m: Msg | undefined): Word => WHY[m?.trap ?? ""] ?? "hb_other";
export function heldBack(c: Conv, h: { t(w: Word, x?: Record<string, string | number>): string; i(n: string): string }): string {
  if (c.place !== "held") return ""; const m = [...c.msgs].reverse().find((x) => x.trap) ?? c.msgs.at(-1), w = trapWord(m); return `<div class="note bad heldnote" role="group" aria-label="${h.t("hb_title")}">${h.i("shield")}<div><b>${h.t("hb_one")}</b><span>${h.t(w, { x: esc(m?.from.email ?? "") })} ${h.t("hb_how")}</span><div class="two"><button type="button" class="btn" data-act="one" data-v="inbox">${h.t("hb_go")}</button><button type="button" class="btn" data-act="one" data-v="trash">${h.t("a_trash")}</button></div></div></div>`;
}
