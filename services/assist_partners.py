"""LynkAssist's partners (catch-up 8, v0.216.0; catalog/agents.v1.json model and harmful): the language model that proposes
plans and the content safety check for languages beyond LynkOmni's own first check. Both sit behind these interfaces with
sandboxes and stay off for real users until signed in the provider ledger (assist_model, content_safety). A model is used only
when its signed agreement says it keeps nothing it is sent; it is sent only a cleaned prompt and LynkOmni keeps only its
fingerprint. The TypeScript engine (ts/src/agentlive.ts) has the same sandbox planner (agSandboxPlanner)."""
import hashlib
import re


class AssistModel:
    retention = "kept"

    def plan(self, prompt, tools):
        raise NotImplementedError


class SandboxAssistModel(AssistModel):
    """SANDBOX: a fixed reading of the request into the agent's own tools; keeps nothing."""
    retention = "zero"
    KEYS = {"crm_find_contact": ("contact",), "crm_draft_email": ("draft",), "inv_read_invoice": ("invoice",),
            "acc_read_centre": ("centre", "center"), "acc_explain_variance": ("variance", "over budget"),
            "acc_simulate_cycle": ("simulate",), "acc_draft_budget_move": ("move budget", "budget move")}

    def plan(self, prompt, tools):
        t = prompt.lower()
        ids = re.findall(r"\b[A-Z]{1,6}-\d+\b", prompt)
        return [{"tool": tool, "args": {"id": ids[0]} if ids else {}} for tool in tools if any(k in t for k in self.KEYS.get(tool, ()))]


def clean_prompt(text):
    """Email addresses, card numbers and phone numbers removed; the fingerprint is all LynkOmni keeps."""
    out = re.sub(r"[^\s@]+@[^\s@]+\.[^\s@]+", "•••", text)
    out = re.sub(r"\b(?:\d[ -]?){13,19}\b", "•••", out)
    out = re.sub(r"\+?\d[\d ()-]{7,}\d", "•••", out)
    return {"text": out, "fingerprint": hashlib.sha256(text.encode("utf-8")).hexdigest()}


class ContentSafety:
    def check(self, text, language):
        raise NotImplementedError


class SandboxContentSafety(ContentSafety):
    """SANDBOX: answers "clear" for every language beyond LynkOmni's own English first check, labelled as a sandbox."""
    def check(self, text, language):
        if not isinstance(text, str) or not isinstance(language, str) or not language:
            return {"ok": False, "reason": "text_needed"}
        return {"ok": True, "categories": [], "status": "sandbox"}
