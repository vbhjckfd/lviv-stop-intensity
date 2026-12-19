const MORNING = [6, 7, 8, 9, 10];
const MODES = ["buses", "trolleys", "trams"];
const DAYS = ["wednesday", "saturday", "sunday"]; // Wednesday stands for every weekday

function splitCsv(line) {
  if (!line.includes('"')) return line.split(",");
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]);
}

function* parse(text) {
  const [head, ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const keys = splitCsv(head);
  for (const line of lines) {
    if (!line) continue;
    const cells = splitCsv(line);
    yield Object.fromEntries(keys.map((k, i) => [k, cells[i] ?? ""]));
  }
}

// The feed types trolleybuses as buses (route_type 3); only the "Тр" prefix tells them apart.
const modeOf = (route) => (route.route_type === "0" ? "trams" : route.route_short_name.startsWith("Тр") ? "trolleys" : "buses");

/**
 * GTFS file contents in, one row per stop out, with passes in the network's busiest weekday morning hour.
 * `stopIds` and `hours` follow the order of `rows`; `hours[stop][day][mode][hour]` is the number of passes.
 */
export function buildTable({ stops, routes, calendar, trips, stopTimes }) {
  // shortcut: ignores date ranges and calendar_dates (identical / empty in this feed), handle them if that changes
  const daysByService = new Map([...parse(calendar)].map((s) => [s.service_id, DAYS.flatMap((day, i) => (s[day] === "1" ? [i] : []))]));
  const routeById = new Map([...parse(routes)].map((r) => [r.route_id, { name: r.route_short_name, mode: modeOf(r) }]));
  const tripById = new Map(
    [...parse(trips)].map((t) => [t.trip_id, { route: routeById.get(t.route_id), days: daysByService.get(t.service_id) ?? [] }]),
  );

  const unserved = () => ({
    names: { buses: new Set(), trolleys: new Set(), trams: new Set() },
    hours: DAYS.map(() => MODES.map(() => Array(24).fill(0))),
  });
  const seen = new Map(); // stop_id -> route names per mode, and passes per day type, mode and hour
  const total = {};
  for (const { trip_id, departure_time, stop_id } of parse(stopTimes)) {
    const trip = tripById.get(trip_id);
    const { name, mode } = trip.route;
    if (!seen.has(stop_id)) seen.set(stop_id, unserved());
    const stop = seen.get(stop_id);
    stop.names[mode].add(name);
    const hour = parseInt(departure_time, 10) % 24; // GTFS writes 00:10 after a late trip as 24:10
    for (const day of trip.days) {
      stop.hours[day][MODES.indexOf(mode)][hour]++;
      if (day === 0) total[hour] = (total[hour] ?? 0) + 1;
    }
  }

  const peakHour = MORNING.reduce((best, h) => ((total[h] ?? 0) > (total[best] ?? 0) ? h : best));
  if (!total[peakHour]) throw new Error("No weekday morning service in the feed");

  const taken = new Set();
  const table = [...parse(stops)]
    .map((s) => {
      // Riders see the code in the name; stop_code is often blank, but right when the name copies a neighbour's.
      const [, name, printed] = s.stop_name.match(/^(.*?)\s*(?:\(([\d-]+)\))?$/);
      const own = /^[\d-]+$/.test(s.stop_code) ? s.stop_code.replace(/^0+/, "") : "";
      const code = printed && !(taken.has(printed) && own && !taken.has(own)) ? printed : own;
      taken.add(code);
      const { names, hours } = seen.get(s.stop_id) ?? unserved();
      const list = (mode) => [...names[mode]].sort((a, b) => a.localeCompare(b, "uk", { numeric: true })).join(" ");
      const [buses, trolleys, trams] = MODES.map(list);
      const [busPerHour, trolleyPerHour, tramPerHour] = hours[0].map((byHour) => byHour[peakHour]);
      const row = {
        code,
        name,
        x: Number(s.stop_lat),
        y: Number(s.stop_lon),
        buses,
        trolleys,
        trams,
        busPerHour,
        trolleyPerHour,
        tramPerHour,
        modes: [buses && "А", trolleys && "Тр", trams && "Т"].filter(Boolean).join("/"),
      };
      return { id: s.stop_id, row, hours };
    })
    .sort((a, b) => a.row.code.localeCompare(b.row.code, "uk", { numeric: true }));

  return {
    peakHour,
    rows: table.map(({ row }, i) => ({ fid: i + 1, ...row })),
    stopIds: table.map(({ id }) => id),
    hours: table.map((stop) => stop.hours),
  };
}

export const toCsv = (lines) =>
  lines.map((cells) => cells.map((c) => (/[",\n]/.test(c ?? "") ? `"${c.replaceAll('"', '""')}"` : (c ?? ""))).join(",") + "\n").join("");
