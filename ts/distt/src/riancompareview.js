/** The screen that compares two documents (owner, 25 December 2026; improvement 29), inside LynkAssist's chat (ts/src/rianview.ts, acts
 *  rn:cmp:..., boxes rn:cmpa and rn:cmpb). The rules are ts/src/riancompare.ts; both texts stay on the device. No DOM. Words: web/rian. */
import { rqCompare } from "./riancompare.js";
import { esc } from "./shell.js";
const RV_STEP = 50;
const RQ_PAGES_MAX = 500;
export class RvCompare {
    h;
    a = "";
    b = "";
    got = null;
    only = false;
    shown = RV_STEP;
    why = "";
    constructor(h) {
        this.h = h;
    }
    act(k) {
        this.why = "";
        if (k === "go") {
            if (!this.a.trim() || !this.b.trim())
                this.why = "rn_why_empty";
            else {
                this.got = rqCompare(this.a, this.b);
                this.only = false;
                this.shown = RV_STEP;
                if (!this.got.ok) {
                    this.got = null;
                    this.why = "rn_cmp_long";
                }
            }
        }
        else if (k === "again")
            this.got = null;
        else if (k === "only")
            this.only = !this.only;
        else if (k === "more")
            this.shown += RV_STEP;
        else if (k === "filea" || k === "fileb")
            this.h.pickFile((_name, f) => {
                if (!f.ok)
                    this.why = `rn_doc_${f.why}`;
                else {
                    const text = f.text.replace(/ \| /g, "  ");
                    if (k === "filea")
                        this.a = text;
                    else
                        this.b = text; // a table line reads the same from Word and from a PDF
                    if (f.left_out)
                        this.why = "rn_doc_part";
                }
                this.h.change();
            });
    }
    input(name, value) { if (name === "cmpa")
        this.a = value;
    else if (name === "cmpb")
        this.b = value; }
    btn(act, word, cls = "", icon = "", more = "") { return `<button type="button" class="${cls}" data-act="rn:cmp:${act}"${more}>${icon ? `<span class="ic" aria-hidden="true">${this.h.icon(icon)}</span>` : ""}<span>${esc(word)}</span></button>`; }
    note(text, cls, icon) { return `<p class="rn-note ${cls}" role="status"><span class="ic" aria-hidden="true">${this.h.icon(icon)}</span><span>${esc(text)}</span></p>`; }
    box(id, word, value) { const t = this.h.t; return `<div class="rn-field"><label for="rn-cmp${id}">${esc(t(word))}</label><textarea id="rn-cmp${id}" data-in="rn:cmp${id}" rows="5" autocomplete="off" placeholder="${esc(t("rn_crux_docs_hint"))}" data-draft="rn-cmp${id}">${esc(value)}</textarea><div class="rn-row">${this.btn(`file${id}`, t("rn_add_file"), "rn-plain", "ui-plus")}</div></div>`; }
    /** A changed sentence once, with what went and what came: marks and words, never colour alone. */
    rowHtml(r) {
        const t = this.h.t, text = r.kind === "changed" ? r.parts.map(([k, x], i) => `${i && !(k >= 0 && r.parts[i - 1][0] >= 0 && /^[.,;:!?)\]]/.test(x)) ? " " : ""}${k === 0 ? esc(x) : k < 0 ? `<del>${esc(x)}</del>` : `<ins>${esc(x)}</ins>`}`).join("") : r.kind === "removed" ? `<del>${esc(r.was)}</del>` : r.kind === "added" ? `<ins>${esc(r.now)}</ins>` : esc(r.was);
        return `<li><strong>${esc(t(`rn_cmp_${r.kind}`))}${r.figure ? ` · ${esc(t("rn_cmp_figure"))}` : ""}</strong><p dir="auto">${text}</p></li>`;
    }
    html() {
        const t = this.h.t, n = (v) => this.h.number(String(v)), g = this.got;
        if (!g?.ok)
            return `<p class="rn-dim">${esc(t("rn_cmp_lead"))}</p><section class="rn-card">${this.box("a", "rn_cmp_a", this.a)}${this.box("b", "rn_cmp_b", this.b)}${this.why ? this.note(t(this.why, { n: RQ_PAGES_MAX }), "warn", "ui-warning") : ""}<div class="rn-row">${this.btn("go", t("rn_cmp_go"), "rn-go")}</div></section>`;
        const figures = g.rows.filter((r) => r.figure), rows = this.only ? figures : g.rows;
        return `<section class="rn-card"><h3>${esc(t("rn_cmp_count", { n: n(g.rows.length) }))}</h3>${g.same ? this.note(t("rn_cmp_same"), "good", "ui-check") : `${figures.length && figures.length < g.rows.length ? `<div class="rn-chips">${this.btn("only", t("rn_cmp_figures", { n: n(figures.length) }), "rn-chip", "", ` aria-pressed="${this.only}"`)}</div>` : ""}<ul class="rn-diff">${rows.slice(0, this.shown).map((r) => this.rowHtml(r)).join("")}</ul>${rows.length > this.shown ? this.btn("more", t("rn_cmp_more"), "rn-plain") : ""}`}<div class="rn-row">${this.btn("again", t("rn_back"), "rn-plain")}</div></section>`;
    }
}
