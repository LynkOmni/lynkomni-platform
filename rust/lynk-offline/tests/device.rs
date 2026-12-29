//! Devices of LynkMesh with real keys: the same days as the TypeScript reference, then a shop that finds itself, shares and heals.
use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use lynk_offline::device::{Device, Keys, Packet, Phone, Pieces, Signed, Took};
use lynk_offline::keys::{seal, unseal, PhoneKeys};
use lynk_offline::mesh;
use serde_json::{json, Value};
use std::collections::BTreeMap;

/// The cloud's part, as services/mesh.py does it, for these tests.
struct Cloud { sign: SigningKey, open: [u8; 32], sets: BTreeMap<(String, String), i64>, who: BTreeMap<String, Who>, done: BTreeMap<String, Signed>, got: Vec<(String, String)> }
#[derive(Clone)]
struct Who { business: String, place: String, areas: Vec<String>, open: String, sign: String, since: i64 }
fn b64(x: impl AsRef<[u8]>) -> String { STANDARD.encode(x) }
fn raw32(x: &str) -> [u8; 32] { STANDARD.decode(x).unwrap().try_into().unwrap() }
fn area_key(w: &Who, set: i64, area: &str) -> String { let mut k = [7u8; 32]; for (i, b) in format!("{}|{}|{set}|{area}", w.business, w.place).bytes().enumerate() { k[i % 32] = k[i % 32].wrapping_mul(31).wrapping_add(b); } b64(k) }

impl Cloud {
    fn new() -> Cloud { Cloud { sign: SigningKey::from_bytes(&[9; 32]), open: [5; 32], sets: BTreeMap::new(), who: BTreeMap::new(), done: BTreeMap::new(), got: vec![] } }
    fn say(&self, v: Value) -> Signed { let text = v.to_string(); Signed { sig: b64(self.sign.sign(text.as_bytes()).to_bytes()), text } }
    fn set(&self, w: &Who) -> i64 { self.sets.get(&(w.business.clone(), w.place.clone())).copied().unwrap_or(1) }
    fn pass(&self, id: &str, now: i64) -> Signed { let w = &self.who[id]; self.say(json!({"dev": id, "business": w.business, "place": w.place, "key_set": self.set(w), "from": now, "until": now + 14 * 86_400, "areas": w.areas})) }
    fn boxed(&self, id: &str) -> String {
        let w = &self.who[id];
        let keys: BTreeMap<String, String> = w.areas.iter().cloned().chain(["call".to_string()]).flat_map(|a| (w.since..=self.set(w)).map(move |n| (format!("{a}|{n}"), area_key(w, n, &a)))).collect();
        b64(seal(json!({"dev": id, "keys": keys}).to_string().as_bytes(), &raw32(&w.open)).unwrap())
    }
    fn join(&mut self, id: &str, business: &str, place: &str, areas: &[String], now: i64) -> One {
        let mut keys = PhoneKeys::new(id);
        let (open, sign) = keys.public();
        let mut w = Who { business: business.into(), place: place.into(), areas: areas.to_vec(), open, sign, since: 1 };
        w.since = self.set(&w);
        self.who.insert(id.into(), w);
        let seal_pub = x25519_dalek::PublicKey::from(&x25519_dalek::StaticSecret::from(self.open));
        assert!(keys.join(&b64(self.sign.verifying_key().as_bytes()), &b64(seal_pub.as_bytes()), &self.boxed(id)));
        let d = Device::new(id, id, business, place, self.pass(id, now), &keys).unwrap();
        One { d, k: keys }
    }
    fn remove(&mut self, id: &str, now: i64) -> Signed {
        let w = self.who.remove(id).unwrap();
        let n = self.set(&w) + 1;
        self.sets.insert((w.business.clone(), w.place.clone()), n);
        let rest: Vec<String> = self.who.iter().filter(|(_, x)| x.business == w.business && x.place == w.place).map(|(i, _)| i.clone()).collect();
        let (boxes, passes): (BTreeMap<_, _>, BTreeMap<_, _>) = rest.iter().map(|i| ((i.clone(), self.boxed(i)), (i.clone(), self.pass(i, now)))).unzip();
        self.say(json!({"business": w.business, "place": w.place, "key_set": n, "made": now, "boxes": boxes, "passes": passes}))
    }
    fn take(&mut self, p: &Packet, now: i64) -> Option<Signed> {
        if let Some(a) = self.done.get(&p.id) { return Some(a.clone()); }
        let v: Value = serde_json::from_slice(&unseal(&STANDARD.decode(&p.body).ok()?, &self.open)?).ok()?;
        let (dev, text) = (v["dev"].as_str()?, v["text"].as_str()?);
        let sig = Signature::from_slice(&STANDARD.decode(v["sig"].as_str()?).ok()?).ok()?;
        if let Some(w) = self.who.get(dev) { VerifyingKey::from_bytes(&raw32(&w.sign)).ok()?.verify_strict(format!("{dev}\n{text}").as_bytes(), &sig).ok()?; }
        let ok = !text.starts_with("bad");
        if ok { self.got.push((p.id.clone(), text.into())); }
        let a = self.say(json!({"id": p.id, "ok": ok, "at": now}));
        self.done.insert(p.id.clone(), a.clone());
        Some(a)
    }
}
struct One { d: Device, k: PhoneKeys }
const BIG: i64 = 100_000_000;

fn give(from: &mut One, to: &mut One, way: &str, budget: i64, now: i64) -> Took {
    let (h, g) = (from.d.hello(way, now), from.d.offer(&to.d.hello(way, now), budget, &from.k, now));
    let r = to.d.take(&h, &g, &mut to.k, now);
    from.d.gave(&r.took);
    r
}
/// As two phones do it: news of new keys, then each in turn. Answers what a took and what b took.
fn meet(a: &mut One, b: &mut One, way: &str, budget: i64, now: i64) -> (Took, Took) {
    a.d.hear(b.d.notice().cloned().as_ref(), &b.d.id.clone(), &mut a.k, now);
    b.d.hear(a.d.notice().cloned().as_ref(), &a.d.id.clone(), &mut b.k, now);
    let x = give(a, b, way, budget, now);
    (give(b, a, way, budget, now), x)
}
fn upload(x: &mut One, net: &str, c: &mut Cloud, now: i64) -> i64 {
    x.d.to_upload(net, now).iter().filter(|p| { let a = c.take(p, now); x.d.answered(&p.id, a.as_ref(), &x.k) }).count() as i64
}
fn two<'a>(all: &'a mut BTreeMap<String, One>, a: &str, b: &str) -> (&'a mut One, &'a mut One) {
    let mut l: BTreeMap<&str, &mut One> = all.iter_mut().filter(|(i, _)| *i == a || *i == b).map(|(i, x)| (i.as_str(), x)).collect();
    (l.remove(a).unwrap(), l.remove(b).unwrap())
}

#[test]
fn the_same_days_as_the_reference_with_real_keys() {
    let v: Value = serde_json::from_str(include_str!("../../../contract/vectors/mesh-device.v1.json")).unwrap();
    for (nr, day) in v["days"].as_array().unwrap().iter().enumerate() {
        let (mut now, mut c) = (v["now"].as_i64().unwrap(), Cloud::new());
        let s = |x: &Value| x.as_str().unwrap_or_default().to_string();
        let mut all: BTreeMap<String, One> = day["devices"].as_array().unwrap().iter()
            .map(|d| (s(&d["id"]), c.join(&s(&d["id"]), &s(&d["business"]), &s(&d["place"]), &serde_json::from_value::<Vec<String>>(d["areas"].clone()).unwrap(), now))).collect();
        let mut batches: BTreeMap<String, Vec<String>> = BTreeMap::new();
        for (i, p) in day["play"].as_array().unwrap().iter().enumerate() {
            let id = s(&p["id"]);
            let said = |r: &Took| r.why.as_ref().map_or_else(|| json!([r.records, r.took.len()]), |w| json!(w));
            let got = match p["do"].as_str().unwrap() {
                "write" => { let x = all.get_mut(&id).unwrap(); match x.d.write(&s(&p["kind"]), &s(&p["key"]), &p["value"], &x.k, now) { Ok(n) => json!(n), Err(w) => json!(w) } }
                "batch" => { let x = all.get_mut(&id).unwrap(); assert!(x.d.batch(&s(&p["batch"]), &s(&p["text"]), &s(&p["kind"]), &x.k, now)); batches.entry(id).or_default().push(s(&p["batch"])); Value::Null }
                "meet" => { let (a, b) = two(&mut all, &s(&p["a"]), &s(&p["b"])); let (x, y) = meet(a, b, &s(&p["way"]), BIG, now); json!([said(&x), said(&y)]) }
                "upload" => json!(upload(all.get_mut(&id).unwrap(), &s(&p["net"]), &mut c, now)),
                "wait" => { now += p["by"].as_i64().unwrap(); for x in all.values_mut() { x.d.tidy(now); } Value::Null }
                "phone" => { all.get_mut(&id).unwrap().d.phone = serde_json::from_value::<Phone>(p["phone"].clone()).unwrap(); Value::Null }
                _ => { let n = c.remove(&id, now); let x = all.get_mut(&s(&p["tell"])).unwrap(); x.d.hear(Some(&n), "cloud", &mut x.k, now); Value::Null }
            };
            assert_eq!(got, p["got"], "day {nr} step {i}: {p}");
            let Some(look) = p["look"].as_object() else { continue };
            for (id, want) in look {
                let x = &all[id];
                let saved: Value = serde_json::from_str(&x.d.save()).unwrap();
                let held: Vec<Value> = saved["held"].as_object().unwrap().values().map(|p| json!([p["id"], p["tokens"], p["hops"]])).collect();
                let states: Vec<Value> = batches.get(id).into_iter().flatten().map(|b| json!([b, x.d.state(b)])).collect();
                let h = x.d.health(now);
                let mine = json!({"have": x.d.have(), "held": held, "states": states, "out": x.d.out, "told": x.d.told, "view": x.d.view(&x.k, now), "near": x.d.nearby(now), "health": [h.0, h.1, h.2]});
                assert_eq!(&mine, want, "day {nr} step {i} device {id}");
            }
        }
        assert_eq!(json!(c.got.iter().map(|g| json!({"id": g.0, "text": g.1})).collect::<Vec<_>>()), day["cloud"]);
    }
}

fn every() -> Vec<String> { mesh::REG["areas"].as_array().unwrap().iter().map(|a| a.as_str().unwrap().to_string()).collect() }
fn row(x: &One, key: &str, now: i64) -> Value { x.d.view(&x.k, now).into_iter().find(|r| r["key"] == key).map_or(Value::Null, |r| r["value"].clone()) }

/// Sixteen phones of one market street, each knowing only what its own radio hears: a neighbour within three steps, by what it calls out.
/// Nobody has the whole picture. They must join, agree on the stock, go on when phones leave, and get every sale to the cloud once.
#[test]
fn a_shop_finds_itself_shares_and_heals() {
    let (mut now, mut c) = (1_800_000_000, Cloud::new());
    let ids: Vec<String> = (0..16).map(|i| format!("p{i:02}")).collect();
    let mut all: BTreeMap<String, One> = ids.iter().map(|i| (i.clone(), c.join(i, "shop", "p1", &every(), now))).collect();
    let mut open: BTreeMap<String, Vec<mesh::Open>> = BTreeMap::new();
    let ways = vec!["bluetooth".to_string()];
    let round = |all: &mut BTreeMap<String, One>, open: &mut BTreeMap<String, Vec<mesh::Open>>, on: &[usize], now: i64| {
        for &i in on {
            let me = &ids[i];
            let near: Vec<usize> = on.iter().copied().filter(|&j| j != i && i.abs_diff(j) <= 3).collect();
            // it hears a tag and knows the device by the place's key; a device outside the list would be a stranger
            let heard: Vec<String> = near.iter().map(|&j| { let x = &all[&ids[j]]; all[me].k.who_called(&x.k.called(x.d.key_set(), now).unwrap(), all[me].d.key_set(), &ids, now + 40).unwrap() }).collect();
            assert_eq!(heard, near.iter().map(|&j| ids[j].clone()).collect::<Vec<_>>());
            // its own small picture: itself, those it hears, and which of those hear each other
            let group: Vec<usize> = near.iter().copied().chain([i]).collect();
            let devices = group.iter().map(|&j| (ids[j].clone(), ways.clone())).collect();
            let pairs: Vec<_> = group.iter().flat_map(|&a| group.iter().filter(move |&&b| a < b && b - a <= 3).map(move |&b| (a, b))).map(|(a, b)| (ids[a].clone(), ids[b].clone(), ways.clone())).collect();
            let plan = mesh::plan_links(&devices, &pairs);
            let mine = open.entry(me.clone()).or_default();
            let s = mesh::steps(me, mine, &plan, now);
            for k in mine.iter_mut() { if s.keep.contains(&(k.to.clone(), k.way.clone())) { k.planned = now; } }
            mine.retain(|k| !s.leave.contains(&(k.to.clone(), k.way.clone())) && heard.contains(&k.to));
            mine.extend(s.join.into_iter().map(|(to, way)| mesh::Open { to, way, planned: now }));
            assert!(mine.len() <= 6);
        }
        for (me, l) in open.iter() { for k in l { if on.iter().any(|&i| ids[i] == *me) { let (a, b) = two(all, me, &k.to); meet(a, b, &k.way, 200_000, now); } } }
    };
    for (i, x) in all.values_mut().enumerate() { x.d.write("StockMoved", "bread", &json!(-(i as i64) - 1), &x.k, now).unwrap(); assert!(x.d.batch(&format!("b{i:02}"), &format!("takings {i}"), "batch", &x.k, now)); }
    let mut on: Vec<usize> = (0..16).collect();
    for _ in 0..8 { now += 60; round(&mut all, &mut open, &on, now); }
    for x in all.values() { assert_eq!(row(x, "bread", now), -136, "1 + 2 + ... + 16 = 136"); }
    // three phones go home, one of them in the middle; the others go on
    on.retain(|i| ![0, 7, 12].contains(i));
    let x = all.get_mut("p01").unwrap();
    x.d.write("StockMoved", "bread", &json!(36), &x.k, now).unwrap();
    for _ in 0..8 { now += 60; round(&mut all, &mut open, &on, now); }
    for &i in &on { assert_eq!(row(&all[&ids[i]], "bread", now), -100, "{i}"); }
    assert_eq!(row(&all["p07"], "bread", now), -136, "who went home did not hear it");
    // one phone finds internet: every sale arrives once, and the answers travel back to those who are still there
    all.get_mut("p15").unwrap().d.phone.online = true;
    for _ in 0..40 { now += 60; round(&mut all, &mut open, &on, now); upload(all.get_mut("p15").unwrap(), "wifi", &mut c, now); }
    assert_eq!(c.got.len(), c.got.iter().map(|g| &g.0).collect::<std::collections::BTreeSet<_>>().len());
    for &i in &on { assert_eq!(all[&ids[i]].d.state(&format!("b{i:02}")), Some("accepted"), "{i}: through the one phone that has internet"); }
    assert!((5..=8).contains(&all["p01"].d.to_internet(now).unwrap()), "14 places away, at most three at a time: never fewer than 5 steps");
    all.get_mut("p15").unwrap().d.phone.online = false;
    for _ in 0..40 { now += 60; round(&mut all, &mut open, &on, now); }
    assert!(on.iter().all(|&i| all[&ids[i]].d.to_internet(now).is_none()), "when it is gone nobody goes on saying there is a way");
    // a phone is lost: taken out in the cloud, told by one phone, and it hears nothing more, not even what the others call out
    let n = c.remove("p05", now);
    let x = all.get_mut("p06").unwrap();
    x.d.hear(Some(&n), "cloud", &mut x.k, now);
    let rest: Vec<usize> = on.iter().copied().filter(|&i| i != 5).collect();
    for x in 0..rest.len() - 1 { let (a, b) = two(&mut all, &ids[rest[x]], &ids[rest[x + 1]]); meet(a, b, "bluetooth", 200_000, now); }
    for x in (0..rest.len() - 1).rev() { let (a, b) = two(&mut all, &ids[rest[x]], &ids[rest[x + 1]]); meet(a, b, "bluetooth", 200_000, now); }
    let (lost, one) = (&all["p05"], &all["p06"]);
    assert_eq!(one.d.key_set(), 2);
    assert_eq!(lost.k.who_called(&one.k.called(2, now).unwrap(), 1, &ids, now), None);
    for _ in 0..3 { now += 60; round(&mut all, &mut open, &rest, now); }
    for &i in &rest { assert_eq!((all[&ids[i]].d.key_set(), row(&all[&ids[i]], "bread", now)), (2, json!(-100))); }
}

#[test]
fn keys_hold_against_whoever_carries() {
    let (now, mut c) = (1_800_000_000, Cloud::new());
    let (mut a, mut s) = (c.join("a", "shop", "p1", &every(), now), c.join("s", "neighbour", "p1", &every(), now));
    a.d.write("TaskShared", "t", &json!("secret"), &a.k, now).unwrap();
    assert!(a.d.batch("b1", "secret takings", "batch", &a.k, now));
    let (_, took) = meet(&mut a, &mut s, "bluetooth", BIG, now);
    assert_eq!((took.records, took.took.len()), (0, 1));
    assert!(!s.d.save().contains("secret"), "it carries what it cannot read");
    // changed on the way: no answer, and the good one still counts
    let mut p = s.d.to_upload("wifi", now)[0].clone();
    let mut b = STANDARD.decode(&p.body).unwrap();
    for i in [0, 32, 50, b.len() - 1] { b[i] ^= 1; p.body = b64(&b); assert!(c.take(&p, now).is_none()); b[i] ^= 1; }
    // nobody but the cloud says accepted
    let lie = Signed { text: json!({"id": "b1", "ok": true, "at": now}).to_string(), sig: b64([1; 64]) };
    assert!(!a.d.answered("b1", Some(&lie), &a.k));
    assert_eq!(a.d.state("b1"), Some("sent"));
    assert_eq!(upload(&mut a, "wifi", &mut c, now), 1);
    // another cloud's keys are refused once a phone has joined, and a pass for somebody else is no pass
    let other = Cloud { sign: SigningKey::from_bytes(&[1; 32]), ..Cloud::new() };
    assert!(!a.k.join(&b64(other.sign.verifying_key().as_bytes()), &b64([2; 32]), &c.boxed("a")));
    assert!(Device::new("a", "a", "shop", "p1", c.pass("s", now), &a.k).is_none());
    assert!(!a.k.learn(&c.boxed("s")), "a box for another phone does not open");
    // closed and opened again: everything is still there
    let again = One { d: Device::open(&a.d.save()).unwrap(), k: PhoneKeys::from_saved(&a.k.save()).unwrap() };
    assert_eq!((row(&again, "t", now), again.d.state("b1")), (json!("secret"), Some("accepted")));
}

#[test]
fn a_photo_comes_in_pieces_and_a_broken_one_is_asked_for_again() {
    let k = PhoneKeys::new("a");
    let photo: Vec<u8> = (0..150_000u32).map(|i| (i * 7 % 251) as u8).collect();
    let pieces: Vec<&[u8]> = photo.chunks(65_536).collect();                    // 65,536 + 65,536 + 18,928
    let mut f = Pieces::new(150_000, pieces.iter().map(|p| k.print(p)).collect()).unwrap();
    assert!(Pieces::new(150_000, vec![String::new(); 2]).is_none());
    assert!(!f.take(0, b"broken", &k) && !f.take(3, pieces[0], &k) && f.take(2, pieces[2], &k) && f.take(0, pieces[0], &k));
    assert_eq!((f.whole(), mesh::ask_pieces(3, &f.held(), &BTreeMap::from([("b".to_string(), [0, 1, 2].into())]))), (None, vec![(1, "b".to_string())]));
    assert!(f.take(1, pieces[1], &k));
    assert_eq!(f.whole().unwrap(), photo);
}
