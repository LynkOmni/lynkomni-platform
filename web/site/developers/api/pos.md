# LynkPOS

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| pos:catalog.read | Reads only |
| pos:catalog.write | Makes changes |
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
      "made_at": 1800000000,
      "changed_at": 1800000000,
      "name": "Sample coffee 250 g",
      "price_minor": 4500
    }
  ],
  "next": null
}
```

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

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
