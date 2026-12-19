# lviv-stop-intensity

Table of every Lviv public transport stop: its routes and how many buses, trolleybuses and trams pass in the busiest morning hour.

- **Source:** the city's GTFS timetable, `https://track.ua-gis.com/gtfs/lviv/static.zip`. Planned trips, not observed vehicles.
- **Intensity:** scheduled weekday passes per stop within one clock hour. The hour is the same for all stops: the one between 06:00 and 11:00 with the most passes across the network.
- **Routes:** every route that serves the stop on any day, so a weekend-only route can be listed with no effect on intensity.
- **x / y:** latitude / longitude (WGS 84), as in the original QGIS layer. In QGIS pick `y` as the X field and `x` as the Y field when importing `stops.csv`.

```bash
npm test
npm run build    # download the timetable, rewrite public/stops.json and public/stops.csv
npm run deploy   # build, then publish to Cloudflare Workers
```

Needs Node 22+ and `unzip`; no npm dependencies. Data refreshes only when you run `npm run deploy`.
