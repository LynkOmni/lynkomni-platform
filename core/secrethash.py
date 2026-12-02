"""How LynkOmni keeps secrets it must check later (CodeQL: never a plain fast hash of sensitive data).

- lookup_digest: for long random secrets that are looked up by their digest (developer API keys). PBKDF2-HMAC-SHA256 with the
  server's own pepper as its salt (LYNK_SECRET_PEPPER), so a copied table of digests is useless without the pepper.
- code_hash / code_matches: for short codes a person types (recovery codes, one-time codes). Salted scrypt, compared in
  constant time, so a stored value never gives the code back by trying every possibility quickly.
The development pepper is for tests and sandboxes only; production sets LYNK_SECRET_PEPPER (providers later list)."""
import hashlib, hmac, os, secrets

DEV_PEPPER = "lynkomni-development-pepper-not-for-production"
SCRYPT = {"n": 2 ** 14, "r": 8, "p": 1}


def _pepper() -> bytes:
    return os.environ.get("LYNK_SECRET_PEPPER", DEV_PEPPER).encode()


LOOKUP_ROUNDS = 1000   # long random keys need no slow stretching; a key-derivation function with the pepper as salt keeps them keyed


def lookup_digest(secret: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", secret.encode(), _pepper(), LOOKUP_ROUNDS).hex()


def code_hash(code: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(code.encode(), salt=salt, **SCRYPT)
    return f"scrypt${salt.hex()}${dk.hex()}"


def code_matches(code: str, stored) -> bool:
    if not isinstance(stored, str) or stored.count("$") != 2:
        return False
    kind, salt, dk = stored.split("$")
    if kind != "scrypt":
        return False
    got = hashlib.scrypt((code or "").encode(), salt=bytes.fromhex(salt), **SCRYPT)
    return hmac.compare_digest(got.hex(), dk)


# ---- PASSWORD UPDATE (owner 2026-12-02, master blueprint section 107): passwords are kept only as Argon2id ---------------
# The settings come from catalog/ways-in.v1.json password.argon2id (the OWASP minimum: 19 MiB, 2 passes, 1 lane). The password
# is normalised to Unicode NFC first, so the same password typed on any device or keyboard checks the same way. Never a plain
# or fast hash, never logged, never in an event.
import unicodedata


def _argon2():
    import json
    from argon2 import PasswordHasher
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    a = json.load(open(os.path.join(here, "catalog", "ways-in.v1.json"), encoding="utf-8"))["password"]["argon2id"]
    return PasswordHasher(time_cost=a["iterations"], memory_cost=a["memory_kib"], parallelism=a["parallelism"])


def password_hash(password: str) -> str:
    return _argon2().hash(unicodedata.normalize("NFC", password or ""))


def password_matches(password: str, stored) -> bool:
    if not isinstance(stored, str) or not stored.startswith("$argon2id$"):
        return False
    from argon2.exceptions import VerificationError, InvalidHashError
    try:
        return _argon2().verify(stored, unicodedata.normalize("NFC", password or ""))
    except (VerificationError, InvalidHashError):
        return False


def password_needs_rehash(stored: str) -> bool:
    """True when the stored hash used weaker settings than today's; rehash on the next correct sign-in."""
    return _argon2().check_needs_rehash(stored)
