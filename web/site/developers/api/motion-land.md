# LynkMotion API (Land)

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| motion-land:units.read | Reads only |
| motion-land:trips.read | Reads only |
| motion-land:places.read | Reads only |
| motion-land:routes.read | Reads only |
| motion-land:maps.read | Reads only |
| motion-land:zones.events | Reads only |
| motion-land:tracking.read | Reads only |
| motion-land:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/motion-land/units | motion-land:units.read |
| GET /v1/motion-land/units/{record} | motion-land:units.read |
| GET /v1/motion-land/trips | motion-land:trips.read |
| GET /v1/motion-land/trips/{record} | motion-land:trips.read |
| GET /v1/motion-land/places | motion-land:places.read |
| GET /v1/motion-land/places/{record} | motion-land:places.read |
| GET /v1/motion-land/routes | motion-land:routes.read |
| GET /v1/motion-land/routes/{record} | motion-land:routes.read |
| GET /v1/motion-land/maps | motion-land:maps.read |
| GET /v1/motion-land/maps/{record} | motion-land:maps.read |
| GET /v1/motion-land/zones | motion-land:zones.events |
| GET /v1/motion-land/zones/{record} | motion-land:zones.events |

```
curl "https://api.lynkomni.com/v1/motion-land/units" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## motion-land:units.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| added_at | time | No |
| on_trip | yesno | No |
| lent_out | yesno | No |
| service_due | yesno | No |

## motion-land:trips.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| unit | text | No |
| started_at | time | Yes |
| ended_at | time | Yes |
| distance_m | whole | Yes |
| duration_s | whole | Yes |

## motion-land:places.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| latitude_udeg | whole | Yes |
| longitude_udeg | whole | Yes |
| accuracy_m | whole | Yes |
| at | time | Yes |

## What your server can hear about

| Notice | Record |
|---|---|
| TripStarted | trip_id |
| TripEnded | trip_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
