/** The buyer and whoever brings the order, without a number (rules: ts/src/marketcarry.ts; the cloud: services/market_carry.py): lines
 *  each side taps and reads in their own language, and for whoever carries the order the place it goes to. Words: web/market (prefix
 *  cy_). */
import { noticeHtml } from "./errorbox.js";
import { CARRY } from "./marketcarry.generated.js";
import { mcaProblem, type McaLine, type McaSide } from "./marketcarry.js";

export interface McaLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; online: boolean; cls: string; act: string }
/** The address as services/my_addresses.py for_order gives it to whoever carries the order. */
export interface McaPlace { text?: string; look_for?: string; floor?: string; note?: string; door?: string; wishes?: readonly string[] }

export function mcaHtml(me: McaSide, said: readonly McaLine[], o: McaLook): string {
  const { t, esc } = o, word = (x: McaLine): string => t(`cy_${x.by === "buyer" ? "b" : "r"}_${x.line}`), off = o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`;
  const full = CARRY[me].every((l) => mcaProblem(me, l, CARRY.at, said) === "full");
  return `<section class="mca" aria-labelledby="mcaH"><h2 id="mcaH">${esc(t(me === "buyer" ? "cy_title" : "cy_title_r"))}</h2>${said.length ? `<ol class="mca-said" aria-live="polite">${said.map((x) => `<li class="${x.by === me ? "mca-me" : "mca-other"}">${esc(word(x))}</li>`).join("")}</ol>` : ""}
    ${full ? noticeHtml(t, { level: "info", text: t("cy_full") }) : `<div class="mca-lines" data-order="fixed" data-why="most_used">${CARRY[me].filter((l) => mcaProblem(me, l, CARRY.at, said) !== "twice").map((l) => `<button type="button" class="${o.cls}" data-act="${esc(o.act + l)}"${off}>${esc(word({ by: me, line: l }))}</button>`).join("")}</div>`}<p class="mca-how">${esc(t("cy_how"))}</p></section>`;
}
/** Where the order goes, only while it is carried. */
export function mcaPlaceHtml(p: McaPlace, o: Pick<McaLook, "t" | "esc">): string {
  const { t, esc } = o, row = (w: string, v: string | undefined, ltr = false): string => (v ? `<div><dt>${esc(t(w))}</dt><dd><bdi${ltr ? ` dir="ltr"` : ""}>${esc(v)}</bdi></dd></div>` : "");
  return `<section class="mca" aria-labelledby="mcaP"><h2 id="mcaP">${esc(t("cy_where"))}</h2><dl class="mca-place">${row("cy_street", p.text)}${row("cy_look", p.look_for)}${row("cy_floor", p.floor)}${row("cy_door", p.door, true)}${row("cy_note", p.note)}</dl>${p.wishes?.length ? `<ul class="mca-wishes" data-order="fixed" data-why="most_used">${p.wishes.map((w) => `<li>${esc(t(`cy_w_${w}`))}</li>`).join("")}</ul>` : ""}${p.door ? `<p class="mca-how">${esc(t("cy_gone"))}</p>` : ""}</section>`;
}
