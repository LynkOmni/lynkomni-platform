//! Tracking with the screen off: only what is allowed, no number twice, nothing lost and nothing made up.
use lynk_offline::track::{Allowed, Recorder};
use serde_json::{json, Value};

const T: i64 = 1_800_000_000;
fn at(t: i64, lat: i64) -> Value { json!({"t": T + t, "lat": 4_050_000 + lat, "lon": 9_700_000, "acc_m": 8}) }
fn worker() -> Recorder { let mut r = Recorder::new("phone", "worker", "vehicle", "pro").unwrap(); r.phone(Allowed::Always, false); r.agree(true); assert!(r.shift(true)); r }

#[test]
fn nothing_is_kept_without_a_yes_a_shift_and_the_phone() {
    assert!(Recorder::new("phone", "child", "person", "max").is_none(), "a child is never tracked");
    assert!(Recorder::new("phone", "customer", "person", "max").is_none());
    let mut r = Recorder::new("phone", "worker", "vehicle", "pro").unwrap();
    assert_eq!(r.plan().why, "no_consent");
    assert!(!r.shift(true), "no shift before the person's yes");
    r.agree(true);
    assert_eq!((r.plan().why, r.read(&at(0, 0), T)), ("off_shift", Err("off_shift")));
    assert!(r.shift(true));
    assert_eq!(r.plan().why, "phone_refused");
    r.phone(Allowed::WhileOpen, false);
    assert_eq!(r.plan().why, "only_while_open");
    r.phone(Allowed::WhileOpen, true);
    assert_eq!((r.plan().on, r.read(&at(0, 0), T)), (true, Ok(1)));
    r.shift(false);
    assert_eq!((r.read(&at(60, 0), T + 60), r.waiting()), (Err("off_shift"), 1), "what the shift kept still goes");
    r.agree(false);
    assert_eq!((r.waiting(), r.plan().every_s), (0, 0), "taking the yes back deletes what still waits");
}

#[test]
fn it_asks_less_often_when_still_and_when_the_battery_is_low() {
    let mut r = worker();
    let still = r.plan().every_s;
    r.read(&at(0, 0), T).unwrap();
    r.read(&at(10, 1000), T + 10).unwrap();                                    // about 110 m in 10 s
    let moving = r.plan().every_s;
    assert!(moving < still, "{moving} {still}");
    let mut poor = at(20, 1000);
    poor["acc_m"] = json!(900);
    r.read(&poor, T + 20).unwrap();
    assert_eq!(r.plan().every_s, moving, "a poor reading changes nothing");
    assert_eq!(r.battery(18, T + 21), Some("warn_20"));
    assert!(r.plan().every_s > moving);
    assert_eq!(r.battery(3, T + 22), Some("last_message"));
    assert_eq!(r.next("network").last().unwrap()["kind"], "last_report");
    assert_eq!(r.battery(2, T + 23), None, "said once");
}

#[test]
fn a_phone_switched_off_without_warning_never_uses_a_number_twice() {
    let mut r = worker();
    assert!(r.save_now());
    let saved = r.save();                                                      // the last thing that was written down
    for i in 0..40 { r.read(&at(i * 10, i), T + i * 10).unwrap(); assert!(!r.save_now()); }
    let mut again = Recorder::open(&saved).unwrap();                           // it died: 40 readings were not written down
    let first = again.read(&at(900, 0), T + 900).unwrap();
    assert!(first > 40, "{first}");
    assert_eq!(again.waiting(), 1, "and nothing is made up for the time between");
    assert_eq!(again.plan().why, "yes", "it goes on by itself");
    assert!(Recorder::open("{").is_none());
}

#[test]
fn what_waits_leaves_only_when_the_cloud_has_it() {
    let mut r = worker();
    for i in 0..5 { r.read(&at(i * 10, 0), T + i * 10).unwrap(); }
    assert_eq!(r.read(&at(40, 0), T + 40), Err("repeated"));
    assert_eq!(r.read(&at(5000, 0), T + 50), Err("in_the_future"));
    assert_eq!(r.read(&json!({"t": T + 50, "lat": 1.5, "lon": 1, "acc_m": 1}), T + 50), Err("not_whole_numbers"));
    assert_eq!(r.next("network").len(), 5);
    assert_eq!(r.next("network").len(), 5, "sent is not accepted");
    r.accepted(&[1, 2, 4]);
    assert_eq!(r.next("network").iter().map(|x| x["seq"].as_i64().unwrap()).collect::<Vec<_>>(), [3, 5]);
    assert!(r.next("satellite_phone").is_empty(), "a phone's satellite link takes no ordinary position");
}

#[test]
fn a_call_for_help_goes_first_and_is_never_held_back() {
    let mut r = Recorder::new("phone", "worker", "vehicle", "free").unwrap();   // no yes, no shift, no permission
    r.help(T, None);
    assert!(r.next("satellite_phone")[0].get("lat").is_none(), "no place without the person's own reading");
    r.agree(false);
    assert_eq!(r.waiting(), 1);
    let mut w = worker();
    w.read(&at(0, 0), T).unwrap();
    w.help(T + 5, Some(&at(5, 0)));
    assert_eq!((w.next("network")[0]["kind"].clone(), w.next("network")[0]["lat"].clone()), (json!("sos"), json!(4_050_000)));
    assert_eq!(w.plan().every_s, 1);
    w.help_over();
    assert!(w.plan().every_s > 1);
}

#[test]
fn a_business_own_thing_needs_no_shift_and_stops_when_it_is_sold() {
    let mut r = Recorder::new("tag", "asset", "vehicle", "max").unwrap();
    r.phone(Allowed::Always, false);
    assert_eq!(r.plan().why, "not_owned");
    r.hold(true, false);
    r.read(&at(0, 0), T).unwrap();
    r.hold(false, false);
    assert_eq!((r.plan().why, r.waiting()), ("not_owned", 0));
}
