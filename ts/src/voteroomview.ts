/** A room, paper, a meeting and the organisation's own page, on the organiser's pages (LynkVote, every option on screen, piece 5). Drawn inside
 *  voteorgview.ts on ts/src/voterooms.ts. Words: web/office (prefix vg_z_); acts: of:vg:z:… */
import { copyFieldHtml } from "./copyfield.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { printPage } from "./outputs.js";
import { qrSvg } from "./qr.js";
import { VOTE } from "./vote.generated.js";
import { vbContest } from "./voteballot.js";
import type { VbQuestion } from "./voteballot.js";
import type { LiveElections, VgElection } from "./voteorg.js";
import type { LiveRun } from "./voterun.js";
import type { VuLook } from "./voterunview.js";
import { VROOM, vzShow, vzSpoilt, vzTyped } from "./voteroom.js";
import type { VzPaper } from "./voteroom.js";
import { LiveRooms } from "./voterooms.js";
import { wnAllowed } from "./votewritten.js";

/** Every reason of the engine, in the words of what to do. */
export const VZ_NO: Record<string, string> = { off: "vg_z_off", role: "vg_rn_right", state: "vg_n_locked", soon: "vg_n_locked", closed: "vg_n_locked", room: "vg_n_locked", name: "vg_r_name", ref: "vg_n_not_on_roll", voted: "vg_z_voted", paper: "vg_z_is_paper", asked: "vg_z_is_paper", many: "vg_z_many", empty: "vg_z_pile_rule", long: "vg_z_long", marks: "vg_z_marks", differs: "vg_z_differ", minutes: "vg_z_n_minutes", paper_only: "vg_z_no_paper", roll_first: "vg_n_first", not_ready: "vg_n_first" };
export interface VzLook extends VuLook { /** the business's handle, for its own page */ username: () => string; lang: () => string; dir: () => string }

/** One paper ballot: the questions with a box and a number for every name, room for a written name and a comment. No name, no number of its own. */
export function vzPaperPage(v: { title: string; comment?: boolean; show?: VgElection["show"] }, qs: readonly VbQuestion[], say: (q: VbQuestion, c: string) => string, t: (k: string, v?: Record<string, string | number>) => string, e: (s: string) => string, int: (n: number) => string, lang: string, dir: string): string {
  const row = (n: number, name: string): string => `<tr><td class="b"></td><td class="n">${e(int(n))}</td><td>${name}</td></tr>`;
  const one = (q: VbQuestion, k: number): string => `<section><h2>${e(v.show?.[k]?.title || (qs.length > 1 ? t("vg_q_n", { n: int(k + 1) }) : v.title))}</h2>${v.show?.[k]?.words ? `<p>${e(v.show[k]!.words!)}</p>` : ""}<p class="how">${e(t(`vg_e_${q.method}`))}</p><table>${q.candidates.map((c, i) => row(i + 1, `${e(say(q, c))}${v.show?.[k]?.names?.[i]?.about ? `<br><small>${e(v.show[k]!.names![i]!.about!)}</small>` : ""}`)).join("")}${Array.from({ length: wnAllowed(q) }, (_, i) => row(q.candidates.length + i + 1, `${e(t("vg_w_name"))}: <span class="line"></span>`)).join("")}</table></section>`;
  return `<!doctype html><html lang="${e(lang)}" dir="${e(dir)}"><head><meta charset="utf-8"><title>${e(v.title)}</title><style>@page{margin:15mm}body{font:13pt sans-serif}h1{font-size:20pt;margin:0 0 4mm}h2{font-size:15pt;margin:8mm 0 2mm}section{break-inside:avoid}table{border-collapse:collapse;inline-size:100%}td{padding:2.5mm 2mm;border-block-end:1px solid #999;vertical-align:middle}.b{inline-size:9mm}.b::before{content:"";display:block;inline-size:7mm;block-size:7mm;border:2px solid #000}.n{inline-size:9mm;font-weight:700}.line{display:inline-block;inline-size:80mm;border-block-end:1px solid #000}.how,small{color:#333;font-size:11pt}.c{block-size:30mm;border:1px solid #000;margin-block-start:2mm}</style></head><body><h1>${e(v.title)}</h1><p>${e(t("vg_z_no_name"))}</p>${qs.map(one).join("")}${v.comment ? `<section><h2>${e(t("vg_cm_title"))}</h2><div class="c"></div></section>` : ""}</body></html>`;
}

export class VoteRoomView {
  readonly Z: LiveRooms; private f: Record<string, string> = {}; private grid: DataGrid | null = null; private gridFor = ""; private code: { ref: string; code: string } | null = null; private bad: (string | null)[] = [];
  constructor(private readonly E: LiveElections, private readonly R: LiveRun, private readonly L: VzLook, private readonly now: () => number) { this.Z = new LiveRooms(E, R); }
  reset(): void { this.f = {}; this.grid = null; this.gridFor = ""; this.code = null; this.bad = []; }
  private box(k: string, w: string, was: string, eg: string, more = ""): string { const { e, t } = this.L; return `<label class="of-field" for="vgz-${k}"><span>${e(t(w))}</span><input id="vgz-${k}" type="text" data-in="of:vg:z:${k}" autocomplete="off" data-draft${more} value="${e(this.f[k] ?? was)}" placeholder="${e(eg)}"></label>`; }
  private may(v: VgElection, what: Parameters<LiveRun["may"]>[3]): boolean { const { role, by } = this.L.who(); return this.R.may(v.id, role, by, what); }
  private pileGrid(v: VgElection): DataGrid {
    const key = `${v.id}|${this.Z.pile(v.id)?.by ?? ""}`; if (this.grid && this.gridFor === key) return this.grid; this.gridFor = key; this.bad = []; const qs = this.E.questions(v), many = qs.length > 1;
    const cols = qs.flatMap((q, k) => [{ key: `a${k}`, label: many ? `#${k}` : "vg_z_marked", kind: "text" as const, eg: q.method === "irv" || q.method === "stv" ? "2 1 3" : "2" }, ...(wnAllowed(q) ? [{ key: `w${k}`, label: "vg_w_name", kind: "text" as const, eg: "Nia Okoro" }] : [])]);
    this.grid = new DataGrid("vgp", [...cols, ...(v.comment ? [{ key: "c", label: "vg_cm_title", kind: "text" as const, eg: "" }] : [])], 4); return this.grid;
  }
  html(v: VgElection): string {
    const { t, e, part } = this.L; if (!this.may(v, "voters")) return `<p class="note">${e(t("vg_rn_right"))}</p>`; const over = v.state === "closed" || v.state === "counted" || v.state === "certified";
    return `${this.room(v, over)}${this.paper(v, over)}${over ? "" : this.meeting(v)}${this.home(v)}${v.room || v.paper || over ? "" : part("vg_z_more", `<p>${e(t("vg_z_off"))}</p>`)}`;
  }
  private room(v: VgElection, over: boolean): string {
    if (!v.room) return ""; const { t, e, int, part, btn, acts, table, code } = this.L, l = this.Z.of(v.id), open = l.filter((r) => r.open), run = this.may(v, "run");
    const list = l.length ? table(["vg_z_name", "vg_voted", "of_col_state", "of_col_action"], l.map((r) => [`<strong data-names="off">${e(r.name)}</strong>`, r.voted >= VOTE.small_group_min ? int(r.voted) : "—", e(t(r.open ? "vg_s_open" : "bu_o_closed")), r.open && run ? btn(`z:shut:${r.id}`, "vg_z_close", "link", r.name) : "—"]), [1]) : "";
    const make = over || !run ? "" : `<div class="acl-form">${this.box("room", "vg_z_name", "", t("vg_z_h_name"))}</div>${acts(btn("z:room", "vg_z_open"))}`;
    const let_ = !open.length || v.state !== "open" ? "" : `<h3>${e(t("vg_z_let"))}</h3><div class="acl-form">${open.length > 1 ? `<label class="of-field" for="vgz-at"><span>${e(t("vg_z_name"))}</span><select id="vgz-at" data-in="of:vg:z:at">${open.map((r) => `<option value="${r.id}"${r.id === this.f["at"] ? " selected" : ""}>${e(r.name)}</option>`).join("")}</select></label>` : ""}${this.box("ref", "vg_c_voter", "", "M7", " data-must")}</div>${acts(btn("z:let", "vg_z_let", "primary"))}`;
    const shown = this.code ? `<div class="vg-big"><p>${e(t("vg_c_voter"))}: ${code(this.code.ref)}</p><p class="vg-code" dir="ltr">${e(vzShow(this.code.code))}</p><p>${e(t("vg_z_code", { n: int(VROOM.code.minutes) }))}</p>${acts(btn("z:hide", "vg_hide", "primary"))}</div>` : "";
    return part("vg_z_room", `${shown}${list}${let_}${make}`, "vg_z_room_rule");
  }
  private paper(v: VgElection, over: boolean): string {
    if (!v.paper) return ""; const { t, e, int, part, btn, acts, table, sums, code, nm } = this.L, s = this.Z.sums(v), p = this.Z.pile(v.id), by = this.L.who().by, l = [...(v.onPaper ?? [])]; if (this.Z.paperProblem(v)) return part("vg_z_paper", `<p>${e(t("vg_z_no_paper"))}</p>`);
    const facts = sums([["vg_z_asked", int(s.asked)], ["vg_z_joined", int(s.joined)], ["vg_spoilt", int(s.spoilt)], ["vg_z_left", int(s.left)]]), who = l.length ? table(["vg_c_voter", "crl_f_name", "of_col_action"], l.map((r) => [code(r), nm(v.roll.find((x) => x.ref === r)?.name ?? ""), !over && s.left > 0 ? btn(`z:online:${r}`, "vg_z_online", "link", r) : "—"])) : "";
    const ask = over ? "" : `<div class="acl-form">${this.box("pref", "vg_c_voter", "", "M7", " data-must")}</div>${acts(btn("z:paper", "vg_z_to", "primary"), btn("z:print", "vg_z_print"))}`;
    const waits = p ? noticeHtml(t, { level: "info", text: t("vg_z_waits", { name: p.by, n: int(p.rows.length) }) }) : "", grid = this.pileGrid(v);
    const pile = v.state !== "open" || s.left < 1 ? "" : part("vg_z_pile", `${waits}${p && p.by === by ? acts(btn("z:unpile", "of_grid_remove_short")) : `${grid.html((k, w) => (k.startsWith("#") ? t("vg_q_n", { n: int(Number(k.slice(1)) + 1) }) : t(k, w)), e, "of:vg", this.bad)}${acts(btn("z:pile", "rc_save", "primary"))}`}`, "vg_z_pile_rule");
    return `${part("vg_z_paper", `${facts}${who}${ask}`, "vg_z_paper_rule")}${pile}`;
  }
  private meeting(v: VgElection): string {
    const { t, e, int, part, btn, acts } = this.L; if (v.state !== "ready" && v.state !== "open") return ""; const code = this.Z.code(v.id), host = VOTE.voter.address.host, T = this.E.turnout(v.id);
    const big = `<div class="vg-big"><h3 data-names="off">${e(v.title)}</h3>${qrSvg(`https://${host}/meet#${code}`, t("vg_z_meet"), e)}<p dir="ltr"><strong>${e(host)}/meet</strong></p><p class="vg-code" dir="ltr">${e(vzShow(code))}</p>${v.state === "open" ? `<p>${e(t("vg_z_closes", { time: this.L.when(v.closes) }))}</p>` : ""}${T.voted >= VOTE.small_group_min ? `<p>${e(t("vg_voted"))}: ${e(int(T.voted))}</p>` : ""}</div>`;
    return part("vg_z_meet", `${big}${v.state === "ready" && this.may(v, "run") ? `<div class="acl-form">${this.box("minutes", "vg_z_minutes", "10", "10", ' inputmode="numeric"')}</div>${acts(btn("z:now", "vg_z_now", "primary"), btn("z:full", "vg_z_full"))}` : acts(btn("z:full", "vg_z_full"))}`, "vg_z_meet_rule");
  }
  private home(v: VgElection): string {
    const { t, e, part, btn, acts } = this.L, at = this.L.username(), url = `${VOTE.voter.address.host}/${at}`; if (!at) return "";
    return part("vg_z_home", `${copyFieldHtml(t, { name: t("vg_z_home"), value: url })}${this.may(v, "run") ? acts(btn(v.listed ? "z:unlist" : "z:list", v.listed ? "vg_z_unlist" : "vg_z_list")) : v.listed ? `<p>${e(t("vg_z_list"))}</p>` : ""}`, "vg_z_home_rule");
  }
  /** What stands in the typing table, or the numbers of the ballots that say something else. */
  private typed(v: VgElection): { rows: VzPaper[] } | { bad: number[] } {
    const qs = this.E.questions(v), bad: number[] = [], rows = this.pileGrid(v).filled().map((r, i): VzPaper => { if (vzSpoilt(r["a0"] ?? "")) return null; const answers = qs.map((q, k) => vzTyped(q, r[`a${k}`] ?? "")); if (answers.some((x) => x === null)) { bad.push(i + 1); return null; } const some = qs.map((q, k) => (wnAllowed(q) && vbContest(q, q.id).options ? [r[`w${k}`] ?? ""] : [])); return { answers: answers as number[][], names: some.some((x) => x.length) ? some : [], comment: r["c"] ?? "" }; });
    return bad.length ? { bad } : { rows };
  }
  gridAct(rest: string): boolean { return !!this.grid && this.grid.act(rest) >= 0; }
  input(k: string, value: string): void { this.f[k] = value; }
  gridInput(k: string, value: string): boolean { if (!this.grid || !k.startsWith("vgp")) return false; this.grid.input(k, value); return true; }
  act(k: string, x: string, v: VgElection): { why: string | null; ok: string; v?: Record<string, string | number> } | null {
    const { role, by } = this.L.who(), Z = this.Z, id = v.id, now = this.now(), f = this.f, int = this.L.int, say = (r: { why: string; numbers?: number[] } | null, ok = "rc_ok_saved", clear: readonly string[] = []): { why: string | null; ok: string; v?: Record<string, string> } => { if (!r) for (const c of clear) delete f[c]; return { why: r?.why ?? null, ok, v: { n: r?.numbers ? r.numbers.map(int).join(", ") : r?.why === "long" ? int(VROOM.paper.most_in_pile) : "", least: int(VROOM.meeting.minutes.least), most: int(VROOM.meeting.minutes.most) } }; };
    if (k === "room") return say(Z.openRoom(id, role, by, f["room"] ?? "", now), "rc_ok_saved", ["room"]); if (k === "shut") return say(Z.closeRoom(id, role, by, x, now));
    if (k === "let") { const r = Z.letIn(id, role, by, f["at"] ?? Z.of(id).find((y) => y.open)?.id ?? "", f["ref"] ?? "", now); if ("why" in r) return say(r); this.code = { ref: (f["ref"] ?? "").trim(), code: r.code }; delete f["ref"]; return { why: null, ok: "" }; } if (k === "hide") { this.code = null; return { why: null, ok: "" }; }
    if (k === "paper") return say(Z.toPaper(id, role, by, f["pref"] ?? "", now), "rc_ok_saved", ["pref"]); if (k === "online") return say(Z.backOnline(id, role, by, x, now)); if (k === "unpile") return say(Z.dropPile(id, role, by));
    if (k === "print") { const t = this.L.t; printPage(vzPaperPage(v, this.E.questions(v), (q, c) => (q.method === "yes_no" ? t(c === "yes" ? "acl_yes" : c === "no" ? "acl_no" : "vg_abstain") : c), t, this.L.e, int, this.L.lang(), this.L.dir())); return { why: null, ok: "" }; }
    if (k === "pile") { const r = this.typed(v); if ("bad" in r) return say({ why: "marks", numbers: r.bad }); const got = Z.typePile(id, role, by, r.rows, now); if (got && "why" in got) return say(got); this.grid = null; return { why: null, ok: got && "joined" in got ? "vg_z_ok_joined" : "rc_ok_saved", v: got && "joined" in got ? { n: int(got.joined) } : {} }; }
    if (k === "now") return say(Z.openNow(id, role, by, Number(f["minutes"] ?? 10), now), "vg_ok_open", ["minutes"]); if (k === "full") { if (typeof document !== "undefined") { const all = document.querySelectorAll<HTMLElement>(".vg-big"); void all[all.length - 1]?.requestFullscreen?.().catch(() => undefined); } return { why: null, ok: "" }; }
    if (k === "list" || k === "unlist") return say(Z.list(id, role, by, k === "list")); return null;
  }
}
