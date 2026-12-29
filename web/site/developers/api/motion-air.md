# LynkMotion API (Air)

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| motion-air:units.read | Reads only |
| motion-air:flights.read | Reads only |
| motion-air:places.read | Reads only |
| motion-air:maps.read | Reads only |
| motion-air:zones.events | Reads only |
| motion-air:tracking.read | Reads only |
| motion-air:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/motion-air/units | motion-air:units.read |
| GET /v1/motion-air/units/{record} | motion-air:units.read |
| GET /v1/motion-air/flights | motion-air:flights.read |
| GET /v1/motion-air/flights/{record} | motion-air:flights.read |
| GET /v1/motion-air/places | motion-air:places.read |
| GET /v1/motion-air/places/{record} | motion-air:places.read |
| GET /v1/motion-air/maps | motion-air:maps.read |
| GET /v1/motion-air/maps/{record} | motion-air:maps.read |
| GET /v1/motion-air/zones | motion-air:zones.events |
| GET /v1/motion-air/zones/{record} | motion-air:zones.events |

```
curl "https://api.lynkomni.com/v1/motion-air/units" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## motion-air:units.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| kind | text | No |
| added_at | time | No |
| on_trip | yesno | No |
| lent_out | yesno | No |
| service_due | yesno | No |

## motion-air:flights.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| unit | text | No |
| kind | text | No |
| state | text | No |
| deadline | time | No |
| is_late | yesno | No |
| filed_at | time | No |

## motion-air:places.read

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
| FlightPlanFiled | flight_id |
| FlightOverdue | flight_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
