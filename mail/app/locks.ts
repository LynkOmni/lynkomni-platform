/** Locking an email: the choice while it is written, the line that says so above Send, and what became of it under the email that was sent. */
import { esc } from "./app.js";
import type { Answer, Draft, LockSeen, LockSet, Msg } from "./door.js";
import type { Word } from "./words.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
export interface LocksHost { t: T; i: (n: string) => string; pop(html: string | null, from?: HTMLElement | null): void; toast(text: string): void; trouble(a: Answer): void; when(at: number): string; /** The email in window k, with what stands in it now. */ draft(k: number): Draft | null; windows(): void; root(): HTMLElement; /** The full lock, for whoever has it. */ full?: { can(): boolean; open(k: number): void }; /** Ends the lock of a sent email. */ end?(msg: string): Promise<Answer>; reading(): void; find(id: string): Msg | undefined }
const DAYS = [1, 7, 30, 90, 365], LEAST = 6;
/** The words of the notice that travels, in the writer's language. The holes are filled where it is made. */
export const lockWords = (t: T): Record<string, string> => { const own = { x: "{x}", n: "{n}", h: "{h}", c: "{c}" }; return { line: t("lx_n_line", own), open: t("lx_open_mail"), code: t("lx_n_code", own), password: t("lx_n_pass", own), hint: t("lx_n_hint", own), ends: t("lx_n_ends", own), digits: t("lx_n_digits", own), digits_say: t("lx_n_digits_say", own) }; };

export class LockUp {
  private k = -1; private now: LockSet = { how: "code", days: 7, hint: "", set: false }; private bad = ""; private show = false;
  constructor(private h: LocksHost) {}
  /** An answer to a locked email is locked as well, because the older email stands under it. */
  same(): LockSet { return { how: "code", days: 7, hint: "", set: true, say: lockWords(this.h.t) }; }
  button(d: Draft): string { const on = !!d.lock || !!d.full, w = this.h.t(on ? "lx_change" : "lx_title"); return `<button class="ib ${on ? "held" : ""}" data-act="lx_open" aria-pressed="${on}" aria-haspopup="dialog" aria-label="${w}" title="${w}">${this.h.i("lock")}</button>`; }
  /** Always in sight while it is on, so nobody forgets that the subject stays to be read. */
  strip(d: Draft): string { const l = d.lock; return l ? `<div class="locks">${this.h.i("lock")}<span>${this.h.t(l.how === "code" ? "lx_on_code" : "lx_on_pass", { n: this.days(l.days) })} ${this.h.t("lx_subject")}</span><button class="btn" data-act="lx_open">${this.h.t("lx_change_short")}</button></div>` : ""; }
  private days(n: number): string { return this.h.t(n === 1 ? "lx_day" : n === 365 ? "lx_year" : "lx_days", { n }); }
  private sheet(): void {
    const { t } = this.h, l = this.now, was = !!this.h.draft(this.k)?.lock, pass = l.how === "password";
    this.h.pop(`<div class="menu sheet lockup" role="dialog" aria-label="${t("lx_title")}"><h2>${t("lx_title")}</h2><p>${t("lx_say")}</p>
<label class="choice"><span>${t("lx_how")}</span><select id="lx_how" data-act="lx_how"><option value="code" ${pass ? "" : "selected"}>${t("lx_by_code")}</option><option value="password" ${pass ? "selected" : ""}>${t("lx_by_pass")}</option>${this.h.full?.can() ? `<option value="full">${t("fz_choice")}</option>` : ""}</select><small>${t(pass ? "lx_by_pass_say" : "lx_by_code_say")}</small></label>
${pass ? `<div class="choice"><span><label for="lx_pass">${t("lx_pass")}</label></span><span class="pw"><input id="lx_pass" type="${this.show ? "text" : "password"}" autocomplete="new-password" data-sensitive maxlength="200" spellcheck="false" autocapitalize="none" ${this.bad ? `aria-invalid="true" aria-describedby="lx_bad"` : ""} value="${esc(l.password ?? "")}"><button type="button" class="txt" data-act="lx_show" aria-pressed="${this.show}" aria-controls="lx_pass">${t(this.show ? "lx_hide" : "lx_show")}</button></span><small>${t(l.set && !l.password ? "lx_pass_kept" : "lx_pass_say", { n: LEAST })}</small></div><label class="choice"><span>${t("lx_hint")}</span><input id="lx_hint" maxlength="200" autocomplete="off" placeholder="${t("lx_hint_hint")}" value="${esc(l.hint)}"></label>` : ""}
<label class="choice"><span>${t("lx_until")}</span><select id="lx_days" data-order="fixed" data-why="time_size">${DAYS.map((n) => `<option value="${n}" ${n === l.days ? "selected" : ""}>${this.days(n)}</option>`).join("")}</select></label>
${this.bad ? `<p class="note bad" id="lx_bad" role="alert">${this.h.i("warning")}<span>${this.bad}</span></p>` : ""}<div class="feet">${was ? `<button class="btn" data-act="lx_off">${t("lx_off")}</button>` : `<button class="btn" data-act="shut">${t("cancel")}</button>`}<button class="btn main" data-act="lx_on">${t(was ? "lx_keep" : "lx_go")}</button></div></div>`);
  }
  private read(): void { const v = (id: string): string | undefined => this.h.root().querySelector<HTMLInputElement>(`#${id}`)?.value, p = v("lx_pass"); this.now = { ...this.now, how: v("lx_how") === "password" ? "password" : "code", days: Number(v("lx_days")) || 7, hint: v("lx_hint") ?? this.now.hint }; if (p !== undefined) { if (p) this.now.password = p; else delete this.now.password; } }
  private wrong(): string { const l = this.now, p = l.password?.trim() ?? ""; if (l.how !== "password") return ""; if (!p && !l.set) return this.h.t("lx_need"); if (p && [...p].length < LEAST) return this.h.t("x_lock_password_short", { x: LEAST }); return p && l.hint.toLowerCase().includes(p.toLowerCase()) ? this.h.t("x_lock_hint_tells") : ""; }
  /** Another way to open it was chosen in the list. */
  chose(id: string): boolean { if (id !== "lx_how") return false; if (this.h.root().querySelector<HTMLSelectElement>("#lx_how")?.value === "full") { this.h.full!.open(this.k); return true; } this.read(); this.bad = ""; this.sheet(); this.h.root().querySelector<HTMLElement>(this.now.how === "password" ? "#lx_pass" : "[data-act=lx_on]")?.focus(); return true; }
  act(a: string, v: string, el: HTMLElement): boolean {
    if (!a.startsWith("lx_")) return false; const { t } = this.h, close = (): void => { this.h.pop(null); this.h.windows(); };
    switch (a) {
      case "lx_open": { this.k = Number(el.dataset["win"] ?? el.closest<HTMLElement>(".win")?.dataset["k"] ?? 0); const d = this.h.draft(this.k); if (!d) return true; this.h.full?.can(); if (d.full && this.h.full) { this.h.full.open(this.k); return true; } this.now = d.lock ? { ...d.lock } : { how: "code", days: 7, hint: "", set: false }; this.bad = ""; this.show = false; this.sheet(); return true; }
      case "lx_show": this.read(); this.show = !this.show; this.sheet(); this.h.root().querySelector<HTMLElement>("#lx_pass")?.focus(); return true;
      case "lx_on": { this.read(); this.bad = this.wrong(); if (this.bad) { this.sheet(); this.h.root().querySelector<HTMLElement>("#lx_pass")?.focus(); return true; } const d = this.h.draft(this.k); if (d) d.lock = { ...this.now, hint: this.now.how === "password" ? this.now.hint.trim() : "", set: this.now.how === "code" || this.now.set || !!this.now.password, say: lockWords(t) }; close(); this.h.toast(t("lx_done")); return true; }
      case "lx_off": { const d = this.h.draft(this.k); if (d) delete d.lock; close(); this.h.toast(t("lx_gone")); return true; }
      case "lx_end": this.h.pop(`<div class="menu sheet" role="alertdialog" aria-label="${t("lx_end_ask")}"><h2>${t("lx_end_ask")}</h2><p>${t("lx_end_say")}</p><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button><button class="btn danger" data-act="lx_end_go" data-v="${esc(v)}">${t("lx_end_go")}</button></div></div>`); return true;
      case "lx_end_go": { (el as HTMLButtonElement).disabled = true; void this.h.end?.(v).then((r) => { this.h.pop(null); if (r.error) { this.h.trouble(r); return; } const m = this.h.find(v); if (m) m.lock = r.v as LockSeen; this.h.reading(); this.h.toast(t("lx_ended")); }); return true; }
    }
    return false;
  }
  /** Under one's own email: how it opens, until when, who opened it, and the way to end it now. */
  note(m: Msg): string {
    const l = m.lock, { t } = this.h; if (!l) return ""; const day = (at: number): string => new Date(at).toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" }), who = l.people.filter((p) => p.first !== null), name = (a: string): string => esc([...m.to, ...m.cc].find((w) => w.email === a)?.name || a);
    const seen = l.how === "password" ? l.used ? `${t(l.used === 1 ? "lx_used_one" : "lx_used", { n: l.used })} ${t("lx_last", { t: this.h.when(l.last!) })}` : t("lx_used_none") : who.length ? who.map((p) => t("lx_seen", { x: `<b>${name(p.address)}</b>`, t: this.h.when(p.first!) })).join("<br>") : t("lx_used_none");
    return `<div class="note locked" role="group" aria-label="${t("lx_title")}">${this.h.i("lock")}<span><b>${l.over ? t(l.called ? "lx_was_called" : "lx_was_over", { t: day(l.ends) }) : t(l.how === "code" ? "lx_is_code" : "lx_is_pass", { t: day(l.ends) })}</b><br>${seen}</span>${l.over || !this.h.end ? "" : `<button class="btn" data-act="lx_end" data-v="${esc(m.id)}">${t("lx_end")}</button>`}</div>`;
  }
}
