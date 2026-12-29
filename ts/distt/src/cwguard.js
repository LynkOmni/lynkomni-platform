/** LynkChat's CHAT pages for stricter rules, other tools and one living card (part 2; catalog/chat-world.v1.json 12, 48, 53, 60, 62, 66 and
 *  70). They add to ts/src/cwteam.ts and use only LynkChat's own engines (ts/src/chattrust.ts, chatdeal.ts). Words live in web/office
 *  (prefix cw_). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import { Helpers, OutsideDoor, childMay, outsideSign, strict } from "./chattrust.js";
import { localTime } from "./chatdeal.js";
import { cwEsc } from "./cwview.js";
import { CwTeam } from "./cwteam.js";
const CW_GUARD_ACTS = ["strict", "toolkey", "toolsend", "toolagain", "toolother", "help", "helpdoes", "helpstop", "card", "cardnext", "cardold"], CW_SHOP_ID = "shop";
const CW_STRICT = { clinic: "cw_k_clinic", bank: "of_acct_1020", school: "of_entity_school", betting: "cw_k_betting" };
const CW_READER = { care_team: "cw_rd_care", assigned: "cw_rd_assigned", lead: "sd_role_lead", class_team: "cw_rd_class" };
const CW_NEVER = { diagnosis_by_assistant: "cw_nv_diagnosis", offer: "pt_col_offers", card_number: "cw_nv_card", account_change: "cw_nv_account", offer_without_yes: "cw_nv_offer", learner_photo_without_yes: "cw_nv_photo", odds: "cw_nv_odds", credit: "cw_nv_credit" };
const CW_CHILD = { offer: "pt_col_offers", unknown_business: "cw_ch_unknown", news: "pt_pkind_news", outside_helper: "cw_helper_title" };
const CW_KINDS = [["order", "bu_k_order"], ["bill", "bu_f_bill"], ["delivery", "of_sample_item_1"]];
const CW_STEPS = { order: ["cw_c_placed", "so_o_confirmed", "wh_tr_shipped", "so_o_delivered"], bill: ["of_state_issued", "of_state_paid"], delivery: ["cw_c_placed", "wh_tr_shipped", "so_o_delivered"] };
export class CwGuard extends CwTeam {
    strictOn = null;
    secret = "";
    key = "";
    lastTool = null;
    tool = { arrived: 0, again: 0 };
    tools_ = 0;
    door = new OutsideDoor((_b, _to, text, at) => { const c = this.chats()[0]; return c ? this.c.inbox().write(c[0], this.c.assistant?.().who ?? "me", "public", text, at, true).id ?? null : null; });
    helpers = new Helpers();
    helping = [];
    living = [];
    more(page) { switch (page) {
        case "cht_strict": return this.strictPage();
        case "cht_tools": return this.toolsPage();
        case "cht_card": return this.cardPage();
        default: return super.more(page);
    } }
    // ---- 66 and 53 -----------------------------------------------------------------------------------------------------------------------
    strictPage() {
        const kinds = Object.keys(CHAT_WORLD.trust.strict), k = (this.f["skind"] ?? this.strictOn ?? kinds[0]), r = CHAT_WORLD.trust.strict[k], list = (x) => `<ul>${x.map((w) => `<li>${cwEsc(this.t(w))}</li>`).join("")}</ul>`;
        const who = Object.entries(CW_READER).map(([id, w]) => [cwEsc(this.t(w)), cwEsc(this.t(strict(k, id).ok ? "acl_yes" : "acl_no"))]);
        return `${this.top("cht_strict")}${this.section("of_page_cht_strict", `<div class="acl-form">${this.select("skind", "of_col_type", kinds.map((x) => [x, this.t(CW_STRICT[x])]))}</div>${this.strictOn === k ? `<p role="status"><strong>${cwEsc(this.t("cw_strict_on"))}</strong></p><div class="acl-acts">${this.btn("strict:", "dp_turn_off")}</div>` : `<div class="acl-acts">${this.btn(`strict:${k}`, "cw_use_strict", "primary")}</div>`}`)}${this.section("cw_who_reads", this.table(["of_col_who", "cw_who_reads"], who))}${this.section("cw_never_written", list(r.never.map((x) => CW_NEVER[x])))}${this.section("cw_children", list(Object.keys(CW_CHILD).filter((x) => !childMay(x)).map((x) => CW_CHILD[x])))}<p class="note">${cwEsc(this.t("cw_keep_time"))}</p>`;
    }
    // ---- 48 and 62 -----------------------------------------------------------------------------------------------------------------------
    toolsPage() {
        const T = this.tool, door = this.key ? `<p>${cwEsc(this.t("cw_key_once"))}</p><p><code class="cw-key">${cwEsc(this.key)}</code></p>` : "", acts = this.secret ? `<div class="acl-acts">${this.btn("toolsend", "cw_tool_send", "primary")}${this.lastTool ? this.btn("toolagain", "cw_tool_again") + this.btn("toolother", "cw_tool_other") : ""}</div><p role="status"><strong>${cwEsc(this.t("cw_tool_count", { n: T.arrived, m: T.again }))}</strong></p>` : `<div class="acl-acts">${this.btn("toolkey", "cw_make_key", "primary")}</div>`;
        const rows = this.helping.map((h) => [cwEsc(h.name), cwEsc(h.wrote), h.on ? `<span class="acl-acts">${this.btn(`helpdoes:${h.id}:write`, "cw_h_write", "link")}${this.btn(`helpdoes:${h.id}:agree`, "cw_h_agree", "link")}${this.btn(`helpstop:${h.id}`, "ag_stop", "link")}</span>` : cwEsc(this.t("ag_state_stopped"))]);
        const add = `<div class="acl-form">${this.field("hname", "crl_f_name", "Atlas")}</div><div class="acl-acts">${this.btn("help", "co_allow", "primary")}</div>`;
        return `${this.top("cht_tools")}${this.section("cw_tool_title", door + acts)}${this.section("cw_helper_title", (rows.length ? this.table(["crl_f_name", "of_messages", "of_col_action"], rows, [1]) : this.none()) + add)}`;
    }
    // ---- 12, 60 and 70 ---------------------------------------------------------------------------------------------------------------------
    cardPage() {
        const rows = [...this.living].reverse().map((x) => { const c = this.cards.cards.get(x.id), s = CW_STEPS[x.kind]; return [`<strong>${cwEsc(x.name)}</strong><br><span class="note">${cwEsc(this.t(CW_KINDS.find(([k]) => k === x.kind)[1]))}</span>`, cwEsc(x.who), cwEsc(this.t(c.step)), cwEsc(c.version), `<span class="acl-acts">${c.step === s.at(-1) ? "" : this.btn(`cardnext:${x.id}`, "cw_next_step", "link")}${c.version > 1 ? this.btn(`cardold:${x.id}`, "cw_old_news", "link") : ""}</span>`]; });
        const add = `<div class="acl-form">${this.select("ckind", "of_col_type", CW_KINDS.map(([k, w]) => [k, this.t(w)]))}${this.field("cname", "crl_f_name", this.t("cw_hint_what"))}${this.field("cwho", "cw_f_other", "Lake Shop")}</div><div class="acl-acts">${this.btn("card", "ex_add_line", "primary")}</div>`;
        const deals = [...this.A.all.values()], a = deals.find((x) => x.id === this.f["hist"]) ?? deals.at(-1), name = (s) => (s === "shop" ? this.c.business() : this.t("of_customer")), at = (n) => { const l = localTime(n, Intl.DateTimeFormat().resolvedOptions().timeZone); return `${l.day} ${String(Math.floor(l.minute / 60)).padStart(2, "0")}:${String(l.minute % 60).padStart(2, "0")}`; };
        const hist = a ? `<div class="acl-form">${this.select("hist", "bu_k_order", [...deals].reverse().map((x) => [x.id, x.versions[0].terms.what]))}</div>${this.table(["gl_col_when", "ct_col_by", "of_price"], this.A.history(a.id, "shop").map((v) => [cwEsc(at(v.at)), cwEsc(name(v.by)), cwEsc(this.c.money(v.terms.price))]), [2])}${a.agreedAt !== null ? `<p><strong>${cwEsc(this.t("of_agreed"))}: ${cwEsc(at(a.agreedAt))}</strong></p>` : ""}` : this.none();
        return `${this.top("cht_card")}${this.section("cw_cards_title", (rows.length ? this.table(["of_col_what", "cw_f_other", "of_col_state", "cw_col_changes", "of_col_action"], rows, [3]) : "") + add)}${this.section("cw_same_history", hist, "cw_history_rule")}`;
    }
    send(id, words) { const at = this.c.now(), m = { id, to: this.chats()[0]?.[0] ?? "", text: words, at, sign: "" }; m.sign = outsideSign(this.secret, id, at, JSON.stringify([m.to, m.text])); const r = this.door.take(CW_SHOP_ID, m, at); if (r.ok && !r.again)
        this.lastTool = m; return r; }
    act(a) {
        if (!a.startsWith("of:cw:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":");
        if (k === "post" && (this.f["what_send"] ?? "news") === "offers" && this.strictOn && !strict(this.strictOn, CHAT_WORLD.trust.strict[this.strictOn].readers[0], "offer").ok) {
            this.said({ ok: false, why: "never_here" }, "");
            return true;
        }
        if (!CW_GUARD_ACTS.includes(k))
            return super.act(a);
        const f = this.f, text = (n) => (f[n] ?? "").trim(), no = (why) => { this.said({ ok: false, why }, ""); return true; }, ok = (word) => { this.said({ ok: true }, word); return true; };
        this.note = null;
        if (k !== "toolkey")
            this.key = "";
        if (k === "strict") {
            this.strictOn = v ? v : null;
            return ok("fw_ok_saved");
        }
        if (k === "toolkey") {
            this.secret = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
            this.key = this.secret;
            this.door.key(CW_SHOP_ID, this.secret);
            return true;
        }
        if (k === "toolsend") {
            const r = this.send(`tool-${++this.tools_}`, "Your order is ready (sample).");
            if (r.ok)
                this.tool.arrived++;
            this.said(r, "of_state_issued");
            return true;
        }
        if (k === "toolagain") {
            const m = this.lastTool;
            if (!m)
                return no("missing");
            const r = this.door.take(CW_SHOP_ID, m, m.at);
            if (r.again)
                this.tool.again++;
            this.said(r, "cw_ok_twice");
            return true;
        }
        if (k === "toolother") {
            const m = this.lastTool;
            if (!m)
                return no("missing");
            this.said(this.send(m.id, `${m.text} !`), "");
            return true;
        }
        if (k === "help") {
            const name = text("hname"), id = `hp-${this.helping.length + 1}`;
            if (!this.said(this.helpers.allow(id, "Aline", name), "fw_ok_saved"))
                return true;
            this.helping.push({ id, name, on: true, wrote: 0 });
            f["hname"] = "";
            return true;
        }
        if (k === "helpdoes") {
            const h = this.helping.find((x) => x.id === v);
            if (!h)
                return no("missing");
            const r = this.helpers.may(v, w === "agree" ? "agree" : "write", this.c.now());
            if (r.ok)
                h.wrote++;
            this.note = r.ok ? { ok: true, text: this.t("cw_ok_helper", { name: r.mark, person: "Aline" }) } : null;
            if (!r.ok)
                this.said(r, "");
            return true;
        }
        if (k === "helpstop") {
            const h = this.helping.find((x) => x.id === v);
            if (!h)
                return no("missing");
            h.on = false;
            this.said(this.helpers.stop(v, "Aline"), "fw_ok_saved");
            return true;
        }
        if (k === "card") {
            const name = text("cname"), who = text("cwho"), kind = f["ckind"] ?? "order";
            if (!name || !who)
                return no("empty");
            const id = `lc-${this.living.length + 1}`;
            this.living.push({ id, kind, name, who });
            this.cards.card({ record: id, kind, step: CW_STEPS[kind][0], at: this.c.now(), version: 1, amount: null, currency: this.c.currency() });
            f["cname"] = "";
            return ok("fw_ok_saved");
        }
        const c = this.cards.cards.get(v), x = this.living.find((y) => y.id === v);
        if (!c || !x)
            return no("missing");
        const s = CW_STEPS[x.kind];
        if (k === "cardnext") {
            const n = s[s.indexOf(c.step) + 1];
            if (!n)
                return no("missing");
            this.cards.card({ ...c, step: n, version: c.version + 1, at: this.c.now() });
            return ok("fw_ok_saved");
        }
        if (this.cards.card({ ...c, step: s[0], version: 1 }) === "old")
            return ok("cw_ok_old");
        return no("missing");
    }
}
