/** LynkStock's supplier portal as a supplier sees it (enterprise step 7, Johnny's STK-01B; catalog/sourcing.v1.json portal): its own
 *  registration and what it still needs, its certificates (expiring and expired shown), what it sent for checking with the business's
 *  answer, the sourcing events it was invited to with a sealed bid per line (replaced until the closing day; only its own copy and
 *  outcome), its purchase agreements, its release orders with a ship day to confirm, its scorecard and its people. Drawn only here,
 *  from a SuView (frozen copies the portal engine ts/src/supportal.ts reads for this supplier alone), in the person's own account
 *  (account.lynkomni.com/buyers) and in LynkStock's preview "As your supplier sees it". It holds no records and works nothing out.
 *  Words live in web/portal (prefix su_); acts are `${prefix}...`. */
import type { SuRole, SuSubmission, SuView } from "./supportal.js";
import { SOURCING } from "./sourcing.generated.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface SuLook { t: Tf; money: (minor: number, currency: string) => string; icon: (id: string) => string; prefix: string; role: SuRole }
const suEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A quantity in whole thousandths, as a number of units. */
const suQty = (q: number): string => { const w = Math.trunc(q / 1000), f = q % 1000; return f ? `${w}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : String(w); };
/** Basis points as a percent. */
const suPct = (bp: number): string => `${Math.trunc(bp / 100)}${bp % 100 ? `.${String(bp % 100).padStart(2, "0").replace(/0+$/, "")}` : ""}%`;

/** A sent item in words: a check, a certificate or a change of the supplier's own details (always shortened). */
export function suSentWhat(t: Tf, s: SuSubmission): string {
  return s.detail ? `${t(`su_det_${s.detail.field}`)}: ${s.detail.to}` : s.kind === "evidence" ? t(`su_chk_${s.check}`) : `${t(`su_cert_${s.cert!.kind}`)} ${s.cert!.number}`;
}

/** May a portal role do this right (the register's roles)? For drawing buttons; the engine checks again. */
export function suMay(role: SuRole, right: string): boolean { return ((SOURCING.portal.roles as Record<string, readonly string[]>)[role] ?? []).includes(right); }

/** The boxes that must be filled in before anything is sent (READY TO SEND). An account is an IBAN or an account number, so the engine says that one. */
const SU_MUST = new Set(["dholder", "dref", "dval", "ref", "cnum", "cexp", "cref", "acct"]);

export function suSupplierHtml(v: SuView | null, L: SuLook, f: Record<string, string> = {}): string {
  const t = L.t, p = L.prefix;
  if (!v) return `<div class="of-empty"><p>${suEsc(t("su_no_buyers"))}</p><p class="note">${suEsc(t("su_no_buyers_how"))}</p></div>`;
  const m = (n: number): string => suEsc(L.money(n, v.currency));
  const btn = (act: string, word: string, cls = "secondary"): string => `<button class="${cls}"${/^(detail|evidence|cert|invite)$/.test(act) ? " data-send" : ""} data-act="${suEsc(p + act)}">${suEsc(t(word))}</button>`;
  const field = (id: string, key: string, label: string, eg: string, mode = "text"): string =>
    `<label class="of-field" for="${id}"><span>${suEsc(t(label))}</span><input id="${id}"${SU_MUST.has(key) ? " data-must" : ""} data-in="${suEsc(p)}f:${suEsc(key)}" inputmode="${mode}" autocomplete="off" value="${suEsc(f[key] ?? "")}" placeholder="${suEsc(t("su_eg", { x: eg }))}"></label>`;
  const select = (id: string, key: string, label: string, opts: readonly [string, string][]): string =>
    `<label class="of-field" for="${id}"><span>${suEsc(t(label))}</span><select id="${id}" data-in="${suEsc(p)}f:${suEsc(key)}">${opts.map(([a, b]) => `<option value="${suEsc(a)}"${(f[key] ?? opts[0]?.[0]) === a ? " selected" : ""}>${suEsc(b)}</option>`).join("")}</select></label>`;
  const table = (head: string[], rows: string[][], num: number[] = []): string => {
    const h = head.map((x) => t(x));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${suEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${suEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  };
  const section = (title: string, body: string, rule?: string): string => `<section class="of-form"><h2>${suEsc(t(title))}</h2>${rule ? `<p class="note">${suEsc(t(rule))}</p>` : ""}${body}</section>`;
  const none = `<p class="note">${suEsc(t("su_none"))}</p>`;
  const docs = suMay(L.role, "documents"), canBid = suMay(L.role, "bid"), canConfirm = suMay(L.role, "confirm"), canPeople = suMay(L.role, "people");

  // Registration and what it still needs.
  const waitingCheck = (k: string): boolean => v.submissions.some((s) => s.kind === "evidence" && s.check === k && s.state === "waiting");
  const checkRows = (SOURCING.registration.checks as readonly string[]).map((k) => {
    const done = v.checks.find((c) => c.check === k), need = (SOURCING.registration.required as readonly string[]).includes(k);
    const state = done ? t("su_check_done", { day: done.day }) : waitingCheck(k) ? t("su_check_waiting") : k === "screening" ? t("su_check_screening") : need ? t("su_check_needed") : t("su_check_optional");
    return [suEsc(t(`su_chk_${k}`)), `<strong>${suEsc(state)}</strong>`];
  });
  const sendable = (SOURCING.registration.checks as readonly string[]).filter((k) => k !== "screening").map((k) => [k, t(`su_chk_${k}`)] as [string, string]);
  const evForm = docs ? `<details${f["check"] || f["ref"] ? " open" : ""}><summary>${suEsc(t("su_send_evidence"))}</summary><div data-form><div class="acl-form">${select("suCheck", "check", "su_f_check", sendable)}${field("suRef", "ref", "su_f_ref", "LODOC-1001-0001-1004")}</div><div class="acl-acts">${btn("evidence", "su_send", "primary")}</div></div></details>` : "";
  const head = `<div class="gl-tiles"><div class="gl-tile"><span class="note">${suEsc(t("su_standing"))}</span><strong>${suEsc(t(`su_st_${v.standing}`))}</strong></div>${v.validUntil ? `<div class="gl-tile"><span class="note">${suEsc(t("su_valid_until"))}</span><strong>${suEsc(v.validUntil)}</strong></div>` : ""}</div>`;

  // Certificates.
  const certRows = v.certs.map((c) => [suEsc(t(`su_cert_${c.kind}`)), `<span dir="ltr">${suEsc(c.number)}</span>`, suEsc(c.expires), `<strong>${suEsc(t(`su_cs_${c.state}`))}</strong>`]);
  const kinds = (SOURCING.certificates.kinds as readonly string[]).map((k) => [k, t(`su_cert_${k}`)] as [string, string]);
  const certForm = docs ? `<details${f["ckind"] || f["cnum"] || f["cexp"] || f["cref"] ? " open" : ""}><summary>${suEsc(t("su_send_cert"))}</summary><div data-form><div class="acl-form">${select("suCKind", "ckind", "su_f_cert_kind", kinds)}${field("suCNum", "cnum", "su_f_cert_number", "ISO-9001-2041")}${field("suCExp", "cexp", "su_f_cert_expires", "2027-12-31", "numeric")}${field("suCRef", "cref", "su_f_ref", "LODOC-1001-0001-2002")}</div><p class="note">${suEsc(t("su_renew_how"))}</p><div class="acl-acts">${btn("cert", "su_send", "primary")}</div></div></details>` : "";

  // The company's own details: shown shortened, changed only by its supplier admin after the step-up card, and used only once the business accepts.
  const fields = SOURCING.portal.details as readonly ("bank" | "legal_name" | "tax_id")[], df = (f["dfield"] || "bank") as (typeof fields)[number], sent = v.submissions.some((s) => s.state === "waiting" && s.detail?.field === df);
  const detRows = fields.map((k) => [suEsc(t(`su_det_${k}`)), `<bdi>${suEsc(v.details?.[k] || t("su_no_bank"))}</bdi>`]);
  const detNew = df === "bank" ? `${field("suDHold", "dholder", "su_f_holder", "Lakeside Packaging Ltd")}${field("suDIban", "diban", "su_f_iban", "GB33 BUKB 2020 1555 5555 55")}${field("suDAcc", "dacc", "su_f_account_no", "31926819")}${field("suDCode", "dcode", "su_f_bank_code", "601613")}${field("suDRef", "dref", "su_f_ref", "LODOC-2001-0001-2000")}`
    : field("suDVal", "dval", `su_det_${df}`, df === "tax_id" ? "GB1000071" : "Lakeside Packaging Ltd");
  const detForm = suMay(L.role, "register") ? `<div data-form><div class="acl-form">${select("suDField", "dfield", "su_f_field", fields.map((k) => [k, t(`su_det_${k}`)]))}${sent ? "" : detNew}</div>${sent ? `<p class="note">${suEsc(t("su_check_waiting"))}</p>` : `<div class="acl-acts">${btn("detail", "su_send", "primary")}</div>`}</div>` : "";

  // Sent for checking.
  const subRows = v.submissions.map((s) => [suEsc(s.day), `<bdi>${suEsc(suSentWhat(t, s))}</bdi>`, `<strong>${suEsc(t(`su_ss_${s.state}`))}</strong>${s.answer ? `<br><span class="note">${suEsc(s.answer)}</span>` : ""}`]);

  // Invitations with sealed bids.
  const inv = v.invitations.map((e) => {
    const open = e.outcome === "open" && canBid;
    const lines = e.lines.map((l, i) => [`<span dir="ltr">${suEsc(l.sku)}</span>`, suEsc(`${suQty(l.qty)} ${l.unit}`),
      open ? `<input id="suBid${suEsc(e.id)}_${i}" aria-label="${suEsc(t("su_f_price_for", { sku: l.sku }))}" data-in="${suEsc(p)}f:bid:${suEsc(e.id)}:${i}" inputmode="decimal" autocomplete="off" value="${suEsc(f[`bid:${e.id}:${i}`] ?? "")}" placeholder="${suEsc(t("su_eg", { x: "14.00" }))}">` : e.mine ? (e.mine.prices[i] !== undefined ? m(e.mine.prices[i]!) : suEsc(t("su_sealed"))) : suEsc(t("su_no_bid"))]);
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
  const sc = v.scorecard ? `<div class="gl-tiles">${(["on_time", "quality", "response", "overall"] as const).map((k) => `<div class="gl-tile"><span class="note">${suEsc(t(`su_sc_${k}`))}</span><strong>${suEsc(suPct(v.scorecard![k]))}</strong></div>`).join("")}</div><p class="note">${suEsc(t("su_sc_deliveries", { n: v.scorecard.deliveries }))}</p>` : none;

  // People.
  const roles = (Object.keys(SOURCING.portal.roles) as SuRole[]).map((r) => [r, t(`su_role_${r}`)] as [string, string]);
  const ppl = v.people.map((x) => [suEsc(x.account), suEsc(t(`su_role_${x.role}`)), suEsc(t(`su_ps_${x.state}`))]);
  const invite = canPeople ? `<div data-form><div class="acl-form">${field("suAcct", "acct", "su_f_account", "oskar@fabrikam.example")}${select("suRole", "role", "su_f_role", roles)}</div><div class="acl-acts">${btn("invite", "su_invite")}</div></div>` : "";

  return `<div class="of-col"><h2>${suEsc(v.name)}</h2>${head}
    ${section("su_registration", table(["su_col_check", "su_col_state"], checkRows) + evForm, "su_registration_rule")}
    ${v.details ? section("su_det_title", table(["su_col_what", "su_col_state"], detRows) + detForm, "su_det_rule") : ""}
    ${section("su_certificates", (certRows.length ? table(["su_col_kind", "su_col_number", "su_col_expires", "su_col_state"], certRows) : none) + certForm, "su_certificates_rule")}
    ${v.submissions.length ? section("su_sent", table(["su_col_day", "su_col_what", "su_col_state"], subRows)) : ""}
    ${section("su_invitations", inv || none, "su_invitations_rule")}
    ${v.agreements.length ? section("su_agreements", table(["su_col_no", "su_col_kind", "su_col_period", "su_col_prices", "su_col_used"], agRows)) : ""}
    ${section("su_releases", relRows.length ? table(["su_col_no", "su_col_day", "su_col_due", "su_col_value", "su_col_received", "su_col_confirmed"], relRows, [3]) : none, "su_releases_rule")}
    ${section("su_scorecard", sc, "su_scorecard_rule")}
    ${section("su_people", (ppl.length ? table(["su_col_account", "su_col_role", "su_col_state"], ppl) : none) + invite)}</div>`;
}
