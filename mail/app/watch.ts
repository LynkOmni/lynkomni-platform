/** How long people wait for their answer in a shared mailbox, who is on duty now, and the hours behind it. The time only runs while the mailbox is open. */
import type { Answer, Ask, Box, Conv } from "./door.js"; import type { Word } from "./words.js"; import type { Clock, Kept, Shift, Waiter } from "../src/rota.js";
import { esc } from "./app.js"; import { openBetween } from "../src/rota.js"; import { DAY, dateBox, dayNames, dayOf, dayText, fromBoxes, myZone, timeText, weekStart, type Say } from "./dates.js";
export interface WatchHost { t: Say; i(name: string): string; ask: Ask; trouble(a: Answer): void; toast(text: string): void; mail(family: string, box: string): void; shut(): void; reading(): void }
interface Set { clock: Clock; duty: string[]; next: number | null; zone: string; now: number; may: boolean; people: { id: string; name: string }[]; off?: { person: string; first: number; last: number }[] }
interface List { count: number; late: number; rows: (Waiter & { subject: string; from: { name: string; address: string }; given: { person: string } | null })[]; kept: Kept }
const WITHIN = [30, 60, 120, 240, 480, 960, 1440, 2400], two = (n: number): string => String(n).padStart(2, "0"), box = (m: number): string => m === 1440 ? "00:00" : `${two(Math.floor(m / 60))}:${two(m % 60)}`, mins = (s: string): number | null => { const m = /^(\d\d):(\d\d)/.exec(s); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
/** So many minutes, in as few words as people need. */
export const spanText = (m: number, t: Say): string => { const n = Math.max(0, Math.round(m)), h = Math.floor(n / 60), r = n % 60; return h && r && h < 10 ? t("wa_hm", { h, m: r }) : h ? t("wa_h", { h }) : t("wa_m", { m: n }); };
export const leftText = (left: number, t: Say): string => t(left > 0 ? "wa_left" : "wa_late", { x: spanText(Math.max(1, Math.abs(left)), t) });

export class Watch {
  private root: HTMLElement | null = null; private boxes: Box[] = []; private box: Box | null = null; private s: Set | null = null; private l: List | null = null; private bad = ""; private n = 0;
  /** The hours while they are being changed. */ private f: Clock | null = null; private aim = -1; private shift: Shift | null = null; private wrong = "";
  private off = new Set<string>(); private near = new Map<string, Waiter | null>();
  constructor(private h: WatchHost) {}
  show(root: HTMLElement, boxes: Box[], box: Box): void { this.root = root; this.boxes = boxes.filter((b) => b.shared); if (!this.boxes.length) this.boxes = boxes; this.box = this.boxes.find((b) => b.id === box.id) ?? this.boxes[0]!; this.s = this.l = this.f = null; root.onclick = (e) => this.click(e); root.onchange = (e) => this.change(e); this.draw(); void this.load(); }
  stop(): void { if (this.root) { this.root.onclick = this.root.onchange = null; this.root.innerHTML = ""; } this.root = this.f = this.shift = null; }
  async load(): Promise<void> {
    const n = ++this.n, b = this.box!.id, [s, l] = await Promise.all([this.h.ask("clock", { box: b }), this.h.ask("clock.waiting", { box: b })]); if (n !== this.n || !this.root) return; const e = s.error ?? l.error; this.bad = e ?? ""; if (!e) { this.s = s.v as Set; this.l = l.v as List; } if (!this.f) this.draw();
  }
  private name(id: string): string { return esc(this.s?.people.find((p) => p.id === id)?.name ?? ""); }
  private when(at: number): string { const d = dayOf(at), now = dayOf(Date.now()), time = timeText(at); return d === now ? time : `${d === now + DAY ? this.h.t("tk_tomorrow") : dayText(d)}, ${time}`; }

  // ---- who waits -----------------------------------------------------------------------------------------------------------------------
  private duty(): string {
    const s = this.s!, t = this.h.t; if (!s.clock.shifts.length) return ""; const who = s.duty.map((p) => this.name(p)).filter(Boolean).join(", "), wall = dayOf(s.now), off = (s.off ?? []).filter((o) => o.first <= wall && o.last >= wall).map((o) => this.name(o.person)).filter(Boolean).join(", ");
    return `<p class="onduty">${this.h.i("people")}<span>${who ? t("wa_duty", { x: `<b>${who}</b>` }) : t(s.next ? "wa_duty_next" : "wa_duty_none", { t: s.next ? this.when(s.next) : "" })}${off ? `<br><small>${t("wa_away", { x: off })}</small>` : ""}</span></p>`;
  }
  private body(): string {
    const t = this.h.t, s = this.s, l = this.l; if (this.bad) return `<p class="hint" role="alert">${this.bad === "not_in_plan" ? t("x_not_in_plan") : `${t("dy_bad")} <button type="button" class="txt" data-act="again">${t("again")}</button>`}</p>`; if (!s || !l) return `<p class="hint" role="status">${t("loading")}</p>`;
    if (!s.clock.on) return `${this.duty()}<div class="none dfree">${this.h.i("clock")}<p>${t("wa_off")}</p>${s.may ? `<button type="button" class="btn main" data-act="hours">${t("wa_set")}</button>` : `<p class="hint">${t("wa_ask")}</p>`}</div>`;
    const open = openBetween(s.clock, s.now, s.now + 60_000, s.zone) > 0, k = l.kept;
    return `${this.duty()}${open ? "" : `<p class="hint">${t("wa_shut")}</p>`}${l.rows.length ? `<section class="dpart"><h3>${t("wa_waiting")} <span class="chip soft">${l.count}</span></h3><ul class="chores" data-order="fixed" data-why="time_size">${l.rows.map((r) => `<li><button type="button" class="goto" data-act="mail" data-v="${esc(r.family)}"><b>${esc(r.from.name || r.from.address)}</b><small class="cut">${esc(r.subject || t("ln_no_subject"))}</small><span class="marks2"><span class="chip ${r.left <= 0 ? "late" : r.left * 4 <= s.clock.within ? "soon" : "soft"}">${this.h.i("clock")}${leftText(r.left, t)}</span>${r.given ? `<span class="chip soft">${this.h.i("user")}${this.name(r.given.person)}</span>` : ""}</span></button></li>`).join("")}</ul></section>` : `<div class="none dfree">${this.h.i("check")}<p>${t("wa_none")}</p></div>`}
${k.answered ? `<section class="dpart"><h3>${t("wa_kept")}</h3><dl class="trio" data-order="fixed" data-why="steps"><div><dt>${t("wa_answered")}</dt><dd>${k.answered}</dd></div><div><dt>${t("wa_in_time")}</dt><dd>${Math.floor((k.answered - k.late) * 100 / k.answered)} %</dd></div><div><dt>${t("wa_usual")}</dt><dd>${spanText(k.usual, t)}</dd></div></dl></section>` : ""}${s.may ? `<button type="button" class="go wmore" data-act="hours">${this.h.i("settings")}<span>${t("wa_hours")}</span></button>` : ""}`;
  }

  // ---- the hours -----------------------------------------------------------------------------------------------------------------------
  private days(): number[] { const a = weekStart(); return Array.from({ length: 7 }, (_x, i) => (a + i) % 7); }
  private time(name: string, m: number, label: string): string { return `<input type="time" class="lf-in" data-t="${name}" value="${box(m)}" aria-label="${esc(label)}">`; }
  private shiftForm(): string {
    const t = this.h.t, s = this.shift!, long = dayNames("long"), short = dayNames("short");
    return `<div class="oneshift"><label class="choice"><span>${t("wa_who")}</span><select data-pick="who"><option value="" data-place="first">${t("wa_choose")}</option>${[...this.s!.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => `<option value="${esc(p.id)}" ${p.id === s.person ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label><div class="wkd" role="group" aria-label="${t("wa_days")}" data-order="fixed" data-why="steps">${this.days().map((d) => `<button type="button" data-act="day" data-v="${d}" aria-pressed="${s.days.includes(d)}" aria-label="${long[d]}">${short[d]}</button>`).join("")}</div><div class="hrs">${this.time("s_from", s.from, t("wa_from"))}<span>${t("wa_to")}</span>${this.time("s_to", s.to, t("wa_until"))}</div>${s.to < s.from ? `<p class="hint">${t("wa_night")}</p>` : ""}<div class="wadd"><button type="button" class="btn" data-act="s_no">${t("cancel")}</button><button type="button" class="btn main" data-act="s_ok">${t(this.aim < 0 ? "wa_add" : "wa_change")}</button></div></div>`;
  }
  private form(): string {
    const t = this.h.t, f = this.f!, long = dayNames("long"), z = this.zone();
    return `<label class="tick"><input type="checkbox" data-pick="on" ${f.on ? "checked" : ""}><span>${t("wa_on")}</span></label>
<label class="choice"><span>${t("wa_within")}</span><select data-pick="within" data-order="fixed" data-why="time_size">${[...new Set([...WITHIN, f.within])].sort((a, b) => a - b).map((m) => `<option value="${m}" ${m === f.within ? "selected" : ""}>${spanText(m, t)}</option>`).join("")}</select></label><p class="hint">${t("wa_within_say")}</p>
<h3>${t("wa_open")}</h3><ul class="week" data-order="fixed" data-why="steps">${this.days().map((d) => { const w = f.week[d]; return `<li><label class="tick"><input type="checkbox" data-pick="d${d}" ${w ? "checked" : ""}><span>${long[d]}</span></label>${w ? `<div class="hrs">${this.time(`f${d}`, w.from, `${long[d]}, ${t("wa_from")}`)}<span>${t("wa_to")}</span>${this.time(`u${d}`, w.to, `${long[d]}, ${t("wa_until")}`)}</div>` : `<span class="shutday">${t("wa_closed")}</span>`}</li>`; }).join("")}</ul><p class="hint">${t("wa_zone", { z: esc(z.split("/").pop()!.replace(/_/g, " ")) })}</p>
<h3>${t("wa_days_off")}</h3>${f.shut.length ? `<ul class="shuts" data-order="fixed" data-why="time_size">${f.shut.map((d) => `<li><span>${dayText(d, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</span><button type="button" class="ib" data-act="unshut" data-v="${d}" aria-label="${esc(t("wa_unshut", { x: dayText(d) }))}">${this.h.i("close")}</button></li>`).join("")}</ul>` : ""}<label class="choice"><span>${t("wa_day_off")}</span><input type="date" class="lf-in" data-pick="shut" min="${dateBox(dayOf(Date.now()))}"></label>
<h3>${t("wa_shifts")}</h3><p class="hint">${t("wa_shifts_say")}</p>${f.shifts.length ? `<ul class="shuts" data-order="fixed" data-why="most_used">${f.shifts.map((s, i) => `<li><button type="button" class="goto" data-act="s_edit" data-v="${i}"><b>${this.name(s.person)}</b><small>${this.shiftText(s)}</small></button><button type="button" class="ib" data-act="s_drop" data-v="${i}" aria-label="${esc(t("wa_drop", { x: this.s!.people.find((p) => p.id === s.person)?.name ?? "" }))}">${this.h.i("close")}</button></li>`).join("")}</ul>` : ""}${this.shift ? this.shiftForm() : `<button type="button" class="btn" data-act="s_new">${this.h.i("plus")}<span>${t("wa_new")}</span></button>`}
<label class="tick ${f.shifts.length ? "" : "dim"}"><input type="checkbox" data-pick="turns" ${f.turns ? "checked" : ""} ${f.shifts.length ? "" : "disabled"}><span>${t("wa_turns")}${f.shifts.length ? "" : `<small>${t("wa_turns_first")}</small>`}</span></label>`;
  }
  private shiftText(s: Shift): string { const t = this.h.t, short = dayNames("short"); return `${s.days.length === 7 ? t("wa_every") : this.days().filter((d) => s.days.includes(d)).map((d) => short[d]).join(", ")}, ${s.from === 0 && s.to === 1440 ? t("wa_all_day") : `${this.clockText(s.from)} – ${this.clockText(s.to)}`}`; }
  private clockText(m: number): string { return timeText(new Date(2026, 0, 1, Math.floor(m / 60) % 24, m % 60).getTime()); }
  /** The clock the hours are meant on: the mailbox's own once it has one, before that the one of whoever sets it up. */
  private zone(): string { const s = this.s!; return s.clock.on || s.zone !== "UTC" ? s.zone : myZone(); }
  private draw(): void {
    const root = this.root, t = this.h.t; if (!root) return; const old = root.querySelector(".wbody")?.scrollTop ?? 0, b = this.box!, f = this.f, had = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement.dataset : null, key = had ? ["t", "pick", "act"].flatMap((k) => had[k] ? [`[data-${k}="${CSS.escape(had[k]!)}"]${k === "act" && had["v"] ? `[data-v="${CSS.escape(had["v"])}"]` : ""}`] : [])[0] : "";
    root.innerHTML = `<section class="chore dday watch" aria-label="${t(f ? "wa_hours" : "wa_title")}"><header class="whead">${f ? `<button type="button" class="ib flip" data-act="back" aria-label="${t("back")}">${this.h.i("arrow-left")}</button>` : ""}<h2>${t(f ? "wa_hours" : "wa_title")}</h2>${!f && this.boxes.length > 1 ? `<label class="choice inline"><span class="off">${t("tl_box")}</span><select data-pick="wg_box">${this.boxes.map((x) => `<option value="${x.id}" ${x.id === b.id ? "selected" : ""}>${esc(x.shared ? x.name : t("mine"))}</option>`).join("")}</select></label>` : ""}<button type="button" class="ib" data-act="shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><div class="wbody">${f ? this.form() : `${this.boxes.length > 1 ? "" : `<p class="hint ddate">${esc(b.shared ? b.name : t("mine"))}</p>`}${this.body()}`}</div>${f ? `<footer class="wfoot">${this.wrong ? `<p class="hint bad" role="alert">${esc(this.wrong)}</p>` : ""}<div class="wadd"><button type="button" class="btn" data-act="back">${t("cancel")}</button><button type="button" class="btn main" data-act="save">${t("sx_save")}</button></div></footer>` : ""}</section>`;
    root.querySelector(".wbody")!.scrollTop = old; if (key) root.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
  }
  private change(e: Event): void {
    const x = e.target as HTMLInputElement, f = this.f, pick = x.dataset["pick"], time = x.dataset["t"]; e.stopPropagation(); if (pick === "wg_box") { this.box = this.boxes.find((b) => b.id === x.value)!; this.s = this.l = null; this.draw(); void this.load(); return; } if (!f) return; this.wrong = "";
    if (time) { const m = mins(x.value); if (m !== null) { const end = (n: number): number => n === 0 ? 1440 : n; if (time === "s_from") this.shift!.from = m; else if (time === "s_to") this.shift!.to = end(m); else { const w = f.week[Number(time.slice(1))]!; if (time[0] === "f") w.from = m; else w.to = end(m); } } }
    else if (pick === "on") f.on = x.checked; else if (pick === "turns") f.turns = x.checked; else if (pick === "within") f.within = Number(x.value); else if (pick === "who") this.shift!.person = x.value; else if (pick === "shut") { const d = fromBoxes(x.value); if (d !== null) f.shut = [...new Set([...f.shut, d])].sort((a, b) => a - b); } else if (pick && /^d\d$/.test(pick)) { const d = Number(pick[1]), like = f.week.find(Boolean); f.week[d] = x.checked ? { from: like?.from ?? 480, to: like?.to ?? 1020 } : null; }
    this.draw();
  }
  private click(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!el || !this.root?.contains(el)) return; e.stopPropagation(); const v = el.dataset["v"] ?? "", f = this.f, n = Number(v);
    switch (el.dataset["act"]) {
      case "shut": this.h.shut(); return; case "again": this.bad = ""; this.draw(); void this.load(); return; case "mail": this.h.mail(v, this.box!.id); return;
      case "hours": this.f = JSON.parse(JSON.stringify(this.s!.clock)) as Clock; if (!this.f.on) this.f.on = true; this.wrong = ""; this.shift = null; this.draw(); this.root.querySelector(".wbody")!.scrollTop = 0; this.root.querySelector<HTMLElement>("[data-act=back]")!.focus({ preventScroll: true }); return;
      case "back": this.f = this.shift = null; this.draw(); this.root.querySelector(".wbody")!.scrollTop = 0; this.root.querySelector<HTMLElement>("[data-act=hours]")?.focus({ preventScroll: true }); return; case "save": void this.save(el as HTMLButtonElement); return;
      case "unshut": f!.shut = f!.shut.filter((d) => d !== n); break; case "s_new": { const like = f!.week.find(Boolean); this.aim = -1; this.shift = { person: "", days: f!.week.flatMap((w, d) => w ? [d] : []), from: like?.from ?? 480, to: like?.to ?? 1020 }; break; }
      case "s_edit": this.aim = n; this.shift = { ...f!.shifts[n]!, days: [...f!.shifts[n]!.days] }; break; case "s_drop": f!.shifts.splice(n, 1); this.shift = null; if (!f!.shifts.length) f!.turns = false; break; case "s_no": this.shift = null; break;
      case "day": { const s = this.shift!; s.days = s.days.includes(n) ? s.days.filter((d) => d !== n) : [...s.days, n]; break; }
      case "s_ok": { const s = this.shift!, w = !s.person ? "x_person_missing" : !s.days.length ? "x_day_missing" : s.from === s.to ? "x_time_wrong" : ""; this.wrong = w ? this.h.t(w as Word) : ""; if (w) break; if (this.aim < 0) f!.shifts.push(s); else f!.shifts[this.aim] = s; this.shift = null; break; }
      default: return;
    }
    this.draw(); if (el.dataset["act"] === "s_new" || el.dataset["act"] === "s_edit") this.root.querySelector<HTMLElement>("[data-pick=who]")?.focus();
  }
  private async save(b: HTMLButtonElement): Promise<void> {
    const f = this.f!, t = this.h.t, late = f.week.findIndex((w) => w && w.from >= w.to); this.wrong = this.shift ? t("wa_first_shift") : late >= 0 ? t("wa_before", { x: dayNames("long")[late]! }) : f.on && !f.week.some(Boolean) ? t("x_never_open") : ""; if (this.wrong) { this.draw(); return; }
    b.disabled = true; const a = await this.h.ask("clock.save", { box: this.box!.id, clock: f, zone: this.zone() }); if (a.error) { b.disabled = false; this.h.trouble(a); return; } this.off.clear(); this.near.clear(); this.f = null; this.h.toast(t(f.on ? "wa_saved" : "wa_saved_off")); this.draw(); void this.load(); this.h.reading();
  }

  // ---- above an open email -------------------------------------------------------------------------------------------------------------
  above(c: Conv, box: string, thread: number): string {
    const k = `${c.id}:${c.msgs.length}:${c.place}`, w = this.near.get(k), t = this.h.t; if (this.off.has(box) || !thread) return "";
    if (w === undefined) { this.near.set(k, null); void this.h.ask("clock.waiting", { box, thread }).then((a) => { if (a.error) { this.off.add(box); return; } const v = a.v as { on: boolean; one: Waiter | null }; if (!v.on) this.off.add(box); this.near.set(k, v.one); if (v.one) this.h.reading(); }); return ""; }
    return w ? `<p class="note vow waitline ${w.left <= 0 ? "bad" : ""}">${this.h.i(w.left <= 0 ? "warning" : "clock")}<span>${t("wa_above")} <b>${leftText(w.left, t)}</b></span></p>` : "";
  }
}
