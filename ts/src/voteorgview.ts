/** LynkVote's organiser pages (VOTE UPDATE 68.14, build section 14) on the owner's computer and in the Business app: the votes and live
 *  turnout, setting a vote up with everything looked at before it opens, the voters, the trustees, voting sheets, the count and the result.
 *  The rules are ts/src/voteorg.ts and votedesk.ts; no choice of any voter is ever shown. Words: web/office (prefix vg_); acts: of:vg:… */
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { DESK, vgKey, vgStops } from "./votedesk.js";
import type { VgFound } from "./votedesk.js";
import { LiveElections, voBallot } from "./voteorg.js";
import { VoteAsks } from "./voteaskview.js";
import type { VaLook } from "./voteaskview.js";
import { VS_EXAMPLES, VS_FIELDS, vsCopy, vsExample, vsRead, vsSecond, vsVoters } from "./votestart.js";
import type { VsExample, VsField, VsFile } from "./votestart.js";
import { readXlsx, splitCsv } from "./statements.js";
import { vtBallotHtml } from "./voteview.js";
import { vbStanding } from "./voteballot.js";
import { vvLook, vvOrder } from "./votevoter.js";
import type { VvBallot } from "./votevoter.js";
import type { VgElection, VgPaper, VgResult, VgRow, VgSetup } from "./voteorg.js";

type VgT = (k: string, v?: Record<string, string | number>) => string;
export interface VgCtx { t: VgT; icon: (id: string) => string; today: string; lang: () => string }
export const VG_PAGES = ["vg_votes", "vg_setup", "vg_voters", "vg_trustees", "vg_sheets", "vg_count"] as const;
export type VgPage = (typeof VG_PAGES)[number];
const VG_STAFF = [["olga", "Olga", "owner"], ["paul", "Paul", "manager"], ["vic", "Vic", "staff"]] as const, VG_DAY = 86400, VG_LAWS = ["association", "cooperative", "nonprofit", "school", "faith", "public_body", "company", "union"] as const;
const VG_STATE: Record<VgElection["state"], string> = { set_up: "of_state_draft", ready: "mq_l_ready", open: "vg_s_open", closed: "bu_o_closed", counted: "vg_s_counted", certified: "vg_s_official" };
/** What was found before the opening: the word, and whether its number is a share, a number of people, or a majority's name. */
const VG_NO: Record<string, string> = { role: "mq_n_role", title: "vg_n_title", dates: "vg_n_dates", quorum: "vg_n_number", seats: "vg_n_number", few_choices: "vg_f_few_choices", empty_roll: "vg_f_empty_roll", few_trustees: "vg_n_trustees", many_trustees: "vg_n_trustees", key_first: "vg_n_first", roll_first: "vg_n_first", not_ready: "vg_n_first", no_phones: "vg_n_no_phones", phone_one_choice: "vg_f_phone_one_choice", same_giver: "vg_f_same_giver", one_maker: "vg_n_one_maker", sheets_many: "vg_n_sheets_many", sheets_made: "vg_n_sheets_made", no_sheet: "vg_n_no_sheet", sheet_given: "vg_n_sheet_given", not_on_roll: "vg_n_not_on_roll", still_open: "vg_n_still_open", more_trustees: "vg_n_more_trustees", two_people: "mq_n_same", own_vote: "vg_n_own", show_title: "vg_n_show_title", show_long: "vg_n_show_long", show_video: "vg_n_show_video", show_number: "vg_n_show_long", many_questions: "vg_n_many_questions", costs: "vg_n_costs", sheet_shares: "vg_n_sheet_shares", earlier: "vg_n_earlier", reason: "vg_n_reason", part_wrong: "vg_n_part_wrong" };
const vgEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const VG_COLS: Record<VsField, string> = { ref: "acl_f_ref", name: "crl_f_name", contact: "vg_c_contact", group: "of_group", weight: "vg_c_weight" };
const VG_YESNO = ["yes", "no", "abstain"] as const, VG_SAY: Record<string, string> = { yes: "acl_yes", no: "acl_no", abstain: "vg_abstain" };

/** The sample: an association with three votes: one open, one ended and waiting for its trustees, one not ready yet. */
export function vgSample(E: LiveElections, now: number, t: VgT): string {
  const N = ["Amina", "Ben", "Chloé", "Daniel", "Esther", "Farid", "Grace", "Hugo", "Ines", "Jonas", "Kofi", "Lina", "Marc", "Nadia", "Omar", "Petra", "Rosa", "Simon", "Tara", "Umar", "Vera", "Will", "Yara"], roll = (n: number): VgRow[] => N.slice(0, n).map((name, i) => ({ ref: `M${i + 1}`, name, contact: `m${i + 1}@example.org`, group: t(i < 12 ? "vg_x_north" : "vg_x_south"), weight: 1 }));
  const S = (x: Partial<VgSetup>): VgSetup => ({ title: t("vg_x_chair"), method: "plurality", choices: ["Ama K.", "Bola O.", "Chidi N."], seats: 1, blank: true, again: false, pressure: true, majority: "simple", quorum_bp: 5000, opens: now - VG_DAY, closes: now + 2 * VG_DAY, phones: true, ...x }), mk = (s: VgSetup): string => { const r = E.create("owner", "Olga", s); return "id" in r ? r.id : ""; }; E.setLaw("association");
  const run = (id: string, n: number, votes: readonly (readonly number[] | readonly (readonly number[])[])[]): void => { E.addVoters(id, "owner", roll(n)); E.setTrustees(id, "owner", ["Rita", "Samuel", "Tomas"]); E.lockRoll(id, "owner"); [1, 2, 3].forEach((i) => E.makePart(id, i)); E.test(id, "owner"); E.open(id, "owner", E.votes.get(id)!.opens); votes.forEach((x, i) => E.sampleVote(id, `M${((i * 5) % n) + 1}`, x)); };
  const a = mk(S({})); run(a, 23, [[1, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0], [0, 0, 1]]);
  const b = mk(S({ title: t("vg_x_year"), method: "yes_no", choices: [...VG_YESNO], blank: false, more: [{ method: "approval", candidates: [t("vg_x_hall"), t("vg_x_library"), t("vg_x_garden")], least: 1, most: 2 }], show: [{ title: t("vg_x_fee"), words: t("vg_x_words") }, { title: t("vg_x_two"), order: "alphabet" }], phones: false, pressure: false, opens: now - 4 * VG_DAY, closes: now - 2 * VG_DAY })); run(b, 12, [[[1, 0, 0], [1, 1, 0]], [[1, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[1, 0, 0], [0, 1, 1]], [[0, 1, 0], [1, 0, 0]], [[0, 1, 0], [0, 1, 1]], [[0, 0, 1], [0, 1, 0]]]); E.close(b, "owner", now);
  const c = mk(S({ title: t("vg_x_board"), method: "stv", choices: ["Ama K.", "Rita", "Chidi N.", "Dina S."], seats: 2, blank: false, opens: now + 5 * VG_DAY, closes: now + 8 * VG_DAY, quorum_bp: null })); E.addVoters(c, "owner", [...roll(9), { ref: "M10", name: "Zoe", contact: "", group: "", weight: 1 }]); E.setTrustees(c, "owner", ["Rita", "Samuel", "Tomas"]); return a;
}

/** A sample voter's answer that the question allows: one name, as many as asked, an order, or numbers. */
export function vgAnswer(q: { method: string; candidates: readonly string[]; least?: number | null; most?: number | null; top?: number | null; points?: number | null }, at: number): number[] {
  const n = q.candidates.length, p = at % n, far = (c: number): number => (c - p + n) % n, b = voBallot(q.method), many = Math.min(q.most || n, Math.max(q.least || 1, 1 + (at % 2))); if (b === "choose") return q.candidates.map((_, c) => (c === p ? 1 : 0)); if (b === "approve") return q.candidates.map((_, c) => (far(c) < many ? 1 : 0));
  if (b === "rank") { const last = q.most || n; return q.candidates.map((_, c) => (far(c) < last ? far(c) + 1 : 0)); } if (b === "points") { const have = q.points || n; return q.candidates.map((_, c) => (far(c) === 0 ? have - Math.floor(have / 3) : far(c) === 1 ? Math.floor(have / 3) : 0)); }
  const top = q.top || (b === "credits" ? 3 : 5); return q.candidates.map((_, c) => (b === "credits" ? (far(c) === 0 ? 2 : far(c) === 1 ? 1 : 0) : Math.max(0, top - far(c))));
}

export class VoteOrgView {
  sampleOn = false; private E = new LiveElections(); private vgWho = "olga"; private vgAt = ""; private vgNote: { ok: boolean; text: string } | null = null; private vgF: Record<string, string> = {}; private vgPapers: VgPaper[] = []; private vgSkip = 0; private vgTested: number[] | null = null; private vgBad: (string | null)[] = []; private vgNew = false; private vgDraw = "";
  private vgGrid = this.vgFresh(); private asks = new VoteAsks(this.askLook()); private vgStart = ""; private vgBase: Omit<VgSetup, "opens" | "closes"> | null = null; private vgFile: VsFile | null = null; private vgFileBad = false; private vgSee = false;
  constructor(private readonly c: VgCtx) {}
  private askLook(): VaLook { return { t: (k, v) => this.t(k, v), e: vgEsc, int: (n) => this.int(n), btn: (a, w, c, n) => this.btn(a, w, c, n), acts: (...x) => this.acts(...x), icon: (id) => this.c.icon(id), part: (title, body, rule = "") => `<section class="of-form" data-form><h2>${vgEsc(title)}</h2>${rule ? `<p class="note">${vgEsc(this.t(rule))}</p>` : ""}${body}</section>` }; }
  /** A picture or a paper chosen under Set up a vote. */
  file(key: string, f: File, draw: () => void): boolean { if (key === "of:vg:roll") { void this.roll(f).then(draw); return true; } if (!key.startsWith("of:vg:q:")) return false; this.asks.file(key.slice(8), f, draw); return true; }
  /** A list of voters in Excel, CSV or text: read here, never sent anywhere before the organiser has looked at it. */
  private async roll(f: File): Promise<void> {
    const b = new Uint8Array(await f.arrayBuffer()); let rows: string[][] = []; try { rows = b[0] === 0x50 && b[1] === 0x4b ? await readXlsx(b) : splitCsv(new TextDecoder().decode(b).replace(/^\ufeff/, "")); } catch { rows = []; }
    this.vgFile = vsRead(f.name, rows, Object.fromEntries(VS_FIELDS.map((k) => [k, this.t(VG_COLS[k])]))); this.vgFileBad = !this.vgFile; this.vgNote = null;
  }
  get live(): LiveElections { return this.E; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private vgFresh(): DataGrid { return new DataGrid("vgr", [{ key: "ref", label: "acl_f_ref", kind: "text", eg: "M24" }, { key: "name", label: "crl_f_name", kind: "text", eg: "Zara" }, { key: "contact", label: "vg_c_contact", kind: "text", eg: "zara@example.org" }, { key: "group", label: "of_group", kind: "text", eg: "2" }, { key: "weight", label: "vg_c_weight", kind: "text", eg: "1" }], 2, { weight: "1" }); }
  private get now(): number { return Date.parse(`${this.c.today}T12:00:00Z`) / 1000 + this.vgSkip; }
  private get role(): string { return VG_STAFF.find(([id]) => id === this.vgWho)![2]; }
  private get by(): string { return VG_STAFF.find(([id]) => id === this.vgWho)![1]; }
  private get v(): VgElection | null { return this.E.votes.get(this.vgAt) ?? null; }
  private when = (s: number): string => new Intl.DateTimeFormat(this.c.lang(), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(s * 1000);
  private pct = (bp: number): string => new Intl.NumberFormat(this.c.lang(), { style: "percent", maximumFractionDigits: 2 }).format(bp / 10000);
  private int = (n: number): string => new Intl.NumberFormat(this.c.lang()).format(n);
  loadSample(): void { this.E = new LiveElections(); this.vgAt = vgSample(this.E, Date.parse(`${this.c.today}T12:00:00Z`) / 1000, this.t); this.vgSkip = 0; this.sampleOn = true; this.reset(); }
  reset(): void { this.vgNote = null; this.vgF = {}; this.vgPapers = []; this.vgTested = null; this.vgBad = []; this.vgNew = false; this.vgGrid = this.vgFresh(); this.asks.forget(); this.vgStart = ""; this.vgBase = null; this.vgFile = null; this.vgFileBad = false; this.vgSee = false; }
  /** Another screen's button or a check opens one of the sample's votes: 0 open, 1 ended, 2 not ready. */
  pick(n: number): void { this.reset(); this.vgAt = [...this.E.votes.keys()][n] ?? this.vgAt; }

  private btn(a: string, w: string, cls = "secondary", name = ""): string { return `<button type="button" class="${cls}"${/^(later|make|give)$/.test(a) ? " data-send" : ""} data-act="of:vg:${vgEsc(a)}"${name ? ` aria-label="${vgEsc(`${this.t(w)}: ${name}`)}"` : ""}>${vgEsc(this.t(w))}</button>`; }
  private acts(...x: string[]): string { const l = x.filter(Boolean); return l.length ? `<div class="acl-acts">${l.join("")}</div>` : ""; }
  private part(title: string, body: string, rule = ""): string { return `<section class="of-form" data-form><h2>${vgEsc(this.t(title))}</h2>${rule ? `<p class="note">${vgEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private table(head: readonly string[], rows: readonly (readonly string[])[], num: readonly number[] = []): string { const h = head.map((x) => this.t(x)), n = (i: number): string => (num.includes(i) ? ' class="of-num"' : ""); return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th scope="col"${n(i)}>${vgEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${vgEsc(h[i])}"${n(i)}>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private sums(rows: readonly (readonly [string, string])[]): string { return `<dl class="es-sums">${rows.map(([a, b]) => `<div><dt>${vgEsc(this.t(a))}</dt><dd>${vgEsc(b)}</dd></div>`).join("")}</dl>`; }
  private box(k: string, w: string, was: string, eg: string, type = "text"): string { return `<label class="of-field" for="vg-${k}"><span>${vgEsc(this.t(w))}</span><input id="vg-${k}"${/^(later|why|many|sheet|voter)$/.test(k) ? " data-must" : ""} type="${type}" data-in="of:vg:f:${k}" autocomplete="off" data-draft value="${vgEsc(this.vgF[k] ?? was)}"${type === "text" ? ` placeholder="${vgEsc(eg)}"` : ""}></label>`; }
  private sel(k: string, w: string, was: string, all: readonly (readonly [string, string])[]): string { const on = this.vgF[k] ?? was; return `<label class="of-field" for="vg-${k}"><span>${vgEsc(this.t(w))}</span><select id="vg-${k}" data-in="of:vg:f:${k}">${all.map(([x, y]) => `<option value="${vgEsc(x)}"${x === on ? " selected" : ""}>${vgEsc(this.t(y))}</option>`).join("")}</select></label>`; }
  private tick(k: string, w: string, was: boolean): string { const on = (this.vgF[k] ?? (was ? "1" : "0")) === "1"; return `<button type="button" class="secondary vg-tick${on ? " on" : ""}" aria-pressed="${on}" data-act="of:vg:tick:${k}:${on ? 0 : 1}">${on ? this.c.icon("ui-check") : ""}<span>${vgEsc(this.t(w))}</span></button>`; }
  private nm = (s: string): string => `<strong data-names="off"><bdi>${vgEsc(s || "—")}</bdi></strong>`;
  private code = (s: string): string => `<bdi class="rw-code" dir="ltr">${vgEsc(s)}</bdi>`;
  private choice = (v: { method: string }, c: string): string => (v.method === "yes_no" ? this.t(VG_SAY[c] ?? c) : c);
  private found(f: VgFound): string { const n = f.what === "low_quorum" ? this.pct(f.n) : f.what === "weak_majority" ? this.t(`vg_mj_${DESK.majority_order[f.n]}`) : this.int(f.n); return this.t(`vg_f_${f.what}`, { n }); }

  draw(page: string): string {
    const e = vgEsc, t = this.t; if (page !== this.vgDraw) { this.vgDraw = page; this.vgNote = null; } const top = `<h1>${e(t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${e(t("vg_sample"))}</span></p>` : ""}`;
    const staff = `<label class="of-field acl-who" for="vgWho"><span>${e(t("acl_working_as"))}</span><select id="vgWho" data-in="of:vg:who">${VG_STAFF.map(([id, name, role]) => `<option value="${id}"${id === this.vgWho ? " selected" : ""}>${e(`${name} · ${t(role === "staff" ? "vg_role_staff" : `rc_role_${role}`)}`)}</option>`).join("")}</select></label>`;
    if (!this.E.votes.size && page !== "vg_setup") return `${top}<div class="of-empty"><p>${e(t("vg_empty"))}</p>${this.acts(this.btn("sample", "so_load_sample", "primary"))}</div>`;
    const v = this.vgNew && page === "vg_setup" ? null : this.v, which = this.E.votes.size && !(this.vgNew && page === "vg_setup") ? `<label class="of-field" for="vgAt"><span>${e(t("vg_vote"))}</span><select id="vgAt" data-in="of:vg:at">${[...this.E.votes.values()].map((x) => `<option value="${x.id}"${x.id === this.vgAt ? " selected" : ""}>${e(x.title)}</option>`).join("")}</select></label>` : "", said = this.vgNote;
    const body = page === "vg_setup" ? this.setup(v) : !v ? "" : page === "vg_voters" ? this.voters(v) : page === "vg_trustees" ? this.trustees(v) : page === "vg_sheets" ? this.sheets(v) : page === "vg_count" ? this.counting(v) : this.overview(v);
    return `${top}<div class="acl-form">${staff}${which}</div>${said ? noticeHtml(t, said.ok ? { level: "success", text: said.text } : { level: "error", text: said.text, how: t("rc_fix") }) : ""}${body}`;
  }

  // ---- the votes, and one while it runs
  private overview(v: VgElection): string {
    const t = this.t, run = this.E.running(v, this.now), facts: (readonly [string, string])[] = [["of_col_state", t(v.state === "open" && run !== "open" ? (run === "soon" ? "vg_s_soon" : "vg_s_ended") : VG_STATE[v.state])], ["vg_opens", this.when(v.opens)], ["vg_closes", this.when(v.closes)], ["of_page_vg_voters", this.int(v.roll.length)]];
    const T = this.E.turnout(v.id), live = v.state === "set_up" || v.state === "ready" ? "" : this.part("vg_turnout", `${this.sums([["vg_voted", `${this.int(T.voted)} / ${this.int(T.voters)}`], ["vg_share", this.pct(T.bp)], ["vg_least", v.quorum_bp === null ? "—" : this.pct(v.quorum_bp)], ...(this.E.weighted(v) ? [["vg_held", `${this.int(this.E.held(v, (x) => v.voted.has(x)))} / ${this.int(this.E.held(v))}`] as const] : [])])}${T.groups.some(([g]) => g) ? this.table(["of_group", "vg_voted", "of_page_vg_voters"], T.groups.map(([g, a, b]) => [vgEsc(g || t("vg_no_group")), this.int(a), this.int(b)]), [1, 2]) : ""}${T.hidden ? `<p class="note">${vgEsc(t("vg_hidden", { n: this.int(T.hidden) }))}</p>` : ""}`, "vg_turnout_rule");
    const next = v.state === "set_up" || v.state === "ready" ? this.toOpen(v) : v.state === "open" ? this.part("vg_running", `${this.acts(run === "over" ? this.btn("close", "vg_close", "primary") : this.btn("remind", "vg_remind", "primary"))}${this.sampleOn ? `<p class="note">${vgEsc(t("vg_practice"))}</p>${this.acts(this.btn("some", "vg_some"), run === "over" ? "" : this.btn("skip", "vg_skip"))}` : ""}`) + this.later(v) : "";
    return `${this.part("vg_vote", this.sums(facts))}${live}${next}${this.part("of_page_vg_votes", `${this.table(["ct_f_title", "of_col_state", "vg_closes", "of_col_action"], [...this.E.votes.values()].map((x) => [`<strong>${vgEsc(x.title)}</strong>`, vgEsc(t(VG_STATE[x.state])), vgEsc(this.when(x.closes)), x.id === v.id ? "—" : this.btn(`at:${x.id}`, "mq_open", "link", x.title)]))}${this.acts(this.btn("new", "vg_new"))}`)}`;
  }
  private later(v: VgElection): string {
    const a = v.asked, t = this.t; return this.part("vg_later", a ? `${this.sums([["vg_closes", this.when(a.closes)], ["acl_f_reason", a.reason], ["mq_c_by", a.by]])}${this.acts(this.btn("agree", "of_do_approve", "primary"))}` : `<div class="acl-form">${this.box("later", "vg_closes", this.iso(v.closes + VG_DAY), "", "datetime-local")}${this.box("why", "acl_f_reason", "", t("vg_h_why"))}</div>${this.acts(this.btn("later", "vg_ask_later"))}`, "vg_later_rule");
  }
  private iso(s: number): string { return new Date(s * 1000).toISOString().slice(0, 16); }
  private read(k: string, was: number): number { const x = this.vgF[k]; if (x === undefined) return was; const n = Date.parse(`${x}Z`) / 1000; return Number.isFinite(n) ? n : NaN; }

  // ---- everything looked at before it opens
  private toOpen(v: VgElection): string {
    const t = this.t, f = this.E.look(v.id, this.now), bad = vgStops(f), key = this.E.hasKey(v), steps: [string, boolean, string][] = [["vg_st_choices", this.E.questions(v).every((q) => q.candidates.length > 1), ""], ["vg_st_voters", v.roll.length > 0, ""], ["vg_st_locked", v.state === "ready", ""], ["vg_st_trustees", key, ""], ["vg_st_tested", this.E.isTested(v), ""]];
    const warn = f.filter((x) => !bad.includes(x)); return this.part("vg_before", `<ul class="mq-proof" role="list" data-order="fixed" data-why="steps">${steps.map(([w, ok]) => `<li><span>${this.c.icon(ok ? "ui-check" : "ui-info")}<span>${vgEsc(t(w))}</span></span><span class="note">${vgEsc(t(ok ? "of_done" : "vg_not_yet"))}</span></li>`).join("")}</ul>${bad.map((x) => noticeHtml(t, { level: "error", text: this.found(x), how: t("vg_fix") })).join("")}${warn.map((x) => noticeHtml(t, { level: "warning", text: this.found(x) })).join("")}${this.vgTested ? `<p class="note">${vgEsc(t("vg_tested_totals", { list: v.choices.map((c, i) => `${this.choice(v, c)} ${this.int(this.vgTested![i] ?? 0)}`).join(", ") }))}</p>` : ""}${this.acts(this.vgDraw === "vg_setup" ? this.btn("see", "vg_see") : "", this.btn("test", "vg_test", this.E.isTested(v) ? "secondary" : "primary"), this.btn("open", "vg_open", v.state === "ready" && key && this.E.isTested(v) && !bad.length ? "primary" : "secondary"))}`, "vg_before_rule");
  }

  private quorum(v: VgElection | null): string { const q = v ? v.quorum_bp : this.vgBase ? this.vgBase.quorum_bp : 5000; return q === null ? "" : String(q / 100); }
  /** The ballot as every voter meets it, one question under another; nothing here can be pressed or is kept. */
  private see(v: VgElection): string {
    const qs = this.E.questions(v), look = { t: this.c.t, esc: vgEsc, icon: (id: string) => this.c.icon(id), when: this.when, num: this.int, pct: this.pct, online: true };
    return `<p class="note">${vgEsc(this.t("vg_see_rule"))}</p><div class="vg-see" inert>${qs.map((q, k) => { const s = v.show?.[k] ?? {}, names = q.candidates.map((c) => this.choice(q, c)), ballot = voBallot(q.method) as VvBallot, top = q.top || (ballot === "credits" ? 3 : 5), points = q.points || names.length; return vtBallotHtml({ title: v.title, from: "", ballot, choices: names.map((name, i) => { const x = s.names?.[i] ?? {}; return { name, about: x.about, photo: x.photo, video: x.video, ...(x.paper ? { paper: { ...x.paper, as: `${x.paper.name}.pdf` } } : {}) }; }), order: vbStanding(names, s.order, "see", vvOrder), picked: [], given: {}, top, points, look: vvLook(ballot, names.length, [], { top, points, blank: true }), tried: false, large: false, at: k, of: qs.length, question: s.title, words: s.words, photo: s.photo, note: s.note, papers: (s.papers ?? []).map((p) => ({ ...p, as: `${p.name}.pdf` })), least: q.least ?? null, most: q.most ?? null, way: s.order }, look); }).join("")}</div>`;
  }

  // ---- setting a vote up
  private setup(v: VgElection | null): string {
    const t = this.t, shut = v && v.state !== "set_up" && v.state !== "ready", now = this.now, law = this.E.law?.kind ?? "";
    if (shut) return `${this.part("vg_vote", this.sums([["ct_f_title", v.title], ["vg_opens", this.when(v.opens)], ["vg_closes", this.when(v.closes)]]), "vg_fixed_rule")}${VoteAsks.shut(v, this.askLook(), (h, r) => this.table(h, r), this.E.questions(v))}${this.acts(this.btn("new", "vg_new"))}`;
    this.asks.load(v); const days = (k: string, d: number): string => this.vgF[k] ?? this.iso(v ? (k === "opens" ? v.opens : v.closes) : now + d * VG_DAY);
    const olds = [...this.E.votes.values()], start = v ? "" : `<label class="of-field" for="vgStart"><span>${vgEsc(t("fw_start_from"))}</span><select id="vgStart" data-in="of:vg:start"><option value="">${vgEsc(t("vg_start_empty"))}</option>${VS_EXAMPLES.map((x) => `<option value="x:${x}"${this.vgStart === `x:${x}` ? " selected" : ""}>${vgEsc(t(`vg_ex_${x}`))}</option>`).join("")}${olds.map((x) => `<option value="${x.id}"${this.vgStart === x.id ? " selected" : ""}>${vgEsc(t("vg_copy_of", { name: x.title }))}</option>`).join("")}</select></label>`;
    if (this.vgSee && v) return `${this.see(v)}${this.acts(this.btn("see", "vg_see_hide", "primary"))}`;
    return `<section class="of-form" data-form><h2>${vgEsc(t(v ? "vg_vote" : "vg_new"))}</h2><div class="acl-form">${start}${this.box("title", "ct_f_title", v?.title ?? this.vgBase?.title ?? "", t("vg_h_title"))}</div>${this.vgStart && !this.vgStart.startsWith("x:") ? `<p class="note">${vgEsc(t("vg_copy_rule"))}</p>` : ""}</section>${this.asks.html()}
      ${this.part("vg_when", `<div class="acl-form">${this.box("opens", "vg_opens", days("opens", 14), "", "datetime-local")}${this.box("closes", "vg_closes", days("closes", 16), "", "datetime-local")}${this.box("quorum", "vg_least_pct", this.quorum(v), "50")}</div>`, "vg_when_rule")}
      ${this.part("vg_how", `<div class="kd-pick" role="group" aria-label="${vgEsc(t("vg_how"))}" data-order="fixed" data-why="steps">${this.tick("again", "vg_o_again", v?.again ?? this.vgBase?.again ?? false)}${this.tick("phones", "vg_o_phones", v?.phones ?? this.vgBase?.phones ?? false)}${this.tick("pressure", "vg_o_pressure", v?.pressure ?? this.vgBase?.pressure ?? false)}</div>`, "vg_how_rule")}
      ${this.part("vg_bylaws", `<div class="acl-form">${this.sel("law", "vg_org", law, [["", "vg_law_none"], ...VG_LAWS.map((k) => [k, k === "company" || k === "union" ? `vg_law_${k}` : `of_entity_${k}`] as const)])}</div>${this.E.law ? this.sums([["vg_least", this.pct(this.E.law.rules.quorum_bp)], ["vg_majority", t(`vg_mj_${this.E.law.rules.majority}`)], ["vg_notice", t("vg_days", { n: this.int(this.E.law.rules.notice_days) })]]) : ""}`, "vg_bylaws_rule")}
      ${this.acts(this.btn("save", "acl_save", "primary"), v ? this.btn("new", "vg_new") : "")}${v ? this.toOpen(v) : ""}`;
  }
  private typed(v: VgElection | null): VgSetup | string {
    const f = this.vgF, on = (k: string, was: boolean): boolean => (f[k] ?? (was ? "1" : "0")) === "1", now = this.now, opens = this.read("opens", v?.opens ?? now + 14 * VG_DAY), closes = this.read("closes", v?.closes ?? now + 16 * VG_DAY); if (!Number.isFinite(opens) || !Number.isFinite(closes)) return "dates";
    const q = (f["quorum"] ?? this.quorum(v)).trim().replace(",", ".").replace("%", ""), qn = q === "" ? null : /^\d{1,3}(\.\d{1,2})?$/.test(q) ? Math.round(Number(q) * 100) : -1; if (qn !== null && (qn < 0 || qn > 10000)) return "quorum"; this.asks.load(v); const asked = this.asks.read(); if (typeof asked === "string") return asked;
    return { ...asked, title: (f["title"] ?? v?.title ?? this.vgBase?.title ?? "").trim(), again: on("again", v?.again ?? this.vgBase?.again ?? false), pressure: on("pressure", v?.pressure ?? this.vgBase?.pressure ?? false), quorum_bp: qn, opens, closes, phones: on("phones", v?.phones ?? this.vgBase?.phones ?? false) };
  }

  // ---- the voters
  private voters(v: VgElection): string {
    const t = this.t, on = v.state === "set_up", list = v.roll.slice(0, 200), voted = v.state !== "set_up" && v.state !== "ready";
    return `${on ? this.part("vg_add_voters", `${this.vgGrid.html(t, vgEsc, "of:vg", this.vgBad)}${this.acts(this.btn("add", "ex_add_line", "primary"))}`, "vg_add_rule") + this.fromElsewhere(v) : ""}${this.part("of_page_vg_voters", `${v.roll.length ? this.table(["acl_f_ref", "crl_f_name", "of_group", "vg_c_weight", ...(on ? ["of_col_action"] : voted ? ["vg_voted_col"] : [])], list.map((x) => [this.code(x.ref), this.nm(x.name), vgEsc(x.group || "—"), this.int(x.weight), ...(on ? [this.btn(`drop:${x.ref}`, "of_grid_remove_short", "link", x.name)] : voted ? [vgEsc(t(v.voted.has(x.ref) ? "acl_yes" : "vg_not_yet"))] : [])]), [3]) : `<p>${vgEsc(t("vg_f_empty_roll"))}</p>`}${on && v.roll.length ? this.acts(this.btn("lock", "vg_lock", "primary")) : ""}`, on ? "vg_lock_rule" : voted ? "vg_voted_rule" : "vg_locked_rule")}`;
  }

  /** Voters from a file, with which column is what, or from an older vote. */
  private fromElsewhere(v: VgElection): string {
    const t = this.t, F = this.vgFile, olds = [...this.E.votes.values()].filter((x) => x.id !== v.id && x.roll.length), cols = F ? Array.from({ length: F.rows.reduce((m, r) => Math.max(m, r.length), F.head.length) }, (_, i) => F.head[i] || t("vg_col_n", { n: this.int(i + 1), eg: F.rows.find((r) => r[i])?.[i] ?? "—" })) : [];
    const map = F ? `<p class="note"><bdi data-names="off">${vgEsc(F.name)}</bdi> · ${vgEsc(t("vg_file_rows", { n: this.int(F.rows.length) }))}</p><div class="acl-form">${VS_FIELDS.map((k) => `<label class="of-field" for="vgm-${k}"><span>${vgEsc(t(VG_COLS[k]))}</span><select id="vgm-${k}" data-in="of:vg:map:${k}"><option value="-1">${vgEsc(t("gv_not_in_file"))}</option>${cols.map((c, i) => `<option value="${i}"${F.map[k] === i ? " selected" : ""}>${vgEsc(c)}</option>`).join("")}</select></label>`).join("")}</div>${this.table(["acl_f_ref", "crl_f_name", "vg_c_contact", "of_group", "vg_c_weight"], vsVoters(F).slice(0, 3).map((r) => [this.code(r.ref || "—"), this.nm(r.name), vgEsc(r.contact || "—"), vgEsc(r.group || "—"), Number.isNaN(r.weight) ? "—" : this.int(r.weight)]), [4])}${this.acts(this.btn("fileadd", "vg_file_add", "primary"), this.btn("filedrop", "of_grid_remove_short"))}` : "";
    return this.part("vg_file", `${this.vgFileBad ? noticeHtml(t, { level: "error", text: t("vg_file_bad"), field: "vgRoll", how: t("vg_file_how") }) : ""}${map || `<div class="vg-files"><label class="secondary bd-upload" for="vgRoll">${this.c.icon("ui-plus")}<span>${vgEsc(t("vg_file_pick"))}</span></label><input class="bd-file" id="vgRoll" type="file" data-file="of:vg:roll" accept=".xlsx,.csv,.tsv,.txt"></div>`}`, "vg_file_rule")
      + (olds.length ? this.part("vg_old", `<div class="acl-form"><label class="of-field" for="vg-old"><span>${vgEsc(t("vg_vote"))}</span><select id="vg-old" data-in="of:vg:f:old">${olds.map((x) => `<option value="${x.id}"${this.vgF["old"] === x.id ? " selected" : ""}>${vgEsc(`${x.title} · ${this.int(x.roll.length)}`)}</option>`).join("")}</select></label></div>${this.acts(this.btn("oldadd", "vg_file_add"))}`, "vg_old_rule") : "");
  }

  // ---- the trustees
  private trustees(v: VgElection): string {
    const t = this.t, made = v.trustees.some((x) => x.part), before = v.state === "set_up" || v.state === "ready", n = Math.max(3, Number(this.vgF["tn"] ?? 0), v.trustees.length), list = v.trustees.length ? this.part("vg_parts", `${this.table(["gl_col_person", "vg_part", "of_col_action"], v.trustees.map((x) => [this.nm(x.name), vgEsc(t(x.part ? "of_done" : "vg_not_yet")), x.part || !before ? "—" : this.btn(`part:${x.index}`, "vg_make_part", "link", x.name)]))}${this.sums([["vg_needed", t("vg_of_all", { n: this.int(v.threshold), all: this.int(v.trustees.length) })]])}`, "vg_parts_rule") : "";
    const names = before && !made ? this.part("vg_name_trustees", `<div class="acl-form">${Array.from({ length: n }, (_, i) => `<label class="of-field" for="vg-t${i}"><span>${vgEsc(t("vg_trustee_n", { n: this.int(i + 1) }))}</span><input id="vg-t${i}" data-in="of:vg:f:t${i}" autocomplete="off" data-draft value="${vgEsc(this.vgF[`t${i}`] ?? v.trustees[i]?.name ?? "")}" placeholder="${["Rita", "Samuel", "Tomas"][i % 3]}"></label>`).join("")}</div>${this.acts(this.btn("names", "acl_save", v.trustees.length ? "secondary" : "primary"), this.btn("moret", "vg_more_trustees"))}`, "vg_trustees_rule") : ""; return `${list}${names}`;
  }

  // ---- voting sheets for phones with no apps
  private sheets(v: VgElection): string {
    const t = this.t, l = [...v.sheets.values()], given = l.filter((x) => x.ref && !x.stopped).length; if (!v.phones) return `<p class="note">${vgEsc(t("vg_n_no_phones"))}</p>`; if (v.state === "closed" || v.state === "counted" || v.state === "certified") return `<p class="note">${vgEsc(t("vg_sheets_gone"))}</p>`;
    const names = v.choices, paper = (p: VgPaper): string => `<section class="of-form" data-names="off"><h2>${vgEsc(t("vg_sheet_n", { n: p.number }))}</h2>${this.table(["ow_choices", "vg_c_code", "vg_c_check"], p.paper.map((r) => [vgEsc(r.option === null ? t("vg_blank") : names[r.option]), this.code(r.code), this.code(r.check)]))}<p>${vgEsc(t("vg_pin", { pin: p.pins[0]! }))}</p>${p.pins[1] ? `<p class="note">${vgEsc(t("vg_pin2", { pin: p.pins[1] }))}</p>` : ""}</section>`;
    return `${this.part("vg_make", `<div class="acl-form">${this.box("many", "vg_how_many", "3", "3")}</div>${this.acts(this.btn("make", "vg_make_btn", "primary"))}`, "vg_make_rule")}${this.vgPapers.length ? `${noticeHtml(t, { level: "warning", text: t("vg_once") })}${this.vgPapers.map(paper).join("")}${this.acts(this.btn("hide", "vg_hide", "primary"))}` : ""}${l.length ? this.part("vg_give", `<div class="acl-form">${this.box("sheet", "vg_c_sheet", "", "4000000001")}${this.box("voter", "vg_c_voter", "", "M7")}</div>${this.acts(this.btn("give", "vg_give_btn", "primary"))}`, "vg_give_rule") : ""}${l.length ? this.part("vg_all_sheets", `${this.sums([["vg_made", this.int(l.length)], ["vg_given", this.int(given)], ["vg_stopped", this.int(l.filter((x) => x.stopped).length)]])}${this.table(["vg_c_sheet", "of_col_state", "of_col_action"], l.map((x) => [this.code(x.number), vgEsc(t(x.stopped ? "vg_stopped" : x.ref ? "vg_given" : "vg_not_given")), x.stopped ? "—" : this.btn(`stop:${x.number}`, "vg_stop_btn", "link", x.number)]))}`) : ""}`;
  }

  // ---- the count and the result
  private counting(v: VgElection): string {
    const t = this.t, R = v.result; if (v.state === "set_up" || v.state === "ready" || v.state === "open") return `<p class="note">${vgEsc(t("vg_count_wait"))}</p>`;
    if (!R) { const n = this.E.opened(v); return this.part("vg_opening", `${this.table(["gl_col_person", "vg_part", "of_col_action"], v.trustees.map((x) => [this.nm(x.name), vgEsc(t(x.opened ? "of_done" : "vg_not_yet")), x.opened || n >= v.threshold ? "—" : this.btn(`give-part:${x.index}`, "vg_open_part", "link", x.name)]))}${this.sums([["vg_needed", t("vg_of_all", { n: this.int(v.threshold), all: this.int(v.trustees.length) })], ["vg_voted", this.int(v.voted.size)]])}${this.acts(this.btn("count", "vg_count_btn", n >= v.threshold ? "primary" : "secondary"))}`, "vg_opening_rule"); }
    const T = this.E.turnout(v.id), all = R.questions ?? [R], qs = this.E.questions(v), facts: (readonly [string, string])[] = [["vg_voted", `${this.int(T.voted)} / ${this.int(T.voters)}`], ["vg_share", this.pct(T.bp)], ["of_col_state", t(VG_STATE[v.state])]]; if (v.certifiedBy) facts.push(["vg_confirmed_by", v.certifiedBy]);
    const certify = this.acts(v.state === "counted" ? this.btn("certify", "vg_certify", "primary") : "", all.length === 1 && R.second_round ? this.btn("second", "vg_second_btn") : ""), rule = v.state === "counted" ? "vg_certify_rule" : "vg_checked_rule", few = this.E.enough(v) ? "" : noticeHtml(t, { level: "warning", text: t("vg_too_few", { n: this.pct(v.quorum_bp ?? 0) }) });
    if (all.length === 1) return this.part("vg_result", `${few}${this.outcome(qs[0]!, R, facts, v.voted.size)}${certify}`, rule);
    return `${this.part("vg_result", `${few}${this.sums(facts)}${certify}`, rule)}${all.map((r, k) => `<section class="of-form" data-form><h2 data-names="off">${vgEsc(v.show?.[k]?.title || t("vg_q_n", { n: this.int(k + 1) }))}</h2>${this.outcome(qs[k]!, r, [], v.voted.size)}</section>`).join("")}`;
  }
  /** One question's result: who or what won, and the votes with their bars. */
  private outcome(q: { method: string; candidates: readonly string[] }, R: VgResult, more: readonly (readonly [string, string])[], cast: number): string {
    const t = this.t, yes = q.method === "yes_no", win = yes ? t(R.passed ? "vg_passed" : "vg_failed") : R.seats ? Object.entries(R.seats).filter(([, n]) => n).map(([c, n]) => `${c} ${this.int(n)}`).join(", ") : (R.funded ?? R.winners ?? []).join(", "), marks = R.totals ?? R.counts, tot = marks ? Object.entries(marks) : [], sums = ["choose", "approve"].includes(voBallot(q.method)), all = voBallot(q.method) === "approve" ? cast : tot.reduce((a, [, n]) => a + n, 0), max = Math.max(1, ...tot.map(([, n]) => n));
    const facts: (readonly [string, string])[] = [R.second_round ? ["vg_second", R.second_round.join(", ")] : [yes ? "vg_outcome" : R.seats ? "vg_seats" : R.funded ? "vg_funded" : "vg_elected", win], ...more]; if (R.blank) facts.push(["vg_blank_count", this.int(R.blank)]); if (R.left !== undefined) facts.push(["vg_left", this.int(R.left)]); if (R.spoilt) facts.push(["vg_spoilt", this.int(R.spoilt)]);
    return `${this.sums(facts)}${tot.length ? this.table(["ow_choices", sums ? "vg_votes_col" : "rw_col_points", "vg_share_col", "vg_bar"], tot.sort((a, b) => b[1] - a[1]).map(([c, n]) => [vgEsc(this.choice(q, c)), this.int(n), vgEsc(this.pct(all ? Math.floor((n * 20000 + all) / (2 * all)) : 0)), `<span class="vg-bar" aria-hidden="true"><i style="inline-size:${Math.round((n * 100) / max)}%"></i></span>`]), [1, 2]) : ""}${this.rounds(q, R)}${R.medians ? this.table(["ow_choices", "vg_middle"], Object.entries(R.medians).sort((a, b) => b[1] - a[1]).map(([c, n]) => [vgEsc(c), this.int(n)]), [1]) : ""}`;
  }
  /** How the votes moved from round to round, for the ways that put names in order. */
  private rounds(q: { candidates: readonly string[] }, R: VgResult): string {
    const l = R.rounds ?? []; if (!l.length) return ""; const one = (x: number | [number, number] | undefined): string => (x === undefined ? "—" : typeof x === "number" ? this.int(x) : new Intl.NumberFormat(this.c.lang(), { maximumFractionDigits: 2 }).format(x[0] / x[1]));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr><th scope="col">${vgEsc(this.t("ow_choices"))}</th>${l.map((_, i) => `<th scope="col" class="of-num">${vgEsc(this.t("vg_round_n", { n: this.int(i + 1) }))}</th>`).join("")}</tr></thead><tbody>${q.candidates.map((c) => `<tr><td data-label="${vgEsc(this.t("ow_choices"))}"><strong data-names="off">${vgEsc(c)}</strong></td>${l.map((x, i) => `<td class="of-num" data-label="${vgEsc(this.t("vg_round_n", { n: this.int(i + 1) }))}">${one(x[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  private say(why: string | null, ok: string, v: Record<string, string | number> = {}): boolean { this.vgNote = why ? { ok: false, text: this.t(VG_NO[why] ?? "vg_n_locked") } : { ok: true, text: this.t(ok, v) }; return !why; }
  act(a: string): boolean {
    if (!a.startsWith("of:vg:")) return false; const rest = a.slice(6), [k = "", x = "", y = "", z = ""] = rest.split(":"), E = this.E, role = this.role, by = this.by, id = this.vgAt, f = this.vgF, v = this.v; this.vgNote = null; if (this.vgGrid.act(rest) >= 0) { this.vgBad = []; return true; }
    const t = this.t; if (k === "sample") this.loadSample(); else if (k === "tick") f[x] = y; else if (k === "new") { this.reset(); this.vgNew = true; if (this.vgDraw !== "vg_setup") this.vgNote = { ok: true, text: this.t("vg_go_setup") }; } else if (this.asks.act(k, x, y, z)) return true; else if (k === "moret") f["tn"] = String(Math.max(3, Number(f["tn"] ?? 0), v?.trustees.length ?? 0) + 2);
    else if (k === "save") {
      const cur = this.vgNew ? null : v, s = this.typed(cur); if (typeof s === "string") this.say(s, ""); else if (cur) { if (this.say(E.change(id, role, s), "rc_ok_saved")) { this.vgF = {}; this.vgTested = null; this.asks.forget(); } } else { const r = E.create(role, by, s); if ("why" in r) this.say(r.why, ""); else { this.reset(); this.vgAt = r.id; this.say(null, "vg_ok_new"); } }
    } else if (!v) return true; else if (k === "at") { this.reset(); this.vgAt = x; }
    else if (k === "test") { const r = E.test(id, role); if ("why" in r) this.say(r.why, ""); else { this.vgTested = r.totals; if (r.right) this.say(null, "vg_ok_test"); else this.vgNote = { ok: false, text: this.t("vg_n_test") }; } }
    else if (k === "open") this.say(E.open(id, role, this.now), "vg_ok_open"); else if (k === "close") this.say(E.close(id, role, this.now), "vg_ok_closed"); else if (k === "remind") { const n = E.remind(id, role); if (typeof n === "string") this.say(n, ""); else this.say(null, "vg_ok_remind", { n: this.int(n) }); }
    else if (k === "later") { const at = this.read("later", v.closes + VG_DAY); if (this.say(Number.isFinite(at) ? E.askLater(id, role, by, at, f["why"] ?? "") : "dates", "vg_ok_asked")) this.vgF = {}; } else if (k === "agree") this.say(E.agreeLater(id, role, by), "vg_ok_later");
    else if (k === "skip") this.vgSkip = Math.max(this.vgSkip, v.closes - Date.parse(`${this.c.today}T12:00:00Z`) / 1000); else if (k === "some") { const w = v.roll.filter((r) => !v.voted.has(r.ref)).slice(0, 5), qs = this.E.questions(v); w.forEach((r, i) => E.sampleVote(id, r.ref, qs.map((q, k) => vgAnswer(q, i * i + v.voted.size + k)))); }
    else if (k === "add") this.added(E, id, role, this.vgGrid.filled().map((q) => ({ ref: q["ref"] ?? "", name: (q["name"] ?? "").trim(), contact: (q["contact"] ?? "").trim(), group: (q["group"] ?? "").trim(), weight: Number(q["weight"] || 1) })));
    else if (k === "fileadd" && this.vgFile) { const F = this.vgFile; this.vgFile = null; this.added(E, id, role, vsVoters(F, new Set(v.roll.map((x) => vgKey(x.ref))))); } else if (k === "filedrop") this.vgFile = null; else if (k === "oldadd") { const o = E.votes.get(f["old"] ?? "") ?? [...E.votes.values()].find((x) => x.id !== id && x.roll.length); if (o) this.added(E, id, role, o.roll.map((x) => ({ ...x }))); }
    else if (k === "see") this.vgSee = !this.vgSee; else if (k === "second" && v.result?.second_round) { const base = vsSecond(v, v.result.second_round, this.now + 7 * VG_DAY, t("vg_second_title", { name: v.title })); this.reset(); this.vgNew = true; this.vgBase = base; this.asks.load(null, base); this.vgNote = { ok: true, text: t("vg_go_setup") }; }
    else if (k === "drop") this.say(E.dropVoter(id, role, x), "vg_ok_dropped"); else if (k === "lock") this.say(E.lockRoll(id, role), "vg_ok_locked");
    else if (k === "names") { const n = Math.max(3, Number(f["tn"] ?? 0), v.trustees.length); if (this.say(E.setTrustees(id, role, Array.from({ length: n }, (_, i) => f[`t${i}`] ?? v.trustees[i]?.name ?? "")), "rc_ok_saved")) this.vgF = {}; } else if (k === "part") this.say(E.makePart(id, Number(x)), "vg_ok_part");
    else if (k === "make") { const r = E.makeSheets(id, role, by, Number(f["many"] ?? 3)); if (typeof r === "string") this.say(r, ""); else this.vgPapers = r; } else if (k === "hide") this.vgPapers = []; else if (k === "give") { if (this.say(E.giveSheet(id, by, f["sheet"] ?? "", f["voter"] ?? ""), "vg_ok_given")) this.vgF = {}; } else if (k === "stop") this.say(E.stopSheet(id, x), "vg_stopped");
    else if (k === "give-part") this.say(E.openPart(id, Number(x)), "vg_ok_part"); else if (k === "count") this.say(E.count(id), "vg_ok_count"); else if (k === "certify") { const w = E.certify(id, role, by); this.say(w === "two_people" ? "own_vote" : w, "vg_ok_certified"); };
    return true;
  }
  /** Lines that are right join the list; the others wait in the table with their reason. */
  private added(E: LiveElections, id: string, role: string, rows: readonly VgRow[]): void {
    const r = E.addVoters(id, role, rows); if (typeof r === "string") { this.say(r, ""); return; } const no = new Map(r.map((b) => [b.row, b.why])); this.vgGrid = this.vgFresh(); this.vgBad = []; if (!r.length) { this.say(null, "vg_ok_added", { n: this.int(rows.length) }); return; }
    this.vgGrid.rows = rows.filter((_, i) => no.has(i)).map((x) => ({ ref: x.ref, name: x.name, contact: x.contact, group: x.group, weight: Number.isNaN(x.weight) ? "" : String(x.weight) })); this.vgBad = [...no.values()].map((w) => this.t(`vg_r_${w}`)); this.vgNote = { ok: false, text: this.t("vg_n_rows", { ok: this.int(rows.length - r.length), n: this.int(r.length) }) };
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:vg:")) return false; const k = key.slice(6); if (k === "who") { if (VG_STAFF.some(([id]) => id === value)) { this.vgWho = value; this.vgNote = null; this.vgPapers = []; } } else if (k === "at") { if (this.E.votes.has(value)) { this.reset(); this.vgAt = value; } } else if (k === "start") { this.vgStart = value; this.vgF = {}; const old = this.E.votes.get(value); this.vgBase = value.startsWith("x:") ? vsExample(value.slice(2) as VsExample, this.t) : old ? vsCopy(old, 0, this.t("vg_copy_of", { name: old.title })) : null; this.asks.forget(); this.asks.load(null, this.vgBase); } else if (k.startsWith("map:") && this.vgFile) this.vgFile.map[k.slice(4) as VsField] = Number(value);
    else if (k.startsWith("q:")) this.asks.input(k.slice(2), value); else if (k === "f:law") this.E.setLaw(value); else if (k.startsWith("f:")) this.vgF[k.slice(2)] = value; else this.vgGrid.input(k, value); return true;
  }
}
