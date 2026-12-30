/** What more a counter and reception can do in LynkQueue (EVERY OPTION, piece 2): say what was done, send on in other ways, set aside for a form,
 *  paperwork, serve someone at once, people with a booked time, a call for help from the kiosk, take a person off the line with a reason, and
 *  a ticket sent to the person's own phone by QR. The rules are core/queue_rules.py and ts/src/queuerules.ts; the desk is ts/src/queuedesk.ts.
 *  Staff never choose who comes next, and nothing is kept about what was done for whom. Only on staff devices. */
import { noticeHtml } from "./errorbox.js";
import { quCName, quSecName } from "./queuedesk.js";
import type { QuCounter, QueueDesk, QuLook, QuTicket } from "./queuedesk.js";
import { QUR, quTyped } from "./queuerules.js";
import type { QuSend } from "./queuerules.js";
import { qrSvg } from "./qr.js";
import { esc } from "./shell.js";

const qnHm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export class QueueCounterPage {
  private more = false; private to = ""; private place: QuSend = "arrival"; private after = ""; private bad = false;
  private off: string | null = null; private phone: string | null = null;
  constructor(private d: QueueDesk, private link: (ticket: string) => string, staff: string | null = null) {
    if (!d.booked.length && d.plan.appointments) d.booked = [{ id: "sample1", section: "SRV", minute: (d.minute() + 5) % 1440, staff, ticket: null }, { id: "sample2", section: "PAY", minute: (d.minute() + 35) % 1440, staff: null, ticket: null }];      // SANDBOX: two booked times, labelled Sample; real ones come from LynkBooking
    d.extCounter = { act: (w, v) => this.act(w, v), input: (k, v) => this.input(k, v) }; }
  private act(w: string, v: string): void {
    if (w === "more") this.more = !this.more; else if (w === "off") this.off = this.off === v ? null : v; else if (w === "phone") this.phone = this.phone === v ? null : v;
    else if (w === "offwhy") { if (this.off) this.d.takeOff(this.off, v); this.off = null; }
    else if (w === "send") {
      const [sc = "", counter = ""] = this.to.split("@"), n = this.after.trim() ? quTyped(this.after) : 0; this.bad = !(n === 0 || (Number.isInteger(n) && n >= QUR.later[0] && n <= QUR.later[1])); if (this.bad || !sc) return;
      this.d.sendTo(v, sc, { place: this.place, ...(counter ? { counter } : {}), ...(n ? { after: n } : {}) }); this.more = false; this.to = ""; this.after = ""; this.place = "arrival";
    }
  }
  private input(k: string, v: string): boolean { if (k === "to") this.to = v; else if (k === "place") this.place = v as QuSend; else if (k === "after") { this.after = v; this.bad = false; } else return false; return true; }
  private help(L: QuLook): string { return this.d.help === null ? "" : `<div class="qn-note" role="status"><p>${esc(L.t("ppl_qn_help"))}</p><button type="button" class="ghost small" data-act="qu:helped">${esc(L.t("ppl_qn_help_go"))}</button></div>`; }
  serving(c: QuCounter, tk: QuTicket, L: QuLook): string {
    const { t } = L, d = this.d, names = d.sec(tk.section)?.rule?.done ?? [], ways = d.sections.flatMap((s) => [...(s.code === tk.section ? [] : [[s.code, quSecName(s, t)] as const]), ...d.counters.filter((x) => x.id !== c.id && x.sections.includes(s.code)).map((x) => [`${s.code}@${x.id}`, `${quSecName(s, t)}: ${quCName(x, t)}`] as const)]);
    if (!ways.some(([v]) => v === this.to)) this.to = ways[0]?.[0] ?? "";
    const done = names.length ? `<p class="plabel">${esc(t("ppl_qn_done"))}</p><div class="ph-row">${names.map((x) => `<button type="button" class="ghost small" data-act="qu:what:${esc(x)}" aria-pressed="${d.donePick.includes(x)}" dir="auto" data-names="off">${esc(x)}</button>`).join("")}</div>` : "";
    const then = tk.then?.length ? `<p class="sub">${esc(t("ppl_qu_then", { sections: tk.then.map((x) => quSecName(d.sec(x), t)).join(", ") }))}</p>` : "";
    const send = !d.plan.send_to || !ways.length ? "" : `<button type="button" class="ghost small" data-act="qu:n:more" aria-expanded="${this.more}">${esc(t("ppl_qn_more"))}</button>`;
    const form = this.more && send ? `<div class="ql"><label class="field" for="qn_to"><span>${esc(t("ppl_qn_to"))}</span><select id="qn_to" data-in="qu:n:to">${ways.map(([v, name]) => `<option value="${esc(v)}" ${v === this.to ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
      <label class="field" for="qn_place"><span>${esc(t("ppl_qn_place"))}</span><select id="qn_place" data-in="qu:n:place" data-order="fixed" data-why="steps">${QUR.send.map((x) => `<option value="${x}" ${x === this.place ? "selected" : ""}>${esc(t(`ppl_qn_place_${x}`))}</option>`).join("")}</select></label>
      <label class="field" for="qn_after"><span>${esc(t("ppl_qn_after"))}</span><input id="qn_after" data-in="qu:n:after" inputmode="numeric" value="${esc(this.after)}" placeholder="10" autocomplete="off"></label>${this.bad ? noticeHtml(t, { level: "error", text: t("ppl_qn_after"), how: t("ppl_qn_e_num", { a: QUR.later[0], b: QUR.later[1] }) }) : ""}
      <button type="button" class="primary inline" data-act="qu:n:send:${c.id}">${esc(t("ppl_qn_send"))}</button></div>` : "";
    return `${then}${done}<div class="ph-row"><button type="button" class="ghost small" data-act="qu:aside:${c.id}">${esc(t("ppl_qn_aside"))}</button>${send}</div>${form}`;
  }
  free(c: QuCounter, L: QuLook): string {
    const { t } = L, d = this.d, left = d.paperwork(c.id), aside = d.asideAt(c.id), here = d.hereFor(c.id), now = c.sections.filter((x) => d.canServeNow(c.id, x)), num = (x: QuTicket): string => `<span dir="ltr">${esc(d.number(x))}</span>`;
    return `${this.help(L)}${left ? `<div class="qn-note" role="status"><p>${esc(t("ppl_qn_paper", { m: Math.ceil(left / 60) }))}</p><button type="button" class="ghost small" data-act="qu:ready:${c.id}">${esc(t("ppl_qn_ready"))}</button></div>` : ""}
      ${here.map((x) => `<div class="qn-note" role="status"><p>${esc(t("ppl_qn_here"))} ${num(x)}</p></div>`).join("")}
      ${aside.length ? `<p class="plabel">${esc(t("ppl_qn_aside_list"))}</p><div class="ph-row">${aside.map((x) => `<button type="button" class="ghost small" data-act="qu:back:${c.id}:${x.id}" ${c.state === "open" ? "" : `disabled data-why="${esc(t("ppl_counter_closed"))}"`}>${num(x)} ${esc(t("ppl_qn_back"))}</button>`).join("")}</div>` : ""}
      ${now.length ? `<p class="plabel">${esc(t("ppl_qn_now"))}</p><div class="ph-row">${now.map((x) => `<button type="button" class="ghost small" data-act="qu:now:${c.id}:${x}">${esc(quSecName(d.sec(x), t))}</button>`).join("")}</div><p class="sub">${esc(t("ppl_qn_now_h"))}</p>` : ""}`;
  }
  /** The ticket just given, on the person's own phone: they scan it here, with or without a printer. */
  given(tk: QuTicket, L: QuLook): string {
    const { t } = L, on = this.phone === tk.id; return `<button type="button" class="ghost small" data-act="qu:n:phone:${tk.id}" aria-expanded="${on}">${esc(t("ppl_qn_phone"))}</button>${on ? `<div class="qn-qr">${qrSvg(this.link(this.d.number(tk)), t("ppl_qn_phone_h"), esc)}</div><p class="sub">${esc(t("ppl_qn_phone_h"))}</p>` : ""}`;
  }
  reception(L: QuLook): string {
    const { t } = L, d = this.d, card = (item: string, title: string, body: string): string => `<div class="card ph-card" data-item="${item}" role="group" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${body}</div>`;
    const row = (name: string, sub: string, end: string): string => `<li><div class="rowbtn static"><span class="main"><span class="nm">${name}</span><span class="sub">${sub}</span></span>${end}</div></li>`;
    const booked = d.booked.length ? card("booked_today", t("ppl_qn_booked"), `<span class="tag">${esc(t("ppl_qn_sample"))}</span><ul class="list">${[...d.booked].sort((a, b) => a.minute - b.minute).map((b) => { const tk = d.tk(b.ticket), at = d.counters.find((c) => b.staff && c.staff === b.staff); return row(`<span dir="ltr">${qnHm(b.minute)}</span> · ${esc(quSecName(d.sec(b.section), t))}`, at ? esc(quCName(at, t)) : esc(t("ppl_qn_any")), tk ? `<strong dir="ltr">${esc(d.number(tk))}</strong>` : `<button type="button" class="ghost small" data-act="qu:arrived:${b.id}">${esc(t("ppl_qn_arrived"))}</button>`); }).join("")}</ul><p class="sub">${esc(t("ppl_qn_booked_h"))}</p>`) : "";
    const wait = d.order().map((x) => d.tk(x)!).concat(d.waiting().filter((x) => x.aside));
    const off = wait.length ? card("take_off", t("ppl_qn_off"), `<ul class="list">${wait.map((x) => row(`<span dir="ltr">${esc(d.number(x))}</span>`, esc(quSecName(d.sec(x.section), t)), `<button type="button" class="ghost small" data-act="qu:n:off:${x.id}" aria-expanded="${this.off === x.id}">${esc(t("ppl_qn_off_do"))}</button>`) + (this.off === x.id ? `<li><p class="plabel">${esc(t("ppl_qn_off_why"))}</p><div class="ph-row">${[...QUR.off].map((w) => `<button type="button" class="ghost small" data-act="qu:n:offwhy:${w}">${esc(t(`ppl_qu_off_${w}`))}</button>`).join("")}</div></li>` : "")).join("")}</ul><p class="sub">${esc(t("ppl_qn_off_h"))}</p>`) : "";
    return this.help(L) + booked + off;
  }
}
