import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { signUpNext, signUpSteps, outsideShown, emailNeedsCode, providerName, mayStartSignUp, ageCheck, ageBlocked, legalNameProblem, basicPhoneAllows, identifierKind, signInWays, extraChecks, sentCodeValid, offlineSignIn, unusual, countryAllowed, oldDevice, sessionHours, antiPhishingProblem, backupCodesLeftNote, checkup, recoveryWays, neverAllowed, restrictedAfterRecovery, contactsConfirmed, contactsProblem, toStrongest, mayReset, ownerCheckNeeded, ownerCheckMethod, ownerPayer, ownerCheckOutcome, ownerMatchValid, } from "../src/waysin.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/ways-in.v1.json`, "utf8"));
test("sign-up, sign-in, protections, recovery and resets agree with the Python reference (section 4C points 3 and 5)", () => {
    for (const c of V.sign_up_next)
        assert.equal(signUpNext(c.done), c.expect, JSON.stringify(c.done));
    for (const c of V.sign_up_steps)
        assert.deepEqual(signUpSteps(c.a), c.expect, String(c.a));
    for (const c of V.sign_up_next_start)
        assert.equal(signUpNext(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.outside_shown)
        assert.equal(outsideShown(c.a), c.expect, c.a);
    for (const c of V.email_needs_code)
        assert.equal(emailNeedsCode(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.provider_name)
        assert.deepEqual(providerName(c.a[0], c.a[1], c.a[2]), c.expect, JSON.stringify(c.a));
    for (const c of V.may_start)
        assert.deepEqual(mayStartSignUp(c.a[0], c.a[1], c.a[2]), c.expect, JSON.stringify(c.a));
    for (const c of V.age_check)
        assert.equal(ageCheck(c.a[0], c.a[1], c.a[2], c.a[3], c.a[4]), c.expect, JSON.stringify(c.a));
    for (const c of V.age_blocked)
        assert.equal(ageBlocked(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.legal_name)
        assert.equal(legalNameProblem(c.a), c.expect, c.a);
    for (const c of V.basic)
        assert.equal(basicPhoneAllows(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.identifier)
        assert.equal(identifierKind(c.a), c.expect, c.a);
    for (const c of V.sign_in_ways)
        assert.deepEqual(signInWays(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.extra)
        assert.deepEqual(extraChecks(c.a), c.expect, JSON.stringify(c.a));
    for (const c of V.code_valid)
        assert.equal(sentCodeValid(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
    for (const c of V.offline)
        assert.deepEqual(offlineSignIn(c.a[0], c.a[1], c.a[2]), c.expect, JSON.stringify(c.a));
    for (const c of V.owner_needed)
        assert.equal(ownerCheckNeeded(c.a), c.expect, c.a);
    for (const c of V.owner_method)
        assert.equal(ownerCheckMethod(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
    for (const c of V.owner_payer)
        assert.equal(ownerPayer(c.a), c.expect, c.a);
    for (const c of V.owner_outcome)
        assert.deepEqual(ownerCheckOutcome(c.a[0], c.a[1], c.a[2]), c.expect, JSON.stringify(c.a));
    for (const c of V.owner_valid)
        assert.equal(ownerMatchValid(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
    for (const c of V.unusual)
        assert.deepEqual(unusual(c.a[0], c.a[1], c.a[2]), c.expect, JSON.stringify(c.a));
    for (const c of V.country)
        assert.equal(countryAllowed(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.old_device)
        assert.equal(oldDevice(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.session_hours)
        assert.equal(sessionHours(c.a), c.expect);
    for (const c of V.word)
        assert.equal(antiPhishingProblem(c.a), c.expect, c.a);
    for (const c of V.codes_left)
        assert.equal(backupCodesLeftNote(c.a), c.expect, String(c.a));
    for (const c of V.checkup)
        assert.deepEqual(checkup(c.a), c.expect, JSON.stringify(c.a));
    for (const c of V.recovery_ways)
        assert.deepEqual(recoveryWays(c.a), c.expect, JSON.stringify(c.a));
    for (const c of V.never)
        assert.equal(neverAllowed(c.a), c.expect, c.a);
    for (const c of V.restricted)
        assert.equal(restrictedAfterRecovery(c.a[0], c.a[1], c.a[2]), c.expect, JSON.stringify(c.a));
    for (const c of V.contacts_confirmed)
        assert.equal(contactsConfirmed(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V.contacts_problem)
        assert.equal(contactsProblem(c.a), c.expect, JSON.stringify(c.a));
    for (const c of V.to_strongest)
        assert.equal(toStrongest(c.a), c.expect, String(c.a));
    for (const c of V.may_reset)
        assert.deepEqual(mayReset(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
});
test("display names and the legal name's uses agree with the Python reference (REAL NAME UPDATE 103)", async () => {
    const W = await import("../src/waysin.js");
    const V2 = JSON.parse(readFileSync(new URL("../../../contract/vectors/ways-in.v1.json", import.meta.url).pathname, "utf8"));
    for (const c of V2.display_name) {
        assert.equal(W.displayNameProblem(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
        assert.equal(W.displayNameTidy(c.a[0]), c.tidy, JSON.stringify(c.a));
    }
    for (const c of V2.display_start)
        assert.equal(W.displayNameStart(c.a), c.expect, c.a);
    for (const c of V2.display_change)
        assert.equal(W.displayChangeAllowed(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V2.was_called)
        assert.equal(W.wasCalled(c.a[0], c.a[1]), c.expect, JSON.stringify(c.a));
    for (const c of V2.legal_uses)
        assert.deepEqual(W.legalNameUse(c.a), c.expect, c.a);
});
test("passwords and the step-up agree with the Python reference (PASSWORD UPDATE 107)", async () => {
    const W = await import("../src/waysin.js");
    const V3 = JSON.parse(readFileSync(new URL("../../../contract/vectors/ways-in.v1.json", import.meta.url).pathname, "utf8"));
    for (const c of V3.password_check)
        assert.deepEqual(W.passwordCheck(c.a[0], c.a[1], c.a[2], c.a[3], c.a[4]), c.expect, JSON.stringify(c.a));
    for (const c of V3.password_length)
        assert.equal(W.passwordLength(c.a), c.expect, c.a);
    for (const c of V3.password_wait)
        assert.equal(W.passwordWait(c.a), c.expect, String(c.a));
    for (const c of V3.step_up_needed)
        assert.equal(W.stepUpNeeded(c.a), c.expect, c.a);
    for (const c of V3.step_up_options)
        assert.deepEqual(W.stepUpOptions(c.a), c.expect, JSON.stringify(c.a));
    for (const c of V3.step_up_valid)
        assert.equal(W.stepUpValid(c.a[0], c.a[1], c.a[2], c.a[3]), c.expect, JSON.stringify(c.a));
    for (const c of V3.two_factor_off)
        assert.equal(W.twoFactorOffAllowed(c.a), c.expect, String(c.a));
});
