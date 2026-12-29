/** LynkChat's CHAT pages for care (part 2; catalog/chat-world.v1.json 39, 51, 59, 68 and 69): what the chat keeps about a customer and
 *  deleting it when they ask, lost devices and who really works here, and closing for good. They add to ts/src/cwshop.ts and use only
 *  LynkChat's own engines (ts/src/chattrust.ts, chatteam.ts). Words live in web/office (prefix cw_). */
import { Devices, MyData, closeBusiness } from "./chattrust.js";
import { glance } from "./chatteam.js";
import { cwEsc } from "./cwview.js";
import { CwShop } from "./cwshop.js";
const CW_OWNER = "owner", CW_HERE = "shop", CW_CARE_ACTS = ["forget", "forgetyes", "forgetno", "device", "gone", "hire", "leaves", "really", "tellall"];
export class CwCare extends CwShop {
    devices = new Devices();
    names = new Map();
    hired = 0;
    checked = "";
    sure = "";
    told = null;
    more(page) { switch (page) {
        case "cht_about": return this.aboutPage();
        case "cht_devices": return this.devicePage();
        case "cht_closing": return this.closingPage();
        default: return super.more(page);
    } }
    // ---- 39 and 51. about a customer --------------------------------------------------------------------------------------------------
    /** Every place of LynkChat that keeps something about this person: their conversations here. A joined service adds its own place (ts/src/chatdoors.ts). */
    mine(I) { const M = new MyData(); M.places.push({ name: "chat", list: (p) => I.convs.filter((c) => c.customer === p).map((c) => ({ id: c.id, business: CW_HERE, kind: "conversation", at: c.opened, keep: null })), remove: (_p, ids) => I.forget(ids) }); return M; }
    aboutPage() {
        const I = this.c.inbox(), seen = new Set(), people = I.convs.filter((c) => c.customer && !seen.has(c.customer) && !!seen.add(c.customer)).map((c) => [c.customer, this.who(c)[0]]);
        if (!people.length)
            return `${this.top("cht_about")}${this.section("cc_conversations", this.none())}`;
        const p = people.some(([id]) => id === this.f["cust"]) ? this.f["cust"] : people[0][0], theirs = I.convs.filter((c) => c.customer === p), num = (n) => n.toLocaleString(this.c.lang()), all = [CW_OWNER];
        const parts = glance(CW_OWNER, [{ part: "cc_conversations", roles: all, read: () => num(theirs.length) }, { part: "of_messages", roles: all, read: () => num(theirs.reduce((s, c) => s + I.of(c.id).length, 0)) }, { part: "cc_col_waiting", roles: all, read: () => num(theirs.reduce((s, c) => s + I.unanswered(c.id).length, 0)) }, { part: "crl_f_lang", roles: all, read: () => [...new Set(theirs.map((c) => c.lang))].join(", ") }]);
        const words = theirs.flatMap((c) => I.customerView(c.id)).slice(-5).map((m) => [cwEsc(m.fromCustomer ? people.find(([id]) => id === p)[1] : this.c.business()), cwEsc(m.text)]);
        return `${this.top("cht_about")}<div class="acl-form">${this.select("cust", "of_customer", people)}</div>${this.section("of_page_cht_about", `${this.table(["of_col_what", "bd_unit_count"], parts.map((x) => [cwEsc(this.t(x.part)), cwEsc(x.shows)]), [1])}${this.table(["gl_col_person", "gw_fld_message"], words)}${this.sure === p ? `<p role="status"><strong>${cwEsc(this.t("cw_forget"))}: ${cwEsc(people.find(([id]) => id === p)[1])}</strong></p><div class="acl-acts">${this.btn("forgetyes", "acl_yes", "primary")}${this.btn("forgetno", "acl_no")}</div>` : `<div class="acl-acts">${this.btn(`forget:${people.findIndex(([id]) => id === p)}`, "cw_forget")}</div>`}`)}`;
    }
    // ---- 68 and 69. devices and staff --------------------------------------------------------------------------------------------------
    devicePage() {
        const V = this.devices, rows = [...this.names].map(([id, n]) => { const on = V.may(id); return [cwEsc(n), cwEsc(this.t(on ? "cc_status_online" : "cw_is_lost")), on ? this.btn(`gone:${id}`, "cw_lost", "link") : ""]; });
        const add = `<div class="acl-form">${this.field("devname", "cw_f_device", this.t("cw_hint_device"))}</div><div class="acl-acts">${this.btn("device", "cw_new_device", "primary")}</div>`;
        const staff = [...V.staff].map(([id, s]) => [cwEsc(s.name), s.ended === null ? this.btn(`leaves:${id}`, "cw_ends_work", "link") : cwEsc(this.t("cw_ends_work"))]), hire = `<div class="acl-form">${this.field("staffname", "crl_f_name", "Grace")}</div><div class="acl-acts">${this.btn("hire", "ex_add_line", "primary")}</div>`;
        const ask = `<div class="acl-form">${this.field("isname", "crl_f_name", "Grace")}</div><div class="acl-acts">${this.btn("really", "fc_check", "primary")}</div>${this.checked ? `<p role="status"><strong>${cwEsc(this.checked)}</strong></p>` : ""}`;
        return `${this.top("cht_devices")}${this.section("cw_f_device", (rows.length ? this.table(["crl_f_name", "of_col_state", "of_col_action"], rows) : this.none()) + add)}${this.section("cw_is_staff", (staff.length ? this.table(["crl_f_name", "of_col_action"], staff) : this.none()) + hire)}${this.section("cw_really", ask)}`;
    }
    // ---- 59. closing for good ------------------------------------------------------------------------------------------------------------
    closingChats() { return [...this.c.inbox().convs.filter((c) => c.customer).map((c) => ({ id: c.id, person: c.customer, lang: c.lang, open: c.state !== "closed" })), ...this.orders.map((o) => ({ id: o.id, person: o.id, lang: this.c.lang(), open: true, order: o.id }))]; }
    closingPage() {
        const open = this.closingChats().filter((c) => c.open), people = new Set(open.filter((c) => !c.order).map((c) => c.person)).size;
        const now = this.table(["of_col_what", "bd_unit_count"], [[cwEsc(this.t("cc_people")), cwEsc(people)], [cwEsc(this.t("cc_conversations")), cwEsc(open.filter((c) => !c.order).length)], [cwEsc(this.t("cw_orders_title")), cwEsc(this.orders.length)]], [1]);
        const form = `${now}${this.orders.length ? `<div class="acl-form">${this.field("goesto", "cw_goes_place", "Lake Shop")}</div>` : ""}<div class="acl-acts">${this.btn("tellall", "cw_tell", "primary")}</div>`;
        return `${this.top("cht_closing")}${this.section("of_page_cht_closing", this.told ? `<p>${cwEsc(this.t("cw_ok_told", { n: this.told.length, m: this.orders.length }))}</p>` : open.length ? form : this.none())}`;
    }
    // ---- actions ---------------------------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:cw:"))
            return false;
        const [, , k = "", v = ""] = a.split(":");
        if (!CW_CARE_ACTS.includes(k))
            return super.act(a);
        const f = this.f, now = this.c.now(), text = (n) => (f[n] ?? "").trim(), no = (why) => { this.said({ ok: false, why }, ""); return true; }, V = this.devices, same = (x) => x.normalize("NFC").toLowerCase();
        this.note = null;
        if (k === "forget") {
            const p = [...new Set(this.c.inbox().convs.map((c) => c.customer).filter(Boolean))][Number(v)];
            if (!p)
                return no("missing");
            this.sure = p;
            f["cust"] = p;
        } // deleted words never come back, so it is asked once more
        else if (k === "forgetno")
            this.sure = "";
        else if (k === "forgetyes") {
            const I = this.c.inbox(), p = this.sure;
            if (!p)
                return no("missing");
            this.sure = "";
            const r = this.mine(I).forget(p);
            this.note = { ok: true, text: this.t("cw_ok_forget", { n: r.removed }) };
            delete f["cust"];
        }
        else if (k === "device") {
            const n = text("devname");
            if (!n)
                return no("empty");
            const id = `dv-${this.names.size + 1}`;
            V.signIn(CW_OWNER, id, now);
            this.names.set(id, n);
            f["devname"] = "";
            this.said({ ok: true }, "fw_ok_saved");
        }
        else if (k === "gone") {
            const from = [...this.names.keys()].find((d) => d !== v && V.may(d));
            this.said(from ? V.lostPhone(from, v) : { ok: false, why: "device" }, "cw_ok_lost");
        }
        else if (k === "hire") {
            const n = text("staffname");
            if (!n)
                return no("empty");
            V.hire(`st-${++this.hired}`, CW_HERE, n);
            f["staffname"] = "";
            this.said({ ok: true }, "fw_ok_saved");
        }
        else if (k === "leaves") {
            const s = V.staff.get(v);
            if (!s)
                return no("missing");
            s.ended = now;
            this.said({ ok: true }, "fw_ok_saved");
        }
        else if (k === "really") {
            const n = text("isname");
            if (!n)
                return no("empty");
            this.checked = this.t([...V.staff].some(([id, s]) => same(s.name) === same(n) && V.isStaff(id, CW_HERE)) ? "cw_yes_staff" : "cw_no_staff", { name: n });
        }
        else {
            const to = text("goesto"), r = closeBusiness(this.closingChats(), to ? Object.fromEntries(this.orders.map((o) => [o.id, to])) : {});
            if (!r.ok)
                return no("stuck");
            this.told = r.told.filter((x) => !this.orders.some((o) => o.id === x.person));
            this.note = { ok: true, text: this.t("cw_ok_told", { n: this.told.length, m: r.moved.length }) };
        }
        return true;
    }
}
