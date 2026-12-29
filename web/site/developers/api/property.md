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

```
curl "https://api.lynkomni.com/v1/property/properties" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/property/repairs" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"place":"practice-place","kind":"plumbing","what":"Sample: the kitchen tap drips"}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/property/properties?after= |
| only | GET /v1/property/properties?only= |

## property:properties.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| kind | text | No |
| country | text | No |
| currency | text | No |
| units | whole | No |

## property:units.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| property | text | No |
| name | text | No |
| kind | text | No |
| area | whole | No |
| closed | yesno | No |
| let_now | yesno | No |

## property:leases.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| unit | text | No |
| kind | text | No |
| first_day | day | No |
| last_day | day | Yes |
| rent_minor | money | No |
| every | text | No |
| state | text | No |
| owed_minor | money | No |
| currency | text | No |

## property:repairs.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| place | text | No |
| state | text | No |
| asked | text | Yes |
| why | text | Yes |

## property:repairs.write

| Field | Type | Optional |
|---|---|---|
| place | text | No |
| unit | text | Yes |
| kind | text | No |
| what | text | No |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
