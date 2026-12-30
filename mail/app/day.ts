/** One short page for today: who needs an answer, what was promised, what is due, and what can wait. Also the line above an open email that names a promise in it. */
import type { Answer, Ask, Box, Conv } from "./door.js"; import type { Word } from "./words.js"; import type { Today } from "../src/mailbox.js"; import type { Promised } from "../src/promise.js";
import { esc } from "./app.js"; import { DAY } from "../src/when.js"; import { dateBox, dawn, dayOf, dayText, fromBoxes, longDay, timeText, type Say } from "./dates.js";
type Vow = Promised & { subject: string };
export interface DayHost { t: Say; i(name: string): string; ask: Ask; trouble(a: Answer): void; toast(text: string, undo?: (() => void) | null): void; pop(html: string | null, from?: HTMLElement | null): void; mail(family: string, box: string): void; event(id: string, box: string): void; task(id: string, box: string): void; place(place: string, box: string): void; shut(): void; reading(): void }
/** When something is due, in as few words as people need. */
const dueOf = (due: number | null, t: Say): string => { if (due === null) return ""; const d = dayOf(due), now = dayOf(Date.now()); return d === now ? t("ca_today") : d === now + DAY ? t("tk_tomorrow") : dayText(d); };
export const HOURS = [6, 7, 8, 9, 10];

export class Day {
  private v: Today | null = null; private bad: Answer | null = null; private n = 0; private near = new Map<string, Vow[] | null>(); private aim: Vow | null = null; private root: HTMLElement | null = null; private box: Box | null = null; private boxes: Box[] = [];
  constructor(private h: DayHost) {}
  show(root: HTMLElement, boxes: Box[], box: Box): void {
    this.root = root; this.boxes = boxes; this.box = box; root.onclick = (e) => this.click(e); root.onchange = (e) => { const x = e.target as HTMLSelectElement; e.stopPropagation(); if (x.dataset["pick"] === "wg_box") { this.box = boxes.find((b) => b.id === x.value)!; this.v = null; void this.load(); } if (x.dataset["pick"] === "dy_vows") void this.does("promises.look", { on: (e.target as HTMLInputElement).checked }); if (x.dataset["pick"] === "dy_at") void this.does("today.at", x.value ? { at: Number(x.value) * 60 } : {}, this.h.t(x.value ? "dy_at_on" : "dy_at_off", { t: x.selectedOptions[0]?.textContent?.trim() ?? "" })); };
    this.v = null; this.draw(); void this.load();
  }
  stop(): void { if (this.root) { this.root.onclick = this.root.onchange = null; this.root.innerHTML = ""; } this.root = null; }
  async load(): Promise<void> { const n = ++this.n, a = await this.h.ask("today", { box: this.box!.id }); if (n !== this.n || !this.root) return; this.bad = a.error ? a : null; if (!a.error) this.v = a.v as Today; this.draw(); }
  private async does(name: string, a: Record<string, unknown>, say = "", undo: (() => void) | null = null, box = this.box?.id): Promise<void> { const r = await this.h.ask(name, { box, ...a }); if (r.error) { this.h.trouble(r); return; } if (say) this.h.toast(say, undo); this.near.clear(); if (this.root) void this.load(); this.h.reading(); }

  // ---- the page ------------------------------------------------------------------------------------------------------------------------
  private part(title: Word, rows: string[], n = 0): string { return rows.length ? `<section class="dpart"><h3>${this.h.t(title)}${n > rows.length ? ` <span class="chip soft">${n}</span>` : ""}</h3><ul class="chores" data-order="fixed" data-why="time_size">${rows.join("")}</ul></section>` : ""; }
  private go(act: string, v: string, icon: string, title: string, sub: string, late = false): string { return `<li><span class="dico">${this.h.i(icon)}</span><button type="button" class="goto" data-act="${act}" data-v="${esc(v)}"><b>${title}</b>${sub ? `<small class="cut${late ? " late" : ""}">${sub}</small>` : ""}</button></li>`; }
  private vow(p: Vow): string { const t = this.h.t, due = dueOf(p.due, t), who = t(p.mine ? "vw_to" : "vw_by", { x: esc(p.name) }); return `<li><button type="button" class="tkb" data-act="kept" data-v="${esc(p.id)}" aria-label="${esc(t("vw_did", { x: p.words }))}"><i></i></button><button type="button" class="goto" data-act="mail" data-v="${esc(p.family)}"><b>${esc(p.words)}</b><small class="cut">${who}</small>${due ? `<span class="marks2"><span class="chip ${p.late ? "late" : "soft"}">${this.h.i("clock")}${p.late ? `${t("tk_late")}, ` : ""}${due}</span></span>` : ""}</button><button type="button" class="ib" data-act="vow_more" data-v="${esc(p.id)}" aria-label="${t("vw_more")}: ${esc(p.words)}">${this.h.i("more")}</button></li>`; }
  private body(): string {
    const v = this.v, t = this.h.t; if (this.bad) return `<p class="hint" role="alert">${t("dy_bad")} <button type="button" class="txt" data-act="again">${t("again")}</button></p>`; if (!v) return `<p class="hint" role="status">${t("loading")}</p>`;
    const since = (at: number): string => t("ln_waits_since", { x: dayOf(at) === dayOf(Date.now()) ? timeText(at) : dayText(dayOf(at)) }), all = [
      this.part("dy_mine", v.promises.filter((p) => p.mine).map((p) => this.vow(p))), this.part("dy_waiting", v.waiting.rows.map((r) => this.go("mail", r.id, "reply", esc(r.from.name || r.from.address), `${esc(r.subject)}, ${since(r.at)}`)), v.waiting.count),
      this.part("dy_events", v.events.map((e) => this.go("event", e.id, "calendar", esc(e.title || t("ca_untitled")), e.day ? t("ca_all") : `${timeText(e.start)} – ${timeText(e.end)}${e.place ? `, ${esc(e.place)}` : ""}`))),
      this.part("dy_tasks", v.tasks.map((x) => `<li><button type="button" class="tkb" data-act="task_done" data-v="${esc(x.id)}" aria-label="${esc(t("tk_do", { x: x.title }))}"><i></i></button><button type="button" class="goto" data-act="task" data-v="${esc(x.id)}"><b>${esc(x.title)}</b>${x.late || x.zone ? `<span class="marks2"><span class="chip ${x.late ? "late" : "soft"}">${this.h.i("clock")}${x.late ? `${t("tk_late")}, ` : ""}${x.late && !x.zone ? dayText(x.due) : timeText(dawn(Math.floor(x.due / DAY) * DAY) + x.due % DAY)}</span></span>` : ""}</button></li>`)),
      this.part("dy_theirs", v.promises.filter((p) => !p.mine).map((p) => this.vow(p))), this.part("dy_quiet", v.quiet.map((r) => this.go("mail", r.id, "clock", esc(r.subject || t("ln_no_subject")), t("wt_late", { x: dayText(dayOf(r.at)) }), true))),
      this.part("dy_later", v.later.map((l) => this.go("later", l.id, "send", esc(l.subject || t("ln_no_subject")), `${esc(l.to.join(", "))}, ${timeText(l.due)}`)))].filter(Boolean);
    return `${all.length ? all.join("") : `<div class="none dfree">${this.h.i("check")}<p>${t("dy_free")}</p></div>`}${v.calm ? `<button type="button" class="go wmore" data-act="offers">${this.h.i("label")}<span>${t(v.calm === 1 ? "dy_calm_one" : "dy_calm", { n: v.calm })}</span></button>` : ""}
<label class="choice dat"><span>${t("dy_at")}</span><select data-pick="dy_at" data-order="fixed" data-why="time_size"><option value="">${t("dy_never")}</option>${HOURS.map((h) => `<option value="${h}" ${v.at === h * 60 ? "selected" : ""}>${timeText(new Date(2026, 0, 1, h).getTime())}</option>`).join("")}</select></label><label class="tick dat"><input type="checkbox" data-pick="dy_vows" ${v.vows ? "checked" : ""}><span>${t("dy_vows")}</span></label>`;
  }
  private draw(): void {
    const root = this.root, t = this.h.t; if (!root) return; const old = root.querySelector(".wbody")?.scrollTop ?? 0, b = this.box!;
    root.innerHTML = `<section class="chore dday" aria-label="${t("ca_today")}"><header class="whead"><h2>${t("ca_today")}</h2>${this.boxes.length > 1 ? `<label class="choice inline"><span class="off">${t("tl_box")}</span><select data-pick="wg_box">${this.boxes.map((x) => `<option value="${x.id}" ${x.id === b.id ? "selected" : ""}>${esc(x.shared ? x.name : t("mine"))}</option>`).join("")}</select></label>` : ""}<button type="button" class="ib" data-act="shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><div class="wbody"><p class="hint ddate">${longDay(dayOf(Date.now()))}</p>${this.body()}</div></section>`;
    root.querySelector(".wbody")!.scrollTop = old;
  }
  private click(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!el || !this.root?.contains(el)) return; e.stopPropagation(); const v = el.dataset["v"] ?? "", b = this.box!.id, p = this.v?.promises.find((x) => x.id === v);
    switch (el.dataset["act"]) {
      case "shut": this.h.shut(); return; case "again": this.bad = null; this.draw(); void this.load(); return; case "mail": this.h.mail(v, b); return; case "event": this.h.event(v, b); return; case "task": this.h.task(v, b); return; case "later": this.h.place("scheduled", b); return; case "offers": this.h.place("t:offers", b); return;
      case "task_done": { el.classList.add("on"); const x = this.v?.tasks.find((y) => y.id === v); void this.does("todo.done", { id: v, on: true }, this.h.t("tk_did", { x: esc(x?.title ?? "") }), () => void this.does("todo.done", { id: v, on: false }, "", null, b), b); return; }
      case "kept": if (p) { el.classList.add("on"); this.say(p, "kept", b); } return; case "vow_more": if (p) this.menu(p, b, el); return;
    }
  }

  // ---- one promise ---------------------------------------------------------------------------------------------------------------------
  private at = "";
  private say(p: Vow, state: "kept" | "dropped", box: string): void { void this.does("promises.say", { id: p.id, state }, this.h.t(state === "kept" ? "vw_kept" : "vw_none_ok"), () => void this.does("promises.say", { id: p.id, state: "open" }, "", null, box), box); }
  private menu(p: Vow, box: string, from: HTMLElement | null): void {
    const t = this.h.t, b = (v: string, icon: string, w: Word): string => `<button role="menuitem" data-act="vow_do" data-v="${v}">${this.h.i(icon)}<span>${t(w)}</span></button>`; this.aim = p; this.at = box;
    this.h.pop(`<div class="menu" role="menu" aria-label="${t("vw_menu")}" data-order="fixed" data-why="most_used"><h2>${esc(p.words)}</h2>${b("kept", "check", "vw_done")}${b("1", "calendar", "vw_tomorrow")}${b("7", "calendar", "vw_week")}${b("dropped", "close", "vw_none")}<label class="choice"><span>${t("vw_day")}</span><input type="date" class="lf-in" data-vow="day" min="${dateBox(dayOf(Date.now()))}" value="${p.due ? dateBox(dayOf(p.due)) : ""}"></label></div>`, from);
  }
  /** What was pressed in that menu, or the day chosen in it. */
  chose(v: string): void {
    const p = this.aim; if (!p) return; this.h.pop(null); if (v === "kept" || v === "dropped") { this.say(p, v, this.at); return; } const day = /^\d{1,2}$/.test(v) ? dayOf(Date.now()) + Number(v) * DAY : fromBoxes(v); if (day === null) return;
    void this.does("promises.move", { id: p.id, day }, this.h.t("vw_moved", { x: dueOf(dawn(day), this.h.t) }), p.due === null ? null : () => void this.does("promises.move", { id: p.id, day: dayOf(p.due!) }, "", null, this.at), this.at);
  }
  /** The promises in an open conversation. Asked once, then kept until something changes. */
  above(c: Conv, box: string, thread: number): string {
    const k = `${c.id}:${c.msgs.length}`, l = this.near.get(k), t = this.h.t; if (l === undefined) { this.near.set(k, null); if (thread) void this.h.ask("promises", { box, thread }).then((a) => { if (a.error) return; const rows = (a.v as { rows: Vow[] }).rows; this.near.set(k, rows); if (rows.length) this.h.reading(); }); return ""; }
    return (l ?? []).slice(0, 3).map((p) => { const due = dueOf(p.due, t); return `<p class="note vow ${p.late ? "bad" : ""}">${this.h.i(p.late ? "warning" : "check")}<span>${t(p.mine ? "vw_you" : "vw_they", { x: esc(p.name) })} “${esc(p.words)}”${due ? ` <b>${p.late ? `${t("tk_late")}, ` : ""}${due}</b>` : ""}</span><button type="button" class="btn" data-act="vow_kept" data-v="${esc(p.id)}">${t("vw_done")}</button><button type="button" class="ib" data-act="vow_menu" data-v="${esc(p.id)}" aria-label="${t("vw_more")}">${this.h.i("more")}</button></p>`; }).join("");
  }
  press(act: string, v: string, box: string, el: HTMLElement): void { const p = [...this.near.values()].flatMap((l) => l ?? []).find((x) => x.id === v); if (p) { if (act === "vow_kept") this.say(p, "kept", box); else this.menu(p, box, el); } }
}
