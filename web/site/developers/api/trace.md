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
  -d '{"ref":"ORDER-1001","weights_g":[1200,800],"legs":[{"mode":"road","carrier":"Our own","leaves_from":"Shop","goes_to":"Clinic","leave":1830000000,"arrive":1830007200,"cost_minor":0,"currency":"KES"}]}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/trace/shipments?after= |
| only | GET /v1/trace/shipments?only= |

## trace:shipments.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| ref | text | No |
| pieces | whole | No |
| delivered | whole | No |
| step | text | No |
| arrive | time | Yes |
| early | time | Yes |
| late | time | Yes |
| problems_open | list | No |
| asked | text | Yes |
| why | text | Yes |

## trace:shipments.write

| Field | Type | Optional |
|---|---|---|
| ref | text | No |
| weights_g | list | No |
| legs | list | No |
| promised | whole | Yes |

## trace:proof.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| hand_overs | list | No |
| gaps | whole | No |
| sealed | yesno | No |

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
