/** LynkCheck's inspector (CHECK UPDATE, blueprint 117.8): what is due, one inspection at a time and what to inspect next, drawn only here
 *  from ts/src/inspectlive.ts for the browser and the Business app. Words live in web/check (prefix ki_). The host binds data-act
 *  (of:kd:ins:...), data-in (of:kd:ins:...) and data-file (of:kd:ins:...). */
import type { KdSaid, KdSeat } from "./checklive.js";
import { sniffType } from "./drivers.js";
import { noticeHtml } from "./errorbox.js";
import { KI_KINDS, LiveInspections } from "./inspectlive.js";
import type { KiItem } from "./inspectlive.js";
import { uploadHtml } from "./placeholder.js";

export interface InspectLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; now: () => number; day: (seconds: number) => string; online: () => boolean }
const kiEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KI_WORD: Record<string, string> = { equipment: "po_r_equipment", vehicle: "ex_f_vehicle", premises: "co_group_premises", food_safety: "ki_k_food", pump: "ki_k_pump", scale: "ki_k_scale", fire_safety: "ki_k_fire", other: "wh_r_other" };
const KI_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-close", overdue: "ui-info", waiting: "ui-doc" };
export class CkInspect {
  open = ""; sampleOn = false; note: KdSaid | null = null; private ans: Record<string, boolean> = {}; private pics = new Set<string>(); private signed = false; private f: Record<string, string> = {}; private when = ""; private readonly L: LiveInspections;
  constructor(private readonly l: InspectLook, private readonly seats: readonly KdSeat[]) { this.L = new LiveInspections(seats, () => Math.floor(l.now() / 86400), () => l.online()); }
  get live(): LiveInspections { return this.L; }
  private day = (d: number): string => this.l.day(d * 86400);
  private who = (id: string): string => this.seats.find((s) => s.id === id)?.name ?? "";
  private b(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="of:kd:ins:${kiEsc(act)}"${more}>${kiEsc(this.l.t(word))}</button>`; }
  private words = (s: string): string => /^ki_s_/.test(s) ? this.l.t(s) : s;
  loadSample(): void {
    this.sampleOn = true; const L = this.L, d = Math.floor(this.l.now() / 86400);
    const put = (name: string, kind: string, lines: string[], every: number, runs: string, due: number, photo = true): KiItem => { const r = L.add("u-owner", name, kind, lines, photo, every, runs); if (!r.ok) throw new Error(r.why); const x = L.get(r.id!); x.due = d + due; return x; };
    put("ki_s_ext", "fire_safety", ["ki_s_seal", "ki_s_needle", "ki_s_clear"], 30, "jean", 0);
    const cold = put("ki_s_cold", "food_safety", ["ki_s_temp", "ki_s_clean"], 7, "amina", 3); cold.last = { day: d - 4, by: "sam", passed: true, wrong: [], sent: true }; cold.history.push(cold.last);
    const scale = put("ki_s_scale", "scale", ["ki_s_seal", "ki_s_clean"], 90, "jean", 5, false); scale.last = { day: d - 1, by: "rita", passed: false, wrong: ["l1"], sent: true }; scale.history.push(scale.last);
  }
  private card(x: KiItem, who: string): string {
    const { t } = this.l, s = this.L.state(x), here = this.open === x.id;
    const state = t(s === "overdue" ? "ki_overdue" : s === "waiting" ? "ki_first" : s === "passed" ? "mc_st_passed" : "mc_st_not_passed"), last = x.last, late = last && !last.sent ? `<p class="note">${kiEsc(t("ki_waits"))}</p>` : "";
    const lines = here ? `<div class="ki-lines">${x.lines.map((l) => `<fieldset class="ki-line"><legend>${kiEsc(this.words(l.text))}</legend><div class="acl-acts">${([true, false] as const).map((v) => `<button type="button" class="pk-chip" data-act="of:kd:ins:say:${l.id}:${v ? 1 : 0}" aria-pressed="${this.ans[l.id] === v}">${kiEsc(t(v ? "ki_ok" : "ki_bad"))}</button>`).join("")}${l.picture ? `<label class="secondary ki-pic"><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" data-file="of:kd:ins:pic:${l.id}"><span>${kiEsc(t("ki_photo"))}</span></label>` : ""}</div>${this.pics.has(l.id) ? uploadHtml(t("ki_photo_there"), 100, "queued", t) : ""}</fieldset>`).join("")}</div>
      <label class="ki-sign"><input type="checkbox" data-act="of:kd:ins:sign"${this.signed ? " checked" : ""}><span>${kiEsc(t("ki_sign"))} <bdi>${kiEsc(this.who(who))}</bdi></span></label><div class="acl-acts">${this.b(`save:${x.id}`, "acl_save", "primary")}${this.b("close", "gr_close")}</div>` : `<div class="acl-acts">${this.b(`open:${x.id}`, "ki_open", s === "passed" ? "secondary" : "primary")}</div>`;
    return `<section class="of-form" data-item="inspection"><h3>${kiEsc(this.words(x.name))}</h3><p class="mc-state">${this.l.icon(KI_ICON[s]!)}<strong>${kiEsc(state)}</strong></p><p class="note">${[t(KI_WORD[x.kind]!), t("ki_due", { day: this.day(x.due) }), ...(last ? [t("ki_last", { day: this.day(last.day), who: this.who(last.by) })] : [])].map(kiEsc).join(" · ")}</p>${last && !last.passed ? `<p><strong>${kiEsc(t("ki_bad"))}</strong>: ${last.wrong.map((w) => kiEsc(this.words(x.lines.find((l) => l.id === w)?.text ?? ""))).join(" · ")}</p>` : ""}${late}${lines}</section>`;
  }
  html(who: string): string {
    const { t } = this.l, n = this.note; if (this.l.online()) this.L.send();
    const told = !n ? "" : n.ok ? noticeHtml(t, { level: n.word === "ki_done_bad" ? "warning" : "success", text: t(n.word, { day: this.when }) }) : noticeHtml(t, { level: "error", text: t(n.why), how: t(n.why === "ki_err_item" || n.why === "ki_err_lines" ? "acl_fix_and_save" : "fd_ask_manager") });
    const list = this.L.list(), v = (k: string): string => kiEsc(this.f[k] ?? ""), pick = (id: string, key: string, label: string, opts: readonly (readonly [string, string])[]): string => `<label class="of-field" for="${id}"><span>${kiEsc(t(label))}</span><select id="${id}" data-in="of:kd:ins:${key}">${opts.map(([a, w]) => `<option value="${a}"${a === (this.f[key] ?? opts[0]![0]) ? " selected" : ""}>${kiEsc(w)}</option>`).join("")}</select></label>`;
    const form = `<details class="kc-try"><summary>${kiEsc(t("ki_add"))}</summary><section class="of-form"><div class="acl-form"><label class="of-field" for="kiName"><span>${kiEsc(t("crl_f_name"))}</span><input id="kiName" data-in="of:kd:ins:name" data-draft autocomplete="off" value="${v("name")}" placeholder="${kiEsc(t("of_grid_eg", { x: t("ki_s_ext") }))}"></label>${pick("kiKind", "kind", "crl_f_kind", KI_KINDS.map((k) => [k, t(KI_WORD[k]!)] as const))}${pick("kiRuns", "runs", "ki_runs", this.seats.map((s) => [s.id, s.name] as const))}<label class="of-field" for="kiEvery"><span>${kiEsc(t("ki_every"))}</span><input id="kiEvery" data-in="of:kd:ins:every" inputmode="numeric" autocomplete="off" value="${v("every")}" placeholder="${kiEsc(t("of_grid_eg", { x: "30" }))}"></label></div>
      <label class="of-field ki-wide" for="kiLines"><span>${kiEsc(t("ki_lines"))}</span><textarea class="of-note" id="kiLines" data-in="of:kd:ins:lines" data-draft placeholder="${kiEsc(t("of_grid_eg", { x: t("ki_s_seal") }))}">${v("lines")}</textarea></label><label class="ki-sign"><input type="checkbox" data-act="of:kd:ins:pic"${this.f["pic"] ? " checked" : ""}><span>${kiEsc(t("ki_ask_photo"))}</span></label><div class="acl-acts">${this.b("add", "ex_add_line", "primary")}</div></section></details>`;
    return `${told}<p class="note">${kiEsc(t("ki_err_own"))}</p>${list.length ? list.map((x) => this.card(x, who)).join("") : `<div class="of-empty"><p>${kiEsc(t("ki_empty"))}</p><div class="acl-acts">${this.b("sample", "so_load_sample", "primary")}</div></div>`}${form}`;
  }
  act(who: string, a: string): void {
    const [k, v = "", w = ""] = a.split(":"); this.note = null;
    if (k === "sample") { if (!this.L.items.length) this.loadSample(); }
    else if (k === "open") { this.open = v; this.clear(); const x = this.L.get(v); if (x.runs === who) { this.open = ""; this.note = { ok: false, why: "ki_err_own" }; } }
    else if (k === "close") { this.open = ""; this.clear(); }
    else if (k === "say") this.ans[v] = w === "1";
    else if (k === "sign") this.signed = !this.signed;
    else if (k === "pic") this.f["pic"] = this.f["pic"] ? "" : "1";
    else if (k === "save") { this.note = this.L.inspect(who, v, this.ans, this.pics, this.signed); if (this.note.ok) { this.when = this.day(this.L.get(v).due); this.open = ""; this.clear(); } }
    else if (k === "add") { this.note = this.L.add(who, this.f["name"] ?? "", this.f["kind"] ?? KI_KINDS[0]!, (this.f["lines"] ?? "").split("\n"), !!this.f["pic"], Number((this.f["every"] ?? "").normalize("NFKC").trim() || NaN), this.f["runs"] ?? this.seats[0]!.id); if (this.note.ok) this.f = {}; }
  }
  private clear(): void { this.ans = {}; this.pics = new Set(); this.signed = false; }
  input(k: string, v: string): void { this.f[k] = v; }
  /** A picture the inspector took. It counts only when its bytes are a picture; it is kept with the inspection, never in an event. */
  file(line: string, bytes: Uint8Array): void { if (["jpeg", "png", "webp"].includes(sniffType(bytes))) { this.pics.add(line); this.note = null; } else this.note = { ok: false, why: "ki_err_lines" }; }
  reset(): void { this.open = ""; this.note = null; this.f = {}; this.clear(); }
}
