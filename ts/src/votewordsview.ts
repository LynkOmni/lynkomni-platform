/** What voters wrote themselves, on the organiser's pages (LynkVote, every option on screen, piece 4): the written names with their spellings
 *  joined or set aside by two people before the result is certified, and the comments, mixed and without a name. Drawn inside voteorgview.ts
 *  on ts/src/voteorg.ts and ts/src/votewritten.ts. Words: web/office (prefix vg_); acts: of:vg:w:… */
import { noticeHtml } from "./errorbox.js";
import { VOTE } from "./vote.generated.js";
import type { LiveElections, VgElection } from "./voteorg.js";
import type { VuLook } from "./voterunview.js";
import { wnKey } from "./votewritten.js";

/** Every reason of the engine, in the words of what to do. */
export const VW_NO: Record<string, string> = { reason: "vg_n_reason", asked: "vg_ok_asked", two_people: "mq_n_same", join_unknown: "vg_w_n_pick", join_same: "vg_w_n_same", join_again: "vg_w_n_again", join_circle: "vg_w_n_again", locked: "vg_n_locked", role: "mq_n_role" };
export const vwPair = (a: string, b: string, reason = ""): string => (wnKey(b) ? `${a} = ${b}` : `${a}: ${reason}`);

export class VoteWordsView {
  private f: Record<string, string> = {};
  constructor(private readonly E: LiveElections, private readonly L: VuLook, private readonly write: (v: VgElection, kind: string, words: string) => void) {}
  reset(): void { this.f = {}; }
  html(v: VgElection): string {
    const { t, e, part, int } = this.L, role = this.L.who().role, C = this.E.comments(v.id, role); if (!this.E.writes(v)) return `<p class="note">${e(t("vg_w_off"))}</p>`; if (v.state !== "counted" && v.state !== "certified") return `<p class="note">${e(t("vg_w_wait"))}</p>`;
    const said = !v.comment ? "" : part("vg_cm_title", C.state === "off" ? `<p class="note">${e(t("vg_rn_right"))}</p>` : C.state === "few" ? `<p>${e(t("vg_cm_few", { n: int(VOTE.small_group_min) }))}</p>` : C.list.length ? `<ul class="vg-said" role="list" data-order="fixed" data-why="law">${C.list.map((x) => `<li data-names="off" dir="auto">${e(x)}</li>`).join("")}</ul>` : `<p>${e(t("fc_none"))}</p>`, "vg_cm_rule");
    return `${this.names(v, role)}${said}`;
  }
  private names(v: VgElection, role: string): string {
    const { t, e, int, part, btn, acts, sums, table } = this.L, all = this.E.written(v), j = v.join, may = role === "owner" || role === "manager", q = all.find((x) => x.id === (this.f["q"] ?? "")) ?? all[0]; if (!q) return "";
    const title = (k: number): string => v.show?.[k]?.title || (k ? t("vg_q_n", { n: int(k + 1) }) : v.title), res = v.result?.questions?.[q.k] ?? v.result, free = q.names.filter(([n]) => !q.joined.some(([a]) => wnKey(a) === wnKey(n)));
    const sel = (k: string, w: string, on: string, l: readonly (readonly [string, string])[]): string => `<label class="of-field" for="vgw-${k}"><span>${e(t(w))}</span><select id="vgw-${k}" data-in="of:vg:w:${k}">${l.map(([x, y]) => `<option value="${e(x)}"${x === on ? " selected" : ""}>${e(y)}</option>`).join("")}</select></label>`;
    const state = (n: string): string => { const on = q.joined.find(([a]) => wnKey(a) === wnKey(n)); return on ? (wnKey(on[1]) ? `= <strong data-names="off">${e(on[1])}</strong>` : e(t("vg_w_aside"))) : "—"; };
    const list = q.names.length ? table(["vg_w_name", "vg_votes_col", "of_col_state"], q.names.map(([n, c]) => [`<strong data-names="off" dir="auto">${e(n)}</strong>`, int(c), state(n)]), [1]) : `<p>${e(t("fc_none"))}</p>`;
    const facts: (readonly [string, string])[] = []; if (res?.unnamed) facts.push(["vg_w_unnamed", int(res.unnamed)]); if (res?.on_ballot) facts.push(["vg_w_listed", int(res.on_ballot)]);
    const a = free.some(([n]) => n === this.f["a"]) ? this.f["a"]! : "", b = this.f["b"] ?? "?", to = [...q.names.map(([n]) => n).filter((n) => wnKey(n) !== wnKey(a)), ...q.listed];
    const form = v.state !== "counted" || !may ? "" : j ? `<h3>${e(t("vg_ok_asked"))}</h3>${sums([["vg_w_name", vwPair(j.a, j.b, j.reason)], ["ct_col_by", j.by]])}${acts(btn("w:yes", "of_do_approve", "primary"), btn("w:no", "wh_n_refuse"))}`
      : free.length ? `<h3>${e(t("vg_w_join"))}</h3><div class="acl-form">${sel("a", "vg_w_name", a, [["", "—"], ...free.map(([n]) => [n, n] as const)])}${sel("b", "vg_w_same", b, [["?", "—"], ...to.map((n) => [n, n] as const), ["", t("vg_w_aside")]])}${b === "" ? `<label class="of-field" for="vgw-why"><span>${e(t("acl_f_reason"))}</span><input id="vgw-why" type="text" data-in="of:vg:w:why" autocomplete="off" data-draft data-must value="${e(this.f["why"] ?? "")}" placeholder="${e(t("vg_rs_h_reason"))}"></label>` : ""}</div>${acts(btn("w:ask", "vg_rc_ask"))}` : "";
    return part("vg_w_title", `${all.length > 1 ? `<div class="acl-form">${sel("q", "vg_q_ask", q.id, all.map((x) => [x.id, title(x.k)] as const))}</div>` : ""}${list}${facts.length ? sums(facts) : ""}${q.joined.length ? noticeHtml(t, { level: "info", text: t("vg_w_told") }) : ""}${form}`, "vg_w_rule");
  }
  input(k: string, value: string): void { this.f[k] = value; if (k === "q") { delete this.f["a"]; delete this.f["b"]; } }
  act(k: string, v: VgElection): { why: string | null; ok: string } | null {
    const { role, by } = this.L.who(), f = this.f, q = f["q"] ?? this.E.written(v)[0]?.id ?? "main", j = v.join;
    if (k === "ask") { const b = f["b"] ?? "?", why = !f["a"] || b === "?" ? "join_unknown" : this.E.askJoin(v.id, role, by, q, f["a"], b, f["why"] ?? ""); if (!why) { this.write(v, "asked", vwPair(f["a"]!, b, f["why"])); this.f = f["q"] ? { q: f["q"] } : {}; } return { why, ok: "vg_ok_asked" }; }
    if ((k === "yes" || k === "no") && j) { const why = this.E.answerJoin(v.id, role, by, k === "yes"); if (!why) this.write(v, k === "yes" ? "joined" : "agreed", `${vwPair(j.a, j.b, j.reason)}${k === "yes" ? "" : " -"}`); return { why, ok: k === "yes" ? "vg_w_ok" : "rc_ok_saved" }; } return null;
  }
}
