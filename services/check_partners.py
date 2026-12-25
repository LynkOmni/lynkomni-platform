"""LynkCheck's licensed partners (CHECK UPDATE, blueprint 117.9 and 117.13; providers/registry.v1.json check_identity, check_registry and
check_bank_account).

The partner does the regulated check; LynkOmni only asks, and the cloud alone writes the answer (services/check_cases.py partner_answer). The
person or the business that needs the check carries the partner's price, shown first. Each stays "Coming to your country soon." until a partner
is signed there.

Rules every adapter keeps: a request carries its own id, the step and the country, and the person's details go straight from them to the
partner, never through LynkOmni's logs; the answer is passed, failed or unclear with the day it ends, never the document, a number or a date of
birth; asking twice with one id is one check and one fee; the sandbox answers "pending" and never claims a result."""


class CheckPartner:
    STEPS = ()

    def start(self, request_id, step, country):
        raise NotImplementedError


class _Sandbox(CheckPartner):
    def start(self, request_id, step, country):
        if not (isinstance(request_id, str) and request_id): return {"ok": False, "reason": "request_needed"}
        if step not in self.STEPS: return {"ok": False, "reason": "step_not_done_here"}
        if not (isinstance(country, str) and len(country) == 2 and country.isupper()): return {"ok": False, "reason": "country_needed"}
        return {"ok": True, "request_id": request_id, "state": "pending", "status": "sandbox"}


class IdentityPartner(CheckPartner): STEPS = ("identity", "over_age", "address")
class RegistryPartner(CheckPartner): STEPS = ("registry", "owners", "tax_number")
class BankAccountPartner(CheckPartner): STEPS = ("bank_account",)


class SandboxIdentityPartner(_Sandbox, IdentityPartner): """SANDBOX: an ID document and a live face, an age yes or no, an address."""
class SandboxRegistryPartner(_Sandbox, RegistryPartner): """SANDBOX: the country's business registry, its owners and the tax number."""
class SandboxBankAccountPartner(_Sandbox, BankAccountPartner): """SANDBOX: is this bank account in this business's own name?"""
