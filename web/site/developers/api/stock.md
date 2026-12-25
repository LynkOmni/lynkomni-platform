# LynkStock

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| stock:stock.read | Reads only |
| stock:stock.hold | Makes changes |
| stock:transfers.write | Makes changes |
| stock:reorders.draft | Makes changes |
| stock:tracking.read | Reads only |
| stock:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/stock/stock | stock:stock.read |
| GET /v1/stock/stock/{record} | stock:stock.read |
| POST /v1/stock/stock | stock:stock.hold |
| POST /v1/stock/transfers | stock:transfers.write |
| PATCH /v1/stock/transfers/{record} | stock:transfers.write |
| POST /v1/stock/reorders | stock:reorders.draft |
| PATCH /v1/stock/reorders/{record} | stock:reorders.draft |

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

## stock:stock.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| quantity_thousandths | whole | No |
| below_nothing | yesno | No |
| changed_at | time | No |

## What your server can hear about

| Notice | Record |
|---|---|
| StockReceived | stock_receipt_id |
| StockAdjusted | adjustment_id |
| StockCounted | count_id |
| NegativeStockFlagged | product_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
