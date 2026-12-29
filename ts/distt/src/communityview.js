/** LynkCRM's moderated community on screen (enterprise step 11; catalog/service.v1.json community; Johnny's CRM-08B): the spaces,
 *  the moderators' list, the reports to settle, the questions with their answers, and the community as one member sees it. Drawn
 *  only here from ts/src/communitylive.ts; knowledge articles and support cases go through the service desk handed in. Words live
 *  in web/office (prefix cu_). The host binds data-act (of:cu:...) and data-in (of:cu:...). */
import { LiveCommunity } from "./communitylive.js";
import { SD_SEATS } from "./serviceview.js";
import { SERVICE } from "./service.generated.js";
import { noticeHtml } from "./errorbox.js";
export const CU_PAGES = ["crm_community"];
const CU = SERVICE.community;
/** Sample members (sample names, never translated). */
const CU_SAMPLE = [{ id: "m-dana", kind: "customer", display: "Dana K." }, { id: "m-riya", kind: "customer", display: "Riya P." }, { id: "m-tom", kind: "partner", display: "Tom (Northwind)" }];
const CU_REASON = { off_topic: "pt_rr_off_topic", private_details: "cu_rr_private", abuse: "pt_rr_abuse", advertising: "pt_rr_advertising", wrong_answer: "cu_rr_wrong", other: "sd_cause_other" };
const CU_STATE = { held: "sd_col_waiting", shown: "fc_shown", removed: "pt_ps_removed" };
const CU_AUD = { customers: "of_fig_customers", partners: "pt_partners", everyone: "sd_aud_public" };
const cuEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cuMin = (day) => Date.parse(`${day}T10:00:00Z`) / 60_000;
export class CuView {
    c;
    who = "max";
    as = "";
    note = null;
    sampleOn = false;
    jump = null;
    f = {};
    E = null;
    tick = 0;
    constructor(c) {
        this.c = c;
    }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    reset() { this.f = {}; this.note = null; }
    outside() { return [...(this.c.members?.() ?? []), ...(this.sampleOn ? CU_SAMPLE : [])]; }
    memberOf = (id) => {
        const s = SD_SEATS.find((p) => p.id === id);
        if (s)
            return { kind: "staff", display: s.name ? this.t(s.name) : this.t(`sd_role_${s.role}`) };
        const m = this.outside().find((x) => x.id === id);
        return m ? { kind: m.kind, display: m.display } : null;
    };
    get X() {
        if (!this.E) {
            const desk = {
                draftArticle: (by, title, text) => { const r = this.c.service().draftArticle(by, title, "customers", text, cuMin(this.c.today)); return { ok: r.ok, ...(r.id ? { id: r.id } : {}) }; },
                openCase: (_by, customer, subject) => {
                    const S = this.c.service(), at = cuMin(this.c.today), c = S.inbox.open("portal", customer, "community", "en", subject, at);
                    if (!c.ok)
                        return { ok: false };
                    const o = S.open({ conv: c.id, category: S.categories[0]?.id ?? "", priority: "normal", severity: "sev4", at });
                    return o.ok ? { ok: true, ref: S.refOf(o.id) } : { ok: false };
                },
            };
            this.E = new LiveCommunity(SD_SEATS.map((p) => ({ id: p.id, role: p.role })), this.memberOf, desk, () => cuMin(this.c.today) + this.tick++);
        }
        return this.E;
    }
    t = (k, v) => this.c.t(k, v);
    btn(act, word, cls = "secondary") { return `<button class="${cls}" data-act="of:cu:${cuEsc(act)}">${cuEsc(this.t(word))}</button>`; }
    acts(list) { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
    inl(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    field(id, key, label, hint) {
        return `<label class="of-field" for="${id}"><span>${cuEsc(this.t(label))}</span><input id="${id}" data-in="of:cu:f:${cuEsc(key)}" autocomplete="off" data-draft value="${cuEsc(this.f[key] ?? "")}" placeholder="${cuEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${cuEsc(this.t(label))}</span><select id="${id}" data-in="of:cu:f:${cuEsc(key)}">${opts.map(([a, b]) => `<option value="${cuEsc(a)}"${a === v ? " selected" : ""}>${cuEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows) {
        return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${cuEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${cuEsc(this.t(head[i] ?? ""))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    name = (id) => `<bdi>${cuEsc(this.memberOf(id)?.display ?? "")}</bdi>`;
    reasons(list) { return list.map((r) => [r, this.t(CU_REASON[r] ?? "sd_cause_other")]); }
    words(p) { return `${p.title ? `<strong>${cuEsc(p.title)}</strong><br>` : ""}${cuEsc(p.text)}`; }
    draw(page) {
        const X = this.X, mod = CU.moderate.includes(SD_SEATS.find((p) => p.id === this.who)?.role ?? "");
        const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
        const top = `<h1>${cuEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${cuEsc(this.t("cu_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="cuWho"><span>${cuEsc(this.t("acl_working_as"))}</span><select id="cuWho" data-in="of:cu:who">${SD_SEATS.filter((p) => p.name).map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${cuEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`sd_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}
      <p class="note">${cuEsc(this.t("cu_rule"))}</p>`;
        const form = `<section class="of-form"><h2>${cuEsc(this.t("cu_open_space"))}</h2><div class="acl-form">${this.field("cuName", "name", "crl_f_name", "cu_hint_space")}
      ${this.select("cuAud", "audience", "cu_f_audience", CU.audiences.map((a) => [a, this.t(CU_AUD[a])]))}${this.select("cuMod", "moderation", "cu_f_moderation", [["before", this.t("cu_mod_before")], ["after", this.t("cu_mod_after")]])}</div>
      ${this.acts([this.btn("space", "cu_open_space", "primary")])}</section>`;
        if (!X.spaces.length)
            return `${top}<div class="of-empty"><p>${cuEsc(this.t("cu_empty"))}</p>${this.acts([this.btn("sample", "so_load_sample", "primary")])}</div>${form}`;
        const spaces = X.spaces.map((s) => [cuEsc(s.name), cuEsc(this.t(CU_AUD[s.audience])), cuEsc(this.t(s.moderation === "before" ? "cu_mod_before" : "cu_mod_after"))]);
        const why = this.select("cuWhy", "why", "acl_f_reason", this.reasons(CU.remove_reasons));
        const queue = X.queue().map((p) => [cuEsc(X.space(p.space)?.name ?? ""), this.name(p.by), this.words(p), cuEsc(this.t(CU_STATE[p.state])), mod ? this.inl([this.btn(`show:${p.id}`, "sc_show", "primary"), this.btn(`remove:${p.id}`, "gl_remove")]) : ""]);
        const reports = X.openReports().map((r) => { const p = X.post(r.post); return [this.words(p), cuEsc(this.t(CU_REASON[r.reason] ?? "sd_cause_other")), cuEsc(r.note), mod ? this.inl([this.btn(`keep:${r.id}`, "cu_keep", "primary"), this.btn(`drop:${r.id}`, "gl_remove")]) : ""]; });
        const qs = X.posts.filter((p) => !p.of && p.state === "shown").map((q) => {
            const ans = X.posts.filter((a) => a.of === q.id && a.state === "shown").map((a) => [this.name(a.by), `${cuEsc(a.text)}${a.best ? `<br><strong>${cuEsc(this.t("cu_best"))}</strong>` : ""}${a.article ? `<br><span class="note">${cuEsc(this.t("cu_article_made"))}</span>` : ""}`,
                mod ? this.inl([...(a.best ? [] : [this.btn(`best:${a.id}`, "cu_best")]), ...(a.best && !a.article ? [this.btn(`article:${a.id}`, "cu_to_article", "primary")] : [])]) : ""]);
            return `<section class="of-form"><h3>${cuEsc(q.title)}</h3><p class="note">${this.name(q.by)} · ${cuEsc(X.space(q.space)?.name ?? "")}${q.caseRef ? ` · ${cuEsc(this.t("cu_in_private"))} <bdi class="of-nowrap">${cuEsc(q.caseRef)}</bdi>` : ""}</p><p>${cuEsc(q.text)}</p>
        ${ans.length ? this.table(["crl_f_name", "cm_col_answer", "of_col_action"], ans) : ""}
        ${q.caseRef ? "" : `<div class="acl-form">${this.field(`cuAns${q.id}`, `ans:${q.id}`, "cm_col_answer", "cu_hint_answer")}</div>${this.acts([this.btn(`answer:${q.id}`, "cm_col_answer", "primary"), ...(mod ? [this.btn(`case:${q.id}`, "cu_to_case")] : [])])}`}</section>`;
        }).join("");
        return `${top}${this.table(["crl_f_name", "cu_f_audience", "cu_f_moderation"], spaces)}
      <h2>${cuEsc(this.t("cu_queue", { n: queue.length }))}</h2>${queue.length ? `<div class="acl-form">${why}</div>${this.table(["cu_f_space", "crl_f_name", "sd_col_text", "of_col_state", "of_col_action"], queue)}` : `<p class="note">${cuEsc(this.t("so_none"))}</p>`}
      <h2>${cuEsc(this.t("cu_reports", { n: reports.length }))}</h2>${reports.length ? this.table(["sd_col_text", "acl_f_reason", "acl_f_note", "of_col_action"], reports) : `<p class="note">${cuEsc(this.t("so_none"))}</p>`}
      ${X.refused ? `<p class="note">${cuEsc(this.t("cu_refused", { n: X.refused }))}</p>` : ""}
      <h2>${cuEsc(this.t("pl_col_questions"))}</h2>${qs || `<p class="note">${cuEsc(this.t("so_none"))}</p>`}${this.memberHtml()}${form}`;
    }
    /** The community as one member sees it, where that member can ask and report. */
    memberHtml() {
        const X = this.X, ms = this.outside();
        if (!ms.length)
            return "";
        if (!ms.some((m) => m.id === this.as))
            this.as = ms[0].id;
        const spaces = X.spaces.filter((s) => X.mayRead(this.as, s)).map((s) => [s.id, s.name]);
        const one = (p, depth) => `<div class="of-form"${depth ? ' data-names="off"' : ""}>${p.title ? `<h3>${cuEsc(p.title)}</h3>` : ""}<p class="note"><bdi>${cuEsc(p.by)}</bdi>${p.state === "held" ? ` · ${cuEsc(this.t("sd_col_waiting"))}` : ""}${p.best ? ` · ${cuEsc(this.t("cu_best"))}` : ""}${p.inPrivate ? ` · ${cuEsc(this.t("cu_in_private"))}` : ""}</p><p>${cuEsc(p.text)}</p>
      ${p.state === "shown" && !p.mine ? this.acts([this.btn(`report:${p.id}`, "pt_report_post", "link")]) : ""}${p.answers.map((a) => one(a, depth + 1)).join("")}</div>`;
        const feed = X.feed(this.as);
        return `<h2>${cuEsc(this.t("cu_as_member"))}</h2><div class="acl-form"><label class="of-field" for="cuAs"><span>${cuEsc(this.t("of_field_members"))}</span><select id="cuAs" data-in="of:cu:as">${ms.map((m) => `<option value="${cuEsc(m.id)}"${m.id === this.as ? " selected" : ""}>${cuEsc(m.display)}</option>`).join("")}</select></label>
      ${feed.length ? this.select("cuRep", "rep", "acl_f_reason", this.reasons(CU.report_reasons)) : ""}</div>
      ${feed.map((p) => one(p, 0)).join("") || `<p class="note">${cuEsc(this.t("so_none"))}</p>`}
      ${spaces.length ? `<section class="of-form"><h3>${cuEsc(this.t("cu_ask"))}</h3><div class="acl-form">${this.select("cuSp", "sp", "cu_f_space", spaces)}${this.field("cuTitle", "title", "sd_col_title", "cu_hint_title")}${this.field("cuText", "text", "sd_col_text", "cu_hint_text")}</div>${this.acts([this.btn("ask", "cu_ask", "primary")])}</section>` : ""}`;
    }
    /** The sample: a customers' space moderated first and a partners' space moderated after, with one answer waiting and one report. */
    loadSample() {
        this.sampleOn = true;
        const X = this.X;
        X.openSpace({ id: "s1", name: this.t("cu_hint_space"), audience: "customers", moderation: "before" }, "u-owner");
        X.openSpace({ id: "s2", name: this.t("pt_partners"), audience: "partners", moderation: "after" }, "u-owner");
        const q = X.ask("s1", "m-dana", this.t("cu_hint_title"), this.t("cu_hint_text")).id;
        X.show(q, "max");
        const a = X.answer(q, "ana", this.t("cu_hint_answer")).id;
        X.show(a, "max");
        X.best(a, "m-dana");
        X.answer(q, "m-riya", this.t("cu_s_other"));
        X.report(a, "m-riya", "wrong_answer");
    }
    said(r) { this.note = r.ok ? { ok: true, text: this.t("fw_ok_saved") } : { ok: false, text: this.t(r.why ?? "fa_why_state") }; return r.ok; }
    act(a) {
        if (!a.startsWith("of:cu:"))
            return false;
        const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.X, f = this.f, who = this.who;
        this.note = null;
        if (k === "sample") {
            if (!this.sampleOn && !X.spaces.length)
                this.loadSample();
        }
        else if (k === "space") {
            if (this.said(X.openSpace({ id: `s${X.spaces.length + 1}`, name: f["name"] ?? "", audience: f["audience"] ?? CU.audiences[0], moderation: f["moderation"] ?? "before" }, who)))
                f["name"] = "";
        }
        else if (k === "show")
            this.said(X.show(v, who));
        else if (k === "remove")
            this.said(X.remove(v, f["why"] ?? CU.remove_reasons[0], who));
        else if (k === "keep")
            this.said(X.settle(v, "kept", who));
        else if (k === "drop")
            this.said(X.settle(v, "removed", who, f["why"] ?? CU.remove_reasons[0]));
        else if (k === "best")
            this.said(X.best(v, who));
        else if (k === "article")
            this.said(X.toArticle(v, who));
        else if (k === "case")
            this.said(X.toCase(v, who));
        else if (k === "answer") {
            if (this.said(X.answer(v, who, f[`ans:${v}`] ?? "")))
                delete f[`ans:${v}`];
        }
        else if (k === "report")
            this.said(X.report(v, this.as, f["rep"] ?? CU.report_reasons[0]));
        else if (k === "ask") {
            if (this.said(X.ask(f["sp"] ?? X.spaces.find((s) => X.mayRead(this.as, s))?.id ?? "", this.as, f["title"] ?? "", f["text"] ?? ""))) {
                f["title"] = "";
                f["text"] = "";
            }
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:cu:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (SD_SEATS.some((p) => p.id === value))
                this.who = value;
        }
        else if (rest === "as")
            this.as = value;
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        return true;
    }
}
