/** LynkChat's page "Small apps" (catalog/chat-world.v1.json 10): the business switches on an app from LynkHub, and a sample customer uses it inside
 *  the chat, drawn from LynkChat's own parts. It adds to ts/src/cwadvice.ts and uses only ts/src/chatapps.ts. Both apps here are labelled samples;
 *  the second one asks for a PIN and is stopped. */
import { SmallApps, smallAnswer } from "./chatapps.js";
import { CwAdvice } from "./cwadvice.js";
import { cwEsc } from "./cwview.js";
const CP_ACTS = ["apswitch", "aptry", "apnext", "apshare", "apallow", "apclose"], CP_TEL = "+000 000 000", APP_WHY = { secret: "cw_ap_secret", stopped: "cw_ap_secret", answer: "cw_ap_answer" };
export class CwApps extends CwAdvice {
    on = new Set(["cost"]);
    using = "";
    appNames() { return [["cost", this.t("cw_ap_cost")], ["prize", this.t("cw_ap_prize")]]; }
    server(app) {
        const t = this.t, title = this.appNames().find(([k]) => k === app)[1];
        if (app === "prize")
            return { step: () => ({ title, parts: [{ kind: "write", id: "a", label: t("cw_ap_pin") }] }) };
        return { step: (_ref, n, a) => (n === 0 ? { title, parts: [{ kind: "choice", id: "area", label: t("gv_col_area"), options: [t("cw_ap_town"), t("cw_ap_lake")] }, { kind: "number", id: "kg", label: t("ln_kg") }, { kind: "share", id: "tel", label: t("cw_ap_call"), what: "phone" }] } : { title, parts: [{ kind: "done", text: `${a["area"]} · ${a["kg"]} kg · ${this.c.money((a["area"] === t("cw_ap_town") ? 200 : 350) + 50 * Number(a["kg"]))}` }] }) };
    }
    apps = new SmallApps((_b, app) => (this.on.has(app) ? { name: app, server: this.server(app) } : null), (b, app) => `${b}:${app}:sample`);
    more(page) { return page === "cht_apps" ? this.appsPage() : super.more(page); }
    appsPage() {
        const row = ([id, name]) => { const on = this.on.has(id), held = this.apps.isStopped("me", id); return [`<strong>${cwEsc(name)}</strong>${held ? `<br><span class="note">${cwEsc(this.t("cw_ap_secret"))}</span>` : ""}`, `<div class="acl-acts">${held ? this.btn(`apallow:${id}`, "cw_ap_allow") : on ? this.btn(`aptry:${id}`, "cw_ap_try", "primary") : ""}${this.btn(`apswitch:${id}`, on ? "dp_turn_off" : "dp_turn_on", on ? "secondary" : "primary")}</div>`]; };
        return `${this.top("cht_apps")}${this.section("cw_ap_yours", this.table(["gl_f_name", "of_col_action"], this.appNames().map(row)))}${this.inChat()}`;
    }
    part(p, shared) {
        if (p.kind === "text" || p.kind === "done")
            return `<p dir="auto">${p.kind === "done" ? `<strong>${cwEsc(p.text)}</strong>` : cwEsc(p.text)}</p>`;
        const key = `ap_${p.id}`;
        if (p.kind === "share") {
            const yes = shared.includes(p.what);
            return `<p dir="auto">${cwEsc(p.label)}</p><p class="note">${cwEsc(this.t(yes ? "cw_ap_gives" : "cw_ap_keeps", { what: this.t("of_field_phone") }))}</p><div class="acl-acts">${this.btn(`apshare:${p.what}`, yes ? "cw_ap_keep" : "cw_ap_give")}</div>`;
        }
        if (p.kind === "pay")
            return "";
        const v = this.f[key] ?? "";
        return p.kind === "choice" ? `<label class="of-field" for="cw_${key}"><span dir="auto">${cwEsc(p.label)}</span><select id="cw_${key}" data-in="of:cw:f:${key}">${p.options.map((o) => `<option${o === v ? " selected" : ""}>${cwEsc(o)}</option>`).join("")}</select></label>` : `<label class="of-field" for="cw_${key}"><span dir="auto">${cwEsc(p.label)}</span><input id="cw_${key}" data-in="of:cw:f:${key}" autocomplete="off"${p.kind === "number" ? ' inputmode="numeric"' : ""} value="${cwEsc(v)}" placeholder="${cwEsc(this.t("of_grid_eg", { x: p.kind === "number" ? "3" : p.kind === "date" ? "2027-01-20" : "…" }))}"></label>`;
    }
    inChat() {
        const v = this.apps.visits.get(this.using);
        if (!v?.screen)
            return "";
        const form = v.screen.parts.filter((p) => ["choice", "number", "date", "write"].includes(p.kind)), rest = v.screen.parts.filter((p) => !form.includes(p));
        return `<section class="of-form"><h2 dir="auto">${cwEsc(v.screen.title)}</h2>${form.length ? `<div class="acl-form">${form.map((p) => this.part(p, v.shared)).join("")}</div>` : ""}${rest.map((p) => this.part(p, v.shared)).join("")}<div class="acl-acts">${v.state === "open" ? this.btn("apnext", "bo_after", "primary") : ""}${this.btn("apclose", "gr_close")}</div></section>`;
    }
    act(a) {
        const [, , k = "", x = ""] = a.split(":");
        if (!a.startsWith("of:cw:") || !CP_ACTS.includes(k))
            return super.act(a);
        this.note = null;
        const now = this.c.now(), v = this.apps.visits.get(this.using), tell = (why) => { this.note = { ok: false, text: this.t(APP_WHY[why] ?? "sd_why_state") }; return true; };
        if (k === "apswitch") {
            if (!this.on.delete(x))
                this.on.add(x);
            return true;
        }
        if (k === "apallow") {
            this.apps.allow("me", x);
            return true;
        }
        if (k === "apclose") {
            this.apps.close(this.using);
            this.using = "";
            return true;
        }
        if (k === "aptry") {
            const r = this.apps.open("me", x, "customer", now, this.c.lang());
            this.using = r.ok ? r.id : "";
            for (const f of Object.keys(this.f))
                if (f.startsWith("ap_"))
                    delete this.f[f];
            return r.ok ? true : tell(r.why ?? "");
        }
        if (!v?.screen)
            return true;
        if (k === "apshare") {
            this.apps.share(v.id, x, !v.shared.includes(x), now);
            return true;
        }
        const given = {};
        for (const p of v.screen.parts) {
            if (!("id" in p) || p.kind === "share" || p.kind === "pay")
                continue;
            const s = this.f[`ap_${p.id}`] ?? (p.kind === "choice" ? p.options[0] : ""), val = p.kind === "number" ? (/^\d{1,9}$/.test(s.trim()) ? Number(s) : "") : s;
            if (smallAnswer(p, val))
                given[p.id] = val;
        }
        const r = this.apps.answer(v.id, given, now, { phone: CP_TEL });
        return r.ok ? true : tell(r.why ?? "");
    }
}
