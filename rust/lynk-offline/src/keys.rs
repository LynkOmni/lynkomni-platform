//! A device's own keys in LynkMesh: the same seals as services/sealing.py and services/mesh.py, from the audited packages (X25519, HKDF,
//! ChaCha20-Poly1305, Ed25519); no cipher is written here. The outside security review comes before anybody uses it for real.
//!
//! `save` holds secrets, so the app keeps it only behind the phone's own key store (Android Keystore, iOS Keychain).
use crate::device::{Keys, Signed};
use base64::{engine::general_purpose::STANDARD, Engine};
use chacha20poly1305::{aead::{Aead, KeyInit, Payload}, ChaCha20Poly1305, Nonce};
use ed25519_dalek::{Signature, Signer, SigningKey, VerifyingKey};
use hkdf::Hkdf;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use x25519_dalek::{PublicKey, StaticSecret};

fn random<const N: usize>() -> [u8; N] { let mut b = [0; N]; getrandom::fill(&mut b).expect("the phone gives random numbers"); b }
/// A name nobody can guess and that says nothing.
pub(crate) fn name() -> String { hex::encode(random::<8>()) }
fn b64(x: impl AsRef<[u8]>) -> String { STANDARD.encode(x) }
fn raw(x: &str) -> Option<Vec<u8>> { STANDARD.decode(x).ok() }
fn raw32(x: &str) -> Option<[u8; 32]> { raw(x)?.try_into().ok() }

fn encrypt(key: &[u8; 32], nonce: [u8; 12], text: &[u8], aad: &[u8]) -> Vec<u8> {
    ChaCha20Poly1305::new(key.into()).encrypt(&Nonce::from(nonce), Payload { msg: text, aad }).expect("a short text")
}
fn decrypt(key: &[u8; 32], nonce: &[u8], sealed: &[u8], aad: &[u8]) -> Option<Vec<u8>> {
    let nonce: [u8; 12] = nonce.try_into().ok()?;
    ChaCha20Poly1305::new(key.into()).decrypt(&Nonce::from(nonce), Payload { msg: sealed, aad }).ok()
}
fn shared(secret: &StaticSecret, other: &[u8; 32], eph: &[u8; 32], rcpt: &[u8; 32]) -> Option<[u8; 32]> {
    let s = secret.diffie_hellman(&PublicKey::from(*other));
    if !s.was_contributory() { return None; }                                  // a key made to give a known answer
    let mut key = [0; 32];
    Hkdf::<Sha256>::new(Some(&[*eph, *rcpt].concat()), s.as_bytes()).expand(b"lynkomni-mesh-v1", &mut key).ok()?;
    Some(key)
}
/// Sealed so that only the holder of the other key opens it.
pub fn seal(text: &[u8], rcpt: &[u8; 32]) -> Option<Vec<u8>> {
    let secret = StaticSecret::from(random::<32>());
    let eph = PublicKey::from(&secret).to_bytes();
    let (key, nonce) = (shared(&secret, rcpt, &eph, rcpt)?, random::<12>());
    Some([&eph[..], &nonce, &encrypt(&key, nonce, text, &[eph, *rcpt].concat())].concat())
}
pub fn unseal(blob: &[u8], secret: &[u8; 32]) -> Option<Vec<u8>> {
    if blob.len() < 60 { return None; }
    let (mine, eph): (_, [u8; 32]) = (StaticSecret::from(*secret), blob[..32].try_into().ok()?);
    let rcpt = PublicKey::from(&mine).to_bytes();
    decrypt(&shared(&mine, &eph, &eph, &rcpt)?, &blob[32..44], &blob[44..], &[eph, rcpt].concat())
}

#[derive(Clone, Deserialize, Serialize)]
pub struct PhoneKeys { dev: String, open: [u8; 32], sign: [u8; 32], cloud_sign: String, cloud_seal: String, areas: BTreeMap<String, String> }

impl PhoneKeys {
    /// Made once on the phone; the two secrets never leave it.
    pub fn new(dev: &str) -> PhoneKeys { PhoneKeys { dev: dev.into(), open: random(), sign: random(), cloud_sign: String::new(), cloud_seal: String::new(), areas: BTreeMap::new() } }
    pub fn from_saved(saved: &str) -> Option<PhoneKeys> { serde_json::from_str(saved).ok() }
    pub fn save(&self) -> String { serde_json::to_string(self).expect("plain data") }
    /// What the cloud is told when the device is added: (for its box, for its signature).
    pub fn public(&self) -> (String, String) { (b64(PublicKey::from(&StaticSecret::from(self.open)).as_bytes()), b64(SigningKey::from_bytes(&self.sign).verifying_key().as_bytes())) }
    /// The cloud's own two keys and the first box, from the answer over its secure line. They are pinned: later news cannot change them.
    pub fn join(&mut self, sign_pub: &str, seal_pub: &str, area_box: &str) -> bool {
        if !self.cloud_sign.is_empty() && (self.cloud_sign != sign_pub || self.cloud_seal != seal_pub) { return false; }
        if raw32(sign_pub).is_none() || raw32(seal_pub).is_none() { return false; }
        self.cloud_sign = sign_pub.into();
        self.cloud_seal = seal_pub.into();
        self.learn(area_box)
    }
    /// What this phone calls out now, so that devices of its place know it (mesh::called). None before it joined.
    pub fn called(&self, set: i64, now: i64) -> Option<Vec<u8>> { Some(crate::mesh::called(&self.area("call", set)?, &self.dev, now)) }
    pub fn who_called(&self, heard: &[u8], set: i64, devices: &[String], now: i64) -> Option<String> { crate::mesh::who_called(heard, &self.area("call", set)?, devices, now) }
    fn area(&self, area: &str, set: i64) -> Option<[u8; 32]> { raw32(self.areas.get(&format!("{area}|{set}"))?) }
}

impl Keys for PhoneKeys {
    fn signed(&self, s: &Signed) -> bool {
        (|| VerifyingKey::from_bytes(&raw32(&self.cloud_sign)?).ok()?.verify_strict(s.text.as_bytes(), &Signature::from_slice(&raw(&s.sig)?).ok()?).ok())().is_some()
    }
    fn seal_area(&self, area: &str, set: i64, text: &str) -> Option<String> {
        if area == "call" { return None; }
        let nonce = random::<12>();
        Some(b64([&nonce[..], &encrypt(&self.area(area, set)?, nonce, text.as_bytes(), format!("{area}|{set}").as_bytes())].concat()))
    }
    fn open_area(&self, area: &str, set: i64, sealed: &str) -> Option<String> {
        let b = raw(sealed).filter(|b| b.len() > 12)?;
        String::from_utf8(decrypt(&self.area(area, set)?, &b[..12], &b[12..], format!("{area}|{set}").as_bytes())?).ok()
    }
    /// Signed by this device, then sealed so only the cloud opens it.
    fn for_cloud(&self, text: &str) -> Option<String> {
        let sig = SigningKey::from_bytes(&self.sign).sign(format!("{}\n{text}", self.dev).as_bytes());
        Some(b64(seal(json!({"dev": self.dev, "text": text, "sig": b64(sig.to_bytes())}).to_string().as_bytes(), &raw32(&self.cloud_seal)?)?))
    }
    fn learn(&mut self, area_box: &str) -> bool {
        let Some(v) = raw(area_box).and_then(|b| unseal(&b, &self.open)).and_then(|t| serde_json::from_slice::<Value>(&t).ok()) else { return false };
        let Some(keys) = v["keys"].as_object().filter(|k| v["dev"] == self.dev.as_str() && !k.is_empty()) else { return false };
        if keys.values().any(|k| k.as_str().and_then(raw32).is_none()) { return false; }
        self.areas.extend(keys.iter().map(|(a, k)| (a.clone(), k.as_str().unwrap_or("").to_string())));
        true
    }
    fn print(&self, piece: &[u8]) -> String { hex::encode(Sha256::digest(piece)) }
}
