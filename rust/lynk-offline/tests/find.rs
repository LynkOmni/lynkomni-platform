//! A phone that helps to find lost things, and a phone that is followed.
use lynk_offline::find::{goes_along, helps, queue, Along, Fix, Helper, Own, Waiting};
use lynk_offline::keys::unseal;
use serde_json::{from_value, json, Value};

const T: i64 = 1_800_000_000;
fn of<X: serde::de::DeserializeOwned>(v: &Value) -> X { from_value(v.clone()).unwrap() }
fn fix(t: i64, lat: i64) -> Fix { Fix { t: T + t, lat: -1_283_200 + lat, lon: 36_821_900, acc_m: 12 } }
fn owner() -> ([u8; 32], [u8; 32]) { let s = x25519_dalek::StaticSecret::from([3; 32]); (s.to_bytes(), x25519_dalek::PublicKey::from(&s).to_bytes()) }

#[test]
fn the_same_as_the_reference() {
    let v: Value = serde_json::from_str(include_str!("../../../contract/vectors/finder.v1.json")).unwrap();
    for c in v["helps"].as_array().unwrap() {
        let x = &c["in"];
        assert_eq!(helps(of(&x["on"]), of(&x["apart"]), of(&x["follows"]), of::<Option<Fix>>(&x["fix"]).as_ref(), of(&x["battery"]), &of::<Vec<Own>>(&x["own"]), of(&x["now"])), c["out"], "{c}");
    }
    for walk in v["along"].as_array().unwrap() {
        let mut had: Option<Along> = None;
        for s in walk.as_array().unwrap() {
            let f = &s["fix"];
            let (now, how) = goes_along(had.as_ref(), of(&f["t"]), of(&f["lat"]), of(&f["lon"]));
            assert_eq!((json!(now), json!(how)), (s["keep"].clone(), s["how"].clone()));
            had = Some(now);
        }
    }
    for c in v["queue"].as_array().unwrap() {
        let l = c["in"].as_array().unwrap().iter().map(|w| Waiting { id: of(&w["id"]), t: of(&w["t"]), number: String::new(), sealed: String::new() }).collect();
        assert_eq!(json!(queue(l, of(&c["now"])).iter().map(|w| json!({"id": w.id, "t": w.t})).collect::<Vec<_>>()), c["out"]);
    }
}

#[test]
fn only_the_owner_opens_it_and_only_after_ten_minutes() {
    let ((secret, key), n, mut h) = (owner(), "ab".repeat(16), Helper::default());
    assert_eq!(h.heard(&n, &key, true, Some(&fix(0, 0)), None, T), "off");
    h.turn(true);
    assert_eq!(h.heard("no number", &key, true, Some(&fix(0, 0)), None, T), "not_a_tag");
    assert_eq!(h.heard(&n, &key, true, Some(&fix(0, 0)), Some(80), T), "yes");
    assert_eq!(h.heard(&n, &key, true, Some(&fix(60, 0)), None, T + 60), "just_sent");
    assert!(h.to_send(T + 599).is_empty());
    let mut again: Helper = serde_json::from_str(&json!(h).to_string()).unwrap();       // the app was closed meanwhile
    let out = again.to_send(T + 600);
    assert_eq!(out.len(), 1);
    assert_eq!(again.to_send(T + 600).len(), 1, "handed over is not yet arrived");
    let b = hex::decode(&out[0].sealed).unwrap();
    assert_eq!(serde_json::from_slice::<Value>(&unseal(&b, &secret).unwrap()).unwrap(), json!({"t": T, "lat": -1_283_200, "lon": 36_821_900, "acc_m": 12}));
    assert_eq!((b.len(), unseal(&b, &[4; 32])), (128 + 60, None));
    again.sent(&[out[0].id.clone()]);
    assert_eq!(again.waiting(), 0);
    assert!(again.own_place(Own { lat: -1_283_200, lon: 36_821_900, m: 200 }) && !again.own_place(Own { lat: 0, lon: 0, m: 50 }));
    assert_eq!(again.heard(&n, &key, true, Some(&fix(1000, 0)), None, T + 1000), "own_place");
}

/// Somebody hid a tag in a bag and marked it as lost, to follow its owner about: some 560 metres on every ten minutes.
#[test]
fn nobody_learns_where_a_followed_person_is() {
    let ((_, key), n, mut h) = (owner(), "cd".repeat(16), Helper::default());
    h.turn(true);
    let mut sent = 0;
    let said: Vec<_> = (0..5).map(|k| { let s = h.heard(&n, &key, true, Some(&fix(k * 600, k * 5000)), None, T + k * 600); sent += h.to_send(T + k * 600).len(); s }).collect();
    assert_eq!(said, ["yes", "travels_with_me", "travels_with_me", "travels_with_me", "travels_with_me"]);
    assert_eq!((sent, h.waiting(), h.warned.as_deref()), (0, 0, Some(n.as_str())));
    let other = "ef".repeat(16);
    assert_eq!(h.heard(&other, &key, true, Some(&fix(3600, 0)), None, T + 3600), "travels_with_me", "it helps nobody until this is looked into");
    h.looked_into();
    assert_eq!(h.heard(&other, &key, true, Some(&fix(3700, 0)), None, T + 3700), "yes");
    h.turn(false);
    assert_eq!([0, 1, 2].map(|k| h.notice(&n, true, Some(&fix(9000 + k * 1000, k * 5000)))), ["still", "moves", "travels"], "the warning is for everybody, helper or not");
}
