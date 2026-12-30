/** Puts the group's own page into the app, with its words. */
import { OWN } from "../../mail/app/own.js"; import { EN } from "../../mail/app/words.js"; import { GroupPage } from "./group.js"; import { GP } from "./words.js";
Object.assign(EN, GP); OWN.page = { icon: "layers", title: GP.gp_title, open: (at, bag, ask, to) => { new GroupPage(at, bag, ask, to); } };
