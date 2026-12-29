//! The one door the phone apps use: text in, text out, the same for Android (JNI) and iOS (C). `{"do": "track.read", "id": 1, ...}` answers
//! `{"ok": true, "is": ...}` or `{"ok": false, "why": "..."}`. A wrong question is answered, never a crash of the app.
use crate::crash::{Knock, Read};
use crate::find::Helper;
#[cfg(not(target_arch = "wasm32"))]
use crate::{device::{Device, Gift, Hello, Phone, Signed}, keys::PhoneKeys};
use crate::track::{Allowed, Recorder};
use crate::{location, mesh, send};
use serde_json::{from_value, json, Value};
use std::collections::BTreeMap;
use std::sync::{LazyLock, Mutex};

enum Thing {
    Track(Box<Recorder>),
    Knock(Knock),
    Find(Helper),
    #[cfg(not(target_arch = "wasm32"))]
    Mesh(Box<(PhoneKeys, Option<Device>)>),
}
#[derive(Default)]
struct Open { n: i64, all: BTreeMap<i64, Thing> }
static OPEN: LazyLock<Mutex<Open>> = LazyLock::new(Mutex::default);

type Out = Result<Value, String>;
fn no(why: &str) -> String { why.to_string() }
fn get<T: serde::de::DeserializeOwned>(q: &Value, k: &str) -> Result<T, String> { from_value(q[k].clone()).map_err(|_| format!("missing_or_wrong:{k}")) }
fn key(q: &Value, k: &str) -> Result<Vec<u8>, String> { hex::decode(get::<String>(q, k)?).map_err(|_| format!("missing_or_wrong:{k}")) }

pub fn call(text: &str) -> String {
    let out = std::panic::catch_unwind(|| serde_json::from_str::<Value>(text).map_err(|_| no("not_json")).and_then(|q| answer(&q))).unwrap_or_else(|_| Err(no("not_possible")));
    match out { Ok(is) => json!({"ok": true, "is": is}), Err(why) => json!({"ok": false, "why": why}) }.to_string()
}

fn answer(q: &Value) -> Out {
    let what: String = get(q, "do")?;
    if let Some(w) = what.strip_prefix("track.") { return track(w, q); }
    #[cfg(not(target_arch = "wasm32"))]
    if let Some(w) = what.strip_prefix("device.") { return device(w, q); }
    if let Some(w) = what.strip_prefix("find.") { return find(w, q); }
    if let Some(w) = what.strip_prefix("knock.") { return knock(w, q); }
    Ok(match what.as_str() {
        "mesh.called" => json!(hex::encode(mesh::called(&key(q, "key")?, &get::<String>(q, "device")?, get(q, "now")?))),
        "mesh.who" => json!(mesh::who_called(&key(q, "tag")?, &key(q, "key")?, &get::<Vec<String>>(q, "devices")?, get(q, "now")?)),
        "mesh.look" => json!(mesh::look(get(q, "open")?, get(q, "joined")?, get(q, "battery")?, get(q, "charging")?, get(q, "help")?)),
        "mesh.wait" => json!(mesh::wait_s(get(q, "failed")?, &get::<String>(q, "device")?)),
        "mesh.steps" => {
            let plan = mesh::plan_links(&get(q, "devices")?, &get::<Vec<(String, String, Vec<String>)>>(q, "near")?);
            let open: Vec<mesh::Open> = get::<Vec<(String, String, i64)>>(q, "open")?.into_iter().map(|(to, way, planned)| mesh::Open { to, way, planned }).collect();
            let s = mesh::steps(&get::<String>(q, "me")?, &open, &plan, get(q, "now")?);
            json!({"join": s.join, "keep": s.keep, "leave": s.leave})
        }
        "mesh.view" => json!(mesh::view(&get::<Vec<Value>>(q, "records")?)),
        "send.ways" => json!(send::ways(&get::<String>(q, "kind")?, &get::<Vec<String>>(q, "within")?).ok_or("never_without_a_network")?),
        "send.pack" => json!(hex::encode(send::pack(&key(q, "key")?, &get::<String>(q, "device")?, &get::<String>(q, "kind")?, &get::<Vec<Value>>(q, "points")?, get(q, "battery")?).ok_or("nothing_to_send")?)),
        "location.distance_mm" => json!(location::distance_mm(get(q, "a")?, get(q, "b")?)),
        "location.in_zone" => { let z = &q["zone"]; if !location::zone_problems(z).is_empty() { return Err(no("zone")); } json!(location::in_zone(get(q, "p")?, z)) }
        "location.trips" => { let kind: String = get(q, "kind")?; json!(location::trips(&location::join(&get::<Vec<Value>>(q, "fixes")?, &kind, get(q, "now")?, get(q, "keep_s")?).0, &kind)) }
        _ => return Err(no("not_known")),
    })
}

fn opened(t: Thing) -> Value { let mut o = OPEN.lock().unwrap_or_else(|e| e.into_inner()); o.n += 1; let id = o.n; o.all.insert(id, t); json!(id) }
fn with(q: &Value, f: impl FnOnce(&mut Thing) -> Out) -> Out {
    let id: i64 = get(q, "id")?;
    f(OPEN.lock().unwrap_or_else(|e| e.into_inner()).all.get_mut(&id).ok_or("not_open")?)
}
fn shut(q: &Value) -> Out { let id: i64 = get(q, "id")?; Ok(json!(OPEN.lock().unwrap_or_else(|e| e.into_inner()).all.remove(&id).is_some())) }

fn track(what: &str, q: &Value) -> Out {
    match what {
        "new" => return Recorder::new(&get::<String>(q, "device")?, &get::<String>(q, "subject")?, &get::<String>(q, "kind")?, &get::<String>(q, "tier")?).map(|r| opened(Thing::Track(Box::new(r)))).ok_or(no("never")),
        "open" => return Recorder::open(&get::<String>(q, "saved")?).map(|r| opened(Thing::Track(Box::new(r)))).ok_or(no("saved")),
        "close" => return shut(q),
        _ => {}
    }
    with(q, |t| {
        let Thing::Track(r) = t else { return Err(no("not_open")) };
        Ok(match what {
            "plan" => json!(r.plan()),
            "agree" => { r.agree(get(q, "yes")?); json!(r.plan()) }
            "shift" => { let on = get(q, "on")?; if !r.shift(on) { return Err(no("no_consent")); } json!(r.plan()) }
            "hold" => { r.hold(get(q, "owned")?, get(q, "share_on")?); json!(r.plan()) }
            "phone" => { r.phone(get::<Allowed>(q, "allowed")?, get(q, "open")?); json!(r.plan()) }
            "read" => json!(r.read(&q["reading"], get(q, "now")?)?),
            "battery" => json!(r.battery(get(q, "percent")?, get(q, "now")?)),
            "help" => json!(r.help(get(q, "now")?, Some(&q["reading"]).filter(|v| v.is_object()))),
            "help_over" => { r.help_over(); Value::Null }
            "next" => json!(r.next(&get::<String>(q, "way")?)),
            "accepted" => { r.accepted(&get::<Vec<i64>>(q, "seqs")?); json!(r.waiting()) }
            "waiting" => json!({"waiting": r.waiting(), "let_go": r.let_go()}),
            "save_now" => json!(r.save_now()),
            "save" => json!(r.save()),
            _ => return Err(no("not_known")),
        })
    })
}

fn knock(what: &str, q: &Value) -> Out {
    match what {
        "new" => return Ok(opened(Thing::Knock(Knock::default()))),
        "open" => return serde_json::from_str(&get::<String>(q, "saved")?).map(|k| opened(Thing::Knock(k))).map_err(|_| no("saved")),
        "close" => return shut(q),
        _ => {}
    }
    with(q, |t| {
        let Thing::Knock(k) = t else { return Err(no("not_open")) };
        Ok(match what {
            "turn" => { k.turn(get(q, "on")?); Value::Null }
            "pause" => json!(k.pause(get(q, "now")?, get(q, "minutes")?)),
            "read" => json!(k.read(from_value::<Read>(q["reading"].clone()).map_err(|_| no("missing_or_wrong:reading"))?)),
            "asking" => json!(k.asking()),
            "answer" => json!(k.answer(get(q, "now")?, get(q, "fine")?)),
            "fine_after_all" => json!(k.fine_after_all(get(q, "now")?)),
            "tick" => { k.tick(get(q, "now")?); json!(k.to_send()) }
            "sent" => { k.sent(&get::<String>(q, "ask")?, &get::<String>(q, "what")?); json!(k.to_send()) }
            "save" => json!(json!(k).to_string()),
            _ => return Err(no("not_known")),
        })
    })
}

/// Lost things and strange tags. `save` holds the person's own places: only in the encrypted database.
fn find(what: &str, q: &Value) -> Out {
    match what {
        "new" => return Ok(opened(Thing::Find(Helper::default()))),
        "open" => return serde_json::from_str(&get::<String>(q, "saved")?).map(|h| opened(Thing::Find(h))).map_err(|_| no("saved")),
        "close" => return shut(q),
        _ => {}
    }
    with(q, |t| {
        let Thing::Find(h) = t else { return Err(no("not_open")) };
        Ok(match what {
            "turn" => { h.turn(get(q, "on")?); Value::Null }
            "own_place" => json!(h.own_place(get(q, "place")?)),
            "forget_places" => { h.forget_places(); Value::Null }
            #[cfg(not(target_arch = "wasm32"))]
            "heard" => {
                let k: [u8; 32] = key(q, "key")?.try_into().map_err(|_| no("missing_or_wrong:key"))?;
                let why = h.heard(&get::<String>(q, "number")?, &k, get(q, "apart")?, get::<Option<crate::find::Fix>>(q, "fix")?.as_ref(), get(q, "battery")?, get(q, "now")?);
                json!({"why": why, "warned": h.warned})
            }
            "looked_into" => { h.looked_into(); Value::Null }
            "to_send" => json!(h.to_send(get(q, "now")?)),
            "sent" => { h.sent(&get::<Vec<String>>(q, "ids")?); json!(h.waiting()) }
            "save" => json!(json!(h).to_string()),
            _ => return Err(no("not_known")),
        })
    })
}

/// One device of LynkMesh. The app's radios carry `hello`, `offer` and `took` between two phones; it saves `keys` behind the phone's own key
/// store and `save` in its encrypted database.
#[cfg(not(target_arch = "wasm32"))]
fn device(what: &str, q: &Value) -> Out {
    match what {
        "new" => return Ok(opened(Thing::Mesh(Box::new((PhoneKeys::new(&get::<String>(q, "device")?), None))))),
        "open" => {
            let (k, d) = (PhoneKeys::from_saved(&get::<String>(q, "keys")?).ok_or("saved")?, Device::open(&get::<String>(q, "saved")?).ok_or("saved")?);
            return Ok(opened(Thing::Mesh(Box::new((k, Some(d))))));
        }
        "close" => return shut(q),
        _ => {}
    }
    with(q, |t| {
        let Thing::Mesh(x) = t else { return Err(no("not_open")) };
        let (k, d) = &mut **x;
        match what {
            "public" => { let (open, sign) = k.public(); return Ok(json!({"box_pub": open, "sign_pub": sign})); }
            "keys" => return Ok(json!(k.save())),
            "join" => {
                if !k.join(&get::<String>(q, "sign_pub")?, &get::<String>(q, "seal_pub")?, &get::<String>(q, "box")?) { return Err(no("keys")); }
                *d = Some(Device::new(&get::<String>(q, "device")?, &get::<String>(q, "name")?, &get::<String>(q, "business")?, &get::<String>(q, "place")?, get::<Signed>(q, "pass")?, k).ok_or("not_signed")?);
                return Ok(Value::Null);
            }
            _ => {}
        }
        let d = d.as_mut().ok_or("not_joined")?;
        if what == "save" { return Ok(json!(d.save())); }
        let now: i64 = get(q, "now")?;
        Ok(match what {
            "phone" => { d.phone = get::<Phone>(q, "phone")?; Value::Null }
            "renew" => json!(d.renew(get(q, "pass")?, k, now)),
            "called" => json!(hex::encode(k.called(d.key_set(), now).ok_or("not_joined")?)),
            "who" => json!(k.who_called(&key(q, "tag")?, d.key_set(), &d.known(), now)),
            "write" => json!(d.write(&get::<String>(q, "kind")?, &get::<String>(q, "key")?, &q["value"], k, now)?),
            "view" => json!(d.view(k, now)),
            "batch" => json!(d.batch(&get::<String>(q, "batch")?, &get::<String>(q, "text")?, &get::<String>(q, "kind")?, k, now)),
            "state" => json!(d.state(&get::<String>(q, "batch")?)),
            "hello" => json!(d.hello(&get::<String>(q, "way")?, now)),
            "hear" => { let h: Option<Signed> = get(q, "notice")?; d.hear(h.as_ref(), &get::<String>(q, "from")?, k, now); json!({"out": d.out}) }
            "offer" => json!(d.offer(&get::<Hello>(q, "hello")?, get(q, "budget")?, k, now)),
            "take" => json!(d.take(&get::<Hello>(q, "hello")?, &get::<Gift>(q, "gift")?, k, now)),
            "gave" => { d.gave(&get::<Vec<String>>(q, "took")?); Value::Null }
            "to_upload" => json!(d.to_upload(&get::<String>(q, "net")?, now)),
            "answered" => json!(d.answered(&get::<String>(q, "packet")?, get::<Option<Signed>>(q, "word")?.as_ref(), k)),
            "nearby" => json!(d.nearby(now)),
            "health" => { let h = d.health(now); json!({"waiting": h.0, "oldest_s": h.1, "carried": h.2, "carried_bytes": h.3, "told": d.told}) }
            "tidy" => { d.tidy(now); Value::Null }
            _ => return Err(no("not_known")),
        })
    })
}

/// iOS and any C caller. Both texts are UTF-8 and end with a zero byte; the answer is given back with `lynk_free`.
///
/// # Safety
/// `text` must be null or point to such a text that stays valid during the call.
#[no_mangle]
pub unsafe extern "C" fn lynk_call(text: *const std::ffi::c_char) -> *mut std::ffi::c_char {
    let ask = if text.is_null() { "" } else { std::ffi::CStr::from_ptr(text).to_str().unwrap_or("") };
    std::ffi::CString::new(call(ask)).map_or(std::ptr::null_mut(), std::ffi::CString::into_raw)       // json never holds a zero byte
}
/// # Safety
/// `text` must be null or an answer of `lynk_call` that was not given back yet.
#[no_mangle]
pub unsafe extern "C" fn lynk_free(text: *mut std::ffi::c_char) { if !text.is_null() { drop(std::ffi::CString::from_raw(text)); } }

/// Android: `com.lynkomni.core.LynkCore.call`.
#[cfg(feature = "android")]
#[no_mangle]
pub extern "system" fn Java_com_lynkomni_core_LynkCore_call<'a>(mut env: jni::JNIEnv<'a>, _it: jni::objects::JObject<'a>, text: jni::objects::JString<'a>) -> jni::sys::jstring {
    let ask: String = env.get_string(&text).map(Into::into).unwrap_or_default();
    env.new_string(call(&ask)).map_or(std::ptr::null_mut(), |s| s.into_raw())
}
