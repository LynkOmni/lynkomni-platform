// The storage part's second half, only on pages that keep other people's words (ts/src/storage.ts is the first; both follow
// catalog/storage.v1.json). Words that belong to someone are kept sealed: AES-GCM with a key that this device makes itself, that no page can read out and that
// never leaves the device (register item device_key). The person's own id is sealed in, so nobody else on the device opens it.
import { flushKept, inStore, keepValue, keptValue, storageItemFor } from "./storage.js";
const ST_KEY_DB = "lynkomni-key";
let stSealKey = null;
export const newSealKey = async () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
export async function sealText(key, who, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), e = new TextEncoder(), sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: e.encode(who) }, key, e.encode(text)));
    let s = "";
    for (const b of [...iv, ...sealed])
        s += String.fromCharCode(b);
    return btoa(s);
}
/** The words, or null when another person, another device or anyone's change makes them unreadable. */
export async function openText(key, who, sealed) {
    try {
        const b = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
        return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: new TextEncoder().encode(who) }, key, b.slice(12)));
    }
    catch {
        return null;
    }
}
/** This device's own key: made once, on first need. Null where the browser cannot keep one; then nothing is written. */
function stDeviceKey() {
    return (stSealKey ??= (async () => {
        try {
            if (typeof indexedDB === "undefined" || !storageItemFor("indexed_db", ST_KEY_DB))
                return null;
            const made = await newSealKey(), db = await new Promise((ok, no) => { const r = indexedDB.open(ST_KEY_DB, 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
            const key = await new Promise((ok, no) => { const x = db.transaction("k", "readwrite"), s = x.objectStore("k"), g = s.get("device"); let k = made; g.onsuccess = () => { if (g.result)
                k = g.result;
            else
                s.put(made, "device"); }; x.oncomplete = () => ok(k); x.onerror = () => no(x.error); });
            db.close();
            return key;
        }
        catch {
            stSealKey = null;
            return null;
        }
    })());
}
/** Keeps words sealed, at once. False when this device could not keep them (they are never written unsealed). */
export async function keepSealed(key, who, text) {
    const k = await stDeviceKey();
    if (!k)
        return false;
    const v = await sealText(k, who, text);
    keepValue(key, v);
    flushKept();
    return inStore(key);
}
/** Sealed words kept earlier. What cannot be opened any more is forgotten; where the device's key cannot be reached it is left alone. */
export async function keptSealed(key, who) {
    const v = keptValue(key);
    if (v === null)
        return null;
    const k = await stDeviceKey();
    if (!k)
        return null;
    const t = await openText(k, who, v);
    if (t === null) {
        keepValue(key, null);
        flushKept();
    }
    return t;
}
