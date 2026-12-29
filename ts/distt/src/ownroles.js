/** The organisation's own roles (PERMISSIONS UPDATE 109.6, build section 13): built from one of the base roles, only ever doing less. Rules in
 *  ts/src/permissions.ts (core/permissions.py own_role_*); the cloud writes them (services/enterprise.py build_role) after the step-up card. */
import { noticeHtml } from "./errorbox.js";
import { AREA_NAME, PERMISSIONS } from "./permissions.generated.js";
import { pmOwnProblems, pmRights } from "./permissions.js";
const OWN = PERMISSIONS.roles.own, orE = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const orNew = () => ({ id: "", name: "", base: "manager", perms: {}, why: [], inUse: "" });
export class OwnRoles {
    holders;
    roles = [];
    form = null;
    n = 0;
    /** What the step-up card is for; the change is made only once it passed. */
    pending = null;
    /** holders: how many people have a role. */
    constructor(holders) {
        this.holders = holders;
    }
    /** "ask": the host opens the step-up card, then calls done(). */
    act(a, may) {
        if (!a.startsWith("or:"))
            return null;
        if (!may)
            return "drawn";
        const [, what = "", ...r] = a.split(":"), id = r.join(":"), f = this.form;
        if (what === "new" && this.roles.length < OWN.most)
            this.form = orNew();
        else if (what === "close")
            this.form = null;
        else if (what === "edit") {
            const x = this.roles.find((y) => y.id === id);
            if (x)
                this.form = { ...orNew(), id, name: x.name, base: x.base, perms: Object.fromEntries(Object.entries(x.perms).map(([k, v]) => [k, [...v]])) };
        }
        else if (what === "drop") {
            if (this.holders(id)) {
                this.form = null;
                this.used = id;
            }
            else {
                this.pending = { do: "drop", id };
                return "ask";
            }
        }
        else if (what === "save" && f) {
            const role = { id: f.id || `own:new${++this.n}`, name: f.name.trim(), base: f.base, perms: Object.fromEntries(Object.entries(f.perms).filter(([, v]) => v.length)) };
            f.why = pmOwnProblems(role, this.roles.filter((x) => x.id !== f.id).map((x) => x.name));
            if (!f.why.length) {
                this.pending = { do: "build", role };
                return "ask";
            }
        }
        if (what !== "drop")
            this.used = "";
        return "drawn";
    }
    used = "";
    done() { const p = this.pending; this.pending = null; if (!p)
        return; if (p.do === "drop")
        this.roles = this.roles.filter((x) => x.id !== p.id);
    else {
        const i = this.roles.findIndex((x) => x.id === p.role.id);
        if (i < 0)
            this.roles.push(p.role);
        else
            this.roles[i] = p.role;
        this.form = null;
    } }
    input(k, v, on = false) {
        const f = this.form;
        if (!f || !k.startsWith("or:"))
            return false;
        const [, what = "", area = "", right = ""] = k.split(":");
        if (what === "name")
            f.name = v;
        else if (what === "base") {
            f.base = v;
            for (const a of Object.keys(f.perms))
                f.perms[a] = f.perms[a].filter((p) => pmRights(v, a).includes(p));
        }
        else if (what === "p") {
            const l = new Set(f.perms[area] ?? []);
            if (on) {
                l.add(right);
                if (pmRights(f.base, area).includes("view"))
                    l.add("view");
            }
            else if (right === "view")
                l.clear();
            else
                l.delete(right);
            f.perms[area] = pmRights(f.base, area).filter((p) => l.has(p));
        } // nobody works on what they may not see
        return true;
    }
    html(t, areas, may, plan, cls = { primary: "primary", secondary: "ghost" }) {
        const f = this.form, head = `<section class="pm-page or" aria-labelledby="orT"><h2 id="orT">${orE(t("or_title"))}</h2><p class="pm-intro">${orE(t("or_intro"))}</p>`, btn = (a, w, c = "pm-link") => `<button type="button" class="${c}" data-act="${orE(a)}">${orE(t(w))}</button>`;
        if (!plan)
            return `${head}<p class="pm-intro">${orE(t("or_plan"))}</p></section>`;
        const list = this.roles.length ? `<ul class="pm-list" data-order="fixed" data-why="most_used">${this.roles.map((r) => `<li class="pm-item"><strong dir="auto">${orE(r.name)}</strong><span class="pm-for">${orE(t("or_from"))}: ${orE(t(`pm_role_${r.base}`))}</span><span class="pm-for">${Object.keys(r.perms).map((a) => `${orE(AREA_NAME[a] ?? a)}: ${r.perms[a].map((p) => orE(t(`pm_right_${p}`))).join(", ")}`).join("<br>")}</span>${may ? `<span class="or-acts">${btn(`or:edit:${r.id}`, "pm_change_role")}${btn(`or:drop:${r.id}`, "or_remove")}</span>` : ""}${this.used === r.id ? noticeHtml(t, { level: "info", text: t("or_used", { n: this.holders(r.id) }) }) : ""}</li>`).join("")}</ul>` : "";
        if (!f)
            return `${head}${list}${may ? btn("or:new", "or_new", cls.secondary) : ""}</section>`;
        const has = (a, p) => (f.perms[a] ?? []).includes(p), rows = areas.filter((a) => pmRights(f.base, a).length), bad = (k, field, what, w, v) => (f.why.includes(k) ? noticeHtml(t, { level: "error", field, text: t(what), how: t(w, v) }) : "");
        return `${head}${list}<div class="or-form"><label class="field" for="orName"><span>${orE(t("or_name"))}</span><input id="orName" type="text" dir="auto" maxlength="${OWN.name_letters}" autocomplete="off" data-in="or:name" value="${orE(f.name)}" placeholder="${orE(t("or_name_eg"))}"${f.why.includes("name") ? ' aria-invalid="true"' : ""}></label>${bad("name", "orName", "or_name", "or_e_name", { n: OWN.name_letters })}
      <label class="field" for="orBase"><span>${orE(t("or_from"))}</span><select id="orBase" data-in="or:base">${OWN.base.map((b) => `<option value="${b}"${b === f.base ? " selected" : ""}>${orE(t(`pm_role_${b}`))}</option>`).join("")}</select></label>
      ${rows.map((a) => `<fieldset class="or-area"><legend>${orE(AREA_NAME[a] ?? a)}</legend>${pmRights(f.base, a).map((p) => `<label><input type="checkbox" data-in="or:p:${a}:${p}"${has(a, p) ? " checked" : ""}> <span>${orE(t(`pm_right_${p}`))}</span></label>`).join("")}</fieldset>`).join("")}${bad("nothing", "orBase", "pm_col_rights", "or_e_nothing")}${bad("both", "orBase", "pm_col_rights", "or_e_both")}
      <div class="or-acts">${btn("or:save", "or_save", cls.primary)}${btn("or:close", "or_close", cls.secondary)}</div></div></section>`;
    }
}
