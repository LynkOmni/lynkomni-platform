/** LynkLetter on the staff desk, the Email tab of staff.lynkomni.com/blog (catalog/letter.v1.json, engine ts/src/letterlive.ts): the readers in totals only,
 *  the letters, writing one from its own parts, a post or the week's posts, its checks, a preview in every language, the test, approval, the day it goes,
 *  and its results. Drawn inside ts/src/blogview.ts, with the same parts editor as a post. Words lb_lt_ live in web/blog. */
import type { Desk } from "./blogview.js";
import { blNewPart, blPartTyped } from "./blogedit.js";
import { BL_TIERS } from "./bloglive.js";
import { blMarks } from "./blogmarks.js";
import { BLOG } from "./blog.generated.js";
import type { BlBlock, BlPost, BlProblem } from "./bloglive.js";
import { hintFor } from "./hints.js";
import { LETTER } from "./letter.generated.js";
import { ltChecks } from "./letterlive.js";
import type { LiveLetter, LtIssue } from "./letterlive.js";
import { esc } from "./shell.js";

/** The letter that is open, and what a person chose or typed around it. `langs` are the languages letters are sent in; `inLang` gives a sample text in one of them. */
export interface LetterDesk { lt: LiveLetter; open: string | null; when?: string; reason?: string; from?: string; addKind?: BlBlock["k"]; to?: string[]; look?: { lang: string; wide: boolean; text: boolean } | null; langs?: { code: string; name: string; dir: "ltr" | "rtl" }[]; inLang?: (lang: string, text: string) => string }
/** Filled by ts/src/blogview.ts, which owns these two drawings. */
export const letterDraw: { blockEditor: (D: Desk, b: BlBlock, i: number, n: number, locked: boolean, ns?: string) => string; checksHtml: (D: Desk, ps: BlProblem[]) => string } = { blockEditor: () => "", checksHtml: () => "" };
const LD = LETTER.limits;
const ltStateWord = (D: Desk, st: LtIssue["state"]): string => D.t(st === "sending" || st === "sent" || st === "cancelled" ? `lb_lt_is_${st}` : `lb_state_${st}`);
const ldNum = (D: Desk, n: number | null): string => (n === null ? D.t("lb_hidden") : new Intl.NumberFormat(D.locale).format(n));
const ldWhen = (D: Desk, ms: number): string => new Intl.DateTimeFormat(D.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(ms);
const ldRow = (D: Desk, word: string, n: number | null): string => `<dt>${esc(D.t(word))}</dt><dd>${esc(ldNum(D, n))}</dd>`;
const ldName = (D: Desk, id: string): string => D.blog.staff.find((s) => s.id === id)?.name ?? id;
/** The posts of the last week as one letter: each with its heading, its own description and a way to read it. */
function ldWeek(D: Desk): BlBlock[] { return D.blog.published().filter((p) => (p.publishedAt ?? 0) > D.now - BLOG.limits.digest_days * 86_400_000).flatMap((p: BlPost): BlBlock[] => [{ k: "heading", level: 2, text: p.title }, { k: "paragraph", text: `${p.description} [${p.title}](/blog/${p.slug})` }]); }

/** Delivered and visits beside each letter that went out, so letters can be compared. */
function ldRowFigures(D: Desk, x: LtIssue): string {
  const r = x.state === "sent" || x.state === "sending" ? D.letter!.lt.results(D.me, x.key) : null; if (!r) return "";
  const v = x.subjectB === null ? r.visitsA : r.visitsA === null || r.visitsB === null ? null : r.visitsA + r.visitsB; return ` · ${esc(D.t("lb_lt_delivered"))}: ${esc(ldNum(D, r.delivered))} · ${esc(D.t("lb_lt_visits"))}: ${esc(ldNum(D, v))}`;
}
export function letterIssuesHtml(D: Desk, L: LetterDesk): string {
  const t = D.t, lt = L.lt, counts = lt.counts(D.me), g = lt.growth(D.me, D.now), i = L.open ? lt.get(L.open) : undefined;
  const readers = counts && g ? `<section class="bl-panel"><h2>${esc(t("lb_lt_readers"))}</h2><div class="bl-split"><dl class="bl-dl">${LETTER.subscriber_states.map((st) => ldRow(D, `lb_lt_st_${st}`, counts[st])).join("")}</dl><div><h3>${esc(t("lb_lt_by_list"))}</h3><dl class="bl-dl">${LETTER.lists.map((l) => ldRow(D, `lb_lt_list_${l}`, g.lists[l])).join("")}</dl><h3>${esc(t("lb_lt_days"))}</h3><dl class="bl-dl">${ldRow(D, "lb_lt_joined", g.joined)}${ldRow(D, "lb_lt_st_unsubscribed", g.left)}</dl></div></div></section>` : "";
  if (!i) {
    const rows = lt.issues.length ? `<ul class="bl-rows" data-order="fixed" data-why="time_size">${[...lt.issues].reverse().map((x) => `<li><button type="button" class="bl-row" data-act="bd:lt:open:${x.key}"><span class="bl-rowt"><strong>${esc(x.subject)}</strong><span>${esc(t(`lb_lt_list_${x.list}`))}${x.scheduledAt && x.state === "scheduled" ? ` · ${esc(ldWhen(D, x.scheduledAt))}` : ""}${ldRowFigures(D, x)}</span></span><span class="chip bl-st ${x.state}">${esc(ltStateWord(D, x.state))}</span></button></li>`).join("")}</ul>` : `<p class="bl-none">${esc(t("lb_none"))}</p>`, posts = D.blog.published();
    const make = !lt.staff.some((s) => s.id === D.me && LETTER.roles[s.role].writes) ? "" : `<div class="bl-actions"><button type="button" class="btn" data-act="bd:lt:write">${esc(t("lb_lt_write"))}</button>${ldWeek(D).length ? `<button type="button" class="btn ghost" data-act="bd:lt:week">${esc(t("lb_lt_week"))}</button>` : ""}</div>${posts.length ? `<div class="bl-add"><label class="field"><span>${esc(t("lb_lt_from_post"))}</span><select data-in="bd:lt:from" data-order="fixed" data-why="time_size">${posts.map((p) => `<option value="${esc(p.key)}"${p.key === L.from ? " selected" : ""}>${esc(p.title)}</option>`).join("")}</select></label><button type="button" class="btn ghost" data-act="bd:lt:new">${esc(t("lb_use"))}</button></div>` : ""}`;
    return `${readers}<section class="bl-panel"><h2>${esc(t("lb_lt_issues"))}</h2>${make}${rows}</section>`;
  }
  const R = LETTER.roles[lt.staff.find((s) => s.id === D.me)?.role ?? "support"], ready = i.state === "approved" || i.state === "scheduled", b = (act: string, word: string, ghost = false): string => `<button type="button" class="btn${ghost ? " ghost" : ""}" data-act="bd:lt:${act}" data-wait>${esc(t(word))}</button>`;
  const draft = i.state === "draft" && R.writes, dis = draft ? "" : ' disabled data-why="shown"', acts: string[] = [];
  if (draft) acts.push(b("save", "lb_save", true), b("submit", "lb_submit"));
  if (i.state === "in_review" && R.approves) acts.push(b("approve", "lb_approve"), `<label class="field" for="ltReason"><span>${esc(t("lb_reason"))}</span><input type="text" id="ltReason" data-in="bd:lt:reason" value="${esc(L.reason ?? "")}" placeholder="${esc(t("lb_hint_reason"))}"></label>`, b("back", "lb_send_back", true));
  if (i.state === "scheduled" && R.sends) acts.push(b("unschedule", "lb_unschedule", true));
  if (ready && R.sends) acts.push(b("send", "lb_lt_send"));
  if (R.writes) acts.push(b("again", "lb_lt_again", true));
  if ((i.state === "draft" || ready) && R.sends) acts.push(b("cancel", "lb_lt_cancel", true));
  const test = ready && R.writes ? `<section class="bl-panel"><h3>${esc(t("lb_lt_test_who"))}</h3><div class="bl-opts">${lt.testList.map((s) => `<label class="bl-opt"><input type="checkbox" data-in="bd:lt:to:${esc(s)}"${(L.to ?? lt.testList).includes(s) ? " checked" : ""}><span>${esc(ldName(D, s))}</span></label>`).join("")}</div><div class="bl-actions">${b("test", "lb_lt_test", true)}</div></section>` : "";
  const plan = i.state === "approved" && R.sends ? `<section class="bl-panel"><h3>${esc(t("lb_schedule"))}</h3><div class="bl-add"><label class="field" for="ltWhen"><span>${esc(t("lb_lt_when"))}</span><input type="text" data-date="when" id="ltWhen" data-in="bd:lt:when" value="${esc(L.when ?? "")}" placeholder="${esc(hintFor("when", t, D.locale))}"></label>${b("schedule", "lb_schedule", true)}</div></section>` : "";
  const w = i.state === "sent" || i.state === "sending" || i.state === "cancelled" ? null : lt.reach(D.me, i.key, i.scheduledAt ?? D.now), who = w ? `<section class="bl-panel"><h3>${esc(t("lb_lt_reach"))}</h3><dl class="bl-dl">${ldRow(D, "lb_lt_reach_now", w.now)}${ldRow(D, "lb_lt_reach_later", w.later)}${ldRow(D, "lb_lt_reach_not", w.not)}</dl></section>` : "";
  const res = lt.results(D.me, i.key), results = res && (i.state === "sending" || i.state === "sent") ? `<section class="bl-panel"><h3>${esc(t("lb_lt_results"))}</h3><dl class="bl-dl">${ldRow(D, "lb_lt_delivered", res.delivered)}${ldRow(D, "lb_lt_bounced", res.bounced)}${ldRow(D, "lb_lt_unsub", res.unsubscribed)}${ldRow(D, "lb_lt_st_complained", res.complaints)}${ldRow(D, "lb_lt_visits", res.visitsA)}${i.subjectB !== null ? ldRow(D, "lb_lt_subject_b", res.visitsB) : ""}</dl>${i.held.length ? `<p class="bl-meta"><span>${esc(t("lb_lt_held", { n: ldNum(D, i.held.length < LD.min_group ? null : i.held.length) }))}</span></p>` : ""}<p class="bl-meta"><span>${esc(t("lb_lt_rule"))}</span></p></section>` : "";
  const probs = ltChecks(i, D.blog.facts).map((x) => ({ ...x, block: null, check: x.check as never })) as BlProblem[];
  const field = (id: string, k: string, word: string, v: string, hint: string): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input type="text" id="${id}" data-in="bd:lt:${k}" value="${esc(v)}" placeholder="${esc(t(hint))}"${dis}></label>`;
  const fields = `<div class="bl-fields">${field("ltSubj", "subject", "lb_lt_subject", i.subject, "lb_hint_title")}${field("ltSubjB", "subjectB", "lb_lt_subject_b", i.subjectB ?? "", "lb_hint_title")}${field("ltPre", "preheader", "lb_lt_preheader", i.preheader, "lb_hint_desc")}
    <label class="field"><span>${esc(t("lb_lt_list"))}</span><select data-in="bd:lt:list"${dis}>${LETTER.lists.map((l) => `<option value="${l}"${l === i.list ? " selected" : ""}>${esc(t(`lb_lt_list_${l}`))}</option>`).join("")}</select></label></div>`;
  const kinds = BLOG.blocks.filter((k) => k !== "code"), parts = `<ol class="bl-blocks">${i.blocks.map((x, n) => letterDraw.blockEditor(D, x, n, i.blocks.length, !draft, "bd:lt")).join("")}</ol>${draft ? `<div class="bl-add"><label class="field"><span>${esc(t("lb_add"))}</span><select data-in="bd:lt:addkind">${kinds.map((k) => `<option value="${k}"${k === (L.addKind ?? "paragraph") ? " selected" : ""}>${esc(t(`lb_block_${k}`))}</option>`).join("")}</select></label>${b("add", "lb_add", true)}</div>` : ""}`;
  return `${readers}<section class="bl-editor" aria-labelledby="ltEd"><div class="bl-edhead"><button type="button" class="btn ghost" data-act="bd:lt:close">${D.icon("ui-arrow-left")}<span>${esc(t("lb_lt_back"))}</span></button><h2 id="ltEd">${esc(i.subject || t("lb_lt_write"))}</h2><span class="chip bl-st ${i.state}">${esc(ltStateWord(D, i.state))}</span></div>
    <p class="bl-meta"><span>${esc(t(`lb_lt_list_${i.list}`))}</span>${i.scheduledAt ? `<span>${esc(ldWhen(D, i.scheduledAt))}</span>` : ""}${i.approvedBy ? `<span>${esc(t("lb_approved_by", { name: ldName(D, i.approvedBy) }))}</span>` : ""}${i.subjectB !== null ? `<span>${esc(t("lb_lt_subject_b"))}: ${esc(i.subjectB)}</span>` : ""}</p>
    ${fields}${parts}<div class="bl-side"><section class="bl-panel"><h3>${esc(t("lb_checks"))}</h3>${letterDraw.checksHtml(D, probs)}</section>${who}${test}${plan}${results}</div>
    ${ldPreview(D, L, i)}${acts.length ? `<div class="bl-actions">${acts.join("")}</div>` : ""}</section>`;
}
/** The letter as a reader gets it: in one language, on a phone or a computer, or its plain-text part. A language that failed its checks says that it stays in English. */
function ldPreview(D: Desk, L: LetterDesk, i: LtIssue): string {
  const t = D.t, v = L.look, langs = L.langs ?? []; if (!v) return `<div class="bl-actions"><button type="button" class="btn ghost" data-act="bd:lt:look">${esc(t("bd_preview"))}</button></div>`;
  const la = langs.find((x) => x.code === v.lang), kept = i.translations[v.lang] === "kept_english", say = (s: string): string => (kept || !L.inLang ? s : L.inLang(v.lang, s)), link = (s: string): string => blMarks(say(s)).map((x) => (x.m === "link" ? `<u>${esc(x.text)}</u>` : x.m === "bold" ? `<strong>${esc(x.text)}</strong>` : x.m === "italic" ? `<em>${esc(x.text)}</em>` : esc(x.text))).join(""), F = D.blog.facts;
  const part = (b: BlBlock): string => b.k === "heading" ? `<h4>${link(b.text)}</h4>` : b.k === "paragraph" || b.k === "quote" || b.k === "callout" ? `<p>${link(b.text)}</p>` : b.k === "list" ? `<ul>${b.items.map((x) => `<li>${link(x)}</li>`).join("")}</ul>` : b.k === "product" ? `<p><strong>${esc(F.name(b.family) ?? b.family)}</strong></p>` : b.k === "image" ? `<p class="bl-alt">${esc(say(b.alt))}</p>` : b.k === "divider" ? "<hr>" : b.k === "button" ? `<p><span class="btn bl-mbtn">${esc(say(b.text))}</span></p>` : b.k === "table" ? `<table class="bl-mtable">${b.rows.map((r, n) => `<tr>${r.map((c) => (n ? `<td>${link(c)}</td>` : `<th scope="col">${link(c)}</th>`)).join("")}</tr>`).join("")}</table>` : b.k === "fact" ? `<p><strong>${esc(b.fact === "price" ? `${F.name(b.family ?? "") ?? ""} ${t(BL_TIERS[b.tier ?? "free"] ?? "lb_tier_free")}` : t(`lb_fact_${b.fact}`, { n: ldNum(D, F.count(b.fact)) }))}</strong></p>` : "";
  const seg = (act: string, word: string, on: boolean): string => `<button type="button" class="btn ghost" data-act="bd:lt:${act}" aria-pressed="${on}">${esc(t(word))}</button>`;
  return `<section class="bl-panel bl-look"><h3>${esc(t("bd_preview"))}</h3><div class="bl-add">${langs.length ? `<label class="field"><span>${esc(t("language"))}</span><select data-in="bd:lt:looklang" data-order="fixed" data-why="anchors">${langs.map((x) => `<option value="${esc(x.code)}" lang="${esc(x.code)}"${x.code === v.lang ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}${seg("phone", "bd_crop_phone", !v.wide && !v.text)}${seg("computer", "bd_crop_computer", v.wide && !v.text)}${seg("text", "lb_text", v.text)}${seg("look", "close", false)}</div>${kept ? `<p class="bl-meta"><span>${esc(t("lb_tr_kept_english"))}</span></p>` : ""}
    <div class="bl-mail${v.wide || v.text ? " wide" : ""}" lang="${esc(kept ? "en" : v.lang)}" dir="${kept ? "ltr" : la?.dir ?? "ltr"}" data-names="off">${v.text ? `<pre>${esc(L.lt.plainText(i.key, { past: D.en("lb_nl_past"), choices: D.en("lb_nl_choices"), leave: D.en("lb_nl_leave") }))}</pre>` : `<p class="bl-mfrom">LynkLetter</p><h3>${esc(say(i.subject))}</h3><p class="bl-alt">${esc(say(i.preheader))}</p>${i.blocks.map(part).join("")}<hr><p class="bl-mfoot">${["lb_nl_past", "lb_nl_choices", "lb_nl_leave"].map((k) => `<u>${esc(say(D.en(k)))}</u>`).join(" · ")}</p>`}</div></section>`;
}

/** The preview line made from a description: its whole sentences that fit, else whole words; never a cut word. */
export function ldLine(s: string): string { const x = s.trim(); if (x.length <= LD.preheader_max) return x; const c = x.slice(0, LD.preheader_max + 1), e = Math.max(c.lastIndexOf(". "), c.lastIndexOf("? "), c.lastIndexOf("! ")); return e > 0 ? c.slice(0, e + 1) : c.slice(0, Math.max(c.lastIndexOf(" "), 0) || LD.preheader_max).trim(); }

/** The answer word for each step. */
const LT_OK: Record<string, string> = { save: "lb_ok_saved", submit: "lb_ok_submitted", approve: "lb_ok_approved", back: "lb_ok_sent_back", test: "lb_lt_ok_tested", send: "lb_lt_ok_sent", schedule: "lb_ok_scheduled" };
const LT_WHY: Record<string, string> = { role: "lb_err_role", own_issue: "lb_err_own_issue", checks: "lb_err_checks", state: "lb_err_state", test: "lb_err_test", approval: "lb_err_approval", domain: "lb_err_domain", reason: "lb_err_reason", not_staff: "lb_err_role", test_list: "lb_lt_err_who", time: "lb_lt_err_time" };
/** The desk's LynkLetter steps (data-act bd:lt:<step>[:key]). Returns the answer to show, or null for a step that only moves around. */
export function letterAct(D: Desk, step: string, key: string): { ok: boolean; text: string } | null {
  const L = D.letter; if (!L) return null; const lt = L.lt, me = D.me, at = D.now;
  const answer = (r: { ok: boolean; why?: string }): { ok: boolean; text: string } => ({ ok: r.ok, text: D.t(r.ok ? LT_OK[step] ?? "lb_ok_saved" : LT_WHY[r.why ?? ""] ?? "lb_err_state") }), make = (r: { ok: boolean; why?: string; id?: string }): { ok: boolean; text: string } => { if (r.ok) { L.open = r.id!; L.look = null; } return answer(r); };
  if (step === "open") { L.open = key; L.look = null; L.reason = ""; return null; }
  if (step === "close") { L.open = null; return null; }
  if (step === "write") return make(lt.create(me, at, { list: "company", subject: "", blocks: [{ k: "heading", level: 2, text: "" }, { k: "paragraph", text: "" }] }));
  if (step === "week") return make(lt.create(me, at, { list: "blog", subject: D.en("lb_lt_week"), blocks: ldWeek(D) }));
  if (step === "new") { const l = D.blog.published(), p = l.find((x) => x.key === L.from) ?? l[0]; return p ? make(lt.create(me, at, { list: "blog", subject: p.title, preheader: ldLine(p.description), blocks: JSON.parse(JSON.stringify(p.blocks)) as BlBlock[] })) : answer({ ok: false, why: "state" }); }
  const i = L.open ? lt.get(L.open) : undefined; if (!i) return null; const n = Number(key), l = i.blocks, draft = i.state === "draft" && lt.staff.some((s) => s.id === me && LETTER.roles[s.role].writes), to = L.to ?? lt.testList;
  switch (step) {
    case "again": return make(lt.copy(me, at, i.key));
    case "look": L.look = L.look ? null : { lang: "en", wide: false, text: false }; return null;
    case "phone": case "computer": case "text": if (L.look) { L.look.wide = step === "computer"; L.look.text = step === "text"; } return null;
    case "add": if (draft) l.push(blNewPart(D, L.addKind ?? "paragraph")); return null;
    case "remove": if (draft) l.splice(n, 1); return null;
    case "up": case "down": { const j = step === "up" ? n - 1 : n + 1; if (draft && l[n] && l[j]) [l[n], l[j]] = [l[j]!, l[n]!]; return null; }
    case "save": return answer(lt.edit(me, at, i.key, {}));
    case "submit": return answer(lt.submit(me, at, i.key));
    case "approve": { const r = lt.review(me, at, i.key, true); if (r.ok) lt.translate(i.key, (L.langs ?? []).map((x) => x.code), (x) => !x.startsWith("xx")); return answer(r); }
    case "back": { const r = lt.review(me, at, i.key, false, L.reason ?? ""); if (r.ok) L.reason = ""; return answer(r); }
    case "test": return answer(lt.test(me, at, i.key, to));
    case "schedule": return answer(lt.schedule(me, at, i.key, Date.parse(`${L.when ?? ""}:00Z`) || 0));
    case "unschedule": return answer(lt.unschedule(me, at, i.key));
    case "cancel": return answer(lt.cancel(me, at, i.key));
    case "send": return answer(lt.send(me, at, i.key));
    default: return null;
  }
}
/** Typing and choosing in a letter; only a draft takes its words. True when the page is drawn again. */
export function letterTyped(D: Desk, field: string, value: string, on = false): boolean {
  const L = D.letter; if (!L) return false; const [what = "", a = ""] = field.split(":"), i = L.open ? L.lt.get(L.open) : undefined;
  if (what === "from") L.from = value; else if (what === "when") L.when = value; else if (what === "reason") L.reason = value; else if (what === "addkind") L.addKind = value as BlBlock["k"]; else if (what === "looklang" && L.look) { L.look.lang = value; return true; }
  else if (what === "to") { const was = L.to ?? L.lt.testList; L.to = on ? [...new Set([...was, a])] : was.filter((x) => x !== a); }
  if (!i || i.state !== "draft") return false; const b = i.blocks[Number(a)];
  if (what === "subject") i.subject = value; else if (what === "subjectB") i.subjectB = value.trim() ? value : null; else if (what === "preheader") i.preheader = value; else if (what === "list" && (LETTER.lists as readonly string[]).includes(value)) i.list = value as LtIssue["list"];
  else if (b && blPartTyped(D, b, what, value) !== null) return true; else if (what === "block" && b) { if (b.k === "list") b.items = value.split("\n").map((x) => x.trim()).filter(Boolean); else if ("text" in b) (b as { text: string }).text = value; } else if (what === "alt" && b?.k === "image") b.alt = value; else if (what === "family" && b?.k === "product") b.family = value;
  return what === "list";
}
