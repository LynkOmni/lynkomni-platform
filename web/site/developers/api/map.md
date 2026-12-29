# LynkMap

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| map:maps.read | Reads only |
| map:places.read | Reads only |
| map:places.write | Makes changes |
| map:areas.read | Reads only |
| map:areas.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/map/maps | map:maps.read |
| GET /v1/map/maps/{record} | map:maps.read |
| GET /v1/map/places | map:places.read |
| GET /v1/map/places/{record} | map:places.read |
| POST /v1/map/places | map:places.write |
| PATCH /v1/map/places/{record} | map:places.write |
| GET /v1/map/areas | map:areas.read |
| GET /v1/map/areas/{record} | map:areas.read |
| POST /v1/map/areas | map:areas.write |
| PATCH /v1/map/areas/{record} | map:areas.write |

```
curl "https://api.lynkomni.com/v1/map/maps" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/map/places" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"kind":"shop","name":"Corner shop","latitude_udeg":-1286389,"longitude_udeg":36817223,"landmark":"Behind the blue church","public":true}'
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/map/maps?after= |
| only | GET /v1/map/maps?only= |

## map:maps.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| place | text | No |
| kind | text | No |
| lang | text | No |
| name | text | No |
| from_day | day | No |

## map:places.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| name | text | No |
| latitude_udeg | whole | No |
| longitude_udeg | whole | No |
| landmark | text | Yes |
| public | yesno | No |
| version | whole | No |

## map:places.write

| Field | Type | Optional |
|---|---|---|
| kind | text | No |
| name | text | No |
| latitude_udeg | whole | No |
| longitude_udeg | whole | No |
| landmark | text | Yes |
| public | yesno | Yes |

## map:areas.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| name | text | No |
| points | list | No |
| price_minor | money | Yes |
| currency | text | Yes |
| state | text | No |
| version | whole | No |

## map:areas.write

| Field | Type | Optional |
|---|---|---|
| kind | text | No |
| name | text | No |
| points | list | No |
| price_minor | money | Yes |
| currency | text | Yes |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
