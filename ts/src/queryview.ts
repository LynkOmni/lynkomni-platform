/** LynkQuery on screen: Home (three things this week), Website, Words, Rankings, Links and rivals, AI answers, Visitors, To approve and Set up (the person's own websites, words and files). Drawn only
 *  here, from the query engines; the same screen fits a phone, a tablet and a computer, by touch, mouse or keys, in light and dark. Words
 *  live in web/query (prefix qy_). The host binds data-qy (act:part) and data-qin (a field's name) and calls draw again. */
import { asciiDigits } from "./codefield.js";
import { QY_AUTO } from "./queryauto.js";
import { QUERY_REG } from "./query.generated.js";
import { qyCheck, qyChecksTotal, qyFacts, qyFirst, qyHealth } from "./querycheck.js";
import type { QyFinding } from "./querycheck.js";
import { QyClean, qyFault, qyForecast, qyGroups, qyJoin, qyNorm } from "./querywords.js";
import { qyDrop, qyVoice } from "./queryrank.js";
import { qyLinkGap, qyRescue } from "./querylinks.js";
import { qyParts100, qyShares } from "./queryrivals.js";
import type { QsWorld } from "./querysample.js";
import { deliverOutput, outputsHtml } from "./outputs.js";
import { qyFindTable, qyOpenFile, qyReadTable } from "./queryfile.js";
import type { QyTable } from "./queryfile.js";
import type { DocSection, OutDoc, OutputKind } from "./outputs.js";

export const QY_PAGES = ["home", "site", "words", "ranks", "links", "answers", "visitors", "approve", "setup"] as const;
export type QyPageId = typeof QY_PAGES[number];
export interface QyCtx { t: (k: string, v?: Record<string, string | number>) => string; num: (n: number) => string; money: (n: number) => string; day: (d: string) => string; /** The host has signed the person in and knows the connection: no sample switches on the screen. */ host?: boolean }
const qvEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A typed amount as whole minor units, or null; never a float. */
const qvCents = (s: string): number | null => { const m = /^(\d{1,9})(?:[.٫](\d{1,2}))?$/.exec(asciiDigits(s).trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null; };
/** An example address nobody owns, the same in every language. */
const QV_SITE = "my-bakery.example";
const qvApart = (x: string): string => `\u2066${x}\u2069`;
export class QueryView {
  page: QyPageId = "home"; who = "Ama"; f: Record<string, string> = { budget: "320", sales: "3", words: "", html: "", site: "", follow: "", rows: "" }; note: { ok: boolean; text: string } | null = null; private all = false; private own: { findings: QyFinding[]; asked: number; health: number | null } | null = null; private cleaned: QyClean | null = null; private table: QyTable | null = null;
  private c: QyCtx;
  // money and page addresses keep their own direction inside a right-to-left sentence
  // every number, also one written inside a translated sentence, is shown in the reader's own digits and grouping (never 3,000 beside 3.500)
  constructor(c: QyCtx, private w: QsWorld) {
    this.f["budget"] = c.num(320); this.f["sales"] = c.num(3);
    const own = (s: string): string => s.replace(/(?<![\w<.,])\d{1,3}(?:,\d{3})+(?!\w)|(?<![\w<.,])\d+(?!\w)/g, (x) => c.num(Number(x.replace(/,/g, ""))));
    this.c = { ...c, money: (n) => qvApart(c.money(n)), t: (k, v) => {
      const names = Object.keys(v ?? {}), whole = c.t(k, Object.fromEntries(names.map((x) => [x, `{${x}}`]))), said = k.startsWith("qy_") ? own(whole) : whole;
      return names.reduce((s, x) => s.split(`{${x}}`).join(typeof v![x] === "number" ? c.num(v![x] as number) : String(v![x])), said).replace(/\/rye/g, qvApart("/rye"));
    } };
  }
  /** This page's results as one document, from the very figures on the screen and in the reader's language; null when the page holds no result. */
  doc(lang: string, dir: "ltr" | "rtl"): OutDoc | null {
    const t = this.c.t, w = this.w, q = w.live, plain = (x: string): string => x.replace(/[\u2066\u2069]/g, ""), S: DocSection[] = [], add = (heading: string, head: string[], rows: string[][], num: number[] = []): void => { if (rows.length) S.push({ heading, table: { head: head.map((h) => t(`qy_h_${h}`)), rows: rows.map((r) => r.map(plain)), num } }); };
    const shares = (heading: string, l: { name: string; text: string }[]): void => { if (l.length) S.push({ heading, lines: l.map((x) => plain(`${x.name}: ${x.text}`)) }); };
    if (this.page === "home") { shares(t("qy_three"), (QY_AUTO.three_things(w.things) ?? []).map((x) => ({ name: t(x.what), text: t("qy_worth", { money: this.c.money(x.worth), n: x.minutes }) }))); shares(t("qy_fell"), this.fellBars()); }
    if (this.page === "site") add(t("qy_found", { n: this.c.num(w.findings.length) }), ["soon", "found", "do", "page"], w.findings.map((f) => { const [say, fix] = this.said(f); return [t(`qy_l_${f.level}`), f.count > 1 ? `${say} (${this.c.num(f.count)})` : say, fix, f.page]; }));
    if (this.page === "words") S.push({ heading: t("qy_searches"), table: { head: [t("qy_h_word"), t("qy_searches")], rows: w.words.map((x) => { const j = qyJoin(x.figs); return [x.word, j.state === "no_data" ? t("qy_no_data") : j.low === j.high ? this.c.num(j.low) : `${this.c.num(j.low)} – ${this.c.num(j.high)}`]; }), num: [1] } });
    if (this.page === "ranks") { const at = (x: number): string => (x ? this.c.num(x / 10) : t("qy_no_data")); add(t("qy_places"), ["word", "now", "before"], this.tracked().map((x) => [x.word, at(x.now), at(x.before)]), [1, 2]); }
    if (this.page === "links") { const { r, path, g, s } = this.linkFigures();
      shares(t("qy_rescue"), [...r.redirects.map((x) => ({ name: `${path(x.from)} → ${path(x.to)}`, text: t("qy_one_step") })), ...r.ask.map((x) => ({ name: path(x.from), text: t("qy_ask_you") }))]); shares(t("qy_gap"), g.map((x) => ({ name: x.site, text: x.rivals.join(", ") }))); shares(t("qy_market"), s.map((x) => ({ name: x.owner, text: this.pct(x.share_bp) }))); }
    if (this.page === "answers") { S.push({ heading: t("qy_wrong"), lines: [t("qy_wrong_1"), t("qy_wrong_2"), t("qy_wrong_3")].map(plain) }); shares(t("qy_named"), [{ name: t("qy_low"), text: this.pct(2_000) }, { name: t("qy_high"), text: this.pct(5_000) }]); }
    if (this.page === "visitors") { shares(t("qy_came"), this.visitBars("source")); shares(t("qy_devices"), this.visitBars("device")); for (const found of [false, true]) shares(t(found ? "qy_typed" : "qy_nothing_found"), q.searches(w.site, found).map((x) => ({ name: x.word, text: this.c.num(x.n) }))); }
    if (this.page === "setup") { S.push({ heading: t("qy_sites"), lines: q.mySites(this.who) }, { heading: t("qy_follow"), lines: q.followed(w.site) }); }
    if (this.page === "approve") add(t("qy_fixes"), ["page", "do", "state"], [...q.fixes.values()].map((x) => [x.page, `${t(`qy_f_${x.check}`)}: ${x.check === "search" ? t("qy_f_search") : x.after}`, x.reason ? `${t(`qy_st_${x.state}`)}: ${x.reason}` : t(`qy_st_${x.state}`)]));
    const title = `LynkQuery: ${t(`qy_p_${this.page}`)}`;
    return S.length ? { title, about: [w.site, this.c.day(w.today)], sections: S, lang, dir, file: `lynkquery-${w.site}-${this.page}` } : null;
  }
  /** Print, PDF, Word, Excel or CSV: "out:pdf" and the like. True when it was one of these. */
  out(a: string, lang: string, dir: "ltr" | "rtl"): boolean { if (!a.startsWith("out:")) return false; const d = this.doc(lang, dir); if (d) deliverOutput(d, a.slice(4) as OutputKind); return true; }
  /** The host's connection went or came back; the note says what that means. */
  line(on: boolean): void { if (this.w.live.online !== on) this.act("line"); }
  act(a: string): void {
    const [k, x = ""] = a.split(":"), q = this.w.live, t = this.c.t; this.note = null; const said = (r: { ok: boolean; why?: string }, ok: string): void => { this.note = r.ok ? { ok: true, text: t(ok) } : { ok: false, text: t(`qy_why_${r.why}`) }; };
    if (k === "go") { this.page = x as QyPageId; this.all = false; } else if (k === "who") this.who = x; else if (k === "all") this.all = !this.all;
    else if (k === "yes") said(q.approve(this.who, x), "qy_said_yes"); else if (k === "no") said(q.refuse(this.who, x, this.f[`why_${x}`] ?? ""), "qy_said_no"); else if (k === "live") said(q.goLive(this.who, x), "qy_said_live"); else if (k === "undo") said(q.undo(this.who, x), "qy_said_undone");
    else if (k === "line") { if (q.online) q.online = false; else q.back(); this.note = { ok: true, text: t(q.online ? "qy_online" : "qy_offline") }; }
    else if (k === "read") { const h = (this.f["html"] ?? "").trim(); if (!h) { this.own = null; this.note = { ok: false, text: t("qy_paste_first") }; return; } const p = qyFacts({ address: "https://your-page.example/", status: 200, hops: 0, headers: {}, html: h, ms: 0 }); for (const g of ["ms_first", "no_hsts", "no_csp", "no_nosniff", "no_frame_rule", "no_referrer", "no_permissions", "not_compressed", "no_cache"]) delete p.facts[g]; const r = qyCheck(p.facts, p.address, p.data); this.own = { findings: qyFirst(r.findings, () => 0), asked: r.asked, health: qyHealth([r]) }; }
    else if (k === "clean") { const c = new QyClean(); (this.f["words"] ?? "").split("\n").forEach((l, i) => c.add("typed", i + 1, l)); this.cleaned = c; }
    else if (k === "task") { const f = this.w.findings[Number(x)]; if (!f) return; const [, fix] = this.said(f), about = this.about(f), who = this.who, make = () => q.toTask(who, `${fix}: ${f.page}`, about); if (q.online) said(make(), "qy_said_task"); else { q.later("send_fix", about, make); this.note = { ok: true, text: t("qy_waits") }; } }
    else if (k === "site") { const r = q.addSite(this.who, (this.f["site"] ?? "").trim()); said(r, "qy_said_site"); if (r.ok) this.f["site"] = ""; }
    else if (k === "follow") { const l = (this.f["follow"] ?? "").split("\n").filter((v) => qyFault(v) === null); if (!l.length) { this.note = { ok: false, text: t("qy_why_words") }; return; } const r = q.follow(this.who, this.w.site, l); if (!r.ok) { said(r, ""); return; } this.join(l.map(qyNorm).filter((v) => q.followed(this.w.site).includes(v)).map((v) => [v, null])); this.note = { ok: r.full === 0, text: t("qy_said_follow", { a: r.added, b: r.full }) }; if (!r.full) this.f["follow"] = ""; }
    else if (k === "rows") this.found(this.f["rows"] ?? "");
    else if (k === "bring" && this.table) { if (!["owner", "manager", "staff"].includes(q.role(this.who) ?? "")) { said({ ok: false, why: "not_allowed" }, ""); return; } const g = qyReadTable(this.table).good; this.join([...g]); this.table = null; this.f["rows"] = ""; this.note = { ok: true, text: t("qy_said_file", { n: g.size }) }; }
  }
  /** A chosen file: CSV, tab-separated or Excel, read on this device. */
  async file(b: Uint8Array): Promise<void> { this.note = null; const x = await qyOpenFile(b); if (x === null) { this.table = null; this.note = { ok: false, text: this.c.t("qy_why_file") }; } else this.found(x); }
  private found(x: string | string[][]): void { this.table = qyFindTable(x); if (!this.table) this.note = { ok: false, text: this.c.t("qy_why_file") }; }
  /** The person's choice of the word column or the searches column. */
  column(which: "word" | "count", i: number): void { if (this.table && i >= 0 && i < this.table.head.length) this.table[which] = i; }
  /** Words with the figures of the person's own file join the list; an older figure of the same file kind is replaced, never added up. */
  private join(l: [string, number | null][]): void { const w = this.w, at = new Map(w.words.map((x) => [qyNorm(x.word), x])); for (const [word, n] of l) { let x = at.get(word); if (!x) { x = { word, figs: [], click_bp: 0, price: 0, now: 0, before: 0, results: [] }; w.words.push(x); at.set(word, x); } if (n !== null) x.figs = [...x.figs.filter((f) => f.source !== "planner_file"), { source: "planner_file", value: n, day: w.today }]; } }
  private about(f: QyFinding): string { return [f.id, f.type ?? "", f.part ?? "", f.page].join("|"); }
  private btn(act: string, label: string, kind = "soft", more = ""): string { return `<button type="button" class="qv-btn ${kind}" data-qy="${qvEsc(act)}"${more}>${qvEsc(label)}</button>`; }
  private card(title: string, body: string, sub = ""): string { return `<section class="qv-card"><h2>${qvEsc(title)}</h2>${sub ? `<p class="qv-sub">${qvEsc(sub)}</p>` : ""}${body}</section>`; }
  /** A check's own words, or the shared words for page data and AI readers. */
  private said(f: QyFinding): [string, string] { const t = this.c.t; return f.type ? [t("qy_d_s", { type: f.type, part: f.part! }), t("qy_d_f", { part: f.part! })] : f.part ? [t("qy_ai_s", { part: f.part }), t("qy_ai_f")] : [t(`qc_${f.id}_s`), t(`qc_${f.id}_f`)]; }
  private finding(f: QyFinding): string { const t = this.c.t, [say, fix] = this.said(f), p = f.page.startsWith("https://your-page") ? "" : new URL(f.page).pathname; return `<li class="qv-row qv-find"><span class="qv-lvl ${f.level}">${qvEsc(t(`qy_l_${f.level}`))}</span><span class="qv-main"><b>${qvEsc(say)}${f.count > 1 ? ` (${this.c.num(f.count)})` : ""}</b><span>${qvEsc(fix)}</span></span>${p ? `<code>${qvEsc(p)}</code>` : ""}${p && this.w.live.hasTasks ? (this.w.live.tasked(this.about(f)) ? `<span class="qv-lvl low">${qvEsc(t("qy_in_task"))}</span>` : this.btn(`task:${this.w.findings.indexOf(f)}`, t("qy_to_task"), "soft", ` aria-label="${qvEsc(`${t("qy_to_task")}: ${fix}`)}"`)) : ""}</li>`; }
  private bars(l: { name: string; bp: number; text: string }[]): string { return `<ul class="qv-bars">${l.map((x) => `<li><span>${qvEsc(x.name)}</span><b>${qvEsc(x.text)}</b><i style="inline-size:${Math.max(1, Math.round(x.bp / 100))}%"></i></li>`).join("")}</ul>`; }
  private pct(bp: number): string { return `${this.c.num(bp / 100)}%`; }
  draw(): string {
    const t = this.c.t, q = this.w.live, wait = [...q.fixes.values()].filter((x) => x.state === "draft").length;
    return `<div class="qv"><header class="qv-head"><div><p class="qv-name">LynkQuery</p><p class="qv-sub">${qvEsc(t("qy_plain"))}</p></div>${this.c.host ? "" : this.btn("line", t(q.online ? "qy_go_offline" : "qy_go_online"))}</header>
<nav class="qv-nav tabs" aria-label="${qvEsc(t("qy_menu"))}" data-order="fixed" data-why="most_used">${QY_PAGES.map((p) => `<button type="button" data-qy="go:${p}"${p === this.page ? ` aria-current="page"` : ""}>${qvEsc(t(`qy_p_${p}`))}${p === "approve" && wait ? ` <span class="qv-n">${this.c.num(wait)}</span>` : ""}</button>`).join("")}</nav>
${this.note ? `<p class="qv-note ${this.note.ok ? "ok" : "bad"}" role="status">${qvEsc(this.note.text)}</p>` : ""}<main class="qv-page" id="qv-page">${this[this.page]()}${this.c.host && this.doc("en", "ltr") ? outputsHtml((k) => t(k), qvEsc, "out", "qv-btn soft").replace(/data-act=/g, "data-qy=") : ""}</main></div>`;
  }
  private home(): string {
    const t = this.c.t, w = this.w, l = QY_AUTO.three_things(w.things) ?? [], go: Record<string, QyPageId> = { fix: "approve", write: "words", link: "links", advert: "words", answer: "answers" };
    return `<div class="qv-cols">${this.card(t("qy_three"), `<ol class="qv-three">${l.map((x) => `<li><b>${qvEsc(t(x.what))}</b><span>${qvEsc(t("qy_worth", { money: this.c.money(x.worth), n: x.minutes }))}</span>${this.btn(`go:${go[x.kind]}`, t("qy_open"), "main")}</li>`).join("")}</ol>`, t("qy_three_sub"))}
${this.card(t("qy_health"), `<p class="qv-big">${w.health === null ? qvEsc(t("qy_no_data")) : `${this.c.num(w.health)}<small>/${this.c.num(100)}</small>`}</p><p class="qv-sub">${qvEsc(t("qy_health_sub", { n: this.c.num(w.findings.length), all: qyChecksTotal() }))}</p>${this.btn("go:site", t("qy_see_all"))}`)}${this.fell()}</div>`;
  }
  private fellBars(): { name: string; bp: number; text: string }[] { return qyDrop(this.w.drop).causes.map((c) => ({ name: this.c.t(`qy_c_${c.cause}`), bp: c.share_bp, text: `${this.pct(c.share_bp)} · ${this.c.num(c.lost)}` })); }
  private fell(): string { const t = this.c.t; return this.card(t("qy_fell"), this.bars(this.fellBars()), t("qy_fell_sub", { n: this.c.num(qyDrop(this.w.drop).lost) })); }
  private site(): string {
    const t = this.c.t, w = this.w, show = this.all ? w.findings : w.findings.slice(0, 6), o = this.own;
    return `${this.card(t("qy_found", { n: this.c.num(w.findings.length) }), `<ul class="qv-list">${show.map((f) => this.finding(f)).join("")}</ul>${this.btn("all", t(this.all ? "qy_fewer" : "qy_see_all"))}`, t("qy_found_sub", { p: w.pages.length, n: this.c.num(w.asked) }))}
${this.card(t("qy_try"), `<label class="qv-field"><span>${qvEsc(t("qy_try_label"))}</span><textarea id="qin-html" data-in="qin-html" data-qin="html" aria-label="${qvEsc(t("qy_try_label"))}" data-draft="query:html" rows="5" spellcheck="false" placeholder="${qvEsc(t("qy_try_hint"))}">${qvEsc(this.f["html"])}</textarea></label>${this.btn("read", t("qy_try_do"), "main")}${o ? `<p class="qv-big">${this.c.num(o.health ?? 0)}<small>/${this.c.num(100)}</small></p><p class="qv-sub">${qvEsc(t("qy_try_got", { n: o.findings.length, all: o.asked }))}</p><ul class="qv-list">${o.findings.map((f) => this.finding(f)).join("")}</ul>` : ""}`, t("qy_try_sub"))}`;
  }
  private words(): string {
    const t = this.c.t, w = this.w, plan = w.words.filter((x) => x.figs.length && x.price > 0).map((x) => ({ word: x.word, searches: Math.min(...x.figs.map((f) => f.value)), click_bp: x.click_bp, price: x.price })), b = qvCents(this.f["budget"] ?? ""), sold = asciiDigits(this.f["sales"] ?? "").trim(), s = /^\d{1,2}$/.test(sold) ? Number(sold) : null, fc = b !== null && s !== null ? qyForecast(plan, s * 100, b) : null, g = qyGroups(w.words.filter((x) => x.results.length).map((x) => ({ word: x.word, demand: Math.max(0, ...x.figs.map((f) => f.value)), results: x.results })));
    const rows = w.words.slice(0, this.all ? 500 : 12).map((x) => { const j = qyJoin(x.figs); return `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${j.state === "no_data" ? "" : j.parts.map((p) => `${qvEsc(t(`qy_s_${p.source}`))}: ${this.c.num(p.value)}, ${qvEsc(this.c.day(p.day))}`).join("<br>")}</span></span><strong>${j.state === "no_data" ? qvEsc(t("qy_no_data")) : j.low === j.high ? this.c.num(j.low) : `${this.c.num(j.low)} – ${this.c.num(j.high)}`}</strong></li>`; }).join("");
    const c = this.cleaned; return `<div class="qv-cols">${this.card(t("qy_searches"), `<ul class="qv-list">${rows}</ul>${w.words.length > 12 ? this.btn("all", t(this.all ? "qy_fewer" : "qy_see_all")) : ""}`, t("qy_searches_sub"))}
${this.card(t("qy_forecast"), `<div class="qv-two"><label class="qv-field"><span>${qvEsc(t("qy_budget"))}</span><input inputmode="decimal" id="qin-budget" data-in="qin-budget" data-qin="budget" aria-label="${qvEsc(t("qy_budget"))}" value="${qvEsc(this.f["budget"])}" placeholder="${this.c.num(320)}"></label><label class="qv-field"><span>${qvEsc(t("qy_sales"))}</span><input inputmode="numeric" id="qin-sales" data-in="qin-sales" data-qin="sales" aria-label="${qvEsc(t("qy_sales"))}" value="${qvEsc(this.f["sales"])}" placeholder="${this.c.num(3)}"></label></div>${this.btn("sum", t("qy_work_out"), "main")}${fc ? `<dl class="qv-dl"><div><dt>${qvEsc(t("qy_clicks"))}</dt><dd>${this.c.num(fc.clicks)}</dd></div><div><dt>${qvEsc(t("qy_cost"))}</dt><dd>${this.c.money(fc.cost)}</dd></div><div><dt>${qvEsc(t("qy_orders"))}</dt><dd>${this.c.num(fc.orders)}</dd></div><div><dt>${qvEsc(t("qy_each"))}</dt><dd>${fc.per_order === null ? qvEsc(t("qy_no_data")) : this.c.money(fc.per_order)}</dd></div></dl><p class="qv-sub">${qvEsc(t("qy_estimate", { a: this.c.num(fc.low_clicks), b: this.c.num(fc.high_clicks) }))}</p>` : `<p class="qv-note bad">${qvEsc(t("qy_whole"))}</p>`}`, t("qy_forecast_sub"))}
${this.card(t("qy_groups"), `<ul class="qv-list">${g.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.head)}</b><span>${x.words.length > 1 ? qvEsc(t("qy_with", { w: x.words.slice(1).join(", ") })) : qvEsc(t("qy_alone"))}</span></span></li>`).join("")}</ul>`, t("qy_groups_sub"))}
${this.card(t("qy_clean"), `<label class="qv-field"><span>${qvEsc(t("qy_clean_label"))}</span><textarea id="qin-words" data-in="qin-words" data-qin="words" aria-label="${qvEsc(t("qy_clean_label"))}" data-draft="query:words" rows="5" placeholder="${qvEsc(t("qy_clean_hint"))}">${qvEsc(this.f["words"])}</textarea></label>${this.btn("clean", t("qy_clean_do"), "main")}${c ? `<p class="qv-sub">${qvEsc(t("qy_clean_got", { a: c.rows, b: c.kept.size, c: c.removed.length }))}</p><ul class="qv-list">${[...c.kept.keys()].slice(0, 50).map((x) => `<li class="qv-row"><b>${qvEsc(x)}</b></li>`).join("")}${c.removed.slice(0, 50).map((r) => `<li class="qv-row"><span class="qv-lvl low">${qvEsc(t("qy_row", { n: r.row }))}</span><span>${qvEsc(t(`qy_r_${r.reason}`))}</span></li>`).join("")}</ul>` : ""}`, t("qy_clean_sub"))}</div>`;
  }
  private ranks(): string {
    const t = this.c.t, v = qyVoice([{ word: "bread kigali", mine: 300, all: 1_000 }, { word: "birthday cake kigali", mine: 200, all: 2_000 }, { word: "rye bread", mine: 0, all: 500 }])!, p = (x: number): string => (x ? this.c.num(x / 10) : t("qy_no_data"));
    return `<div class="qv-cols">${this.card(t("qy_places"), `<ul class="qv-list">${this.tracked().slice(0, 500).map((x) => { const d = x.before - x.now; return `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b><span>${qvEsc(!x.now ? "" : d === 0 ? t("qy_same") : t(d > 0 ? "qy_up" : "qy_down", { a: p(x.before) }))}</span></span><strong>${qvEsc(p(x.now))}</strong></li>`; }).join("")}</ul>`, t("qy_places_sub"))}${this.card(t("qy_voice"), `<p class="qv-big">${this.pct(v.bp)}</p><p class="qv-sub">${qvEsc(v.working.replace(/\d+/g, (n) => this.c.num(Number(n))))}</p>`, t("qy_voice_sub"))}${this.fell()}</div>`;
  }
  /** Only the words the business follows have a place in search. */
  private tracked(): QsWorld["words"] { const l = new Set(this.w.live.followed(this.w.site)); return this.w.words.filter((x) => l.has(qyNorm(x.word))); }
  private linkFigures() {
    const r = qyRescue([{ address: "https://amas-bread.example/old/rye", linking: 14, visits: 30 }, { address: "https://amas-bread.example/old/cakes.html", linking: 5, visits: 9 }, { address: "https://amas-bread.example/summer-fair", linking: 3, visits: 0 }], this.w.pages.map((p) => ({ address: p.address, title: p.title }))), path = (a: string): string => new URL(a).pathname;
    const g = qyLinkGap(new Set(["city-news.example"]), { "Good Oven": ["city-news.example", "food-map.example", "visit-kigali.example"], "Sun Bakery": ["food-map.example", "visit-kigali.example"], "Hill Bread": ["food-map.example", "school-board.example"] }), s = qyShares([{ site: "good-oven.example", owner: "Good Oven", visits: 5_200 }, { site: "good-oven-cakes.example", owner: "Good Oven", visits: 1_300 }, { site: "amas-bread.example", owner: "Ama's Bread", visits: 2_600 }, { site: "sun.example", owner: "Sun Bakery", visits: 1_900 }]);
    return { r, path, g, s };
  }
  private links(): string {
    const t = this.c.t, { r, path, g, s } = this.linkFigures();
    return `<div class="qv-cols">${this.card(t("qy_rescue"), `<ul class="qv-list">${r.redirects.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(`${path(x.from)} → ${path(x.to)}`))}</b><span>${qvEsc(t("qy_one_step"))}</span></span></li>`).join("")}${r.ask.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(path(x.from)))}</b><span>${qvEsc(t("qy_ask_you"))}</span></span></li>`).join("")}</ul>`, t("qy_rescue_sub"))}${this.card(t("qy_gap"), `<ul class="qv-list">${g.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.site)}</b><span>${qvEsc(x.rivals.join(", "))}</span></span></li>`).join("")}</ul>`, t("qy_gap_sub", { n: QUERY_REG.links.gap_rivals }))}${this.card(t("qy_market"), this.bars(s.map((x) => ({ name: x.owner, bp: x.share_bp, text: this.pct(x.share_bp) }))), t("qy_market_sub"))}</div>`;
  }
  private answers(): string {
    const t = this.c.t; return `<div class="qv-cols">${this.card(t("qy_wrong"), `<ul class="qv-list"><li class="qv-row"><span class="qv-main"><b>${qvEsc(t("qy_wrong_1"))}</b><span>${qvEsc(t("qy_wrong_2"))}</span><span>${qvEsc(t("qy_wrong_3"))}</span></span></li></ul>`, t("qy_wrong_sub"))}${this.card(t("qy_named"), this.bars([{ name: t("qy_low"), bp: 2_000, text: this.pct(2_000) }, { name: t("qy_high"), bp: 5_000, text: this.pct(5_000) }]), t("qy_named_sub"))}</div>`;
  }
  private visitBars(by: "source" | "device"): { name: string; bp: number; text: string }[] { const t = this.c.t, q = this.w.live, s = this.w.site; const l = Object.entries(q.visitsOf(s, by)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), all = l.reduce((n, x) => n + x[1], 0), p = qyParts100(l.map((x) => x[1])); return all ? l.map(([k, n], i) => ({ name: t(`qy_v_${k}`), bp: p[i]!, text: `${this.pct(p[i]!)} · ${this.c.num(n)}` })) : []; }
  private visitors(): string {
    const t = this.c.t, q = this.w.live, s = this.w.site, bars = (by: "source" | "device") => this.visitBars(by);;
    const list = (found: boolean): string => { const l = q.searches(s, found); return l.length ? `<ul class="qv-list">${l.map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(x.word)}</b></span><strong>${this.c.num(x.n)}</strong></li>`).join("")}</ul>` : `<p>${qvEsc(t("qy_no_data"))}</p>`; };
    const at = "https://" + t("qy_your_address"), code = `<script defer src="${at}/lynk.js" data-to="${at}" data-count><\/script>\n<lynk-search></lynk-search>`;
    return `<div class="qv-cols">${this.card(t("qy_came"), this.bars(bars("source")), t("qy_came_sub"))}${this.card(t("qy_nothing_found"), list(false), t("qy_nothing_found_sub"))}${this.card(t("qy_typed"), list(true), t("qy_typed_sub"))}${this.card(t("qy_devices"), this.bars(bars("device")))}${this.card(t("qy_add"), `<pre class="qv-code" tabindex="0" aria-label="${qvEsc(t("qy_add_code"))}">${qvEsc(code)}</pre>`, t("qy_add_sub"))}</div>`;
  }
  private approve(): string {
    const t = this.c.t, q = this.w.live;
    return `${this.c.host ? "" : `<div class="qv-who" role="group" aria-label="${qvEsc(t("qy_you_are"))}"><span>${qvEsc(t("qy_you_are"))}</span>${["Ama", "Joel", "Keza"].map((p) => `<button type="button" data-qy="who:${p}" aria-pressed="${p === this.who}">${p}, ${qvEsc(t(`qy_role_${q.role(p)}`))}</button>`).join("")}</div>`}${this.card(t("qy_fixes"), `<ul class="qv-list">${[...q.fixes.values()].map((x) => `<li class="qv-fix"><b>${qvEsc(t(`qy_f_${x.check}`))} <code>${qvEsc(new URL(x.page).pathname)}</code></b><p>${x.before ? `<s>${qvEsc(x.check === "search" ? t("qy_c_hidden") : x.before)}</s>` : `<span class="qv-sub">${qvEsc(t("qy_nothing"))}</span>`}</p><p>${qvEsc(x.check === "search" ? t("qy_f_search") : x.after)}</p><p class="qv-sub">${qvEsc(t("qy_by", { who: x.by }))} · ${qvEsc(t(`qy_st_${x.state}`))}${x.reason ? `: ${qvEsc(x.reason)}` : ""}</p>${x.state === "draft" ? `<label class="qv-field"><span>${qvEsc(t("qy_why_no"))}</span><input id="qin-why_${x.id}" data-in="qin-why_${x.id}" data-qin="why_${x.id}" aria-label="${qvEsc(t("qy_why_no"))}" value="${qvEsc(this.f[`why_${x.id}`] ?? "")}" placeholder="${qvEsc(t("qy_why_no_hint"))}"></label><div class="qv-acts">${this.btn(`yes:${x.id}`, t("qy_yes"), "main")}${this.btn(`no:${x.id}`, t("qy_no"))}</div>` : x.state === "approved" ? this.btn(`live:${x.id}`, t("qy_put_live"), "main") : x.state === "live" ? this.btn(`undo:${x.id}`, t("qy_undo")) : ""}</li>`).join("")}</ul>`, t("qy_fixes_sub"))}`;
  }
  /** The person's own websites, words and files, and what is left on the plan. */
  private setup(): string {
    const t = this.c.t, q = this.w.live, w = this.w, l = q.left(), T = this.table, r = T ? qyReadTable(T) : null, n = q.followed(w.site), field = (id: string, label: string, hint: string, lines = 0): string => `<label class="qv-field"><span>${qvEsc(label)}</span>${lines ? `<textarea rows="${lines}" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" data-draft="query:${id}" aria-label="${qvEsc(label)}" placeholder="${qvEsc(hint)}">${qvEsc(this.f[id])}</textarea>` : `<input type="url" inputmode="url" autocapitalize="none" dir="ltr" id="qin-${id}" data-in="qin-${id}" data-qin="${id}" aria-label="${qvEsc(label)}" value="${qvEsc(this.f[id])}" placeholder="${qvEsc(hint)}">`}</label>`;
    const pick = (which: "word" | "count", label: string): string => `<label class="qv-field"><span>${qvEsc(label)}</span><select id="qin-${which}" data-qcol="${which}" aria-label="${qvEsc(label)}">${T!.head.map((h, i) => `<option value="${i}"${i === T![which] ? " selected" : ""}>${qvEsc(h)}</option>`).join("")}</select></label>`;
    return `<div class="qv-cols">${this.card(t("qy_sites"), `<ul class="qv-list">${q.mySites(this.who).map((x) => `<li class="qv-row"><span class="qv-main"><b>${qvEsc(qvApart(x))}</b></span>${x === w.site ? "" : `<span class="qv-lvl low">${qvEsc(t("qy_site_new"))}</span>`}</li>`).join("")}</ul>${field("site", t("qy_site_label"), QV_SITE)}${this.btn("site", t("qy_site_add"), "main")}`)}
${this.card(t("qy_follow"), `<p class="qv-sub">${n.length ? qvEsc(n.slice(0, 12).join(", ")) + (n.length > 12 ? " …" : "") : qvEsc(t("qy_no_data"))}</p>${field("follow", t("qy_clean_label"), t("qy_clean_hint"), 4)}${this.btn("follow", t("qy_follow_do"), "main")}`, t("qy_follow_sub"))}
${this.card(t("qy_file"), `<div class="qv-pick"><input type="file" id="qin-file" data-qfile aria-label="${qvEsc(t("qy_file_pick"))}" accept=".csv,.tsv,.txt,.xlsx"><label class="qv-btn soft" for="qin-file">${qvEsc(t("qy_file_pick"))}</label></div>${field("rows", t("qy_file_rows"), t("qy_file_hint"), 4)}${this.btn("rows", t("qy_file_check"), T ? "soft" : "main")}${T && r ? `<div class="qv-two">${pick("word", t("qy_col_word"))}${pick("count", t("qy_col_count"))}</div><p class="qv-sub">${qvEsc(t("qy_file_got", { a: r.rows, b: r.good.size, c: r.out.length }))}</p>${r.out.length ? `<ul class="qv-list">${r.out.slice(0, 20).map((o) => `<li class="qv-row"><span class="qv-lvl low">${qvEsc(t("qy_row", { n: o.at }))}</span><span>${qvEsc(t(`qy_r_${o.why}`))}</span></li>`).join("")}</ul>` : ""}${r.good.size ? this.btn("bring", t("qy_file_do"), "main") : ""}` : ""}`, t("qy_file_sub"))}
${this.card(t("qy_left"), `<dl class="qv-dl">${([["qy_left_sites", l.sites], ["qy_left_words", l.keywords], ["qy_left_pages", l.pages], ["qy_left_reports", l.reports]] as const).map(([a, b]) => `<div><dt>${qvEsc(t(a))}</dt><dd>${this.c.num(b)}</dd></div>`).join("")}</dl>`)}</div>`;
  }
}
