/** My checks (CHECK UPDATE, blueprint 117.6; account.lynkomni.com/checks): the person's side of LynkCheck. Who asks and why, before anything
 *  starts; every check with its answer in words, how often it was opened and until when it is good; stop sharing, say it is wrong, delete.
 *  The rules are core/checkcases.py and services/check_cases.py: this part shows what the cloud says and only ever asks for a change, so
 *  nothing here works without the internet. A result never says what a partner found. Words: web/check (prefix mc_); acts are `${prefix}...`. */
import { noticeHtml } from "./errorbox.js";
import { outputsHtml } from "./outputs.js";
import type { OutDoc } from "./outputs.js";
import { YesAnswer, yesAnswerHtml } from "./yesno.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export type McState = "asked" | "running" | "review" | "passed" | "not_passed" | "withdrawn" | "stopped" | "refused" | "closed";
export interface McStep { step: string; result: "waiting" | "passed" | "not_passed" | "please_check"; fix?: string }
/** `reuse`: steps the person already passed and may show again. `lawDay`: the law keeps it until then. Days are ISO dates; `fee` is whole US cents. */
export interface McCheck { id: string; name: string; handle: string; why: string; months: number; fee: number; steps: McStep[]; reuse: string[]; state: McState; looked: number; until?: string; lawDay?: string; answerDay?: string }
/** A detail the person changed: who still holds a check that used it. `on` is who the person chose to tell; nobody is chosen beforehand. */
export interface McUpdate { detail: "identity_paper" | "address" | "name"; who: { id: string; name: string }[]; on: string[] }
/** A message the person got about a check: its kind in catalog/messages.v1.json and when. */
export interface McMessage { kind: string; at: string; name?: string; day?: string }
export interface McTold { level: "success" | "error"; word: string; day?: string }
export interface McLook { t: Tf; esc: (s: string) => string; icon: (id: string) => string; day: (iso: string) => string; usd: (cents: number) => string; prefix: string; lang?: string; /** The person's own badge with its changing numbers (ts/src/badgesview.ts bgMineHtml). */ badge?: () => string }

const MC_MOVES: Record<string, { from: readonly McState[]; to: McState; word: string }> = {
  yes: { from: ["asked"], to: "running", word: "mc_ok_yes" }, no: { from: ["asked"], to: "refused", word: "mc_ok_no" },
  notme: { from: ["asked", "running", "review"], to: "stopped", word: "mc_ok_notme" }, stop: { from: ["running", "review", "passed", "not_passed"], to: "withdrawn", word: "mc_ok_stop" },
};
const MC_DONE: readonly McState[] = ["passed", "not_passed", "withdrawn", "stopped", "refused", "closed"];
/** May the person do this now? The cloud checks again. */
export const mcMay = (c: McCheck, act: string): boolean => act === "wrong" ? c.state === "passed" || c.state === "not_passed" : act === "delete" ? MC_DONE.includes(c.state) && !c.lawDay : (MC_MOVES[act]?.from ?? []).includes(c.state);

/** What the page holds: the checks as the cloud last said, what is being typed and the last answer. */
export class MyChecks {
  told: McTold | null = null; writing: string | null = null; sure: string | null = null; words = ""; reuse = new Set<string>();
  constructor(public list: McCheck[], private readonly answerBy: () => string, private readonly lawDay: (c: McCheck) => string | null = () => null, public update: McUpdate | null = null, public messages: readonly McMessage[] = [], readonly yes: YesAnswer = new YesAnswer(() => null, () => false)) {}
  /** One act of the person. Offline nothing changes and it says so. */
  act(what: string, id: string, online: boolean): boolean {
    if (what === "tell" || what === "untold" || what === "told") return this.tell(what, id, online);
    if (/^yn(look\d?|yes|no)$/.test(what)) { this.told = null; this.yes.act(what, online); return !this.yes.told.match(/bad|online/); }
    const c = this.list.find((x) => x.id === id); this.told = null; const sure = this.sure === id; this.sure = null;
    if (!c) return false;
    if (what === "keep") return true;
    if (what === "reuse") { if (this.reuse.has(id)) this.reuse.delete(id); else if (c.reuse.length) this.reuse.add(id); return true; }
    if (what === "write") { this.writing = this.writing === id ? null : id; this.words = ""; return true; }
    if (!online) { this.told = { level: "error", word: "mc_online" }; return false; }
    if (!mcMay(c, what)) return false;
    if (what === "delete" && !sure) { this.sure = id; return true; }                 // asked once more, because it cannot come back
    if (what === "delete") {
      const day = this.lawDay(c);
      if (day) { c.lawDay = day; this.told = { level: "success", word: "mc_ok_later", day }; return true; }
      this.list = this.list.filter((x) => x !== c); this.told = { level: "success", word: "mc_ok_gone" }; return true;
    }
    if (what === "wrong") {
      if (!this.words.trim()) { this.told = { level: "error", word: "mc_wrong_q" }; return false; }
      c.state = "review"; c.answerDay = this.answerBy(); this.writing = null; this.words = ""; this.told = { level: "success", word: "mc_ok_wrong", day: c.answerDay }; return true;
    }
    if (what === "yes" && this.reuse.has(id)) for (const s of c.steps) if (c.reuse.includes(s.step)) s.result = "passed";
    c.state = MC_MOVES[what]!.to; if (what === "yes" && c.steps.every((s) => s.result === "passed")) c.state = "passed";
    this.told = { level: "success", word: MC_MOVES[what]!.word }; return true;
  }
  /** Who hears that a detail changed: only the ones the person ticked, and never the detail itself. */
  private tell(what: string, id: string, online: boolean): boolean {
    const u = this.update; this.told = null; if (!u) return false;
    if (what === "tell") { if (!u.who.some((w) => w.id === id)) return false; u.on = u.on.includes(id) ? u.on.filter((x) => x !== id) : [...u.on, id]; return true; }
    if (!online) { this.told = { level: "error", word: "mc_online" }; return false; }
    if (what === "told" && !u.on.length) { this.told = { level: "error", word: "mc_up_pick" }; return false; }
    this.told = { level: "success", word: what === "told" ? "mc_ok_told" : "mc_ok_nobody" }; this.update = null; return true;
  }
}

const MC_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-close", review: "ui-user", running: "ui-sync" };
export function myChecksHtml(M: MyChecks, L: McLook): string {
  const { t, esc, icon } = L, p = esc(L.prefix);
  const btn = (act: string, c: McCheck, word: string, cls = "secondary"): string => `<button type="button" class="${cls}" data-act="${p}${act}:${esc(c.id)}" aria-describedby="mc-${esc(c.id)}">${esc(t(word))}</button>`;
  const why = (c: McCheck): string => `<p>${esc(t("mc_why", { why: /^mc_eg_/.test(c.why) ? t(c.why) : c.why }))}</p>`;
  const who = (c: McCheck, title: string): string => `<h3 id="mc-${esc(c.id)}">${esc(title)}</h3><p class="muted"><bdi dir="ltr">@${esc(c.handle)}</bdi></p>`;
  const steps = (c: McCheck): string => `<ul class="mc-steps">${c.steps.map((s) => `<li>${icon(MC_ICON[s.result] ?? "ui-doc")}<span>${esc(t(`mc_s_${s.step}`))}</span></li>`).join("")}</ul>`;
  const asked = M.list.filter((c) => c.state === "asked"), rest = M.list.filter((c) => c.state !== "asked");
  const ask = (c: McCheck): string => {
    const free = M.reuse.has(c.id) && c.steps.every((s) => c.reuse.includes(s.step));
    return `<article class="card mc-ask" data-item="check">${who(c, t("mc_asks", { name: c.name }))}${why(c)}${steps(c)}<p>${esc(t("mc_sees"))}</p><p class="muted">${esc(t("mc_kept", { n: c.months }))} · <strong>${esc(c.fee && !free ? t("mc_fee", { amount: L.usd(c.fee) }) : t("mc_free"))}</strong></p>`
      + `${c.reuse.length ? `<label class="mc-reuse"><input type="checkbox" data-act="${p}reuse:${esc(c.id)}"${M.reuse.has(c.id) ? " checked" : ""}><span>${esc(t("mc_reuse"))}</span></label>` : ""}`
      + `<div class="actions">${btn("yes", c, "mc_yes", "primary")}${btn("no", c, "mc_no")}${btn("notme", c, "mc_notme")}</div></article>`;
  };
  const past = (c: McCheck): string => {
    const fixes = [...new Set(c.steps.filter((s) => s.result === "not_passed" && s.fix).map((s) => s.fix!))], day = (d: string): string => L.day(d);
    const facts = [c.until && c.state === "passed" ? t("mc_until", { day: day(c.until) }) : "", t("mc_looked", { n: c.looked }), c.lawDay ? t("mc_gone", { day: day(c.lawDay) }) : ""].filter(Boolean);
    const write = M.writing === c.id ? `<div class="mc-write"><label for="mcw-${esc(c.id)}">${esc(t("mc_wrong_q"))}</label><textarea id="mcw-${esc(c.id)}" data-in="${p}words" data-draft="${p}${esc(c.id)}" rows="3" maxlength="1000" placeholder="${esc(t("mc_wrong_eg"))}">${esc(M.words)}</textarea><p class="muted">${esc(t("mc_wrong_rule"))}</p><div class="actions">${btn("wrong", c, "mc_send", "primary")}</div></div>` : "";
    const acts = [mcMay(c, "notme") ? btn("notme", c, "mc_notme") : "", mcMay(c, "stop") ? btn("stop", c, "mc_share_stop") : "", mcMay(c, "wrong") ? btn("write", c, "mc_wrong") : "", mcMay(c, "delete") ? btn("delete", c, "mc_delete", M.sure === c.id ? "primary" : "secondary") : "", M.sure === c.id ? btn("keep", c, "cancel") : ""].join("");
    return `<article class="card" data-item="check">${who(c, c.name)}<p class="mc-state mc-${esc(c.state)}">${icon(MC_ICON[c.state] ?? "ui-info")}<strong>${esc(t(`mc_st_${c.state}`))}</strong></p>${why(c)}${steps(c)}`
      + `${c.state === "not_passed" && fixes.length ? `<div class="mc-fix"><h4>${esc(t("mc_next"))}</h4><ul>${fixes.map((f) => `<li>${esc(t(`mc_f_${f}`))}</li>`).join("")}</ul></div>` : ""}<p class="muted">${facts.map(esc).join(" · ")}</p>${acts ? `<div class="actions">${acts}</div>` : ""}${write}</article>`;
  };
  const u = M.update, offer = u ? `<section class="card mc-up" aria-labelledby="mc-u"><h2 id="mc-u">${esc(t(`mc_up_${u.detail}`))}</h2><p>${esc(t("mc_up_how"))}</p>${u.who.map((w) => `<label class="mc-reuse"><input type="checkbox" data-act="${p}tell:${esc(w.id)}"${u.on.includes(w.id) ? " checked" : ""}><span><bdi>${esc(w.name)}</bdi></span></label>`).join("")}<div class="actions"><button type="button" class="primary" data-act="${p}told:">${esc(t("mc_up_send"))}</button><button type="button" class="secondary" data-act="${p}untold:">${esc(t("mc_up_none"))}</button></div></section>` : "";
  const news = M.messages.length ? `<section aria-labelledby="mc-m"><h2 id="mc-m">${esc(t("mc_messages"))}</h2><ul class="mc-news">${M.messages.map((m) => `<li><span>${esc(t(`mm_${m.kind}`, { name: m.name ?? "", day: m.day ? L.day(m.day) : "" }))}</span><span class="muted">${esc(L.day(m.at))}</span></li>`).join("")}</ul></section>` : "";
  const said = M.told ? t(M.told.word, M.told.day ? { day: L.day(M.told.day) } : {}) : "";
  const told = !M.told ? "" : M.told.level === "error" ? noticeHtml(t, { level: "error", text: said, how: t(M.told.word === "mc_online" ? "fd_go_online" : M.told.word === "mc_up_pick" ? "mc_up_how" : "mc_wrong_eg") }) : noticeHtml(t, { level: "success", text: said });
  return `<div class="mc"><p class="muted">${esc(t("mc_intro"))}</p>${told}${offer}${L.badge ? `<section class="card" aria-labelledby="mc-b"><h2 id="mc-b">${esc(t("kg_mine"))}</h2>${L.badge()}</section>` : ""}${yesAnswerHtml(M.yes, { t, icon, prefix: L.prefix, lang: L.lang ?? "en" })}${asked.length ? `<section aria-labelledby="mc-w"><h2 id="mc-w">${esc(t("mc_waiting"))}</h2><div class="mc-list">${asked.map(ask).join("")}</div></section>` : ""}`
    + `<section aria-labelledby="mc-y"><h2 id="mc-y">${esc(t("mc_yours"))}</h2>${rest.length ? `<div class="mc-list">${rest.map(past).join("")}</div>` : `<div class="card"><p><strong>${esc(t("mc_none"))}</strong></p><p class="muted">${esc(t("mc_none_how"))}</p></div>`}</section>${rest.length ? `<section class="mc-out">${outputsHtml(t, esc, `${p}out`)}</section>` : ""}${news}</div>`;
}
/** One's checks as a document to keep: who asked, why, the answer and until when; the same words the page shows. */
export function mcDoc(M: MyChecks, L: McLook, title: string, lang: string, dir: "ltr" | "rtl"): OutDoc {
  const { t } = L, rows = M.list.filter((c) => c.state !== "asked").map((c) => [c.name, /^mc_eg_/.test(c.why) ? t(c.why) : c.why, c.steps.map((s) => t(`mc_s_${s.step}`)).join(", "), t(`mc_st_${c.state}`), c.until ? L.day(c.until) : "", t("mc_looked", { n: c.looked })]);
  return { title, about: [t("mc_intro")], sections: [{ heading: t("mc_yours"), table: { head: [t("of_col_who"), t("of_col_what"), t("mc_c_steps"), t("of_col_state"), t("wf_col_valid_until"), t("mc_c_opened")], rows } }], lang, dir, file: "lynkomni-checks" };
}
/** Every step and next step a person can meet, so a page carries their words. */
export const MC_WORDS = ["mc_s_email_code", "mc_s_phone_code", "mc_s_identity", "mc_s_over_age", "mc_s_address", "mc_s_right_to_work", "mc_s_qualification", "mc_s_reference", "mc_s_background", "mc_s_child_clearance", "mc_s_vouched",
  "mc_f_new_code", "mc_f_clear_paper", "mc_f_recent_paper", "mc_f_ask_record", "mc_f_ask_school", "mc_f_other_reference", "mc_f_other_voucher",
  "mc_st_running", "mc_st_review", "mc_st_passed", "mc_st_not_passed", "mc_st_withdrawn", "mc_st_stopped", "mc_st_refused", "mc_st_closed"] as const;
