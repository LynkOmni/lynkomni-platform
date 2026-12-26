/** Continue with LynkOmni on the person's side (build section 11; rules identity/elsewhere.py): the page where they say yes, and the list of apps they
 *  sign in to. Words live in web/waysin (prefix wy_el_). No DOM here: functions return HTML, the host binds data-act="el:...". */
export interface ElLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; btn: { primary: string; secondary: string } }
export interface ElShown {
  app: string; /** Who runs it, as LynkOmni's people checked it. */ company: string; purpose: string; goesTo: string; /** Only its own team can use it: LynkOmni has not looked at it yet. */ teamOnly: boolean;
  /** The app keeps the person signed in until they stop it. */ stays: boolean; /** They said yes to all of this before: one tap goes on. */ again: boolean;
  /** The person's own display name and username. */ me: { name: string; username: string };
  /** The workspaces that may sign in instead, when the app is also for businesses; empty when it is not. */ workspaces: readonly { id: string; name: string }[]; as: string;
  facts: readonly { fact: string; needed: boolean; value: string }[];
  /** The organisation's own rule stops this sign-in: the device is new, or the place is not one of its countries. */ rule?: "device" | "country" | "";
  /** Hide my email: undefined when the app does not ask for the address. */ hide?: boolean;
}
/** Signing in on a TV, a kiosk or a car: the code typed or scanned, then the number that stands on that screen. */
export interface ElCode { typed: string; ask: { app: string; screen: string; purpose: string; numbers: readonly string[]; facts: ElShown["facts"] } | null; /** A labelled sample of that other screen, in an emulator only. */ sample?: { code: string; number: string; screen: string } }
export interface ElApp { app: string; name: string; company: string; org: string; facts: readonly string[]; since: string; last: string; /** The day its access ends when it was not used for six months, else empty. */ ends: string; /** Hide my email: its emails come through, are stopped, or it has the real address. */ mail?: "on" | "off"; /** The company stops using LynkOmni on this day. */ leaves?: string }
export interface ElStopped { name: string; state: "asked" | "deleted" | "no_answer" }
/** A licensed partner's yes (LynkCheck): only yes is ever told, so a missing one is shown to the person. */
const EL_CHECKED: readonly string[] = ["identity_checked", "adult_checked", "real_person"];
const elEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EL_WORDS: Record<string, string> = { name: "wy_el_name", username: "wy_el_username", picture: "wy_el_picture", country: "wy_el_country", email: "wy_el_email", language: "wy_el_language", adult: "wy_el_adult", identity_checked: "wy_el_id", adult_checked: "wy_el_id_adult", real_person: "wy_el_real" };
const elSub = (s: string): string => `<span class="wy-sub">${elEsc(s)}</span>`;
const elBtn = (look: ElLook, act: string, word: string, kind: "primary" | "secondary" = "secondary", extra = ""): string => `<button type="button" class="${look.btn[kind]}" data-act="el:${elEsc(act)}"${extra}>${elEsc(word)}</button>`;

/** The yes page: who asks and who runs it, why, each fact with what would be given, and where the person goes next. A fact the app does not need starts
 *  off. Someone who said yes to all of it before goes on with one tap, and still sees what the app gets. */
export function elYesHtml(look: ElLook, x: ElShown, picked: ReadonlySet<string>): string {
  const t = look.t, fact = (f: ElShown["facts"][number]): string => {
    const what = `<span class="wy-main"><span class="wy-nm">${elEsc(t(EL_WORDS[f.fact]!))}</span>${f.value ? `<span class="wy-sub" data-names="off"><bdi>${elEsc(f.value)}</bdi></span>` : EL_CHECKED.includes(f.fact) ? elSub(t("wy_el_unchecked")) : ""}</span>`;
    return `<li>${x.again ? what : f.needed ? `${what}${elSub(t("wy_el_needed"))}` : `<label class="wy-check wy-el"><input type="checkbox" data-act="el:pick:${elEsc(f.fact)}"${picked.has(f.fact) ? " checked" : ""}>${what}</label>`}</li>`;
  };
  const as = x.workspaces.length ? `<div class="wy-field"><label for="elAs">${elEsc(t("wy_el_as"))}</label><select id="elAs" data-in="el:as" data-order="fixed" data-why="most_used"><option value="">${elEsc(t("wy_el_me"))}</option>${x.workspaces.map((w) => `<option value="${elEsc(w.id)}"${w.id === x.as ? " selected" : ""}>${elEsc(w.name)}</option>`).join("")}</select>${x.as ? `<p class="wy-sub">${elEsc(t("wy_el_org"))}</p>` : ""}</div>` : "";
  return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(t("wy_el_title", { app: x.app }))}</h1>
    <p class="wy-sub"><span data-names="off">${elEsc(t("wy_el_run", { name: x.company }))}</span> · <bdi dir="ltr">${elEsc(x.goesTo)}</bdi>${x.teamOnly ? "" : ` · ${elEsc(t("wy_el_looked"))}`}</p>
    <p class="wy-preview"><span data-names="off"><bdi>${elEsc(x.me.name)}</bdi></span> <span class="wy-handle" dir="ltr">@${elEsc(x.me.username)}</span></p>${as}
    ${x.again ? `<p class="wy-note">${elEsc(t("wy_el_before"))}</p>` : `<h2>${elEsc(t("wy_el_why"))}</h2><p class="wy-note" data-names="off" dir="auto">${elEsc(x.purpose)}</p>`}
    <h2>${elEsc(t("wy_el_gets", { app: x.app }))}</h2><ul class="wy-rows">${x.facts.map(fact).join("")}</ul>${x.hide === undefined || x.again ? "" : `<label class="wy-check"><input type="checkbox" data-act="el:hide"${x.hide ? " checked" : ""}><span class="wy-main"><span class="wy-nm">${elEsc(t("wy_el_hide"))}</span>${elSub(t("wy_el_hide_how", { app: x.app }))}</span></label>`}
    <p class="wy-note">${elEsc(t("wy_el_never"))}</p>${x.stays ? `<p class="wy-note">${elEsc(t("wy_el_stays"))}</p>` : ""}${x.teamOnly ? `<p class="wy-note"><strong>${elEsc(t("wy_el_team"))}</strong></p>` : ""}
    <div class="wy-btns">${elBtn(look, "no", t("wy_not_now"))}${x.rule ? "" : elBtn(look, "yes", x.again ? t("wy_el_again", { name: x.me.name }) : t("wy_el_yes"), "primary", " data-wait")}</div>
    ${x.rule ? `<p class="wy-note"><strong>${elEsc(t(x.rule === "device" ? "wy_el_rule_device" : "wy_el_rule_country"))}</strong></p>` : ""}<p class="wy-sub">${elEsc(t("wy_el_back", { site: x.goesTo }))}</p></div></div>`;
}
/** Opened inside another app's window, where that app could read what is typed: nothing can be typed here, only the way out is shown. */
export function elInsideHtml(look: ElLook): string { return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(look.t("wy_el_inside"))}</h1></div></div>`; }
/** The apps the person signs in to: what each gets, when it was used, and what can be done about it; then what stopped apps said about the person's data. */
/** Why a person reports an app (catalog hub reports), in the order of the menu. */
export const EL_REASONS = [["unsafe", "wy_el_r_unsafe"], ["misleads", "wy_el_r_misleads"], ["too_much_data", "wy_el_r_data"], ["does_not_work", "wy_el_r_broken"], ["other", "pc_r_other"]] as const;
export function elAppsHtml(look: ElLook, apps: readonly ElApp[], stopped: readonly ElStopped[], stopWord: string, asking = ""): string {
  const t = look.t, id = (a: ElApp): string => `${a.app}${a.org ? `|${a.org}` : ""}`;
  const row = (a: ElApp): string => `<li class="wy-ask"><span class="wy-main"><span class="wy-nm" data-names="off">${elEsc(a.name)}${a.org ? ` · ${elEsc(a.org)}` : ""}</span><span class="wy-sub" data-names="off">${elEsc(t("wy_el_run", { name: a.company }))}</span>${elSub(a.facts.map((f) => t(EL_WORDS[f]!)).join(" · "))}${elSub(`${t("wy_el_used", { when: a.last })} · ${t("wy_el_since", { when: a.since })}`)}${a.leaves ? `<span class="wy-sub"><strong>${elEsc(t("wy_el_leaves", { when: a.leaves }))}</strong></span>` : ""}${a.ends ? `<span class="wy-sub"><strong>${elEsc(t("wy_el_unused", { when: a.ends }))}</strong></span>` : ""}</span>
    <span class="wy-links">${a.ends ? elBtn(look, `keep:${id(a)}`, t("wy_el_keep"), "primary") : ""}${elBtn(look, `stop:${id(a)}`, stopWord)}${elBtn(look, `out:${id(a)}`, t("wy_el_out"))}${a.mail ? elBtn(look, `mail:${id(a)}`, t(a.mail === "on" ? "wy_el_mail_off" : "wy_el_mail_on")) : ""}${elBtn(look, `report:${a.app}`, t("wy_el_report"), "secondary", ` aria-expanded="${asking === a.app}"`)}</span>${asking === a.app ? `<div class="wy-field wy-el-why" role="group" aria-label="${elEsc(t("pc_report_why"))}"><p class="wy-nm">${elEsc(t("pc_report_why"))}</p><div class="wy-links">${EL_REASONS.map(([r, w]) => elBtn(look, `why:${a.app}|${r}`, t(w))).join("")}</div></div>` : ""}</li>`;
  const gone = stopped.length ? `<ul class="wy-rows">${stopped.map((x) => `<li><span class="wy-main"><span class="wy-nm" data-names="off">${elEsc(x.name)}</span>${elSub(t(`wy_el_${x.state}`))}</span></li>`).join("")}</ul>` : "";
  return `<h2 class="wy-el-head">${elEsc(t("wy_el_apps"))}</h2>${apps.length ? `<ul class="wy-rows">${apps.map(row).join("")}</ul>` : `<p class="wy-note">${elEsc(t("wy_el_none"))}</p>`}${gone}
    <div class="wy-btns wy-el-more">${apps.length ? "" : elBtn(look, "show", t("wy_el_show"))}${elBtn(look, "code", t("wy_el_code_title"))}</div>`;
}
/** Before an account is closed: the apps that depend on it, so nobody is locked out of them by surprise. */
export function elClosingHtml(look: ElLook, apps: readonly ElApp[]): string {
  return apps.length ? `<p class="wy-note">${elEsc(look.t("wy_el_closing"))}</p><ul class="wy-list">${apps.map((a) => `<li data-names="off">${elEsc(a.name)}</li>`).join("")}</ul>` : "";
}
/** The person's phone while another screen waits: the code first, then who asks, on which screen, and the number that proves the screen is theirs. */
export function elCodeHtml(look: ElLook, x: ElCode): string {
  const t = look.t, q = x.ask, sample = x.sample ? `<div class="wy-codes"><p class="wy-sub"><span data-names="off">${elEsc(x.sample.screen)}</span> <span class="wy-sample">${elEsc(t("wy_sample"))}</span></p><p class="wy-code" dir="ltr">${elEsc(x.sample.code)}</p><p class="wy-code" dir="ltr">${elEsc(x.sample.number)}</p></div>` : "";
  const body = q ? `<p>${elEsc(t("wy_el_code_ask", { app: q.app, screen: q.screen }))}</p><p class="wy-note" data-names="off">${elEsc(q.purpose)}</p>
    <h2>${elEsc(t("wy_el_gets", { app: q.app }))}</h2><ul class="wy-rows">${q.facts.map((f) => `<li><span class="wy-main"><span class="wy-nm">${elEsc(t(EL_WORDS[f.fact]!))}</span><span class="wy-sub" data-names="off"><bdi>${elEsc(f.value)}</bdi></span></span></li>`).join("")}</ul>
    <p class="wy-note"><strong>${elEsc(t("wy_el_mine"))}</strong></p><h2>${elEsc(t("wy_el_number"))}</h2><div class="wy-btns wy-el-num">${q.numbers.map((n) => `<button type="button" class="${look.btn.primary}" data-act="el:number:${elEsc(n)}" data-wait>${elEsc(n)}</button>`).join("")}</div>`
    : `<div class="wy-field"><label for="wyElCode">${elEsc(t("wy_el_code_in"))}</label><input class="text" id="wyElCode" data-in="el:code" data-sensitive dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" value="${elEsc(x.typed)}" aria-describedby="wyElCode-msg"></div>`;
  return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(t("wy_el_code_title"))}</h1>${body}${sample}<div class="wy-btns"><button type="button" class="${look.btn.secondary}" data-act="el:codeno">${elEsc(t("wy_not_now"))}</button>${q ? "" : `<button type="button" class="${look.btn.primary}" data-act="el:codenext" data-wait>${elEsc(t("wy_next"))}</button>`}</div></div></div>`;
}
