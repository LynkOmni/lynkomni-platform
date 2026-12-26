/** The business's own page of badges (CHECK UPDATE, blueprint 117.18 rows 81 and 83; section 9), drawn only here from ts/src/badges.ts: who has
 *  one, a new one, stopping one, what the person's phone shows, and the question customers ask. Words live in web/check (prefix kg_). */
import { BA, BA_SAMPLE, baNumber } from "./badges.js";
import type { BaRow } from "./badges.js";
import { BadgeAsk } from "./badgeask.js";
import { bgEsc, bgMineHtml, bgSplit, bgWatch } from "./badgemine.js";
import type { BgLook } from "./badgemine.js";
import { noticeHtml } from "./errorbox.js";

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
    if (mine) bgWatch(() => document, this.l.now);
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
