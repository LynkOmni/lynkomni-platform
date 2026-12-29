/** Messages of the company that everybody confirms they have read: writing one, and seeing who still has to. */
import { esc } from "./app.js"; import type { Word } from "./words.js"; import { Laws, type View } from "./laws.js";
import type { Must, MustReader } from "../src/must.js";
type Row = Omit<Must, "text">; interface One { one: Must; list: { rows: MustReader[]; next: string } }
const EVERY: [number, Word][] = [[0, "mu_never"], [1, "mu_1"], [2, "mu_2"], [7, "mu_7"]];
export abstract class Notices extends Laws {
  private notices: { rows: Row[]; teams: { id: string; name: string; address: string }[]; from: boolean } | null = null; private letter: One | null = null; private told = false; private who = new Set<string>(["*"]); private early = true; private again = 1;
  protected override lawLines(): [string, string, Word, string][] { return this.run!.has["must"] && this.may("people") ? [...super.lawLines(), ["musts", "read", "mu_title", this.t("mu_say")]] : super.lawLines(); }
  protected override lawOpens(v: View): void { super.lawOpens(v); if (v === "musts" || v === "must_new") { this.notices = null; void this.gets<NonNullable<Notices["notices"]>>("run.must", {}, (x) => { this.notices = x; }); } if (v === "must") { this.letter = null; this.readers(); } }
  private readers(after = ""): void { void this.gets<One>("run.must.one", { id: this.at, read: this.told, ...(after ? { after } : {}) }, (x) => { this.letter = after && this.letter ? { one: x.one, list: { rows: [...this.letter.list.rows, ...x.list.rows], next: x.list.next } } : x; }); }
  protected override lawAct(a: string, v: string): boolean {
    switch (a) {
      case "must_new": this.who = new Set(["*"]); this.early = true; this.again = 1; this.to("must_new"); return true; case "must": this.told = false; this.to("must", v); return true;
      case "must_who": if (v === "*") this.who = new Set(this.who.has("*") ? [] : ["*"]); else { this.who.delete("*"); if (!this.who.delete(v)) this.who.add(v); } this.draw(); this.root.querySelector<HTMLElement>(`[data-act=must_who][data-v="${CSS.escape(v)}"]`)?.focus(); return true;
      case "must_early": this.early = !this.early; this.draw(); this.root.querySelector<HTMLElement>("[data-act=must_early]")?.focus(); return true;
      case "must_go": {
        const subject = (this.v["m_subject"] ?? "").trim(), text = (this.v["m_text"] ?? "").trim(); if (!subject) { this.need("m_subject", "x_subject_missing"); return true; } if (!text) { this.need("m_text", "tl_need_text"); return true; } if (!this.who.size) { this.need("", "x_nobody_to_read"); return true; }
        void this.go(a, "run.must.send", { subject, text, to: [...this.who], morning: this.early, every: this.again }, "m_subject", (x: { id: string; count: number }) => { this.told = false; this.to("must", x.id, { level: "success", text: this.t(x.count === 1 ? "mu_sent_one" : "mu_sent", { n: x.count }) }); }); return true;
      }
      case "must_seen": this.told = v === "1"; this.letter = this.letter && { ...this.letter, list: { rows: [], next: "" } }; this.draw(); this.readers(); this.root.querySelector<HTMLElement>(`[data-act=must_seen][data-v="${v}"]`)?.focus(); return true; case "must_more": this.readers(this.letter!.list.next); return true;
      case "must_ask": void this.go(a, "run.must.remind", { id: this.at }, "", (n: number) => { this.note = { level: "success", text: this.t(n ? "mu_asked" : "mu_asked_none", { n }) }; }); return true;
      case "must_file": void this.go(a, "run.must.file", { id: this.at }, "", (f: { name: string; text: string; count: number }) => { this.saves(f.name, f.text); this.note = { level: "success", text: this.t("ln_saved", { n: f.count }) }; }); return true;
      default: return super.lawAct(a, v);
    }
  }
  protected override lawDrop(kind: string, id: string): boolean { if (kind !== "must") return super.lawDrop(kind, id); void this.go("drop", "run.must.over", { id }, "", () => { this.note = { level: "success", text: this.t("mu_ended") }; this.readers(); }); return true; }
  protected override lawChosen(name: string, v: string): boolean { if (name !== "must_again:") return super.lawChosen(name, v); this.again = Number(v); return true; }
  protected override lawBody(): string | null {
    const loading = `<p class="hint" role="status">${this.t("sx_loading")}</p>`, when = (t: number): string => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    switch (this.view) {
      case "musts": { const l = this.notices; return `<p class="hint">${this.t("mu_how")}</p>${!l ? loading : l.rows.length ? `<ul class="lines" data-order="fixed" data-why="time_size">${l.rows.map((m) => this.item(m.read >= m.all ? "check" : "read", esc(m.subject), `${this.t("mu_of", { a: m.read, b: m.all })}, ${when(m.at)}`, "must", m.id, m.over ? this.t("mu_over") : "")).join("")}</ul>` : this.none("mu_none")}${l && !l.from ? `<p class="hint">${this.t("x_own_mailbox_missing")}</p>` : `<p class="adds"><button type="button" class="btn main" data-act="must_new">${this.i("plus")}${this.t("mu_new")}</button></p>`}`; }
      case "must_new": { const all = this.who.has("*"), l = [...this.notices?.teams ?? []].sort((a, b) => a.name.localeCompare(b.name)); return `${this.line("m_subject", this.t("f_subject"), this.t("mu_subject_hint"))}${this.many("m_text", this.t("mu_text"), this.t("mu_text_hint"), 7)}<h3>${this.t("mu_who")}</h3>${this.tick("must_who", all, this.t("ln_everybody"), "*")}${l.map((t) => this.tick("must_who", !all && this.who.has(t.id), `${esc(t.name)}<small>${esc(t.address)}</small>`, t.id)).join("")}<h3>${this.t("mu_when")}</h3>${this.tick("must_early", this.early, `${this.t("mu_morning")}<small>${this.t("mu_morning_say")}</small>`)}${this.pick("must_again:", this.t("mu_again"), EVERY.map(([n, w]): [string, string] => [String(n), this.t(w)]), String(this.again), true)}<div class="two">${this.btn("must_go", this.t("mu_send"), true)}<button type="button" class="btn" data-act="to" data-v="musts">${this.t("cancel")}</button></div>`; }
      case "must": {
        const x = this.letter, m = x?.one; if (!m) return loading; const left = m.all - m.read, tab = (on: boolean, w: Word, n: number): string => `<button type="button" data-act="must_seen" data-v="${on ? 1 : 0}" aria-pressed="${this.told === on}">${this.t(w)} <b>${n.toLocaleString()}</b></button>`;
        return `<h3 class="mhead2">${esc(m.subject)}</h3><p class="hint">${this.t("mu_sent_at", { t: when(m.at) })}${m.over ? `. ${this.t("mu_over_say")}` : m.every ? `. ${this.t("mu_remind", { w: this.t(EVERY.find(([n]) => n === m.every)?.[1] ?? "mu_1") })}` : ""}</p><div class="readbar"><progress max="${Math.max(1, m.all)}" value="${m.read}" aria-label="${this.t("mu_of", { a: m.read, b: m.all })}"></progress><b>${this.t("mu_of", { a: m.read, b: m.all })}</b></div><details><summary>${this.t("mu_words")}</summary><p class="mwords">${esc(m.text).replace(/\n/g, "<br>")}</p></details><div class="seg two2" data-order="fixed" data-why="steps">${tab(false, "mu_left", left)}${tab(true, "mu_read", m.read)}</div>
${x.list.rows.length ? `<ul class="lines" data-order="alpha">${x.list.rows.map((r) => `<li>${this.i(r.read ? "check" : "clock")}<span class="goto"><b>${esc(r.name)}</b><small>${r.read ? this.t("mu_read_at", { t: when(r.read) }) : r.came ? this.t("mu_came_at", { t: when(r.came) }) : this.t("mu_on_way")}</small></span></li>`).join("")}</ul>${x.list.next ? `<p class="adds"><button type="button" class="btn" data-act="must_more">${this.t("ln_more")}</button></p>` : ""}` : this.none(this.told ? "mu_nobody_yet" : m.all ? "mu_everybody" : "x_nobody_to_read")}
<p class="adds">${!m.over && left ? this.btn("must_ask", `${this.i("bell")}${this.t("mu_ask")}`, true) : ""}${this.btn("must_file", `${this.i("down")}${this.t("ln_file")}`)}</p>${m.over ? "" : `<ul class="lines"><li>${this.i("close")}<span class="goto"><b>${this.t("mu_end")}</b><small>${this.t("mu_end_say")}</small></span>${this.bin("must", m.id, m.subject, "mu_end_do")}</li></ul>`}`;
      }
      default: return super.lawBody();
    }
  }
}
