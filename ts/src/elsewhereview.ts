/** Continue with LynkOmni on the person's side (build section 11; rules identity/elsewhere.py): the page where they say yes, and the list of apps they
 *  sign in to. Words live in web/waysin (prefix wy_el_). No DOM here: functions return HTML, the host binds data-act="el:...". */
export interface ElLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; btn: { primary: string; secondary: string } }
export interface ElShown { app: string; purpose: string; goesTo: string; teamOnly: boolean; /** The person's own display name and username. */ me: { name: string; username: string }; facts: readonly { fact: string; needed: boolean; value: string }[] }
export interface ElApp { app: string; name: string; facts: readonly string[]; since: string }
const elEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EL_WORDS: Record<string, string> = { name: "wy_el_name", username: "wy_el_username", email: "wy_el_email", language: "wy_el_language", adult: "wy_el_adult" };

/** The yes page: who asks, why, each fact with what would be given, and where the person goes next. A fact the app does not need starts off. */
export function elYesHtml(look: ElLook, x: ElShown, picked: ReadonlySet<string>): string {
  const t = look.t, fact = (f: ElShown["facts"][number]): string => {
    const what = `<span class="wy-main"><span class="wy-nm">${elEsc(t(EL_WORDS[f.fact]!))}</span>${f.value ? `<span class="wy-sub" data-names="off"><bdi>${elEsc(f.value)}</bdi></span>` : ""}</span>`;
    return `<li>${f.needed ? `${what}<span class="wy-sub">${elEsc(t("wy_el_needed"))}</span>` : `<label class="wy-check wy-el"><input type="checkbox" data-act="el:pick:${elEsc(f.fact)}"${picked.has(f.fact) ? " checked" : ""}>${what}</label>`}</li>`;
  };
  return `<div class="wy-auth-wrap"><div class="wy wy-auth"><h1>${elEsc(t("wy_el_title", { app: x.app }))}</h1>
    <p class="wy-preview"><span data-names="off"><bdi>${elEsc(x.me.name)}</bdi></span> <span class="wy-handle" dir="ltr">@${elEsc(x.me.username)}</span></p>
    <p class="wy-note" data-names="off">${elEsc(x.purpose)}</p>
    <h2>${elEsc(t("wy_el_gets", { app: x.app }))}</h2><ul class="wy-rows">${x.facts.map(fact).join("")}</ul>
    <p class="wy-note">${elEsc(t("wy_el_never"))}</p>${x.teamOnly ? `<p class="wy-note"><strong>${elEsc(t("wy_el_team"))}</strong></p>` : ""}
    <div class="wy-btns"><button type="button" class="${look.btn.secondary}" data-act="el:no">${elEsc(t("wy_not_now"))}</button><button type="button" class="${look.btn.primary}" data-act="el:yes" data-wait>${elEsc(t("wy_el_yes"))}</button></div>
    <p class="wy-sub">${elEsc(t("wy_el_back", { site: x.goesTo }))}</p></div></div>`;
}
/** The apps the person signs in to: what each gets, since when, and Stop. */
export function elAppsHtml(look: ElLook, apps: readonly ElApp[], stopWord: string): string {
  const t = look.t;
  return `<h2 class="wy-el-head">${elEsc(t("wy_el_apps"))}</h2>${apps.length ? `<ul class="wy-rows">${apps.map((a) => `<li><span class="wy-main"><span class="wy-nm" data-names="off">${elEsc(a.name)}</span><span class="wy-sub">${a.facts.map((f) => elEsc(t(EL_WORDS[f]!))).join(" · ")}</span><span class="wy-sub">${elEsc(a.since)}</span></span><button type="button" class="${look.btn.secondary}" data-act="el:stop:${elEsc(a.app)}">${elEsc(stopWord)}</button></li>`).join("")}</ul>`
    : `<p class="wy-note">${elEsc(t("wy_el_none"))}</p><div class="wy-btns"><button type="button" class="${look.btn.secondary}" data-act="el:show">${elEsc(t("wy_el_show"))}</button></div>`}`;
}
