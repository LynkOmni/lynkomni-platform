/** Makes CruxMail's page: node cruxmail/build.mjs [frame of a preview] [--live]. The screens come from mail/app; the name, the logo and the colours come from here. --live also makes the files beside the page. */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const here = import.meta.dirname; execFileSync(process.execPath, [join(here, "../mail/app/build.mjs"), join(here, "vendor/cruxmail"), "CruxMail", ...process.argv.slice(2), "--own", "--with=cruxmail/page", "--to=cruxmail/dist/page"], { stdio: "inherit" });
