/** Small things on a business's own help desk that save steps (SUPPORT, "rows J", 2026-12-30): several steps with one press, following a ticket, what happened on it,
 *  ready answers of one's own, a list under headings or as a file, and the times after the first answer. The rules are the engine's (ts/src/ownhelp.ts); this part only
 *  draws. Words: prefix otj_. Drawn inside ts/src/ownhelpview.ts, which hands in its own fields and buttons. */
import { SUPPORT_PLANS } from "./supportplans.generated.js";
import type { OhhKit } from "./ownhandview.js";
import type { OhQuickThen, OhRes, OhTicket, OwnHelpDesk } from "./ownhelp.js";
import type { OutDoc } from "./outputs.js";

interface OtjLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; num: (n: number) => string; when: (at: number) => string }
type OtjOpt = { value: string; label: string };
const OTJ_STEP: Readonly<Record<OhQuickThen, string>> = { label: "ohd_label", urgent: "ohw_urgent", kind: "ohw_kind", mark: "cc_col_status", note: "sud_note", wait: "sud_wait", pass: "sul_pass" };
const otjName = (rows: readonly { id: string; name: string }[], id: string): string => rows.find((x) => x.id === id)?.name ?? "–";
const otjOf = (D: OwnHelpDesk, k: OhQuickThen, v: string): string => (k === "label" ? otjName(D.labels, v) : k === "kind" ? otjName(D.kinds, v) : k === "mark" ? otjName(D.marks, v) : k === "pass" ? otjName(D.teams, v) : k === "note" ? v : "");

// ---- several steps with one press
export const otjSays = (L: OtjLook, D: OwnHelpDesk, q: { does: readonly { then: OhQuickThen; value: string }[] }): string => q.does.map((d) => { const x = otjOf(D, d.then, d.value); return `${L.t(OTJ_STEP[d.then])}${x ? `: ${x}` : ""}`; }).join(" · ");
export function otjForm(L: OtjLook, K: OhhKit, D: OwnHelpDesk, f: Readonly<Record<string, string>>): string {
  const v = (k: string): string => f[k] ?? "", none = { value: "", label: L.t("ohb_nothing") }, pick = (id: string, k: string, label: string, rows: readonly { id: string; name: string }[]): string => (rows.length ? K.pick(id, k, label, v(k), [none, ...K.sorted(rows.map((x) => ({ value: x.id, label: x.name })))], false) : "");
  const last: OtjOpt[] = [none, { value: "wait", label: L.t("sud_wait") }, ...(D.teams.length > 1 ? K.sorted(D.teams.map((x) => ({ value: `pass:${x.id}`, label: `${L.t("sul_pass")}: ${x.name}` }))) : [])];
  return `<p>${L.esc(L.t("otj_quick_rule"))}</p>${K.box("ohvName", "name", "ohv_name", v("name"), L.t("sud_refund"))}<div class="ohv-days ohr-wide" id="otjUrgent" tabindex="-1">${K.toggle("ohv:must", L.t("ohv_t_urgent"), v("must") === "1")}</div>${pick("otjLabel", "q_label", "ohd_label", D.labels)}${pick("otjKind", "q_kind", "ohw_kind", D.kinds)}${pick("otjMark", "q_mark", "cc_col_status", D.marks)}${K.box("otjNote", "q_note", "sud_note_only", v("q_note"), L.t("sud_note_hint"), true)}${K.pick("otjLast", "q_last", "ohv_then", v("q_last"), last, false)}`;
}
export function otjSteps(f: Readonly<Record<string, string>>): { then: string; value: string }[] {
  const v = (k: string): string => (f[k] ?? "").trim(), last = v("q_last"); return [...(["label", "kind", "mark", "note"] as const).filter((k) => v(`q_${k}`)).map((k) => ({ then: k as string, value: v(`q_${k}`) })), ...(v("must") === "1" ? [{ then: "urgent", value: "" }] : []), ...(last ? [last === "wait" ? { then: "wait", value: "" } : { then: "pass", value: last.slice(5) }] : [])];
}
export function otjFill(D: OwnHelpDesk, id: string): Record<string, string> {
  const q = D.quicks.find((x) => x.id === id), out: Record<string, string> = { name: q?.name ?? "" }; for (const d of q?.does ?? []) { if (d.then === "urgent") out["must"] = "1"; else if (d.then === "wait") out["q_last"] = "wait"; else if (d.then === "pass") out["q_last"] = `pass:${d.value}`; else out[`q_${d.then}`] = d.value; } return out;
}
export const otjPress = (L: OtjLook, K: OhhKit, D: OwnHelpDesk): string => (D.quicks.length ? `<section class="sup-card"><h2>${L.esc(L.t("otj_quick"))}</h2><p>${L.esc(L.t("otj_quick_rule"))}</p><div class="ohv-days ohr-wide" role="group" aria-label="${L.esc(L.t("otj_quick"))}">${K.sorted(D.quicks.map((q) => ({ value: q.id, label: q.name }))).map((q) => `<button type="button" class="ohv-day" data-act="ohv:quick:${L.esc(q.value)}" dir="auto">${L.esc(q.label)}</button>`).join("")}</div></section>` : "");
/** What was done and, by name, what was not possible. */
export const otjDone = (L: OtjLook, r: { done?: readonly OhQuickThen[]; left?: readonly { id: OhQuickThen; why: string }[] }): string => `${L.t("ohb_many", { n: L.num(r.done?.length ?? 0), m: L.num(r.left?.length ?? 0) })}${r.left?.length ? ` ${r.left.map((x) => L.t(OTJ_STEP[x.id])).join(", ")}.${r.left.some((x) => x.id === "wait" && x.why === "step") ? ` ${L.t("sud_answer_first")}` : ""}` : ""}`;

// ---- following, and what happened
export const otjFollow = (L: OtjLook, x: OhTicket, me: string): string => { const on = x.follow?.includes(me) === true; return `<div class="sup-btns"><button type="button" data-act="ohv:follow:${on ? "" : "1"}" aria-pressed="${on}">${L.esc(L.t(on ? "otj_unfollow" : "otj_follow"))}</button></div>`; };
const OTJ_LOG: Readonly<Record<string, string>> = { opened: "sud_h_opened", given: "sud_h_given", back_in_line: "sud_h_back", passed: "sul_moves", to_lead: "sud_lead", for_customer: "ohw_customer", solved: "sup_s_resolved", opened_again: "sup_again", urgent: "ohw_urgent", changed: "ohp_changed", marked: "cc_col_status", merged_in: "ohb_merge", nearly_late: "sud_c_at_risk", again_late: "sud_c_missed", aside: "ohb_aside", aside_over: "ohb_back", asked_team: "sud_side", asked_person: "ohw_expert", asked_yes: "sch_a_title", words_hidden: "ohf_hide", written_down: "ohb_for", split_off: "oha_split", tied: "ohv_tie", no_rating: "ohb_norate", rule_aside: "ohb_aside", rule_ask_team: "sud_side" };
/** The way of a ticket, step by step, for the team: what, when, by whom and why. */
export function otjHistory(L: OtjLook, D: OwnHelpDesk, x: OhTicket, name: (id: string) => string): string {
  const rows = x.steps.filter((s) => OTJ_LOG[s.what]); if (!rows.length) return "";
  const more = (s: OhTicket["steps"][number]): string => [s.what === "given" ? name(s.to ?? "") : s.what === "passed" || s.what === "asked_team" ? otjName(D.teams, s.to ?? "") : s.what === "marked" ? (s.to ? otjName(D.marks, s.to) : "–") : "", s.by === x.customer ? x.name : s.by === "rule" ? L.t("ohv_rules") : name(s.by), s.what === "passed" || s.what === "to_lead" ? s.why ?? "" : ""].filter(Boolean).join(" · ");
  return `<details class="owp-may otj-log"><summary>${L.esc(L.t("sud_history"))} ${L.esc(L.num(rows.length))}</summary><ol data-order="fixed" data-why="time_size">${rows.map((s) => `<li><span>${L.esc(L.when(s.at))}</span> <span><strong>${L.esc(L.t(OTJ_LOG[s.what]!))}</strong>${more(s) ? ` <span dir="auto">${L.esc(more(s))}</span>` : ""}</span></li>`).join("")}</ol></details>`;
}

// ---- ready answers of one's own
export function otjOwn(L: OtjLook, K: OhhKit, D: OwnHelpDesk, me: string, f: Readonly<Record<string, string>>, draft: string): string {
  const mine = D.ready.filter((a) => a.own === me), open = f["own_open"] === "1";
  return `<details class="owp-may"${open ? " open" : ""}><summary>${L.esc(L.t("otj_own"))}${mine.length ? ` ${L.esc(L.num(mine.length))}` : ""}</summary>${mine.length ? `<ul class="sup-list" data-order="alpha">${K.sorted(mine.map((a) => ({ value: a.id, label: a.title }))).map((a) => `<li class="sup-row sup-k"><span class="sup-title" dir="auto">${L.esc(a.label)}</span>${mine.find((x) => x.id === a.value)!.approved ? "" : `<span>${L.esc(L.t("ohv_waits_yes"))}</span>`}<div class="sup-btns">${K.btn(`ohv:owndrop:${a.value}`, "olv_remove", "", ` aria-label="${L.esc(L.t("olv_remove"))}: ${L.esc(a.label)}"`)}</div></li>`).join("")}</ul>` : ""}<div data-form>${K.must(K.box("otjOwn", "own_title", "ohv_title", f["own_title"] ?? "", L.t("sup_is_delivery_late")), "otjOwn")}<div class="sup-btns">${K.btn("ohv:ownkeep", "otj_keep", "", draft.trim() ? " data-send" : ` disabled data-why="${L.esc(L.t("sud_empty"))}"`)}</div></div></details>`;
}
/** Kept under its title; the same title again changes it. */
export function otjKeep(D: OwnHelpDesk, me: string, title: string, text: string, lang: string, at: number): OhRes {
  const old = D.ready.find((a) => a.own === me && a.title === title.trim()), x = { title, text: { [lang]: text.trim() } }; return old ? D.setReady(me, old.id, x, at) : D.addReady(me, { ...x, own: true }, at);
}

// ---- the times after the first answer
export function otjTimes(L: OtjLook, K: OhhKit, f: Readonly<Record<string, string>>, opts: readonly OtjOpt[]): string {
  const all = [{ value: "0", label: L.t("ohx_never") }, ...opts]; return `${K.pick("otjNext", "tnext", "otj_next_in", f["tnext"] ?? "0", all, false)}${K.pick("otjEvery", "tevery", "otj_every", f["tevery"] ?? "0", all, false)}`;
}
/** Beside the marks of a ticket: when the customer hears something again. */
export const otjDue = (L: OtjLook, x: OhTicket, now: number): string => (x.due && x.solved === null ? ` <span>${now >= x.due.at ? `<strong>${L.esc(L.t("sud_c_missed"))}</strong> ` : ""}${L.esc(L.t("otj_next_by", { time: L.when(x.due.at) }))}</span>` : "");

// ---- a list under headings, or as a file
export const otjGroups = (L: OtjLook, words: Readonly<Record<string, string>>): OtjOpt[] => SUPPORT_PLANS.desk.views.groups.map((k) => ({ value: k, label: L.t(words[k]!) }));
export function otjGrouped(L: OtjLook, K: OhhKit, list: readonly OhTicket[], of: (x: OhTicket) => string, row: (x: OhTicket) => string): string {
  const by = new Map<string, OhTicket[]>(); for (const x of list) { const k = of(x) || "–"; by.set(k, [...(by.get(k) ?? []), x]); }
  return K.sorted([...by.keys()].map((k) => ({ value: k, label: k }))).map((g) => `<h3 class="otj-h" dir="auto">${L.esc(g.label)} ${L.esc(L.num(by.get(g.value)!.length))}</h3><ul class="sup-list" data-order="fixed" data-why="time_size">${by.get(g.value)!.map(row).join("")}</ul>`).join("");
}
/** The tickets of a list with the columns the screen has; a ticket that asks for a reason shows only its number. */
export function otjDoc(L: OtjLook & { business: string; dir: "ltr" | "rtl" }, title: string, list: readonly OhTicket[], hidden: (x: OhTicket) => boolean, cols: readonly { label: string; of: (x: OhTicket) => string }[]): OutDoc {
  const full = `${L.business} · ${title}`;
  return { title: full, about: [], sections: [{ heading: title, table: { head: [L.t("ohv_work"), L.t("oht_customer"), L.t("ohv_text"), ...cols.map((c) => c.label)], rows: list.map((x) => (hidden(x) ? [x.ref, "", "", ...cols.map(() => "")] : [x.ref, x.name, x.text, ...cols.map((c) => c.of(x))])), num: [] } }], lang: L.lang, dir: L.dir, file: full };
}
