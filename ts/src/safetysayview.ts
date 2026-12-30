/** LynkSentry's pages Messages, and Duty and drills (control room), and what a message looks like on a person's phone and on a screen
 *  in the building (section 7B), all from ts/src/safetysay.ts. Words: sy_ in web/safetysay. Nothing here shows who read or answered. */
import { GUARDING } from "./guarding.generated.js";
import type { LiveSafetySay, SyDrill, SyFor, SyMsg, SyText, SyWords } from "./safetysay.js";
import type { LiveSafetyCall, ScFor } from "./safetycall.js";
import type { SnRes } from "./sentrylive.js";

export interface SyHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: unknown) => string; f: Record<string, string>; me: () => string; name: (person: string) => string; people: () => readonly (readonly [string, string])[];
  zone: () => string; when: (s: number) => string; day: (s: number) => string; lang: () => string; langs: () => readonly (readonly [string, string])[]; notice: (at: string) => string; problem: (at: string, text: string, how?: string) => void;
  box: (id: string, key: string, label: string, hint: string, value: string, extra?: string) => string; choice: (id: string, key: string, label: string, list: readonly (readonly [string, string])[], value: string) => string;
}
const SFY_WHY: Record<string, string> = { text_missing: "sy_why_text", text_long: "sy_why_text", answers: "sy_why_answers", answers_differ: "sy_why_differ", time: "sy_why_time", time_missing: "sy_why_time", wait: "sy_why_wait", often: "sy_why_often", own_work: "sy_why_own", name_missing: "sy_why_name", twice: "sy_why_twice", hours: "sy_why_hours", people: "sy_why_people", days: "sy_why_days", running: "sy_why_running", call_about: "sy_why_call_about", call_open: "sy_why_call_open", call_many: "sy_why_call_many", call_wait: "sy_why_call_wait", nobody: "sy_why_call_nobody", not_allowed: "sy_why_role" };
/** What to do about it, where typing again would not help. */
const SFY_HOW: Record<string, string> = { wait: "fd_wait_retry", call_wait: "fd_wait_retry", often: "fd_ask_manager", own_work: "fd_ask_manager", running: "fd_check_retry", not_allowed: "fd_ask_manager", call_open: "fd_check_retry", call_many: "fd_choose_other", nobody: "fd_choose_other" };
const SFY_KIND: Record<SyFor, string> = { fire: "sy_k_fire", weather: "sy_k_weather", closed: "sy_k_closed", theft: "sy_k_theft", drill: "sy_k_drill", other: "sy_k_other" };
const SFY_CLOCK = new Map<string, Intl.DateTimeFormat>();
/** What the clock on the wall says there, as if it were UTC, in seconds. */
const sfyWall = (t: number, zone: string): number => { let c = SFY_CLOCK.get(zone); if (!c) SFY_CLOCK.set(zone, c = new Intl.DateTimeFormat("en-US-u-nu-latn", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })); const p = Object.fromEntries(c.formatToParts(new Date(t * 1000)).map((x) => [x.type, Number(x.value)])) as Record<string, number>; return Date.UTC(p["year"]!, p["month"]! - 1, p["day"]!, p["hour"]!, p["minute"]!) / 1000; };
/** The moment of a typed day and time on that place's clock; null when it is no real day or time. */
export function sfyAt(day: string, time: string, zone: string): number | null {
  const d = Date.parse(`${day.trim()}T00:00:00Z`), h = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim()); if (!h || Number.isNaN(d) || new Date(d).toISOString().slice(0, 10) !== day.trim()) return null;
  const want = d / 1000 + Number(h[1]) * 3600 + Number(h[2]) * 60; let t = want; for (let i = 0; i < 3; i++) t = want - (sfyWall(t, zone) - t); return t;
}
export const sfyWeekday = (t: number, zone: string): number => new Date(sfyWall(Math.floor(t / 60) * 60, zone) * 1000).getUTCDay();
const sfyList = (s: string): string[] => s.split(/[,،、,;؛]/).map((x) => x.trim()).filter(Boolean);

export class SafetySayPages {
  /** The languages written so far for the text that is being prepared. */
  private words: Record<string, SyWords> = {}; private main = "";
  constructor(private h: SyHost, private Y: () => LiveSafetySay, private C: () => LiveSafetyCall | null = () => null) {}
  private t(k: string, v?: Record<string, string | number>): string { return this.h.t(k, v); }
  private get f(): Record<string, string> { return this.h.f; }
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button class="${cls}" data-act="sy:${act}"${more}>${this.h.esc(word)}</button>`; }
  private tick(key: string, word: string): string { return `<button class="secondary" data-act="sy:flip:${key}" aria-pressed="${this.f[key] === "1"}">${this.h.esc(this.t(word))}</button>`; }
  private card(id: string, title: string, body: string): string { return `<section class="card" aria-labelledby="${id}"><h3 id="${id}" dir="auto">${this.h.esc(title)}</h3>${body}</section>`; }
  private line(s: string, cls = "sub"): string { return `<p class="${cls}">${this.h.esc(s)}</p>`; }
  private langName(l: string): string { return this.h.langs().find((x) => x[0] === l)?.[1] ?? l; }
  private box(id: string, key: string, word: string, hint: string, extra = ""): string { return this.h.box(id, `sy:${key}`, this.t(word), hint, this.f[key] ?? "", extra); }
  private pick(id: string, key: string, word: string, list: readonly (readonly [string, string])[]): string { if (!list.some(([k]) => k === this.f[key])) this.f[key] = list[0]?.[0] ?? ""; return this.h.choice(id, `sy:${key}`, this.t(word), list, this.f[key]!); }
  /** The words of a message as somebody here reads them. */
  private shown(m: { main: string; words: Record<string, SyWords> }): SyWords { return m.words[this.h.lang()] ?? m.words[m.main]!; }
  private to(): string[] { return this.f["to"] ? [this.f["to"]] : []; }

  sayPage(): string {
    const Y = this.Y(), h = this.h, ready = Y.texts.filter((x) => x.state === "checked"), all = Y.places(), use = this.f["use"] ?? ready[0]?.id ?? "", own = use === "own" || !ready.length, x = ready.find((r) => r.id === use), when = this.f["when"] || "now", n = Y.who(this.to()).length;
    const words = own ? `${this.box("syT", "text", "sy_text", this.t("sy_text_eg"))}${this.box("syA", "answers", "sy_answers", this.t("sy_answers_eg"))}` : x ? `<p dir="auto"><strong>${h.esc(this.shown(x).text)}</strong></p>${this.shown(x).answers.length ? `<p class="sub" dir="auto">${this.shown(x).answers.map((a) => h.esc(a)).join(" · ")}</p>` : ""}${this.line(this.t("sy_in", { list: Object.keys(x.words).map((l) => this.langName(l)).join(", ") }))}` : "";
    const send = this.card("syc-new", this.t("sy_send_title"), `${h.notice("say")}${ready.length ? this.pick("syU", "use", "sy_what", [...ready.map((r) => [r.id, r.name] as const), ["own", this.t("sy_now_text")] as const]) : ""}${words}${this.pick("syTo", "to", "sy_to", [["", this.t("sy_all", { n: Y.who([]).length })], ...Object.keys(all).map((p) => [p, `${p} (${Y.who([p]).length})`] as const)])}${this.pick("syW", "when", "sy_when", [["now", this.t("sy_when_now")], ["at", this.t("sy_when_at")], ["week", this.t("sy_when_week")]])}${when === "now" ? "" : `${this.box("syD", "day", "sy_day", "2026-12-30")}${this.box("syH", "time", "sy_time", "14:00")}`}
      <div class="acts" role="group" aria-label="${h.esc(this.t("sy_how"))}">${when === "week" ? "" : this.tick("practice", "sy_practice")}${this.tick("screens", "sy_screens")}${this.tick("paid", "sy_paid")}</div><div class="acts">${this.btn("send", this.t(when === "now" ? "sy_send" : "sy_plan_it", { n }), "primary", " data-saves")}</div>`);
    const later = Y.later.length ? this.card("syc-later", this.t("sy_left"), Y.later.map((l) => `<div class="row"><div><strong dir="auto">${h.esc(this.shown(l).text)}</strong><span class="sub">${h.esc(l.next < Number.MAX_SAFE_INTEGER ? [l.plan.places.join(", ") || this.t("sy_all", { n: Y.who([]).length }), h.when(l.next), l.plan.every.length ? this.t("sy_when_week") : ""].filter(Boolean).join(" · ") : this.t("sy_missed"))}</span></div>${this.btn(`cancel:${l.id}`, this.t("sy_cancel"))}</div>`).join("")) : "";
    return `${this.line(this.t("sy_lead"))}${send}${this.callPart(Y)}${later}${[...Y.sent].reverse().filter((m) => m.words[m.main]!.text).slice(0, 10).map((m) => this.sentCard(m)).join("")}${this.textsPart(Y)}`;
  }
  /** How many are in the running call now. */
  callTiles(): string { const C = this.C(), c = C?.open(), n = c ? C!.count(c.id) : null; return n ? ([["sy_call_in", n.in], ["sy_call_rings", n.rings], ["sy_call_out", n.out]] as const).map(([w, k]) => `<div class="tile"><strong>${k}</strong><span>${this.h.esc(this.t(w))}</span></div>`).join("") : ""; }
  /** One phone call for everybody who answers: numbers only, and never a word about what was said. */
  private callPart(Y: LiveSafetySay): string {
    const C = this.C(), h = this.h; if (!C) return ""; C.tick(); const c = C.open(), over = [...C.calls].reverse().filter((x) => x.ended !== null).slice(0, 3).map((x) => this.line([x.about, h.when(x.t), this.t("sy_call_over", { n: x.joined, m: x.asked })].filter(Boolean).join(" · "))).join("");
    if (c) { const n = C.count(c.id)!; return this.card("syc-call", c.about, `${c.practice ? `<span class="tag">${h.esc(this.t("sy_practice_tag"))}</span>` : ""}${this.line(`${this.t("sy_call_lead")}`)}${h.notice("call")}<div class="tiles" role="status">${this.callTiles()}</div><div class="acts">${n.out + n.rings ? this.btn(`cagain:${c.id}`, this.t("sy_call_again")) : ""}${this.btn(`cend:${c.id}`, this.t("sy_call_end"), "primary")}</div>${over}`); }
    return this.card("syc-call", this.t("sy_call"), `${this.line(this.t("sy_call_lead"))}${h.notice("call")}${this.box("syCa", "cabout", "sy_call_about", this.t("sy_call_eg"))}${this.pick("syCf", "cfor", "sy_to", [["", this.t("sy_all", { n: Y.who([]).length })], ["duty", this.t("sy_call_duty", { n: Y.on(Y.desk.now()).length })], ...Object.keys(Y.places()).map((p) => [`p:${p}`, `${p} (${Y.who([p]).length})`] as const)])}<div class="acts" role="group" aria-label="${h.esc(this.t("sy_how"))}">${this.tick("cpractice", "sy_practice")}</div><div class="acts">${this.btn("call", this.t("sy_call_start"), "primary", " data-saves")}</div>${over}`);
  }
  private sentCard(m: SyMsg): string {
    const c = this.Y().count(m.id)!, w = this.shown(m), tile = (word: string, k: number): string => `<div class="tile"><strong>${k}</strong><span dir="auto">${this.h.esc(word)}</span></div>`;
    return this.card(`syc-${m.id}`, w.text, `${m.practice ? `<span class="tag">${this.h.esc(this.t("sy_practice_tag"))}</span>` : ""}${this.line([m.places.join(", ") || this.t("sy_all", { n: m.asked }), this.h.when(m.t)].join(" · "))}${this.h.notice(m.id)}<div class="tiles">${tile(this.t("sy_reached"), c.reached)}${tile(this.t("sy_read"), c.read)}${w.answers.map((a, i) => tile(a, c.answers[i] ?? 0)).join("")}</div>${c.reached < c.asked ? this.line(this.t("sy_not_reached", { n: c.asked - c.reached }), "") : ""}${m.ended === null ? `<div class="acts">${this.btn(`again:${m.id}`, this.t("sy_again"))}${this.btn(`end:${m.id}`, this.t("sy_end"))}</div>` : ""}`);
  }
  private textsPart(Y: LiveSafetySay): string {
    const one = (x: SyText): string => { const no = Y.unwritten(x.id); return `<div class="row"><div><strong dir="auto">${this.h.esc(x.name)}</strong><span class="sub" dir="auto">${this.h.esc(this.shown(x).text)}</span><span class="sub">${this.h.esc([this.t(SFY_KIND[x.kind]), this.t("sy_in", { list: Object.keys(x.words).map((l) => this.langName(l)).join(", ") }), no.length ? this.t("sy_not_in", { list: no.map((l) => this.langName(l)).join(", ") }) : ""].filter(Boolean).join(" · "))}</span></div>${x.state === "draft" ? this.btn(`check:${x.id}`, this.t("sy_check")) : ""}</div>${this.h.notice(x.id)}`; };
    const list = Y.texts.filter((x) => x.state !== "replaced"), done = Object.keys(this.words), L = this.h.langs().map(([k, n]) => [k, n] as const);
    return `${list.length ? this.card("syc-ready", this.t("sy_ready"), list.map(one).join("")) : ""}${this.card("syc-write", this.t("sy_new_text"), `${this.line(this.t("sy_must_check"))}${this.h.notice("write")}${this.box("syN", "name", "sy_name", this.t("sy_name_eg"))}${this.pick("syK", "kind", "sy_kind", GUARDING.say.for_kinds.map((k) => [k, this.t(SFY_KIND[k])]))}${this.pick("syL", "lang", "sy_lang", [...L.filter(([k]) => k === this.h.lang()), ...L.filter(([k]) => k !== this.h.lang())])}${this.box("syX", "wtext", "sy_text", this.t("sy_text_eg"))}${this.box("syY", "wans", "sy_answers", this.t("sy_answers_eg"))}${done.length ? this.line(this.t("sy_in", { list: done.map((l) => this.langName(l)).join(", ") })) : ""}<div class="acts">${this.btn("keep", this.t("sy_add_lang"), "secondary", " data-saves")}${this.btn("save", this.t("sy_save"), "primary", " data-saves")}</div>`)}`;
  }

  dutyPage(): string {
    const Y = this.Y(), h = this.h, now = Y.desk.now(), on = Y.on(now), gaps = Y.gaps(), next = Y.duties.filter((d) => d.to > now).sort((a, b) => a.from - b.from);
    const duty = this.card("syc-on", this.t("sy_on_now"), `${on.length ? on.map((d) => `<div class="row"><div><strong>${h.esc(h.name(d.who))}</strong><span class="sub">${h.esc(`${h.when(d.from)} – ${h.when(d.to)}`)}</span></div></div>`).join("") : this.line(this.t("sy_on_none"), "")}${this.line(this.t("sy_duty_lead"))}`);
    const holes = Y.duties.length ? this.card("syc-gaps", this.t("sy_gaps"), gaps.length ? gaps.slice(0, 8).map((g) => `<p><span class="lvl warning">${h.esc(this.t("sy_gap", { from: h.when(g.from), to: h.when(g.to) }))}</span></p>`).join("") : this.line(this.t("sy_no_gaps"), "")) : "";
    const add = this.card("syc-add", this.t("sy_add_duty"), `${h.notice("duty")}${next.map((d) => `<div class="row"><div><strong>${h.esc(h.name(d.who))}</strong><span class="sub">${h.esc(`${h.when(d.from)} – ${h.when(d.to)}${d.source === "lynkhr" ? ` · ${this.t("sy_hr")}` : ""}`)}</span></div>${d.source === "here" ? this.btn(`drop:${d.id}`, this.t("sy_remove")) : ""}</div>`).join("")}${this.pick("syP", "who", "sy_who", h.people())}${this.box("syDd", "dday", "sy_day", "2026-12-30")}${this.box("syDh", "dtime", "sy_time", "08:00")}${this.box("syDn", "dhours", "sy_hours", "8", ' inputmode="numeric"')}<div class="acts">${this.btn("duty", this.t("sy_add_duty"), "primary", " data-saves")}${this.btn("hr", this.t("sy_from_hr"))}</div>`);
    const places = Object.keys(Y.places()), busy = Y.drills.filter((d) => d.done === null), was = Y.drills.filter((d) => d.done !== null).slice(-5).reverse(), ready = Y.texts.filter((x) => x.state === "checked");
    const start = this.card("syc-drill", this.t("sy_start"), `${this.line(this.t("sy_drill_lead"))}${h.notice("drill")}${places.map((p) => { const d = Y.due(p); return d === null ? "" : this.line(`${p}: ${d ? this.t("sy_next", { day: h.day(d) }) : this.t("sy_never")}`, ""); }).join("")}${this.pick("syDp", "dplace", "sy_place", places.map((p) => [p, p]))}${this.box("syDe", "expected", "sy_expected", "30", ' inputmode="numeric"')}${ready.length ? this.pick("syDu", "duse", "sy_what", [...ready.map((x) => [x.id, x.name] as const)].sort((a, b) => Number(Y.texts.find((x) => x.id === b[0])!.kind === "drill") - Number(Y.texts.find((x) => x.id === a[0])!.kind === "drill"))) : ""}<div class="acts">${this.btn("start", this.t("sy_start"), "primary", " data-saves")}</div>${this.box("syDv", "every", "sy_every", "90", ' inputmode="numeric"')}<div class="acts">${this.btn("every", this.t("sy_keep_every"), "secondary", " data-saves")}</div>`);
    return `${duty}${holes}${busy.map((d) => this.drillCard(d)).join("")}${start}${was.length ? this.card("syc-was", this.t("sy_drills"), was.map((d) => this.drillRow(d)).join("")) : ""}${add}`;
  }
  private span(k: string, s: number): string { return this.t(k, { min: Math.floor(s / 60), s: s % 60 }); }
  private drillCard(d: SyDrill): string { return this.card(`syc-${d.id}`, d.place, `<span class="tag">${this.h.esc(this.t("sy_practice_tag"))}</span>${this.h.notice(d.id)}<div class="tiles"><div class="tile"><strong>${d.out}</strong><span>${this.h.esc(this.t("sy_out_of", { b: d.expected }))}</span></div></div>${this.box("syO", "out", "sy_out", String(d.expected), ' inputmode="numeric"')}<div class="acts">${this.btn(`count:${d.id}`, this.t("sy_count"), "primary", " data-saves")}${this.btn(`stop:${d.id}`, this.t("sy_stop"))}</div>`); }
  private drillRow(d: SyDrill): string { const k = this.Y().took(d.id); return `<div class="row"><div><strong dir="auto">${this.h.esc(d.place)}</strong><span class="sub">${this.h.esc(this.h.day(d.started))}</span></div><div><strong>${this.h.esc(k ? this.span("sy_took", k.s) : this.t("sy_stopped"))}</strong>${k?.before ? `<span class="sub">${this.h.esc(this.span("sy_before", k.before))}</span>` : ""}</div></div>`; }

  private said(r: SnRes, at: string, ...clear: string[]): boolean { if (r.ok) { for (const k of clear) this.f[k] = ""; return true; } this.h.problem(at, this.t(SFY_WHY[r.why ?? ""] ?? "sy_why_role"), SFY_HOW[r.why ?? ""]); return false; }
  private at(day = "", time = ""): number | null { return sfyAt(day, time, this.h.zone()); }
  private keep(): SnRes { const f = this.f, l = f["lang"] || this.h.lang(), text = (f["wtext"] ?? "").trim(); if (!text) return { ok: false, why: "text_missing" }; this.main ||= l; this.words[l] = { text, answers: sfyList(f["wans"] ?? "") }; f["wtext"] = f["wans"] = ""; return { ok: true }; }
  act(a: string): void {
    const [k = "", v = ""] = a.split(":"), f = this.f, Y = this.Y(), by = this.h.me(), int = (s = ""): number => (/^\d{1,6}$/.test(s.trim()) ? Number(s) : NaN);
    if (k === "flip") f[v] = f[v] === "1" ? "" : "1";
    else if (k === "send") {
      const when = f["when"] || "now", at = when === "now" ? null : this.at(f["day"], f["time"]), ready = Y.texts.find((x) => x.id === f["use"] && x.state === "checked"); if (when !== "now" && at === null) { this.said({ ok: false, why: "time" }, "say"); return; }
      const use = ready ? ready.id : { main: this.h.lang(), words: { [this.h.lang()]: { text: (f["text"] ?? "").trim(), answers: sfyList(f["answers"] ?? "") } } };
      this.said(Y.send(by, use, { places: this.to(), practice: when === "week" || f["practice"] === "1", screens: f["screens"] === "1", paid: f["paid"] === "1", at, every: when === "week" ? [Y.weekday(at!)] : [] }), "say", "text", "answers", "day", "time");
    }
    else if (k === "call" || k === "cagain" || k === "cend") {
      const C = this.C(), to = f["cfor"] ?? ""; if (!C) return; if (k === "cagain") this.said(C.again(by, v), "call"); else if (k === "cend") this.said(C.end(by, v), "call");
      else this.said(C.start(by, { about: f["cabout"] ?? "", for: (to.startsWith("p:") ? "places" : to === "duty" ? "duty" : "all") as ScFor, places: to.startsWith("p:") ? [to.slice(2)] : [], practice: f["cpractice"] === "1" }), "call", "cabout", "cpractice");
    }
    else if (k === "cancel") Y.cancel(by, v); else if (k === "again") this.said(Y.again(by, v), v); else if (k === "end") this.said(Y.end(by, v), v);
    else if (k === "keep") this.said(this.keep(), "write");
    else if (k === "save") { if ((f["wtext"] ?? "").trim() && !this.said(this.keep(), "write")) return; if (this.said(Y.write(by, { name: f["name"] ?? "", kind: (f["kind"] || "fire") as SyFor, main: this.main || this.h.lang(), words: this.words }), "write", "name")) { this.words = {}; this.main = ""; } }
    else if (k === "check") this.said(Y.check(by, v), v);
    else if (k === "duty") this.said(Y.addDuty(by, f["who"] ?? "", this.at(f["dday"], f["dtime"]) ?? NaN, int(f["dhours"])), "duty", "dday", "dtime", "dhours");
    else if (k === "drop") Y.dropDuty(by, v); else if (k === "hr") Y.fromHr(this.shifts());
    else if (k === "start") this.said(Y.startDrill(by, f["dplace"] ?? "", int(f["expected"]), f["duse"] || undefined), "drill", "expected"); else if (k === "every") this.said(Y.setEvery(by, f["dplace"] ?? "", int(f["every"])), "drill", "every");
    else if (k === "count") this.said(Y.counted(by, v, int(f["out"])), v, "out"); else if (k === "stop") Y.stopDrill(by, v);
  }
  /** LynkHR's shifts, when it is there; the host sets where they come from. */
  shifts: () => readonly { who: string; from: number; to: number }[] = () => [];
}
