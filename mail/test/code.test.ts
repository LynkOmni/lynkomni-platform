import { test } from "node:test";
import assert from "node:assert/strict";
import { codeIn, typed } from "../src/code.js";

const YES: [string, string, string][] = [
  ["Your verification code", "Hello,\n\nYour verification code is 482913. It works for 10 minutes.\n", "482913"], ["Sign in", "Use this code to sign in:\n\n739 204\n\nIf this wasn't you, call +44 20 7946 0958.", "739 204"], ["482 913 is your code", "Enter the code to go on. © 2026 Shop Ltd, 1200 Main Street", "482 913"], ["Security alert", "G-552817 is your verification code.", "G-552817"], ["Log in to Forum", "Your one-time password\n\nK7QM2P\n\nNever share it.", "K7QM2P"], ["Device check", "Enter this code: 4821", "4821"], ["Account", "Your login code is ABCD-1F34", "ABCD-1F34"],
  ["Código de verificación", "Tu código de verificación es 903112", "903112"], ["Connexion", "Votre code de connexion : 118 204", "118 204"], ["Anmeldung", "Ihr Bestätigungscode lautet 550123.", "550123"], ["Код", "Ваш код подтверждения: 77120", "77120"], ["验证码", "您的验证码是 663201，5分钟内有效。", "663201"], ["認証コード", "認証コード：204817", "204817"], ["رمز التحقق", "رمز التحقق الخاص بك هو ٤٨٢٩١٣", "482913"], ["OTP", "Your OTP is कोड ४८२९१३", "482913"], ["Msimbo", "Msimbo wako ni 220914", "220914"], ["Mã xác minh", "Mã xác minh của bạn là 310877", "310877"],
];
const NO: [string, string][] = [
  ["Winter sale", "Use code WINTER25 for 25% off. Your discount code: 482913"], ["Order 482913", "Your order number is 482913. It arrives on 12.01.2027."], ["Minutes of 2026", "The postal code is 10115 and the area code 0302."], ["Lunch?", "See you at 1230, table 4821."], ["Dress code", "Black tie. Call 07700 900123."], ["Invoice", "Total $4821.50 due 2026"], ["Error code", "The error code was 500123 again."], ["Hello", "I read your code yesterday. It has 1200 lines and version 2.0.1 works."],
];
test("sign-in codes are found in many languages, and only where one stands", () => { for (const [s, w, c] of YES) assert.equal(codeIn(s, w), c, s); for (const [s, w] of NO) assert.equal(codeIn(s, w), "", `${s}: ${codeIn(s, w)}`); });
test("what is copied can be typed as it is, and hostile text costs no time", () => { assert.equal(typed("482 913"), "482913"); assert.equal(typed("482-913"), "482913"); assert.equal(typed("ABCD-1F34"), "ABCD-1F34"); const t = performance.now(); codeIn("code ".repeat(400), "code 1".repeat(5000)); codeIn("verification ".repeat(500), "one-time ".repeat(900)); codeIn("", "A1".repeat(2000)); assert.ok(performance.now() - t < 200, `${performance.now() - t}`); });
