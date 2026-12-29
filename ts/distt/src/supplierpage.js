import { SOURCING } from "./sourcing.generated.js";
const suEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A quantity in whole thousandths, as a number of units. */
const suQty = (q) => { const w = Math.trunc(q / 1000), f = q % 1000; return f ? `${w}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : String(w); };
/** Basis points as a percent. */
const suPct = (bp) => `${Math.trunc(bp / 100)}${bp % 100 ? `.${String(bp % 100).padStart(2, "0").replace(/0+$/, "")}` : ""}%`;
/** May a portal role do this right (the register's roles)? For drawing buttons; the engine checks again. */
export function suMay(role, right) { return (SOURCING.portal.roles[role] ?? []).includes(right); }
export function suSupplierHtml(v, L, f = {}) {
    const t = L.t, p = L.prefix;
    if (!v)
        return `<div class="of-empty"><p>${suEsc(t("su_no_buyers"))}</p><p class="note">${suEsc(t("su_no_buyers_how"))}</p></div>`;
    const m = (n) => suEsc(L.money(n, v.currency));
    const btn = (act, word, cls = "secondary") => `<button class="${cls}" data-act="${suEsc(p + act)}">${suEsc(t(word))}</button>`;
    const field = (id, key, label, eg, mode = "text") => `<label class="of-field" for="${id}"><span>${suEsc(t(label))}</span><input id="${id}" data-in="${suEsc(p)}f:${suEsc(key)}" inputmode="${mode}" autocomplete="off" value="${suEsc(f[key] ?? "")}" placeholder="${suEsc(t("su_eg", { x: eg }))}"></label>`;
    const select = (id, key, label, opts) => `<label class="of-field" for="${id}"><span>${suEsc(t(label))}</span><select id="${id}" data-in="${suEsc(p)}f:${suEsc(key)}">${opts.map(([a, b]) => `<option value="${suEsc(a)}"${(f[key] ?? opts[0]?.[0]) === a ? " selected" : ""}>${suEsc(b)}</option>`).join("")}</select></label>`;
    const table = (head, rows, num = []) => {
        const h = head.map((x) => t(x));
        return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${suEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${suEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    };
    const section = (title, body, rule) => `<section class="of-form"><h2>${suEsc(t(title))}</h2>${rule ? `<p class="note">${suEsc(t(rule))}</p>` : ""}${body}</section>`;
    const none = `<p class="note">${suEsc(t("su_none"))}</p>`;
    const docs = suMay(L.role, "documents"), canBid = suMay(L.role, "bid"), canConfirm = suMay(L.role, "confirm"), canPeople = suMay(L.role, "people");
    // Registration and what it still needs.
    const waitingCheck = (k) => v.submissions.some((s) => s.kind === "evidence" && s.check === k && s.state === "waiting");
    const checkRows = SOURCING.registration.checks.map((k) => {
        const done = v.checks.find((c) => c.check === k), need = SOURCING.registration.required.includes(k);
        const state = done ? t("su_check_done", { day: done.day }) : waitingCheck(k) ? t("su_check_waiting") : k === "screening" ? t("su_check_screening") : need ? t("su_check_needed") : t("su_check_optional");
        return [suEsc(t(`su_chk_${k}`)), `<strong>${suEsc(state)}</strong>`];
    });
    const sendable = SOURCING.registration.checks.filter((k) => k !== "screening").map((k) => [k, t(`su_chk_${k}`)]);
    const evForm = docs ? `<details${f["check"] || f["ref"] ? " open" : ""}><summary>${suEsc(t("su_send_evidence"))}</summary><div class="acl-form">${select("suCheck", "check", "su_f_check", sendable)}${field("suRef", "ref", "su_f_ref", "LODOC-1001-0001-1004")}</div><div class="acl-acts">${btn("evidence", "su_send", "primary")}</div></details>` : "";
    const head = `<div class="gl-tiles"><div class="gl-tile"><span class="note">${suEsc(t("su_standing"))}</span><strong>${suEsc(t(`su_st_${v.standing}`))}</strong></div>${v.validUntil ? `<div class="gl-tile"><span class="note">${suEsc(t("su_valid_until"))}</span><strong>${suEsc(v.validUntil)}</strong></div>` : ""}</div>`;
    // Certificates.
    const certRows = v.certs.map((c) => [suEsc(t(`su_cert_${c.kind}`)), `<span dir="ltr">${suEsc(c.number)}</span>`, suEsc(c.expires), `<strong>${suEsc(t(`su_cs_${c.state}`))}</strong>`]);
    const kinds = SOURCING.certificates.kinds.map((k) => [k, t(`su_cert_${k}`)]);
    const certForm = docs ? `<details${f["ckind"] || f["cnum"] || f["cexp"] || f["cref"] ? " open" : ""}><summary>${suEsc(t("su_send_cert"))}</summary><div class="acl-form">${select("suCKind", "ckind", "su_f_cert_kind", kinds)}${field("suCNum", "cnum", "su_f_cert_number", "ISO-9001-2041")}${field("suCExp", "cexp", "su_f_cert_expires", "2027-12-31", "numeric")}${field("suCRef", "cref", "su_f_ref", "LODOC-1001-0001-2002")}</div><p class="note">${suEsc(t("su_renew_how"))}</p><div class="acl-acts">${btn("cert", "su_send", "primary")}</div></details>` : "";
    // Sent for checking.
    const subRows = v.submissions.map((s) => [suEsc(s.day), suEsc(s.kind === "evidence" ? t(`su_chk_${s.check}`) : `${t(`su_cert_${s.cert.kind}`)} ${s.cert.number}`), `<strong>${suEsc(t(`su_ss_${s.state}`))}</strong>${s.answer ? `<br><span class="note">${suEsc(s.answer)}</span>` : ""}`]);
    // Invitations with sealed bids.
    const inv = v.invitations.map((e) => {
        const open = e.outcome === "open" && canBid;
        const lines = e.lines.map((l, i) => [`<span dir="ltr">${suEsc(l.sku)}</span>`, suEsc(`${suQty(l.qty)} ${l.unit}`),
            open ? `<input id="suBid${suEsc(e.id)}_${i}" aria-label="${suEsc(t("su_f_price_for", { sku: l.sku }))}" data-in="${suEsc(p)}f:bid:${suEsc(e.id)}:${i}" inputmode="decimal" autocomplete="off" value="${suEsc(f[`bid:${e.id}:${i}`] ?? "")}" placeholder="${suEsc(t("su_eg", { x: "14.00" }))}">` : e.mine ? (e.mine.prices[i] !== undefined ? m(e.mine.prices[i]) : suEsc(t("su_sealed"))) : suEsc(t("su_no_bid"))]);
        const crit = [`${t("su_price")} ${suPct(e.priceWeight)}`, ...e.criteria.map((c) => `${c.key} ${suPct(c.weight)}`)].join(" · ");
        const mine = e.mine ? `<p class="note">${suEsc(t("su_your_bid", { v: e.mine.version, day: e.mine.at }))} <span dir="ltr">${suEsc(e.mine.fingerprint)}</span></p>` : "";
        const note = open ? field(`suBidNote${e.id}`, `bidnote:${e.id}`, "su_f_bid_note", t("su_hint_bid_note")) : "";
        return `<div class="of-form"><h3>${suEsc(e.title)} <span class="note" dir="ltr">${suEsc(e.id)}</span></h3><p class="note">${suEsc(t("su_closes", { day: e.closes }))} · ${suEsc(crit)} · <strong>${suEsc(t(`su_oc_${e.outcome}`))}</strong></p>${table(["su_col_item", "su_col_qty", "su_col_price"], lines)}${mine}${note}${open ? `<div class="acl-acts">${btn(`bid:${e.id}`, e.mine ? "su_replace_bid" : "su_send_bid", "primary")}</div>` : ""}</div>`;
    }).join("");
    // Agreements and release orders.
    const agRows = v.agreements.map((a) => [`<span dir="ltr">${suEsc(a.id)}</span>`, suEsc(t(`su_ag_${a.kind}`)), suEsc(t("su_period", { from: a.from, to: a.to })), suEsc(a.lines.map((l) => `${l.sku} ${L.money(l.price, v.currency)}/${l.unit}`).join(", ")), a.cap === null ? suEsc(t("su_no_cap")) : `${m(a.used)} / ${m(a.cap)}`]);
    const relRows = v.releases.map((r) => {
        const got = r.received.reduce((s, g) => s + g.good + g.bad, 0), ordered = r.lines.reduce((s, l) => s + l.qty, 0);
        const conf = r.confirmed ? `${t("su_ship_by", { day: r.confirmed.shipBy })}${r.confirmed.late ? ` · ${t("su_late")}` : ""}` : t("su_not_confirmed");
        const act = canConfirm && got < ordered ? `<span class="acl-acts"><input id="suShip${suEsc(r.id)}" aria-label="${suEsc(t("su_f_ship_by"))}" data-in="${suEsc(p)}f:ship:${suEsc(r.id)}" inputmode="numeric" autocomplete="off" value="${suEsc(f[`ship:${r.id}`] ?? "")}" placeholder="${suEsc(t("su_eg", { x: r.due }))}">${btn(`confirm:${r.id}`, "su_confirm")}</span>` : "";
        return [`<span dir="ltr">${suEsc(r.id)}</span>`, suEsc(r.day), suEsc(r.due), m(r.value), suEsc(t("su_received_of", { got: suQty(got), all: suQty(ordered) })), `<strong>${suEsc(conf)}</strong>${act}`];
    });
    // Scorecard.
    const sc = v.scorecard ? `<div class="gl-tiles">${["on_time", "quality", "response", "overall"].map((k) => `<div class="gl-tile"><span class="note">${suEsc(t(`su_sc_${k}`))}</span><strong>${suEsc(suPct(v.scorecard[k]))}</strong></div>`).join("")}</div><p class="note">${suEsc(t("su_sc_deliveries", { n: v.scorecard.deliveries }))}</p>` : none;
    // People.
    const roles = Object.keys(SOURCING.portal.roles).map((r) => [r, t(`su_role_${r}`)]);
    const ppl = v.people.map((x) => [suEsc(x.account), suEsc(t(`su_role_${x.role}`)), suEsc(t(`su_ps_${x.state}`))]);
    const invite = canPeople ? `<div class="acl-form">${field("suAcct", "acct", "su_f_account", "oskar@fabrikam.example")}${select("suRole", "role", "su_f_role", roles)}</div><div class="acl-acts">${btn("invite", "su_invite")}</div>` : "";
    return `<div class="of-col"><h2>${suEsc(v.name)}</h2>${head}
    ${section("su_registration", table(["su_col_check", "su_col_state"], checkRows) + evForm, "su_registration_rule")}
    ${section("su_certificates", (certRows.length ? table(["su_col_kind", "su_col_number", "su_col_expires", "su_col_state"], certRows) : none) + certForm, "su_certificates_rule")}
    ${v.submissions.length ? section("su_sent", table(["su_col_day", "su_col_what", "su_col_state"], subRows)) : ""}
    ${section("su_invitations", inv || none, "su_invitations_rule")}
    ${v.agreements.length ? section("su_agreements", table(["su_col_no", "su_col_kind", "su_col_period", "su_col_prices", "su_col_used"], agRows)) : ""}
    ${section("su_releases", relRows.length ? table(["su_col_no", "su_col_day", "su_col_due", "su_col_value", "su_col_received", "su_col_confirmed"], relRows, [3]) : none, "su_releases_rule")}
    ${section("su_scorecard", sc, "su_scorecard_rule")}
    ${section("su_people", (ppl.length ? table(["su_col_account", "su_col_role", "su_col_state"], ppl) : none) + invite)}</div>`;
}
