/** The owner's rules on the Sections and Counters pages of LynkQueue (EVERY OPTION, piece 1): a line and a group for the customer, other hours on other
 *  days, the most tickets of a day, no new tickets, the usual time, the wait you want, when the turn is near, the kiosk; the counters' own names and
 *  who is called next. Rules: ts/src/queuerules.ts; cloud: people/queue.py. Kept apart from ts/src/queuedesk.ts so its words (ppl_ql_) travel
 *  only with the Business app. Acts and inputs are "qu:r:…", which the desk hands over. */
import { noticeHtml } from "./errorbox.js";
import { QUR, quRuleWrong, quTyped } from "./queuerules.js";
import type { QuDays, QuPlaceRule, QuRule, QuWay } from "./queuerules.js";
import { quSecName } from "./queuedesk.js";
import type { QueueDesk, QuLook } from "./queuedesk.js";
import { esc } from "./shell.js";

interface QlDraft { note: string; group: string; most: string; usual: string; goal: string; near: string; paperwork: string; party: string; names: Record<string, string>; done: string; days: ([number, number] | null)[] | null; bad: string[]; ok: boolean }
const QL_NUM = ["most", "usual", "goal", "near", "paperwork", "party"] as const, QL_WAY: Readonly<Record<QuWay, string>> = { list: "ppl_ql_w_list", longest: "ppl_ql_w_longest", goal: "ppl_ql_w_goal" };
const QL_LABEL: Readonly<Record<string, string>> = { most: "ppl_ql_most", usual: "ppl_ql_usual", goal: "ppl_ql_goal", near: "ppl_ql_near", paperwork: "ppl_ql_paper", party: "ppl_ql_party" };

const qlOff = (L: QuLook): string => L.mayManage ? "" : `disabled data-why="${esc(L.t("fd_ask_manager"))}"`;      // staff see the rules; the owner or a manager changes them
export class QueueRulesPage {
  private drafts: Record<string, QlDraft> = {}; private open = "";
  /** The next row of "another way at certain hours". */
  private row: { from: number; to: number; way: QuWay } = { from: 540, to: 720, way: "longest" };
  private nameLang = "";
  constructor(private d: QueueDesk, private locale: () => string, private people: () => readonly { id: string; name: string }[] = () => [], private languages: () => readonly string[] = () => []) { d.ext = this; }
  private draft(sc: string): QlDraft {
    const r = this.d.sec(sc)?.rule ?? {}, n = (v?: number): string => (v === undefined ? "" : String(v));
    return (this.drafts[sc] ??= { note: r.note ?? "", group: r.group ?? "", most: n(r.most), usual: n(r.usual), goal: n(r.goal), near: n(r.near), paperwork: n(r.paperwork), party: n(r.party), names: { ...r.names }, done: (r.done ?? []).join("\n"), days: r.days ? r.days.map((p) => (p ? [p[0], p[1]] : null)) : null, bad: [], ok: false });
  }
  private rule(sc: string): QuRule {
    const f = this.draft(sc), out: Record<string, unknown> = {}, had = this.d.sec(sc)?.rule ?? {}; for (const k of QL_NUM) if (f[k].trim()) out[k] = quTyped(f[k]);
    if (f.note.trim()) out["note"] = f.note.trim(); if (f.group.trim()) out["group"] = f.group.trim(); const names = Object.fromEntries(Object.entries(f.names).map(([k, x]) => [k, x.trim()] as const).filter(([, x]) => x)); if (Object.keys(names).length) out["names"] = names; const done = f.done.split("\n").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean); if (done.length) out["done"] = done; if (f.days) out["days"] = f.days as QuDays; if (had.stop) out["stop"] = true; if (had.kiosk === false) out["kiosk"] = false; return out as QuRule;
  }
  act(w: string, v: string, may: boolean): void {
    const [sc = "", x = ""] = v.split("~"), s = this.d.sec(sc); if (w === "open") { this.open = this.open === sc ? "" : sc; return; } if (!may) return;
    const c = this.d.calling, set = (r: QuPlaceRule): void => { this.d.setCalling(r); };
    if (w === "way") set({ ...c, order: v as QuWay }); else if (w === "hadd") set({ ...c, hours: [...(c.hours ?? []), [this.row.from, this.row.to, this.row.way]] }); else if (w === "hoff") set({ ...c, hours: (c.hours ?? []).filter((_, n) => n !== Number(v)) });
    if (!s) return; const f = this.draft(sc), quick = (r: QuRule): void => { this.d.setRule(sc, { ...s.rule, ...r }); };
    if (w === "stop") quick({ stop: !s.rule?.stop }); else if (w === "kiosk") quick({ kiosk: s.rule?.kiosk === false });
    else if (w === "days") { f.days = f.days ? null : Array.from({ length: 7 }, () => [s.opens, s.closes] as [number, number]); f.ok = false; }
    else if (w === "day" && f.days) { const n = Number(x); f.days[n] = f.days[n] ? null : [s.opens, s.closes]; f.ok = false; }
    else if (w === "save") { const r = this.rule(sc); f.bad = quRuleWrong(r); f.ok = !f.bad.length && !this.d.setRule(sc, r).length; }
  }
  input(k: string, v: string): boolean {
    const [f = "", sc = "", n = "", e = ""] = k.split("~"); if (f === "cname") { const c = this.d.counter(sc); if (c) { const x = [...v.replace(/\s+/g, " ")].slice(0, QUR.counter).join(""); if (x.trim()) c.name = x; else delete c.name; } return true; }
    if (f === "cwhere") { const c = this.d.counter(sc), x = [...v.replace(/\s+/g, " ")].slice(0, QUR.where).join(""); if (c) { if (x.trim()) c.where = x; else delete c.where; } return true; }
    if (f === "rfrom" || f === "rto") { this.row[f === "rfrom" ? "from" : "to"] = Number(v); return true; } if (f === "rway") { this.row.way = v as QuWay; return true; }
    if (!this.d.sec(sc)) return false; const d = this.draft(sc); d.ok = false;
    if (f === "nlang") { this.nameLang = v; return true; } if (f === "name") { d.names[this.nameLang] = [...v].slice(0, QUR.name).join(""); return true; }
    if (f === "day" && d.days?.[Number(n)]) { d.days[Number(n)]![Number(e)] = Number(v); return true; }
    if (f === "note" || f === "group" || f === "done" || (QL_NUM as readonly string[]).includes(f)) { d[f as "note"] = v; return true; } return false;
  }
  private hm(m: number): string { return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
  private time(id: string, k: string, label: string, at: number, off: string, end = false): string { return `<label class="field small" for="${id}"><span>${esc(label)}</span><select id="${id}" data-in="qu:r:${k}" data-order="fixed" data-why="time_size" ${off}>${Array.from({ length: 49 }, (_, i) => i * 30).filter((m) => (end ? m > 0 : m < 1440)).map((m) => `<option value="${m}" ${m === at ? "selected" : ""}>${this.hm(m)}</option>`).join("")}</select></label>`; }
  section(sc: string, L: QuLook): string {
    const { t } = L, s = this.d.sec(sc); if (!s) return ""; const may = L.mayManage, off = qlOff(L), on = this.open === sc, f = this.draft(sc), num = (n: number): string => new Intl.NumberFormat(this.locale()).format(n);
    const btn = (act: string, text: string, cls = "ghost small", more = ""): string => `<button type="button" class="${cls}" data-act="qu:r:${act}" ${more} ${off}>${esc(text)}</button>`, head = `<div class="ph-row">${`<button type="button" class="ghost small" data-act="qu:r:open:${sc}" aria-expanded="${on}">${esc(t("ppl_ql_more"))}</button>`}${btn(`stop:${sc}`, t("ppl_ql_stop"), "ghost small", `aria-pressed="${Boolean(s.rule?.stop)}"`)}</div>`;
    if (!on) return head;
    const text = (k: "note" | "group", label: string, hint: string, most: number): string => `<label class="field" for="ql_${k}_${sc}"><span>${esc(label)}</span><input id="ql_${k}_${sc}" data-in="qu:r:${k}~${sc}" dir="auto" maxlength="${most}" value="${esc(f[k])}" placeholder="${esc(hint)}" autocomplete="off" ${off}></label>`;
    const err = (k: string): string => (f.bad.includes(k) ? noticeHtml(t, { level: "error", text: t(QL_LABEL[k]!), how: t("ppl_ql_e_num", { a: num(QUR[k as "most"][0]), b: num(QUR[k as "most"][1]) }) }) : "");
    const day = (n: number): string => new Intl.DateTimeFormat(this.locale(), { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2024, 0, 1 + n));     // 1 January 2024 was a Monday
    const days = f.days ? `<ul class="list">${f.days.map((p, n) => `<li class="ph-detail"><p class="nm">${esc(day(n))}</p><div class="ph-row">${p ? this.time(`qlO_${sc}_${n}`, `day~${sc}~${n}~0`, t("ppl_qu_opens"), p[0], off) + this.time(`qlC_${sc}_${n}`, `day~${sc}~${n}~1`, t("ppl_qu_closes"), p[1], off, true) : ""}${btn(`day:${sc}~${n}`, t("ppl_counter_closed"), "ghost small", `aria-pressed="${!p}" aria-label="${esc(`${t("ppl_counter_closed")}: ${day(n)}`)}"`)}</div></li>`).join("")}</ul>` : "";
    return `${head}<div class="ql"><p class="sub">${esc(t("ppl_ql_stop_h"))}</p>${text("note", t("ppl_ql_note"), t("ppl_ql_note_x"), QUR.note)}${text("group", t("ppl_ql_group"), t("ppl_ql_group_x"), QUR.group)}<p class="sub">${esc(t("ppl_ql_group_h"))}</p>
      ${QL_NUM.map((k) => `<label class="field" for="ql_${k}_${sc}"><span>${esc(t(QL_LABEL[k]!))}</span><input id="ql_${k}_${sc}" data-in="qu:r:${k}~${sc}" inputmode="numeric" value="${esc(f[k])}" placeholder="${esc(num({ most: 100, usual: 10, goal: 20, near: 5, paperwork: 2, party: 6 }[k]))}" autocomplete="off" ${off}></label>${k === "usual" ? `<p class="sub">${esc(t("ppl_ql_usual_h"))}</p>` : ""}${err(k)}`).join("")}
      ${this.nameHtml(sc, f, L, off)}
      <label class="field" for="ql_done_${sc}"><span>${esc(t("ppl_ql_done"))}</span><textarea id="ql_done_${sc}" data-draft="ql_done_${sc}" data-in="qu:r:done~${sc}" rows="3" dir="auto" placeholder="${esc(t("ppl_ql_done_x"))}" ${off}>${esc(f.done)}</textarea></label><p class="sub">${esc(t("ppl_ql_done_h", { n: QUR.done }))}</p>${f.bad.includes("done") ? noticeHtml(t, { level: "error", text: t("ppl_ql_done"), how: t("ppl_ql_e_done", { n: QUR.done, m: QUR.done_name }) }) : ""}
      <button type="button" class="ph-toggle" data-act="qu:r:days:${sc}" aria-pressed="${Boolean(f.days)}" ${off}><span>${esc(t("ppl_ql_days"))}</span><strong>${esc(t(f.days ? "ppl_on" : "ppl_off"))}</strong></button>${days}${f.bad.includes("days") ? noticeHtml(t, { level: "error", text: t("ppl_ql_days"), how: t("ppl_ql_e_days") }) : ""}
      <button type="button" class="ph-toggle" data-act="qu:r:kiosk:${sc}" aria-pressed="${s.rule?.kiosk !== false}" ${off}><span>${esc(t("ppl_ql_kiosk"))}</span><strong>${esc(t(s.rule?.kiosk === false ? "ppl_off" : "ppl_on"))}</strong></button>
      ${btn(`save:${sc}`, t("ppl_ql_save"), "primary inline")}<div class="ql-said" aria-live="polite">${f.ok ? noticeHtml(t, { level: "success", text: t("ppl_ql_saved") }) : ""}</div></div>`;
  }
  /** The section's name in another language: choose the language, type the name; readers of that language see it everywhere. */
  private nameHtml(sc: string, f: QlDraft, L: QuLook, off: string): string {
    const all = this.languages(), { t } = L; if (!all.length) return ""; if (!all.includes(this.nameLang)) this.nameLang = all[0]!; const say = (l: string): string => { try { return new Intl.DisplayNames([this.locale()], { type: "language" }).of(l) ?? l; } catch { return l; } }, have = Object.entries(f.names).filter(([, x]) => x.trim());
    return `<label class="field" for="ql_nlang_${sc}"><span>${esc(t("ppl_ql_names"))}</span><select id="ql_nlang_${sc}" data-in="qu:r:nlang~${sc}" ${off}>${all.map((l) => `<option value="${esc(l)}" ${l === this.nameLang ? "selected" : ""}>${esc(say(l))}</option>`).join("")}</select></label>
      <label class="field" for="ql_name_${sc}"><span>${esc(t("ppl_ql_name_in"))}</span><input id="ql_name_${sc}" data-in="qu:r:name~${sc}" dir="auto" lang="${esc(this.nameLang)}" maxlength="${QUR.name}" value="${esc(f.names[this.nameLang] ?? "")}" placeholder="${esc(quSecName(this.d.sec(sc), t))}" autocomplete="off" ${off}></label>${have.length ? `<ul class="list">${have.map(([l, x]) => `<li><p class="sub">${esc(say(l))}: <span dir="auto" data-names="off">${esc(x)}</span></p></li>`).join("")}</ul>` : ""}<p class="sub">${esc(t("ppl_ql_names_h"))}</p>`;
  }
  counter(id: string, L: QuLook): string {
    const c = this.d.counter(id); return c ? `<label class="field" for="qlN_${id}"><span>${esc(L.t("ppl_ql_c_name"))}</span><input id="qlN_${id}" data-in="qu:r:cname~${id}" dir="auto" maxlength="${QUR.counter}" value="${esc(c.name ?? "")}" placeholder="${esc(L.t("ppl_ql_c_name_x"))}" autocomplete="off" ${qlOff(L)}></label>
      <label class="field" for="qlW_${id}"><span>${esc(L.t("ppl_ql_c_where"))}</span><input id="qlW_${id}" data-in="qu:r:cwhere~${id}" dir="auto" maxlength="${QUR.where}" value="${esc(c.where ?? "")}" placeholder="${esc(L.t("ppl_ql_c_where_x"))}" autocomplete="off" ${qlOff(L)}></label>
      <label class="field" for="qlS_${id}"><span>${esc(L.t("ppl_ql_c_staff"))}</span><select id="qlS_${id}" data-in="qu:staff:${id}" ${qlOff(L)}><option value="">${esc(L.t("ppl_ql_c_anyone"))}</option>${this.people().map((x) => `<option value="${esc(x.id)}" ${x.id === c.staff ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
      ${c.staff ? `<button type="button" class="ph-toggle" data-act="qu:own:${id}" aria-pressed="${c.own === true}" ${qlOff(L)}><span>${esc(L.t("ppl_ql_c_own"))}</span><strong>${esc(L.t(c.own ? "ppl_on" : "ppl_off"))}</strong></button><p class="sub">${esc(L.t("ppl_ql_c_own_h"))}</p>` : ""}` : "";
  }
  calling(L: QuLook): string {
    const { t } = L, c = this.d.calling, off = qlOff(L), hours = c.hours ?? [], full = hours.length >= QUR.order_hours || this.row.from === this.row.to;
    return `<div class="ph-choices">${QUR.order.map((w) => `<button type="button" class="ph-choice" data-act="qu:r:way:${w}" aria-pressed="${(c.order ?? "list") === w}" ${off}><strong>${esc(t(QL_WAY[w]))}</strong></button>`).join("")}</div><p class="sub">${esc(t("ppl_ql_call_h"))}</p>
      <h3>${esc(t("ppl_ql_hours"))}</h3><ul class="list">${hours.map(([a, b, w], n) => `<li><div class="rowbtn static"><span class="main"><span class="nm"><bdi dir="ltr">${this.hm(a)} – ${this.hm(b)}</bdi></span><span class="sub">${esc(t(QL_WAY[w]))}</span></span><button type="button" class="ghost small" data-act="qu:r:hoff:${n}" ${off}>${esc(t("ppl_qu_remove"))}</button></div></li>`).join("")}</ul>
      <div class="ph-row">${this.time("qlFrom", "rfrom", t("ppl_ql_starts"), this.row.from, off)}${this.time("qlTo", "rto", t("ppl_ql_ends"), this.row.to, off, true)}</div>
      <label class="field" for="qlWay"><span>${esc(t("ppl_ql_call"))}</span><select id="qlWay" data-in="qu:r:rway" ${off}>${QUR.order.map((w) => `<option value="${w}" ${w === this.row.way ? "selected" : ""}>${esc(t(QL_WAY[w]))}</option>`).join("")}</select></label>
      <button type="button" class="ghost inline" data-act="qu:r:hadd" ${full ? "disabled" : off}>${esc(t("ppl_ql_hours_add"))}</button>`;
  }
}
