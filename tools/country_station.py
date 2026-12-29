#!/usr/bin/env python3
"""LynkStation's settings in every country pack (STATION UPDATE, blueprint 88.19 and 88.20). Rule 0.5: a country adds only data.

  station.unit                  the legal unit fuel is sold in (litre, us_gallon, imperial_gallon); null: the business chooses, and its
                                receipts name the unit
  station.regulated_prices      whether an official price is set by the government (null: not yet confirmed; the business says so itself)
  station.discount_below_legal  whether a discount may go below that price (null or false: never)
  station.base_temperature      whether fuel is sold and delivered at a standard temperature (null: nothing is corrected)
  station.card_at_charger       whether a charger must take a contactless card (null: not yet confirmed; always offered where it can)
  station.sealed_meter          whether signed readings of a charger must be kept for the driver (null: kept where the charger gives them)
  station.assisted_fuelling     whether staff must help a driver who asks (null: the help button is always there)
  station.delivery_licence      whether delivering fuel or gas needs a licence (null: delivery stays "Coming to your country soon.")
  station.plate_days_max        how long a number plate of a drive-off may be kept (null: plates are not kept)

Nothing is invented: every value starts unknown and unconfirmed (ledger item station_country_rules).
  python3 tools/country_station.py          writes the field into every pack (keeps confirmed values)
  python3 tools/country_station.py --check  fails when a pack lacks it (tests/test_station.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = os.path.join(ROOT, "contract", "country-packs")
DEFAULT = {"unit": None, "regulated_prices": None, "discount_below_legal": None, "base_temperature": None, "card_at_charger": None, "sealed_meter": None,
           "assisted_fuelling": None, "delivery_licence": None, "plate_days_max": None, "confirmed": False,
           "note": "Set per country after the lawyer's review of its fuel, charging and price rules (ledger item station_country_rules); unknown until then."}


def main(argv):
    names = sorted(n for n in os.listdir(PACKS) if n.endswith(".json"))
    if "--check" in argv:
        bad = [n for n in names if "station" not in json.load(open(os.path.join(PACKS, n), encoding="utf-8"))]
        if bad:
            print(f"{len(bad)} packs lack station settings (run python3 tools/country_station.py)"); return 1
        print("every pack has its station settings"); return 0
    for n in names:
        path = os.path.join(PACKS, n)
        with open(path, encoding="utf-8") as f: p = json.load(f)
        if "station" not in p:
            p["station"] = json.loads(json.dumps(DEFAULT))
        with open(path, "w", encoding="utf-8") as f: f.write(json.dumps(p, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote station settings into {len(names)} packs"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
