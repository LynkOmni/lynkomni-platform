import { test } from "node:test";
import assert from "node:assert/strict";
import { signUpHtml, signInHtml, recoverHtml, securityHtml, lostPhoneHtml, phoneOwnerHtml, waysStart, waysAct, waysInput } from "../src/waysview.js";
import type { WaysLook } from "../src/waysview.js";

let seed = 1;
const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const look: WaysLook = { t: (k) => k, icon: () => "", when: (s) => String(s), num: (n) => String(n), btn: { primary: "p", secondary: "s" },
  phoneField: (id) => `<phone id="${id}">`, emailField: (id) => `<email id="${id}">`, codeField: (id) => `<code id="${id}">` };

test("sign-up goes through the twelve steps in order, online only, with both codes", () => {
  const st = waysStart(0, rnd);
  st.online = false;
  assert.ok(/wy_offline_signup/.test(signUpHtml(look, st)));
  st.online = true;
  assert.ok(/wy:su:start:email/.test(signUpHtml(look, st)) && !/wy:su:out:google/.test(signUpHtml(look, st)), "the start choice; no outside buttons unless the host allows them");
  waysAct(st, "wy:su:start:email", rnd);
  assert.ok(/wy_step_country/.test(signUpHtml(look, st)));
  waysAct(st, "wy:su:next:country", rnd);
  waysAct(st, "wy:su:next:username", rnd);
  assert.deepEqual(st.su.done, ["country"], "a username in the right form first");
  waysInput(st, "wy:username", "@Grace.K", false); waysAct(st, "wy:su:next:username", rnd);
  waysAct(st, "wy:su:next:age", rnd);
  assert.deepEqual(st.su.done, ["country", "username"], "the age must be confirmed first");
  st.now = Date.UTC(2026, 10, 26, 12) / 1000;
  assert.ok(!/18/.test(signUpHtml(look, st)), "the neutral age gate never says the age needed");
  const type = (y: string, m: string, d: string): void => { waysInput(st, "wy:birth_y", y, false); waysInput(st, "wy:birth_m", m, false); waysInput(st, "wy:birth_d", d, false); };
  type("1990", "2", "30"); waysAct(st, "wy:su:next:age", rnd);
  assert.ok(st.su.ageWrong && /wy_birth_invalid/.test(signUpHtml(look, st)), "a date that does not exist is explained");
  const kid = waysStart(st.now, rnd); kid.su.start = "email"; kid.su.done = ["country", "username"];
  waysInput(kid, "wy:birth_y", String(new Date(st.now * 1000).getFullYear() - 10), false); waysInput(kid, "wy:birth_m", "1", false); waysInput(kid, "wy:birth_d", "1", false);
  waysAct(kid, "wy:su:next:age", rnd);
  assert.ok(kid.su.ageConfirm && /wy_birth_confirm/.test(signUpHtml(look, kid)), "Is this right? once before the check");
  waysAct(kid, "wy:su:age:yes", rnd);
  assert.deepEqual([kid.su.done, kid.su.birth.y, kid.su.ageRefusedAt], [["country", "username"], "", kid.now], "under age: the date is forgotten and the device is blocked");
  assert.ok(/wy_age_blocked/.test(signUpHtml(look, kid)) && !/wy:birth_y/.test(signUpHtml(look, kid)), "no retyping");
  kid.now += 30 * 86400;
  assert.ok(/wy_age_blocked/.test(signUpHtml(look, kid)), "no wait that ends by itself");
  waysAct(kid, "wy:su:age:id", rnd);
  assert.ok(/wy_age_id_sent/.test(signUpHtml(look, kid)), "only the partner's ID check can clear it");
  type("١٩٩٠", "5", "14"); waysAct(st, "wy:su:next:age", rnd);
  waysAct(st, "wy:su:age:change", rnd);
  assert.ok(!st.su.ageConfirm && st.su.birth.y === "1990", "Change it goes back to the boxes before confirming");
  waysAct(st, "wy:su:next:age", rnd); waysAct(st, "wy:su:age:yes", rnd);
  assert.deepEqual([st.su.ageOk, st.su.birth], [true, { d: "", m: "", y: "" }], "adult: only adult yes is kept, digits in any script");
  waysInput(st, "wy:legal", "R2D2", false); waysAct(st, "wy:su:next:legal_name", rnd);
  assert.ok(/wy_legal_no_digits/.test(signUpHtml(look, st)));
  waysInput(st, "wy:legal", "Grace Uwase", false); waysAct(st, "wy:su:next:legal_name", rnd);
  // REAL NAME UPDATE 103: the display name box starts with the given name and shows how others will see it, with the @username
  const dn = signUpHtml(look, st);
  assert.ok(/id="wyDisplay"[^>]*value="Grace"/.test(dn) && /wy_display_preview/.test(dn) && /@grace\.k/.test(dn));
  assert.ok(!/wyLatin/.test(dn), "the Latin spelling is offered only for a name in another script");
  waysInput(st, "wy:display", "Grace 0788123456", false); waysAct(st, "wy:su:next:display_name", rnd);
  assert.ok(/wy_display_contact/.test(signUpHtml(look, st)), "no phone number in a display name");
  waysInput(st, "wy:display", "أمل", false);
  assert.ok(/wyLatin/.test(signUpHtml(look, st)), "a name in another script may add a Latin spelling");
  waysInput(st, "wy:display", "Grace", false); waysAct(st, "wy:su:next:display_name", rnd);
  assert.ok(/<email id="wyEmail">/.test(signUpHtml(look, st)));
  for (const s of ["email", "email_code", "phone", "phone_code"]) waysAct(st, `wy:su:next:${s}`, rnd);
  waysInput(st, "wy:pw:su1", "copper kettle on a windy hill", false); waysInput(st, "wy:pw:su2", "copper kettle on a windy hill", false);
  waysAct(st, "wy:su:next:password", rnd); waysAct(st, "wy:su:next:passkey", rnd);
  const rec = signUpHtml(look, st);
  assert.equal((rec.match(/<li>/g) ?? []).length, 10, "ten backup codes, shown once");
  assert.equal(waysAct(st, "wy:su:next:recovery", rnd).event, "AccountCreated");
});

test("sign-in starts with three choices in the owner's order, each opening only its own field", () => {
  const st = waysStart(0, rnd);
  const first = signInHtml(look, st);
  const at = (v: string): number => first.indexOf(`wy:si:via:${v}`);
  assert.ok(at("email") > 0 && at("email") < at("username") && at("username") < at("phone"), "email, username, phone");
  assert.ok(!/wyWho|wy_who_is/.test(first), "no box and no guessing note before a choice");
  waysAct(st, "wy:si:via:email", rnd);
  assert.ok(/<email id="wyWhoEmail">/.test(signInHtml(look, st)) && !/<phone/.test(signInHtml(look, st)), "email opens only the email field");
  waysAct(st, "wy:si:via:none", rnd);
  waysAct(st, "wy:si:via:phone", rnd);
  assert.ok(/<phone id="wyWhoPhone">/.test(signInHtml(look, st)), "phone opens the phone field");
  waysAct(st, "wy:si:via:username", rnd);
  const u = signInHtml(look, st);
  assert.ok(/handle-at/.test(u) && /data-act="wy:si:who"[^>]*disabled/.test(u), "username opens the @ box, Next waits for typing");
});

test("sign-in offers the person's ways strongest first and an extra check when unusual", () => {
  const st = waysStart(0, rnd);
  waysAct(st, "wy:si:who", rnd);
  const html = signInHtml(look, st);
  assert.ok(html.indexOf("wy_way_passkey") < html.indexOf("wy_way_email_code"));
  st.si.unusual = ["new_country"];
  waysAct(st, "wy:si:way:passkey", rnd);
  assert.equal(st.si.step, "extra");
  assert.ok(/wy_unusual_new_country/.test(signInHtml(look, st)));
});

test("the hub shows never-allowed ways, locks first when someone else is in, and waits", () => {
  const st = waysStart(1000, rnd);
  assert.ok(/wy_never_security_questions/.test(recoverHtml(look, st)) && !/wy_never_password/.test(recoverHtml(look, st)));
  waysAct(st, "wy:rc:problem:someone_else", rnd);
  assert.ok(/wy_lock_first/.test(recoverHtml(look, st)));
  waysAct(st, "wy:rc:lock", rnd);
  assert.ok(/wy_way_backup_code/.test(recoverHtml(look, st)));
  assert.equal(waysAct(st, "wy:rc:start:email_and_phone", rnd).event, "RecoveryStarted");
  assert.ok(/wy_waiting/.test(recoverHtml(look, st)));
  assert.equal(waysAct(st, "wy:rc:cancel", rnd).event, "RecoveryCancelled");
  assert.ok(/wy_lost_done/.test(lostPhoneHtml(look, st)));
});

test("the security page lists what is missing and each part works", () => {
  const st = waysStart(0, rnd);
  assert.ok(/wy_check_recovery_contacts/.test(securityHtml(look, st)));
  waysAct(st, "wy:sec:fix:recovery_contacts", rnd);
  assert.equal(st.sec.contacts.length, 3);
  waysAct(st, "wy:sec:authsetup", rnd);
  assert.ok(/wyAuthCode/.test(securityHtml(look, st)));
  waysInput(st, "wy:word", "ab", false);
  assert.ok(/wy_word_too_short/.test(securityHtml(look, st)));
});

test("the phone owner card: consent first, every answer with its fix, the SIM change wait, the ID document path", () => {
  const st = waysStart(1_800_000_000, (n) => 0);
  const html = (): string => phoneOwnerHtml(look, st);
  assert.ok(/disabled data-why/.test(html()), "Check my number waits for the consent tick");
  assert.deepEqual(waysAct(st, "wy:po:check", () => 0), {}, "nothing is sent without consent");
  waysInput(st, "wy:poconsent", "", true);
  assert.deepEqual(waysAct(st, "wy:po:check", () => 0), { event: "PhoneOwnerCheckRequested" });
  assert.ok(html().includes("wy_po_sent") && html().includes("wy:po:answer:match"));
  waysAct(st, "wy:po:answer:partial", () => 0);
  assert.equal(st.po.state, "partial"); assert.ok(html().includes("wy:po:fix:check_spelling") && html().includes("wy:po:fix:id_document"));
  waysAct(st, "wy:po:fix:check_spelling", () => 0); assert.equal(st.po.state, "none"); assert.equal(st.po.consent, false, "a new check asks for consent again");
  waysInput(st, "wy:poconsent", "", true); waysAct(st, "wy:po:check", () => 0); waysAct(st, "wy:po:answer:sim", () => 0);
  assert.equal(st.po.state, "waiting"); assert.ok(html().includes("wy_po_wait"));
  st.po.state = "sent"; waysAct(st, "wy:po:answer:no_match", () => 0); assert.equal(st.po.state, "failed");
  assert.deepEqual(waysAct(st, "wy:po:fix:id_document", () => 0), { event: "IdentityCheckRequested" });
  assert.equal(st.po.method, "id_document"); assert.ok(html().includes("wy_po_id_doc") && !html().includes("wy:po:answer:"), "the ID document answer comes only from the partner");
  st.po.state = "sent"; st.po.method = "network"; waysAct(st, "wy:po:answer:match", () => 0); assert.equal(st.po.state, "confirmed");
  assert.ok(html().includes("wy_po_free") && html().includes("wy_po_who"), "the card says LynkOmni never pays and who does");
  assert.ok(!html().includes("wy_po_act_recovery"), "getting back in never uses a paid check");
});

test("the checkup asks for a working way to reach you and explains the hold", () => {
  const st = waysStart(1_800_000_000, () => 0);
  st.sec.reach = false;
  const html = securityHtml(look, st);
  assert.ok(html.includes("wy_check_reachable") && html.includes("wy:sec:fix:reachable"));
  assert.ok(html.includes("wy_hold_note"), "LynkOmni holds a change instead of texting");
  waysAct(st, "wy:sec:fix:reachable", () => 0);
  assert.ok(!securityHtml(look, st).includes("wy_check_reachable"));
});

test("Continue with Google, Microsoft and Apple: after or, in order, then Check your details, the phone code always", () => {
  const st = waysStart(0, rnd), o: WaysLook = { ...look, outside: true };
  const html = signUpHtml(o, st);
  const at = (id: string): number => html.indexOf(`wy:su:out:${id}`);
  assert.ok(html.indexOf("wy:su:start:phone") < html.indexOf("wy_or") && html.indexOf("wy_or") < at("google") && at("google") < at("microsoft") && at("microsoft") < at("apple"));
  assert.ok(!/wy:si:out/.test(signInHtml(look, st)), "never where the host does not allow them (shared staff devices, button phones)");
  waysAct(st, "wy:su:out:microsoft", rnd);
  assert.ok(/wy_at_provider/.test(signUpHtml(o, st)) && /wy_sample/.test(signUpHtml(o, st)), "the provider's page is a labelled sample");
  waysAct(st, "wy:out:pick:0", rnd);
  assert.equal(st.su.start, "microsoft");
  st.su.done = ["country", "username", "age"];
  const cd = signUpHtml(o, st);
  assert.ok(/wy_step_check_details/.test(cd) && /Ama Kwarteng/.test(cd) && /wy_email_code_next/.test(cd), "Microsoft's email always gets LynkOmni's code");
  waysAct(st, "wy:su:next:check_details", rnd);
  assert.ok(!st.su.done.includes("email_code"));
  st.pw.su1 = st.pw.su2 = "copper kettle on a windy hill";
  for (const s of ["email_code", "phone", "phone_code", "password", "passkey", "recovery"]) waysAct(st, `wy:su:next:${s}`, rnd);
  assert.ok(st.su.done.includes("password"));
  assert.ok(st.linked.includes("microsoft"));
  const g = waysStart(0, rnd); waysAct(g, "wy:su:out:google", rnd); waysAct(g, "wy:out:pick:0", rnd); g.su.done = ["country", "username", "age"];
  waysAct(g, "wy:su:next:check_details", rnd);
  assert.ok(g.su.done.includes("email_code"), "Google's verified email counts");
  const si = waysStart(0, rnd);
  waysAct(si, "wy:si:out:apple", rnd); waysAct(si, "wy:out:pick:0", rnd);
  assert.ok(/wy_out_not_linked/.test(signInHtml(o, si)) && si.si.step === "who", "never joined by email: no account uses it yet");
  waysAct(si, "wy:si:out:google", rnd);
  assert.deepEqual(waysAct(si, "wy:out:pick:0", rnd), { event: "SessionStarted" });
  const sec = waysStart(0, rnd);
  waysAct(sec, "wy:sec:out:apple", rnd);
  assert.ok(/wy_su_title/.test(securityHtml(o, sec)) && !sec.linked.includes("apple"), "the step-up card first: password, passkey or 2FA");
  assert.deepEqual(waysAct(sec, "wy:sec:outok:apple", rnd), { event: "OutsideSignInLinked" });
  assert.deepEqual(waysAct(sec, "wy:sec:out:google", rnd), {}); assert.deepEqual(waysAct(sec, "wy:sec:outok:google", rnd), { event: "OutsideSignInUnlinked" });
});

test("passwords: sign-up step, sign-in with waits, the step-up card with all three options (PASSWORD UPDATE 107)", () => {
  const st = waysStart(1000, rnd);
  st.su.start = "email"; st.su.done = ["country", "username", "age", "legal_name", "display_name", "email", "email_code", "phone", "phone_code"];
  let html = signUpHtml(look, st);
  assert.ok(/wy_step_password/.test(html) && /type="password"/.test(html) && /data-sensitive/.test(html) && !/placeholder=[^>]*wyPwsu"/.test(html));
  st.pw.su1 = "password123456789"; st.pw.su2 = "password123456789";
  waysAct(st, "wy:su:next:password", rnd);
  assert.ok(!st.su.done.includes("password") && /wy_pw_common/.test(signUpHtml(look, st)), "a common password is refused with its fix");
  st.pw.su1 = "copper kettle on a windy hill"; st.pw.su2 = "copper kettle on a windy hil";
  waysAct(st, "wy:su:next:password", rnd);
  assert.ok(/wy_pw_mismatch/.test(signUpHtml(look, st)));
  st.pw.su2 = "copper kettle on a windy hill";
  waysAct(st, "wy:su:next:password", rnd);
  assert.ok(st.su.done.includes("password") && st.pw.su1 === "", "kept only until it is set");
  assert.ok(/wy_not_now/.test(signUpHtml(look, st)), "the passkey is optional");
  waysAct(st, "wy:su:skip:passkey", rnd);
  assert.ok(st.su.done.includes("passkey"));
  // sign-in with the password: wrong tries wait, never a wipe
  const si = waysStart(1000, rnd); si.si.step = "ways";
  assert.ok(/wy_way_password/.test(signInHtml(look, si)));
  waysAct(si, "wy:si:way:password", rnd);
  assert.equal(si.si.step, "password");
  for (let i = 0; i < 5; i++) { si.pw.si = "not it at all"; waysAct(si, "wy:si:pw", rnd); }
  assert.ok(/wy_pw_wait/.test(signInHtml(look, si)));
  si.now += 301; si.pw.si = si.pw.known;
  assert.deepEqual(waysAct(si, "wy:si:pw", rnd), { event: "SessionStarted" });
  // the step-up card: always password, passkey and 2FA; any one is enough
  const sec = waysStart(1000, rnd);
  waysAct(sec, "wy:pw:change", rnd);
  html = securityHtml(look, sec);
  assert.ok(/wy_su_opt_password/.test(html) && /wy_su_opt_passkey/.test(html) && /wy_su_opt_two_factor/.test(html) && /wy_su_not_set/.test(html));
  waysAct(sec, "wy:su2:opt:two_factor", rnd);
  assert.ok(/wy_su_not_ready/.test(securityHtml(look, sec)), "2FA not set up: shown, with how to add it");
  waysAct(sec, "wy:su2:opt:password", rnd); sec.step!.typed = "wrong words";
  waysAct(sec, "wy:su2:go", rnd);
  assert.ok(/wy_su_wrong/.test(securityHtml(look, sec)));
  sec.step!.typed = sec.pw.known;
  const r = waysAct(sec, "wy:su2:go", rnd);
  assert.deepEqual(r.also, ["StepUpPassed"]); assert.ok(sec.pw.ch && !sec.step);
  sec.pw.ch!.p1 = sec.pw.ch!.p2 = "copper kettle on a windy hill";
  assert.deepEqual(waysAct(sec, "wy:pw:chset", rnd), { event: "PasswordChanged" });
  const pk = waysStart(1000, rnd); waysAct(pk, "wy:sec:codes", rnd); waysAct(pk, "wy:su2:opt:passkey", rnd);
  assert.deepEqual(waysAct(pk, "wy:su2:go", rnd), { event: "BackupCodesMade", also: ["StepUpPassed"] }, "a passkey is enough too");
  const tf = waysStart(1000, rnd); tf.sec.auth = "on"; tf.pw.meets = false;
  assert.ok(/wy_auth_off_needs_pw/.test(securityHtml(look, tf)), "2FA stays on while the password is short");
});
