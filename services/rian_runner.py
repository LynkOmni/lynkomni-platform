"""LynkRian's model runner: asks an open model that runs on this very computer (llama.cpp's server, or any other with the same open chat
address). It only ever calls this computer itself, so no document leaves it; no provider, no key. core/rian.py checks everything it says."""
import json, urllib.request

from core import rian
from services.rian_chat_runner import request


class Pair:
    """Two models of different makers on this computer: the first plans, reads and makes the quick tries, the second the careful ones."""
    def __init__(self, first, second):
        self.first, self.second = first, second

    @property
    def tokens(self):
        return {k: self.first.tokens[k] + self.second.tokens[k] for k in self.first.tokens}

    def __call__(self, prompt):
        n = prompt["try"] - rian.D["quick"]
        turn = prompt["kind"] in ("sum", "words") and 0 <= n < len(rian.D["careful_by"].split(", ")) and rian.D["careful_by"].split(", ")[n] == "first"
        return (self.second if prompt.get("careful") and not turn else self.first)(prompt)


class LocalModel:
    retention = "zero"

    def __init__(self, port=8080, max_tokens=1200, timeout=900, think=False, program=None, brief=0, effort=None):
        if not isinstance(port, int) or not 1024 <= port <= 65535:
            raise ValueError("not a port of this computer")
        self.port, self.program = port, program
        self.max_tokens, self.timeout, self.think = max_tokens, timeout, think     # think: the model's own long thinking, only for a strong server
        self.brief = brief                                                         # at most so many tokens of the model's own thinking before it works something out; 0: none
        self.effort = effort                                                       # for a model that always thinks first ("low", "medium"). Its thinking is never read, only its answer
        self.tokens = {"in": 0, "out": 0}
        self.open = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # never through a proxy

    def __call__(self, prompt):
        # the first try is the model's steadiest answer; later tries are drawn separately, so agreeing means something
        body = {"messages": [{"role": "system", "content": prompt["system"]}, {"role": "user", "content": prompt["user"]}],
                "temperature": 0 if prompt["try"] == 0 else 0.5, "seed": 1000 + prompt["try"], "max_tokens": int(self.max_tokens * ((4 if self.think else 1.25) if prompt.get("careful") else 2 if prompt["kind"] == "read" else 1)),
                "chat_template_kwargs": {"enable_thinking": self.think and bool(prompt.get("careful"))}}
        if self.effort:
            body["chat_template_kwargs"], body["max_tokens"] = {"reasoning_effort": self.effort}, body["max_tokens"] * 3
        elif self.brief and prompt["kind"] not in ("plan", "read"):
            body["chat_template_kwargs"], body["max_tokens"] = {"enable_thinking": True}, body["max_tokens"] + self.brief
            body.update(reasoning_budget_tokens=self.brief, reasoning_budget_message="\nThat is enough. I give the answer in the form asked for.\n")
        elif not prompt.get("careful"):                                       # a careful try writes its notes first, then gives its object
            body["response_format"] = {"type": "json_object"}
        req = request(self, body)
        try:
            with self.open.open(req, timeout=self.timeout) as r:
                out = json.load(r)
        except TimeoutError:
            return ""                                                          # too slow: a try without an answer, never the end of the job
        for k, name in (("in", "prompt_tokens"), ("out", "completion_tokens")):
            self.tokens[k] += out.get("usage", {}).get(name, 0)
        return out["choices"][0]["message"].get("content") or ""
