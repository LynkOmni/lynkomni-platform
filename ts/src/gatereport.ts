/** The reports of a gate or a car park (master blueprint 90; claude/lynkomni-options-lynkgate.md piece 4): every passage searched, money by
 *  day, lane and way of paying, how full and how long, a report of every week, and telling everybody at the site something. The rules are
 *  ts/src/gatereportlive.ts and LiveGateAsks. Every table on the screen is the table in the file. Acts gx:…; typing data-field gx_…,
 *  choices data-pick gx_…; words ga_x_ (web/gate). */
import { GATE_RULES } from "./gate.generated.js";
import type { GtPassed, GtRes, GtWay, LiveGate } from "./gatelive.js";
import type { LiveGateAsks } from "./gatehomelive.js";
import type { GrFull, GrMoney, LiveGateReports } from "./gatereportlive.js";
import { noticeHtml } from "./errorbox.js";
import { deliverOutput, OUTPUT_KINDS, outputsHtml, type DocCell, type OutputKind } from "./outputs.js";

const GXR = GATE_RULES.reports, GX_DAY = 86_400, GX_PARTS = ["passages", "money", "full", "week", "tell"] as const, GX_FIX = 'data-order="fixed" data-why="most_used"', GX_TIME = 'data-order="fixed" data-why="time_size"';
type GxPart = (typeof GX_PARTS)[number];
const GX_WORD: Record<GxPart, string> = { passages: "ga_x_passages", money: "ga_x_money", full: "ga_x_full", week: "ga_st_weekly", tell: "ga_x_tell" };
const GX_HOW: Record<GtPassed["how"], string> = { held: "ga_x_h_held", pass: "ga_x_h_pass", account: "ga_x_h_account", ticket: "ga_x_h_ticket", paid: "ga_x_h_paid", exempt: "ga_x_h_exempt", person: "ga_r_by_hand", remote: "ga_x_h_remote", emergency: "ga_x_h_emergency" };
const GX_WAY: Record<GtWay, string> = { cash: "ga_x_w_cash", contactless: "ga_st_w_card", mobile_money: "ga_x_w_mobile", wallet: "ga_x_w_wallet", online: "ga_x_w_online" };
interface GxTable { title: string; head: string[]; rows: DocCell[][]; num: number[]; bar?: number[] }
export interface GxHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number, digits?: number) => string; money: (n: number) => string; decimals: () => number; clock: (s: number) => string; date: (s: number) => string; hours: (minute: number) => string; long: (minutes: number) => string; now: () => number; me: () => string; lane: (id: string) => string; staff: () => readonly { id: string; name: string }[]; dir: () => { lang: string; dir: "ltr" | "rtl" }; online: () => boolean; redraw: () => void;
  site: () => string; siteName: () => string; G: () => LiveGate; R: () => LiveGateReports; A: () => LiveGateAsks;
}
export function gateReports(h: GxHost) {
  const { t, esc } = h, F: Record<string, string> = {}, seen = new Set<string>(); let part: GxPart = "passages", span: "0" | "1" | "7" | "30" | "day" = "0", week = "", done = "", tellDays = 3, to = new Set<string>(), bad: { word: string; how: string; id: string } | null = null;
  const btn = (a: string, word: string, main = false): string => `<button type="button" class="${main ? "primary" : "secondary"}" data-act="gx:${a}">${esc(t(word))}</button>`, press = (a: string, words: string, on: boolean): string => `<button type="button" class="secondary" aria-pressed="${on}" data-act="gx:${a}">${esc(words)}</button>`;
  const group = (word: string, inside: string, order = GX_FIX): string => `<p>${esc(t(word))}</p><div class="acts" role="group" aria-label="${esc(t(word))}" ${order}>${inside}</div>`, card = (id: string, title: string, inside: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(title)}</h3>${inside}</section>`;
  const pick = (k: string, word: string, opts: readonly (readonly [string, string])[]): string => `<label class="field" for="gx_${k}"><span>${esc(t(word))}</span><select id="gx_${k}" data-pick="gx_${k}" ${GX_FIX}>${opts.map(([v, w]) => `<option value="${esc(v)}"${v === (F[k] ?? "") ? " selected" : ""}>${esc(w)}</option>`).join("")}</select></label>`;
  const err = (): string => (bad ? noticeHtml(t, { level: "error", text: t(bad.word), field: bad.id, how: t(bad.how) }) : ""), said = (): string => (done ? noticeHtml(t, { level: "success", text: done }) : "");
  const cell = (n: number): DocCell => ({ text: h.money(n), minor: n, decimals: h.decimals() }), text = (c: DocCell): string => (typeof c === "string" ? c : c.text);

  /** The chosen time, as days at the site. */
  function time(): { from: number; until: number } {
    const today = h.R().dayStart(h.now()), end = today + GX_DAY, m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(F["day"] ?? "");
    if (span === "day") { const d = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 1000 - h.G().offset : today; return { from: d, until: d + GX_DAY }; }
    return span === "0" ? { from: today, until: end } : span === "1" ? { from: today - GX_DAY, until: today } : { from: end - Number(span) * GX_DAY, until: end };
  }
  const when = (x: { from: number; until: number }): string => (x.until - x.from <= GX_DAY ? h.date(x.from) : `${h.date(x.from)} – ${h.date(x.until - 1)}`);
  const times = (): string => `${group("ga_st_days", ([["0", "ga_p_today"], ["1", "ga_x_yesterday"], ["7", "ga_x_d7"], ["30", "ga_x_d30"], ["day", "ga_h_other"]] as const).map(([v, w]) => press(`span:${v}`, t(w), span === v)).join(""), GX_TIME)}${span === "day" ? `<label class="field" for="gx_day"><span>${esc(t("ga_h_other"))}</span><input id="gx_day" type="date" data-pick="gx_day" max="${new Date((h.now() + h.G().offset) * 1000).toISOString().slice(0, 10)}" placeholder="${esc(h.date(h.now()))}" value="${esc(F["day"] ?? "")}"></label>` : ""}`;

  // ---- the tables: one shape for the screen and for every file
  function moneyTables(m: GrMoney): GxTable[] {
    const paid = [t("ga_r_openings"), t("ga_r_charged_all"), t("ga_r_taken_all")];
    return [{ title: t("ga_x_by_day"), head: [t("ga_h_c_day"), ...paid, t("ga_d_out")], num: [1, 2, 3, 4], rows: [...m.days.map((d): DocCell[] => [h.date(d.day), h.num(d.openings), cell(d.charged), cell(d.paid), cell(d.back)]), ...(m.days.length > 1 ? [[t("ga_x_total"), h.num(m.days.reduce((n, d) => n + d.openings, 0)), cell(m.charged), cell(m.paid), cell(m.back)] as DocCell[]] : [])] },
      { title: t("ga_x_by_lane"), head: [t("ga_x_lane"), ...paid], num: [1, 2, 3], rows: m.lanes.map((l) => [h.lane(l.lane), h.num(l.openings), cell(l.charged), cell(l.paid)]) },
      ...(m.ways.length ? [{ title: t("ga_x_by_way"), head: [t("ga_x_way"), t("ga_x_times"), t("ga_r_taken_all")], num: [1, 2], rows: m.ways.map((w): DocCell[] => [t(GX_WAY[w.way]), h.num(w.n), cell(w.paid)]) }] : [])];
  }
  function fullTables(f: GrFull): GxTable[] {
    const used = f.hours.filter((x) => x.most), a = used[0]?.hour ?? 0, z = used.at(-1)?.hour ?? -1, S = GXR.stay_min, long = (i: number): string => (i === 0 ? t("ga_x_under", { x: h.long(S[0]!) }) : i === S.length ? t("ga_x_over", { x: h.long(S[i - 1]!) }) : t("ga_x_between", { a: h.long(S[i - 1]!), b: h.long(S[i]!) }));
    return [...(used.length ? [{ title: t("ga_x_by_hour"), head: [t("ga_x_hour"), t("ga_x_usual"), t("ga_x_most")], num: [1, 2], bar: f.hours.slice(a, z + 1).map((x) => x.tenths / (f.most * 10)), rows: f.hours.slice(a, z + 1).map((x): DocCell[] => [h.hours(x.hour * 60), h.num(x.tenths / 10, 1), h.num(x.most)]) }] : []),
      ...(f.days.length > 1 ? [{ title: t("ga_x_by_day"), head: [t("ga_h_c_day"), t("ga_x_came"), t("ga_x_most")], num: [1, 2], rows: f.days.map((d): DocCell[] => [h.date(d.day), h.num(d.came), h.num(d.most)]) }] : []),
      ...(f.middle_s === null ? [] : [{ title: t("ga_x_stays"), head: [t("ga_x_stay"), t("ga_x_cars")], num: [1], bar: f.stays.map((n) => n / Math.max(...f.stays)), rows: f.stays.map((n, i): DocCell[] => [long(i), h.num(n)]) }])];
  }
  const minutes = (s: number): string => { const m = Math.max(1, Math.round(s / 60)); return m >= 60 ? h.long(Math.round(m / 6) * 6) : h.long(m); };
  function passageTable(): { table: GxTable; all: number; why: string } {
    const x = time(), r = h.R().passages({ site: h.site(), ...x, ...(F["text"]?.trim() ? { text: F["text"]! } : {}), ...(F["lane"] ? { lane: F["lane"]! } : {}), ...(F["how"] ? { how: F["how"] as GtPassed["how"] } : {}) }, h.me()), one = x.until - x.from <= GX_DAY, name = (id: string | null): string => h.staff().find((p) => p.id === id)?.name ?? "";
    return { all: r.all ?? 0, why: r.why ?? "", table: { title: t("ga_x_passages"), head: [t("ga_h_c_time"), t("ga_x_lane"), t("ga_x_who"), t("ga_x_how"), t("ga_r_charged_all"), t("ga_r_taken_all")], num: [4, 5], rows: (r.rows ?? []).map(({ p, who, mark }): DocCell[] => [one ? h.clock(p.t) : `${h.date(p.t)}, ${h.clock(p.t)}`, h.lane(p.lane), [who, mark ? `… ${mark}` : ""].filter(Boolean).join(" · ") || "–", [t(GX_HOW[p.how]), p.by ? name(p.by) : "", p.reason].filter(Boolean).join(" · "), p.price ? cell(p.price) : "–", p.paid ? cell(p.paid) : "–"]) } };
  }
  const table = (x: GxTable): string => `<div class="gx-wrap" tabindex="0" role="group" aria-label="${esc(x.title)}"><table class="gx-table"><caption>${esc(x.title)}</caption><thead><tr>${x.head.map((c, i) => `<th scope="col"${x.num.includes(i) ? ' class="n"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${x.rows.map((r, j) => `<tr>${r.map((c, i) => (i ? `<td${x.num.includes(i) ? ' class="n"' : ""}><bdi>${esc(text(c))}</bdi></td>` : `<th scope="row">${esc(text(c))}${x.bar ? `<span class="gx-bar" aria-hidden="true"><span style="inline-size:${Math.round((x.bar[j] ?? 0) * 100)}%"></span></span>` : ""}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`;
  const files = (): string => outputsHtml(t, esc, "gx:out");

  function shown(): { title: string; about: string[]; tables: GxTable[]; lines: string[] } {
    const x = time(), about = [h.siteName(), when(x)];
    if (part === "money") { const m = h.R().money(h.site(), x.from, x.until, h.me()).money; return { title: t("ga_x_money"), about, tables: m ? moneyTables(m) : [], lines: m?.apart ? [t("ga_x_apart", { amount: h.money(m.apart) })] : [] }; }
    if (part === "full") { const f = h.R().full(h.site(), x.from, x.until, h.me()).full; return { title: t("ga_x_full"), about, tables: f ? fullTables(f) : [], lines: f?.middle_s ? [t("ga_x_middle", { x: minutes(f.middle_s) })] : [] }; }
    if (part === "week") { const w = h.R().read(h.site(), h.me()).find((q) => q.id === week); return { title: t("ga_x_week_t"), about: [h.siteName(), w ? when(w) : ""], tables: w ? [...moneyTables(w.money), ...fullTables(w.full)] : [], lines: w?.full.middle_s ? [t("ga_x_middle", { x: minutes(w.full.middle_s) })] : [] }; }
    return { title: t("ga_x_passages"), about, tables: [passageTable().table], lines: [] };
  }
  function passagesHtml(): string {
    const L = h.G().lanes.filter((l) => l.site === h.site()), x = passageTable();
    return card("gx_p", t("ga_x_passages"), `${times()}<div class="two"><label class="field" for="gx_text"><span>${esc(t("ga_x_find"))}</span><input id="gx_text" data-field="gx_text" value="${esc(F["text"] ?? "")}" placeholder="LK 317 B" autocomplete="off"></label>${pick("lane", "ga_x_lane", [["", t("ga_r_all")], ...L.map((l) => [l.id, h.lane(l.id)] as const)])}${pick("how", "ga_x_how", [["", t("ga_x_every_how")], ...GATE_RULES.opened.map((k) => [k, t(GX_HOW[k])] as const)])}</div><div class="acts">${btn("find", "ga_st_find", true)}</div>
      <p role="status"><strong>${esc(t("ga_x_n", { n: h.num(x.all) }))}</strong></p>${x.all > GXR.rows_most ? `<p class="sub">${esc(t("ga_x_only", { n: h.num(GXR.rows_most) }))}</p>` : ""}${x.all ? `${table(x.table)}${files()}` : `<p class="sub">${esc(t("ga_x_none"))}</p>`}<p class="sub">${esc(t("ga_x_looked"))}</p>`);
  }
  function figuresHtml(): string {
    const x = shown(), some = x.tables.some((q) => q.rows.length), note = part === "full" ? `<p class="sub">${esc(t("ga_x_counts"))}</p>` : "";
    return card("gx_f", x.title, `${part === "week" ? `<p><strong>${esc(x.about[1] ?? "")}</strong></p><div class="acts">${btn("week:", "back")}</div>` : times()}${x.lines.map((l) => `<p>${esc(l)}</p>`).join("")}${some ? x.tables.map(table).join("") + files() : `<p class="sub">${esc(t("ga_x_none"))}</p>`}${note}`);
  }
  function weekHtml(): string {
    const R = h.R(), w = R.weekly[h.site()], L = R.read(h.site(), h.me()), may = h.staff().filter((p) => (GATE_RULES.roles.manage as readonly string[]).includes(h.G().people.find((q) => q.id === p.id)?.role ?? "")), name = (id: string): string => h.staff().find((p) => p.id === id)?.name ?? "";
    if (week && L.some((x) => x.id === week)) return figuresHtml();
    return `${said()}${card("gx_w", t("ga_st_weekly"), `${err()}<p>${esc(t("ga_x_w_how"))}</p>${w ? `<p>${esc(t("ga_st_told"))}: <bdi>${esc(w.to.map(name).join(", "))}</bdi></p><div class="acts">${btn("weekly:off", "ga_x_w_off")}</div>` : `<div id="gx_to">${group("ga_st_told", may.map((p) => press(`to:${p.id}`, p.name, to.has(p.id))).join(""))}</div><div class="acts">${btn("weekly:on", "ga_x_w_on", true)}</div>`}`)}
      ${L.length || w ? card("gx_l", t("ga_x_weeks"), L.length ? L.map((x) => `<div class="row"><div><strong>${esc(when(x))}</strong><span class="sub">${esc(`${t("ga_r_taken_all")}: ${h.money(x.money.paid)}`)}</span></div><button type="button" class="secondary" data-act="gx:week:${x.id}" aria-label="${esc(`${t("ga_x_show")}: ${when(x)}`)}">${esc(t("ga_x_show"))}</button></div>`).join("") : `<p class="sub">${esc(t("ga_x_w_first"))}</p>`) : ""}`;
  }
  function tellHtml(): string {
    const L = h.A().toldNow(h.site());
    return `${said()}${card("gx_t", t("ga_x_tell"), `${err()}<p class="sub">${esc(t("ga_x_tell_how"))}</p><label class="field" for="gx_tell"><span>${esc(t("ga_x_tell_what"))}</span><textarea id="gx_tell" data-field="gx_tell" data-draft="gate-tell" rows="3" maxlength="${GXR.tell_max}" placeholder="${esc(t("ga_x_tell_eg"))}">${esc(F["tell"] ?? "")}</textarea></label>${group("ga_st_long", GXR.tell_days.map((n) => press(`days:${n}`, t("ga_st_n_days", { n: h.num(n) }), tellDays === n)).join(""), GX_TIME)}<div class="acts"><button type="button" class="primary" data-act="gx:tell"${h.online() ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`}>${esc(t("ga_x_tell_go"))}</button></div>`)}
      ${L.length ? card("gx_n", t("ga_x_tell_now"), L.map((x) => `<div class="row"><div><strong><bdi>${esc(x.text)}</bdi></strong><span class="sub">${esc(t("ga_p_until", { date: h.date(x.until - 1) }))}</span></div><button type="button" class="secondary" data-act="gx:untell:${x.id}" aria-label="${esc(`${t("ga_st_remove")}: ${x.text}`)}">${esc(t("ga_st_remove"))}</button></div>`).join("")) : ""}`;
  }
  /** On the first screen: a new report of the week, for the people it is for. */
  const news = (): string => { const w = h.R().read(h.site(), h.me())[0]; return w && !seen.has(`${h.me()}:${w.id}`) && h.R().weekly[h.site()]?.to.includes(h.me()) ? `${noticeHtml(t, { level: "info", text: t("ga_x_w_ready", { x: when(w) }) })}<div class="acts">${btn(`week:${w.id}`, "ga_x_show", true)}</div>` : ""; };

  function act(k: string, v: string): boolean {
    bad = null; done = ""; const R = h.R(), G = h.site(), me = h.me(), ok = (r: GtRes, word: string, how: string, id: string): boolean => { if (!r.ok) bad = { word, how, id }; return r.ok; };
    if (k === "part") { part = v as GxPart; week = ""; }
    else if (k === "span") { span = v as typeof span; if (v !== "day") delete F["day"]; }
    else if (k === "week") { part = "week"; week = v; if (v) seen.add(`${me}:${v}`); return true; }
    else if (k === "to") { if (to.has(v)) to.delete(v); else to.add(v); }
    else if (k === "weekly") { if (ok(R.setWeekly(G, v === "on", [...to], me), "ga_st_last", "ga_x_w_who", "gx_to")) { done = t("ga_st_saved"); to = new Set(); } }
    else if (k === "days") tellDays = Number(v);
    else if (k === "tell") { if (ok(h.A().tell(G, F["tell"] ?? "", tellDays, me), "ga_x_tell_need", "ga_need_how", "gx_tell")) { delete F["tell"]; done = t("ga_x_tell_done"); } }
    else if (k === "untell") h.A().untell(v, me);
    else if (k === "out" && (OUTPUT_KINDS as readonly string[]).includes(v)) { const x = shown(), d = h.dir(); deliverOutput({ title: x.title, about: x.about.filter(Boolean), ...d, file: `${x.title} ${x.about.join(" ")}`, sections: [...x.tables.map((q) => ({ heading: q.title, table: { head: q.head, rows: q.rows, num: q.num } })), ...(x.lines.length ? [{ heading: "", lines: x.lines }] : [])] }, v as OutputKind); }
    return false;
  }
  return { act, news,
    /** Typing is kept; true when a choice must be drawn at once. */
    input: (key: string, value: string): boolean => { if (!key.startsWith("gx_")) return false; F[key.slice(3)] = value; return key === "gx_lane" || key === "gx_how" || key === "gx_day"; },
    html: (): string => `<h2>${esc(t("ga_x_t"))}</h2><div class="acts gs-parts" role="group" aria-label="${esc(t("ga_x_t"))}" ${GX_FIX}>${GX_PARTS.map((p) => press(`part:${p}`, t(GX_WORD[p]), part === p)).join("")}</div>${part === "passages" ? passagesHtml() : part === "week" ? weekHtml() : part === "tell" ? tellHtml() : figuresHtml()}`,
    clear: (): void => { part = "passages"; span = "0"; week = ""; bad = null; done = ""; for (const k of Object.keys(F)) delete F[k]; }, reset: (): void => { seen.clear(); } };
}
