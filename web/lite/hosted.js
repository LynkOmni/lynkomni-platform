"use strict";
/* Only the hosted Lite web app has this: it gets its own files, from its own address (the page safety policy allows no other). */
globalThis.lynkFile = (file) => fetch(file);
