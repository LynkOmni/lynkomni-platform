/** Running a vote on the organiser's pages (LynkVote, every option on screen, piece 3): messages with own words and days, voters corrected or
 *  added after the list was locked, a name that steps back, the days, the vote's own book, people with fewer rights, results shown or
 *  taken back, old votes put away. Drawn inside voteorgview.ts on ts/src/voterun.ts. Words: web/office (prefix vg_); acts: of:vg:r:… */
import { noticeHtml } from "./errorbox.js";
import type { LiveElections, VgElection } from "./voteorg.js";
import { LiveRun } from "./voterun.js";
import type { VrAsk } from "./voterun.js";
import { VRUN, vrDayProblem, vrFill } from "./voterunning.js";
import type { VmLook } from "./votenamesview.js";

const VU_DAY = 86400, VU_KIND: Record<string, string> = { invitation: "vg_rm_invitation", reminder: "vg_rm_reminder", results: "vg_result" }, VU_STATE: Record<string, string> = { waiting: "sd_col_waiting", sent: "of_state_issued", stopped: "vg_stopped" }, VU_CHANGE: Record<string, string> = { contact: "vg_rc_contact", name: "vg_rc_name", add: "vg_rc_add" }, VU_RIGHT: Record<string, string> = { helper: "vg_rp_helper", observer: "vg_rp_observer" };
/** The words of the book's lines. */
const VU_BOOK: Record<string, string> = { created: "vg_new", changed: "of_page_vg_setup", roll_locked: "vg_st_locked", part: "vg_part", tested: "vg_st_tested", opened: "vg_s_open", message: "gw_fld_message", asked: "vg_ok_asked", agreed: "vg_fs_refused", voter_added: "vg_rc_add", voter_corrected: "vg_rc_title", stepped_back: "vg_fs_withdrawn", joined: "vg_w_ok", room_opened: "vg_z_open", room_closed: "vg_z_close", on_paper: "vg_z_to", paper_joined: "vg_z_joined", later: "vg_later", closed: "bu_o_closed", trustee_opened: "vg_open_part", counted: "vg_ok_count", certified: "vg_ok_certified", shown: "vg_rr_shown", taken_back: "vg_rr_taken", people: "vg_rp_title", put_away: "vg_ra_put", brought_back: "vg_ra_back" };
/** Every reason of the engine, in the words of what to do. */
export const VU_NO: Record<string, string> = { subject: "vg_rn_words", words: "vg_rn_words", address: "vg_rn_address", field: "vg_rm_fields", dates: "vg_rn_dates", most: "vg_rm_reminder_rule", too_close: "vg_rm_reminder_rule", group: "vg_n_locked", twice: "vg_rn_twice", state: "vg_n_locked", roll_first: "vg_rn_lock", ref: "vg_r_ref", same_ref: "vg_r_same_ref", name: "vg_r_name", contact: "ld_why_reach", reason: "vg_n_reason", over_plan: "vg_f_over_plan", two_people: "mq_n_same", asked: "vg_ok_asked", no_people: "vg_n_locked", last_name: "vg_rn_last", confirm_first: "vg_n_own", away_open: "vg_n_locked", kind: "vg_n_locked", locked: "vg_n_locked", role: "mq_n_role" };
export interface VuLook extends VmLook { code: (s: string) => string; who: () => { role: string; by: string } }

export class VoteRunView {
  readonly R: LiveRun; private f: Record<string, string> = {}; private showAway = false;
  constructor(private readonly E: LiveElections, private readonly L: VuLook, private readonly now: () => number) { this.R = new LiveRun(E); }
  reset(): void { this.f = {}; }
  private may(v: VgElection, what: Parameters<LiveRun["may"]>[3]): boolean { const { role, by } = this.L.who(); return this.R.may(v.id, role, by, what); }
  /** The page itself, or one line for somebody without the right to it. */
  shut(v: VgElection, what: Parameters<LiveRun["may"]>[3]): string { return this.may(v, what) ? "" : `<p class="note">${this.L.e(this.L.t("vg_rn_right"))}</p>`; }
  private box(k: string, w: string, was: string, eg: string, type = "text", more = ""): string { const { e, t } = this.L; return `<label class="of-field" for="vgr-${k}"><span>${e(t(w))}</span><input id="vgr-${k}" type="${type}" data-in="of:vg:r:${k}" autocomplete="off" data-draft${more} value="${e(this.f[k] ?? was)}"${type === "text" ? ` placeholder="${e(eg)}"` : ""}></label>`; }
  private sel(k: string, w: string, was: string, all: readonly (readonly [string, string])[]): string { const { e, t } = this.L, on = this.f[k] ?? was; return `<label class="of-field" for="vgr-${k}"><span>${e(t(w))}</span><select id="vgr-${k}" data-in="of:vg:r:${k}">${all.map(([x, y]) => `<option value="${e(x)}"${x === on ? " selected" : ""}>${e(y)}</option>`).join("")}</select></label>`; }
  private groups(v: VgElection): string[] { return [...new Set(v.roll.map((x) => x.group).filter(Boolean))].sort(); }
  private title(v: VgElection, id: string): string { const i = this.E.questions(v).findIndex((q) => q.id === id); return v.show?.[i]?.title || (i ? this.L.t("vg_q_n", { n: this.L.int(i + 1) }) : v.title); }
  private fields(): Record<string, string> { return { a: "{name}", b: "{vote}", c: "{ends}" }; }

  // ---- messages
  messages(v: VgElection): string {
    const no = this.shut(v, "messages"); if (no) return no; const { t, e, int, part, acts, btn, table } = this.L, x = this.R.of(v.id), kind = this.f["kind"] ?? (v.state === "ready" ? "invitation" : v.state === "open" ? "reminder" : "results"), groups = this.groups(v), to = this.f["to"] ?? "";
    const list = x.msgs.length ? table(["crl_f_kind", "gl_col_when", "of_col_who", "of_people", "of_col_state", "of_col_action"], [...x.msgs].sort((a, b) => a.at - b.at || a.id - b.id).map((m) => [`${e(t(VU_KIND[m.kind]!))}${m.subject ? `<span class="note" data-names="off">${e(m.subject)}</span>` : ""}`, e(m.kind === "results" && m.state === "waiting" ? t("vg_rm_results_rule") : this.L.when(m.at)), m.to === "group" ? `<span data-names="off">${e(m.group)}</span>` : e(t("vg_rm_everybody")), int(m.state === "sent" ? m.people : this.R.reach(v.id, m.kind, m.to, m.group).send.length), e(t(VU_STATE[m.state]!)), m.state === "waiting" ? btn(`r:mstop:${m.id}`, "of_grid_remove_short", "link", t(VU_KIND[m.kind]!)) : "—"]), [3]) : `<p class="note">${e(t("vg_rm_empty"))}</p>`;
    if (v.state === "set_up") return `${part("of_page_vg_messages", list)}${noticeHtml(t, { level: "info", text: t("vg_rn_lock") })}`;
    const g = this.R.reach(v.id, kind, to ? "group" : "everybody", to), who = v.roll.find((y) => y.ref === g.send[0]), said = { name: who?.name ?? "", vote: v.title, ends: this.L.when(v.closes) }, subject = (this.f["subject"] ?? "").trim(), words = (this.f["words"] ?? "").trim();
    const see = subject || words ? `<section class="vg-letter" aria-label="${e(t("of_page_vg_messages"))}"><h3 data-names="off">${e(vrFill(subject, said))}</h3><p data-names="off">${e(vrFill(words, said))}</p>${kind === "results" ? "" : `<p class="vg-letter-link">${this.L.icon("ui-lock")}<span>${e(t("vg_rm_link"))}</span></p><p class="note">${e(t("vg_closes"))}: ${e(this.L.when(v.closes))}</p>`}</section>` : "";
    return `${part("of_page_vg_messages", list)}${part("vg_rm_new", `<div class="acl-form">${this.sel("kind", "crl_f_kind", kind, VRUN.messages.kinds.map((k) => [k, t(VU_KIND[k]!)] as const))}${kind === "results" ? "" : this.box("at", "gl_col_when", this.L.iso(this.first(v, kind)), "", "datetime-local", " data-must")}${this.sel("to", "of_col_who", to, [["", t("vg_rm_everybody")], ...groups.map((x) => [x, x] as const)])}</div>
      ${kind === "results" ? `<p class="note">${e(t("vg_rm_results_rule"))}</p>` : kind === "reminder" ? `<p class="note">${e(t("vg_rm_reminder_rule"))}</p>` : ""}<div class="acl-form">${this.box("subject", "ca_f_title", "", t("vg_rm_h_subject"), "text", ` maxlength="${VRUN.messages.subject_most}"`)}</div><label class="of-field" for="vgr-words"><span>${e(t("vg_rm_words"))}</span><textarea id="vgr-words" class="of-note" data-in="of:vg:r:words" data-draft maxlength="${VRUN.messages.words.most}" placeholder="${e(t("vg_rm_h_words"))}">${e(this.f["words"] ?? "")}</textarea></label><p class="note">${e(t("vg_rm_fields", this.fields()))}</p>${see}
      <p>${e(t("vg_rm_reach", { n: int(g.send.length) }))}${g.no_address ? ` ${e(t("vg_rm_none", { n: int(g.no_address) }))}` : ""}</p>${acts(btn("r:mplan", "vg_rm_new", "primary"))}`, "vg_rm_rule")}`;
  }
  /** The day a form starts from: an invitation at the opening, a reminder a day before the end, or the next free day before it. */
  private first(v: VgElection, kind: string): number { const now = this.now(); if (kind === "invitation") return Math.max(v.opens, Math.ceil(now / 3600) * 3600); const has = this.R.of(v.id).msgs.filter((m) => m.kind === "reminder" && m.state !== "stopped").map((m) => m.at), day = Math.max(Math.ceil(now / 3600) * 3600, v.closes - VU_DAY);
    for (const at of [day, day - VU_DAY, day - 2 * VU_DAY, day - 3 * VU_DAY, v.closes - 4 * 3600]) if (!vrDayProblem("reminder", at, now, v.opens, v.closes, has)) return at; return day; }

  // ---- the voter list after it was locked
  corrections(v: VgElection): string {
    if (v.state !== "ready" && v.state !== "open") return ""; const { t, e, part, acts, btn, table, nm, code } = this.L, x = this.R.of(v.id), lost = this.R.notReached(v.id), kind = this.f["ckind"] ?? "contact", run = this.may(v, "run");
    const say = (a: VrAsk): string => [a.kind !== "contact" && a.name ? nm(a.name) : "", a.kind !== "name" && a.contact ? e(a.contact) : "", a.group ? e(a.group) : ""].filter(Boolean).join(", ") || "—";
    const wait = x.asks.length ? part("sd_col_waiting", table(["acl_f_ref", "of_col_what", "bu_col_to", "acl_f_reason", "ct_col_by", "of_col_action"], x.asks.map((a) => [code(a.ref), e(t(VU_CHANGE[a.kind]!)), say(a), `<span data-names="off">${e(a.reason)}</span>`, e(a.by), run ? `${btn(`r:cyes:${a.id}`, "of_do_approve", "link", a.ref)}${btn(`r:cno:${a.id}`, "wh_n_refuse", "link", a.ref)}` : "—"]))) : "";
    const bad = lost.length ? part("vg_rc_lost", table(["acl_f_ref", "crl_f_name", "vg_c_contact", "of_col_action"], lost.slice(0, 50).map((r) => { const y = v.roll.find((z) => z.ref === r)!; return [code(r), nm(y.name), e(y.contact || "—"), btn(`r:cfix:${r}`, "vg_rc_contact", "link", y.name)]; })), "") : "";
    return `${wait}${bad}${part("vg_rc_title", `<div class="acl-form">${this.sel("ckind", "of_col_what", kind, VRUN.changes.kinds.map((k) => [k, t(VU_CHANGE[k]!)] as const))}${this.box("cref", "acl_f_ref", "", "M24", "text", " data-must")}${kind === "contact" ? "" : this.box("cname", "crl_f_name", "", "Zara", "text", " data-must")}${kind === "name" ? "" : this.box("ccontact", "vg_c_contact", "", "zara@example.org", "text", kind === "contact" ? " data-must" : "")}${kind === "add" ? this.box("cgroup", "of_group", "", "2") : ""}${this.box("creason", "acl_f_reason", "", t("vg_rc_h_reason"), "text", ` data-must maxlength="${VRUN.changes.reason.most}"`)}</div>${acts(btn("r:cask", "vg_rc_ask", "primary"))}`, "vg_rc_rule")}`;
  }

  // ---- while it runs: the days, and a name that steps back
  running(v: VgElection): string {
    const { t, e, int, part, acts, btn, table, sums } = this.L; if (!["open", "closed", "counted", "certified"].includes(v.state)) return ""; const d = this.R.days(v), x = this.R.of(v.id), most = Math.max(1, ...d.days.map(([, n]) => n));
    const days = d.days.length || d.hidden ? part("vg_rd_title", `${d.days.length ? table(["sc_f_day", "vg_voted", "vg_bar"], d.days.map(([k, n]) => [`${e(t("sh_day", { n: int(k) }))} <span class="note">${e(this.L.when(v.opens + (k - 1) * VU_DAY))}</span>`, int(n), `<span class="vg-bar" aria-hidden="true"><i style="inline-size:${Math.round((n * 100) / most)}%"></i></span>`]), [1]) : ""}${d.hidden ? `<p class="note">${e(t("vg_hidden", { n: int(d.hidden) }))}</p>` : ""}`) : "";
    const gone = Object.entries(v.gone ?? {}).flatMap(([q, l]) => l.map((n) => [q, n] as const)), told = gone.length ? `<p>${e(t("vg_fs_withdrawn"))}: <strong data-names="off">${e(gone.map(([, n]) => n).join(", "))}</strong></p>` : "", qs = this.R.names(v).filter((q) => q.names.length > 1);
    if (v.state !== "open" || (!qs.length && !told)) return `${days}${told ? part("vg_rs_title", told) : ""}`; const s = x.step, q = qs.find((y) => y.id === this.f["sq"]) ?? qs[0];
    const form = s ? `${sums([["crl_f_name", s.name], ["acl_f_reason", s.reason], ["ct_col_by", s.by]])}${this.may(v, "run") ? acts(btn("r:syes", "of_do_approve", "primary"), btn("r:sno", "wh_n_refuse")) : ""}` : q && this.may(v, "run") ? `<div class="acl-form">${qs.length > 1 ? this.sel("sq", "vg_q_ask", q.id, qs.map((y) => [y.id, this.title(v, y.id)] as const)) : ""}${this.sel("sname", "crl_f_name", "", [["", "—"], ...q.names.map((n) => [n, n] as const)])}${this.box("sreason", "acl_f_reason", "", t("vg_rs_h_reason"), "text", " data-must")}</div>${acts(btn("r:sask", "vg_rc_ask"))}` : "";
    return `${days}${part("vg_rs_title", `${told}${form}`, "vg_rs_rule")}`;
  }

  // ---- results
  results(v: VgElection): string {
    const { t, e, part, acts, btn, sums } = this.L; if (v.state !== "counted" && v.state !== "certified") return ""; const x = this.R.of(v.id);
    const state = x.shown ? noticeHtml(t, { level: "success", text: t("vg_rr_shown") }) : x.why ? noticeHtml(t, { level: "warning", text: t("vg_rr_taken") }) + sums([["acl_f_reason", x.why]]) : `<p class="note">${e(t(v.state === "certified" ? "vg_not_yet" : "vg_n_own"))}</p>`;
    const does = v.state !== "certified" || !this.may(v, "results") ? "" : x.shown ? `<div class="acl-form">${this.box("rwhy", "acl_f_reason", "", t("vg_rr_h_reason"), "text", " data-must")}</div>${acts(btn("r:hide", "vg_rr_back"))}` : acts(btn("r:show", "vg_rr_show", "primary"));
    return `${part("vg_rr_show", `${state}${does}`, "vg_rr_rule")}${v.state === "certified" ? part("vg_rl_title", `<p>${e(t("coming_soon"))}</p>`, "vg_rl_rule") : ""}`;
  }

  // ---- the book and the people
  book(v: VgElection): string {
    const no = this.shut(v, "book"); if (no) return no; const { t, e, int, part, acts, btn, table, nm, code } = this.L, x = this.R.of(v.id), wrong = this.R.wrong(v.id);
    const people = this.may(v, "people") ? part("vg_rp_title", `${x.people.length ? table(["gl_col_person", "of_col_role", "of_col_action"], x.people.map((p) => [nm(p.name), e(t(VU_RIGHT[p.right]!)), btn(`r:pdrop:${p.name}`, "of_grid_remove_short", "link", p.name)])) : ""}<div class="acl-form">${this.box("pname", "crl_f_name", "", "Nia", "text", " data-must")}${this.sel("pright", "of_col_role", "observer", VRUN.extra.map((r) => [r, t(VU_RIGHT[r]!)] as const))}</div>${acts(btn("r:padd", "ex_add_line", "primary"))}`, "vg_rp_rule") : "";
    const say = (k: string, w: string): string => { const [a = "", b = ""] = w.split(" "); if (k === "message" && VU_KIND[a]) return e(b === "-" ? `${t(VU_KIND[a]!)}: ${t("vg_stopped")}` : Number(b) ? `${t(VU_KIND[a]!)}: ${this.L.when(Number(b))}` : t(VU_KIND[a]!)); if (k === "people") return `<span data-names="off">${e(w.replace(/ [+-]\w*$/, ""))}</span>${/ \+(\w+)$/.test(w) ? ` ${e(t(VU_RIGHT[/ \+(\w+)$/.exec(w)![1]!] ?? ""))}` : ` ${e(t("of_grid_remove_short"))}`}`; return w.trim() ? `<span data-names="off">${e(w.replace(/^(add|contact|name) /, "").replace(/ -$/, ""))}</span>` : "—"; };
    const lines = x.lines.length ? `${wrong ? noticeHtml(t, { level: "error", text: t("vg_rb_wrong", { n: int(wrong) }), how: t("vg_rb_rule") }) : `<p>${this.L.icon("ui-check")} ${e(t("vg_rb_right"))}</p>`}${table(["of_col_what", "gl_col_when", "of_col_who", "ex_col_detail", "gl_col_fingerprint"], x.lines.map((l) => [`${int(l.n)}. ${e(t(VU_BOOK[l.kind] ?? "of_page_vg_setup"))}`, e(this.L.when(l.at)), e(l.by || "—"), say(l.kind, l.words), code(l.print.slice(0, 12))]))}` : `<p class="note">${e(t("fc_none"))}</p>`;
    return `${part("of_page_vg_book", lines, "vg_rb_rule")}${people}`;
  }

  // ---- old votes
  /** Which votes the list shows: the ones put away only when asked for. */
  listed(): VgElection[] { return [...this.E.votes.values()].filter((v) => this.R.of(v.id).away === this.showAway); }
  awayBar(v: VgElection): string {
    const { acts, btn } = this.L, any = [...this.E.votes.values()].some((x) => this.R.of(x.id).away), x = this.R.of(v.id); return acts(this.may(v, "run") && (x.away || (VRUN.away as readonly string[]).includes(v.state)) ? btn(x.away ? "r:back" : "r:away", x.away ? "vg_ra_back" : "vg_ra_put", "secondary", v.title) : "", any || this.showAway ? btn("r:alist", this.showAway ? "of_page_vg_votes" : "vg_ra_list") : "");
  }

  // ---- pressing and typing
  input(k: string, value: string): void { this.f[k] = value; if (k === "ckind") delete this.f["creason"]; }
  act(k: string, x: string, v: VgElection): { why: string | null; ok: string } | null {
    const { role, by } = this.L.who(), R = this.R, id = v.id, now = this.now(), f = this.f, done = (why: string | null, ok = "rc_ok_saved", clear: readonly string[] = []): { why: string | null; ok: string } => { if (!why) for (const c of clear) delete f[c]; return { why, ok }; };
    if (k === "mplan") { const kind = f["kind"] ?? (v.state === "ready" ? "invitation" : v.state === "open" ? "reminder" : "results"), at = f["at"] === undefined ? this.first(v, kind) : Date.parse(`${f["at"]}Z`) / 1000, to = f["to"] ?? ""; return done(R.plan(id, role, by, { kind, at: kind === "results" ? 0 : at, subject: f["subject"] ?? "", words: f["words"] ?? "", to: to ? "group" : "everybody", group: to }, now), "rc_ok_saved", ["at", "subject", "words", "to", "kind"]); }
    if (k === "mstop") return done(R.stop(id, role, by, Number(x), now), "vg_stopped");
    if (k === "cask") { const kind = (f["ckind"] ?? "contact") as "add" | "contact" | "name"; return done(R.askChange(id, role, by, { kind, ref: f["cref"] ?? "", name: f["cname"] ?? "", contact: f["ccontact"] ?? "", group: f["cgroup"] ?? "", reason: f["creason"] ?? "" }, now), "vg_ok_asked", ["cref", "cname", "ccontact", "cgroup", "creason"]); }
    if (k === "cfix") { f["ckind"] = "contact"; f["cref"] = x; return done(null, "vg_rc_rule"); } if (k === "cyes" || k === "cno") return done(R.answerChange(id, role, by, Number(x), k === "cyes", now), k === "cyes" ? "rc_ok_saved" : "rc_ok_saved");
    if (k === "sask") return done(R.askStep(id, role, by, f["sq"] ?? R.names(v)[0]?.id ?? "main", f["sname"] ?? "", f["sreason"] ?? "", now), "vg_ok_asked", ["sq", "sname", "sreason"]); if (k === "syes" || k === "sno") return done(R.answerStep(id, role, by, k === "syes", now), k === "syes" ? "rc_ok_saved" : "rc_ok_saved");
    if (k === "show") return done(R.show(id, role, by, true, "", now), "vg_rr_shown"); if (k === "hide") return done(R.show(id, role, by, false, f["rwhy"] ?? "", now), "vg_rr_taken", ["rwhy"]);
    if (k === "padd") { const w = R.give(id, role, by, f["pname"] ?? "", f["pright"] ?? "observer", now); return done(w === "twice" ? "asked" : w, "rc_ok_saved", ["pname"]); } if (k === "pdrop") return done(R.take(id, role, by, x, now), "vg_ok_dropped");
    if (k === "away" || k === "back") { const w = R.putAway(id, role, by, k === "away", now); if (!w) this.showAway = k === "away" ? false : this.showAway; return done(w, k === "away" ? "rc_ok_saved" : "rc_ok_saved"); } if (k === "alist") { this.showAway = !this.showAway; return done(null, ""); } return null;
  }
  /** Practice: the open vote has its messages, one address that came back and one correction waiting; the older one shows a full book. */
  start(ids: readonly string[], t: (k: string) => string): void {
    const now = this.now(), [a, b] = ids, R = this.R; if (!a || !b) return; const va = this.E.votes.get(a)!, vb = this.E.votes.get(b)!;
    for (const v of [va, vb]) { const day = v.opens - 5 * VU_DAY; ([["created", v.title], ["roll_locked", String(v.roll.length)], ["tested", ""]] as const).forEach(([k, w], i) => R.write(v.id, "Olga", k, w, day + i * 3600)); R.plan(v.id, "owner", "Olga", { kind: "invitation", at: v.opens, subject: "", words: "", to: "everybody", group: "" }, v.opens - VU_DAY); R.write(v.id, "Olga", "opened", "", v.opens); }
    R.give(a, "owner", "Olga", "Vic", "helper", now - 7200); R.plan(a, "owner", "Olga", { kind: "reminder", at: va.closes - VU_DAY, subject: t("vg_rm_h_subject"), words: t("vg_rm_h_words"), to: "everybody", group: "" }, now - 3600); R.bounced(a, "M7"); R.askChange(a, "owner", "Paul", { kind: "contact", ref: "M4", contact: "daniel@example.org", reason: t("vg_rc_h_reason") }, now - 1800); R.write(b, "Olga", "closed", String(vb.voted.size), vb.closes);
  }
}
