/** The question after two people changed one LynkLayout, or one worked without internet (SEAT points 28 and 48): what only one of them changed is already in, and for the rest a
 *  person chooses. The rules are ts/src/planmerge.ts; it is part of the layout maker (ts/src/planview.ts) on every page that has it. Words pp_b_ (web/office). */
import { noticeHtml } from "./errorbox.js";
import { ppMerge } from "./planmerge.js";
import { pdName } from "./plandraw.js";
const PB_WORD = { part: "", guest: "", seat: "", section: "pp_section", name: "pp_b_name", kind: "pp_what_for", answers: "pp_what_for", priv: "pp_what_for", most: "pp_most", floors: "pp_floors", kept: "pp_m_kept", feet: "pp_plan" };
export class PlanBoth {
    h;
    base;
    mine;
    theirs;
    by;
    keep = {};
    all = [];
    constructor(h, base, mine, theirs, by) {
        this.h = h;
        this.base = base;
        this.mine = mine;
        this.theirs = theirs;
        this.by = by;
        this.all = ppMerge(base, mine, theirs).clashes;
    }
    get left() { return this.all.filter((c) => !this.keep[`${c.what}:${c.id}`]).length; }
    name(c) {
        if (PB_WORD[c.what])
            return this.h.t(PB_WORD[c.what]);
        const all = [this.theirs, this.mine, this.base];
        if (c.what === "part") {
            for (const b of all) {
                const p = b.parts.find((x) => x.id === c.id);
                if (p)
                    return pdName(this.h.plan(b), p, this.h.t);
            }
            return c.id;
        }
        return all.flatMap((b) => b.guests).find((g) => g.id === c.id)?.name ?? c.id;
    }
    html() {
        const { t, esc: e, act } = this.h, one = (c, i) => { const k = `${c.what}:${c.id}`, b = (w, word) => `<button type="button" class="secondary" aria-pressed="${this.keep[k] === w}" data-act="${act}:both:${i}-${w}">${e(word)}</button>`; const take = t("pp_b_away"); return `<li><span><strong data-names="off">${e(this.name(c))}</strong></span><span class="pp-bar">${b("mine", c.gone === "mine" ? `${t("pp_b_mine")} (${take})` : t("pp_b_mine"))}${b("theirs", c.gone === "theirs" ? `${t("pp_b_theirs", { name: this.by })} (${take})` : t("pp_b_theirs", { name: this.by }))}</span></li>`; };
        return `<section class="of-form pp-both"><h2>${e(t("pp_b_h", { name: this.by }))}</h2><p>${e(t(this.all.length ? "pp_b_how" : "pp_b_in"))}</p>${this.all.length ? `<ul class="rows pp-rows">${this.all.map(one).join("")}</ul>` : ""}${this.left ? noticeHtml(t, { level: "info", text: t("pp_b_left") }) : ""}<div class="acl-acts"><button type="button" class="primary" data-act="${act}:both:go"${this.left ? ` disabled data-why="${e(t("pp_b_left"))}"` : ""}>${e(t("pp_b_go"))}</button></div></section>`;
    }
    /** True once the two are one. */
    act(v) {
        if (v === "go") {
            const r = ppMerge(this.base, this.mine, this.theirs, this.keep);
            if (r.clashes.length)
                return false;
            this.h.done(this.h.plan(r.book));
            return true;
        }
        const [i = "", w] = v.split("-"), c = this.all[Number(i)];
        if (c && (w === "mine" || w === "theirs"))
            this.keep[`${c.what}:${c.id}`] = w;
        return false;
    }
}
