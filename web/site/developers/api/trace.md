# LynkTrace

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| trace:shipments.read | Reads only |
| trace:shipments.write | Makes changes |
| trace:proof.read | Reads only |
| trace:tracking.read | Reads only |
| trace:tracking.events | Reads only |
| trace:passes.read | Reads only |
| trace:passes.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/trace/shipments | trace:shipments.read |
| GET /v1/trace/shipments/{record} | trace:shipments.read |
| POST /v1/trace/shipments | trace:shipments.write |
| GET /v1/trace/proof | trace:proof.read |
| GET /v1/trace/proof/{record} | trace:proof.read |
| GET /v1/trace/passes | trace:passes.read |
| GET /v1/trace/passes/{record} | trace:passes.read |
| POST /v1/trace/passes | trace:passes.write |
| PATCH /v1/trace/passes/{record} | trace:passes.write |

```
curl "https://api.lynkomni.com/v1/trace/shipments" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/trace/shipments" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"carrier":"own_rider","pieces":2}'
```

## trace:shipments.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| order | text | Yes |
| pieces | whole | No |
| scanned | whole | No |
| step | text | No |
| made_at | time | No |
| changed_at | time | No |
| promised_at | time | Yes |
| early | time | Yes |
| late | time | Yes |
| is_late | yesno | No |
| delivered_at | time | Yes |
| problems | whole | No |

## trace:shipments.write

| Field | Type | Optional |
|---|---|---|
| carrier | text | No |
| pieces | whole | No |
| order | text | Yes |
| promised_at | whole | Yes |

## trace:proof.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| delivered | yesno | No |
| hand_overs | list | No |

## trace:passes.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| goods | text | No |
| state | text | No |
| check | text | No |
| why | list | No |
| lines | whole | No |
| holder | text | Yes |
| known | list | No |
| record | object | No |
| changed_at | time | No |

## trace:passes.write

| Field | Type | Optional |
|---|---|---|
| pieces | whole | Yes |
| weight_g | whole | Yes |
| cold_low_tenths | whole | Yes |
| cold_high_tenths | whole | Yes |
| record | object | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| ShipmentCreated | shipment_id |
| ShipmentHandedOver | handover_id |
| ShipmentExceptionRaised | shipment_id |
| ShipmentScanned | shipment_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
