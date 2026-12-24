// Packs check-vote.mjs into one file: node sdk/vote-check/build.mjs (--check says when it is out of date).
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { publish } from "../pack.mjs";
publish(dirname(fileURLToPath(import.meta.url)), "vote-check", "check-vote.mjs", "votecheck.js");
