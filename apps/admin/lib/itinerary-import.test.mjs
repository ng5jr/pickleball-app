import assert from "node:assert/strict";
import test from "node:test";
import { shareTurnaroundDays } from "./itinerary-import.ts";

function voyage(number, startDate, locations) {
  return {
    id: `evrima_${number}`,
    yachtId: "evrima",
    voyageNumber: number,
    name: `${locations[0]} to ${locations.at(-1)}`,
    originPort: locations[0],
    destinationPort: locations.at(-1),
    departureAt: `${startDate}T18:00`,
    arrivalAt: `${startDate}T07:00`,
    startDate,
    endDate: new Date(
      Date.parse(`${startDate}T00:00:00Z`) +
        (locations.length - 1) * 86_400_000,
    )
      .toISOString()
      .slice(0, 10),
    days: locations.map((location, index) => {
      const calendarDate = new Date(
        Date.parse(`${startDate}T00:00:00Z`) + index * 86_400_000,
      )
        .toISOString()
        .slice(0, 10);
      return {
        id: `evrima_${number}_${calendarDate}`,
        yachtId: "evrima",
        voyageId: `evrima_${number}`,
        calendarDate,
        sequenceNumber: index + 1,
        dayType: "port",
        location,
        country: "",
        arrivalTime: "07:00",
        departureTime: "18:00",
        source: "itinerary_excel",
      };
    }),
  };
}

test("the next voyage's first day is also the previous voyage's final day", () => {
  const previous = voyage("11260730", "2026-07-30", [
    "Copenhagen",
    "At Sea",
    "Stavanger",
    "Bergen",
    "Geiranger",
    "Alesund",
    "At Sea",
    "At Sea",
    "Heimaey Island",
  ]);
  const next = voyage("11260808", "2026-08-08", ["Reykjavik", "At Sea"]);

  const [normalizedPrevious, normalizedNext] = shareTurnaroundDays([
    previous,
    next,
  ]);

  assert.equal(normalizedPrevious.days.length, 10);
  assert.deepEqual(normalizedPrevious.days.at(-1), {
    ...next.days[0],
    id: "evrima_11260730_2026-08-08",
    voyageId: "evrima_11260730",
    sequenceNumber: 10,
  });
  assert.equal(normalizedPrevious.destinationPort, "Reykjavik");
  assert.equal(normalizedPrevious.endDate, "2026-08-08");

  assert.equal(normalizedNext.days.length, 2);
  assert.equal(normalizedNext.days[0].location, "Reykjavik");
  assert.equal(normalizedNext.days[0].sequenceNumber, 1);
  assert.equal(normalizedNext.startDate, "2026-08-08");
});

test("an already shared turnaround date is not duplicated", () => {
  const previous = voyage("previous", "2026-08-01", ["Bergen", "Reykjavik"]);
  const next = voyage("next", "2026-08-02", ["Reykjavik", "At Sea"]);

  const [normalizedPrevious, normalizedNext] = shareTurnaroundDays([
    previous,
    next,
  ]);

  assert.equal(normalizedPrevious.days.length, 2);
  assert.equal(normalizedNext.days[0].sequenceNumber, 1);
});
