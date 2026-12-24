# LynkTrace

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| trace:shipments.read | Reads only |
| trace:shipments.write | Makes changes |
| trace:proof.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/trace/shipments | trace:shipments.read |
| GET /v1/trace/shipments/{record} | trace:shipments.read |
| POST /v1/trace/shipments | trace:shipments.write |
| PATCH /v1/trace/shipments/{record} | trace:shipments.write |
| GET /v1/trace/proof | trace:proof.read |
| GET /v1/trace/proof/{record} | trace:proof.read |

```
curl "https://api.lynkomni.com/v1/trace/shipments" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## What your server can hear about

| Notice | Record |
|---|---|
| ShipmentCreated | shipment_id |
| ShipmentHandedOver | handover_id |
| ShipmentExceptionRaised | shipment_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
