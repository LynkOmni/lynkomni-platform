/** Is this agent real? (CHECK UPDATE, blueprint 117.18 row 81; section 9): the question anyone may ask, drawn only here from ts/src/badges.ts.
 *  Whoever asks learns the business and the kind of work, never a name. An answer is in words, never by colour alone. Words: web/check (kg_). */
import { BA, BA_SAMPLE, baAsk, baNumber, baRight, baSampleProof, baTidy } from "./badges.js";
import type { BaRow, BaSaid } from "./badges.js";
import { bgEsc, bgSplit } from "./badgemine.js";
import type { BgLook } from "./badgemine.js";
import { checkOutcome } from "./checks.js";
import { noticeHtml } from "./errorbox.js";

const BG_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-close", please_check: "ui-user", waiting: "ui-sync" };
/** The question: the number on the badge first, then the numbers the person's phone shows. */
export class BadgeAsk {
  private number = ""; private proof = ""; said: BaSaid | null = null; private bad = ""; private asks = 0;
  constructor(private readonly l: BgLook, private readonly prefix: string, private readonly rows: () => readonly BaRow[] = () => BA_SAMPLE.rows, private readonly business = BA_SAMPLE.business) {}
  reset(): void { this.number = this.proof = this.bad = ""; this.said = null; }
  private field(id: string, key: string, label: string, hint: string | null): string {
    const { t } = this.l; return `<label class="of-field" for="${id}"><span>${bgEsc(t(label))}</span><input id="${id}" data-in="${this.prefix}${key}" dir="ltr" inputmode="numeric" autocomplete="off" value="${bgEsc(key === "n" ? this.number : this.proof)}" ${hint ? `placeholder="${bgEsc(t("of_grid_eg", { x: hint }))}"` : "data-sensitive"}${this.bad ? ' aria-invalid="true"' : ""}></label>`;
  }
  html(): string {
    const { t } = this.l, s = this.said, more = !!s && (s.native === "number_only" || s.native === "wrong_proof");
    const card = s ? `<div class="kc-answer" data-result="${checkOutcome("person.works_here", s.native).result}" role="status">${this.l.icon(BG_ICON[checkOutcome("person.works_here", s.native).result]!)}<strong>${bgEsc(t(`kg_n_${s.native}`, { name: s.business ?? "" }))}</strong>${s.kind ? `<p>${bgEsc(t(`kg_k_${s.kind}`))}</p>` : ""}</div>` : "";
    const err = this.bad ? noticeHtml(t, { level: "error", text: t(this.bad), how: t(this.bad === "kc_r_needs_internet" ? "fd_go_online" : "fd_type_again") }) : "";
    const box = !s || more ? `<div class="acl-form">${more ? this.field("bgProof", "p", "kg_proof", null) : this.field("bgNo", "n", "kg_number", bgSplit(baNumber(2_345_678), 4))}</div>${err}<div class="acl-acts"><button type="button" class="primary" data-act="${this.prefix}go">${bgEsc(t("kc_check"))}</button>${more ? this.next("secondary") : ""}</div>` : `<div class="acl-acts">${this.next("primary")}</div>`;
    return `<section class="of-form kc" data-item="badge">${card}${box}<p class="note">${bgEsc(t("kg_rule"))}</p></section>`;
  }
  private next(cls: string): string { return `<button type="button" class="${cls}" data-act="${this.prefix}next">${bgEsc(this.l.t("kc_next"))}</button>`; }
  /** The sample's numbers to try, for a page's own samples. */
  sample(): { number: string; proof: string } { const b = this.rows().find((x) => x.on) ?? BA_SAMPLE.rows[0]!; return { number: b.number, proof: baSampleProof(b.number, this.l.now()).numbers }; }
  act(a: string): void {
    this.bad = ""; if (a === "next") { this.reset(); return; } if (a === "try") { const x = this.sample(); if (this.said?.native === "number_only") this.proof = x.proof; else { this.reset(); this.number = x.number; } }
    if (a !== "go" && a !== "try") return; const more = this.said?.native === "number_only" || this.said?.native === "wrong_proof", typed = more ? this.proof : this.number;
    if (!this.l.online()) { this.bad = "kc_r_needs_internet"; return; } if (more ? baTidy(typed)?.length !== BA.proof_digits : !baRight(baTidy(typed))) { this.bad = more ? "kg_err_proof" : "kg_n_mistyped"; return; }
    this.asks += 1; this.said = baAsk(this.rows(), this.business, this.number, more ? this.proof : null, this.l.now(), this.asks); this.proof = "";
  }
  input(k: string, v: string): void { if (k === "n") this.number = v; else if (k === "p") this.proof = v; this.bad = ""; }
}
