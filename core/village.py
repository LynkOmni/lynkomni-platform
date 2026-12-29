"""A village that lists its homes together (section 8; task HOM-28): the income of a month by nights hosted and meals cooked, less a part for the common fund. The same sums as hmVillage in
ts/src/homelive.ts; contract/vectors/stay-rules.v1.json compares both. Every part is whole, they make the income exactly, and the fund takes what is over."""


def month(families, works, price, m):
    """families: id to {name, phone}; works: [{family, day, nights, meals}]; price: {night, meal, fund_bp}. A family without work that month is there with nothing."""
    p = price or {"night": 0, "meal": 0, "fund_bp": 0}; rows = []
    for i in sorted(families):
        w = [x for x in works if x["family"] == i and x["day"][:7] == m]; n, k = sum(x["nights"] for x in w), sum(x["meals"] for x in w)
        rows.append({"family": i, "nights": n, "meals": k, "amount": (n * p["night"] + k * p["meal"]) * (10000 - p["fund_bp"]) // 10000})
    income = sum(r["nights"] * p["night"] + r["meals"] * p["meal"] for r in rows)
    return {"income": income, "fund": income - sum(r["amount"] for r in rows), "families": rows}
