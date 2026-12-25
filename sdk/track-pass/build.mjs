// Packs track-pass.mjs into one file: node sdk/track-pass/build.mjs (--check says when it is out of date).
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { publish } from "../pack.mjs";
publish(dirname(fileURLToPath(import.meta.url)), "tracking-pass", "track-pass.mjs", "trackpass.js");
