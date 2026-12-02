"""Continue with Google, Microsoft and Apple behind one interface (OUTSIDE SIGN-IN UPDATE, owner 2026-11-29, master blueprint 101;
provider ledger item outside_sign_in, who pays: none).

Each provider is OpenID Connect with the authorization code, PKCE (S256), state and nonce, asking only for openid, name and email.
The provider answers with its permanent number for the person (sub), the name and the email with whether it verified it. LynkOmni
keeps no Google or Microsoft token and one Apple token only to cancel the link when the account is deleted.

SANDBOX: SandboxOutsideProvider plays each provider with labelled sample accounts so every case can be tried (a verified and an
unverified email, a Microsoft work and personal account, an Apple relay address, a refused or cancelled sign-in). The real adapters
(written when the owner's set-up is done, user action outside-sign-in-setup) talk to each provider through the same interface."""
import base64
import hashlib
import secrets


def pkce_pair():
    """(verifier, challenge): the S256 challenge goes to the provider, the verifier stays with the person's own sign-in."""
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(32)).rstrip(b"=").decode()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


def challenge_of(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()


class OutsideProvider:
    """One provider's sign-in."""
    provider = ""

    def authorize(self, state, nonce, challenge, scopes):
        """Where the person is sent (the provider's own page): returns {"url"}."""
        raise NotImplementedError

    def exchange(self, code, verifier):
        """The provider's answer for a code: {"sub", "tenant", "email", "email_verified", "given_name", "family_name", "name",
        "nonce", "revoke_token"} or raises PermissionError when the provider refuses."""
        raise NotImplementedError

    def revoke(self, token):
        """Cancels the link at the provider (Apple, when the account is deleted)."""
        raise NotImplementedError


SAMPLE_ACCOUNTS = {
    "google": [{"sub": "g-1001", "email": "grace.sample@example.com", "email_verified": True, "given_name": "Grace", "family_name": "Uwase"},
               {"sub": "g-1002", "email": "jean.sample@example.com", "email_verified": False, "given_name": "Jean-Claude", "family_name": "HABIMANA"}],
    "microsoft": [{"sub": "m-2001", "tenant": "personal", "email": "ama.sample@example.com", "email_verified": True, "name": "Ama  Kwarteng"},
                  {"sub": "m-2001", "tenant": "work-sample", "email": "ama.work@example.org", "email_verified": True, "name": "Ama Kwarteng"}],
    "apple": [{"sub": "a-3001", "email": "x7k2q9@privaterelay.example", "email_verified": True, "given_name": "Nadia", "family_name": "Rahman", "relay": True},
              {"sub": "a-3002", "email": "lina.sample@example.com", "email_verified": True, "given_name": "Lina", "family_name": "Sato"}],
}


class SandboxOutsideProvider(OutsideProvider):
    """SANDBOX: plays one provider with the sample accounts above (ledger item outside_sign_in)."""

    def __init__(self, provider, accounts=None):
        self.provider = provider
        self.accounts = accounts if accounts is not None else SAMPLE_ACCOUNTS[provider]
        self.pending = {}
        self.revoked = []

    def authorize(self, state, nonce, challenge, scopes):
        if sorted(scopes) != sorted(["openid", "name", "email"]):
            raise ValueError("ask only for openid, name and email")
        self.pending[state] = {"nonce": nonce, "challenge": challenge}
        return {"url": f"sandbox://{self.provider}/authorize?state={state}"}

    def choose(self, state, index=0, refuse=False):
        """The person picks a sample account on the provider's page (or cancels): returns the code the provider sends back."""
        if refuse:
            self.pending.pop(state, None)
            return None
        code = secrets.token_urlsafe(16)
        self.pending[state]["account"] = self.accounts[index]
        self.pending[code] = self.pending.pop(state)
        return code

    def exchange(self, code, verifier):
        p = self.pending.pop(code, None)
        if not p or "account" not in p or challenge_of(verifier) != p["challenge"]:
            raise PermissionError("the provider refused the sign-in")
        a = dict(p["account"])
        a["nonce"] = p["nonce"]
        if self.provider == "apple":
            a["revoke_token"] = "sbx-apple-" + secrets.token_hex(8)
        return a

    def revoke(self, token):
        self.revoked.append(token)
