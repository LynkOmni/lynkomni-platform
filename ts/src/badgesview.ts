/** Is this agent real? on every screen (CHECK UPDATE, blueprint 117.18 rows 81 and 83; section 9), drawn only here from ts/src/badges.ts: the
 *  question anyone may ask, the business's own page of badges, and the person's changing numbers. Whoever asks learns the business and the
 *  kind of work, never a name. An answer is in words, never by colour alone. Words live in web/check (prefix kg_). */
import { BA, BA_SAMPLE, baAsk, baNumber, baRight, baSampleProof, baTidy } from "./badges.js";
import type { BaRow, BaSaid } from "./badges.js";
import { checkOutcome } from "./checks.js";
import { noticeHtml } from "./errorbox.js";

export interface BgLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; now: () => number; online: () => boolean; tier?: () => string }
const bgEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const BG_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-close", please_check: "ui-user", waiting: "ui-sync" };
/** A number in groups that are easy to read aloud. */
export const bgSplit = (n: string, by: number): string => n.replace(new RegExp(`(\\d{${by}})(?=\\d)`, "g"), "$1 ");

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

/** The person's own changing numbers, for their own phone. bgWatch keeps them fresh without drawing the page again. */
export function bgMineHtml(l: Pick<BgLook, "t" | "now">, b: BaRow, business: string): string {
  const { t } = l, p = baSampleProof(b.number, l.now());
  return `<div class="bg-mine"><p><strong><bdi>${bgEsc(business)}</bdi></strong> · ${bgEsc(t(`kg_k_${b.kind}`))}</p><dl class="kc-facts"><div><dt>${bgEsc(t("kg_f_number"))}</dt><dd><bdi dir="ltr">${bgSplit(b.number, 4)}</bdi></dd></div><div><dt>${bgEsc(t("kg_f_now"))}</dt><dd><bdi class="bg-now" dir="ltr" data-badge="${b.number}">${bgSplit(p.numbers, 3)}</bdi></dd></div></dl><p class="note">${bgEsc(t("kg_mine_how", { n: BA.change_seconds }))}</p></div>`;
}
let bgTimer = 0;
/** One clock for a page: only the numbers change, nothing else on the page moves and nothing typed is lost. */
export function bgWatch(root: () => ParentNode, now: () => number): void {
  if (!bgTimer) bgTimer = window.setInterval(() => { for (const e of root().querySelectorAll<HTMLElement>("[data-badge]")) { const x = bgSplit(baSampleProof(e.dataset["badge"]!, now()).numbers, 3); if (e.textContent !== x) e.textContent = x; } }, 1000);
}

/** The business's page: who has a badge, a new one, stopping one, and what the person's phone shows. */
export class BgDesk {
  rows: BaRow[] = []; private n = 0; private name = ""; private kind: string = BA.kinds[0]; private open = ""; private note: { ok: boolean; word: string } | null = null; sampleOn = false; readonly ask: BadgeAsk;
  constructor(private readonly l: BgLook, private readonly role: (who: string) => string, private readonly draw: () => number) { this.ask = new BadgeAsk(l, "of:kd:bg:ask:", () => this.rows); }
  reset(): void { this.note = null; this.open = ""; this.ask.reset(); }
  loadSample(): void { this.rows = BA_SAMPLE.rows.map((r) => ({ ...r })); this.sampleOn = true; this.n = this.rows.length; }
  clear(): void { this.rows = []; this.sampleOn = false; this.reset(); }
  private b(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="of:kd:bg:${bgEsc(act)}">${bgEsc(this.l.t(word))}</button>`; }
  html(): string {
    const { t } = this.l, no = ["pro", "max"].includes(this.l.tier?.() ?? "free") || this.rows.length > 0, note = this.note, heads = ["crl_f_name", "acl_col_journal_kind", "kg_f_number", "of_col_state"].map((k) => t(k)), tr = (r: BaRow): string => [`<bdi>${bgEsc(r.name)}</bdi>`, bgEsc(t(`kg_k_${r.kind}`)), `<bdi dir="ltr">${bgSplit(r.number, 4)}</bdi>`, r.on ? `<span class="acl-acts"><button type="button" class="secondary" data-act="of:kd:bg:show:${r.id}" aria-expanded="${this.open === r.id}">${bgEsc(t("kg_show"))}</button>${this.b(`stop:${r.id}`, "ag_stop")}</span>` : bgEsc(t("ag_state_stopped"))].map((x, i) => `<td data-label="${bgEsc(heads[i])}">${x}</td>`).join("");
    const mine = this.rows.find((r) => r.id === this.open && r.on), copies = this.rows.filter((r) => r.on && r.copied);
    const list = this.rows.length ? `<div class="dg-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${heads.map((h) => `<th>${bgEsc(h)}</th>`).join("")}</tr></thead><tbody>${this.rows.map((r) => `<tr>${tr(r)}</tr>`).join("")}</tbody></table></div>` : `<div class="of-empty"><p>${bgEsc(t("kg_none"))}</p><div class="acl-acts">${this.b("sample", "so_load_sample")}</div></div>`;
    const give = no ? `<section class="of-form"><h2>${bgEsc(t("kg_give"))}</h2><div class="acl-form"><label class="of-field" for="bgName"><span>${bgEsc(t("crl_f_name"))}</span><input id="bgName" data-in="of:kd:bg:name" data-draft autocomplete="off" value="${bgEsc(this.name)}" placeholder="${bgEsc(t("of_grid_eg", { x: "Ana K." }))}"></label><label class="of-field" for="bgKind"><span>${bgEsc(t("acl_col_journal_kind"))}</span><select id="bgKind" data-in="of:kd:bg:kind">${BA.kinds.map((k) => `<option value="${k}"${k === this.kind ? " selected" : ""}>${bgEsc(t(`kg_k_${k}`))}</option>`).join("")}</select></label></div><p class="note">${bgEsc(t("kg_new_ends"))}</p><div class="acl-acts">${this.b("give", "kg_give", "primary")}</div></section>` : `<p class="note">${bgEsc(t("kg_plan_what"))}</p>`;
    return `${note ? noticeHtml(t, note.ok ? { level: "success", text: t(note.word) } : { level: "error", text: t(note.word), how: t(note.word === "kd_err_role" ? "fd_ask_manager" : "acl_fix_and_save") }) : ""}${copies.map((r) => noticeHtml(t, { level: "warning", text: `${r.name}: ${t("kg_copied")}`, how: t("kg_new_ends") })).join("")}
      <p class="note">${bgEsc(t("kg_rule"))}</p>${list}${mine ? `<section class="of-form"><h2><bdi>${bgEsc(mine.name)}</bdi></h2>${bgMineHtml(this.l, mine, BA_SAMPLE.business)}</section>` : ""}${give}<h2>${bgEsc(t("kg_title"))}</h2>${this.ask.html()}`;
  }
  act(who: string, a: string): void {
    const [k = "", v = ""] = a.split(":"); this.note = null; if (k === "ask") { this.ask.act(v); return; } if (k === "sample") { this.loadSample(); return; } if (k === "show") { this.open = this.open === v ? "" : v; return; }
    if (!["owner", "manager"].includes(this.role(who))) { this.note = { ok: false, word: "kd_err_role" }; return; } const r = this.rows.find((x) => x.id === v);
    if (k === "stop" && r) { r.on = false; this.note = { ok: true, word: "kg_ok_stopped" }; return; } if (k !== "give") return; const name = this.name.trim(); if (!name) { this.note = { ok: false, word: "kg_err_name" }; return; }
    for (const x of this.rows) if (x.name === name) x.on = false; let number = baNumber(this.draw()); while (this.rows.some((x) => x.number === number)) number = baNumber(this.draw());
    this.n += 1; this.rows.push({ id: `b${this.n}`, name, kind: this.kind, number, on: true, copied: false }); this.name = ""; this.open = `b${this.n}`; this.note = { ok: true, word: "ex_ok_line" };
  }
  input(k: string, v: string): void { if (k === "name") this.name = v; else if (k === "kind") this.kind = v; else if (k.startsWith("ask:")) this.ask.input(k.slice(4), v); }
}
