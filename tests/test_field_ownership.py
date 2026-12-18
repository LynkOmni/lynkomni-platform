"""Field ownership between the hubs (catalog/requirements.v1.json INT-001; catalog/o2c.v1.json ownership).

Each record kind has one owner. LynkCRM's engine and pages never bring in LynkInv's or LynkAcc's writing engines, so they can only
show the frozen copies those services hand them (LiveSales.statusFor, LynkAcc's owedBy); LynkInv's, LynkAcc's and the configure,
price and quote engines never bring in LynkCRM's engine, so they cannot overwrite a name, a contact, consent or an activity."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ts", "src")
O2C = json.load(open(os.path.join(ROOT, "catalog", "o2c.v1.json"), encoding="utf-8"))
P2P = json.load(open(os.path.join(ROOT, "catalog", "p2p.v1.json"), encoding="utf-8"))
STOCK = json.load(open(os.path.join(ROOT, "catalog", "stock.v1.json"), encoding="utf-8"))
SOURCING = json.load(open(os.path.join(ROOT, "catalog", "sourcing.v1.json"), encoding="utf-8"))
WORKFORCE = json.load(open(os.path.join(ROOT, "catalog", "workforce.v1.json"), encoding="utf-8"))
PAYROLL = json.load(open(os.path.join(ROOT, "catalog", "payroll.v1.json"), encoding="utf-8"))
EXPENSES = json.load(open(os.path.join(ROOT, "catalog", "expenses.v1.json"), encoding="utf-8"))
COMMISSION = json.load(open(os.path.join(ROOT, "catalog", "commission.v1.json"), encoding="utf-8"))
REVENUE = json.load(open(os.path.join(ROOT, "catalog", "revenue.v1.json"), encoding="utf-8"))
FIXED = json.load(open(os.path.join(ROOT, "catalog", "fixed.v1.json"), encoding="utf-8"))
PORTFOLIO = json.load(open(os.path.join(ROOT, "catalog", "portfolio.v1.json"), encoding="utf-8"))
SUCCESS = json.load(open(os.path.join(ROOT, "catalog", "success.v1.json"), encoding="utf-8"))
CONTROLLING = json.load(open(os.path.join(ROOT, "catalog", "controlling.v1.json"), encoding="utf-8"))
FORECAST = json.load(open(os.path.join(ROOT, "catalog", "forecast.v1.json"), encoding="utf-8"))
PARTNERS = json.load(open(os.path.join(ROOT, "catalog", "partners.v1.json"), encoding="utf-8"))
BOARD = json.load(open(os.path.join(ROOT, "catalog", "board.v1.json"), encoding="utf-8"))
TREASURY = json.load(open(os.path.join(ROOT, "catalog", "treasury.v1.json"), encoding="utf-8"))


def imports(name):
    """The modules a source file brings in for use at run time (type-only imports carry no code)."""
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class FieldOwnership(unittest.TestCase):
    def test_every_kind_has_one_owner(self):
        kinds = [k for owner, v in O2C["ownership"].items() if isinstance(v, list) for k in v]
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertIn("quotes", O2C["ownership"]["lynkinv"])
        self.assertIn("accounts", O2C["ownership"]["lynkcrm"])

    def test_crm_never_brings_in_a_money_engine(self):
        for f in ("crmlive.ts", "crmview.ts", "leadlive.ts", "deallive.ts", "pipeview.ts"):
            self.assertFalse(imports(f) & {"saleslive", "acclive", "stocklive", "taxlive", "glcore"}, f"{f} reads money only through copies")

    def test_money_engines_never_bring_in_the_crm_engine(self):
        for f in ("saleslive.ts", "acclive.ts", "stocklive.ts", "taxlive.ts", "cpqlive.ts", "signlive.ts", "salesview.ts", "invlive.ts", "invview.ts"):
            self.assertNotIn("crmlive", imports(f), f"{f} never writes LynkCRM's records")

    def test_project_shows_deal_plans_as_copies(self):
        """LynkProj shows a deal's plan with its buyer only as LynkCRM's frozen copies (OPP-002, one engine, many doors)."""
        self.assertNotIn("deallive", imports("workview.ts"), "workview.ts reads deal plans only through the copies it is handed")
        text = open(os.path.join(SRC, "deallive.ts"), encoding="utf-8").read()
        self.assertIn("Object.freeze", text[text.index("  plans(who"):])
        self.assertTrue({"leads", "deals", "competitors"} <= set(O2C["ownership"]["lynkcrm"]))

    def test_contracts_are_shown_only_as_copies(self):
        """LynkFiles owns contracts (FIL-01, CPQ-003); LynkCRM and LynkInv show them only as its frozen copies, and the contract
        engine never brings in LynkCRM's or a money engine."""
        for f in ("contractlive.ts", "contractview.ts"):
            self.assertFalse(imports(f) & {"crmlive", "saleslive", "acclive", "stocklive", "taxlive", "glcore"}, f)
        text = open(os.path.join(SRC, "contractlive.ts"), encoding="utf-8").read()
        self.assertIn("Object.freeze", text[text.index("  statusFor(account"):])
        self.assertTrue({"contracts", "clauses", "obligations", "legal_holds"} <= set(O2C["ownership"]["lynkfiles"]))

    def test_crm_shows_sales_as_copies(self):
        text = open(os.path.join(SRC, "saleslive.ts"), encoding="utf-8").read()
        body = text[text.index("statusFor("):text.index("// ---- the one trail")]
        self.assertIn("Object.freeze", body)

    def test_buying_and_paying_have_one_owner_each(self):
        """Procure to pay (ERP-02, catalog/p2p.v1.json ownership): LynkStock owns requests, orders and receipts, LynkAcc owns
        suppliers, bills and payments; neither side, nor LynkCRM, ever writes the other's records except through its engine."""
        kinds = [k for owner, v in P2P["ownership"].items() if isinstance(v, list) for k in v]
        self.assertEqual(len(kinds), len(set(kinds)))
        o2c = {k for v in O2C["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(set(kinds) & o2c, set(), "a record kind belongs to one register only")
        for f in ("suplive.ts", "p2plive.ts", "aplive.ts", "buyview.ts"):
            self.assertNotIn("crmlive", imports(f), f"{f} never writes LynkCRM's records")
        self.assertNotIn("p2plive", imports("aplive.ts"), "paying suppliers never changes an order or a receipt")
        self.assertNotIn("aplive", imports("p2plive.ts"), "buying never pays a bill")


    def test_stock_has_one_owner(self):
        """Items and warehouses (ERP-05, catalog/stock.v1.json ownership): LynkStock owns items, places and moves; LynkAcc only
        posts the cost it is handed. The stock engine never brings in the books, LynkCRM or the buying and paying engines."""
        kinds = STOCK["ownership"]["lynkstock"]
        others = {k for reg in (O2C, P2P) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("stocklive.ts") & {"acclive", "crmlive", "p2plive", "aplive", "saleslive"})
        self.assertNotIn("crmlive", imports("stockview.ts"))


    def test_sourcing_has_one_owner_and_works_on_its_own(self):
        """Sourcing (STK-01, catalog/sourcing.v1.json ownership): LynkStock owns registrations, events, bids, awards and agreements.
        The sourcing engine needs no books (it never brings in LynkAcc's, LynkCRM's or a money engine) and joins LynkAcc's
        supplier list only through LiveSuppliers."""
        kinds = SOURCING["ownership"]["lynkstock"]
        others = {k for reg in (O2C, P2P, STOCK) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("sourcelive.ts") & {"acclive", "crmlive", "p2plive", "aplive", "saleslive", "stocklive", "glcore"})
        self.assertNotIn("crmlive", imports("sourceview.ts"))

    def test_people_and_pay_have_one_owner(self):
        """LynkHR (HR-01 and ERP-07, catalog/workforce.v1.json and catalog/payroll.v1.json ownership): LynkHR owns its people
        records and its pay, time and runs. Pay reaches LynkAcc only as the run's journal through the LiveBooks it is handed, so
        neither engine brings in LynkAcc's engine as running code."""
        kinds = WORKFORCE["ownership"]["lynkhr"] + PAYROLL["ownership"]["lynkhr"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        for f in ("workforcelive.ts", "paylive.ts"):
            self.assertFalse(imports(f) & {"acclive", "crmlive", "p2plive", "aplive", "saleslive", "stocklive", "glcore", "project"}, f)

    def test_expenses_have_one_owner(self):
        """LynkAcc's expenses (ERP-12, catalog/expenses.v1.json ownership): LynkAcc owns claims, their lines, policies, card lines
        and receipts. LynkHR is only the claimant's door and LynkProj, LynkCRM and LynkInv see frozen copies, so the expenses
        engine brings in no other service's engine as running code (LynkAcc and LynkHR reach it only as handed types)."""
        kinds = EXPENSES["ownership"]["lynkacc"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("explive.ts") & {"acclive", "crmlive", "p2plive", "aplive", "saleslive", "stocklive", "glcore", "project", "workforcelive", "paylive", "invlive"})

    def test_commission_has_one_owner(self):
        """LynkCRM's commission (CRM-10, catalog/commission.v1.json ownership): plans, quotas, credits, runs, statements and
        disputes belong to LynkCRM alone; LynkAcc and LynkHR are handed the run, so the engine brings in no money engine."""
        kinds = COMMISSION["ownership"]["lynkcrm"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("comlive.ts") & {"acclive", "paylive", "workforcelive", "invlive", "saleslive", "explive", "aplive", "glcore"})

    def test_contract_revenue_has_one_owner(self):
        """LynkAcc's revenue under contracts (ERP-04, catalog/revenue.v1.json ownership): contracts, their obligations, changes and
        recognition runs belong to LynkAcc alone; LynkInv bills through the engine's door and LynkCRM and LynkProj read frozen copies."""
        kinds = REVENUE["ownership"]["lynkacc"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("revlive.ts") & {"acclive", "invlive", "crmlive", "saleslive", "comlive", "explive", "aplive", "glcore"})
        self.assertNotIn("revlive", imports("invlive.ts"), "LynkInv is handed the engine as a door, never brings it in")

    def test_assets_and_leases_have_one_owner(self):
        """LynkAcc's fixed assets and leases (ERP-08, catalog/fixed.v1.json ownership): components, construction projects, transfers,
        revaluations, counts, insurance and upkeep links, leases and their runs belong to LynkAcc alone; LynkProj and LynkStock read
        frozen copies."""
        kinds = FIXED["ownership"]["lynkacc"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("fixlive.ts") & {"acclive", "invlive", "crmlive", "saleslive", "comlive", "explive", "aplive", "glcore", "revlive", "stocklive"})

    def test_portfolio_has_one_owner(self):
        """LynkProj's portfolio (PRJ-01, catalog/portfolio.v1.json ownership): portfolios, programmes, projects, the work breakdown,
        tasks, links, shared resources, budgets, commitments, actuals, progress and project billing belong to LynkProj alone;
        LynkHR and LynkInv are handed in as doors, so the engine brings in no other service's engine as running code."""
        kinds = PORTFOLIO["ownership"]["lynkproject"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("portlive.ts") & {"acclive", "invlive", "crmlive", "saleslive", "comlive", "explive", "aplive", "glcore", "revlive", "stocklive", "fixlive", "workforcelive", "paylive"})

    def test_success_has_one_owner(self):
        """LynkCRM's customer success (CRM-09, catalog/success.v1.json ownership): subscriptions, onboarding and success plans, health
        inputs and scores, renewals and expansions belong to LynkCRM alone; LynkAcc's revenue engine, LynkInv and LynkProj are handed
        in as doors, so the engine brings in no other service's engine as running code."""
        kinds = SUCCESS["ownership"]["lynkcrm"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED, PORTFOLIO) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("successlive.ts") & {"acclive", "invlive", "crmlive", "saleslive", "comlive", "explive", "aplive", "glcore", "revlive", "stocklive", "fixlive", "workforcelive", "paylive", "portlive"})

    def test_controlling_has_one_owner(self):
        """LynkAcc's controlling (ERP-09, catalog/controlling.v1.json ownership): centres, internal orders, key figures, cycles and
        their runs, budgets, moves and exceptions belong to LynkAcc alone; LynkHR's head count, LynkStock's commitments and its
        purchase gate are doors handed in, so the engine brings in no other service's engine as running code."""
        kinds = CONTROLLING["ownership"]["lynkacc"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED, PORTFOLIO, SUCCESS) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("colive.ts") & {"acclive", "invlive", "crmlive", "saleslive", "comlive", "explive", "aplive", "glcore", "revlive", "stocklive", "fixlive", "workforcelive", "paylive", "portlive", "p2plive", "successlive"})
        self.assertNotIn("colive", imports("p2plive.ts"), "LynkStock is handed the purchase gate, never brings controlling in")

    def test_forecast_has_one_owner(self):
        """LynkCRM's territories, quota plans and forecast (CRM-05, catalog/forecast.v1.json ownership): territory models, moves, quota
        plans, categories, calls, overrides and snapshots belong to LynkCRM's forecast engine alone; the commission quotas stay the
        commission engine's own records and only receive approved quotas through the door; LynkHR is handed in."""
        kinds = FORECAST["ownership"]["lynkcrm"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED, PORTFOLIO, SUCCESS, CONTROLLING) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("forecastlive.ts") & {"acclive", "invlive", "crmlive", "deallive", "saleslive", "comlive", "workforcelive", "paylive", "portlive", "successlive", "colive"}, "LynkCRM's records, LynkHR and the commission engine are handed in, never brought in as running code")

    def test_partners_have_one_owner(self):
        """LynkCRM's partner channel (CRM-06, catalog/partners.v1.json ownership): partners, their people, tiers, registrations,
        conflicts, fee statements and the portal log belong to LynkCRM's partner engine alone; LynkCRM's accounts and deals and
        LynkAcc's books are handed in."""
        kinds = PARTNERS["ownership"]["lynkcrm"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED, PORTFOLIO, SUCCESS, CONTROLLING, FORECAST) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("partnerlive.ts") & {"acclive", "invlive", "crmlive", "deallive", "saleslive", "comlive", "workforcelive", "paylive", "explive", "forecastlive"}, "LynkCRM's records, LynkAcc and the payment partner are handed in, never brought in as running code")

    def test_board_packs_have_one_owner(self):
        """LynkStat's board pack (STA-01, catalog/board.v1.json ownership): packs, typed figures, own measures and the log of looks
        belong to LynkStat's board engine alone; every service it reads is a door handed in, never brought in as running code."""
        kinds = BOARD["ownership"]["lynkstat"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED, PORTFOLIO, SUCCESS, CONTROLLING, FORECAST, PARTNERS) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("boardlive.ts") & {"acclive", "glreport", "crmlive", "deallive", "workforcelive", "servicelive", "successlive", "inboxlive", "forecastlive"}, "every service is a door handed in")


    def test_cash_forecast_has_one_owner(self):
        """LynkAcc's cash forecast (ERP-11B, catalog/treasury.v1.json ownership): forecasts, typed lines, scenarios, minimums,
        snapshots and the log of looks belong to LynkAcc's cash engine alone; it reads the books handed in and takes LynkHR's
        payroll only through its door, never bringing in another engine as running code."""
        kinds = TREASURY["ownership"]["lynkacc"]
        others = {k for reg in (O2C, P2P, STOCK, SOURCING, WORKFORCE, PAYROLL, EXPENSES, COMMISSION, REVENUE, FIXED, PORTFOLIO, SUCCESS, CONTROLLING, FORECAST, PARTNERS, BOARD) for v in reg["ownership"].values() if isinstance(v, list) for k in v}
        self.assertEqual(len(kinds), len(set(kinds)))
        self.assertEqual(set(kinds) & others, set(), "a record kind belongs to one register only")
        self.assertFalse(imports("cashlive.ts") & {"acclive", "glreport", "glbank", "paylive", "workforcelive", "invlive", "aplive"}, "the books are handed in and payroll is a door")

    def test_treasury_instruments_have_one_owner(self):
        """LynkAcc's treasury (ERP-13, catalog/treasury.v1.json ownership): borrowings, covenant tests, debt investments and their
        credit loss estimates, forwards, hedge policies and relationships and currency exposures belong to LynkAcc's treasury engine
        alone; it reads the books handed in and never brings in another engine as running code."""
        kinds = TREASURY["ownership"]["lynkacc"]
        for k in ("borrowing", "covenant_test", "debt_investment", "credit_loss_estimate", "fx_forward", "hedge_policy", "hedge_relationship", "currency_exposure"):
            self.assertIn(k, kinds)
        self.assertFalse(imports("trslive.ts") & {"acclive", "glreport", "glbank", "paylive", "invlive", "aplive", "cashlive"}, "the books are handed in")


if __name__ == "__main__":
    unittest.main()
