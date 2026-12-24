/** LynkChat's assistant on screen (enterprise step 11; catalog/service.v1.json answers_first; Johnny's CHT-02): whether it is on, the
 *  approved answers, the words that bring in a person, the test questions, a try-out that sends nothing, what it settled, and the
 *  labelled suggestion beside a conversation. Drawn only inside LynkChat's pages (ts/src/ccview.ts), from ts/src/chatassist.ts.
 *  Words live in web/office (prefix ca_). The host binds data-act (of:cc:ca:...) and data-in (of:cc:ca:...). */
import { LiveChatAssist, caDecide } from "./chatassist.js";
import type { CaDecision, CaReason } from "./chatassist.js";
import type { LiveInbox } from "./inboxlive.js";
import { SERVICE } from "./service.generated.js";
import { CHAT } from "./chat.generated.js";
import { agentHelpHtml } from "./chatview.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
type Said = { ok: boolean; text: string } | null;
export interface CaHost { t: Tf; inbox: () => LiveInbox; who: () => string; now: () => number; langs: () => [string, string][]; say: (n: Said) => void }
const AFV = SERVICE.answers_first, CA_WORDS = ["person", "topics", "thanks", "hello", "which", "handover"] as const;
const caEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CA_REFUSED = new Set(["test_first", "own", "too_few_tests", "untested", "person_words", "not_approved", "tests"]);
/** Reasons that say the same as another word on the page. */
const CA_REASON: Partial<Record<CaReason, string>> = { asked_person: "ca_f_person", not_helped: "ca_col_not_helped", person_topic: "ca_f_topics" };
const caList = (s: string): string[] => s.split(/[;；؛;]/).map((x) => x.trim()).filter(Boolean);

export class CaPart {
  A: LiveChatAssist; private f: Record<string, string> = {}; private did: string | null = null;
  private ans = new DataGrid("ans", [], 0); private q = new DataGrid("q", [], 0); private ansWhy: (string | null)[] = []; private qWhy: (string | null)[] = [];
  constructor(private h: CaHost) { this.A = new LiveChatAssist(h.inbox()); }
  private t = (k: string, v?: Record<string, string | number>): string => this.h.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:cc:ca:${caEsc(act)}">${caEsc(this.t(word))}</button>`; }
  private section(title: string, body: string, rule = "", v?: Record<string, string | number>): string { return `<section class="of-form"><h2>${caEsc(this.t(title))}</h2>${rule ? `<p class="note">${caEsc(this.t(rule, v))}</p>` : ""}${body}</section>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x)); if (!rows.length) return `<p class="note">${caEsc(this.t("sd_none"))}</p>`;
    return `<div class="dg-wrap${h.length >= 3 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 3 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${caEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${caEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private lang(id: string, key: string): string { const l = this.h.langs(), v = this.f[key] ?? l[0]![0]; return `<label class="of-field" for="${id}"><span>${caEsc(this.t("cc_f_language"))}</span><select id="${id}" data-in="of:cc:ca:f:${key}">${l.map(([a, b]) => `<option value="${caEsc(a)}"${a === v ? " selected" : ""}>${caEsc(b)}</option>`).join("")}</select></label>`; }
  private why(w: string): string { return this.t(CA_REFUSED.has(w) ? `ca_why_${w}` : w === "role" || w === "empty" || w === "placeholder" ? `sd_why_${w}` : "sd_why_state"); }
  private said(r: { ok: boolean; why?: string }, word: string, v?: Record<string, string | number>): boolean { this.h.say({ ok: r.ok, text: r.ok ? this.t(word, v) : this.why(r.why ?? "") }); return r.ok; }
  reason(r: CaReason): string { return this.t(CA_REASON[r] ?? `ca_r_${r}`); }
  private title(id: string): string { return (this.A.live?.cards.find((c) => c.id === id) ?? this.A.draft.cards.find((c) => c.id === id))?.title ?? ""; }

  private grid(which: "ans" | "q"): DataGrid {
    const cols: GridCol[] = which === "ans"
      ? [{ key: "title", label: "ca_f_title", kind: "text", hint: "ca_hint_title" }, { key: "lang", label: "cc_f_language", kind: "choice", options: this.h.langs() }, { key: "ask", label: "ca_f_ask", kind: "text", hint: "ca_hint_ask" }, { key: "answer", label: "ca_f_answer", kind: "text", hint: "ca_hint_answer" }]
      : [{ key: "lang", label: "cc_f_language", kind: "choice", options: this.h.langs() }, { key: "text", label: "pl_col_question", kind: "text", hint: "ca_hint_title" }, { key: "expect", label: "ca_f_expect", kind: "choice", options: [["person", this.t("ca_person")], ...this.A.draft.cards.map((c) => [c.id, c.title] as [string, string])] }];
    const g = new DataGrid(which, cols, 0), old = this[which]; g.rows = old.rows.length ? old.rows : [this.blank(which), this.blank(which)];
    (g as unknown as { pasted: string }).pasted = (old as unknown as { pasted: string }).pasted ?? ""; this[which] = g; return g;
  }
  private blank(which: "ans" | "q"): Record<string, string> { const lang = this.h.langs()[0]![0]; return which === "ans" ? { title: "", lang, ask: "", answer: "" } : { lang, text: "", expect: "person" }; }
  private typed(which: "ans" | "q"): Record<string, string>[] { return this.grid(which).rows.filter((r) => (which === "ans" ? ["title", "ask", "answer"] : ["text"]).some((k) => (r[k] ?? "").trim())); }

  page(): string {
    const A = this.A, r = A.report(), res = A.result;
    const status = `<p><strong>${caEsc(A.on ? this.t("ca_on", { n: A.live!.n }) : this.t("ca_off"))}</strong></p><div class="acl-acts">${A.on ? this.btn("stop", "ca_stop") : this.btn("on", "ca_switch_on", "primary")}</div>`;
    const answers = this.table(["ca_f_title", "cc_f_language", "ca_f_ask", "ca_f_answer", "of_col_action"], A.draft.cards.flatMap((c) => Object.entries(c.texts).map(([l, x], i) => [caEsc(c.title), caEsc(l), `<bdi>${caEsc(x.ask.join("; "))}</bdi>`, `<bdi lang="${caEsc(l)}">${caEsc(x.answer)}</bdi>`, i ? "" : this.btn(`remove:${c.id}`, "fw_remove")])));
    const wl = this.f["wlang"] ?? this.h.langs()[0]![0], w = A.draft.words[wl];
    const words = `<div class="acl-form">${this.lang("caWl", "wlang")}${CA_WORDS.map((k) => { const v = this.f[`w_${wl}_${k}`] ?? (w ? (Array.isArray(w[k]) ? (w[k] as string[]).join("; ") : w[k] as string) : ""); return `<label class="of-field" for="caW${k}"><span>${caEsc(this.t(`ca_f_${k}`))}</span><textarea class="of-note" data-draft id="caW${k}" rows="3" dir="auto" data-in="of:cc:ca:f:w_${wl}_${k}" placeholder="${caEsc(this.t(`ca_f_${k}`))}">${caEsc(v)}</textarea></label>`; }).join("")}</div><div class="acl-acts">${this.btn("words", "acl_save", "primary")}</div>`;
    const tests = this.table(["cc_f_language", "pl_col_question", "ca_f_expect"], A.draft.tests.map((x) => [caEsc(x.lang), `<bdi lang="${caEsc(x.lang)}">${caEsc(x.text)}</bdi>`, caEsc(x.expect === "person" ? this.t("ca_person") : this.title(x.expect))]));
    const outcome = res ? `<p><strong>${caEsc(this.t(res.passed ? "ca_passed" : "ca_not_passed"))}</strong> ${caEsc(this.t("ca_result", { right: res.right, asked: res.asked, wrong: res.wrong, pr: res.personRight, pa: res.personAsked }))}</p>` : "";
    const tryIt = `<div class="acl-form">${this.lang("caTl", "tlang")}<label class="of-field" for="caTry"><span>${caEsc(this.t("pl_col_question"))}</span><input id="caTry" data-in="of:cc:ca:f:try" autocomplete="off" dir="auto" value="${caEsc(this.f["try"] ?? "")}" placeholder="${caEsc(this.t("of_grid_eg", { x: this.t("ca_hint_title") }))}"></label></div>${this.did ? `<p role="status">${caEsc(this.did)}</p>` : ""}<div class="acl-acts">${this.btn("try", "ca_try_btn")}</div>`;
    const totals = this.table(["of_col_state", "cc_conversations"], AFV.outcomes.map((o) => [caEsc(this.t(o === "open" ? "acl_col_open" : `ca_o_${o}`)), String(r[o])]), [1]);
    const reasons = Object.entries(r.reasons).length ? this.table(["fw_reason", "cc_conversations"], Object.entries(r.reasons).map(([k, n]) => [caEsc(this.reason(k as CaReason)), String(n)]), [1]) : "";
    const used = r.cards.length ? this.table(["ca_f_title", "cc_col_uses", "ca_col_not_helped", "of_col_state"], r.cards.map((c) => [caEsc(c.title), String(c.used), String(c.not_helped), c.check ? `<strong>${caEsc(this.t("ca_check"))}</strong>` : ""]), [1, 2]) : "";
    return this.section("ca_status", status) + this.section("ca_report", totals + reasons + used, "ca_report_rule") + this.section("ca_answers", answers + this.grid("ans").html(this.h.t, caEsc, "of:cc:ca:ans", this.ansWhy) + `<div class="acl-acts">${this.btn("saveans", "acl_save", "primary")}</div>`, "ca_answers_rule")
      + this.section("ca_words", words, "ca_words_rule") + this.section("ca_tests", tests + this.grid("q").html(this.h.t, caEsc, "of:cc:ca:q", this.qWhy) + `<div class="acl-acts">${this.btn("saveq", "acl_save", "primary")}${this.btn("test", "ca_run")}${this.btn("approve", "fw_approve")}</div>${outcome}`, "ca_tests_rule", { n: AFV.min_tests }) + this.section("ca_try", tryIt);
  }
  /** Beside a conversation: what happened so far and the closest approved answers. The person decides and sends. */
  beside(conv: string): string {
    const g = this.A.suggest(conv, this.h.who(), this.h.now()); if (!g || (!g.cards.length && !g.reason && !g.tried.length)) return "";
    const lines = [g.reason ? this.t("ca_passed_why", { why: this.reason(g.reason) }) : "", g.tried.length ? this.t("ca_tried", { titles: g.tried.join(", ") }) : "", g.waited > 0 ? this.t("ca_waited", { n: g.waited }) : ""].filter(Boolean);
    return this.section("ca_suggest", agentHelpHtml(CHAT, { t: this.t }) + lines.map((x) => `<p>${caEsc(x)}</p>`).join("") + g.cards.map((c) => `<p><strong>${caEsc(c.title)}</strong><br><bdi>${caEsc(c.text)}</bdi></p><div class="acl-acts">${this.btn(`use:${c.id}`, "ca_use")}</div>`).join(""), "ca_suggest_rule");
  }
  private told(d: CaDecision): string { return d.do === "answer" ? this.t("ca_do_answer", { title: this.title(d.card) }) : d.do === "which" ? this.t("ca_do_which", { titles: d.cards.map((x) => this.title(x)).join(", ") }) : d.do === "thanks" ? this.t("ca_do_thanks") : this.t("ca_do_person", { why: this.reason(d.reason) }); }
  private saveAnswers(): void {
    const rows = this.typed("ans"), keep: Record<string, string>[] = [], why: string[] = []; let good = 0; if (!rows.length) { this.said({ ok: false, why: "empty" }, ""); return; }
    for (const r of rows) {   // the same subject in another language joins the same answer
      const title = (r["title"] ?? "").trim(), old = this.A.draft.cards.find((c) => c.title === title), text = { ask: caList(r["ask"] ?? ""), answer: r["answer"] ?? "" };
      const x = this.A.saveCard({ ...(old ? { id: old.id } : {}), title, texts: { ...(old?.texts ?? {}), [r["lang"]!]: text } }, this.h.who(), this.h.now());
      if (x.ok) good++; else { keep.push(r); why.push(this.whyKey(x.why ?? "")); }
    }
    this.ans.rows = keep; if (!keep.length) this.ans.rows = [this.blank("ans"), this.blank("ans")]; this.ansWhy = why; this.rowsSaid(good, why.length);
  }
  private whyKey(w: string): string { return CA_REFUSED.has(w) ? `ca_why_${w}` : w === "role" || w === "empty" || w === "placeholder" ? `sd_why_${w}` : "sd_why_state"; }
  private rowsSaid(good: number, bad: number): void { this.h.say(bad ? { ok: false, text: `${good ? `${this.t("acl_rows_saved", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: bad })}` } : { ok: true, text: this.t("acl_rows_saved", { n: good }) }); }
  private saveTests(): void {
    const rows = this.typed("q"), who = this.h.who(), keep: Record<string, string>[] = [], why: string[] = []; let all = this.A.draft.tests, good = 0; if (!rows.length) { this.said({ ok: false, why: "empty" }, ""); return; }
    for (const r of rows) { const next = [...all, { lang: r["lang"]!, text: (r["text"] ?? "").trim(), expect: r["expect"] || "person" }], x = this.A.setTests(next, who, this.h.now()); if (x.ok) { all = next; good++; } else { keep.push(r); why.push(this.whyKey(x.why ?? "")); } }
    this.q.rows = keep.length ? keep : [this.blank("q"), this.blank("q")]; this.qWhy = why; this.rowsSaid(good, why.length);
  }
  /** Returns text to put into the answer box, true when handled, false when not its own. */
  act(k: string, v: string, conv: string): boolean | string {
    const A = this.A, who = this.h.who(), now = this.h.now();
    if (k === "on") this.said(A.switchOn(true, who, now), "fw_ok_saved");
    else if (k === "stop") this.said(A.switchOn(false, who, now), "fw_ok_saved");
    else if (k === "remove") this.said(A.removeCard(v, who, now), "fw_ok_saved");
    else if (k === "saveans") this.saveAnswers();
    else if (k === "saveq") this.saveTests();
    else if (k === "ans" || k === "q") { const n = this.grid(k).act(v); if (n > 0) this.h.say({ ok: true, text: this.t("of_grid_added", { n }) }); }
    else if (k === "words") {
      const l = this.f["wlang"] ?? this.h.langs()[0]![0], w = A.draft.words[l], g = (x: (typeof CA_WORDS)[number]): string => this.f[`w_${l}_${x}`] ?? (w ? (Array.isArray(w[x]) ? (w[x] as string[]).join("; ") : w[x] as string) : "");
      if (this.said(A.setWords(l, { person: caList(g("person")), topics: caList(g("topics")), thanks: caList(g("thanks")), hello: g("hello"), which: g("which"), handover: g("handover") }, who, now), "fw_ok_saved")) for (const x of CA_WORDS) delete this.f[`w_${l}_${x}`];
    }
    else if (k === "test") { const r = A.test(who, now); if (r.ok) this.h.say({ ok: r.result!.passed, text: this.t(r.result!.passed ? "ca_passed" : "ca_not_passed") }); else this.said(r, ""); }
    else if (k === "approve") this.said(A.approve(who, now), "fw_ok_approved");
    else if (k === "try") this.did = (this.f["try"] ?? "").trim() ? this.told(caDecide(A.draft, this.f["try"]!, this.f["tlang"] ?? this.h.langs()[0]![0])) : null;
    else if (k === "use") return A.use(conv, v, who, now) ?? true;
    else return false;
    return true;
  }
  input(k: string, value: string): boolean {
    if (k.startsWith("ans:") || k.startsWith("q:")) { const which = k.startsWith("q:") ? "q" as const : "ans" as const; this.grid(which).input(k.slice(which.length + 1), value); return false; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:wlang" || k === "f:tlang"; }
    return false;
  }
  /** The labelled sample: four answers in English, one of them in French too, tested, approved by a lead and switched on. */
  sample(writer: string, lead: string, at: number): void {
    const A = this.A, save = (title: string, texts: Record<string, { ask: string[]; answer: string }>): string => A.saveCard({ title, texts }, writer, at).id!;
    const h = save("Opening hours", { en: { ask: ["opening hours", "when do you open"], answer: "We open from 9:00 to 17:00 (sample)." }, fr: { ask: ["heures d'ouverture"], answer: "Nous ouvrons de 9:00 à 17:00 (exemple)." } });
    const d = save("Change the delivery day", { en: { ask: ["change delivery day"], answer: "Open your order and choose another day (sample)." } }), a = save("Change the delivery address", { en: { ask: ["change delivery address"], answer: "Open your order and choose another address (sample)." } });
    A.setWords("en", { person: ["talk to a person", "human"], topics: ["refund", "complaint"], thanks: ["thank you", "thanks"], hello: "Hello, I am the assistant, not a person (sample).", which: "Which one do you mean?", handover: "I am passing you to a person (sample)." }, writer, at);
    A.setWords("fr", { person: ["parler à une personne"], topics: ["remboursement", "réclamation"], thanks: ["merci"], hello: "Bonjour, je suis l'assistant, pas une personne (exemple).", which: "De laquelle parlez-vous ?", handover: "Je vous passe une personne (exemple)." }, writer, at);
    A.setTests([["en", "What are your opening hours?", h], ["en", "When do you open on Friday?", h], ["fr", "Quelles sont vos heures d'ouverture ?", h], ["en", "Can I change my delivery day?", d], ["en", "Please change the delivery address", a], ["en", "Change delivery day to Monday", d],
      ["en", "I want a refund", "person"], ["en", "Can I talk to a person?", "person"], ["en", "Do you repair bicycles?", "person"], ["fr", "Je veux un remboursement", "person"]].map(([lang, text, expect]) => ({ lang: lang!, text: text!, expect: expect! })), writer, at);
    A.test(writer, at); A.approve(lead, at); A.switchOn(true, lead, at);
  }
}
