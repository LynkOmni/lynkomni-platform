/** LynkCheck's flow builder (CHECK UPDATE, blueprint 117.4): flows made from steps without code, for everywhere, for one country or added at
 *  a higher risk, started from a template and tried on sample people. Drawn only here from ts/src/checkflows.ts for the browser and the
 *  Business app. Words live in web/check (prefix kf_); the host binds data-act and data-in (of:kd:flow:...). */
import { khDraft, KH_NEEDS, khNeedsFor } from "./checkhelper.js";
import { KF_LEVELS, KF_QUIET, KF_STEPS, KF_TEMPLATES, kfLaw, kfPractice } from "./checkflows.js";
import { CHECKS_REG } from "./checks.generated.js";
import { noticeHtml } from "./errorbox.js";
import { GL } from "./gl.generated.js";
const kfEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KF_PEOPLE = ["clear", "unclear", "wrong"];
const KF_CODES = Object.keys(GL.country_money);
const kfNum = (s) => (/^\p{Nd}{1,4}$/u.test(s.trim()) ? Number([...s.trim()].map((d) => { let z = d.codePointAt(0); while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && d.codePointAt(0) - z < 9)
    z--; return d.codePointAt(0) - z; }).join("")) : NaN);
export class KfDesk {
    l;
    F;
    note = null;
    id = "";
    draft = null;
    helped = null;
    needs = new Set();
    num = { keep: "12", quiet: "" };
    pick = {};
    trying = "";
    sure = "";
    p = { country: "", level: "low", person: "clear" };
    constructor(l, F) {
        this.l = l;
        this.F = F;
    }
    reset() { this.note = null; this.id = ""; this.draft = null; this.helped = null; this.needs.clear(); this.trying = ""; this.pick = {}; }
    name(code) { try {
        return new Intl.DisplayNames([/^xx/.test(this.l.lang()) ? "en" : this.l.lang()], { type: "region" }).of(code) ?? code;
    }
    catch {
        return code;
    } }
    places() { return KF_CODES.map((c) => [c, this.name(c)]).sort((a, b) => a[1].localeCompare(b[1], /^xx/.test(this.l.lang()) ? "en" : this.l.lang())); }
    b(act, word, cls = "secondary", say = "") { return `<button type="button" class="${cls}" data-act="of:kd:flow:${kfEsc(act)}"${say ? ` aria-label="${kfEsc(`${this.l.t(word)}: ${say}`)}"` : ""}><span>${kfEsc(this.l.t(word))}</span></button>`; }
    sel(id, key, label, opts, now, own = "") { return `<label class="of-field" for="${id}"><span>${kfEsc(this.l.t(label))}</span><select id="${id}" data-in="of:kd:flow:${key}"${own}>${opts.map(([a, w]) => `<option value="${kfEsc(a)}"${a === now ? " selected" : ""}>${kfEsc(w)}</option>`).join("")}</select></label>`; }
    step = (s) => this.l.t(`mc_s_${s}`);
    /** The list a scope holds: "all", a level, or a country's two letters. */
    at(scope) { const d = this.draft; return scope === "all" ? d.steps : KF_LEVELS.includes(scope) ? ((d.more ??= {})[scope] ??= []) : ((d.countries ??= {})[scope] ??= []); }
    scope(scope, title) {
        const { t } = this.l, own = this.at(scope), left = KF_STEPS.filter((s) => !own.includes(s)), id = `kfAdd_${scope}`;
        return `<section class="kf-scope" data-item="scope"><h3>${kfEsc(title)}</h3>${own.length ? `<ol class="kf-steps">${own.map((s, i) => `<li><span class="kf-name">${kfEsc(this.step(s))}${this.helped?.[s] ? `<span class="note">${kfEsc(t(`kh_need_${this.helped[s]}`))}</span>` : ""}${kfLaw(s) ? `<span class="note">${kfEsc(t("kf_law"))}</span>` : ""}</span><span class="acl-acts">${i ? this.b(`up:${scope}:${s}`, "fw_move_up", "secondary", this.step(s)) : ""}${this.b(`out:${scope}:${s}`, "fw_remove", "secondary", this.step(s))}</span></li>`).join("")}</ol>` : `<p class="note">${kfEsc(t("kf_none_here"))}</p>`}
      ${left.length ? `<div class="acl-form">${this.sel(id, `add_${scope}`, "fw_step", left.map((s) => [s, this.step(s)]), this.pick[`add_${scope}`] ?? left[0])}</div>` : ""}<div class="acl-acts">${left.length ? this.b(`in:${scope}`, "fw_add_step", "secondary", title) : ""}${/^[A-Z]{2}$/.test(scope) ? this.b(`uncountry:${scope}`, "fw_remove", "secondary", title) : ""}</div></section>`;
    }
    editor() {
        const { t } = this.l, d = this.draft, lev = this.F.limits.levels, held = Object.keys(d.countries ?? {}), free = this.places().filter(([c]) => !held.includes(c)), first = this.pick["country"] ?? free[0]?.[0] ?? "";
        const num = (id, key, label, eg) => `<label class="of-field" for="${id}"><span>${kfEsc(t(label))}</span><input id="${id}" data-in="of:kd:flow:${key}" inputmode="numeric" autocomplete="off" value="${kfEsc(this.num[key])}" placeholder="${kfEsc(t("of_grid_eg", { x: eg }))}"></label>`;
        return `<section class="of-form" data-item="flow">${this.helped ? `<p class="of-sample">${this.l.icon("ui-info")}<span>${kfEsc(t("kh_drafted"))}</span></p>` : ""}<div class="acl-form"><label class="of-field" for="kfName"><span>${kfEsc(t("crl_f_name"))}</span><input id="kfName" data-in="of:kd:flow:name" data-draft autocomplete="off" maxlength="60" value="${kfEsc(d.name)}" placeholder="${kfEsc(t("of_grid_eg", { x: t("kd_fl_new_staff") }))}"></label>${this.sel("kfPayer", "payer", "so_f_payer", [["business", t("of_entity_business")], ["person", t("ag_from_person")]], d.payer)}${num("kfKeep", "keep", "kf_keep", "12")}${num("kfQuiet", "quiet", "kf_quiet", "30")}</div>
      <div class="kf-scopes">${this.scope("all", t("kf_everywhere"))}${lev ? KF_LEVELS.slice(1).map((l) => this.scope(l, `${t(`acl_risk_${l}`)}: ${t("kf_also")}`)).join("") : ""}${held.map((c) => this.scope(c, this.name(c))).join("")}</div>${lev ? "" : `<p class="note">${kfEsc(t("kf_err_levels"))}</p>`}
      <div class="acl-form">${this.sel("kfCountry", "country", "gl_f_jurisdiction", free, first, " data-own-from=\"country\"")}</div><div class="acl-acts">${this.b("addcountry", "kf_add_country")}</div>
      <div class="acl-acts">${this.b("save", "acl_save", "primary")}${this.b("cancel", "crl_cancel")}</div></section>`;
    }
    practice(f) {
        const { t } = this.l, signs = CHECKS_REG.cases.signs.slice(0, KF_LEVELS.indexOf(this.p.level)), r = kfPractice(f, this.p.country, signs, this.p.person), places = [["", t("kf_everywhere")], ...Object.keys(f.countries ?? {}).map((c) => [c, this.name(c)])];
        const word = (x) => t(x === "passed" ? "mc_st_passed" : x === "not_passed" ? "mc_st_not_passed" : "kd_please");
        return `<div class="kf-try"><p class="note">${kfEsc(t("kf_try_rule"))}</p><div class="acl-form">${this.sel("kfTryPlace", "p_country", "gl_f_jurisdiction", places, this.p.country)}${this.sel("kfTryLevel", "p_level", "gl_f_risk", KF_LEVELS.map((x) => [x, t(`acl_risk_${x}`)]), this.p.level)}${this.sel("kfTryPerson", "p_person", "pl_f_person", KF_PEOPLE.map((x) => [x, t(`kf_p_${x}`)]), this.p.person)}</div>
      <ol class="kf-steps">${r.steps.map((s) => `<li><span class="kf-name">${kfEsc(this.step(s.step))}${r.law.includes(s.step) ? `<span class="note">${kfEsc(t("kf_law"))}</span>` : ""}</span><strong>${kfEsc(word(s.result))}</strong></li>`).join("")}</ol><p class="mc-state" role="status">${this.l.icon(r.result === "passed" ? "ui-check" : r.result === "not_passed" ? "ui-close" : "ui-user")}<strong>${kfEsc(`${t("fa_col_result")}: ${word(r.result)}`)}</strong></p></div>`;
    }
    html() {
        const { t } = this.l, n = this.note, how = { ki_err_role: "fd_ask_manager", kf_err_plan: "kf_how_plan", kf_err_levels: "kf_how_plan" };
        const told = !n ? "" : n.ok ? noticeHtml(t, { level: "success", text: t(n.word) }) : noticeHtml(t, { level: "error", text: t(n.why, { least: KF_QUIET.least, most: KF_QUIET.most, n: this.F.limits.flows ?? 0 }), how: t(how[n.why] ?? "acl_fix_and_save") });
        if (this.draft)
            return `${told}${this.editor()}`;
        const cards = this.F.list.map((f) => { const more = Object.keys(f.countries ?? {}).map((c) => this.name(c)); return `<section class="of-form" data-item="flow"><h3><bdi>${kfEsc(f.name)}</bdi></h3><p>${f.steps.map((s) => kfEsc(this.step(s))).join(" · ")}</p><p class="note">${[t("gl_version_n", { n: f.version }), t("mc_kept", { n: f.keep_months }), ...more].map(kfEsc).join(" · ")}</p><div class="acl-acts">${this.b(`try:${f.id}`, "fw_try", this.trying === f.id ? "primary" : "secondary", f.name)}${this.b(`change:${f.id}`, "bu_change", "secondary", f.name)}${this.b(`drop:${f.id}`, "fw_remove", this.sure === f.id ? "primary" : "secondary", f.name)}${this.sure === f.id ? this.b("keep", "crl_cancel") : ""}</div>${this.trying === f.id ? this.practice(f) : ""}</section>`; }).join("");
        const from = this.pick["from"] ?? "new_staff";
        return `${told}<p class="note">${kfEsc(t("kf_rule"))}</p>${cards || `<div class="of-empty"><p>${kfEsc(t("kf_empty"))}</p></div>`}<section class="of-form"><h2>${kfEsc(t("kf_new"))}</h2><div class="acl-form">${this.sel("kfFrom", "from", "fw_start_from", [...Object.keys(KF_TEMPLATES).map((k) => [k, t(`kd_fl_${k}`)]), ["", t("kf_blank")]], from)}</div>${khNeedsFor(from) ? `<fieldset class="kh-needs"><legend>${kfEsc(t("kh_need_title"))}</legend>${KH_NEEDS.map((n) => `<label class="of-check"><input type="checkbox" data-act="of:kd:flow:need:${n}"${this.needs.has(n) ? " checked" : ""}><span>${kfEsc(t(`kh_need_${n}`))}</span></label>`).join("")}</fieldset>` : ""}<div class="acl-acts">${khNeedsFor(from) ? this.b("helped", "kh_draft") : ""}${this.b("new", "kf_new", "primary")}</div></section>`;
    }
    act(role, a) {
        const [k = "", v = "", w = ""] = a.split(":"), d = this.draft, sure = this.sure;
        this.note = null;
        this.sure = "";
        if (k === "need") {
            if (KH_NEEDS.includes(v) && !this.needs.delete(v))
                this.needs.add(v);
            return;
        }
        if (k !== "in" && k !== "out" && k !== "up" && k !== "addcountry" && k !== "uncountry" && k !== "save")
            this.helped = null;
        if (k === "helped") { // LynkAssist's draft: looked at, changed and saved by a person
            const from = this.pick["from"] ?? "new_staff";
            if (role !== "owner" && role !== "manager") {
                this.note = { ok: false, why: "ki_err_role" };
                return;
            }
            const x = khDraft(from, khNeedsFor(from) ? [...this.needs] : [], this.F.limits.levels);
            this.id = "";
            this.helped = x.why;
            this.num = { keep: "12", quiet: "" };
            this.draft = { name: this.l.t(`kd_fl_${from}`), steps: x.steps, ...(x.more ? { more: { high: x.more.high } } : {}), keep_months: 12, payer: "business" };
        }
        else if (k === "new") {
            const from = this.pick["from"] ?? "new_staff";
            this.id = "";
            this.draft = { name: from ? this.l.t(`kd_fl_${from}`) : "", steps: [...(KF_TEMPLATES[from] ?? [])], keep_months: 12, payer: "business" };
            this.num = { keep: "12", quiet: "" };
        }
        else if (k === "change") {
            const f = this.F.get(v);
            if (f) {
                const { id, version: _v, ...x } = structuredClone(f);
                this.id = id;
                this.draft = x;
                this.num = { keep: String(f.keep_months), quiet: f.quiet_days ? String(f.quiet_days) : "" };
            }
        }
        else if (k === "try") {
            this.trying = this.trying === v ? "" : v;
            this.p = { country: "", level: "low", person: "clear" };
        }
        else if (k === "drop") {
            if (sure === v)
                this.note = this.F.drop(role, v);
            else
                this.sure = v;
        } // asked once more, because it cannot come back
        else if (k === "cancel") {
            this.draft = null;
            this.id = "";
        }
        else if (!d)
            return;
        else if (k === "in") {
            const own = this.at(v), left = KF_STEPS.filter((s) => !own.includes(s)), s = this.pick[`add_${v}`] ?? left[0];
            if (s && left.includes(s))
                own.push(s);
            delete this.pick[`add_${v}`];
        }
        else if (k === "out") {
            const own = this.at(v), i = own.indexOf(w);
            if (i >= 0)
                own.splice(i, 1);
        }
        else if (k === "up") {
            const own = this.at(v), i = own.indexOf(w);
            if (i > 0)
                [own[i - 1], own[i]] = [own[i], own[i - 1]];
        }
        else if (k === "addcountry") {
            const held = Object.keys(d.countries ?? {}), c = this.pick["country"] ?? this.places().find(([x]) => !held.includes(x))?.[0];
            if (c && KF_CODES.includes(c) && !held.includes(c))
                (d.countries ??= {})[c] = [...d.steps];
            delete this.pick["country"];
        }
        else if (k === "uncountry")
            delete d.countries?.[v];
        else if (k === "save") {
            const f = { ...structuredClone(d), keep_months: kfNum(this.num.keep) };
            delete f.quiet_days;
            if (this.num.quiet.trim())
                f.quiet_days = kfNum(this.num.quiet);
            for (const part of [f.more, f.countries])
                for (const x of Object.keys(part ?? {}))
                    if (!part[x].length)
                        delete part[x]; // an empty list means the same as everywhere
            this.note = this.F.save(role, f, this.id);
            if (this.note.ok) {
                this.draft = null;
                this.helped = null;
                this.needs.clear();
                this.trying = this.note.id ?? "";
                this.p = { country: "", level: "low", person: "clear" };
            }
        }
    }
    input(k, v) {
        const d = this.draft;
        if (k === "p_country")
            this.p.country = v;
        else if (k === "p_level" && KF_LEVELS.includes(v))
            this.p.level = v;
        else if (k === "p_person" && KF_PEOPLE.includes(v))
            this.p.person = v;
        else if (k === "name" && d)
            d.name = v;
        else if (k === "payer" && d)
            d.payer = v;
        else if (k === "keep" || k === "quiet")
            this.num[k] = v;
        else
            this.pick[k] = v;
    }
    /** A flow with a country of its own and more steps at a higher risk, to try. */
    loadSample(country) {
        if (this.F.list.length)
            return;
        const lev = this.F.limits.levels, c = KF_CODES.includes(country) ? country : "RW";
        this.F.save("owner", { name: this.l.t("kd_fl_new_staff"), steps: ["identity", "right_to_work", "reference"], ...(lev ? { more: { medium: ["address"], high: ["background"] } } : {}), countries: { [c]: ["identity", "reference"] }, keep_months: 12, payer: "business" });
    }
}
