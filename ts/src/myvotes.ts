/** My votes (VOTE UPDATE 68.14, build section 7; account.lynkomni.com/votes): every vote this person may take part in, what waits for them
 *  first, and the receipts they chose to keep. The cloud says what is here (services/vote_voter.py mine, keep_receipt, forget_receipt); the
 *  ballot itself opens at vote.lynkomni.com, never inside the account, and nothing here can show how somebody voted. Words: web/vote
 *  (prefix vt_mine_); acts are `${prefix}...`; styles are those of web/shell/mydata.css. */
import { noticeHtml } from "./errorbox.js";
import { VOTE_ASK, VOTE_HOST } from "./votehost.generated.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** Times are milliseconds. `again`: the organiser lets a voter vote again until it closes. */
export interface MvVote { id: string; title: string; from: string; when: "soon" | "early" | "open" | "closed"; opens: number | null; closes: number | null; voted: boolean; again: boolean; receipt: string | null; results: boolean }
export interface MvLook { t: Tf; esc: (s: string) => string; icon: (id: string) => string; when: (at: number) => string; prefix: string }
type Told = { level: "info" | "success" | "error"; word: string; site?: string };

/** Waiting for this person: open now and not voted yet. */
export const mvWaits = (v: MvVote): boolean => !v.voted && (v.when === "open" || v.when === "early");
export const mvMayVote = (v: MvVote): boolean => (v.when === "open" || v.when === "early") && (!v.voted || v.again);
export class MyVotes {
  told: Told | null = null; sure: string | null = null;
  constructor(public list: MvVote[]) {}
  /** Returns the place to open (host and path), or "" when the act stays on this page. Offline nothing changes and it says so. */
  act(what: string, id: string, online: boolean): string {
    const v = this.list.find((x) => x.id === id), sure = this.sure === id; this.told = null; this.sure = null;
    if (!v || what === "keep") return "";
    if (!online) { this.told = { level: "error", word: "pd_err_online" }; return ""; }
    if (what === "vote" && mvMayVote(v)) return this.go(VOTE_HOST.host + VOTE_HOST.my_ballot);
    if (what === "results" && v.results) return this.go(VOTE_HOST.host + VOTE_HOST.results);
    if (what === "check" && v.receipt) return this.go(VOTE_HOST.host + VOTE_HOST.check);
    if (what === "drop" && v.receipt) { if (!sure) this.sure = id; else { v.receipt = null; this.told = { level: "success", word: "vt_mine_dropped" }; } }
    return "";
  }
  private go(site: string): string { this.told = { level: "info", word: "vt_mine_at", site }; return site; }
}

/** An invitation to vote inside a chat: what and until when. Its button opens the person's own ballot, never the ballot in the chat. */
export function voteCardHtml(v: MvVote, o: MvLook): string {
  const { t, esc } = o; return `<span class="mv-card"><strong data-names="off">${esc(v.title)}</strong>${v.closes === null ? "" : `<span>${esc(t(v.when === "closed" ? "vt_closed" : "vt_closes", { when: o.when(v.closes) }))}</span>`}${mvMayVote(v) ? `<button type="button" class="secondary" data-act="${esc(`${o.prefix}vote:${v.id}`)}"><span>${esc(t(v.voted ? "vt_mine_again" : "vt_begin"))}</span></button>` : ""}</span>`;
}
/** LynkAssist's answers for voters, from the register. It never suggests a choice; works without the internet. */
const askHtml = (o: MvLook): string => `<div class="card md md-next"><h2 class="mv-ask">${o.icon("product-assist")}<span>${o.esc(o.t("vt_ask_h"))}</span></h2>${VOTE_ASK.map((x) => `<details><summary>${o.esc(o.t(x.q))}</summary><p>${o.esc(o.t(x.a))}</p></details>`).join("")}</div>`;

export function myVotesHtml(M: MyVotes, o: MvLook): string {
  const { t, esc } = o, p = o.prefix;
  const btn = (act: string, word: string, v: MvVote, main = false): string => `<button type="button" class="${main ? "primary" : "secondary"}" data-act="${esc(`${p}${act}:${v.id}`)}" aria-label="${esc(`${t(word)}: ${v.title}`)}"><span>${esc(t(word))}</span></button>`;
  const line = (icon: string, text: string): string => `<p class="md-state">${o.icon(icon)}<span>${esc(text)}</span></p>`;
  const row = (v: MvVote): string => {
    const time = v.when === "closed" ? t("vt_closed") : v.when === "soon" ? (v.opens === null ? "" : t("vt_opens", { when: o.when(v.opens) })) : v.closes === null ? "" : t("vt_closes", { when: o.when(v.closes) });
    return `<li><div><p class="note" data-names="off">${esc(v.from)}</p><h3 data-names="off">${esc(v.title)}</h3></div>${v.voted ? line("ui-check", t("vt_voted")) : ""}${v.when === "early" && !v.voted ? line("ui-info", t("vt_early")) : ""}${time ? line("ui-info", time) : ""}
      ${v.receipt ? `<p><strong>${esc(t("vt_receipt"))}</strong></p><p class="deeplink" dir="ltr">${esc(v.receipt.replace(/(.{8})/g, "$1 ").trim())}</p>` : ""}${M.sure === v.id ? noticeHtml(t, { level: "warning", text: t("vt_mine_sure") }) : ""}
      <div class="actions">${M.sure === v.id ? btn("drop", "vt_mine_drop", v) + btn("keep", "vt_mine_hold", v) : `${mvMayVote(v) ? btn("vote", v.voted ? "vt_mine_again" : "vt_begin", v, !v.voted) : ""}${v.results ? btn("results", "vt_mine_results", v) : ""}${v.receipt ? btn("check", "vt_check", v) + btn("drop", "vt_mine_drop", v) : ""}`}</div></li>`;
  };
  const part = (word: string, rows: readonly MvVote[]): string => (rows.length ? `<h2>${esc(t(word))}</h2><ul class="md-list" role="list" data-order="fixed" data-why="time_size">${rows.map(row).join("")}</ul>` : "");
  const told = M.told ? noticeHtml(t, M.told.level === "error" ? { level: "error", text: t(M.told.word), how: t("fd_go_online") } : { level: M.told.level, text: t(M.told.word, { site: M.told.site ?? "" }) }) : "";
  const wait = M.list.filter(mvWaits), rest = M.list.filter((v) => !mvWaits(v)), by = (a: MvVote, b: MvVote): number => (a.closes ?? Infinity) - (b.closes ?? Infinity);
  return `<div class="card md">${told}${M.list.length ? part("vt_mine_wait", [...wait].sort(by)) + part("vt_mine_rest", [...rest].sort((a, b) => Number(a.when === "closed") - Number(b.when === "closed") || by(a, b))) : `<p>${esc(t("vt_mine_none"))}</p>`}${M.list.some((v) => v.receipt) ? `<p class="muted md-next">${esc(t("vt_receipt_note"))}</p>` : ""}</div>${askHtml(o)}`;
}
