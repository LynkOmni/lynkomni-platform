/** The screens of LynkKiosk at a school's gate and in its library, and the office's own side of them (build section 13, row 80.15), on
 *  ts/src/schoolkiosk.ts. A visit shows only its own answer; nothing of it stays when it ends. Words kg_ in web/schoolkiosk. */
import { noticeHtml } from "./errorbox.js";
import type { KsMode, LiveSchoolKiosk } from "./schoolkiosk.js";

export interface KgLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; day: (d: string) => string; time: (ms: number) => string; /** a person or a learner, as the office knows them */ name: (id: string) => string }
export type KgPage = "start" | "collect" | "late" | "wait" | "card" | "books" | "back";
interface KgSay { level: "success" | "info" | "warning" | "error"; text: string; how?: string; v?: Record<string, string> }
const KG_WHY: Record<string, KgSay> = {
  closed: { level: "info", text: "kg_closed", how: "kg_office" }, code: { level: "error", text: "kg_bad", how: "kg_bad_how" }, wait: { level: "warning", text: "kg_pause", how: "kg_pause_how" }, no_book: { level: "error", text: "kg_no_book", how: "kg_bad_how" },
  already_out: { level: "info", text: "kg_out", how: "kg_librarian" }, most: { level: "info", text: "kg_most", how: "kg_most_how" }, not_out: { level: "info", text: "kg_not_out", how: "kg_shelf" },
};

export class SchoolKioskView {
  page: KgPage = "start"; typed = ""; reader = ""; ask = ""; private say: KgSay | null = null;
  constructor(public K: LiveSchoolKiosk, public mode: KsMode) {}
  /** The visit is over: nothing of it stays. */
  clear(): void { this.page = "start"; this.typed = this.reader = this.ask = ""; this.say = null; }
  private no(why = ""): void { this.typed = ""; this.say = KG_WHY[why] ?? { level: "info", text: "kg_office" }; }
  private go(): void {
    const K = this.K, x = this.typed.trim(); if (!x) return; this.say = null;
    if (this.page === "collect" || this.page === "late") { const r = this.page === "collect" ? K.collect(x) : K.late(x); if (!r.ok) return this.no(r.why); this.typed = ""; this.ask = r.id!; this.page = "wait"; return; }
    if (this.page === "card") { const r = K.reader(x); if (!r.ok) return this.no(r.why); this.typed = ""; this.reader = r.id!; this.page = "books"; return; }
    const r = this.page === "books" ? K.borrow(this.reader, x) : K.back(x); if (!r.ok) return this.no(r.why);
    this.typed = ""; this.say = { level: "success", text: this.page === "books" ? "kg_got" : "kg_is_back", v: { title: K.book(r.id!)!.title } };
  }
  act(a: string): boolean {
    if (!a.startsWith("kg:")) return false; const k = a.slice(3);
    if (k === "go") this.go(); else if (k === "start") this.clear(); else if (k === "help") { const r = this.K.help(); if (r.ok) { this.ask = r.id!; this.page = "wait"; this.say = null; } else this.no(r.why); }
    else if (["collect", "late", "card", "back"].includes(k)) { this.clear(); this.page = k as KgPage; } return true;
  }
  input(k: string, v: string): boolean { if (k !== "kg:code") return false; this.typed = v.slice(0, 40); return true; }

  private btn(L: KgLook, act: string, word: string, cls = "primary"): string { return `<button type="button" class="${cls}" data-act="kg:${act}">${L.esc(L.t(word))}</button>`; }
  private said(L: KgLook): string { const s = this.say; if (!s) return ""; const text = L.t(s.text, s.v), how = s.how ? L.t(s.how, { time: L.time(Date.now() + this.K.waits() * 1000) }) : "";
    return s.level === "error" ? noticeHtml(L.t, { level: "error", field: "kg-code", text, how }) : s.level === "success" ? noticeHtml(L.t, { level: "success", text }) : noticeHtml(L.t, { level: s.level, text, ...(how ? { how } : {}) } as Parameters<typeof noticeHtml>[1]); }
  private box(L: KgLook, label: string, eg: string, go: string): string {
    const { t, esc } = L; return `<label class="fld" for="kg-code"><span>${esc(t(label))}</span><input id="kg-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr" data-sensitive data-in="kg:code" aria-label="${esc(t(label))}" placeholder="${eg}" value="${esc(this.typed)}"></label>${this.said(L)}${this.btn(L, "go", go)}`;
  }
  private choice(L: KgLook, act: string, icon: string, word: string, sub: string): string { return `<button type="button" class="kchoice" data-act="kg:${act}">${L.icon(icon)}<span><strong>${L.esc(L.t(word))}</strong><span>${L.esc(L.t(sub))}</span></span></button>`; }
  html(L: KgLook): string {
    const { t, esc } = L, wrap = (s: string): string => `<div class="th kg" data-wait-area data-shape="form">${s}</div>`;
    if (!this.K.who(this.mode)) return wrap(noticeHtml(t, { level: "info", text: t("kg_closed"), how: t("kg_office") }));
    if (this.page === "start") return wrap(this.mode === "gate" ? `${this.choice(L, "collect", "ui-user", "kg_collect", "kg_collect_sub")}${this.choice(L, "late", "ui-clock", "kg_late", "kg_late_sub")}${this.choice(L, "help", "ui-info", "kg_no_code", "kg_no_code_sub")}${this.said(L)}`
      : `${this.choice(L, "card", "ui-user", "kg_mine", "kg_mine_sub")}${this.choice(L, "back", "ui-undo", "kg_back", "kg_back_sub")}`);
    if (this.page === "wait") { const s = this.K.state(this.ask), late = this.K.asks.find((a) => a.id === this.ask)?.kind === "late";
      return wrap(`<div class="kg-say" role="status">${L.icon(s === "yes" ? "ui-check" : s === "no" ? "ui-user" : "ui-clock")}<h3>${esc(t(s === "yes" ? (late ? "kg_to_class" : "kg_on_way") : s === "no" ? "kg_office" : late ? "kg_window" : "kg_wait"))}</h3>${s === "waiting" ? `<p>${esc(t("kg_knows"))}</p>` : ""}</div>`); }
    if (this.page === "collect") return wrap(this.box(L, "kg_code_today", "0000 0000", "kg_go"));
    if (this.page === "books") { const mine = this.K.has(this.reader);
      return wrap(`${this.box(L, "kg_book", "BK-1001", "kg_borrow")}<h3>${esc(t("kg_mine"))}</h3>${mine.length ? `<ul class="kg-books" data-order="fixed" data-why="time_size">${mine.map((b) => `<li><strong dir="auto">${esc(b.title)}</strong><span${b.late ? ' class="kg-late"' : ""}>${b.late ? L.icon("ui-clock") : ""}${esc(t(b.late ? "kg_was_due" : "kg_due", { date: L.day(b.due) }))}</span></li>`).join("")}</ul>` : `<p class="sub">${esc(t("kg_none"))}</p>`}`); }
    return wrap(this.page === "back" ? this.box(L, "kg_book", "BK-1001", "kg_bring") : this.box(L, "kg_card", "ABCD-1234", "kg_go"));
  }
}

/** The office's side: open or close the kiosk for the day, and who waits at the gate. Acts start with kgs:. */
export function kgOfficeHtml(V: SchoolKioskView, by: string, L: KgLook): string {
  const { t, esc } = L, K = V.K, on = K.who(V.mode), b = (act: string, word: string, cls: string, about = ""): string => `<button type="button" class="${cls}" data-act="kgs:${act}"${about ? ` aria-label="${esc(`${t(word)}: ${about}`)}"` : ""}>${esc(t(word))}</button>`, list = V.mode === "gate" && on ? K.waiting(by) : [];
  return `<section class="kg-office" data-item="school_kiosk"><h2>${esc(t(V.mode === "gate" ? "kg_gate" : "kg_library"))}</h2><p class="kg-row">${on ? b("close", "kg_close", "secondary") : b("open", "kg_open", "primary")}</p>${V.mode !== "gate" || !on ? "" : `<h3>${esc(t("kg_waiting"))}</h3>${list.length ? `<ul class="kg-asks" data-order="fixed" data-why="time_size">${list.map((a) => { const who = a.kind === "collect" ? t("kg_comes", { person: L.name(a.person), learner: L.name(a.learner) }) : a.kind === "late" ? t("kg_came_late", { learner: L.name(a.learner) }) : t("kg_someone");
    return `<li><strong dir="auto">${esc(who)}</strong>${a.kind === "collect" ? `<span>${esc(t(a.may ? "kg_may" : "kg_may_not"))}</span>` : ""}<p class="kg-row">${a.may && a.kind !== "help" ? b(`yes:${a.id}`, a.kind === "late" ? "kg_mark_late" : "kg_let_go", "primary", who) : ""}${b(`no:${a.id}`, "kg_call", "secondary", who)}</p></li>`; }).join("")}</ul><p class="note">${esc(t("kg_look"))}</p>` : `<p class="sub">${esc(t("kg_nobody"))}</p>`}`}</section>`;
}
export function kgOfficeAct(a: string, V: SchoolKioskView, by: string): boolean {
  const [x, what = "", id = ""] = a.split(":"); if (x !== "kgs") return false;
  if (what === "open") V.K.open(by, V.mode); else if (what === "close") V.K.close(by, V.mode); else if (what === "yes" || what === "no") V.K.answer(by, id, what === "yes"); return true;
}
