"""The country payroll engine (enterprise step 5b; catalog/payroll.v1.json engine; providers/registry.v1.json payroll_engine).

LynkHR works out pay (salary by days on staff, allowances, overtime, arrears, unused leave), but tax and social contributions
come only from a validated country payroll engine or licensed payroll partner: LynkHR never invents a statutory rate. The
business pays the engine's fee, shown first or inside its plan (who_pays user). The engine stays "Coming to your country soon."
until a partner is signed there; meanwhile the sandbox below and its TypeScript twin (ts/src/paylive.ts SandboxPayrollEngine)
show the steps with made-up flat rates, and every run they calculate is labelled Sample.

Rules every adapter keeps: the request carries only each person's staff id and taxable pay in whole minor units for one country
and month (never a name, tax number or bank detail in LynkOmni's logs); the answer gives whole minor units per person; the run
keeps the engine's name and version.
"""

SANDBOX_BP = {"employee_tax": 1000, "employee_social": 500, "employer_social": 800}


def _half_away(n, bp):
    q, r = divmod(abs(n) * bp, 10000)
    v = q + (1 if 2 * r >= 10000 else 0)
    return v if n >= 0 else -v


class PayrollEngine:
    name = ""
    version = ""
    sample = False

    def calculate(self, country, period, items):
        raise NotImplementedError


class SandboxPayrollEngine(PayrollEngine):
    """SANDBOX: made-up flat rates to show the steps; never a real country's law."""
    name, version, sample = "sandbox", "1", True

    def calculate(self, country, period, items):
        if not (isinstance(country, str) and len(country) == 2 and country.isupper()) or not (isinstance(period, str) and len(period) == 7 and period[4] == "-"):
            return {"ok": False, "why": "pay_why_engine"}
        out = []
        for i in items:
            t = i["taxable"]
            if not isinstance(t, int) or isinstance(t, bool):
                return {"ok": False, "why": "pay_why_amount"}
            out.append({"person": i["person"], "employeeTax": _half_away(t, SANDBOX_BP["employee_tax"]),
                        "employeeSocial": _half_away(t, SANDBOX_BP["employee_social"]), "employerSocial": _half_away(t, SANDBOX_BP["employer_social"])})
        return {"ok": True, "results": out, "status": "sandbox"}
