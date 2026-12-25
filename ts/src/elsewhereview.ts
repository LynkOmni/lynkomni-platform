/** Continue with LynkOmni on the person's side (build section 11; rules identity/elsewhere.py): the page where they say yes, and the list of apps they
 *  sign in to. Words live in web/waysin (prefix wy_el_). No DOM here: functions return HTML, the host binds data-act="el:...". */
export interface ElLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; btn: { primary: string; secondary: string } }
export interface ElShown { app: string; purpose: string; goesTo: string; teamOnly: boolean; /** The person's own display name and username. */ me: { name: string; username: string }; facts: readonly { fact: string; needed: boolean; value: string }[];
  /** Hide my email: undefined when the app does not ask for the address. */ hide?: boolean; /** The person's own workspaces that allow this app, when it asks for a work account. */ work?: readonly { org: string; name: string }[]; workOf?: string;
  /** Who runs the app, as LynkOmni's people checked it; whether it keeps the person signed in; whether they said yes to all of this before. */ company?: string; stays?: boolean; again?: boolean }
/** Signing in on a TV, a kiosk or a car: the code typed or scanned, then the number that stands on that screen. */
export interface ElCode { typed: string; bad: boolean; ask: { app: string; screen: string; purpose: string; numbers: readonly string[]; facts: ElShown["facts"] } | null; /** A labelled sample of that other screen, in an emulator only. */ sample?: { code: string; number: string; screen: string } }
export interface ElApp { app: string; name: string; facts: readonly string[]; since: string; /** The private address: on, off, or none. */ mail?: "on" | "off"; idle?: boolean; reported?: boolean; company?: string; /** When it was last used. */ last?: string }
export interface ElStopped { name: string; state: "asked" | "deleted" | "no_answer" }
const elEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EL_WORDS: Record<string, string> = { name: "wy_el_name", username: "wy_el_username", picture: "wy_el_picture", country: "wy_el_country", email: "wy_el_email", language: "wy_el_language", adult: "wy_el_adult", work: "wy_el_work" };

/** The yes page: who asks, why, each fact with what would be given, and where the person goes next. A fact the app does not need starts off. */
export function elYesHtml(look: ElLook, x: ElShown, picked: ReadonlySet<string>): string {
  const t = look.t, fact = (f: ElShown["facts"][number]): string => {
    const what = `<span class="wy-main"><span class="wy-nm">${elEsc(t(EL_WORDS[f.fact]!))}</span>${f.value ? `<span class="wy-sub" data-names="off"><bdi>${elEsc(f.value)}</bdi></span>` : ""}</span>`;
    return `<li>${x.again ? what : f.needed ? `${what}<span class="wy-sub">${elEsc(t("wy_el_needed"))}</span>` : `<label class="wy-check wy-el"><input type="checkbox" data-act="el:pick:${elEsc(f.fact)}"${picked.has(f.fact) ? " checked" : ""}>${what}</label>`}</li>`;
  };
  return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(t("wy_el_title", { app: x.app }))}</h1>${x.company ? `
    <p class="wy-sub"><span data-names="off">${elEsc(t("wy_el_run", { name: x.company }))}</span> · <bdi dir="ltr">${elEsc(x.goesTo)}</bdi>${x.teamOnly ? "" : ` · ${elEsc(t("wy_el_looked"))}`}</p>` : ""}
    <p class="wy-preview"><span data-names="off"><bdi>${elEsc(x.me.name)}</bdi></span> <span class="wy-handle" dir="ltr">@${elEsc(x.me.username)}</span></p>
    ${x.again ? `<p class="wy-note">${elEsc(t("wy_el_before"))}</p>` : `<h2>${elEsc(t("wy_el_why"))}</h2><p class="wy-note" data-names="off" dir="auto">${elEsc(x.purpose)}</p>`}
    <h2>${elEsc(t("wy_el_gets", { app: x.app }))}</h2><ul class="wy-rows">${x.facts.map(fact).join("")}</ul>${x.hide === undefined ? "" : `<label class="wy-check"><input type="checkbox" data-act="el:hide"${x.hide ? " checked" : ""}><span class="wy-main"><span class="wy-nm">${elEsc(t("wy_el_hide"))}</span><span class="wy-sub">${elEsc(t("wy_el_hide_how", { app: x.app }))}</span></span></label>`}${x.work?.length ? `<div class="wy-btns" role="group" aria-label="${elEsc(t("wy_el_work"))}" data-names="off">${x.work.map((w) => `<button type="button" class="${look.btn.secondary}" aria-pressed="${w.org === x.workOf}" data-act="el:work:${elEsc(w.org)}">${elEsc(w.name)}</button>`).join("")}</div>` : ""}
    <p class="wy-note">${elEsc(t("wy_el_never"))}</p>${x.stays ? `<p class="wy-note">${elEsc(t("wy_el_stays"))}</p>` : ""}${x.teamOnly ? `<p class="wy-note"><strong>${elEsc(t("wy_el_team"))}</strong></p>` : ""}
    <div class="wy-btns"><button type="button" class="${look.btn.secondary}" data-act="el:no">${elEsc(t("wy_not_now"))}</button><button type="button" class="${look.btn.primary}" data-act="el:yes" data-wait>${elEsc(x.again ? t("wy_el_again", { name: x.me.name }) : t("wy_el_yes"))}</button></div>
    <p class="wy-sub">${elEsc(t("wy_el_back", { site: x.goesTo }))}</p></div></div>`;
}
/** The apps the person signs in to: what each gets, since when, and Stop. */
export function elAppsHtml(look: ElLook, apps: readonly ElApp[], stopWord: string, stopped: readonly ElStopped[] = []): string {
  const t = look.t, gone = stopped.length ? `<ul class="wy-rows">${stopped.map((x) => `<li><span class="wy-main"><span class="wy-nm" data-names="off">${elEsc(x.name)}</span><span class="wy-sub">${elEsc(t(`wy_el_${x.state}`))}</span></span></li>`).join("")}</ul>` : "";
  return `<h2 class="wy-el-head">${elEsc(t("wy_el_apps"))}</h2>${apps.length ? `<ul class="wy-rows">${apps.map((a) => `<li><span class="wy-main"><span class="wy-nm" data-names="off">${elEsc(a.name)}</span><span class="wy-sub">${a.facts.map((f) => elEsc(t(EL_WORDS[f]!))).join(" · ")}</span>${a.company ? `<span class="wy-sub" data-names="off">${elEsc(t("wy_el_run", { name: a.company }))}</span>` : ""}<span class="wy-sub">${elEsc(a.last ? `${t("wy_el_used", { when: a.last })} · ${t("wy_el_since", { when: a.since })}` : a.since)}</span>${a.idle ? `<span class="wy-sub">${elEsc(t("wy_el_idle"))}</span>` : ""}</span><span class="wy-btns wy-el-acts">${elBtn(look, "stop", a.app, stopWord)}${elBtn(look, "out", a.app, t("wy_el_out"))}${a.idle ? elBtn(look, "keep", a.app, t("wy_el_keep")) : ""}${a.mail ? elBtn(look, "mail", a.app, t(a.mail === "on" ? "wy_el_mail_off" : "wy_el_mail_on")) : ""}${a.reported ? "" : elBtn(look, "report", a.app, t("wy_el_report"))}</span></li>`).join("")}</ul>`
    : `<p class="wy-note">${elEsc(t("wy_el_none"))}</p><div class="wy-btns"><button type="button" class="${look.btn.secondary}" data-act="el:show">${elEsc(t("wy_el_show"))}</button></div>`}${gone}<div class="wy-btns wy-el-more"><button type="button" class="${look.btn.secondary}" data-act="el:code">${elEsc(t("wy_el_code_title"))}</button></div>`;
}
const elBtn = (look: ElLook, act: string, app: string, word: string): string => `<button type="button" class="${look.btn.secondary}" data-act="el:${act}:${elEsc(app)}">${elEsc(word)}</button>`;
/** The person's phone while another screen waits: the code first, then who asks, on which screen, and the number that proves the screen is theirs. */
export function elCodeHtml(look: ElLook, x: ElCode): string {
  const t = look.t, q = x.ask, sample = x.sample ? `<div class="wy-codes"><p class="wy-sub"><span data-names="off">${elEsc(x.sample.screen)}</span> <span class="wy-sample">${elEsc(t("wy_sample"))}</span></p><p class="wy-code" dir="ltr">${elEsc(x.sample.code)}</p><p class="wy-code" dir="ltr">${elEsc(x.sample.number)}</p></div>` : "";
  const body = q ? `<p>${elEsc(t("wy_el_code_ask", { app: q.app, screen: q.screen }))}</p><p class="wy-note" data-names="off">${elEsc(q.purpose)}</p>
    <h2>${elEsc(t("wy_el_gets", { app: q.app }))}</h2><ul class="wy-rows">${q.facts.map((f) => `<li><span class="wy-main"><span class="wy-nm">${elEsc(t(EL_WORDS[f.fact]!))}</span><span class="wy-sub" data-names="off"><bdi>${elEsc(f.value)}</bdi></span></span></li>`).join("")}</ul>
    <p class="wy-note"><strong>${elEsc(t("wy_el_mine"))}</strong></p><h2>${elEsc(t("wy_el_number"))}</h2><div class="wy-btns wy-el-num">${q.numbers.map((n) => `<button type="button" class="${look.btn.primary}" data-act="el:number:${elEsc(n)}" data-wait>${elEsc(n)}</button>`).join("")}</div>`
    : `<div class="wy-field"><label for="wyElCode">${elEsc(t("wy_el_code_in"))}</label><input class="text" id="wyElCode" data-in="el:code" data-sensitive dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" value="${elEsc(x.typed)}" aria-describedby="wyElCode-msg"></div>`;
  return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(t("wy_el_code_title"))}</h1>${body}${sample}<div class="wy-btns"><button type="button" class="${look.btn.secondary}" data-act="el:codeno">${elEsc(t("wy_not_now"))}</button>${q ? "" : `<button type="button" class="${look.btn.primary}" data-act="el:codenext" data-wait>${elEsc(t("wy_next"))}</button>`}</div></div></div>`;
}
/** Opened inside another app's window, where that app could read what is typed: nothing can be typed here, only the way out is shown. */
export function elInsideHtml(look: ElLook): string { return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(look.t("wy_el_inside"))}</h1></div></div>`; }
/** Before an account is closed: the apps that depend on it, so nobody is locked out of them by surprise. */
export function elClosingHtml(look: ElLook, apps: readonly ElApp[]): string {
  return apps.length ? `<p class="wy-note">${elEsc(look.t("wy_el_closing"))}</p><ul class="wy-list">${apps.map((a) => `<li data-names="off">${elEsc(a.name)}</li>`).join("")}</ul>` : "";
}
