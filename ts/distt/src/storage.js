// Everything a LynkOmni page keeps on the device (COOKIE UPDATE, owner 2026-11-29, master blueprint 99; catalog/storage.v1.json).
// This is the only code that touches browser storage: every other part asks keptValue() and keepValue(). A key that is not in the register is
// never written (it lives in memory for this visit and is counted in refusedKeys()). Settings are read once, before the first
// screen, and written when the page is idle; a value over its item's size, or a full or blocked store, stays in memory for this
// visit. Clear my settings removes only the person's own choices, never drafts, queued records or sign-in.
import { STORAGE } from "./storage.generated.js";
const ST_ITEMS = STORAGE.items;
const ST_BUDGET = STORAGE.budgets;
const stMatches = (pattern, key) => (pattern.endsWith("*") ? key.startsWith(pattern.slice(0, -1)) : key === pattern);
/** The register item a kept key belongs to, or null (the shared vectors in contract/vectors/storage.v1.json). */
export function storageItemFor(place, key) {
    return ST_ITEMS.find((i) => i.place === place && stMatches(i.key, key)) ?? null;
}
const stLocal = () => { try {
    return typeof localStorage === "undefined" ? null : localStorage;
}
catch {
    return null;
} };
const stMemory = new Map(); // this visit's values: what the store refused, and writes still waiting
const stPending = new Set();
const stRefused = new Set();
let stTimer = null;
const stBytes = (s) => new TextEncoder().encode(s).length;
/** A kept value: what this visit changed first, then the device's store. */
export function keptValue(key) {
    if (stMemory.has(key))
        return stMemory.get(key) ?? null;
    try {
        return stLocal()?.getItem(key) ?? null;
    }
    catch {
        return null;
    }
}
/** Keep (or with null, forget) a value. It is written when the page is idle, at the latest after write_latest_ms, and at once when the
 *  page is hidden. */
export function keepValue(key, value) {
    stMemory.set(key, value);
    const it = storageItemFor("local_storage", key);
    if (!it) {
        stRefused.add(key);
        return;
    } // not in the register: this visit only
    if (value !== null && stBytes(value) > it.max_bytes)
        return; // over its size: this visit only
    stPending.add(key);
    stSchedule();
}
function stSchedule() {
    if (stTimer !== null)
        return;
    const run = () => { stTimer = null; flushKept(); };
    const idle = globalThis.requestIdleCallback;
    stTimer = setTimeout(() => (idle ? idle(run, { timeout: ST_BUDGET.write_latest_ms }) : run()), ST_BUDGET.write_after_idle_ms);
}
/** Writes every waiting value now (the page calls it when hidden). A full store keeps the rest in memory; nothing kept is cleared to
 *  make room. */
export function flushKept() {
    const s = stLocal();
    for (const key of [...stPending]) {
        stPending.delete(key);
        const v = stMemory.get(key) ?? null;
        try {
            if (!s)
                continue;
            if (v === null) {
                s.removeItem(key);
                stMemory.delete(key);
                continue;
            }
            if (stUsed(s) - stBytes(s.getItem(key) ?? "") + stBytes(v) > ST_BUDGET.local_storage_bytes)
                continue;
            s.setItem(key, v);
            stMemory.delete(key);
        }
        catch { /* full or blocked: it stays in memory for this visit */ }
    }
}
function stUsed(s) {
    let n = 0;
    for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k && storageItemFor("local_storage", k))
            n += stBytes(k) + stBytes(s.getItem(k) ?? "");
    }
    return n;
}
/** How many bytes this device keeps for LynkOmni of one kind of the register (This device, ts/src/mydevice.ts). */
export function keptBytes(kind) {
    const s = stLocal();
    let n = 0;
    try {
        if (s)
            for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k && storageItemFor("local_storage", k)?.kind === kind)
                    n += stBytes(k) + stBytes(s.getItem(k) ?? "");
            }
    }
    catch { /* blocked store: nothing kept there */ }
    return n;
}
/** Clear my settings: removes every kept choice of the person (kind your_choice) on this device. Drafts, queued records and sign-in
 *  stay. Returns how many values were removed. */
export function clearMySettings() {
    const s = stLocal();
    let n = 0;
    stClearFiles();
    const mine = (k) => storageItemFor("local_storage", k)?.kind === "your_choice";
    for (const k of [...stMemory.keys()])
        if (mine(k)) {
            stMemory.delete(k);
            stPending.delete(k);
            n++;
        }
    try {
        if (s) {
            const keys = [];
            for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k && mine(k))
                    keys.push(k);
            }
            for (const k of keys) {
                s.removeItem(k);
                n++;
            }
        }
    }
    catch { /* blocked store: nothing kept there */ }
    return n;
}
/** The kept keys that begin with this, from the store and from this visit. */
export function keptKeys(prefix) {
    const s = stLocal(), out = new Set();
    try {
        if (s)
            for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k?.startsWith(prefix))
                    out.add(k);
            }
    }
    catch { /* blocked store */ }
    for (const [k, v] of stMemory)
        if (k.startsWith(prefix)) {
            if (v === null)
                out.delete(k);
            else
                out.add(k);
        }
    return [...out].sort();
}
/** Is the value really in the device's store (true), or only in this visit (false)? */
export const inStore = (key) => { try {
    return stLocal()?.getItem(key) === keptValue(key);
}
catch {
    return false;
} };
/** A visit on a shared screen ends (ts/src/visitend.ts): everything the device kept that is not its own goes, drafts included. Values that
 *  were only in memory go too. Returns how many values were removed. */
export function forgetVisit(own) {
    const s = stLocal(), theirs = (k) => !own.includes(storageItemFor("local_storage", k)?.id ?? ""), known = (k) => storageItemFor("local_storage", k) !== null;
    let n = 0;
    for (const k of [...stMemory.keys()])
        if (theirs(k)) {
            if (stMemory.get(k) !== null)
                n++;
            stMemory.delete(k);
            stPending.delete(k);
        }
    try {
        if (s) {
            const keys = [];
            for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k && known(k) && theirs(k))
                    keys.push(k);
            }
            for (const k of keys) {
                s.removeItem(k);
                n++;
            }
        }
    }
    catch { /* blocked store: nothing kept there */ }
    return n;
}
/** The free space this device still offers the page, in whole megabytes, when the browser says (light mode, ts/src/lite.ts). */
export async function freeSpace() {
    try {
        const e = await navigator.storage.estimate();
        return e.quota === undefined ? undefined : Math.floor((e.quota - (e.usage ?? 0)) / 1048576);
    }
    catch {
        return undefined;
    }
}
/** Removes every value of one register item from this device (the person deletes their recent searches, ts/src/mydata.ts). Returns how many. */
export function clearKept(id) {
    const s = stLocal(), mine = (k) => storageItemFor("local_storage", k)?.id === id;
    let n = 0;
    for (const k of [...stMemory.keys()])
        if (mine(k)) {
            stMemory.delete(k);
            stPending.delete(k);
            n++;
        }
    try {
        if (s) {
            const keys = [];
            for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k && mine(k))
                    keys.push(k);
            }
            for (const k of keys) {
                s.removeItem(k);
                n++;
            }
        }
    }
    catch { /* blocked store: nothing kept there */ }
    return n;
}
// ---- files a person keeps on this device (their own notification sounds, NOTICE): a small database, one for each register item -------
const stFiles = new Map(); // where the browser keeps no files, they hold for this visit
function stDb(id, mode, run) {
    const it = ST_ITEMS.find((i) => i.id === id && i.place === "indexed_db" && i.status === "in_use");
    if (!it) {
        stRefused.add(id);
        return Promise.reject(new Error(`${id} is not in catalog/storage.v1.json`));
    }
    return new Promise((ok, no) => {
        if (typeof indexedDB === "undefined") {
            no(new Error("no database"));
            return;
        }
        const open = indexedDB.open(it.key, 1);
        open.onupgradeneeded = () => open.result.createObjectStore("files");
        open.onerror = () => no(open.error);
        open.onsuccess = () => { try {
            const db = open.result, tx = db.transaction("files", mode), r = run(tx.objectStore("files"));
            tx.oncomplete = () => { db.close(); ok(r.result); };
            tx.onerror = tx.onabort = () => { db.close(); no(tx.error); };
        }
        catch (e) {
            no(e);
        } };
    });
}
const stMem = (id) => { let m = stFiles.get(id); if (!m)
    stFiles.set(id, (m = new Map())); return m; };
/** Keep a file on this device. False when the device would not keep it: it then holds for this visit only. bytes: its size. */
export async function keepFile(id, key, value, bytes) {
    const it = ST_ITEMS.find((i) => i.id === id);
    if (!it || bytes > it.max_bytes)
        return false;
    try {
        await stDb(id, "readwrite", (s) => s.put(value, key));
        stMem(id).delete(key);
        return true;
    }
    catch {
        stMem(id).set(key, value);
        return false;
    }
}
export async function keptFile(id, key) {
    if (stMem(id).has(key))
        return stMem(id).get(key);
    try {
        return (await stDb(id, "readonly", (s) => s.get(key))) ?? null;
    }
    catch {
        return null;
    }
}
export async function keptFileNames(id) {
    let had = [];
    try {
        had = (await stDb(id, "readonly", (s) => s.getAllKeys())).map(String);
    }
    catch { /* none kept here */ }
    return [...new Set([...had, ...stMem(id).keys()])];
}
export async function dropFile(id, key) {
    stMem(id).delete(key);
    try {
        await stDb(id, "readwrite", (s) => s.delete(key));
    }
    catch { /* nothing was kept */ }
}
/** Clear my settings, for the files: every database that is the person's own choice. */
function stClearFiles() {
    for (const i of ST_ITEMS)
        if (i.place === "indexed_db" && i.kind === "your_choice") {
            stFiles.delete(i.id);
            try {
                if (typeof indexedDB !== "undefined")
                    indexedDB.deleteDatabase(i.key);
            }
            catch { /* blocked store: nothing kept there */ }
        }
}
/** Keys a part tried to keep that are not in the register (never written; the tests fail on any). */
export const refusedKeys = () => [...stRefused];
if (typeof addEventListener === "function") {
    addEventListener("pagehide", () => flushKept());
    addEventListener("visibilitychange", () => { if (typeof document !== "undefined" && document.visibilityState === "hidden")
        flushKept(); });
}
