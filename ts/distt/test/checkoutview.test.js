import { test } from "node:test";
import assert from "node:assert/strict";
import { ckParseAmount } from "../src/checkout.js";
import { ckAmountOf, ckDownloadHtml, ckFixHtml, ckLinkHtml, ckProblem } from "../src/checkoutview.js";
const look = { t: (k, v) => (v ? `${k}(${Object.entries(v).map(([a, b]) => `${a}=${b}`).join(",")})` : k), esc: (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), icon: (id) => `<i data-ic="${id}"></i>`, chip: (s) => `[${s}]`,
    money: (m) => `$${(m / 100).toFixed(2)}`, btn: { primary: "primary", secondary: "secondary" }, amountHint: "0" };
const link = (o) => ({ kind: "pay_link", state: "open", shop: "Shop", what: "Order", total: 12000, paid: 0, due: 12000, payReady: true, online: true, amount: null, typed: "", tried: false, comingSoonHtml: "<p>soon</p>", ...o });
test("a typed amount becomes whole minor units, in any of the digit scripts, and never a guess", () => {
    assert.equal(ckParseAmount("12.50", 2), 1250);
    assert.equal(ckParseAmount("12,5", 2), 1250);
    assert.equal(ckParseAmount(" 1 200 ", 2), 120000);
    assert.equal(ckParseAmount("١٢٫٥٠", 2), 1250);
    assert.equal(ckParseAmount("१२", 2), 1200);
    assert.equal(ckParseAmount("๑๒", 0), 12);
    assert.equal(ckParseAmount("1200", 0), 1200);
    assert.equal(ckParseAmount("12.5", 0), null, "a currency with no decimals takes none");
    for (const bad of ["", "abc", "1.234", "1.2.3", "-5", "12.", "1e3"])
        assert.equal(ckParseAmount(bad, 2), null, bad);
});
test("a pay link shows what is due, takes a part, and refuses more than is due with the fix", () => {
    const part = link({ paid: 4500, due: 7500, state: "part_paid" });
    const html = ckLinkHtml(part, look);
    assert.match(html, /ck_paid/);
    assert.match(html, /\$75\.00/);
    assert.match(html, /\[accepted\]/);
    assert.match(html, /data-act="ck:continue"/);
    assert.equal(ckAmountOf(part), 7500, "nothing typed: all that is due");
    assert.equal(ckProblem(link({ paid: 4500, due: 7500, amount: 999900, typed: "9999" })), "more_than_due");
    const told = ckLinkHtml(link({ paid: 4500, due: 7500, amount: 999900, typed: "9999", tried: true }), look);
    assert.match(told, /ck_e_more_than_due/);
    assert.match(told, /ck_e_most\(amount=\$75\.00\)/);
    assert.match(told, /aria-invalid="true"/);
    assert.doesNotMatch(ckLinkHtml(link({ amount: 999900, typed: "9999" }), look), /ck_e_/, "no error before the person tries to go on");
    assert.equal(ckProblem(link({ amount: 0, typed: "abc" })), "bad_amount");
    assert.equal(ckProblem(link({ amount: 2000, typed: "20" })), null);
});
test("a closed link offers nothing to pay, and a waiting country shows Coming soon instead of a pay button", () => {
    for (const state of ["paid", "ended", "stopped"]) {
        const html = ckLinkHtml(link({ state, paid: state === "paid" ? 12000 : 0, due: state === "paid" ? 0 : 12000 }), look);
        assert.match(html, new RegExp(`ck_st_${state}`));
        assert.doesNotMatch(html, /ck:continue/);
    }
    const soon = ckLinkHtml(link({ payReady: false }), look);
    assert.match(soon, /<p>soon<\/p>/);
    assert.doesNotMatch(soon, /ck:continue/);
    assert.match(ckLinkHtml(link({ online: false }), look), /data-act="ck:continue" disabled/);
});
test("basket, collection, donation and digital pages show their own parts", () => {
    assert.match(ckLinkHtml(link({ kind: "basket", total: 1250, due: 1250, items: [{ name: "Rice", qty: "2", amount: 600 }] }), look), /ck-items[\s\S]*Rice[\s\S]*\$6\.00/);
    const group = link({ kind: "collect", total: 10000, paid: 3333, due: 6667, share: { mine: 3334, minePaid: false, members: 3, membersPaid: 1 } });
    assert.equal(ckAmountOf(group), 3334);
    assert.match(ckLinkHtml(group, look), /ck_members_paid\(paid=1,all=3\)/);
    assert.match(ckLinkHtml({ ...group, share: { ...group.share, minePaid: true } }, look), /ck_st_paid/);
    const gift = link({ kind: "donation", total: null, due: null, paid: 135000, suggested: [500, 1000], goal: 500000, receipt: true, receiptKind: "payment_receipt" });
    const g = ckLinkHtml(gift, look);
    assert.match(g, /ck:pick:500/);
    assert.match(g, /ck_receipt_note/);
    assert.match(g, /ck_goal/);
    assert.equal(ckProblem(gift), "bad_amount", "a donor must choose an amount");
    assert.equal(ckProblem({ ...gift, amount: 1000 }), null);
    assert.doesNotMatch(ckLinkHtml({ ...gift, receiptKind: "donor_receipt" }, look), /ck_receipt_note/);
    assert.match(ckLinkHtml(link({ kind: "digital", total: 1200, due: 1200 }), look), /ck_files_after/);
});
test("Fix my payment gives the plain reason and offers Try again only where it can help", () => {
    const open = ckFixHtml({ state: "open", reason: "insufficient_funds", shop: "Shop", amount: 800, triesLeft: 2, online: true }, look);
    assert.match(open, /ck_r_insufficient_funds/);
    assert.match(open, /ck_a_add_money_or_other_way/);
    assert.match(open, /data-act="ck:retry"/);
    assert.match(open, /ck_tries_left\(n=2\)/);
    const code = ckFixHtml({ state: "open", reason: "ERR_51_XYZ", shop: "Shop", amount: 800, triesLeft: 2, online: true }, look);
    assert.match(code, /ck_r_unknown/);
    assert.doesNotMatch(code, /ERR_51/);
    const safe = ckFixHtml({ state: "no_more_tries", reason: "stopped_for_safety", shop: "Shop", amount: 800, triesLeft: 2, online: true }, look);
    assert.match(safe, /ck_a_contact_provider/);
    assert.doesNotMatch(safe, /ck:retry/);
    for (const [state, word] of [["ended", "ck_fix_ended"], ["used", "ck_fix_used"], ["no_more_tries", "ck_fix_no_more"]]) {
        const html = ckFixHtml({ state, reason: "declined", shop: "Shop", amount: 800, triesLeft: 0, online: true }, look);
        assert.match(html, new RegExp(word));
        assert.doesNotMatch(html, /ck:retry/);
    }
    assert.match(ckFixHtml({ state: "open", reason: "network", shop: "Shop", amount: 800, triesLeft: 1, online: false }, look), /data-act="ck:retry" disabled/);
});
test("the download page counts what is left and closes by itself", () => {
    const open = ckDownloadHtml({ state: "open", shop: "Shop", files: 2, left: 4, online: true }, look);
    assert.match(open, /ck:open:0/);
    assert.match(open, /ck:open:1/);
    assert.match(open, /ck_dl_left\(n=4\)/);
    assert.match(ckDownloadHtml({ state: "used_up", shop: "Shop", files: 2, left: 0, online: true }, look), /ck_dl_used/);
    assert.match(ckDownloadHtml({ state: "ended", shop: "Shop", files: 2, left: 3, online: true }, look), /ck_dl_ended/);
    assert.doesNotMatch(ckDownloadHtml({ state: "ended", shop: "Shop", files: 2, left: 3, online: true }, look), /ck:open/);
});
