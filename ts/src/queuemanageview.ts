/** For the owner and managers of LynkQueue (EVERY OPTION, piece 3): a message to everybody who waits, all places at one look and acting from afar,
 *  what each screen in the hall shows, and reports by section, counter, hour or day with print, PDF, Word, Excel, CSV and email. The rules are
 *  core/queue_rules.py and ts/src/queuerules.ts; the cloud is people/queue.py. A report counts tickets, never people or staff members. Part of the
 *  later part of the page (ts/src/later.ts). */
import { emailFieldHtml } from "./emailfield.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, screenDoc } from "./outputs.js";
import type { OutputKind } from "./outputs.js";
import { QueueDesk, quCName, quNoticeText, quSecName } from "./queuedesk.js";
import type { QuLook, QuPlan } from "./queuedesk.js";
import { QUR, quNoticeWrong, quReport, quTyped } from "./queuerules.js";
import type { QuBy, QuNoticeKind, QuPast, QuScreen, QuSpan } from "./queuerules.js";
import { SEND_FILES, SendOut } from "./sendout.js";
import { esc } from "./shell.js";

type QmTier = "free" | "plus" | "pro" | "max";
const QM_DAY = 86_400_000, qmTwo = (h: number): string => `${String(h).padStart(2, "0")}:00`;
export interface QmHost { look: () => QuLook; locale: () => string; plans: Record<QmTier, QuPlan>; chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string; redraw: () => void }
export class QueueManagePage {
  private n = { kind: "late" as QuNoticeKind, minutes: "15", text: "", for: "60", sections: [] as string[], bad: [] as string[] };
  private by: QuBy = "section"; private span: QuSpan = "today"; private openPlace = ""; private to: Record<string, string> = {};
  private asked: Record<string, "queued" | "sent" | "confirmed" | "failed"> = {};
  private sends = new SendOut(); private sending = false; private mail = ""; private file = "pdf"; private why = "";
  /** SANDBOX: two more places of the business, labelled Sample; in the real app each place's own device answers. */
  private places: { name: string; desk: QueueDesk }[] = [];
  private old: QuPast[] = [];
  constructor(private d: QueueDesk, private h: QmHost) { d.extManage = { act: (w, v) => this.act(w, v), input: (k, v) => this.input(k, v) }; }
  private others(): { name: string; desk: QueueDesk }[] {
    if (!this.places.length) this.places = ["ppl_qm_x_north", "ppl_qm_x_station"].map((name, i) => { const desk = new QueueDesk(() => undefined, this.h.plans); for (let k = 0; k <= i; k++) desk.issue(k ? "PAY" : "SRV", false, "reception"); desk.callNext(desk.counters[0]!.id); for (const x of desk.tickets) x.at -= (i ? 12 : 4) * 60_000; return { name, desk }; });
    return this.d.setup === "many_places" ? this.places : [];
  }
  private act(w: string, v: string): void {
    const may = this.h.look().mayManage, d = this.d, [a = "", b = "", c = ""] = v.split("~");
    if (w === "place") { this.openPlace = this.openPlace === v ? "" : v; return; } if (w === "by") { this.by = v as QuBy; return; } if (w === "span") { this.span = v as QuSpan; return; }
    if (w === "out") { const doc = screenDoc("qu:m:out", this.h.look().t("ppl_reports"), [this.h.look().t("of_out_made", { date: this.day(Date.now()) }), `${this.h.look().place} · ${this.h.look().t(`ppl_qm_span_${this.span}`)}`]); if (doc && (OUTPUT_KINDS as readonly string[]).includes(v)) deliverOutput(doc, v as OutputKind); return; }
    if (w === "mail") { this.sending = !this.sending; this.why = ""; return; }
    if (w === "send") { this.why = this.sends.ask({ page: "queue_reports", file: this.file, way: "email", to: this.mail, online: this.h.look().online }) ?? ""; if (!this.why) { const x = this.sends.items[0]!; this.sending = false; this.mail = ""; if (x.state === "sent") for (const [ms, st] of [[900, "accepted"], [2200, "confirmed"]] as const) setTimeout(() => { this.sends.cloudAnswer(x.id, st); this.h.redraw(); }, ms); } return; }
    if (!may) return;
    if (w === "kind") { this.n.kind = v as QuNoticeKind; this.n.bad = []; } else if (w === "nsec") this.n.sections = this.n.sections.includes(v) ? this.n.sections.filter((x) => x !== v) : [...this.n.sections, v]; else if (w === "nend") d.notice = null;
    else if (w === "nset") {
      const n = this.n, r = { kind: n.kind, ...(n.kind === "late" ? { minutes: quTyped(n.minutes) } : {}), ...(n.kind === "own" ? { text: n.text.trim() } : {}), for: quTyped(n.for) }; n.bad = quNoticeWrong(r); if (n.bad.length) return;
      const { for: long, ...keep } = r; d.notice = { ...keep, until: d.minuteAbs() + long, ...(n.sections.length ? { sections: n.sections } : {}) };
    } else if (w === "ssec" || w === "sset") {
      const x = d.devices.find((y) => y.id === a); if (!x) return; const s: QuScreen = { ...x.show };
      if (w === "ssec") { const l = s.sections ?? []; s.sections = l.includes(b) ? l.filter((y) => y !== b) : [...l, b]; } else if (b === "minutes" || b === "clock") s[b] = !s[b]; else if (b === "size") s.size = s.size === "large" ? "normal" : "large"; x.show = s;
    } else if (w === "cstate" || w === "move") {
      const p = this.others().find((x) => x.desk.placeId === a)?.desk ?? (a === d.placeId ? d : null); if (!p) return; const key = `${w}~${v}`, far = p !== d;
      const run = (): void => { const before = p.counter(b); if (w === "cstate") p.counterState(b, c as "open" | "paused" | "closed"); const ok = w === "cstate" ? before?.state === c : p.sendWaiting(b, this.to[b] ?? ""); this.asked[key] = ok ? "confirmed" : "failed"; };
      if (!far) { run(); return; } if (!this.h.look().online) { this.asked[key] = "failed"; return; }                       // another place is reached only through the internet; its own device does it or says no
      this.asked[key] = "sent"; setTimeout(() => { run(); this.h.redraw(); }, 900);
    }
  }
  private input(k: string, v: string): boolean {
    const [f = "", x = ""] = k.split("~"); if (f === "minutes" || f === "text" || f === "for") this.n[f] = f === "text" ? [...v].slice(0, QUR.notice_words).join("") : v; else if (f === "to") this.to[x] = v; else if (f === "mail") { this.mail = v; this.why = ""; } else if (f === "file") this.file = v;
    else if (f === "last") { const s = this.d.devices.find((y) => y.id === x); if (s) s.show = { ...s.show, last: Number(v) }; } else return false; return true;
  }
  private card(item: string, title: string, body: string): string { return `<div class="card ph-card" data-item="${item}" role="group" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}</div>`; }
  private off(L: QuLook): string { return L.mayManage ? "" : `disabled data-why="${esc(L.t("fd_ask_manager"))}"`; }
  private noticeCard(L: QuLook): string {
    const { t } = L, d = this.d, n = this.n, off = this.off(L), now = d.noticeFor(), num = (k: "minutes" | "for", label: string): string => `<label class="field" for="qm_${k}"><span>${esc(label)}</span><input id="qm_${k}" data-in="qu:m:${k}" inputmode="numeric" value="${esc(n[k])}" placeholder="${k === "for" ? "60" : "15"}" autocomplete="off" ${off}></label>${n.bad.includes(k) ? noticeHtml(t, { level: "error", text: label, how: t("ppl_qm_e_num", { a: QUR.notice_minutes[0], b: QUR.notice_minutes[1] }) }) : ""}`;
    if (now) return this.card("queue_message", t("ppl_qm_say"), `<p class="qu-say" role="status"><span ${now.kind === "own" ? `dir="auto" data-names="off"` : ""}>${esc(quNoticeText(now, t))}</span></p><p class="sub">${esc(t("ppl_qm_until", { time: L.clock(now.until * 60_000) }))}${now.sections?.length ? ` · ${esc(now.sections.map((x) => quSecName(d.sec(x), t)).join(", "))}` : ""}</p><button type="button" class="ghost inline" data-act="qu:m:nend" ${off}>${esc(t("ppl_qm_end"))}</button>`);
    return this.card("queue_message", t("ppl_qm_say"), `<div class="ph-choices small">${QUR.notice.map((x) => `<button type="button" class="ph-choice" data-act="qu:m:kind:${x}" aria-pressed="${x === n.kind}" ${off}><strong>${esc(t(`ppl_qm_kind_${x}`))}</strong></button>`).join("")}</div><div class="ql">
      ${n.kind === "late" ? num("minutes", t("ppl_qm_late_m")) : ""}${n.kind === "own" ? `<label class="field" for="qm_text"><span>${esc(t("ppl_qm_text"))}</span><input id="qm_text" data-in="qu:m:text" dir="auto" maxlength="${QUR.notice_words}" value="${esc(n.text)}" placeholder="${esc(t("ppl_qm_text_x"))}" autocomplete="off" ${off}></label>${n.bad.includes("text") ? noticeHtml(t, { level: "error", text: t("ppl_qm_text"), how: t("ppl_qm_e_text") }) : ""}` : `<p class="sub">${esc(t("ppl_qm_ready"))}</p>`}
      ${num("for", t("ppl_qm_for"))}<p class="plabel">${esc(t("ppl_qm_who"))}</p><div class="ph-row">${d.sections.map((s) => `<button type="button" class="ghost small" data-act="qu:m:nsec:${s.code}" aria-pressed="${n.sections.includes(s.code)}" ${off}>${esc(quSecName(s, t))}</button>`).join("")}</div>
      <button type="button" class="primary inline" data-act="qu:m:nset" ${off}>${esc(t("ppl_qm_show"))}</button></div>`);
  }
  private place(name: string, p: QueueDesk, L: QuLook, sample: boolean): string {
    const { t } = L, long = Math.max(0, ...p.sections.map((s) => p.longestWait(s.code))), on = this.openPlace === p.placeId, bad = p.tooLong(), off = this.off(L), st = (k: string): string => (this.asked[k] ? this.h.chip(this.asked[k]!) : "");
    const counters = p.counters.map((c) => `<li class="ph-detail"><p class="nm">${esc(quCName(c, t))} <span class="tag">${esc(t(`ppl_counter_${c.state}`))}</span></p><div class="ph-row">${(["open", "paused", "closed"] as const).filter((s) => s !== c.state).map((s) => { const v = `${p.placeId}~${c.id}~${s}`; return `<button type="button" class="ghost small" data-act="qu:m:cstate:${v}" ${off || (c.serving && s !== "open" ? `disabled data-why="${esc(t("ppl_qu_serving"))}"` : "")}>${esc(t(`ppl_qm_do_${s}`))}</button>`; }).join("")}</div>${(["open", "paused", "closed"] as const).map((s) => st(`cstate~${p.placeId}~${c.id}~${s}`)).join("")}</li>`).join("");
    const wait = p.waiting().slice(0, 8).map((x) => { const ways = p.sections.filter((s) => s.code !== x.section); this.to[x.id] ??= ways[0]?.code ?? ""; if (!ways.some((s) => s.code === this.to[x.id])) this.to[x.id] = ways[0]?.code ?? ""; const v = `${p.placeId}~${x.id}`;
      return `<li class="ph-detail"><p class="nm"><span dir="ltr">${esc(p.number(x))}</span> · ${esc(quSecName(p.sec(x.section), t))}</p>${ways.length ? `<div class="ph-row"><label class="field small" for="qm_to_${x.id}"><span>${esc(t("ppl_qm_to"))}</span><select id="qm_to_${x.id}" data-in="qu:m:to~${x.id}" ${off}>${ways.map((s) => `<option value="${s.code}" ${this.to[x.id] === s.code ? "selected" : ""}>${esc(quSecName(s, t))}</option>`).join("")}</select></label><button type="button" class="ghost small" data-act="qu:m:move:${v}" ${off}>${esc(t("ppl_qm_send"))}</button></div>` : ""}${st(`move~${v}`)}</li>`; }).join("");
    return `<li class="ph-detail"><p class="nm">${esc(name)} ${sample ? `<span class="tag">${esc(t("ppl_qm_sample"))}</span>` : ""}</p><p class="sub">${esc(t("ppl_waiting_n", { n: p.waiting().length }))} · ${esc(t("ppl_qu_longest", { m: long }))} · ${esc(t("ppl_qu_counters_open", { n: p.openCounters() }))}</p>${bad.map((x) => `<p class="notice" role="status">${esc(t("ppl_qu_suggest_open", { section: quSecName(p.sec(x.section), t), m: x.limit }))}</p>`).join("")}
      <div class="ph-row"><button type="button" class="ghost small" data-act="qu:m:place:${p.placeId}" aria-expanded="${on}">${esc(t("ppl_qm_act"))}</button></div>${on ? `<ul class="list">${counters}${wait}</ul>` : ""}</li>`;
  }
  live(): string {
    const L = this.h.look(), { t } = L, all = this.others();
    return this.noticeCard(L) + this.card("all_places", t("ppl_qm_places"), `<ul class="list">${this.place(L.place, this.d, L, false)}${all.map((x) => this.place(t(x.name), x.desk, L, true)).join("")}</ul><p class="sub">${esc(t(all.length ? "ppl_qm_places_h" : "ppl_qm_places_one"))}</p>`);
  }
  screens(): string {
    const L = this.h.look(), { t } = L, off = this.off(L), tog = (id: string, k: string, on: boolean, label: string): string => `<button type="button" class="ph-toggle" data-act="qu:m:sset:${id}~${k}" aria-pressed="${on}" ${off}><span>${esc(t(label))}</span><strong>${esc(t(on ? "ppl_on" : "ppl_off"))}</strong></button>`;
    return this.card("hall_screens", t("ppl_qm_screens"), this.d.screens().map((x, i) => { const s = x.show ?? {}; return `<div class="ql"><p class="nm">LynkDScreen ${i + 1}</p><p class="plabel">${esc(t("ppl_qm_s_sections"))}</p><div class="ph-row">${this.d.sections.map((y) => `<button type="button" class="ghost small" data-act="qu:m:ssec:${x.id}~${y.code}" aria-pressed="${s.sections?.includes(y.code) === true}" ${off}>${esc(quSecName(y, t))}</button>`).join("")}</div><p class="sub">${esc(t("ppl_qm_s_none"))}</p>
      <label class="field" for="qm_last_${x.id}"><span>${esc(t("ppl_qm_s_last"))}</span><select id="qm_last_${x.id}" data-in="qu:m:last~${x.id}" data-order="fixed" data-why="time_size" ${off}>${Array.from({ length: QUR.last_called[1] + 1 }, (_, n) => `<option value="${n}" ${n === (s.last ?? 0) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      ${tog(x.id, "minutes", s.minutes === true, "ppl_qm_s_minutes")}${tog(x.id, "clock", s.clock === true, "ppl_qm_s_clock")}${tog(x.id, "size", s.size === "large", "ppl_qm_s_large")}</div>`; }).join("") || `<p class="sub">${esc(t("ppl_qm_s_no"))}</p>`);
  }
  private day(ms: number): string { return new Intl.DateTimeFormat(this.h.locale(), { dateStyle: "medium" }).format(ms); }
  /** SANDBOX: tickets of the past 40 days, labelled Sample; today is this page's own. */
  private past(): QuPast[] {
    if (!this.old.length) for (let day = 1; day <= 40; day++) for (const [i, s] of this.d.sections.entries()) for (let k = 0; k < 18 - i * 6 + (day * 7 + i) % 5; k++) { const r = (day * 31 + k * 17 + i * 7) % 20, state = r === 0 ? "missed" : r === 1 ? "left" : r === 2 ? "not_served_today" : "served"; this.old.push({ section: s.code, counter: state === "left" || state === "not_served_today" ? null : this.d.counters[(k + i) % this.d.counters.length]!.id, hour: 8 + (k * 5 + day) % 9, day: -day, state, wait: state === "left" || state === "not_served_today" ? null : 120 + ((k * 137 + day * 53) % 1100) }); }
    return this.old;
  }
  rows(): QuPast[] {
    const start = new Date(this.d.nowMs()); start.setHours(0, 0, 0, 0); const own: QuPast[] = this.d.tickets.map((x) => ({ section: x.first, counter: x.counter, hour: new Date(x.at).getHours(), day: Math.floor((x.at - start.getTime()) / QM_DAY), state: x.state, wait: x.calledAt === null ? null : Math.floor((x.calledAt - x.at) / 1000) }));
    const from = { today: 0, yesterday: -1, d7: -6, d30: -29, month: 1 - start.getDate() }[this.span]; return [...own, ...this.past()].filter((x) => x.day >= from && (this.span !== "yesterday" || x.day === -1));
  }
  report(): string {
    const L = this.h.look(), { t } = L, d = this.d, R = quReport(this.rows(), this.by), start = new Date(d.nowMs()); start.setHours(12, 0, 0, 0);
    const name = (k: string | number | null): string => this.by === "section" ? quSecName(d.sec(String(k)), t) : this.by === "hour" ? qmTwo(Number(k)) : this.by === "day" ? this.day(start.getTime() + Number(k) * QM_DAY) : k === null ? t("ppl_qm_no_counter") : quCName(d.counter(String(k)) ?? { n: 0 } as never, t);
    const full = d.plan.reports !== "daily_summary", chips = (kind: "by" | "span", all: readonly string[], now: string): string => `<div class="ph-row" role="group">${all.map((x) => `<button type="button" class="ghost small" data-act="qu:m:${kind}:${x}" aria-pressed="${x === now}" ${full || x === "section" || x === "today" ? "" : `disabled data-why="${esc(t("fd_owner_plan"))}"`}>${esc(t(`ppl_qm_${kind}_${x}`))}</button>`).join("")}</div>`;
    const heads = [`ppl_qm_by_${this.by}`, "ppl_qm_c_tickets", "ppl_qm_c_served", "ppl_qm_c_missed", "ppl_qm_c_left", "ppl_qm_c_not", "ppl_qm_c_wait"].map((k) => t(k)), num = (n: number | null): string => (n === null ? "–" : new Intl.NumberFormat(this.h.locale()).format(n));
    const table = `<table class="of-table of-stack"><thead><tr>${heads.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${R.rows.map((r) => `<tr>${[name(r[0]), ...r.slice(1).map((x) => num(x as number | null))].map((x, i) => `<td data-label="${esc(heads[i]!)}">${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const done = Object.entries(d.done), what = done.length && this.span !== "yesterday" ? `<h3>${esc(t("ppl_qn_done"))}</h3><table class="of-table of-stack"><thead><tr>${["ppl_qm_by_section", "ppl_qn_done", "ppl_qm_c_times"].map((k) => `<th>${esc(t(k))}</th>`).join("")}</tr></thead><tbody>${done.map(([k, n]) => { const i = k.indexOf("|"); return `<tr>${[["ppl_qm_by_section", quSecName(d.sec(k.slice(0, i)), t)], ["ppl_qn_done", k.slice(i + 1)], ["ppl_qm_c_times", num(n)]].map(([h, x]) => `<td data-label="${esc(t(h!))}" dir="auto">${esc(x!)}</td>`).join("")}</tr>`; }).join("")}</tbody></table>` : "";
    const send = `<button type="button" class="ghost small" data-act="qu:m:mail" aria-expanded="${this.sending}">${esc(t("of_send_way_email"))}</button>${this.sending ? `<div class="ql">${emailFieldHtml({ t: (k) => t(k) }, { id: "qmMail", label: t("of_send_to"), text: this.mail, dataIn: "qu:m:mail" })}<label class="field" for="qm_file"><span>${esc(t("of_send_file"))}</span><select id="qm_file" data-in="qu:m:file">${SEND_FILES.map((k) => `<option value="${k}" ${k === this.file ? "selected" : ""}>${esc(t(`of_out_${k}`))}</option>`).join("")}</select></label><p class="sub">${esc(t("of_send_email_note"))}</p>${this.why ? noticeHtml(t, { level: "error", text: t("of_send_to"), how: t(this.why) }) : ""}<button type="button" class="primary inline" data-act="qu:m:send">${esc(t("of_send_now"))}</button></div>` : ""}
      ${this.sends.items.length ? `<ul class="list">${this.sends.items.map((i) => `<li class="ph-detail">${this.h.chip(i.state)} <span>${esc(t("of_send_line_email", { to: i.to, file: t(`of_out_${i.file}`) }))}</span></li>`).join("")}</ul>` : ""}`;
    return this.card("today_report", `${t("ppl_reports")} · ${t(`ppl_qm_span_${this.span}`)}`, `${chips("span", QUR.spans, this.span)}${chips("by", QUR.by, this.by)}${this.span === "today" ? "" : `<p class="sub"><span class="tag">${esc(t("ppl_qm_sample"))}</span></p>`}${R.rows.length ? `<div class="of-room">${table}${what}</div>${R.busiest_hour === null ? "" : `<p>${esc(t("ppl_qm_busy", { from: qmTwo(R.busiest_hour), to: qmTwo(R.busiest_hour + 1) }))}</p>`}${outputsHtml((k) => t(k), esc, "qu:m:out", "ghost small")}${send}` : `<p class="sub">${esc(t("ppl_qm_none"))}</p>`}<p class="sub">${esc(t("ppl_qm_people"))}</p>`);
  }
}
