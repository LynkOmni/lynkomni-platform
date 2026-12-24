"""A copy of the person's own data sent to their own cloud storage (LynkID, build section 7; providers/registry.v1.json data_copy).

The person connects their own storage on its own page: LynkOmni never sees the password and keeps only the storage's consent reference,
which may only add this one file and never read what is already there. Only the storage's own answer, written by the cloud, says that the
file arrived. The storages' own interfaces are free (who_pays none). Until the application is approved the part stays "Coming to your
country soon."; downloading the file works everywhere meanwhile."""


class DataCopy:
    def ask(self, request_id):
        raise NotImplementedError

    def send(self, consent_ref, copy_id, name, data, sha256):
        raise NotImplementedError


class SandboxDataCopy(DataCopy):
    """SANDBOX: accepts a request and a file and answers "pending"; it never claims a consent or an arrival."""
    def __init__(self): self.sent = {}

    def ask(self, request_id):
        return {"ok": True, "request_id": request_id, "state": "pending", "status": "sandbox"} if isinstance(request_id, str) and request_id else {"ok": False, "reason": "request_needed"}

    def send(self, consent_ref, copy_id, name, data, sha256):
        if not consent_ref: return {"ok": False, "reason": "consent_needed"}
        if copy_id not in self.sent: self.sent[copy_id] = {"to": consent_ref, "name": name, "bytes": len(data), "sha256": sha256}          # the same copy twice is one file
        return {"ok": True, "state": "pending", "status": "sandbox"}
