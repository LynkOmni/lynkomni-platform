/** LynkChat's CHAT pages for selling and working (part 2; catalog/chat-world.v1.json 5, 11, 15, 17 to 19, 38 and 47): one request to
 *  several shops, one basket filled by two hands, answers written without internet, and branches. They add to ts/src/cwmore.ts and use
 *  only LynkChat's own engines (ts/src/chatdeal.ts, chatreach.ts, chatteam.ts). Words live in web/office (prefix cw_). */
import { ChatCards, SharedBaskets, ShopRequests } from "./chatdeal.js";
import { cqGive, cqWord } from "./chatmesh.js";
import { OfflineDesk } from "./chatreach.js";
import { Branches } from "./chatteam.js";
import { flushKept, keepValue, keptKeys } from "./storage.js";
import { keepSealed, keptSealed } from "./storageseal.js";
import { noticeHtml } from "./errorbox.js";
import { cwEsc } from "./cwview.js";
import { CwMore } from "./cwmore.js";
/** The sample shops beside the business, and the sample person who asks (sample names, never translated). */
const CW_SHOPS = ["Lake Shop", "Hill Store"], CW_ASKER = "Aline", CW_ME = "me";
/** Answers waiting on this device: a kind of unsent typing (register item draft), one sealed record each. */
const CW_KEPT = `lynk.draft.chat.${CW_ME}.`;
const CW_SHOP_ACTS = ["askadd", "asksend", "askoffer", "askchoose", "asknew", "item", "more", "less", "basket", "again", "care", "nudge", "offwrite", "offother", "offback", "offnear", "offsend", "offdrop", "branch", "comes"];
export class CwShop extends CwMore {
    requests = new ShopRequests();
    wish = [];
    asked = "";
    goods = new Map();
    taken = new Map();
    shelf = {
        price: (s) => this.goods.get(s)?.price ?? null, free: (s) => this.goods.get(s)?.stock ?? 0,
        take: (key, lines) => { if (this.taken.has(key))
            return true; if (lines.some((l) => (this.goods.get(l.sku)?.stock ?? 0) < l.quantity))
            return false; for (const l of lines)
            this.goods.get(l.sku).stock -= l.quantity; this.taken.set(key, lines.map((l) => ({ ...l }))); return true; },
        give: (key) => { for (const l of this.taken.get(key) ?? []) {
            const g = this.goods.get(l.sku);
            if (g)
                g.stock += l.quantity;
        } this.taken.delete(key); },
    };
    baskets = new SharedBaskets(this.shelf);
    cards = new ChatCards();
    orders = [];
    open_ = "";
    step = 0;
    /** The practice carrier: a nearby device that takes sealed answers along. The real one is LynkMesh's, in the phone apps. */
    near = { has: new Set(), batch(id) { this.has.add(id); }, state(id) { return this.has.has(id) ? "sent" : null; } };
    desk = new OfflineDesk();
    branches = new Branches();
    saving = Promise.resolve();
    unkept = false;
    constructor(c) { super(c); void this.loadDesk(); }
    // ---- 38. answers kept through a restart of the device ----------------------------------------------------------------------------
    async loadDesk() {
        const got = [];
        for (const k of keptKeys(CW_KEPT)) {
            const x = await keptSealed(k, CW_ME);
            if (x)
                got.push(x);
        }
        if (this.desk.restore(got))
            this.showDesk();
    }
    /** One sealed record for each answer; what was sent or thrown away is forgotten. One save after another, never two at once. */
    saveDesk() {
        return (this.saving = this.saving.then(async () => {
            const now = this.desk.records(), keep = new Set(now.map((r) => CW_KEPT + r.ref));
            let ok = true;
            for (const r of now)
                ok = (await keepSealed(CW_KEPT + r.ref, CW_ME, r.text)) && ok;
            for (const k of keptKeys(CW_KEPT))
                if (!keep.has(k))
                    keepValue(k, null);
            flushKept();
            this.unkept = !ok;
            this.showDesk();
        }).catch(() => { this.unkept = true; this.showDesk(); }));
    }
    showDesk() { const el = typeof document === "undefined" ? null : document.getElementById("cwDesk"); if (el)
        el.innerHTML = this.deskHtml(); }
    deskHtml() {
        const D = this.desk, names = this.chats(), who = (id) => cwEsc(names.find(([x]) => x === id)?.[1] ?? "");
        const safe = this.unkept ? noticeHtml(this.t, { level: "warning", text: this.t("cw_not_kept"), how: this.t("cw_not_kept_how") }) : `<p class="note">${cwEsc(this.t("cw_desk_kept"))}</p>`;
        const wait = D.waiting.length ? this.section("cw_waits_title", `${safe}${this.table(["cc_console", "dp_answer"], D.waiting.map((a) => [who(a.conv), `${cwEsc(a.text)}${cqWord(this.near, a.ref) === "sent" ? `<br><span class="note">${cwEsc(this.t("cw_nb_with"))}</span>` : ""}`]))}<p class="note">${cwEsc(this.t("cw_nb_note"))}</p><div class="acl-acts">${D.waiting.some((a) => cqWord(this.near, a.ref) === "queued") ? this.btn("offnear", "cw_nb_give") : ""}${this.btn(`offother:${D.waiting[0].conv}`, "cw_colleague_answers")}${this.btn("offback", "cw_back_online", "primary")}</div>`) : "";
        return `${wait}${D.held.length ? this.section("cw_held_title", this.table(["cc_console", "dp_answer", "of_col_action"], D.held.map((a) => [who(a.conv), cwEsc(a.text), `<span class="acl-acts">${this.btn(`offsend:${a.ref}`, "sd_send_anyway", "link")}${this.btn(`offdrop:${a.ref}`, "gl_delete_record", "link")}</span>`]))) : ""}`;
    }
    more(page) { switch (page) {
        case "cht_ask": return this.askPage();
        case "cht_basket": return this.basketPage();
        case "cht_offline": return this.offlinePage();
        case "cht_branches": return this.branchPage();
        default: return super.more(page);
    } }
    count(key) { const v = (this.f[key] ?? "").trim(); return /^\d{1,6}$/.test(v) ? Number(v) : -1; }
    things(x) { return x.map((i) => `${i.quantity} × ${i.sku}`).join(", "); }
    // ---- 15. ask several shops -----------------------------------------------------------------------------------------------------
    askPage() {
        const S = this.requests, r = S.all.get(this.asked), shops = [this.c.business(), ...CW_SHOPS], top = `${this.top("cht_ask")}<p class="of-sample">${this.c.icon("ui-info")}<span>${cwEsc(this.t("of_sample_note"))}</span></p>`, now = this.c.now();
        if (!r)
            return `${top}${this.section("of_page_cht_ask", `${this.wish.length ? `<p><strong>${cwEsc(this.things(this.wish))}</strong></p>` : ""}<div class="acl-form">${this.field("wish", "of_item", this.t("cw_hint_what"))}${this.field("wishn", "of_quantity", "2", "numeric")}</div><div class="acl-acts">${this.btn("askadd", "ex_add_line")}${this.wish.length ? this.btn("asksend", "cw_send_request", "primary") : ""}</div>`)}`;
        const seat = this.f["seat"] ?? "person", who = `<div class="acl-form">${this.select("seat", "acl_working_as", [["person", `${CW_ASKER} · ${this.t("of_customer")}`], ...shops.map((s) => [s, s])])}</div>`;
        if (seat !== "person") {
            const v = S.shopView(r.id, seat, now), mine = v.mine.length ? `<p>${cwEsc(this.t("sd_col_answers"))}: ${cwEsc(v.mine.map((l) => `${l.quantity} × ${l.sku}, ${this.c.money(l.price)}`).join(" · "))}</p>` : "";
            const form = v.state === "open" ? `<div class="acl-form">${v.items.map((i, n) => this.field(`p${n}`, "of_price", "4.50", "decimal").replace("<span>", `<span>${cwEsc(i.sku)}: `)).join("")}</div><div class="acl-acts">${this.btn("askoffer", "cw_offer", "primary")}</div>` : "";
            return `${top}${who}${this.section("bu_k_order", `<p><strong>${cwEsc(this.things(v.items))}</strong></p><p class="note">${cwEsc(v.state === "chosen" ? this.t("cw_name_shown", { name: CW_ASKER }) : v.state === "ended" ? this.t("cw_not_chosen") : this.t("cw_name_hidden"))}</p>${mine}${form}`)}`;
        }
        const c = S.compare(r.id, CW_ASKER), rows = c.offers.map((o) => [cwEsc(o.shop), cwEsc(this.c.money(o.total)), cwEsc(o.whole ? this.t("co_os_complete") : `${this.t("acl_acq_missing")}: ${this.things(o.missing)}`), r.chosen === o.shop ? cwEsc(this.t("of_agreed")) : r.chosen === null ? this.btn(`askchoose:${shops.indexOf(o.shop)}`, "rd_choose", "link") : ""]);
        return `${top}${who}${this.section("pt_col_offers", `<p><strong>${cwEsc(this.things(r.items))}</strong></p>${rows.length ? this.table(["of_dept_shop", "of_total", "of_col_state", "of_col_action"], rows, [1]) : this.none()}<div class="acl-acts">${this.btn("asknew", "cw_start_again")}</div>`)}`;
    }
    // ---- 11, 17 to 19. one basket, two hands ----------------------------------------------------------------------------------------
    basketPage() {
        const b = this.open_ ? this.baskets.see(this.open_) : null, inB = (s) => b?.lines.find((l) => l.sku === s)?.quantity ?? 0, names = [...this.goods.keys()];
        const rows = [...this.goods].map(([s, g], i) => [cwEsc(s), cwEsc(this.c.money(g.price)), cwEsc(g.stock), cwEsc(inB(s)), `<span class="acl-acts">${this.btn(`more:${i}:customer`, "cw_one_more_c", "link")}${this.btn(`more:${i}:seller`, "cw_one_more_s", "link")}${inB(s) ? this.btn(`less:${i}`, "cw_one_less", "link") : ""}</span>`]);
        const add = `<div class="acl-form">${this.field("good", "of_item", this.t("cw_hint_what"))}${this.field("goodp", "of_price", "4.50", "decimal")}${this.field("goodn", "wh_col_in_stock", "10", "numeric")}</div><div class="acl-acts">${this.btn("item", "ex_add_line", names.length ? "secondary" : "primary")}</div>`;
        const total = b?.lines.length ? `<p><strong>${cwEsc(this.t("of_total"))}: ${cwEsc(this.c.money(b.total))}</strong></p><div class="acl-acts">${this.btn("basket", "cw_agree_basket", "primary")}</div>` : "";
        const done = this.orders.map((o, i) => [cwEsc(this.things(o.lines)), cwEsc(this.c.money(o.total)), `<span class="acl-acts">${this.btn(`again:${i}`, "cw_again", "link")}${this.btn(`care:${i}:return`, "so_return", "link")}${this.btn(`care:${i}:repair`, "fa_mk_repair", "link")}${this.btn(`care:${i}:guarantee`, "cw_guarantee", "link")}${this.btn(`nudge:${i}`, "cw_remind", "link")}</span>`]).reverse();
        return `${this.top("cht_basket")}${this.section("cw_new_item", add)}${rows.length ? this.section("of_page_cht_basket", this.table(["of_item", "of_price", "wh_col_in_stock", "of_quantity", "of_col_action"], rows, [1, 2, 3]) + total) : ""}${done.length ? this.section("cw_orders_title", this.table(["bu_k_order", "of_total", "of_col_action"], done, [1])) : ""}`;
    }
    // ---- 38. answer offline ---------------------------------------------------------------------------------------------------------
    offlinePage() {
        const names = this.chats();
        if (!names.length)
            return `${this.top("cht_offline")}${this.section("cc_conversations", this.none())}<div id="cwDesk">${this.deskHtml()}</div>`;
        const conv = names.some(([id]) => id === this.f["oconv"]) ? this.f["oconv"] : names[0][0];
        const form = `<div class="acl-form">${this.select("oconv", "cc_console", names)}${this.field("otext", "dp_answer", this.t("cw_hint_welcome"))}</div><div class="acl-acts">${this.btn(`offwrite:${conv}`, "acl_save", "primary")}</div>`;
        return `${this.top("cht_offline")}${this.section("cw_write_offline", form)}<div id="cwDesk">${this.deskHtml()}</div>`;
    }
    // ---- 47. branches ---------------------------------------------------------------------------------------------------------------
    branchPage() {
        const B = this.branches, t = B.totals(), hour = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, all = [...B.all.values()];
        const rows = all.map((b, i) => [cwEsc(b.id), cwEsc(b.langs.join(", ")), `${hour(b.cal.open)}–${hour(b.cal.close)}`, cwEsc(t.branch[b.id] ?? 0), this.btn(`comes:${i}`, "cw_comes", "link")]);
        const add = `<div class="acl-form">${this.field("bname", "crl_f_name", this.t("cw_hint_place"))}${this.field("blang", "pl_f_langs", "en, fr")}${this.field("bopen", "cw_f_opens", "08:00", "numeric")}${this.field("bclose", "cw_f_closes", "18:00", "numeric")}</div><div class="acl-acts">${this.btn("branch", "cw_new_branch", "primary")}</div>`;
        const any = all.length ? `<div class="acl-form">${this.field("clang", "crl_f_lang", "fr")}</div><div class="acl-acts">${this.btn("comes", "cw_comes")}</div>` : "";
        return `${this.top("cht_branches")}${this.section("cw_new_branch", add)}${rows.length ? this.section("of_page_cht_branches", this.table(["of_entity_branch", "pl_f_langs", "ca_hint_title", "cc_conversations", "of_col_action"], rows, [3]) + any) : ""}`;
    }
    // ---- actions -------------------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:cw:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":");
        if (!CW_SHOP_ACTS.includes(k))
            return super.act(a);
        const f = this.f, now = this.c.now(), text = (n) => (f[n] ?? "").trim(), no = (why) => { this.said({ ok: false, why }, ""); return true; };
        this.note = null;
        const good = () => [...this.goods.keys()][Number(v)] ?? "", basket = () => (this.open_ ||= this.baskets.open());
        if (k === "askadd") {
            const s = text("wish"), n = this.count("wishn");
            if (!s)
                return no("empty");
            if (n < 1)
                return no("whole");
            const had = this.wish.find((x) => x.sku === s);
            if (had)
                had.quantity += n;
            else
                this.wish.push({ sku: s, quantity: n });
            f["wish"] = "";
            f["wishn"] = "";
        }
        else if (k === "asksend") {
            const r = this.requests.ask(CW_ASKER, this.wish, [this.c.business(), ...CW_SHOPS], this.c.currency(), now);
            if (this.said(r, "of_state_issued")) {
                this.asked = r.id;
                this.wish = [];
                f["seat"] = "person";
            }
        }
        else if (k === "askoffer") {
            const r = this.requests.all.get(this.asked), seat = f["seat"] ?? "";
            if (!r)
                return no("missing");
            const lines = [];
            for (const [n, i] of r.items.entries()) {
                if (!text(`p${n}`))
                    continue;
                const p = this.amount(`p${n}`);
                if (p < 0)
                    return no("number");
                lines.push({ sku: i.sku, price: p, quantity: i.quantity });
            }
            if (!lines.length)
                return no("empty");
            if (this.said(this.requests.offer(r.id, seat, lines, now), "cw_ok_offer"))
                for (const n of r.items.keys())
                    f[`p${n}`] = "";
        }
        else if (k === "askchoose")
            this.said(this.requests.choose(this.asked, CW_ASKER, [this.c.business(), ...CW_SHOPS][Number(v)] ?? ""), "cw_ok_agreed");
        else if (k === "asknew") {
            this.asked = "";
            f["seat"] = "person";
        }
        else if (k === "item") {
            const s = text("good"), p = this.amount("goodp"), n = this.count("goodn");
            if (!s)
                return no("empty");
            if (p < 0)
                return no("number");
            if (n < 0)
                return no("whole");
            this.goods.set(s, { price: p, stock: n });
            f["good"] = "";
            f["goodp"] = "";
            f["goodn"] = "";
            this.said({ ok: true }, "fw_ok_saved");
        }
        else if (k === "more" || k === "less") {
            const r = this.baskets.change(basket(), w === "customer" ? "customer" : "seller", `s-${++this.step}`, { sku: good(), add: k === "more" ? 1 : -1 });
            if (!r.ok)
                return no(r.why);
        }
        else if (k === "basket") {
            const id = basket(), b = this.baskets.see(id), r = this.baskets.agree(id, b.rev);
            if (this.said(r, "cw_ok_basket")) {
                this.cards.card({ record: id, kind: "order", step: "agreed", at: now, version: 1, amount: b.total, currency: this.c.currency() });
                this.orders.push({ id, lines: b.lines.map((l) => ({ sku: l.sku, quantity: l.quantity, price: l.price })), total: b.total });
                this.open_ = "";
            }
        }
        else if (k === "again") {
            const o = this.orders[Number(v)];
            if (!o)
                return no("missing");
            const r = this.cards.again(o.lines, this.shelf);
            this.open_ = this.baskets.open();
            for (const l of r.lines)
                this.baskets.change(this.open_, "customer", `s-${++this.step}`, { sku: l.sku, add: l.quantity });
            this.said({ ok: true }, "cw_ok_again");
        }
        else if (k === "care") {
            const o = this.orders[Number(v)];
            if (!o)
                return no("missing");
            this.said(this.cards.aftercare(o.id, w, `receipt:${o.id}`, now), "cw_ok_care");
        }
        else if (k === "nudge")
            this.said(this.cards.remind(CW_ME, this.orders[Number(v)]?.id ?? "", now + 1440, now), "cw_ok_remind");
        else if (k === "offwrite") {
            const m = text("otext");
            if (!m)
                return no("empty");
            const seen = this.c.inbox().of(v).at(-1)?.id;
            this.desk.write({ ref: `off-${crypto.randomUUID()}`, conv: v, person: CW_ME, text: m, at: now, seen });
            f["otext"] = "";
            this.said({ ok: true }, "cw_ok_waiting");
            void this.saveDesk();
        }
        else if (k === "offsend" || k === "offdrop") {
            if (this.said(this.desk.release(this.c.inbox(), v, k === "offsend", now), k === "offsend" ? "of_state_issued" : "gl_ok_deleted"))
                void this.saveDesk();
        }
        else if (k === "offother")
            this.said(this.c.inbox().write(v, "colleague", "public", this.t("cw_hint_welcome"), now, true), "cw_colleague_did");
        else if (k === "offnear") {
            const n = cqGive(this.desk, this.near);
            this.note = { ok: true, text: this.t("cw_nb_ok", { n }) };
        }
        else if (k === "offback") {
            const r = OfflineDesk.settle(this.c.inbox(), [this.desk], now);
            this.note = { ok: true, text: this.t("cw_ok_settled", { n: r.sent, m: r.held }) };
            void this.saveDesk();
        }
        else if (k === "branch") {
            const n = text("bname"), langs = text("blang").toLowerCase().split(/[\s,]+/).filter((x) => /^[a-z]{2,3}(-[a-z]+)?$/.test(x)), min = (key) => { const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(text(key)), t = m ? Number(m[1]) * 60 + Number(m[2] ?? 0) : -1; return m && Number(m[2] ?? 0) < 60 && t <= 1440 ? t : -1; }, open = min("bopen"), close = min("bclose");
            if (!n || !langs.length)
                return no("empty");
            if (open < 0 || !(close > open))
                return no("hours");
            this.branches.add({ id: n, brand: CW_ME, langs, cal: { id: n, offset: -new Date(now * 60_000).getTimezoneOffset(), days: [1, 2, 3, 4, 5, 6, 7], open, close, holidays: [] }, strict: null, people: 1 });
            f["bname"] = "";
            this.said({ ok: true }, "fw_ok_saved");
        }
        else {
            const from = v ? [...this.branches.all.keys()][Number(v)] : undefined, r = this.branches.branchFor({ ...(from ? { branch: from } : {}), brand: CW_ME, lang: text("clang").toLowerCase() || "en" }, now);
            if (!r)
                return no("missing");
            this.note = { ok: true, text: this.t("cw_ok_branch", { name: r.branch }) };
        }
        return true;
    }
}
