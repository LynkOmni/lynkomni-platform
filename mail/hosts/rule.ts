/** LynkOmni's one password rule (catalog/ways-in.v1.json), handed to the sign-in of both hosts. */
import { passwordCheck } from "../../ts/src/waysin.js";
import type { PasswordRule } from "../src/signin.js";
export const lynkRule: PasswordRule = (password, personal, withSecond) => passwordCheck(password, null, personal, withSecond).problems;
