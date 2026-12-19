// What each tab shows, worked out from hours.json. No DOM here, so the tests can run it in Node.
// Days: 0 weekday, 1 Saturday, 2 Sunday. Modes: 0 bus, 1 trolleybus, 2 tram, null all of them.

const sum = (list) => list.reduce((a, b) => a + b, 0);
const round = (n) => Math.round(n * 10) / 10;

export const passesAt = (stop, day, hour) => stop[day].map((byHour) => (byHour ? byHour[hour] : 0));

export const headway = (passes) => (passes ? round(60 / passes) : null);

/** [planned, observed, difference, observed as % of planned]; null where it cannot be known. */
export function planAndFact(stop, day, hour, mode) {
  if (!stop) return [null, null, null, null];
  const modes = (mode === null ? stop[day] : [stop[day][mode]]).filter(Boolean);
  const plan = sum(modes.map(([planned]) => planned[hour]));
  // Not one vehicle all day means GPS missed the stop, not that nothing came.
  if (modes.some(([, observed]) => !observed.some(Boolean))) return [plan, null, null, null];
  const fact = round(sum(modes.map(([, observed]) => observed[hour])));
  return [plan, fact, round(fact - plan), plan ? Math.round((fact / plan) * 100) : null];
}

/** The view an address describes; anything missing or damaged falls back to the default. */
export function readState(search, { tabs, hours, hour }) {
  const params = new URLSearchParams(search);
  const pick = (name, allowed, otherwise) => {
    const value = params.has(name) ? Number(params.get(name)) : NaN;
    return allowed(value) ? value : otherwise;
  };
  return {
    tab: tabs.includes(params.get("tab")) ? params.get("tab") : tabs[0],
    day: pick("day", (n) => [0, 1, 2].includes(n), 0),
    hour: pick("hour", (n) => hours.includes(n), hour),
    mode: pick("mode", (n) => [0, 1, 2].includes(n), null),
    sort: pick("sort", (n) => Number.isInteger(n) && n >= 0, null),
    desc: params.get("desc") === "1",
    q: params.get("q") ?? "",
  };
}
