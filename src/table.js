const MORNING = [6, 7, 8, 9, 10];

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

/** GTFS file contents in, one row per stop out, with passes in the network's busiest weekday morning hour. */
export function buildTable({ stops, routes, calendar, trips, stopTimes }) {
  // shortcut: ignores date ranges and calendar_dates (identical / empty in this feed), handle them if that changes
  const weekday = new Set([...parse(calendar)].filter((s) => s.wednesday === "1").map((s) => s.service_id));
  const routeById = new Map([...parse(routes)].map((r) => [r.route_id, { name: r.route_short_name, mode: modeOf(r) }]));
  const tripById = new Map(
    [...parse(trips)].map((t) => [t.trip_id, { route: routeById.get(t.route_id), weekday: weekday.has(t.service_id) }]),
  );

  const seen = new Map(); // stop_id -> route names per mode, and weekday passes per mode and hour
  const total = {};
  for (const { trip_id, departure_time, stop_id } of parse(stopTimes)) {
    const trip = tripById.get(trip_id);
    const { name, mode } = trip.route;
    if (!seen.has(stop_id)) seen.set(stop_id, { names: { buses: new Set(), trolleys: new Set(), trams: new Set() }, passes: {} });
    const stop = seen.get(stop_id);
    stop.names[mode].add(name);
    if (!trip.weekday) continue;
    const hour = parseInt(departure_time, 10);
    total[hour] = (total[hour] ?? 0) + 1;
    stop.passes[mode + hour] = (stop.passes[mode + hour] ?? 0) + 1;
  }

  const peakHour = MORNING.reduce((best, h) => ((total[h] ?? 0) > (total[best] ?? 0) ? h : best));
  if (!total[peakHour]) throw new Error("No weekday morning service in the feed");

  const taken = new Set();
  const rows = [...parse(stops)]
    .map((s) => {
      // Riders see the code in the name; stop_code is often blank, but right when the name copies a neighbour's.
      const [, name, printed] = s.stop_name.match(/^(.*?)\s*(?:\(([\d-]+)\))?$/);
      const own = /^[\d-]+$/.test(s.stop_code) ? s.stop_code.replace(/^0+/, "") : "";
      const code = printed && !(taken.has(printed) && own && !taken.has(own)) ? printed : own;
      taken.add(code);
      const { names, passes } = seen.get(s.stop_id) ?? { names: {}, passes: {} };
      const list = (mode) => [...(names[mode] ?? [])].sort((a, b) => a.localeCompare(b, "uk", { numeric: true })).join(" ");
      const [buses, trolleys, trams] = ["buses", "trolleys", "trams"].map(list);
      return {
        code,
        name,
        x: Number(s.stop_lat),
        y: Number(s.stop_lon),
        buses,
        trolleys,
        trams,
        busPerHour: passes["buses" + peakHour] ?? 0,
        trolleyPerHour: passes["trolleys" + peakHour] ?? 0,
        tramPerHour: passes["trams" + peakHour] ?? 0,
        modes: [buses && "А", trolleys && "Тр", trams && "Т"].filter(Boolean).join("/"),
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code, "uk", { numeric: true }))
    .map((row, i) => ({ fid: i + 1, ...row }));

  return { peakHour, rows };
}

export const toCsv = (lines) =>
  lines.map((cells) => cells.map((c) => (/[",\n]/.test(c ?? "") ? `"${c.replaceAll('"', '""')}"` : (c ?? ""))).join(",") + "\n").join("");
