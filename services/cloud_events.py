"""Notices into the developer's own cloud (build section 11; catalog/developers.v1.json destinations; providers/registry.v1.json cloud_events).

The developer allows LynkOmni's own sending identity on one queue, bus, stream or topic of theirs; LynkOmni never takes a password or a key
of their cloud, and their cloud bills them itself (who_pays user). The message is the same signed notice a web address gets, with the notice's
number for doubles and the endpoint for order. Until LynkOmni has its cloud account the sandbox answers, for practice notices only.

Rules every adapter keeps: put answers "taken" only when the cloud itself said so, else a short reason (no_access, no_such_place, too_busy);
it never keeps a message."""


class CloudEvents:
    signed = False
    def put(self, kind, place, message): raise NotImplementedError


class SandboxCloudEvents(CloudEvents):
    """Takes every practice message; answers can be set to try refusals."""
    def __init__(self): self.answers, self.got = {}, []
    def put(self, kind, place, message):
        a = self.answers.get(place, "taken")
        if a == "taken": self.got.append((kind, place, message))
        return a
