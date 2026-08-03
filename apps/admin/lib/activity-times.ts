import type { VoyageDaySummary } from "./voyages";

const QUARTER_HOUR = 15;

export const quarterHourOptions = Array.from(
  { length: (24 * 60) / QUARTER_HOUR },
  (_, index) => {
    const value = index * QUARTER_HOUR;
    return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  },
);

export function timeToMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]),
    minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function isQuarterHour(value: string) {
  const minutes = timeToMinutes(value);
  return minutes !== null && minutes % QUARTER_HOUR === 0;
}

export function activityWindow(day: Pick<VoyageDaySummary, "dayType" | "arrivalTime" | "departureTime">) {
  const arrival = day.dayType === "port" && day.arrivalTime
      ? timeToMinutes(day.arrivalTime)
      : 0,
    departure = day.dayType === "port" && day.departureTime
      ? timeToMinutes(day.departureTime)
      : 23 * 60 + 45;
  return {
    start: Math.ceil((arrival ?? 0) / QUARTER_HOUR) * QUARTER_HOUR,
    end: Math.floor((departure ?? 23 * 60 + 45) / QUARTER_HOUR) * QUARTER_HOUR,
  };
}

export function activityTimeOptions(day: Pick<VoyageDaySummary, "dayType" | "arrivalTime" | "departureTime">) {
  const { start, end } = activityWindow(day),
    options: string[] = [];
  for (let value = start; value <= end; value += QUARTER_HOUR) {
    options.push(
      `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`,
    );
  }
  return options;
}

export function isWithinActivityWindow(
  day: Pick<VoyageDaySummary, "dayType" | "arrivalTime" | "departureTime">,
  startTime: string,
  endTime: string,
) {
  const startValue = timeToMinutes(startTime),
    endValue = timeToMinutes(endTime),
    window = activityWindow(day);
  return (
    isQuarterHour(startTime) &&
    isQuarterHour(endTime) &&
    startValue !== null &&
    endValue !== null &&
    startValue >= window.start &&
    endValue <= window.end &&
    startValue < endValue
  );
}
