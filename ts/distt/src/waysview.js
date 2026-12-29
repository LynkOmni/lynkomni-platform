/** Sign-up, sign-in, Can't sign in? and the security page on screen (section 4C points 3 and 5). Every screen that signs a person
 *  up, signs them in, takes them back in or shows their security is drawn only here, from the rules of ts/src/waysin.ts. Words
 *  live in web/waysin (prefix wy_). No DOM here: functions return HTML strings, the host binds data-act="wy:..." and
 *  data-in="wy:...", and waysAct / waysInput change the state. The host passes its own phone, email and code fields (the shared
 *  field parts) and its button classes. Sample values are labelled Sample; codes are made on the device only for the sample.
 *  Rules kept on screen: sign-up is online only and keeps what was typed; email and phone are both needed, each with its own code;
 *  the legal name is kept apart from the display name; codes and the recovery code are shown once; sign-in offers the person's own
 *  ways, strongest first, and an extra check for a new or unusual sign-in; the hub offers only the ways the person has, with their
 *  waits; never questions, a text, email or call alone, or support finishing it; one Cancel on every old device.
 *  PASSWORD UPDATE (owner 2026-12-02, master blueprint section 107): sign-up asks for a password after the phone code (the passkey
 *  is offered, never required); sign-in offers the password among the person's ways and then 2FA when it is on; the password box
 *  has Show, the strength meter and every problem with its fix while typing, never an example value; crucial actions ask again
 *  with the step-up card (stepUpHtml): password, passkey and 2FA always shown, any one is enough. */
import { copyFieldHtml, copyIconHtml } from "./copyfield.js";
import { WAYS_IN } from "./waysin.generated.js";
import { signUpNext, signUpSteps, outsideName, emailNeedsCode, providerName, OUTSIDE_IDS, ageCheck, ageBlocked, legalNameProblem, displayNameProblem, displayNameStart, displayNameTidy, signInWays, extraChecks, recoveryWays, backupCodesLeftNote, checkup, contactsProblem, antiPhishingProblem, sessionHours, restrictedAfterRecovery, ownerCheckMethod, ownerCheckOutcome, passwordCheck, passwordLength, passwordWait, stepUpOptions, twoFactorOffAllowed } from "./waysin.js";
import { eyeFieldHtml } from "./eye.js";
import { noticeHtml } from "./errorbox.js";
import { asciiDigits } from "./codefield.js";
import { check, handleFieldHtml, HANDLE_HINT } from "./usernames.js";
/** Sample recovery contacts: a person shows by their name as they wrote it (capitals kept) with their username under it.
 *  Usernames are always lowercase (the username rule); names are free text and keep their capitals. */
const WY_PEOPLE = { "ama.k": "Ama Kwarteng", "jean.h": "Jean Habimana", "nadia.r": "Nadia Rahman", "kofi.m": "Kofi Mensah", "lina.s": "Lina Sato" };
/** Sample accounts on the provider's page (labelled Sample): a verified and an unverified email, a Microsoft account (its email
 *  always gets LynkOmni's code) and an Apple private relay address. Nothing here is a real person. */
const WY_OUT_SAMPLES = {
    google: [{ given: "Grace", family: "Uwase", email: "grace.sample@example.com", verified: true }, { given: "Jean-Claude", family: "Habimana", email: "jean.sample@example.com", verified: false }],
    microsoft: [{ given: "Ama", family: "Kwarteng", email: "ama.sample@example.com", verified: true }],
    apple: [{ given: "Nadia", family: "Rahman", email: "x7k2q9@privaterelay.example", verified: true }],
};
const wyEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const WY_ALPHABET = WAYS_IN.backup_codes.alphabet;
/** The sample account's password (labelled Sample where it shows): until the person sets their own in sign-up, a change or a
 *  reset on this page. A real password is never shown, kept on the page or sent anywhere but the sign-in itself. */
export const WY_SAMPLE_PASSWORD = "river stones under moonlight";
/** A fresh state for the sample person (Grace): the ways she has and her security settings. */
export function waysStart(now, random) {
    const code = () => { let c = ""; for (let i = 0; i < WAYS_IN.backup_codes.length; i++)
        c += WY_ALPHABET[random(WY_ALPHABET.length)]; return `${c.slice(0, 5)}-${c.slice(5)}`; };
    const codes = Array.from({ length: WAYS_IN.backup_codes.count }, code);
    return {
        now, online: true, has: ["password", "passkey", "other_device", "email_code", "text_code", "backup_code", "recovery_code", "email_and_phone", "id_check"], strongest: false, minAge: 18,
        su: { start: null, done: [], birth: { d: "", m: "", y: "" }, ageOk: false, ageWrong: false, ageConfirm: false, ageRefusedAt: null, ageClearedAt: null, ageId: "none", legal: "", tried: false, display: null, latin: "", dtried: false, username: "", codes, recovery: `${code()}-${code()}`, device: 0, network: 0 },
        si: { via: null, who: "", step: "who", unusual: [], remember: true, qr: false, numbers: 10 + random(90) },
        rc: { problem: null, way: null, started: null, readyAt: null, cancelled: false, done: null, locked: false, blocked: false },
        sec: { left: WAYS_IN.backup_codes.count, shown: null, auth: "off", authKey: "", keys: 0, contacts: [], word: "", wordSaved: false, lock: [], old: ["Old tablet"], activity: [], appLock: false, privacy: false, basic: false, reach: true },
        po: { consent: false, method: ownerCheckMethod(true), state: "none", until: null },
        out: { provider: null, from: null, cancelled: null, email: "", emailOk: false }, linked: ["google"], linkAsk: null,
        pw: { known: WY_SAMPLE_PASSWORD, su1: "", su2: "", suTried: false, si: "", siTries: 0, siLast: 0, siChange: false, meets: true, ch: null, done: false, rc1: "", rc2: "", rcTried: false, rcSet: false },
        step: null,
    };
}
const wyBtn = (look, kind, act, label, extra = "") => `<button type="button" class="${look.btn[kind]}" data-act="wy:${wyEsc(act)}"${extra}>${wyEsc(label)}</button>`;
const wyNever = (look) => `<div class="wy-never"><p class="wy-sub">${wyEsc(look.t("wy_never_title"))}</p><ul>${WAYS_IN.recovery.never.map((n) => `<li>${wyEsc(look.t(`wy_never_${n}`))}</li>`).join("")}</ul></div>`;
/** Sign-up, sign-in and getting back in sit in one balanced column in the middle of the screen (owner, 2 December 2026): full
 *  width on a phone, a centred card with its own surface wherever the screen is wider (a container query on the wrapper, so it
 *  follows the space the host gives it, never the browser window). */
const wyAuth = (html) => `<div class="wy-auth-wrap">${html.replace(/^<section class="wy"/, '<section class="wy wy-auth"')}</div>`;
// ---- Continue with Google, Microsoft and Apple (OUTSIDE SIGN-IN UPDATE 101) --------------------------------------------------
/** "or", then the three buttons in the owner's order. Each shows the provider's name as text until its mark comes through the
 *  Partner Hub with its brand licence; nothing from the provider loads before the tap. */
function outsideButtonsHtml(look, area) {
    if (!look.outside)
        return "";
    return `<p class="wy-or"><span>${wyEsc(look.t("wy_or"))}</span></p><div class="wy-outside">${OUTSIDE_IDS.map((id) => `<button type="button" class="${look.btn.secondary} wy-out-btn" data-act="wy:${area}:out:${id}" data-provider="${id}"><span data-names="off">${wyEsc(look.t("wy_continue_with", { name: outsideName(id) }))}</span></button>`).join("")}</div>
    <p class="wy-note">${wyEsc(look.t("wy_outside_note"))}</p>`;
}
/** The provider's own page, played here with labelled sample accounts: LynkOmni only receives the name and the email. It is
 *  drawn in LynkOmni's own look, never a copy of the provider's page, and it never asks for anything. */
function providerSheetHtml(look, st) {
    const t = look.t, id = st.out.provider ?? "", name = outsideName(id);
    return `<section class="wy" data-wy="provider" data-names="off"><h1>${wyEsc(t("wy_at_provider", { name }))}</h1><span class="wy-sample">${wyEsc(t("wy_sample"))}</span>
    <p class="wy-note">${wyEsc(t("wy_at_provider_note", { name }))}</p>
    <ul class="wy-rows">${(WY_OUT_SAMPLES[id] ?? []).map((a, i) => `<li><span class="wy-main"><span class="wy-nm">${wyEsc(`${a.given} ${a.family}`)}</span><span class="wy-sub" dir="ltr">${wyEsc(a.email)}</span></span>${wyBtn(look, "secondary", `out:pick:${i}`, t("wy_choose"))}</li>`).join("")}</ul>
    ${wyBtn(look, "secondary", "out:cancel", t("wy_cancel"))}</section>`;
}
// ---- passwords (PASSWORD UPDATE, owner 2026-12-02, master blueprint section 107) --------------------------------------------
/** The person's own details a password should not hold (flagged, never refused): username, names. */
const wyPersonal = (st) => [st.su.username, st.su.legal, st.su.display ?? "", st.si.who].filter((x) => x.trim());
/** The ways that count as 2FA on this sample account. */
const wyTwoFactor = (st) => st.sec.auth === "on" || st.sec.keys > 0;
/** A password box: its label, the LynkOmni eye inside it at its end (ts/src/eye.ts), no example value ever (a sensitive field), paste
 *  and password managers welcome. */
function passwordBoxHtml(look, id, label, value, input, auto) {
    const t = look.t;
    return `<div class="wy-field wy-pw"><label for="${id}">${wyEsc(label)}</label>${eyeFieldHtml(t, { id, cls: "text", words: { show: t("wy_pw_show"), hide: t("wy_pw_hide") }, attrs: `data-in="wy:${input}" autocomplete="${auto}" maxlength="${WAYS_IN.password.max * 2}" value="${wyEsc(value)}" aria-describedby="${id}-msg"` })}</div>`;
}
/** Directly under the first box, drawn again in place while the person types (waysTyped): the strength, how many characters there
 *  are of those needed, and every problem with its exact fix. */
function passwordLiveHtml(look, r, field, tried, pw) {
    const t = look.t, levels = WAYS_IN.password.meter, lv = levels.indexOf(r.meter), n = passwordLength(pw), typed = !!pw;
    const word = typed ? t(`wy_pw_lv_${r.meter}`) : "";
    const meter = `<div class="wy-meter" data-level="${typed ? r.meter : "none"}"><span class="wy-meterbar"${typed ? ` role="img" aria-label="${wyEsc(t("wy_pw_meter", { level: word }))}"` : ' aria-hidden="true"'}>${levels.map((_, i) => `<i class="${typed && i <= lv ? "on" : ""}"></i>`).join("")}</span>`
        + `<span class="wy-count">${wyEsc(n < r.min ? t("wy_pw_count", { n: look.num(n), min: look.num(r.min) }) : t("wy_pw_length", { n: look.num(n) }))}</span><strong class="wy-level">${wyEsc(word)}</strong></div>`;
    const shown = r.problems.filter((p) => p !== "mismatch" && (tried || (typed && p !== "too_short"))), more = r.min - n;
    // one message carries the box's id (the box points at it); any further problem is listed under it, never a second id
    const probs = shown.map((p, i) => noticeHtml(t, { level: "error", text: t(`wy_pw_${p}`, { min: look.num(r.min), max: look.num(r.max) }), ...(i === 0 ? { field } : {}), how: p === "too_short" ? (more === 1 ? t("wy_pw_add_one") : t("wy_pw_add", { n: look.num(more) })) : t("fd_type_again") })).join("");
    const flags = typed ? r.flags.map((f) => noticeHtml(t, { level: "warning", text: t(`wy_pw_${f}`) })).join("") : "";
    return meter + probs + flags;
}
/** Under the second box: whether both are the same, said while the person types. */
function passwordSameHtml(look, r, field, tried, first, second) {
    const t = look.t, a = first.normalize("NFC"), b = second.normalize("NFC");
    if (b && a === b)
        return `<p class="wy-same" data-same="yes"><span aria-hidden="true">✓</span> ${wyEsc(t("wy_pw_match"))}</p>`;
    if (b && a.startsWith(b) && !tried)
        return `<p class="wy-same">${wyEsc(t("wy_pw_typing"))}</p>`;
    if (tried && r.problems.includes("mismatch"))
        return noticeHtml(t, { level: "error", text: t("wy_pw_mismatch"), field, how: t("fd_type_again") });
    return b ? `<p class="wy-same" data-same="no">${wyEsc(t("wy_pw_differ"))}</p>` : "";
}
/** A new password with its second box: sign-up, a change and a reset all use this one form. */
/** The look of the last drawn password form, kept so the meter is drawn again in place while typing (no redraw, the box keeps its focus). */
let liveLook = null;
function newPasswordHtml(look, st, kind, label) {
    liveLook = look;
    const t = look.t, v = kind === "su" ? [st.pw.su1, st.pw.su2, st.pw.suTried] : kind === "ch" ? [st.pw.ch?.p1 ?? "", st.pw.ch?.p2 ?? "", st.pw.ch?.tried ?? false] : [st.pw.rc1, st.pw.rc2, st.pw.rcTried];
    const r = passwordCheck(v[0], v[1], wyPersonal(st), kind !== "su" && wyTwoFactor(st));
    const id = `wyPw${kind}`;
    return passwordBoxHtml(look, id, label, v[0], `pw:${kind}1`, "new-password")
        + `<div class="wy-pwlive" id="${id}-live">${passwordLiveHtml(look, r, id, v[2], v[0])}</div>`
        + passwordBoxHtml(look, `${id}2`, t("wy_pw_confirm_label"), v[1], `pw:${kind}2`, "new-password")
        + `<div class="wy-pwlive" id="${id}2-live" aria-live="polite">${passwordSameHtml(look, r, `${id}2`, v[2], v[0], v[1])}</div>`
        + `<p class="wy-note">${wyEsc(t("wy_pw_rule", { min: look.num(r.min) }))}</p><p class="wy-note">${wyEsc(t("wy_pw_never"))}</p>`;
}
// ---- step-up: crucial actions ask again, even when signed in (owner, 2 December 2026) ---------------------------------------
/** The ways the sample account has for a step-up. */
const wyStepHas = (st) => [...st.has, ...(st.sec.auth === "on" ? ["authenticator"] : []), ...(st.sec.keys > 0 ? ["security_key"] : [])];
const SU_ICON = { password: "ui-lock", passkey: "ui-user", two_factor: "ui-phone" };
/** The step-up card: the action named, then password, passkey and 2FA, always all three in that order; any one is enough. An
 *  option not set up yet still shows, with how to add it. Wrong tries wait like the password; the card never says which part was wrong. */
export function stepUpHtml(look, st) {
    const t = look.t, s = st.step;
    if (!s)
        return "";
    const opts = stepUpOptions(wyStepHas(st));
    const wait = Math.max(0, s.last + passwordWait(s.tries) - st.now);
    const chosen = opts.find((o) => o.option === s.option) ?? null;
    let field = "";
    if (s.ok)
        field = noticeHtml(t, { level: "success", text: t("wy_su_ok") });
    else if (chosen && !chosen.ready)
        field = `${noticeHtml(t, { level: "info", text: t("wy_su_not_ready"), how: t("wy_su_set_up") })}${wyBtn(look, "secondary", `su2:setup:${chosen.option}`, t("wy_su_set_up"))}`;
    else if (chosen?.option === "password")
        field = `${passwordBoxHtml(look, "wyStepPw", t("wy_pw_label"), s.typed, "su2:typed", "current-password")}${wyBtn(look, "primary", "su2:go", t("wy_su_confirm"), wait || !s.typed ? " disabled" : " data-wait")}`;
    else if (chosen?.option === "passkey")
        field = wyBtn(look, "primary", "su2:go", t("wy_su_use_passkey"), wait ? " disabled" : " data-wait");
    else if (chosen?.option === "two_factor") {
        field = (chosen.via.includes("authenticator") ? `${look.codeField("wyStepCode", t("wy_su_code_label"))}${wyBtn(look, "primary", "su2:go", t("wy_su_confirm"), wait ? " disabled" : " data-wait")}` : "")
            + (chosen.via.includes("security_key") ? wyBtn(look, chosen.via.includes("authenticator") ? "secondary" : "primary", "su2:key", t("wy_su_use_key"), wait ? " disabled" : " data-wait") : "");
    }
    const wrong = s.wrong && !s.ok ? noticeHtml(t, wait ? { level: "warning", text: t("wy_pw_wait", { n: look.num(Math.ceil(wait / 60)) }), how: t("fd_wait_retry") } : { level: "error", text: t("wy_su_wrong"), how: t("fd_type_again") }) : "";
    return `<section class="wy-card wy-step" data-wy-part="stepup" role="group" aria-labelledby="wyStepT"><h2 id="wyStepT">${wyEsc(t("wy_su_title"))}</h2>
    <p class="wy-note">${wyEsc(t("wy_su_note", { action: t(`wy_su_act_${s.action}`) }))}</p>
    <div class="wy-suopts" role="radiogroup" aria-labelledby="wyStepT">${opts.map((o) => `<button type="button" class="${look.btn.secondary} wy-suopt" role="radio" aria-checked="${s.option === o.option}" data-act="wy:su2:opt:${o.option}"${s.ok ? " disabled" : ""}>${look.icon(SU_ICON[o.option] ?? "ui-lock")}<span class="wy-main"><span class="wy-nm">${wyEsc(t(`wy_su_opt_${o.option}`))}</span>${o.ready ? "" : `<span class="wy-sub">${wyEsc(t("wy_su_not_set"))}</span>`}</span></button>`).join("")}</div>
    ${wrong}${field}${s.ok ? "" : wyBtn(look, "secondary", "su2:cancel", t("wy_cancel"))}</section>`;
}
/** Opens the step-up card for a crucial action; once it passes, `then` runs (a wy: act). A host that shows it in its own sheet
 *  passes "sheet", so the page underneath never draws a second copy. */
export function stepUpOpen(st, action, then, where = "inline") {
    st.step = { action, then, where, option: null, typed: "", wrong: false, tries: 0, last: 0, ok: false };
}
// ---- sign-up -------------------------------------------------------------------------------------------------------------
/** The sign-up screen: one step at a time in the fixed order, online only, with the step bar. */
/** The order a reader writes a date in (presentation only: the same three numbers are checked everywhere). */
function dateOrder(lang) {
    try {
        const parts = new Intl.DateTimeFormat(lang, { day: "numeric", month: "numeric", year: "numeric" }).formatToParts(new Date(2000, 10, 22));
        const o = parts.map((p) => (p.type === "day" ? "d" : p.type === "month" ? "m" : p.type === "year" ? "y" : null)).filter((x) => x !== null);
        if (o.length === 3)
            return o;
    }
    catch { /* the default order below */ }
    return ["d", "m", "y"];
}
const birthFilled = (b) => !!b.d && !!b.m && b.y.length === 4;
/** The date as the reader writes it, for the one-time "Is this right?" (presentation only; never kept). */
function birthWords(b, lang) {
    try {
        return new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Number(b.y), Number(b.m) - 1, Number(b.d))));
    }
    catch {
        return `${b.d}/${b.m}/${b.y}`;
    }
}
/** The neutral age gate (owner 2026-11-26): a birth date typed without saying the age needed and confirmed once; the device works
 *  out adult or not and forgets the date. The answer is locked: it is never retyped. Under age is final on this device until the
 *  licensed partner's ID check clears it (the person pays its fee, shown first). The age needed is never on this screen. */
function ageStepHtml(look, st, next) {
    const t = look.t;
    if (ageBlocked(st.su.ageRefusedAt, st.su.ageClearedAt)) {
        return noticeHtml(t, { level: "info", text: t("wy_age_blocked") })
            + (st.su.ageId === "sent" ? noticeHtml(t, { level: "info", text: t("wy_age_id_sent") })
                : `<p class="wy-note">${wyEsc(t("wy_age_id_note"))}</p>${wyBtn(look, "secondary", "su:age:id", t("wy_age_id"), " data-wait")}`);
    }
    if (st.su.ageOk)
        return `${noticeHtml(t, { level: "success", text: t("wy_age_checked") })}${next()}`;
    const b = st.su.birth;
    if (st.su.ageConfirm) {
        return `<p class="wy-sub">${wyEsc(t("wy_birth_confirm", { date: birthWords(b, look.lang) }))}</p><p class="wy-note">${wyEsc(t("wy_birth_once"))}</p>`
            + `<div class="wy-btns">${wyBtn(look, "primary", "su:age:yes", t("wy_birth_yes"))}${wyBtn(look, "secondary", "su:age:change", t("wy_birth_change"))}</div>`;
    }
    const max = { d: 2, m: 2, y: 4 }, ac = { d: "bday-day", m: "bday-month", y: "bday-year" };
    const word = { d: "wy_birth_day", m: "wy_birth_month", y: "wy_birth_year" };
    const boxes = dateOrder(look.lang).map((k) => `<label class="wy-date-part"><span>${wyEsc(t(word[k]))}</span><input id="wyBirth${k}" data-in="wy:birth_${k}" inputmode="numeric" autocomplete="${ac[k]}" maxlength="${max[k]}" data-count="off" data-sensitive value="${wyEsc(b[k])}" aria-describedby="wyBirth-msg"></label>`).join("");
    return `<fieldset class="wy-date"><legend>${wyEsc(t("wy_birth_label"))}</legend><div class="wy-date-row" dir="ltr">${boxes}</div></fieldset>`
        + (st.su.ageWrong ? noticeHtml(t, { level: "error", text: t("wy_birth_invalid"), field: `wyBirth${dateOrder(look.lang)[0]}`, how: t("fd_type_again") }) : "")
        + `<p class="wy-note">${wyEsc(t("wy_birth_note"))}</p>${next(birthFilled(b))}`;
}
const wyAge = (st) => {
    const b = st.su.birth, day = new Date(st.now * 1000);
    return ageCheck(Number(b.y), Number(b.m), Number(b.d), [day.getFullYear(), day.getMonth() + 1, day.getDate()], st.minAge);
};
export const signUpHtml = (look, st) => wyAuth(signUpHtmlBody(look, st));
function signUpHtmlBody(look, st) {
    const t = look.t;
    if (st.out.provider && st.out.from === "su")
        return providerSheetHtml(look, st);
    if (st.su.start === null && !st.online) {
        return `<section class="wy" data-wy="signup"><h1>${wyEsc(t("wy_signup_title"))}</h1>${noticeHtml(t, { level: "warning", text: t("wy_offline_signup"), how: t("fd_go_online") })}</section>`;
    }
    if (st.su.start === null) {
        // OUTSIDE SIGN-IN UPDATE 101: the main ways first (email, phone), then "or" and the three outside sign-ins
        return `<section class="wy" data-wy="signup"><h1>${wyEsc(t("wy_signup_title"))}</h1><p class="wy-note">${wyEsc(t("wy_start_note"))}</p>
      ${st.out.cancelled ? noticeHtml(t, { level: "info", text: t("wy_out_cancelled", { name: outsideName(st.out.cancelled) }), how: t("wy_choose_way") }) : ""}
      <div class="wy-via">${["email", "phone"].map((v) => `<button type="button" class="${look.btn.secondary} wy-via-btn" data-act="wy:su:start:${v}">${look.icon(VIA_ICON[v])}<span>${wyEsc(t(`wy_start_${v}`))}</span></button>`).join("")}</div>
      ${outsideButtonsHtml(look, "su")}${wyBtn(look, "secondary", "go:signin", t("wy_back"))}</section>`;
    }
    const steps = signUpSteps(st.su.start), step = signUpNext(st.su.done, st.su.start);
    const idx = step === null ? steps.length : steps.indexOf(step);
    const bar = `<ol class="wy-bar" aria-label="${wyEsc(t("wy_step_of", { n: look.num(Math.min(idx + 1, steps.length)), total: look.num(steps.length) }))}">${steps.map((_, i) => `<li class="${i <= idx ? "on" : ""}"></li>`).join("")}</ol>`;
    if (!st.online && step !== null) {
        return `<section class="wy" data-wy="signup"><h1>${wyEsc(t("wy_signup_title"))}</h1>${bar}${noticeHtml(t, { level: "warning", text: t("wy_offline_signup"), how: t("fd_go_online") })}</section>`;
    }
    if (st.su.device >= WAYS_IN.sign_up.abuse.per_device_hour || st.su.network >= WAYS_IN.sign_up.abuse.per_network_hour) {
        return `<section class="wy" data-wy="signup"><h1>${wyEsc(t("wy_signup_title"))}</h1>${noticeHtml(t, { level: "warning", text: t("wy_too_many"), how: t("fd_wait_retry") })}</section>`;
    }
    let body = "";
    const next = (enabled = true, extra = "") => wyBtn(look, "primary", `su:next:${step}`, t("wy_next"), (enabled ? "" : " disabled") + extra);
    switch (step) {
        case "country":
            body = `<p class="wy-note">${wyEsc(t("wy_country_note"))}</p>${next()}`;
            break;
        case "username": {
            const u = check(st.su.username);
            body = `${handleFieldHtml({ id: "wyUser", kind: "user", value: st.su.username, label: t("wy_step_username"), attrs: `data-in="wy:username" autocomplete="username" aria-describedby="wyUser-msg"` })}`
                + (st.su.username && !u.ok ? noticeHtml(t, { level: "error", text: t(`username_${u.reason}`), field: "wyUser", how: t("fd_type_again") }) : "")
                + `<p class="wy-note">${wyEsc(t("username_rule", { example: HANDLE_HINT.user }))}</p>${next()}`;
            break;
        }
        case "age":
            body = ageStepHtml(look, st, next);
            break;
        case "legal_name": {
            const why = st.su.tried ? legalNameProblem(st.su.legal) : null;
            body = `<div class="wy-field"><label for="wyLegal">${wyEsc(t("wy_legal_label"))}</label><input class="text" id="wyLegal" data-in="wy:legal" autocomplete="name" value="${wyEsc(st.su.legal)}" placeholder="${wyEsc(t("hint_name"))}" aria-describedby="wyLegal-msg"></div>`
                + (why ? noticeHtml(t, { level: "error", text: t(`wy_legal_${why}`), field: "wyLegal", how: t("fd_type_again") }) : "")
                + `<p class="wy-note">${wyEsc(t("wy_legal_note"))}</p>${next()}`;
            break;
        }
        case "display_name": {
            // REAL NAME UPDATE 103: the name everyone else sees, always with the @username; the box starts with the given name
            const name = st.su.display ?? displayNameStart(st.su.legal);
            const why = st.su.dtried ? displayNameProblem(name) : null;
            const latinWhy = st.su.dtried && st.su.latin.trim() ? displayNameProblem(st.su.latin) : null;
            const shown = displayNameTidy(name);
            const notLatin = /[^\p{Script=Latin}\p{N}\p{P}\p{Zs}]/u.test(shown);
            body = `<div class="wy-field"><label for="wyDisplay">${wyEsc(t("wy_display_label"))}</label><input class="text" id="wyDisplay" data-in="wy:display" autocomplete="nickname" maxlength="60" value="${wyEsc(name)}" placeholder="${wyEsc(t("hint_name"))}" aria-describedby="wyDisplay-msg"></div>`
                + (why ? noticeHtml(t, { level: "error", text: t(`wy_display_${why}`), field: "wyDisplay", how: t("fd_type_again") }) : "")
                + (notLatin || st.su.latin ? `<div class="wy-field"><label for="wyLatin">${wyEsc(t("wy_display_latin_label"))}</label><input class="text" id="wyLatin" data-in="wy:latin" maxlength="60" value="${wyEsc(st.su.latin)}" placeholder="${wyEsc(t("hint_name"))}" aria-describedby="wyLatin-msg"></div>`
                    + (latinWhy ? noticeHtml(t, { level: "error", text: t(`wy_display_${latinWhy}`), field: "wyLatin", how: t("fd_type_again") }) : "")
                    + `<p class="wy-note">${wyEsc(t("wy_display_latin_note"))}</p>` : "")
                + (shown ? `<p class="wy-preview" data-names="off"><span>${wyEsc(t("wy_display_preview"))}</span> <b dir="auto">${wyEsc(shown)}</b> <span class="wy-handle" dir="ltr">@${wyEsc(st.su.username || HANDLE_HINT.user)}</span></p>` : "")
                + `<p class="wy-note">${wyEsc(t("wy_display_note"))}</p>${next()}`;
            break;
        }
        case "check_details": {
            // the name the provider sent, set out in LynkOmni's format, and the email: confirmed or corrected before going on
            const why = st.su.tried ? legalNameProblem(st.su.legal) : null;
            const name = st.su.display ?? displayNameStart(st.su.legal);
            const dwhy = st.su.dtried ? displayNameProblem(name) : null;
            const pname = outsideName(st.su.start ?? "");
            body = `<p class="wy-note" data-names="off">${wyEsc(t("wy_check_details_note", { name: pname }))}</p>
        <div class="wy-field"><label for="wyLegal">${wyEsc(t("wy_legal_label"))}</label><input class="text" id="wyLegal" data-in="wy:legal" autocomplete="name" value="${wyEsc(st.su.legal)}" placeholder="${wyEsc(t("hint_name"))}" aria-describedby="wyLegal-msg"></div>`
                + (why ? noticeHtml(t, { level: "error", text: t(`wy_legal_${why}`), field: "wyLegal", how: t("fd_type_again") }) : "")
                + `<p class="wy-note">${wyEsc(t("wy_legal_note"))}</p>
        <div class="wy-field"><label for="wyDisplay">${wyEsc(t("wy_display_label"))}</label><input class="text" id="wyDisplay" data-in="wy:display" autocomplete="nickname" maxlength="60" value="${wyEsc(name)}" placeholder="${wyEsc(t("hint_name"))}" aria-describedby="wyDisplay-msg"></div>`
                + (dwhy ? noticeHtml(t, { level: "error", text: t(`wy_display_${dwhy}`), field: "wyDisplay", how: t("fd_type_again") }) : "")
                + `<div class="wy-field"><span class="wy-sub">${wyEsc(t("wy_step_email"))}</span><p class="wy-nm" dir="ltr">${wyEsc(st.out.email)}</p></div>
        ${noticeHtml(t, { level: "info", text: st.out.emailOk ? t("wy_email_proved", { name: pname }) : t("wy_email_code_next") })}${next()}`;
            break;
        }
        case "email":
            body = `${look.emailField("wyEmail", t("wy_step_email"))}<p class="wy-note">${wyEsc(t("wy_email_note"))}</p>${next(true, ' data-needs-email="wyEmail" data-wait')}`;
            break;
        case "email_code":
            body = `${look.codeField("wyEmailCode", t("wy_step_email_code"))}<p class="wy-note">${wyEsc(t("wy_code_note"))}</p>${next(true, " data-wait")}`;
            break;
        case "phone":
            body = `${look.phoneField("wyPhone", t("wy_step_phone"))}<p class="wy-note">${wyEsc(t("wy_phone_note"))}</p>${next(true, ' data-needs-phone="wyPhone" data-wait')}`;
            break;
        case "phone_code":
            body = `${look.codeField("wyPhoneCode", t("wy_step_phone_code"))}<p class="wy-note">${wyEsc(t("wy_code_note"))}</p>${next(true, " data-wait")}`;
            break;
        case "password": {
            const r = passwordCheck(st.pw.su1, st.pw.su2, wyPersonal(st));
            body = `${newPasswordHtml(look, st, "su", t("wy_pw_label"))}${next(true, r.ok ? "" : ` data-why="${wyEsc(t("wy_pw_rule", { min: look.num(r.min) }))}"`)}`;
            break;
        }
        case "passkey":
            body = `<p class="wy-note">${wyEsc(t("wy_passkey_note"))}</p><p class="wy-note">${wyEsc(t("wy_passkey_optional"))}</p>
      <div class="wy-btns">${wyBtn(look, "primary", "su:next:passkey", t("wy_add_passkey"))}${wyBtn(look, "secondary", "su:skip:passkey", t("wy_not_now"))}</div>`;
            break;
        case "recovery":
            body = `${noticeHtml(t, { level: "warning", text: t("wy_recovery_note") })}
      <div class="wy-codes"><p class="wy-sub">${wyEsc(t("wy_recovery_code"))} <span class="wy-sample">${wyEsc(t("wy_sample"))}</span></p>${copyFieldHtml(t, { name: t("wy_recovery_code"), value: st.su.recovery })}
      <div class="lo-copyhead"><p class="wy-sub">${wyEsc(t("wy_backup_codes"))}</p>${copyIconHtml(t, { name: t("wy_backup_codes"), value: st.su.codes.join("\n") })}</div><ol class="wy-list" dir="ltr">${st.su.codes.map((c) => `<li>${wyEsc(c)}</li>`).join("")}</ol></div>
      <div class="wy-btns">${wyBtn(look, "secondary", "su:keep:download", t("wy_download"))}${wyBtn(look, "secondary", "su:keep:print", t("wy_print"))}</div>
      ${wyBtn(look, "primary", "su:next:recovery", t("wy_kept_them"))}`;
            break;
        default: body = `${noticeHtml(t, { level: "success", text: t("wy_signup_done") })}`;
    }
    const title = step === null ? "" : `<h2>${wyEsc(t(`wy_step_${step}`))}</h2>`;
    const back = step === null || step === "recovery" ? "" : wyBtn(look, "secondary", idx > 0 ? "su:back" : "su:start:none", t("wy_back"));
    return `<section class="wy" data-wy="signup"><h1>${wyEsc(t("wy_signup_title"))}</h1><p class="wy-sub">${wyEsc(t("wy_step_of", { n: look.num(Math.min(idx + 1, steps.length)), total: look.num(steps.length) }))}</p>${bar}${title}${body}${back}</section>`;
}
// ---- sign-in -------------------------------------------------------------------------------------------------------------
/** The sign-in screen: one box for username, email or phone, then the person's ways (strongest first), then an extra check
 *  when the sign-in is new or unusual. Codes by email or text come last; Can't sign in? opens the hub. */
/** The ways to say who you are, in the owner's order (owner 2026-11-26): email, username, phone. Each opens its own field with
 *  its own example; nothing is guessed from what is typed. */
export const SIGN_IN_VIA = ["email", "username", "phone"];
const VIA_ICON = { email: "ui-mail", username: "ui-at", phone: "ui-phone" };
/** Who you are: first the three choices, then only the chosen field, with Use another way. Shared by sign-in and I lost my phone. */
function whoHtml(look, st, id, next) {
    const t = look.t, via = st.si.via;
    if (!via) {
        return `<div class="wy-via">${SIGN_IN_VIA.map((v) => `<button type="button" class="${look.btn.secondary} wy-via-btn" data-act="wy:si:via:${v}">${look.icon(VIA_ICON[v])}<span>${wyEsc(t(`wy_via_${v}`))}</span></button>`).join("")}</div>`;
    }
    const field = via === "email" ? look.emailField(`${id}Email`, t("wy_step_email"))
        : via === "phone" ? look.phoneField(`${id}Phone`, t("wy_step_phone"))
            : handleFieldHtml({ id, kind: "user", value: st.si.who, label: t("wy_step_username"), attrs: `data-in="wy:who" autocomplete="username webauthn" data-count="off"` });
    const need = via === "email" ? ` data-needs-email="${id}Email"` : via === "phone" ? ` data-needs-phone="${id}Phone"` : st.si.who.trim() ? "" : " disabled";
    return `${field}${next ? wyBtn(look, "primary", next.act, next.label, need) : ""}${wyBtn(look, "secondary", "si:via:none", t("wy_other_way"))}`;
}
export const signInHtml = (look, st) => wyAuth(signInHtmlBody(look, st));
function signInHtmlBody(look, st) {
    const t = look.t, si = st.si;
    if (st.out.provider && st.out.from === "si")
        return providerSheetHtml(look, st);
    const links = `<div class="wy-links"><span class="wy-sub">${wyEsc(t("wy_no_account"))}</span>${wyBtn(look, "secondary", "go:signup", t("wy_create"))}${wyBtn(look, "secondary", "go:recover", t("wy_cant_sign_in"))}</div>`;
    let body = "";
    if (si.step === "who") {
        const missing = st.out.cancelled && st.out.from === "si-none";
        body = (st.out.cancelled ? noticeHtml(t, { level: "info", text: t(missing ? "wy_out_not_linked" : "wy_out_cancelled", { name: outsideName(st.out.cancelled) }), how: t(missing ? "wy_out_not_linked_how" : "wy_choose_way") })
            + (missing ? wyBtn(look, "primary", `si:outnew:${st.out.cancelled}`, t("wy_create")) : "") : "")
            + whoHtml(look, st, "wyWho", { act: "si:who", label: t("wy_next") }) + (si.via ? "" : outsideButtonsHtml(look, "si"));
    }
    else if (si.step === "ways") {
        const ways = signInWays(st.has.concat(["qr_code"]), st.strongest);
        body = `<div class="wy-ways">${ways.map((w, i) => wyBtn(look, i === 0 ? "primary" : "secondary", `si:way:${w}`, t(`wy_way_${w}`))).join("")}</div>
      ${si.qr ? `<div class="wy-qr"><div class="wy-qrbox" role="img" aria-label="${wyEsc(t("wy_way_qr_code"))}">${look.icon("ui-qr")}</div><p class="wy-note">${wyEsc(t("wy_qr_note"))}</p></div>` : ""}
      <label class="wy-check"><input type="checkbox" data-in="wy:remember"${si.remember ? " checked" : ""}><span>${wyEsc(t("wy_remember"))}</span></label>
      <p class="wy-note">${wyEsc(t("wy_remember_note"))}</p>`;
    }
    else if (si.step === "password") {
        const wait = Math.max(0, st.pw.siLast + passwordWait(st.pw.siTries) - st.now);
        body = `${passwordBoxHtml(look, "wySiPw", t("wy_pw_label"), st.pw.si, "pw:si", "current-password")}`
            + (wait ? noticeHtml(t, { level: "warning", text: t("wy_pw_wait", { n: look.num(Math.ceil(wait / 60)) }), how: t("fd_wait_retry") })
                : st.pw.siTries ? noticeHtml(t, { level: "error", text: t("wy_pw_wrong"), field: "wySiPw", how: t("fd_type_again") }) : "")
            + wyBtn(look, "primary", "si:pw", t("wy_next"), wait || !st.pw.si ? " disabled" : " data-wait") + wyBtn(look, "secondary", "si:back", t("wy_other_way"));
    }
    else if (si.step === "extra") {
        const extra = extraChecks(st.has.concat(st.sec.auth === "on" ? ["authenticator"] : []));
        body = `<h2>${wyEsc(t("wy_extra_title"))}</h2><p class="wy-note">${wyEsc(t("wy_extra_note"))}</p>
      ${si.unusual.length ? `<ul class="wy-list">${si.unusual.map((u) => `<li>${wyEsc(t(`wy_unusual_${u}`))}</li>`).join("")}</ul>` : ""}
      ${look.codeField("wyExtraCode", t(`wy_way_${extra[0] ?? "backup_code"}`))}${wyBtn(look, "primary", "si:extra", t("wy_next"), " data-wait")}`;
    }
    else {
        body = (st.pw.siChange ? `${noticeHtml(t, { level: "warning", text: t("wy_pw_change_needed"), how: t("wy_pw_change") })}${newPasswordHtml(look, st, "rc", t("wy_pw_new_label"))}${wyBtn(look, "primary", "pw:rcset", t("wy_save"), " data-wait")}` : "")
            + `${noticeHtml(t, { level: "success", text: t("wy_signed_in") })}<p class="wy-note">${wyEsc(t("wy_alert_note"))}</p>`
            + (st.sec.basic ? noticeHtml(t, { level: "info", text: t("wy_basic_limits") }) : "");
    }
    return `<section class="wy" data-wy="signin"><h1>${wyEsc(t("wy_signin_title"))}</h1>${body}${si.step === "done" ? "" : links}</section>`;
}
// ---- Can't sign in? --------------------------------------------------------------------------------------------------------
const waitWords = (look, h) => (h ? look.t("wy_wait_hours", { n: look.num(h) }) : look.t("wy_wait_none"));
/** The hub: what's wrong, then only the ways back in this person has, strongest first, with their waits. */
export const recoverHtml = (look, st) => wyAuth(recoverHtmlBody(look, st));
function recoverHtmlBody(look, st) {
    const t = look.t, rc = st.rc;
    let body = "";
    if (rc.blocked)
        body = noticeHtml(t, { level: "error", text: t("wy_blocked"), how: t("fd_contact_support") });
    else if (rc.done !== null) {
        const restricted = restrictedAfterRecovery("payouts", rc.done, st.now);
        const reset = rc.problem === "forgot_password" ? (st.pw.rcSet ? noticeHtml(t, { level: "success", text: t("wy_pw_changed") })
            : `<h2>${wyEsc(t("wy_pw_reset_title"))}</h2><p class="wy-note">${wyEsc(t("wy_pw_reset_note"))}</p>${newPasswordHtml(look, st, "rc", t("wy_pw_new_label"))}${wyBtn(look, "primary", "pw:rcset", t("wy_save"), " data-wait")}`) : "";
        body = `${noticeHtml(t, { level: "success", text: t("wy_recovered") })}${restricted ? noticeHtml(t, { level: "info", text: t("wy_restricted") }) : ""}${reset}${wyBtn(look, rc.problem === "forgot_password" && !st.pw.rcSet ? "secondary" : "primary", "rc:checkup", t("wy_open_checkup"))}`;
    }
    else if (rc.cancelled)
        body = noticeHtml(t, { level: "info", text: t("wy_stopped") });
    else if (rc.started !== null && rc.readyAt !== null) {
        body = `${noticeHtml(t, { level: "info", text: t("wy_waiting", { when: look.when(rc.readyAt) }) })}<p class="wy-note">${wyEsc(t("wy_waiting_note"))}</p>
      <div class="wy-btns">${wyBtn(look, "secondary", "rc:cancel", t("wy_cancel_old"))}${st.now >= rc.readyAt ? wyBtn(look, "primary", "rc:finish", t("wy_next"), " data-wait") : ""}</div>`;
    }
    else if (rc.problem === null) {
        body = `<p class="wy-note">${wyEsc(t("wy_recover_lead"))}</p><div class="wy-ways">${WAYS_IN.recovery.problems.map((p) => wyBtn(look, "secondary", `rc:problem:${p}`, t(`wy_problem_${p}`))).join("")}</div>`;
    }
    else if (rc.problem === "someone_else" && !rc.locked) {
        body = `${noticeHtml(t, { level: "warning", text: t("wy_lock_first") })}${wyBtn(look, "primary", "rc:lock", t("wy_lock_now"), " data-wait")}`;
    }
    else if (rc.way === null) {
        const ways = recoveryWays(st.has.concat(st.sec.contacts.length >= WAYS_IN.recovery_contacts.min ? ["recovery_contacts"] : []));
        body = `${rc.locked ? noticeHtml(t, { level: "success", text: t("wy_locked") }) : ""}<h2>${wyEsc(t("wy_ways_title"))}</h2><ul class="wy-rows">${ways.map((w) => `<li><span class="wy-main"><span class="wy-nm">${wyEsc(t(`wy_way_${w.id}`))}</span><span class="wy-sub">${wyEsc(waitWords(look, w.wait_h))}</span></span>${wyBtn(look, "secondary", `rc:way:${w.id}`, t("wy_start"))}</li>`).join("")}</ul>`;
    }
    else {
        const w = rc.way, form = w === "backup_code" || w === "recovery_code" ? look.codeField("wyRcCode", t(`wy_way_${w}`))
            : w === "email_and_phone" ? `${look.codeField("wyRcEmail", t("wy_step_email_code"))}${look.codeField("wyRcPhone", t("wy_step_phone_code"))}`
                : `<p class="wy-note">${wyEsc(t(w === "other_device" ? "wy_way_other_device_note" : w === "recovery_contacts" ? "wy_way_contacts_note" : "wy_way_id_note"))}</p>`;
        body = `<h2>${wyEsc(t(`wy_way_${w}`))}</h2>${form}${wyBtn(look, "primary", `rc:start:${w}`, t("wy_start"), " data-wait")}${wyBtn(look, "secondary", "rc:ways", t("wy_back"))}`;
    }
    return `<section class="wy" data-wy="recover"><h1>${wyEsc(t("wy_recover_title"))}</h1>${body}${wyNever(look)}${wyBtn(look, "secondary", "go:signin", t("wy_back"))}</section>`;
}
/** The I lost my phone page: lock without signing in, with a backup code or the recovery code. */
export const lostPhoneHtml = (look, st) => wyAuth(lostPhoneHtmlBody(look, st));
function lostPhoneHtmlBody(look, st) {
    const t = look.t;
    return `<section class="wy" data-wy="lost"><h1>${wyEsc(t("wy_lost_title"))}</h1><p class="wy-note">${wyEsc(t("wy_lost_note"))}</p>
    ${st.rc.locked ? noticeHtml(t, { level: "success", text: t("wy_lost_done") }) : `${whoHtml(look, st, "wyLostWho", null)}${st.si.via ? `${look.codeField("wyLostCode", t("wy_way_backup_code"))}${wyBtn(look, "primary", "rc:lostlock", t("wy_lock_now"), " data-wait")}` : ""}`}</section>`;
}
// ---- the security page ---------------------------------------------------------------------------------------------------
/** The security page: the checkup first, then every way in and every protection, each with its own switch or fix. */
export function securityHtml(look, st) {
    const t = look.t, s = st.sec;
    const missing = checkup({ password_strong: st.pw.meets || wyTwoFactor(st), second_way: st.has.length > 1 && (s.keys > 0 || s.auth === "on" || st.has.includes("other_device")), backup_codes: !backupCodesLeftNote(s.left), recovery_contacts: s.contacts.length >= WAYS_IN.recovery_contacts.min,
        anti_phishing_word: s.wordSaved, old_devices: !s.old.length, number_confirmed: true, reachable: s.reach });
    const sec = (title, inner, id) => `<section class="wy-card" data-wy-part="${id}"><h2>${wyEsc(t(title))}</h2>${inner}</section>`;
    const codesNote = backupCodesLeftNote(s.left);
    const contactsWhy = s.contacts.length ? contactsProblem(s.contacts) : null;
    const wordWhy = s.word ? antiPhishingProblem(s.word) : null;
    const ch = st.pw.ch;
    const inline = st.step?.where === "inline" ? st.step : null;
    const pwCard = sec("wy_pw_label", inline && inline.action === "password_change" ? stepUpHtml(look, st)
        : ch ? `${newPasswordHtml(look, st, "ch", t("wy_pw_new_label"))}<div class="wy-btns">${wyBtn(look, "primary", "pw:chset", t("wy_save"), " data-wait")}${wyBtn(look, "secondary", "pw:chno", t("wy_cancel"))}</div>`
            : `${st.pw.done ? noticeHtml(t, { level: "success", text: t("wy_pw_changed") }) : ""}<p class="wy-note">${wyEsc(t("wy_pw_set_note"))}</p>${wyBtn(look, "secondary", "pw:change", t("wy_pw_change"))}<p class="wy-note">${wyEsc(t("wy_pw_never"))}</p>`, "password");
    const stepFor = (re) => (inline && re.test(inline.action) ? stepUpHtml(look, st) : "");
    const parts = [
        sec("wy_checkup_title", (missing.length ? `<ul class="wy-rows">${missing.map((m) => `<li><span class="wy-main"><span class="wy-nm">${wyEsc(t(`wy_check_${m}`))}</span></span>${wyBtn(look, "secondary", `sec:fix:${m}`, t("wy_fix"))}</li>`).join("")}</ul>` : noticeHtml(t, { level: "success", text: t("wy_checkup_ok") })) + `<p class="wy-note">${wyEsc(t("wy_hold_note"))}</p>`, "checkup"),
        pwCard,
        sec("wy_backup_codes", `${stepFor(/^new_backup_codes$/)}<p class="wy-note">${wyEsc(t("wy_codes_left", { n: look.num(s.left) }))}</p>${codesNote ? noticeHtml(t, { level: "warning", text: t(`wy_codes_${codesNote}`) }) : ""}${s.shown ? `<ol class="wy-list" dir="ltr">${s.shown.map((c) => `<li>${wyEsc(c)}</li>`).join("")}</ol><span class="wy-sample">${wyEsc(t("wy_sample"))}</span>` : ""}${wyBtn(look, "secondary", "sec:codes", t("wy_make_new_codes"), " data-wait")}`, "codes"),
        sec("wy_auth_title", `<p class="wy-note">${wyEsc(t("wy_auth_note"))}</p>${s.auth === "on" ? `<p class="wy-sub">${wyEsc(t("wy_auth_on"))}</p>${stepFor(/^turn_off_two_factor$/)}${twoFactorOffAllowed(st.pw.meets) ? "" : noticeHtml(t, { level: "info", text: t("wy_auth_off_needs_pw", { min: look.num(WAYS_IN.password.min_alone) }), how: t("wy_pw_change") })}${wyBtn(look, "secondary", "sec:authoff", t("wy_turn_off"), twoFactorOffAllowed(st.pw.meets) ? "" : ` disabled data-why="${wyEsc(t("wy_auth_off_needs_pw", { min: look.num(WAYS_IN.password.min_alone) }))}"`)}<p class="wy-note">${wyEsc(t("wy_turn_off_note"))}</p>`
            : s.auth === "setup" ? `<p class="wy-sub">${wyEsc(t("wy_auth_key"))} <span class="wy-sample">${wyEsc(t("wy_sample"))}</span></p><p class="wy-code" dir="ltr">${wyEsc(s.authKey)}</p>${look.codeField("wyAuthCode", t("wy_way_authenticator"))}${wyBtn(look, "primary", "sec:authon", t("wy_auth_turn_on"), " data-wait")}`
                : wyBtn(look, "secondary", "sec:authsetup", t("wy_auth_turn_on"))}`, "authenticator"),
        sec("wy_outside_title", `<p class="wy-note">${wyEsc(t("wy_outside_sec_note"))}</p><ul class="wy-rows">${OUTSIDE_IDS.map((id) => {
            const on = st.linked.includes(id), asking = st.linkAsk === id;
            return `<li data-names="off"><span class="wy-main"><span class="wy-nm">${wyEsc(outsideName(id))}</span><span class="wy-sub">${wyEsc(t(on ? "wy_linked" : "wy_not_linked"))}</span></span>${asking ? "" : wyBtn(look, "secondary", `sec:out:${id}`, t(on ? "wy_unlink" : "wy_link"))}</li>${asking && inline && /link_outside_sign_in$/.test(inline.action) ? `<li class="wy-ask">${stepUpHtml(look, st)}</li>` : ""}`;
        }).join("")}</ul>`, "outside"),
        sec("wy_keys_title", `<p class="wy-note">${wyEsc(t("wy_keys_note"))}</p>${s.keys ? `<p class="wy-sub">${wyEsc(look.num(s.keys))}</p>` : ""}${wyBtn(look, "secondary", "sec:key", t("wy_add_key"))}`, "keys"),
        sec("wy_contacts_title", `<p class="wy-note">${wyEsc(t("wy_contacts_note"))}</p>${s.contacts.length ? `<ul class="wy-rows">${s.contacts.map((c) => `<li><span class="wy-main"><span class="wy-nm">${wyEsc(WY_PEOPLE[c] ?? c)}</span><span class="wy-sub" dir="ltr"><bdi>@${wyEsc(c)}</bdi></span></span></li>`).join("")}</ul>` : ""}${contactsWhy ? noticeHtml(t, { level: "warning", text: t(`wy_contacts_${contactsWhy}`) }) : ""}${s.contacts.length < WAYS_IN.recovery_contacts.max ? wyBtn(look, "secondary", "sec:contact", t("wy_add_contact")) : ""}`, "contacts"),
        sec("wy_word_title", `<p class="wy-note">${wyEsc(t("wy_word_note"))}</p><div class="wy-field"><label for="wyWord">${wyEsc(t("wy_word_label"))}</label><input class="text" id="wyWord" data-in="wy:word" autocomplete="off" aria-describedby="wyWordRule" value="${wyEsc(s.word)}" placeholder="${wyEsc(t("wy_hint_word"))}"><p class="wy-sub" id="wyWordRule">${wyEsc(t("wy_word_rule"))}</p></div>${wordWhy ? noticeHtml(t, { level: "error", text: t(`wy_word_${wordWhy}`), field: "wyWord", how: t("fd_type_again") }) : ""}${s.wordSaved ? `<p class="wy-sub">${wyEsc(t("wy_saved"))}</p>` : ""}${wyBtn(look, "primary", "sec:word", t("wy_save"), s.word && !wordWhy ? " data-wait" : " disabled")}`, "word"),
        sec("wy_country_lock_title", `<p class="wy-note">${wyEsc(t("wy_country_lock_note"))}</p>${s.lock.length ? `<p class="wy-sub" dir="ltr">${wyEsc(s.lock.join(" "))}</p>` : ""}${wyBtn(look, "secondary", "sec:lock", t(s.lock.length ? "wy_remove" : "wy_save"))}`, "country"),
        sec("wy_strongest_title", `<label class="wy-check"><input type="checkbox" data-in="wy:strongest"${st.strongest ? " checked" : ""}><span>${wyEsc(t("wy_strongest_note"))}</span></label>`, "strongest"),
        sec("wy_devices_title", `${s.old.length ? `<ul class="wy-rows">${s.old.map((d) => `<li><span class="wy-main"><span class="wy-nm">${wyEsc(d)}</span><span class="wy-sub">${wyEsc(t("wy_old_device"))}</span></span>${wyBtn(look, "secondary", "sec:old", t("wy_remove"))}</li>`).join("")}</ul>` : ""}
      <label class="wy-check"><input type="checkbox" data-in="wy:applock"${s.appLock ? " checked" : ""}><span>${wyEsc(t("wy_app_lock"))}</span></label>
      <label class="wy-check"><input type="checkbox" data-in="wy:privacy"${s.privacy ? " checked" : ""}><span>${wyEsc(t("wy_privacy_screen"))}</span></label>`, "devices"),
        sec("wy_activity_title", s.activity.length ? `<ul class="wy-rows">${s.activity.slice(0, 8).map((a, i) => `<li><span class="wy-main"><span class="wy-nm">${wyEsc(t(`wy_ev_${a.type}`))}</span><span class="wy-sub">${wyEsc(look.when(a.at))}</span></span>${wyBtn(look, "secondary", `sec:notme:${i}`, t("wy_not_me"))}</li>`).join("")}</ul>` : `<p class="wy-note">${wyEsc(t("wy_alert_note"))}</p>`, "activity"),
        sec("wy_po_title", phoneOwnerHtml(look, st), "phone_owner"),
        sec("wy_org_title", `<p class="wy-note">${wyEsc(t("wy_org_note"))}</p>`, "org"),
    ];
    return `<div class="wy wy-sec" data-wy="security">${s.basic ? noticeHtml(t, { level: "info", text: t("wy_basic_limits") }) : ""}${parts.join("")}</div>`;
}
/** The phone owner check card (section 4C point 4): only for the activities in the register, always with consent; the
 *  answer is the cloud's (here a labelled sample), each answer with its fix; never charged to the person. */
export function phoneOwnerHtml(look, st) {
    const t = look.t, po = st.po;
    const acts = `<p class="wy-sub">${wyEsc(t("wy_po_for"))}</p><ul class="wy-list">${WAYS_IN.phone_owner.activities.map((a) => `<li>${wyEsc(t(`wy_po_act_${a}`))}</li>`).join("")}</ul>`;
    const how = `<p class="wy-note">${wyEsc(t(po.method === "network" ? "wy_po_network" : "wy_po_id_doc"))}</p>`;
    const fixBtns = (fixes) => fixes.map((f) => wyBtn(look, "secondary", `po:fix:${f}`, t(`wy_po_fix_${f.replace("check_", "")}`))).join("");
    let body = "";
    if (po.state === "none") {
        body = `<label class="wy-check"><input type="checkbox" data-in="wy:poconsent"${po.consent ? " checked" : ""}><span>${wyEsc(t("wy_po_consent"))}</span></label>`
            + wyBtn(look, "primary", "po:check", t("wy_po_check"), po.consent ? " data-wait" : ` disabled data-why="${wyEsc(t("wy_po_why"))}"`);
    }
    else if (po.state === "sent") {
        body = noticeHtml(t, { level: "info", text: t("wy_po_sent") })
            + (po.method === "network" ? `<p class="wy-sub">${wyEsc(t("wy_po_sample"))} <span class="wy-sample">${wyEsc(t("wy_sample"))}</span></p><div class="wy-btns">${["match", "partial", "no_match", "sim"].map((a) => wyBtn(look, "secondary", `po:answer:${a}`, t(`wy_po_s_${a}`))).join("")}</div>` : "");
    }
    else if (po.state === "confirmed")
        body = noticeHtml(t, { level: "success", text: t("wy_po_match", { n: look.num(WAYS_IN.phone_owner.match_valid_days) }) });
    else if (po.state === "partial")
        body = noticeHtml(t, { level: "warning", text: t("wy_po_partial") }) + `<div class="wy-btns">${fixBtns(WAYS_IN.phone_owner.partial_fixes)}</div>`;
    else if (po.state === "failed")
        body = noticeHtml(t, { level: "error", text: t("wy_po_no_match"), how: t("wy_po_fix_number") }) + `<div class="wy-btns">${fixBtns(WAYS_IN.phone_owner.no_match_fixes)}</div>`;
    else
        body = noticeHtml(t, { level: "warning", text: t("wy_po_wait", { when: look.when(po.until ?? st.now) }), how: t("wy_po_wait_how") });
    return `<p class="wy-note">${wyEsc(t("wy_po_note"))}</p>${acts}${how}${body}<p class="wy-note">${wyEsc(t("wy_po_free"))}</p><p class="wy-note">${wyEsc(t("wy_po_who"))}</p>`;
}
// ---- what a tap or a typed letter changes ----------------------------------------------------------------------------------
const WY_CODE_EVENTS = { codes: "BackupCodesMade", authon: "ExtraCheckTurnedOn", key: "SecurityKeyAdded", word: "AntiPhishingWordSet", lock: "CountryLockSet", contact: "RecoveryContactsSet" };
/** Applies a wy: act. Returns the account event the cloud would write (for the host's event log), or null. The host's own
 *  acts (go:signup, go:recover, go:signin, rc:checkup) come back as { go } for it to follow. */
export function waysAct(st, act, random) {
    const [area, verb, arg] = act.replace(/^wy:/, "").split(":");
    if (area === "go")
        return { go: verb };
    if (area === "pw") {
        const pw = st.pw;
        if (verb === "change") {
            stepUpOpen(st, "password_change", "pw:chopen");
            return {};
        }
        if (verb === "chopen") {
            pw.ch = { p1: "", p2: "", tried: false };
            pw.done = false;
            return {};
        }
        if (verb === "chno") {
            pw.ch = null;
            return {};
        }
        if (verb === "chset" && pw.ch) {
            pw.ch.tried = true;
            const r = passwordCheck(pw.ch.p1, pw.ch.p2, wyPersonal(st), wyTwoFactor(st));
            if (!r.ok)
                return {};
            pw.known = pw.ch.p1;
            pw.meets = r.meets_alone;
            pw.ch = null;
            pw.done = true;
            st.sec.activity.unshift({ type: "PasswordChanged", at: st.now });
            return { event: "PasswordChanged" };
        }
        if (verb === "rcset") {
            pw.rcTried = true;
            const r = passwordCheck(pw.rc1, pw.rc2, wyPersonal(st), wyTwoFactor(st));
            if (!r.ok)
                return {};
            pw.known = pw.rc1;
            pw.meets = r.meets_alone;
            pw.rc1 = "";
            pw.rc2 = "";
            pw.rcSet = true;
            pw.siChange = false;
            st.sec.activity.unshift({ type: "PasswordChanged", at: st.now });
            return { event: "PasswordChanged" };
        }
        return {};
    }
    if (area === "su2") {
        const s = st.step;
        if (!s)
            return {};
        if (verb === "cancel") {
            st.step = null;
            st.linkAsk = null;
            return {};
        }
        if (verb === "opt") {
            s.option = arg ?? null;
            s.typed = "";
            s.wrong = false;
            return {};
        }
        if (verb === "setup") {
            st.step = null;
            st.linkAsk = null;
            if (arg === "two_factor")
                return waysAct(st, "wy:sec:authsetup", random);
            return { go: "security" };
        }
        if ((verb === "go" || verb === "key") && !s.ok) {
            if (s.last + passwordWait(s.tries) > st.now)
                return {};
            // the sample account: the password it was given; a passkey, a security key or an authenticator code on this device counts
            const ok = s.option === "password" ? s.typed.normalize("NFC") === st.pw.known.normalize("NFC") : s.option !== null;
            if (!ok) {
                s.tries += 1;
                s.last = st.now;
                s.wrong = true;
                s.typed = "";
                return {};
            }
            const then = s.then;
            st.step = null;
            st.sec.activity.unshift({ type: "StepUpPassed", at: st.now });
            const res = waysAct(st, `wy:${then}`, random);
            return { ...res, also: ["StepUpPassed", ...(res.also ?? [])] };
        }
        return {};
    }
    if (area === "out") {
        // the person's choice on the provider's page (sample): cancel, or an account; only a name and an email come back
        const o = st.out, id = o.provider ?? "";
        if (verb === "cancel") {
            o.cancelled = id;
            o.provider = null;
            if (o.from === "si")
                o.from = null;
            return {};
        }
        const a = (WY_OUT_SAMPLES[id] ?? [])[Number(arg ?? 0)];
        if (verb !== "pick" || !a)
            return {};
        o.provider = null;
        o.cancelled = null;
        if (o.from === "su") {
            const n = providerName(a.given, a.family, null);
            st.su.start = id;
            st.su.done = [];
            st.su.legal = n.legal;
            st.su.display = n.display;
            st.su.tried = false;
            st.su.dtried = false;
            o.email = a.email;
            o.emailOk = !emailNeedsCode(id, a.verified);
            return {};
        }
        if (o.from === "si") {
            if (st.linked.includes(id)) {
                st.si.step = st.si.unusual.length ? "extra" : "done";
                o.from = null;
                return st.si.step === "done" ? { event: "SessionStarted" } : {};
            }
            o.cancelled = id;
            o.from = "si-none";
            return {}; // never joined by email: no account uses this sign-in yet
        }
        return {};
    }
    if (area === "su") {
        if (verb === "back") {
            st.su.done.pop();
            return {};
        }
        if (verb === "start") {
            if (arg === "email" || arg === "phone") {
                st.su.start = arg;
                st.su.done = [];
                st.out.cancelled = null;
                return {};
            }
            if (arg === "none") {
                st.su.start = null;
                st.su.done = [];
                return {};
            }
            return {};
        }
        if (verb === "out" && arg && OUTSIDE_IDS.includes(arg)) {
            st.out = { provider: arg, from: "su", cancelled: null, email: "", emailOk: false };
            return {};
        }
        if (verb === "age") {
            if (arg === "change" && st.su.ageConfirm) {
                st.su.ageConfirm = false;
                return {};
            }
            if (arg === "yes" && st.su.ageConfirm && !st.su.ageOk) {
                const r = wyAge(st);
                st.su.birth = { d: "", m: "", y: "" };
                st.su.ageConfirm = false;
                st.su.ageWrong = false; // the date is forgotten at once
                if (r === "under") {
                    st.su.ageRefusedAt = st.now;
                    return {};
                }
                if (r === "adult") {
                    st.su.ageOk = true;
                    if (!st.su.done.includes("age"))
                        st.su.done.push("age");
                }
                return {};
            }
            if (arg === "id" && ageBlocked(st.su.ageRefusedAt, st.su.ageClearedAt)) {
                st.su.ageId = "sent";
                return {};
            } // the partner's answer is written by the cloud alone
            return {};
        }
        if (verb === "skip" && arg === "passkey") {
            if (!st.su.done.includes("passkey"))
                st.su.done.push("passkey");
            st.has = st.has.filter((w) => w !== "passkey");
            return {};
        }
        if (verb === "next" && arg) {
            if (arg === "password") {
                st.pw.suTried = true;
                const r = passwordCheck(st.pw.su1, st.pw.su2, wyPersonal(st));
                if (!r.ok)
                    return {};
                st.pw.known = st.pw.su1;
                st.pw.meets = r.meets_alone;
                st.pw.su1 = "";
                st.pw.su2 = "";
                st.pw.suTried = false;
            }
            if (arg === "legal_name") {
                st.su.tried = true;
                if (legalNameProblem(st.su.legal))
                    return {};
            }
            if (arg === "check_details") {
                st.su.tried = true;
                st.su.dtried = true;
                st.su.display = st.su.display ?? displayNameStart(st.su.legal);
                if (legalNameProblem(st.su.legal) || displayNameProblem(st.su.display))
                    return {};
                if (st.out.emailOk && !st.su.done.includes("email_code"))
                    st.su.done.push("email_code"); // the provider's verified address counts
            }
            if (arg === "display_name") {
                st.su.dtried = true;
                st.su.display = st.su.display ?? displayNameStart(st.su.legal);
                if (displayNameProblem(st.su.display) || (st.su.latin.trim() && displayNameProblem(st.su.latin)))
                    return {};
            }
            if (arg === "age" && !st.su.ageOk) {
                if (ageBlocked(st.su.ageRefusedAt, st.su.ageClearedAt))
                    return {};
                if (st.su.ageConfirm)
                    return {};
                if (wyAge(st) === "no_such_date") {
                    st.su.ageWrong = true;
                    return {};
                }
                st.su.ageConfirm = true;
                return {}; // Is this right? comes once before the check
            }
            if (arg === "username" && !check(st.su.username).ok)
                return {};
            if (!st.su.done.includes(arg))
                st.su.done.push(arg);
            if (arg === "recovery" && st.su.start && OUTSIDE_IDS.includes(st.su.start) && !st.linked.includes(st.su.start))
                st.linked.push(st.su.start);
            return arg === "recovery" ? { event: "AccountCreated" } : {};
        }
        return {};
    }
    if (area === "si") {
        if (verb === "via") {
            st.si.via = arg === "email" || arg === "username" || arg === "phone" ? arg : null;
            st.out.cancelled = null;
            if (st.out.from === "si-none")
                st.out.from = null;
            return {};
        }
        if (verb === "out" && arg && OUTSIDE_IDS.includes(arg)) {
            st.out = { provider: arg, from: "si", cancelled: null, email: "", emailOk: false };
            return {};
        }
        if (verb === "outnew" && arg && OUTSIDE_IDS.includes(arg)) {
            st.out = { provider: arg, from: "su", cancelled: null, email: "", emailOk: false };
            return { go: "signup" };
        }
        if (verb === "who") {
            st.si.step = "ways";
            return {};
        }
        if (verb === "back") {
            st.si.step = "ways";
            st.pw.si = "";
            return {};
        }
        if (verb === "pw") {
            const pw = st.pw;
            if (pw.siLast + passwordWait(pw.siTries) > st.now)
                return {};
            if (pw.si.normalize("NFC") !== pw.known.normalize("NFC")) {
                pw.siTries += 1;
                pw.siLast = st.now;
                pw.si = "";
                return {};
            }
            pw.siTries = 0;
            pw.si = "";
            st.si.step = st.si.unusual.length || wyTwoFactor(st) ? "extra" : "done";
            return st.si.step === "done" ? { event: "SessionStarted" } : {};
        }
        if (verb === "way") {
            if (arg === "qr_code") {
                st.si.qr = !st.si.qr;
                return {};
            }
            if (arg === "password") {
                st.si.step = "password";
                st.pw.si = "";
                return {};
            }
            st.si.step = st.si.unusual.length || arg === "email_code" || arg === "text_code" ? "extra" : "done";
            return st.si.step === "done" ? { event: "SessionStarted" } : {};
        }
        if (verb === "extra") {
            st.si.step = "done";
            return { event: "SessionStarted" };
        }
        return {};
    }
    if (area === "rc") {
        const rc = st.rc;
        if (verb === "problem") {
            rc.problem = arg ?? null;
            rc.way = null;
            if (arg === "lost_phone")
                st.si.via = null;
            return {};
        }
        if (verb === "ways") {
            rc.way = null;
            return {};
        }
        if (verb === "way") {
            rc.way = arg ?? null;
            return {};
        }
        if (verb === "lock" || verb === "lostlock") {
            rc.locked = true;
            return { event: "EverythingLocked" };
        }
        if (verb === "start" && arg) {
            const w = WAYS_IN.recovery.ways.find((x) => x.id === arg);
            if (!w)
                return {};
            rc.started = st.now;
            rc.readyAt = st.now + w.wait_h * 3600;
            if (!w.wait_h) {
                rc.done = st.now;
                return { event: "RecoveryCompleted" };
            }
            return { event: "RecoveryStarted" };
        }
        if (verb === "cancel") {
            rc.cancelled = true;
            return { event: "RecoveryCancelled" };
        }
        if (verb === "finish" && rc.readyAt !== null && st.now >= rc.readyAt) {
            rc.done = st.now;
            return { event: "RecoveryCompleted" };
        }
        if (verb === "checkup")
            return { go: "security" };
        return {};
    }
    if (area === "po") {
        const po = st.po;
        if (verb === "check" && po.consent) {
            po.state = "sent";
            return { event: "PhoneOwnerCheckRequested" };
        }
        if (verb === "answer" && po.state === "sent") {
            const out = ownerCheckOutcome(arg === "sim" ? "match" : arg ?? "match", arg === "sim" ? st.now - 3600 : null, st.now);
            po.state = { go: "confirmed", fix: "partial", stop: "failed", wait: "waiting" }[out.result];
            po.until = out.until;
            return { event: "PhoneOwnerCheckAnswered" };
        }
        if (verb === "fix") {
            if (arg === "id_document") {
                po.method = ownerCheckMethod(false);
                po.state = "sent";
                return { event: "IdentityCheckRequested" };
            }
            po.state = "none";
            po.consent = false;
            return {};
        }
        return {};
    }
    if (area === "sec") {
        const s = st.sec, ev = WY_CODE_EVENTS[verb];
        if (verb === "codes" && arg !== "ok") {
            stepUpOpen(st, "new_backup_codes", "sec:codes:ok");
            return {};
        }
        if (verb === "authoff" && arg !== "ok") {
            if (!twoFactorOffAllowed(st.pw.meets))
                return {};
            stepUpOpen(st, "turn_off_two_factor", "sec:authoff:ok");
            return {};
        }
        if (verb === "codes") {
            const fresh = waysStart(st.now, random).su.codes;
            s.shown = fresh;
            s.left = fresh.length;
        }
        else if (verb === "authsetup") {
            s.auth = "setup";
            let k = "";
            for (let i = 0; i < 32; i++)
                k += WY_ALPHABET[random(WY_ALPHABET.length)];
            s.authKey = k.replace(/(.{4})/g, "$1 ").trim();
            return {};
        }
        else if (verb === "authon")
            s.auth = "on";
        else if (verb === "authoff") {
            s.auth = "off";
            return { event: "ExtraCheckTurnedOff" };
        }
        else if (verb === "key")
            s.keys += 1;
        else if (verb === "out" && arg && OUTSIDE_IDS.includes(arg)) { // the step-up card first: password, passkey or 2FA
            st.linkAsk = arg;
            stepUpOpen(st, st.linked.includes(arg) ? "unlink_outside_sign_in" : "link_outside_sign_in", `sec:outok:${arg}`);
            return {};
        }
        else if (verb === "outno") {
            st.linkAsk = null;
            st.step = null;
            return {};
        }
        else if (verb === "outok" && arg && st.linkAsk === arg) {
            st.linkAsk = null;
            const on = st.linked.includes(arg);
            if (on && st.linked.length === 1 && !st.has.includes("passkey"))
                return {}; // always keep a way in
            st.linked = on ? st.linked.filter((x) => x !== arg) : [...st.linked, arg];
            const ev = on ? "OutsideSignInUnlinked" : "OutsideSignInLinked";
            s.activity.unshift({ type: ev, at: st.now });
            return { event: ev };
        }
        else if (verb === "contact") {
            const pool = Object.keys(WY_PEOPLE);
            const next = pool.find((p) => !s.contacts.includes(p));
            if (next)
                s.contacts.push(next);
            if (s.contacts.length < WAYS_IN.recovery_contacts.min)
                return {};
        }
        else if (verb === "word") {
            if (antiPhishingProblem(s.word))
                return {};
            s.wordSaved = true;
        }
        else if (verb === "lock") {
            s.lock = s.lock.length ? [] : ["CM"];
        }
        else if (verb === "old") {
            s.old = [];
            return { event: "OldDeviceSignedOut" };
        }
        else if (verb === "notme")
            return { event: "EverythingLocked" };
        else if (verb === "fix") {
            if (arg === "reachable") {
                s.reach = true;
                return {};
            } // the sample: the email confirmed again, or the app signed in
            if (arg === "password_strong")
                return waysAct(st, "wy:pw:change", random);
            const fixes = { backup_codes: "codes", recovery_contacts: "contact", old_devices: "old", second_way: "key" };
            if (arg === "recovery_contacts") {
                while (s.contacts.length < WAYS_IN.recovery_contacts.min - 1)
                    waysAct(st, "wy:sec:contact", random);
            }
            return arg && fixes[arg] ? waysAct(st, `wy:sec:${fixes[arg]}`, random) : { go: "focus:wyWord" };
        }
        if (ev)
            s.activity.unshift({ type: ev, at: st.now });
        return ev ? { event: ev } : {};
    }
    return {};
}
/** Applies a typed or ticked wy: input. */
/** While a person types their username, Next follows the typing in place, with no redraw, so the box keeps its focus and the
 *  next tap is never lost. Email and phone switch Next on through their own field parts (data-needs-email, data-needs-phone). */
export function waysTyped(root, st, field, _t) {
    if (field.replace(/^wy:/, "").startsWith("birth_")) {
        const next = root.querySelector('[data-act$="su:next:age"]');
        if (next)
            next.disabled = !birthFilled(st.su.birth);
        return;
    }
    const f = field.replace(/^wy:/, "");
    const kind = /^pw:(su|ch|rc)[12]$/.exec(f)?.[1];
    if (kind) {
        const v = kind === "su" ? [st.pw.su1, st.pw.su2, st.pw.suTried] : kind === "ch" ? [st.pw.ch?.p1 ?? "", st.pw.ch?.p2 ?? "", st.pw.ch?.tried ?? false] : [st.pw.rc1, st.pw.rc2, st.pw.rcTried];
        const live = root.querySelector(`#wyPw${kind}-live`);
        const same = root.querySelector(`#wyPw${kind}2-live`), r = passwordCheck(v[0], v[1], wyPersonal(st), kind !== "su" && wyTwoFactor(st));
        if (live && liveLook)
            live.innerHTML = passwordLiveHtml(liveLook, r, `wyPw${kind}`, v[2], v[0]);
        if (same && liveLook) {
            const now = passwordSameHtml(liveLook, r, `wyPw${kind}2`, v[2], v[0], v[1]);
            if (same.innerHTML !== now)
                same.innerHTML = now;
        }
        return;
    }
    if (f === "pw:si" || f === "su2:typed") {
        const next = root.querySelector(f === "pw:si" ? '[data-act$="si:pw"]' : '[data-act$="su2:go"]');
        if (next)
            next.disabled = !(f === "pw:si" ? st.pw.si : st.step?.typed ?? "");
        return;
    }
    if (f !== "who")
        return;
    const next = root.querySelector('[data-act$="si:who"]');
    if (next)
        next.disabled = !st.si.who.trim();
}
export function waysInput(st, field, value, checked) {
    const f = field.replace(/^wy:/, "");
    if (f === "birth_d" || f === "birth_m" || f === "birth_y") {
        const k = f.slice(6);
        st.su.birth[k] = asciiDigits(value).replace(/[^0-9]/g, "").slice(0, k === "y" ? 4 : 2);
        st.su.ageWrong = false;
    }
    else if (f === "legal") {
        st.su.legal = value;
        st.su.tried = false;
    }
    else if (f === "display") {
        st.su.display = value;
        st.su.dtried = false;
    }
    else if (f === "latin") {
        st.su.latin = value;
        st.su.dtried = false;
    }
    else if (f === "username")
        st.su.username = value.trim().replace(/^@/, "").toLowerCase().slice(0, 30);
    else if (f === "who")
        st.si.who = value;
    else if (f === "pw:su1")
        st.pw.su1 = value;
    else if (f === "pw:su2")
        st.pw.su2 = value;
    else if (f === "pw:ch1" && st.pw.ch)
        st.pw.ch.p1 = value;
    else if (f === "pw:ch2" && st.pw.ch)
        st.pw.ch.p2 = value;
    else if (f === "pw:rc1")
        st.pw.rc1 = value;
    else if (f === "pw:rc2")
        st.pw.rc2 = value;
    else if (f === "pw:si")
        st.pw.si = value;
    else if (f === "su2:typed" && st.step) {
        st.step.typed = value;
        st.step.wrong = false;
    }
    else if (f === "remember")
        st.si.remember = checked;
    else if (f === "word") {
        st.sec.word = value;
        st.sec.wordSaved = false;
    }
    else if (f === "strongest")
        st.strongest = checked;
    else if (f === "applock")
        st.sec.appLock = checked;
    else if (f === "privacy")
        st.sec.privacy = checked;
    else if (f === "poconsent")
        st.po.consent = checked;
}
/** How long the session lasts for the Remember this device choice (shown in the host's session list). */
export const waysSessionHours = (st) => sessionHours(st.si.remember);
