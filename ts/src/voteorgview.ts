/** LynkVote's organiser pages (VOTE UPDATE 68.14, build section 14) on the owner's computer and in the Business app: the votes and live
 *  turnout, setting a vote up with everything looked at before it opens, the voters, the trustees, voting sheets, the count and the result.
 *  The rules are ts/src/voteorg.ts and votedesk.ts; no choice of any voter is ever shown. Words: web/office (prefix vg_); acts: of:vg:… */
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { DESK, vgStops } from "./votedesk.js";
import type { VgFound } from "./votedesk.js";
import { LiveElections, voBallot } from "./voteorg.js";
import { VoteAsks } from "./voteaskview.js";
import type { VaLook } from "./voteaskview.js";
import type { VgElection, VgPaper, VgResult, VgRow, VgSetup } from "./voteorg.js";

type VgT = (k: string, v?: Record<string, string | number>) => string;
export interface VgCtx { t: VgT; icon: (id: string) => string; today: string; lang: () => string }
export const VG_PAGES = ["vg_votes", "vg_setup", "vg_voters", "vg_trustees", "vg_sheets", "vg_count"] as const;
export type VgPage = (typeof VG_PAGES)[number];
const VG_STAFF = [["olga", "Olga", "owner"], ["paul", "Paul", "manager"], ["vic", "Vic", "staff"]] as const, VG_DAY = 86400, VG_LAWS = ["association", "cooperative", "nonprofit", "school", "faith", "public_body", "company", "union"] as const;
const VG_STATE: Record<VgElection["state"], string> = { set_up: "of_state_draft", ready: "mq_l_ready", open: "vg_s_open", closed: "bu_o_closed", counted: "vg_s_counted", certified: "vg_s_official" };
/** What was found before the opening: the word, and whether its number is a share, a number of people, or a majority's name. */
const VG_NO: Record<string, string> = { role: "mq_n_role", title: "vg_n_title", dates: "vg_n_dates", quorum: "vg_n_number", seats: "vg_n_number", few_choices: "vg_f_few_choices", empty_roll: "vg_f_empty_roll", few_trustees: "vg_n_trustees", many_trustees: "vg_n_trustees", key_first: "vg_n_first", roll_first: "vg_n_first", not_ready: "vg_n_first", no_phones: "vg_n_no_phones", phone_one_choice: "vg_f_phone_one_choice", same_giver: "vg_f_same_giver", one_maker: "vg_n_one_maker", sheets_many: "vg_n_sheets_many", sheets_made: "vg_n_sheets_made", no_sheet: "vg_n_no_sheet", sheet_given: "vg_n_sheet_given", not_on_roll: "vg_n_not_on_roll", still_open: "vg_n_still_open", more_trustees: "vg_n_more_trustees", two_people: "mq_n_same", own_vote: "vg_n_own", show_title: "vg_n_show_title", show_long: "vg_n_show_long", show_video: "vg_n_show_video", show_number: "vg_n_show_long", many_questions: "vg_n_many_questions", earlier: "vg_n_earlier", reason: "vg_n_reason", part_wrong: "vg_n_part_wrong" };
const vgEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
  private vgGrid = this.vgFresh(); private asks = new VoteAsks(this.askLook());
  constructor(private readonly c: VgCtx) {}
  private askLook(): VaLook { return { t: (k, v) => this.t(k, v), e: vgEsc, int: (n) => this.int(n), btn: (a, w, c, n) => this.btn(a, w, c, n), acts: (...x) => this.acts(...x), icon: (id) => this.c.icon(id), part: (title, body, rule = "") => `<section class="of-form" data-form><h2>${vgEsc(title)}</h2>${rule ? `<p class="note">${vgEsc(this.t(rule))}</p>` : ""}${body}</section>` }; }
  /** A picture or a paper chosen under Set up a vote. */
  file(key: string, f: File, draw: () => void): boolean { if (!key.startsWith("of:vg:q:")) return false; this.asks.file(key.slice(8), f, draw); return true; }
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
  reset(): void { this.vgNote = null; this.vgF = {}; this.vgPapers = []; this.vgTested = null; this.vgBad = []; this.vgNew = false; this.vgGrid = this.vgFresh(); this.asks.forget(); }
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
    const T = this.E.turnout(v.id), live = v.state === "set_up" || v.state === "ready" ? "" : this.part("vg_turnout", `${this.sums([["vg_voted", `${this.int(T.voted)} / ${this.int(T.voters)}`], ["vg_share", this.pct(T.bp)], ["vg_least", v.quorum_bp === null ? "—" : this.pct(v.quorum_bp)]])}${T.groups.some(([g]) => g) ? this.table(["of_group", "vg_voted", "of_page_vg_voters"], T.groups.map(([g, a, b]) => [vgEsc(g || t("vg_no_group")), this.int(a), this.int(b)]), [1, 2]) : ""}${T.hidden ? `<p class="note">${vgEsc(t("vg_hidden", { n: this.int(T.hidden) }))}</p>` : ""}`, "vg_turnout_rule");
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
    const warn = f.filter((x) => !bad.includes(x)); return this.part("vg_before", `<ul class="mq-proof" role="list" data-order="fixed" data-why="steps">${steps.map(([w, ok]) => `<li><span>${this.c.icon(ok ? "ui-check" : "ui-info")}<span>${vgEsc(t(w))}</span></span><span class="note">${vgEsc(t(ok ? "of_done" : "vg_not_yet"))}</span></li>`).join("")}</ul>${bad.map((x) => noticeHtml(t, { level: "error", text: this.found(x), how: t("vg_fix") })).join("")}${warn.map((x) => noticeHtml(t, { level: "warning", text: this.found(x) })).join("")}${this.vgTested ? `<p class="note">${vgEsc(t("vg_tested_totals", { list: v.choices.map((c, i) => `${this.choice(v, c)} ${this.int(this.vgTested![i] ?? 0)}`).join(", ") }))}</p>` : ""}${this.acts(this.btn("test", "vg_test", this.E.isTested(v) ? "secondary" : "primary"), this.btn("open", "vg_open", v.state === "ready" && key && this.E.isTested(v) && !bad.length ? "primary" : "secondary"))}`, "vg_before_rule");
  }

  // ---- setting a vote up
  private setup(v: VgElection | null): string {
    const t = this.t, shut = v && v.state !== "set_up" && v.state !== "ready", now = this.now, law = this.E.law?.kind ?? "";
    if (shut) return `${this.part("vg_vote", this.sums([["ct_f_title", v.title], ["vg_opens", this.when(v.opens)], ["vg_closes", this.when(v.closes)]]), "vg_fixed_rule")}${VoteAsks.shut(v, this.askLook(), (h, r) => this.table(h, r), this.E.questions(v))}${this.acts(this.btn("new", "vg_new"))}`;
    this.asks.load(v); const days = (k: string, d: number): string => this.vgF[k] ?? this.iso(v ? (k === "opens" ? v.opens : v.closes) : now + d * VG_DAY);
    return `<section class="of-form" data-form><h2>${vgEsc(t("vg_vote"))}</h2><div class="acl-form">${this.box("title", "ct_f_title", v?.title ?? "", t("vg_h_title"))}</div></section>${this.asks.html()}
      ${this.part("vg_when", `<div class="acl-form">${this.box("opens", "vg_opens", days("opens", 14), "", "datetime-local")}${this.box("closes", "vg_closes", days("closes", 16), "", "datetime-local")}${this.box("quorum", "vg_least_pct", v ? (v.quorum_bp === null ? "" : String(v.quorum_bp / 100)) : "50", "50")}</div>`, "vg_when_rule")}
      ${this.part("vg_how", `<div class="kd-pick" role="group" aria-label="${vgEsc(t("vg_how"))}" data-order="fixed" data-why="steps">${this.tick("again", "vg_o_again", v?.again ?? false)}${this.tick("phones", "vg_o_phones", v?.phones ?? false)}${this.tick("pressure", "vg_o_pressure", v?.pressure ?? false)}</div>`, "vg_how_rule")}
      ${this.part("vg_bylaws", `<div class="acl-form">${this.sel("law", "vg_org", law, [["", "vg_law_none"], ...VG_LAWS.map((k) => [k, k === "company" || k === "union" ? `vg_law_${k}` : `of_entity_${k}`] as const)])}</div>${this.E.law ? this.sums([["vg_least", this.pct(this.E.law.rules.quorum_bp)], ["vg_majority", t(`vg_mj_${this.E.law.rules.majority}`)], ["vg_notice", t("vg_days", { n: this.int(this.E.law.rules.notice_days) })]]) : ""}`, "vg_bylaws_rule")}
      ${this.acts(this.btn("save", "acl_save", "primary"), v ? this.btn("new", "vg_new") : "")}${v ? this.toOpen(v) : ""}`;
  }
  private typed(v: VgElection | null): VgSetup | string {
    const f = this.vgF, on = (k: string, was: boolean): boolean => (f[k] ?? (was ? "1" : "0")) === "1", now = this.now, opens = this.read("opens", v?.opens ?? now + 14 * VG_DAY), closes = this.read("closes", v?.closes ?? now + 16 * VG_DAY); if (!Number.isFinite(opens) || !Number.isFinite(closes)) return "dates";
    const q = (f["quorum"] ?? (v ? (v.quorum_bp === null ? "" : String(v.quorum_bp / 100)) : "50")).trim().replace(",", ".").replace("%", ""), qn = q === "" ? null : /^\d{1,3}(\.\d{1,2})?$/.test(q) ? Math.round(Number(q) * 100) : -1; if (qn !== null && (qn < 0 || qn > 10000)) return "quorum"; this.asks.load(v); const asked = this.asks.read(); if (typeof asked === "string") return asked;
    return { ...asked, title: (f["title"] ?? v?.title ?? "").trim(), again: on("again", v?.again ?? false), pressure: on("pressure", v?.pressure ?? false), quorum_bp: qn, opens, closes, phones: on("phones", v?.phones ?? false) };
  }

  // ---- the voters
  private voters(v: VgElection): string {
    const t = this.t, on = v.state === "set_up", list = v.roll.slice(0, 200), voted = v.state !== "set_up" && v.state !== "ready";
    return `${on ? this.part("vg_add_voters", `${this.vgGrid.html(t, vgEsc, "of:vg", this.vgBad)}${this.acts(this.btn("add", "ex_add_line", "primary"))}`, "vg_add_rule") : ""}${this.part("of_page_vg_voters", `${v.roll.length ? this.table(["acl_f_ref", "crl_f_name", "of_group", "vg_c_weight", ...(on ? ["of_col_action"] : voted ? ["vg_voted_col"] : [])], list.map((x) => [this.code(x.ref), this.nm(x.name), vgEsc(x.group || "—"), this.int(x.weight), ...(on ? [this.btn(`drop:${x.ref}`, "of_grid_remove_short", "link", x.name)] : voted ? [vgEsc(t(v.voted.has(x.ref) ? "acl_yes" : "vg_not_yet"))] : [])]), [3]) : `<p>${vgEsc(t("vg_f_empty_roll"))}</p>`}${on && v.roll.length ? this.acts(this.btn("lock", "vg_lock", "primary")) : ""}`, on ? "vg_lock_rule" : voted ? "vg_voted_rule" : "vg_locked_rule")}`;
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
    const certify = v.state === "counted" ? this.acts(this.btn("certify", "vg_certify", "primary")) : "", rule = v.state === "counted" ? "vg_certify_rule" : "vg_checked_rule", few = this.E.enough(v) ? "" : noticeHtml(t, { level: "warning", text: t("vg_too_few", { n: this.pct(v.quorum_bp ?? 0) }) });
    if (all.length === 1) return this.part("vg_result", `${few}${this.outcome(qs[0]!, R, facts, v.voted.size)}${certify}`, rule);
    return `${this.part("vg_result", `${few}${this.sums(facts)}${certify}`, rule)}${all.map((r, k) => `<section class="of-form" data-form><h2 data-names="off">${vgEsc(v.show?.[k]?.title || t("vg_q_n", { n: this.int(k + 1) }))}</h2>${this.outcome(qs[k]!, r, [], v.voted.size)}</section>`).join("")}`;
  }
  /** One question's result: who or what won, and the votes with their bars. */
  private outcome(q: { method: string; candidates: readonly string[] }, R: VgResult, more: readonly (readonly [string, string])[], cast: number): string {
    const t = this.t, yes = q.method === "yes_no", win = yes ? t(R.passed ? "vg_passed" : "vg_failed") : R.seats ? Object.entries(R.seats).filter(([, n]) => n).map(([c, n]) => `${c} ${this.int(n)}`).join(", ") : (R.winners ?? []).join(", "), tot = R.totals ? Object.entries(R.totals) : [], all = voBallot(q.method) === "approve" ? cast : tot.reduce((a, [, n]) => a + n, 0), max = Math.max(1, ...tot.map(([, n]) => n));
    const facts: (readonly [string, string])[] = [[yes ? "vg_outcome" : R.seats ? "vg_seats" : "vg_elected", win], ...more]; if (R.blank) facts.push(["vg_blank_count", this.int(R.blank)]); if (R.spoilt) facts.push(["vg_spoilt", this.int(R.spoilt)]);
    return `${this.sums(facts)}${tot.length ? this.table(["ow_choices", "vg_votes_col", "vg_share_col", "vg_bar"], tot.sort((a, b) => b[1] - a[1]).map(([c, n]) => [vgEsc(this.choice(q, c)), this.int(n), vgEsc(this.pct(all ? Math.floor((n * 20000 + all) / (2 * all)) : 0)), `<span class="vg-bar" aria-hidden="true"><i style="inline-size:${Math.round((n * 100) / max)}%"></i></span>`]), [1, 2]) : ""}`;
  }

  private say(why: string | null, ok: string, v: Record<string, string | number> = {}): boolean { this.vgNote = why ? { ok: false, text: this.t(VG_NO[why] ?? "vg_n_locked") } : { ok: true, text: this.t(ok, v) }; return !why; }
  act(a: string): boolean {
    if (!a.startsWith("of:vg:")) return false; const rest = a.slice(6), [k = "", x = "", y = "", z = ""] = rest.split(":"), E = this.E, role = this.role, by = this.by, id = this.vgAt, f = this.vgF, v = this.v; this.vgNote = null; if (this.vgGrid.act(rest) >= 0) { this.vgBad = []; return true; }
    if (k === "sample") this.loadSample(); else if (k === "tick") f[x] = y; else if (k === "new") { this.reset(); this.vgNew = true; if (this.vgDraw !== "vg_setup") this.vgNote = { ok: true, text: this.t("vg_go_setup") }; } else if (this.asks.act(k, x, y, z)) return true; else if (k === "moret") f["tn"] = String(Math.max(3, Number(f["tn"] ?? 0), v?.trustees.length ?? 0) + 2);
    else if (k === "save") {
      const cur = this.vgNew ? null : v, s = this.typed(cur); if (typeof s === "string") this.say(s, ""); else if (cur) { if (this.say(E.change(id, role, s), "rc_ok_saved")) { this.vgF = {}; this.vgTested = null; this.asks.forget(); } } else { const r = E.create(role, by, s); if ("why" in r) this.say(r.why, ""); else { this.reset(); this.vgAt = r.id; this.say(null, "vg_ok_new"); } }
    } else if (!v) return true; else if (k === "at") { this.reset(); this.vgAt = x; }
    else if (k === "test") { const r = E.test(id, role); if ("why" in r) this.say(r.why, ""); else { this.vgTested = r.totals; if (r.right) this.say(null, "vg_ok_test"); else this.vgNote = { ok: false, text: this.t("vg_n_test") }; } }
    else if (k === "open") this.say(E.open(id, role, this.now), "vg_ok_open"); else if (k === "close") this.say(E.close(id, role, this.now), "vg_ok_closed"); else if (k === "remind") { const n = E.remind(id, role); if (typeof n === "string") this.say(n, ""); else this.say(null, "vg_ok_remind", { n: this.int(n) }); }
    else if (k === "later") { const at = this.read("later", v.closes + VG_DAY); if (this.say(Number.isFinite(at) ? E.askLater(id, role, by, at, f["why"] ?? "") : "dates", "vg_ok_asked")) this.vgF = {}; } else if (k === "agree") this.say(E.agreeLater(id, role, by), "vg_ok_later");
    else if (k === "skip") this.vgSkip = Math.max(this.vgSkip, v.closes - Date.parse(`${this.c.today}T12:00:00Z`) / 1000); else if (k === "some") { const w = v.roll.filter((r) => !v.voted.has(r.ref)).slice(0, 5), qs = this.E.questions(v); w.forEach((r, i) => E.sampleVote(id, r.ref, qs.map((q, k) => vgAnswer(q, i * i + v.voted.size + k)))); }
    else if (k === "add") { const rows = this.vgGrid.filled(), r = E.addVoters(id, role, rows.map((q) => ({ ref: q["ref"] ?? "", name: (q["name"] ?? "").trim(), contact: (q["contact"] ?? "").trim(), group: (q["group"] ?? "").trim(), weight: Number(q["weight"] || 1) }))); if (typeof r === "string") this.say(r, ""); else { const no = new Map(r.map((b) => [b.row, b.why])); this.vgGrid = this.vgFresh(); if (r.length) { this.vgGrid.rows = rows.filter((_, i) => no.has(i)); this.vgBad = [...no.values()].map((w) => this.t(`vg_r_${w}`)); this.vgNote = { ok: false, text: this.t("vg_n_rows", { ok: this.int(rows.length - r.length), n: this.int(r.length) }) }; } else { this.vgBad = []; this.say(null, "vg_ok_added", { n: this.int(rows.length) }); } } }
    else if (k === "drop") this.say(E.dropVoter(id, role, x), "vg_ok_dropped"); else if (k === "lock") this.say(E.lockRoll(id, role), "vg_ok_locked");
    else if (k === "names") { const n = Math.max(3, Number(f["tn"] ?? 0), v.trustees.length); if (this.say(E.setTrustees(id, role, Array.from({ length: n }, (_, i) => f[`t${i}`] ?? v.trustees[i]?.name ?? "")), "rc_ok_saved")) this.vgF = {}; } else if (k === "part") this.say(E.makePart(id, Number(x)), "vg_ok_part");
    else if (k === "make") { const r = E.makeSheets(id, role, by, Number(f["many"] ?? 3)); if (typeof r === "string") this.say(r, ""); else this.vgPapers = r; } else if (k === "hide") this.vgPapers = []; else if (k === "give") { if (this.say(E.giveSheet(id, by, f["sheet"] ?? "", f["voter"] ?? ""), "vg_ok_given")) this.vgF = {}; } else if (k === "stop") this.say(E.stopSheet(id, x), "vg_stopped");
    else if (k === "give-part") this.say(E.openPart(id, Number(x)), "vg_ok_part"); else if (k === "count") this.say(E.count(id), "vg_ok_count"); else if (k === "certify") { const w = E.certify(id, role, by); this.say(w === "two_people" ? "own_vote" : w, "vg_ok_certified"); };
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:vg:")) return false; const k = key.slice(6); if (k === "who") { if (VG_STAFF.some(([id]) => id === value)) { this.vgWho = value; this.vgNote = null; this.vgPapers = []; } } else if (k === "at") { if (this.E.votes.has(value)) { this.reset(); this.vgAt = value; } } else if (k.startsWith("q:")) this.asks.input(k.slice(2), value); else if (k === "f:law") this.E.setLaw(value); else if (k.startsWith("f:")) this.vgF[k.slice(2)] = value; else this.vgGrid.input(k, value); return true;
  }
}
