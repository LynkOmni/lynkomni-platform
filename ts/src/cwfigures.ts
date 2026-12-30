/** LynkChat's page "Chat figures": how many chats and calls came in, how long customers waited, and the hours when they waited too long. It adds
 *  to ts/src/cwlines.ts and uses only ts/src/chatfigures.ts, on the team inbox and the phone lines. Nobody of the team is counted or named, and a
 *  group of fewer than five customers is hidden. Without enough of its own, a business can look at a sample, which says that it is one. */
import { bizMinutes } from "./bizcal.js";
import { chatFigures, chatRatings, chatStaff } from "./chatfigures.js";
import type { FigGroup, FigKeyed, FigRow } from "./chatfigures.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import { CwLines } from "./cwlines.js";
import { cwEsc } from "./cwview.js";

const FG_DAY = 1440, FG_CH: Readonly<Record<string, string>> = { chat: "sd_ch_chat", email: "sd_ch_email", portal: "sd_ch_portal", phone: "sd_ch_phone", text: "sd_ch_text", in_app: "sd_ch_in_app" };

export class CwFigures extends CwLines {
  private samples = false;
  protected override more(page: string): string { return page === "cht_figures" ? this.figuresPage() : super.more(page); }
  /** One row for each chat and call, on the business's own clock; the chat's wait counts its open hours only. */
  private rows(now: number): FigRow[] {
    const I = this.c.inbox(), local = (at: number): number => { const k = I.calendars[0]!; let o = k.offset; for (const x of k.changes ?? []) if (at >= x.from) o = x.offset; return at + o; };
    const chats = I.convs.map((c): FigRow => { const cal = I.calendars.find((x) => x.id === c.calendar) ?? I.calendars[0]!, first = I.firstAnswer(c.id); return { person: c.customer, at: local(c.opened), channel: c.channel, lang: c.lang.split("-")[0]!, waited: bizMinutes(cal, c.opened, first ?? now), promised: I.targets[c.priority].first_reply, answered: first !== null }; });
    const calls = this.phones.calls.filter((c) => !c.back && (c.began !== null || c.state === "ended")).map((c): FigRow => ({ person: c.who, at: local(Math.floor(c.at / 60)), channel: "phone", lang: "", waited: Math.ceil(((c.began ?? c.ended!) - c.at) / 60), promised: CHAT_WORLD.team.lines.in_time_s / 60, answered: c.began !== null }));
    return [...chats, ...calls];
  }
  /** Four weeks of made-up chats around noon on Mondays being slow; always the same ones. */
  private sampleRows(now: number): FigRow[] {
    const day0 = Math.floor(now / FG_DAY) - 27, out: FigRow[] = [];
    for (let d = 0; d < 56; d++) { const day = day0 - 28 + d, monday = (day + 3) % 7 === 0; for (let i = 0; i < 9 + (d % 4) + (monday ? 8 : 0); i++) { const noon = monday && i >= 9, hour = noon ? 12 : 8 + ((i * 3 + d) % 9), slow = noon && i % 4 !== 0; out.push({ person: `s${(d * 7 + i * 5) % 90}`, at: day * FG_DAY + hour * 60 + i, channel: ["chat", "chat", "phone", "email"][(i + d) % 4]!, lang: ["en", "en", "fr", "sw"][(i * 2 + d) % 4]!, waited: slow ? 95 : 3 + ((i * 11 + d * 5) % 34), promised: 60, answered: i % 8 !== 7 }); } }
    return out;
  }
  private bars(title: string, xs: readonly FigGroup[], name: (i: number) => string): string {
    const top = Math.max(1, ...xs.map((x) => x.chats));
    return xs.length ? this.section(title, `<ul class="bd-bars" role="list">${xs.map((x, i) => `<li class="bd-bar"><span class="bd-l"><bdi>${cwEsc(name(i))}</bdi></span><span class="bd-track" aria-hidden="true"><span class="bd-fill" style="inline-size:${Math.max(1, Math.round((x.chats * 100) / top))}%"></span></span><span class="bd-v">${x.chats}</span></li>`).join("")}</ul>`) : "";
  }
  private kinds(title: string, xs: readonly FigKeyed<string>[], name: (k: string) => string): string {
    return xs.length ? this.section(title, this.table(["of_col_what", "cw_fg_count", "cw_fg_half", "cw_fg_late"], xs.map((x) => [`<bdi>${cwEsc(name(x.key))}</bdi>`, String(x.chats), cwEsc(this.t("sd_minutes", { n: x.half })), String(x.late)]), [1, 2, 3])) : "";
  }
  /** People needed through a week: one line for a day, hours that need the same number together, the quietest and busiest week in brackets. */
  private staffPart(rows: readonly FigRow[], today: number, wd: Intl.DateTimeFormat, hh: (h: number) => string): string {
    const all = CHAT_WORLD.team.figures.staff_an_hour, f = this.f, an = all.find((n) => String(n) === this.f["fgan"]) ?? all[0], got = chatStaff(rows, today, an), num = new Intl.NumberFormat(this.c.lang(), { useGrouping: false });
    f["fgan"] ??= String(an); const pick = `<div class="acl-form">${this.select("fgan", "cw_st_per", [...all].sort((a, b) => a - b).map((n) => [String(n), num.format(n)] as [string, string]))}</div>`;
    if (!got) return this.section("sch_ro_need", `<p class="note">${cwEsc(this.t("cw_st_wait"))}</p>`);
    const line = (d: number): string => got.filter((x) => x.weekday === d).map((x) => `<span class="cw-st" dir="ltr">${hh(x.since)}–${x.to === 24 ? "24:00" : hh(x.to)}: <strong>${num.format(x.people)}</strong>${x.least === x.most ? "" : ` (${num.format(x.least)}–${num.format(x.most)})`}</span>`).join(" ");
    return this.section("sch_ro_need", `${pick}${this.table(["sc_f_day", "sch_ro_need"], [1, 2, 3, 4, 5, 6, 7].filter((d) => got.some((x) => x.weekday === d)).map((d) => [cwEsc(wd.format(new Date((d + 3) * 86_400_000))), line(d)]))}`, "cw_st_rule");
  }
  /** The answers customers gave after a chat, from the cloud; empty until some came. */
  rated: readonly (number | null)[] = [];
  private ratedPart(): string {
    const R = CHAT_WORLD.team.rating, r = chatRatings(this.samples ? Array.from({ length: 46 }, (_, i) => (i % 3 === 2 ? null : [5, 4, 5, 3, 4, 5, 2, 4, 5, 1][i % 10]!)) : this.rated), top = Math.max(1, ...(r.scores ?? []));
    const list = r.scores ? `<ul class="bd-bars" role="list">${r.scores.map((n, i) => ({ n, i })).reverse().map(({ n, i }) => `<li class="bd-bar"><span class="bd-l">${cwEsc(this.t(`cw_rt_${i + 1}`))}</span><span class="bd-track" aria-hidden="true"><span class="bd-fill" style="inline-size:${Math.max(1, Math.round((n * 100) / top))}%"></span></span><span class="bd-v">${n}</span></li>`).join("")}</ul>` : `<p class="note">${cwEsc(this.t("cw_rt_few", { n: R.min_answers }))}</p>`;
    return this.section("cw_rt_title", `<p>${cwEsc(this.t("cw_rt_asked", { n: r.asked, m: r.answered }))}</p>${list}`, "cw_rt_rule");
  }
  private figuresPage(): string {
    const lang = this.c.lang(), days = CHAT_WORLD.team.figures.days, span = days.find((d) => String(d) === this.f["fgdays"]) ?? days[0], rows = this.samples ? this.sampleRows(this.c.now()) : this.rows(this.c.now()), end = (Math.floor(Math.max(this.c.now() + (this.samples ? 0 : this.c.inbox().calendars[0]!.offset), 0) / FG_DAY) + 1) * FG_DAY;
    const F = chatFigures(rows, end - span * FG_DAY, end), head = `${this.top("cht_figures")}${this.samples ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("of_sample_note"))}</span></p>` : ""}<div class="acl-form">${this.select("fgdays", "gl_col_period", days.map((d) => [String(d), this.t("so_days", { n: d })]))}</div>`;
    const sample = `<div class="acl-acts">${this.btn("fgsample", this.samples ? "of_grid_remove_short" : "so_load_sample")}</div>`, g = F.all, o = F.before; if (!g) return `${head}${this.section("cw_fg_count", `<p class="note">${cwEsc(this.t("cw_fg_start"))}</p>${sample}`)}${this.ratedPart()}`;
    const min = (n: number): string => cwEsc(this.t("sd_minutes", { n })), two = (word: string, f: (x: FigGroup) => string): string[] => [cwEsc(this.t(word)), f(g), o ? f(o) : "–"];
    const wd = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }), dm = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }), hh = (h: number): string => `${String(h).padStart(2, "0")}:00`, own = new Intl.DisplayNames([lang], { type: "language" });
    const all = this.section("cw_fg_count", this.table(["of_col_what", "fc_col_now", "cw_fg_before"], [two("cw_fg_count", (x) => String(x.chats)), two("cc_people", (x) => String(x.people)), two("sc_col_response", (x) => String(x.answered)), two("cw_fg_half", (x) => min(x.half)), two("cw_fg_most", (x) => min(x.most)), two("cw_fg_late", (x) => String(x.late))], [1, 2]).replace("of-stack cw-table", "cw-fig") + (this.samples ? sample : ""));
    const slow = this.section("cw_fg_slow", F.slots.length ? `<ul class="of-list">${F.slots.map((s) => `<li>${cwEsc(this.t("cw_fg_slot", { day: wd.format(new Date((s.weekday + 3) * 86_400_000)), time: `${hh(s.hour)}–${hh(s.hour + 1)}`, n: s.late, all: s.chats }))}</li>`).join("")}</ul>` : `<p class="note">${cwEsc(this.t(g.late ? "cw_fg_few" : "cw_fg_none"))}</p>`);
    const few = Object.values(F.hidden).some((n) => n > 0) ? `<p class="note">${cwEsc(this.t("cw_fg_few"))}</p>` : "";
    return `${head}${slow}${all}${this.ratedPart()}${this.staffPart(rows, Math.floor(end / FG_DAY) - 1, wd, hh)}${this.bars("cw_fg_day", F.day!, (i) => dm.format(new Date(F.day![i]!.key * 86_400_000)))}${this.bars("cw_fg_hour", F.hour!, (i) => hh(F.hour![i]!.key))}${this.kinds("cw_fg_channel", F.channel!, (k) => this.t(FG_CH[k] ?? "of_col_what"))}${this.kinds("fb_by_language", F.lang!.filter((x) => x.key), (k) => own.of(k) ?? k)}${few}`;
  }
  override act(a: string): boolean { if (a !== "of:cw:fgsample") return super.act(a); this.note = null; this.samples = !this.samples; return true; }
}
