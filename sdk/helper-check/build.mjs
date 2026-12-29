// Packs helper-check.mjs into one file: node sdk/helper-check/build.mjs (--check says when it is out of date).
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { publish } from "../pack.mjs";
publish(dirname(fileURLToPath(import.meta.url)), "helper-proof", "helper-check.mjs", "helperproof.js");
