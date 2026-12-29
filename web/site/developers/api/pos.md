# LynkPOS

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| pos:catalog.read | Reads only |
| pos:catalog.write | Makes changes |
| pos:orders.read | Reads only |
| pos:orders.write | Makes changes |
| pos:sales.read | Reads only |
| pos:shifts.read | Reads only |
| pos:tracking.read | Reads only |
| pos:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/pos/catalog | pos:catalog.read |
| GET /v1/pos/catalog/{record} | pos:catalog.read |
| POST /v1/pos/catalog | pos:catalog.write |
| PATCH /v1/pos/catalog/{record} | pos:catalog.write |
| GET /v1/pos/orders | pos:orders.read |
| GET /v1/pos/orders/{record} | pos:orders.read |
| POST /v1/pos/orders | pos:orders.write |
| PATCH /v1/pos/orders/{record} | pos:orders.write |
| GET /v1/pos/sales | pos:sales.read |
| GET /v1/pos/sales/{record} | pos:sales.read |
| GET /v1/pos/shifts | pos:shifts.read |
| GET /v1/pos/shifts/{record} | pos:shifts.read |

```
curl "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-1",
      "name": "Sample coffee 250 g",
      "unit": "each",
      "price_minor": 4500,
      "currency": "USD",
      "barcode": null,
      "sku": null,
      "tracks_stock": true,
      "archived": false,
      "waiting": false,
      "changed_at": 1800000000
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/pos/catalog" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample rice 1 kg","price_minor":1800,"unit":"pack"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| state | GET /v1/pos/orders?state= |
| from | GET /v1/pos/sales?from= |
| to | GET /v1/pos/sales?to= |
| after | GET /v1/pos/catalog?after= |
| only | GET /v1/pos/catalog?only= |

## pos:catalog.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| unit | text | No |
| price_minor | money | No |
| currency | text | No |
| barcode | text | Yes |
| sku | text | Yes |
| tracks_stock | yesno | No |
| archived | yesno | No |
| waiting | yesno | No |
| changed_at | time | No |

## pos:catalog.write

| Field | Type | Optional |
|---|---|---|
| name | text | No |
| price_minor | money | No |
| unit | text | Yes |
| barcode | text | Yes |
| sku | text | Yes |
| tracks_stock | yesno | Yes |

## pos:orders.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| channel | text | No |
| number | text | No |
| state | text | No |
| way | text | No |
| paid | text | No |
| total_minor | money | No |
| currency | text | No |
| reason | text | Yes |
| answer_by | time | Yes |
| sale | text | Yes |
| made_at | time | No |
| changed_at | time | No |
| lines | list | No |

## pos:orders.read lines

| Field | Type | Optional |
|---|---|---|
| product | text | No |
| name | text | No |
| quantity_thousandths | whole | No |
| unit_minor | money | No |
| total_minor | money | No |

## pos:orders.write

| Field | Type | Optional |
|---|---|---|
| channel | text | No |
| number | text | No |
| way | text | No |
| paid | text | No |
| lines | list | No |

## pos:orders.write lines

| Field | Type | Optional |
|---|---|---|
| product | text | No |
| quantity_thousandths | whole | No |
| unit_minor | money | No |

## pos:sales.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| made_at | time | No |
| currency | text | No |
| total_minor | money | No |
| tax_minor | money | No |
| discount_minor | money | No |
| returned_minor | money | No |
| voided | yesno | No |
| lines | list | No |

## pos:sales.read lines

| Field | Type | Optional |
|---|---|---|
| product | text | No |
| quantity_thousandths | whole | No |
| unit_minor | money | No |
| total_minor | money | No |

## pos:shifts.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| currency | text | No |
| opened_at | time | Yes |
| closed_at | time | Yes |
| float_minor | money | Yes |
| counted_minor | money | Yes |
| expected_minor | money | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| SaleRecorded | sale_id |
| SaleVoided | sale_id |
| ReturnRecorded | return_id |
| ProductCreated | product_id |
| ProductUpdated | product_id |
| ProductArchived | product_id |
| ShiftOpened | shift_id |
| ShiftClosed | shift_id |
| OutsideOrderPlaced | order_id |
| OutsideOrderMoved | order_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
