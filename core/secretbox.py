"""How LynkOmni keeps a secret it must use again (a webhook's signing secret): encrypted with AES-256-GCM under the server's own key
(LYNK_SECRETS_KEY), never in plain text. A secret that is only checked uses core/secrethash.py instead.
The development key is for tests and sandboxes only; production keeps its key in the hardware key store (later item webhook_secret_key)."""
import hashlib, os

DEV_KEY = "lynkomni-development-secrets-key-not-for-production"


def _cipher():
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    return AESGCM(hashlib.pbkdf2_hmac("sha256", os.environ.get("LYNK_SECRETS_KEY", DEV_KEY).encode(), b"lynkomni/secretbox/1", 1000))


def seal(secret: str) -> bytes:
    nonce = os.urandom(12)
    return nonce + _cipher().encrypt(nonce, secret.encode(), b"secretbox")


def unseal(sealed: bytes) -> str:
    return _cipher().decrypt(sealed[:12], sealed[12:], b"secretbox").decode()
