/** LynkMotion's Lines and timetables page (section 13): stops, lines and departures, what is wrong with them, publishing by a second person,
 *  what is next at a stop, and the open feed for map apps in and out, drawn from ts/src/linefeed.ts only. The host is ts/src/coachview.ts.
 *  Words: dv_l_ in web/office. */
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { LiveLineBook, tfBoard, tfEvery, tfFiles, tfProblems, tfRead } from "./linefeed.js";
import type { TfBook, TfKind, TfRun, TfWhy, TfWrong } from "./linefeed.js";
import type { MoRes } from "./motionlive.js";
import { saveFile, zip } from "./outputs.js";
import { stUnzip } from "./statements.js";

export interface TvHost {
  t: (k: string, v?: Record<string, string | number>) => string; who: () => string; boss: () => boolean; people: () => { id: string; role: string }[]; now: () => number; zone: () => string; company: () => string; lang: () => string;
  top: (page: string) => string; said: (r: MoRes, word?: string) => boolean; tell: (ok: boolean, text: string, how?: string) => void;
}
const tmvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TMV_KIND: Record<TfKind, string> = { bus: "ln_k_bus", tram: "dv_l_tram", metro: "dv_l_metro", rail: "dv_l_train", ferry: "pp_t_boat_ferry" }, TMV_WEEK: Record<string, readonly [string, readonly number[]]> = { all: ["tc_y_d7", [0, 1, 2, 3, 4, 5, 6]], week: ["tc_y_d5", [0, 1, 2, 3, 4]], end: ["bo_closed_weekend", [5, 6]] };
const TMV_WHY: Record<TfWhy, string> = { missing: "dv_l_w_missing", twice: "dv_l_w_twice", unknown: "dv_l_w_unknown", times: "dv_l_w_times", calls: "dv_l_w_calls", days: "dv_l_w_days", place: "dv_l_w_place", words: "dv_l_w_words", too_fast: "dv_l_w_fast", too_many: "of_issue_too_many_rows", zone: "gl_why_time_zone", link: "dp_why_url_https", kind: "dv_l_w_kind" };
const TMV_FILE: Record<TfWrong["file"], string> = { agency: "dv_l_agency", stops: "dv_l_stops", routes: "dv_l_lines", calendar: "prp_days", trips: "dv_l_runs", stop_times: "dv_l_runs" };
const tmvClock = (s: string): number | null => { const m = /^(\d{1,2}):([0-5]\d)$/.exec(s.trim()); return m && Number(m[1]) < 30 ? Number(m[1]) * 3600 + Number(m[2]) * 60 : null; }, tmvDeg = (s: string): number | null => { const m = /^(-?\d{1,3})(?:[.,](\d{1,6}))?$/.exec(s.trim()); return m ? (Number(m[1]) * 1_000_000 + (m[1]!.startsWith("-") ? -1 : 1) * Number((m[2] ?? "").padEnd(6, "0"))) : null; };
const TMV_SHOWN = 12;

export class TimetableView {
  f: Record<string, string> = {}; book!: TfBook; L!: LiveLineBook; private stops!: DataGrid; private lines!: DataGrid; private badS: string[] = []; private badL: string[] = [];
  constructor(private h: TvHost) { this.fresh(); }
  fresh(): void {
    this.f = {}; this.book = { agency: { name: "", url: "", tz: "", lang: "" }, stops: [], lines: [], services: [], runs: [] }; this.L = new LiveLineBook(this.h.people(), () => this.h.now()); this.badS = []; this.badL = [];
    this.stops = new DataGrid("ls", this.stopCols()); this.lines = new DataGrid("ll", this.lineCols());
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private stopCols(): GridCol[] { return [{ key: "name", label: "crl_f_name", kind: "text", hint: "dv_l_eg" }, { key: "lat", label: "dv_l_lat", kind: "text", eg: "4.050000" }, { key: "lon", label: "dv_l_lon", kind: "text", eg: "9.700000" }, { key: "free", label: "dv_l_ramp", kind: "choice", options: [["", this.t("dv_l_nobody")], ["yes", this.t("acl_yes")], ["no", this.t("acl_no")]] }]; }
  private lineCols(): GridCol[] { return [{ key: "short", label: "so_col_no", kind: "text", eg: "4" }, { key: "name", label: "crl_f_name", kind: "text" }, { key: "kind", label: "crl_f_kind", kind: "choice", options: (Object.keys(TMV_KIND) as TfKind[]).map((k) => [k, this.t(TMV_KIND[k])] as [string, string]) }]; }
  private grid(which: "ls" | "ll"): DataGrid { const was = which === "ls" ? this.stops : this.lines, g = new DataGrid(which, which === "ls" ? this.stopCols() : this.lineCols(), 0); g.rows = was.rows; if (!g.rows.length) g.reset(2); (g as unknown as { pasted: string }).pasted = (was as unknown as { pasted: string }).pasted ?? ""; if (which === "ls") this.stops = g; else this.lines = g; return g; }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:dv:lv:${tmvEsc(act)}">${tmvEsc(this.t(word))}</button>`; }
  private val(key: string): string { return this.f[key] ?? ({ aname: this.book.agency.name || this.h.company(), aurl: this.book.agency.url, atz: this.book.agency.tz || this.h.zone() } as Record<string, string>)[key] ?? ""; }
  private field(key: string, label: string, eg: string): string { return `<label class="of-field" for="tm${key}"><span>${tmvEsc(this.t(label))}</span><input id="tm${key}" data-in="of:dv:lv:f:${key}" autocomplete="off" value="${tmvEsc(this.val(key))}" placeholder="${tmvEsc(this.t("of_grid_eg", { x: eg }))}"></label>`; }
  private pick(key: string, opts: readonly [string, string][]): string { return opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; }
  private select(key: string, label: string, opts: readonly [string, string][]): string { const v = this.pick(key, opts); return `<label class="of-field" for="tm${key}"><span>${tmvEsc(this.t(label))}</span><select id="tm${key}" data-in="of:dv:lv:f:${key}">${opts.map(([a, b]) => `<option value="${tmvEsc(a)}"${a === v ? " selected" : ""}>${tmvEsc(b)}</option>`).join("")}</select></label>`; }
  private section(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${tmvEsc(this.t(title))}</h2>${rule ? `<p class="note">${tmvEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private rows(all: readonly string[]): string { return all.length ? `<ul class="rows">${all.slice(0, TMV_SHOWN).join("")}</ul>${all.length > TMV_SHOWN ? `<p class="note">${tmvEsc(this.t("dv_l_more", { n: all.length - TMV_SHOWN }))}</p>` : ""}` : `<p class="note">${tmvEsc(this.t("sd_none"))}</p>`; }
  private row(name: string, note: string, side = ""): string { return `<li><span><div><strong><bdi>${tmvEsc(name)}</bdi></strong>${note ? `<br><span class="note">${note}</span>` : ""}</div></span>${side ? `<span class="acl-acts">${side}</span>` : ""}</li>`; }
  private count(b: TfBook): string { return this.t("dv_l_got", { stops: b.stops.length, lines: b.lines.length, runs: b.runs.length }); }
  private day(): string { return new Intl.DateTimeFormat("en-CA", { timeZone: this.L.on("9999-12-31")?.agency.tz || this.h.zone() || "UTC" }).format(this.h.now() * 1000); }

  draw(page: string): string {
    const top = this.h.top(page), b = this.book, boss = this.h.boss();
    if (!boss) return top + this.boardPart();
    const agency = this.section("dv_l_agency", `<div class="acl-form">${this.field("aname", "crl_f_name", "Sample City Lines")}${this.field("aurl", "gw_slug", "https://lines.example.com")}${this.field("atz", "crl_f_tz", "Africa/Douala")}</div>`);
    const stops = this.section("dv_l_stops", `${this.rows(b.stops.map((s) => this.row(s.name, s.step_free === null ? "" : tmvEsc(`${this.t("dv_l_ramp")}: ${this.t(s.step_free ? "acl_yes" : "acl_no")}`))))}${this.grid("ls").html(this.t, tmvEsc, "of:dv:lv:grid", this.badS)}<div class="acl-acts">${this.btn("stops", "acl_save")}</div>`);
    const lines = this.section("dv_l_lines", `${this.rows(b.lines.map((l) => this.row(l.short, `<bdi>${tmvEsc(l.name)}</bdi> · ${tmvEsc(this.t(TMV_KIND[l.kind] ?? "dv_l_w_kind"))}`)))}${this.grid("ll").html(this.t, tmvEsc, "of:dv:lv:grid", this.badL)}<div class="acl-acts">${this.btn("lines", "acl_save")}</div>`);
    return `${top}${this.boardPart()}${stops}${lines}${this.runs()}${agency}${this.publish()}${this.feed()}`;
  }
  private runs(): string {
    const b = this.book, all = [...new Map(b.runs.map((r) => [`${r.line}|${r.service}|${r.calls.map((c) => c.stop).join()}`, r])).entries()].map(([k, r]) => { const same = b.runs.filter((x) => `${x.line}|${x.service}|${x.calls.map((c) => c.stop).join()}` === k); return this.row(`${b.lines.find((l) => l.id === r.line)?.short ?? "?"} → ${r.head}`, tmvEsc(this.t("dv_l_n_runs", { n: same.length })), this.btn(`drop:${b.runs.indexOf(r)}`, "dv_l_take_out")); });
    const form = !b.lines.length || b.stops.length < 2 ? "" : `<div class="acl-form">${this.select("rline", "of_col_line", b.lines.map((l) => [l.id, l.short]))}${this.field("rcalls", "dv_l_where", `${b.stops[0]!.name} 0, ${b.stops[1]!.name} 5`)}${this.field("rfirst", "dv_l_first", "06:00")}${this.field("rlast", "dv_l_last", "22:00")}${this.field("revery", "dv_l_every", "20")}${this.select("rweek", "prp_days", Object.entries(TMV_WEEK).map(([k, v]) => [k, this.t(v[0])]))}${this.field("rfrom", "sc_f_from", this.day())}${this.field("rto", "sc_f_to", `${this.day().slice(0, 4)}-12-31`)}</div><div class="acl-acts">${this.btn("runs", "fw_add")}</div>`;
    return this.section("dv_l_runs", `${this.rows(all)}${form}`);
  }
  private wrongHtml(w: readonly TfWrong[]): string { return w.length ? `<ul class="rows">${w.slice(0, TMV_SHOWN).map((x) => this.row(`${this.t(TMV_FILE[x.file])}${x.id ? ` · ${this.nameOf(x)}` : ""}`, tmvEsc(this.t(TMV_WHY[x.why])))).join("")}</ul>${w.length > TMV_SHOWN ? `<p class="note">${tmvEsc(this.t("dv_l_more", { n: w.length - TMV_SHOWN }))}</p>` : ""}` : ""; }
  private nameOf(x: TfWrong): string { const b = this.book; return x.file === "stops" ? b.stops.find((s) => s.id === x.id)?.name ?? x.id : x.file === "routes" ? b.lines.find((l) => l.id === x.id)?.short ?? x.id : x.file === "calendar" ? b.services.find((c) => c.id === x.id)?.from ?? x.id : ((r) => (r ? `${b.lines.find((l) => l.id === r.line)?.short ?? "?"} → ${r.head}` : x.id))(b.runs.find((r) => r.id === x.id)); }
  private publish(): string {
    const w = this.book.runs.length ? tfProblems(this.current()) : [], who = this.h.who();
    const all = [...this.L.versions].reverse().map((v) => this.row(v.from, tmvEsc(`${this.count(v.book)} · ${this.t(v.published ? "fw_state_published" : "gl_reopen_waiting")}`), v.published ? this.btn(`feed:${v.n}`, "dv_l_feed") : v.by !== who ? this.btn(`publish:${v.n}`, "fw_publish", "primary") : ""));
    const bad = w.length ? `${noticeHtml(this.t, { level: "warning", text: this.t("dv_l_fix"), how: this.t("wf_fix") })}${this.wrongHtml(w)}` : "";
    return this.section("fw_publish", `${this.rows(all)}${bad}${this.book.runs.length ? `<div class="acl-form">${this.field("pfrom", "ts_col_start", this.day())}</div><div class="acl-acts">${this.btn("send", "dv_l_send", "primary")}</div>` : ""}`, "dv_l_rule");
  }
  private feed(): string { return this.section("dv_l_read", `<div class="acl-form"><label class="of-field" for="tmFile"><span>${tmvEsc(this.t("gl_f_file"))}</span><input id="tmFile" type="file" data-file="of:lv:feed" accept=".zip"></label></div>`, "dv_l_read_rule"); }
  private boardPart(): string {
    const b = this.L.on(this.day()); if (!b) return this.section("dv_l_board", this.h.boss() ? `<p class="note">${tmvEsc(this.t("dv_l_none"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>` : `<p class="note">${tmvEsc(this.t("dv_l_none"))}</p>`);
    const at = this.select("bstop", "dv_l_stop", b.stops.map((s) => [s.id, s.name])), clock = (ms: number): string => new Intl.DateTimeFormat("en-GB", { timeZone: b.agency.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
    const next = tfBoard(b, this.pick("bstop", b.stops.map((s) => [s.id, s.name])), this.h.now()).filter((x) => x.way === "out" && x.planned >= this.h.now() * 1000);
    return this.section("dv_l_board", `<div class="acl-form">${at}</div>${this.rows(next.slice(0, 6).map((x) => this.row(`${x.line} → ${x.place}`, "", `<strong><bdi dir="ltr">${clock(x.planned)}</bdi></strong>`)))}`);
  }
  /** What is being written, with the company as typed now. */
  private current(): TfBook { return { ...this.book, agency: { name: this.val("aname").trim(), url: this.val("aurl").trim(), tz: this.val("atz").trim(), lang: this.book.agency.lang || this.h.lang() } }; }
  private id(p: string, has: (id: string) => boolean): string { let n = 1; while (has(`${p}${n}`)) n++; return `${p}${n}`; }

  act(p: string[]): boolean {
    const k = p[0]!, v = p[1] ?? "", b = this.book, f = this.f, by = this.h.who();
    if (k === "grid") { const n = this.grid(p[1] === "ls" ? "ls" : "ll").act(p.slice(1).join(":")); if (n > 0) this.h.tell(true, this.t("of_grid_added", { n })); return true; }
    if (k === "sample") { this.sample(); return true; }
    if (!this.h.boss()) { this.h.said({ ok: false, why: "not_allowed" }); return true; }
    if (k === "stops") {
      const keep: Record<string, string>[] = [], why: string[] = []; let good = 0;
      for (const r of this.grid("ls").filled()) { const name = (r["name"] ?? "").trim(), la = tmvDeg(r["lat"] ?? ""), lo = tmvDeg(r["lon"] ?? ""), bad = !name ? "dv_l_w_missing" : b.stops.some((s) => s.name.toLowerCase() === name.toLowerCase()) ? "dv_l_w_twice" : la === null || lo === null || Math.abs(la) > 90_000_000 || Math.abs(lo) > 180_000_000 ? "dv_l_w_place" : /[@,]/.test(name) ? "dv_l_w_words" : null; if (bad) { keep.push(r); why.push(bad); } else { good++; b.stops.push({ id: this.id("S", (x) => b.stops.some((s) => s.id === x)), name, place: [la!, lo!], step_free: r["free"] === "yes" ? true : r["free"] === "no" ? false : null }); } }
      this.stops.rows = keep; this.badS = why; this.saved(good, why.length);
    } else if (k === "lines") {
      const keep: Record<string, string>[] = [], why: string[] = []; let good = 0;
      for (const r of this.grid("ll").filled()) { const short = (r["short"] ?? "").trim(), bad = !short ? "dv_l_w_missing" : b.lines.some((l) => l.short === short) ? "dv_l_w_twice" : null; if (bad) { keep.push(r); why.push(bad); } else { good++; b.lines.push({ id: this.id("L", (x) => b.lines.some((l) => l.id === x)), short, name: (r["name"] ?? "").trim() || short, kind: (r["kind"] || "bus") as TfKind }); } }
      this.lines.rows = keep; this.badL = why; this.saved(good, why.length);
    } else if (k === "runs") this.addRuns();
    else if (k === "drop") { const r = b.runs[Number(v)]; if (r) { const same = (x: TfRun): boolean => x.line === r.line && x.service === r.service && x.calls.map((c) => c.stop).join() === r.calls.map((c) => c.stop).join(); b.runs = b.runs.filter((x) => !same(x)); b.services = b.services.filter((c) => b.runs.some((x) => x.service === c.id)); } }
    else if (k === "send") {
      const cur = this.current(), w = tfProblems(cur), from = (f["pfrom"] ?? "").trim() || this.day(); if (w.length) { this.h.tell(false, this.t("dv_l_fix")); return true; }
      const r = this.L.write(cur, from, by); if (r.ok) this.h.tell(true, this.t("gl_reopen_waiting")); else this.h.tell(false, this.t(r.why === "day" ? "of_issue_bad_date" : "sd_why_state"));
    } else if (k === "publish") { const r = this.L.publish(Number(v), by); if (r.ok) this.h.tell(true, this.t("sd_ok_published")); else this.h.tell(false, this.t(r.why === "day" ? "dv_l_past" : r.why === "same_person" ? "so_why_own" : "sd_why_state")); }
    else if (k === "feed") { const x = this.L.versions.find((q) => q.n === Number(v)); if (x?.published) saveFile("gtfs.zip", "application/zip", zip(tfFiles(x.book, `${x.from}-${x.n}`))); }
    else return false;
    return true;
  }
  private saved(good: number, bad: number): void { if (!good && !bad) this.h.tell(false, this.t("dv_l_w_missing")); else this.h.tell(!bad, `${good ? this.t("acl_rows_saved", { n: good }) : ""} ${bad ? this.t("crl_rows_to_fix", { n: bad }) : ""}`.trim()); }
  private addRuns(): void {
    const b = this.book, f = this.f, line = this.pick("rline", b.lines.map((l) => [l.id, l.short])), names = [...b.stops].sort((x, y) => y.name.length - x.name.length), first = tmvClock(f["rfirst"] ?? ""), last = tmvClock(f["rlast"] ?? ""), from = (f["rfrom"] ?? "").trim() || this.day(), to = (f["rto"] ?? "").trim() || `${this.day().slice(0, 4)}-12-31`;
    const calls = (f["rcalls"] ?? "").split(/[,;،、，]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(.*\S)\s+(\d{1,4})$/u.exec(x), s = m && names.find((n) => n.name.toLowerCase() === m[1]!.toLowerCase()); return s ? { stop: s.id, min: Number(m![2]) } : null; });
    if (calls.length < 2 || calls.some((c) => !c)) { this.h.tell(false, this.t("dv_l_w_unknown"), `${this.t("dv_l_where")}: ${b.stops.slice(0, 2).map((s, i) => `${s.name} ${i * 5}`).join(", ")}`); return; }
    if (first === null || last === null) { this.h.tell(false, this.t("dv_why_time")); return; }
    const days = TMV_WEEK[this.pick("rweek", Object.keys(TMV_WEEK).map((k) => [k, k]))]![1], same = b.services.find((c) => c.from === from && c.to === to && c.days.join() === days.join() && !c.added.length && !c.removed.length), svc = same ?? { id: this.id("D", (x) => b.services.some((c) => c.id === x)), days: [...days], from, to, added: [], removed: [] };
    const list = calls as { stop: string; min: number }[], head = b.stops.find((s) => s.id === list.at(-1)!.stop)!.name, runs = tfEvery({ id: `${this.id("R", (x) => b.runs.some((r) => r.id.startsWith(`${x}-`)))}`, line, service: svc.id, head, calls: list, first, last: last < first ? last + 86_400 : last, every_min: Number((f["revery"] ?? "").trim() || NaN) });
    if (!runs) { this.h.tell(false, this.t("dv_l_w_times")); return; }
    if (!same) b.services.push(svc); b.runs.push(...runs); for (const k of ["rcalls", "rfirst", "rlast", "revery"]) delete f[k]; this.h.tell(true, this.t("dv_l_n_runs", { n: runs.length }));
  }
  /** A feed from another system: it takes the place of what was being written, and what is wrong in it is listed. */
  async file(bytes: Uint8Array): Promise<void> {
    if (!this.h.boss()) { this.h.said({ ok: false, why: "not_allowed" }); return; }
    try {
      const got = await stUnzip(bytes, (n) => /^[a-z_]+\.txt$/.test(n)); if (!got["stops.txt"] || !got["trips.txt"] || !got["stop_times.txt"]) throw new Error("not_a_feed");
      const r = tfRead(got); this.book = r.book; for (const k of ["aname", "aurl", "atz"]) delete this.f[k]; this.h.tell(!r.wrong.length, r.wrong.length ? this.t("dv_l_fix") : this.count(r.book));
    } catch { this.h.tell(false, this.t("dv_l_not_feed"), this.t("dv_l_read_rule")); }
  }
  input(k: string, value: string): boolean { if (k.startsWith("grid:")) { const g = k.slice(5); this.grid(g.startsWith("ls") ? "ls" : "ll").input(g, value); return false; } if (!k.startsWith("f:")) return false; this.f[k.slice(2)] = value; return k === "f:bstop"; }
  /** A bus line and a ferry of a small invented town, published. */
  sample(): void {
    const S = (id: string, name: string, lat: number, lon: number, step_free: boolean | null): TfBook["stops"][number] => ({ id, name, place: [lat, lon], step_free }), day = this.day(), y = Number(day.slice(0, 4)), svc = { id: "D1", days: [0, 1, 2, 3, 4, 5, 6], from: `${y}-01-01`, to: `${y + 1}-12-31`, added: [], removed: [] };
    const way = (id: string, line: string, head: string, calls: readonly [string, number][], first: number, last: number, every_min: number): TfRun[] => tfEvery({ id, line, service: "D1", head, calls: calls.map(([stop, min]) => ({ stop, min })), first: first * 3600, last: last * 3600, every_min })!;
    this.book = { agency: { name: this.h.company() || "Sample City Lines", url: "https://lines.example.com", tz: this.h.zone() || "UTC", lang: this.h.lang() }, stops: [S("S1", "Harbour", 4_050_000, 9_690_000, true), S("S2", "Market", 4_058_000, 9_700_000, true), S("S3", "Hill", 4_070_000, 9_712_000, false), S("S4", "Island", 4_020_000, 9_640_000, null)],
      lines: [{ id: "L1", short: "4", name: "Harbour to Hill", kind: "bus" }, { id: "L2", short: "F1", name: "Island ferry", kind: "ferry" }], services: [svc],
      runs: [...way("R1", "L1", "Hill", [["S1", 0], ["S2", 6], ["S3", 14]], 5, 23, 15), ...way("R2", "L1", "Harbour", [["S3", 0], ["S2", 8], ["S1", 14]], 5, 23, 15), ...way("R3", "L2", "Island", [["S1", 0], ["S4", 25]], 6, 20, 60), ...way("R4", "L2", "Harbour", [["S4", 0], ["S1", 25]], 6, 20, 60)] };
    this.L = new LiveLineBook(this.h.people(), () => this.h.now()); const w = this.L.write(this.book, day, "grace"); if (w.n) this.L.publish(w.n, "eric"); this.f = {};
  }
}
