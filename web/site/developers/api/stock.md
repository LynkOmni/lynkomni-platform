# LynkStock

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| stock:stock.read | Reads only |
| stock:holds.read | Reads only |
| stock:holds.write | Makes changes |
| stock:transfers.read | Reads only |
| stock:transfers.write | Makes changes |
| stock:reorders.draft | Makes changes |
| stock:tracking.read | Reads only |
| stock:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/stock/stock | stock:stock.read |
| GET /v1/stock/stock/{record} | stock:stock.read |
| GET /v1/stock/holds | stock:holds.read |
| GET /v1/stock/holds/{record} | stock:holds.read |
| POST /v1/stock/holds | stock:holds.write |
| PATCH /v1/stock/holds/{record} | stock:holds.write |
| GET /v1/stock/transfers | stock:transfers.read |
| GET /v1/stock/transfers/{record} | stock:transfers.read |
| POST /v1/stock/transfers | stock:transfers.write |
| POST /v1/stock/reorders | stock:reorders.draft |

```
curl "https://api.lynkomni.com/v1/stock/stock" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Answer

```json
{
  "records": [
    {
      "id": "sample-3",
      "quantity_thousandths": 40000,
      "below_nothing": false,
      "changed_at": 1800000000
    }
  ],
  "next": null
}
```

```
curl -X POST "https://api.lynkomni.com/v1/stock/holds" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"product":"sample-1","quantity_thousandths":2000,"order":"web-1001"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/stock/stock?after= |
| only | GET /v1/stock/stock?only= |

## stock:stock.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| quantity_thousandths | whole | No |
| below_nothing | yesno | No |
| changed_at | time | No |

## stock:holds.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| product | text | No |
| quantity_thousandths | whole | No |
| order | text | No |
| state | text | No |
| ends_at | time | No |

## stock:holds.write

| Field | Type | Optional |
|---|---|---|
| product | text | No |
| quantity_thousandths | whole | No |
| order | text | No |

## stock:transfers.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| leaves_from | text | No |
| goes_to | text | No |
| day | day | Yes |
| items | whole | No |
| state | text | No |
| asked | text | Yes |
| why | text | Yes |

## stock:transfers.write

| Field | Type | Optional |
|---|---|---|
| leaves_from | text | No |
| goes_to | text | No |
| lines | list | No |

## stock:transfers.write lines

| Field | Type | Optional |
|---|---|---|
| item | text | No |
| quantity_thousandths | whole | No |

## stock:reorders.draft

| Field | Type | Optional |
|---|---|---|
| at_or_below_thousandths | whole | No |
| up_to_thousandths | whole | No |

## stock:reorders.draft lines

| Field | Type | Optional |
|---|---|---|
| product | text | No |
| on_hand_thousandths | whole | No |
| order_thousandths | whole | No |

## What your server can hear about

| Notice | Record |
|---|---|
| StockReceived | stock_receipt_id |
| StockAdjusted | adjustment_id |
| StockCounted | count_id |
| NegativeStockFlagged | product_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
