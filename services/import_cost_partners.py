"""The partner that says, and guarantees, what an order costs to bring into another country (ledger import_costs; LynkMarket options,
piece 12). The buyer pays it with the order; the partner pays customs and takes back what customs returns."""


class ImportCosts:
    def costs(self, from_country, to_country, currency, items, fee):
        """items: [{what, origin, code, grams, qty_milli, value}] in whole minor units, never a name or an address of anybody.
        {ok: True, id, duty, tax, clearance} in the same currency, each whole minor units, or {ok: False, reason: not_allowed | unknown, item?}."""
        raise NotImplementedError

    def paid(self, quote_id, order_id):
        """The parcel left the shop, paid in full: the partner now owes customs what it guaranteed."""
        raise NotImplementedError


class SandboxImportCosts(ImportCosts):
    """SANDBOX: made-up rates so that every screen can be tried (duty 5%, tax 15%, clearance 1% of the goods); real ones come only from the partner."""
    def __init__(self): self.n, self.owes = 0, {}

    def costs(self, from_country, to_country, currency, items, fee):
        goods = sum(x["value"] for x in items); duty = (goods * 500 + 5000) // 10000
        self.n += 1
        return {"ok": True, "id": f"sample-{self.n}", "duty": duty, "tax": ((goods + fee + duty) * 1500 + 5000) // 10000, "clearance": (goods * 100 + 5000) // 10000, "status": "sandbox"}

    def paid(self, quote_id, order_id): self.owes[order_id] = quote_id; return True
