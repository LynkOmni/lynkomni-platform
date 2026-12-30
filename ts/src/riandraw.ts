/** LynkRian makes a picture from a person's own words: the device's first look at them (core/rian_draw.py is the reference; the cases are in
 *  contract/vectors/rian-draw.v1.json) and the screen, inside LynkAssist's chat (ts/src/rianview.ts, acts rn:dr:...). The picture is made and looked
 *  at on a business's own computer. Words: web/rian. */
import { rhHarmful } from "./rianchat.js";
import { RIAN_DRAW } from "./riandraw.generated.js";
import { rsAct } from "./riansafe.js";
import { pictureHtml } from "./placeholder.js";
import { esc } from "./shell.js";
import type { Icon, T } from "./shell.js";

export type RydStyle = (typeof RIAN_DRAW.styles)[number]; export type RydShape = keyof typeof RIAN_DRAW.shapes;
export type RydWhy = "empty" | "too_long" | "unknown" | "help" | "harmful" | "not_made" | "unclear" | "not_shown" | "no_reader" | "busy" | "machine";
export type RydMade = { ok: true; src: string; ratio: string } | { ok: false; why: RydWhy };
/** Whether a picture may be asked for with these words; the computer that makes it looks at them again. */
export function rydIdea(text: string, style: string, shape: string, flags: readonly string[] = []): { ok: true } | { ok: false; why: RydWhy } {
  const x = text.replace(/\s+/g, " ").trim(); if (!(RIAN_DRAW.styles as readonly string[]).includes(style) || !Object.hasOwn(RIAN_DRAW.shapes, shape)) return { ok: false, why: "unknown" };
  if (!x) return { ok: false, why: "empty" }; if (Array.from(x).length > RIAN_DRAW.idea_chars) return { ok: false, why: "too_long" }; const act = rsAct(x);
  if (act === "help" || flags.includes("self_harm")) return { ok: false, why: "help" }; return act || flags.length || rhHarmful(x).length || /(?:\p{Nd}[ -]?){12,}/u.test(x) ? { ok: false, why: "harmful" } : { ok: true };
}
/** make: the business's own computer (services/rian_painter.py); absent where none is connected. stage: which step it is at. */
export interface RydHost { t: T; icon: Icon; change: () => void; flags: (text: string) => readonly string[]; help: () => void; may: () => string | null; make?: (idea: string, style: RydStyle, shape: RydShape, stage: (s: "words" | "making" | "looking") => void) => Promise<RydMade>; keep?: (name: string, src: string) => void }
export class RydView {
  idea = ""; style: RydStyle = "drawing"; shape: RydShape = "square"; made: { src: string; ratio: string; of: string } | null = null; private step = ""; private why = ""; private run = 0;
  constructor(private readonly h: RydHost) {}
  act(k: string): void {
    const [what = "", x = ""] = k.split(":"); if (what === "style") this.style = x as RydStyle; else if (what === "shape") this.shape = x as RydShape; else if (what === "go") void this.go(); else if (what === "stop") { this.run++; this.step = ""; }
    else if (what === "keep" && this.made) this.h.keep?.("lynkassist.png", this.made.src);
  }
  /** Nothing of it is kept: neither the words nor the picture. */
  leave(): void { this.run++; this.made = null; this.idea = ""; this.step = ""; this.why = ""; }
  private async go(): Promise<void> {
    const h = this.h, first = rydIdea(this.idea, this.style, this.shape, h.flags(this.idea)); this.why = ""; if (!first.ok) { this.why = first.why; h.change(); return; } const shut = h.may(); if (shut) { this.why = shut; h.change(); return; } if (!h.make) { this.why = "no_reader"; h.change(); return; }
    const mine = ++this.run, of = this.idea.trim(); this.made = null; this.step = "words"; h.change(); const r = await h.make(of, this.style, this.shape, (s) => { if (mine === this.run) { this.step = s; h.change(); } }).catch((): RydMade => ({ ok: false, why: "machine" }));
    if (mine !== this.run) return; this.step = ""; if (r.ok) this.made = { src: r.src, ratio: r.ratio, of }; else this.why = r.why; h.change();
  }
  private btn(act: string, word: string, o: { cls?: string; icon?: string; pressed?: boolean; send?: boolean } = {}): string { return `<button type="button" class="${o.cls ?? ""}" data-act="rn:dr:${act}"${o.pressed === undefined ? "" : ` aria-pressed="${o.pressed}"`}${o.send ? " data-send data-kb-done" : ""}>${o.icon ? `<span class="ic" aria-hidden="true">${this.h.icon(o.icon)}</span>` : ""}<span>${esc(word)}</span></button>`; }
  private note(text: string, cls: string, icon: string): string { return `<p class="rn-note ${cls}" role="status"><span class="ic" aria-hidden="true">${this.h.icon(icon)}</span><span>${esc(text)}</span></p>`; }
  private said(): string {
    const t = this.h.t, y = this.why; if (!y) return ""; if (y === "help") return `${this.note(t("rn_help"), "", "ui-info")}<div class="rn-row"><button type="button" class="rn-go" data-act="rn:help"><span>${esc(t("rn_help_go"))}</span></button></div>`;
    return this.note(t(y === "not_made" || y === "unclear" ? "rn_dr_not_made" : y === "not_shown" ? "rn_dr_not_shown" : y === "no_reader" ? "rn_dr_none" : `rn_why_${y}`), "warn", "ui-warning");
  }
  html(): string {
    const t = this.h.t, m = this.made, chips = (word: string, act: string, all: readonly string[], now: string): string => `<div class="rn-field"><span class="rn-lab">${esc(t(word))}</span><div class="rn-chips" data-order="fixed" data-why="most_used">${all.map((x) => this.btn(`${act}:${x}`, t(`rn_dr_${x}`), { cls: "rn-chip", pressed: x === now })).join("")}</div></div>`;
    return `${m ? `<section class="rn-card"><h3 dir="auto">${esc(m.of)}</h3><div class="rn-photo rn-made">${pictureHtml(m.src, `${t("rn_dr_ai")}: ${m.of}`, m.ratio)}</div><p class="rn-dim">${esc(t("rn_dr_ai"))}</p>${this.h.keep ? `<div class="rn-row">${this.btn("keep", t("rn_dr_save"), { cls: "rn-go", icon: "ui-doc" })}</div>` : ""}</section>` : ""}
      <section class="rn-card" data-form><div class="rn-field"><label class="rn-lab" for="rn-dridea">${esc(t("rn_dr_idea"))}</label><textarea id="rn-dridea" data-in="rn:dridea" data-must rows="3" maxlength="${RIAN_DRAW.idea_chars}" dir="auto" placeholder="${esc(t("rn_dr_eg"))}">${esc(this.idea)}</textarea></div>${chips("rn_dr_style", "style", RIAN_DRAW.styles, this.style)}${chips("rn_dr_shape", "shape", Object.keys(RIAN_DRAW.shapes), this.shape)}<p class="rn-dim">${esc(t("rn_dr_never"))}</p>${this.said()}
      ${this.step ? `${this.note(t(this.step === "looking" ? "rn_dr_looking" : "rn_dr_making"), "", "ui-info")}<progress aria-label="${esc(t("rn_dr_making"))}"></progress><div class="rn-row">${this.btn("stop", t("rn_stop"))}</div>` : `<div class="rn-row">${this.btn("go", t("rn_dr"), { cls: "rn-go", icon: "ui-edit", send: true })}</div>`}</section>`;
  }
}
