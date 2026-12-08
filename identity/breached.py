"""Is this password in a known breach? (PASSWORD UPDATE, owner 2026-12-02, master blueprint section 107; NIST SP 800-63B-4).

The real check runs on LynkOmni's own servers against a downloaded list of breached passwords, by k-anonymity: only the first
five characters of the password's list hash are looked up, the rest is compared locally, and the password itself never leaves
the server, is never logged and is never kept beside a person (later item breached_password_list in providers/registry.v1.json:
the list, its updates and the store it lives in). Until then SandboxBreachedPasswords stands in with a short list of samples,
for tests and the emulators only."""
import hmac, unicodedata


class BreachedPasswords:
    """The interface: True when the password appears in a known breach."""
    def is_compromised(self, password: str) -> bool:   # pragma: no cover - interface
        raise NotImplementedError


class SandboxBreachedPasswords(BreachedPasswords):
    """SANDBOX: a few sample breached passwords (none of them is ever shown to a person as an example)."""
    SAMPLES = ("monkey banana sunset", "summer holidays 2019", "blue ocean waves 88", "i love my family 4ever")

    def __init__(self, extra=()):
        self._known = tuple(unicodedata.normalize("NFC", p) for p in (*self.SAMPLES, *extra))

    def is_compromised(self, password: str) -> bool:
        pw = unicodedata.normalize("NFC", password or "")
        found = False
        for k in self._known:                                  # compare every entry in constant time; never stop early
            found |= hmac.compare_digest(k.encode(), pw.encode())
        return found
