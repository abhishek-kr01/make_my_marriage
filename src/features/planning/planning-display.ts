export function titleCase(value: string) {
  if (value === "UPI") return value;
  return value
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^./, (char) => char.toUpperCase());
}

export function monthRange(month: string) {
  const from = month + "-01";
  const date = new Date(from + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return { from, to: date.toISOString().slice(0, 10) };
}

export function offsetDate(date: string, days: number, months = 0) {
  const value = new Date(date + "T00:00:00Z");
  value.setUTCMonth(value.getUTCMonth() + months);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function zonedTime(instant: string, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(instant));
}

export function localInstant(date: string, time: string, timezone: string) {
  if (!date) throw new Error("Choose a date for the event time.");
  const wall = Date.parse(date + "T" + time + ":00Z");
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const offsets = [-36, 0, 36].map((hours) => {
    const nearby = wall + hours * 3_600_000;
    return (
      Date.parse(format.format(new Date(nearby)).replace(" ", "T") + ":00Z") -
      nearby
    );
  });
  const options = offsets
    .map((offset) => wall - offset)
    .filter(
      (candidate) => format.format(new Date(candidate)) === date + " " + time,
    );
  if (!options.length)
    throw new Error(
      "That time does not exist in the wedding’s time zone. Choose another time.",
    );
  return new Date(Math.min(...options)).toISOString();
}
