# LynkProperty

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| property:properties.read | Reads only |
| property:units.read | Reads only |
| property:leases.read | Reads only |
| property:repairs.read | Reads only |
| property:repairs.write | Makes changes |
| property:webhooks | Reads only |
| property:tracking.read | Reads only |
| property:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/property/properties | property:properties.read |
| GET /v1/property/properties/{record} | property:properties.read |
| GET /v1/property/units | property:units.read |
| GET /v1/property/units/{record} | property:units.read |
| GET /v1/property/leases | property:leases.read |
| GET /v1/property/leases/{record} | property:leases.read |
| GET /v1/property/repairs | property:repairs.read |
| GET /v1/property/repairs/{record} | property:repairs.read |
| POST /v1/property/repairs | property:repairs.write |
| PATCH /v1/property/repairs/{record} | property:repairs.write |

```
curl "https://api.lynkomni.com/v1/property/properties" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## property:repairs.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| place | text | No |
| state | text | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
