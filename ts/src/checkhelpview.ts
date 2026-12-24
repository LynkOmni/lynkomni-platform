/** LynkCheck's help on the support page (build section 6), drawn only here from ts/src/checkhelp.ts: is this you?, your checks with That
 *  is wrong, and someone is using my identity. Words: the page's pack, prefix sck_. Acts are sck:<what>:<id>; the box is sck:why. */
import type { ChCaller, LiveCheckHelp } from "./checkhelp.js";
import type { SupLook } from "./supportview.js";
import { noticeHtml } from "./errorbox.js";

/** Where a person locks everything (the account site). A link, never loaded by this page. */
const CKH_SECURITY = "https://account.lynkomni.com/security";
export interface SckState { account: string; now: number; online: boolean; wrong: string; why: string; missing: boolean }
export const newSckState = (account: string, now: number): SckState => ({ account, now, online: true, wrong: "", why: "", missing: false });
const sckBtn = (L: SupLook, act: string, label: string, cls = "", off = ""): string => `<button type="button"${cls ? ` class="${cls}"` : ""} data-act="${L.esc(act)}"${off ? ` disabled data-why="${L.esc(off)}"` : ""}>${L.esc(label)}</button>`;
const sckP = (L: SupLook, text: string): string => `<p>${L.esc(text)}</p>`;
const SCK_KIND: Readonly<Record<string, string>> = { "account.identity": "sck_identity", "account.phone_owner": "sck_phone_owner" };
const SCK_RESULT: Readonly<Record<string, string>> = { passed: "sck_passed", not_passed: "sck_not_passed", please_check: "sck_looking", waiting: "sck_waiting" };

/** The newest question from a helper: the numbers and a real No, then what came of it. Never the number itself. */
export function callerHtml(K: LiveCheckHelp, L: SupLook, st: SckState): string {
  K.end(st.now);
  const x: ChCaller | undefined = K.callers.filter((k) => k.account === st.account).at(-1); if (!x || x.native === "ended") return "";
  const who = L.first(x.helper);
  if (x.native === "match") return K.mayChange(x.helper, x.case, "add_note", st.now).ok ? noticeHtml(L.t, { level: "success", text: L.t("sck_ok", { who, when: L.when(K.until(x)) }) }) : "";
  if (x.native === "wrong_number") return noticeHtml(L.t, { level: "info", text: L.t("sck_wrong") });
  if (x.native === "not_me") return noticeHtml(L.t, { level: "info", text: L.t("sck_not_me") });
  const off = st.online ? "" : L.t("sup_offline");
  return `<section class="sup-card sup-tint" role="status"><h2>${L.esc(L.t("sck_caller", { who }))}</h2>${sckP(L, L.t("sck_pick", { who }))}
    <div class="sup-btns">${x.choices.map((n) => sckBtn(L, `sck:number:${x.id}:${n}`, new Intl.NumberFormat(L.lang).format(n), "", off)).join("")}</div>
    <div class="sup-btns">${sckBtn(L, `sck:notme:${x.id}`, L.t("sck_none"), "", off)}</div>${sckP(L, L.t("sup_never"))}</section>`;
}
/** Your checks, and someone is using my identity. */
export function checkHelpHtml(K: LiveCheckHelp, L: SupLook, st: SckState): string {
  const off = st.online ? "" : L.t("sup_offline"), rows = K.mine(st.account).map((r) => {
    const d = r.dispute, open = st.wrong === r.id;
    const after = !d ? (r.result === "not_passed" ? open ? `<label class="sup-field" for="sckWhy"><span>${L.esc(L.t("sck_why"))}</span><textarea id="sckWhy" rows="2" data-in="sck:why" data-draft="check:wrong" placeholder="${L.esc(L.t("sck_hint"))}">${L.esc(st.why)}</textarea></label>
        ${st.missing ? noticeHtml(L.t, { level: "error", text: L.t("sck_need"), fix: { label: L.t("sck_why"), focus: "sckWhy" } }) : ""}<div class="sup-btns">${sckBtn(L, `sck:send:${r.id}`, L.t("sup_start"), "sup-primary", off)}</div>` : `<div class="sup-btns">${sckBtn(L, `sck:wrong:${r.id}`, L.t("sck_btn"))}</div>` : "")
      : d.closed === null ? `${sckP(L, L.t("sck_by", { when: L.when(d.due) }))}${K.byPartner(r.kind) ? sckP(L, L.t("sck_partner")) : ""}`
      : `${sckP(L, L.t(d.outcome === "changed" ? "sck_changed" : "sck_stays"))}${sckP(L, L.t("sup_ask_why", { why: d.reason }))}`;
    return `<li class="sup-row sck-row"><p><strong>${L.esc(L.t(SCK_KIND[r.kind]!))}</strong></p><p>${L.esc(L.t(SCK_RESULT[r.result]!))}</p>${after}</li>`; }).join("");
  const req = K.frozen(st.account), promise = req ? K.promiseOf(req) : null;
  const stolen = !req ? `<div class="sup-btns">${sckBtn(L, "sck:stolen", L.t("sck_stolen"), "", off)}</div>`
    : `<section class="sup-card sup-tint" role="status"><h3>${L.esc(L.t("sck_stolen"))}</h3>${sckP(L, L.t("sck_frozen"))}${promise === null ? "" : sckP(L, L.t("sup_fast", { when: L.when(promise) }))}${sckP(L, L.t("sck_also"))}
      <div class="sup-btns"><a class="sck-go" href="${CKH_SECURITY}" data-act="sck:lock">${L.esc(L.t("sck_lock"))}</a>${sckBtn(L, "sck:allow", L.t("sck_unfreeze"), "", off)}</div></section>`;
  return `<section class="sup-sec"><h2>${L.esc(L.t("sck_yours"))}</h2>${rows ? `<ul class="sup-list">${rows}</ul>` : ""}${stolen}</section>`;
}
/** The page's acts. The host opens the step-up card for "allow" and the account page for "lock". */
export function checkHelpAct(K: LiveCheckHelp, st: SckState, who: Omit<Parameters<LiveCheckHelp["stolen"]>[0], "at" | "text">, text: string, act: string): boolean {
  const [area, what = "", id = "", n = ""] = act.split(":"); if (area !== "sck") return false;
  if (what === "wrong") { Object.assign(st, { wrong: id, why: "", missing: false }); return true; }
  if (!st.online) return false;
  if (what === "number") return K.answerCaller(st.account, id, Number(n), st.now).ok;
  if (what === "notme") return K.answerCaller(st.account, id, null, st.now).ok;
  if (what === "send") { const r = K.dispute(st.account, id, st.why, st.now); st.missing = r.why === "reason"; if (r.ok) st.wrong = ""; return true; }
  if (what === "stolen") return K.stolen({ ...who, text, at: st.now }).ok;
  return false;
}
