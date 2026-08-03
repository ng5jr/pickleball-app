import ExcelJS from "exceljs";

export type ImportYacht = { id: string; name: string };

export type ImportedVoyageDay = {
  id: string;
  yachtId: string;
  voyageId: string;
  calendarDate: string;
  sequenceNumber: number;
  dayType: "port" | "sea";
  location: string;
  country: string;
  arrivalTime: string | null;
  departureTime: string | null;
  source: "itinerary_excel";
};

export type ImportedVoyage = {
  id: string;
  yachtId: string;
  voyageNumber: string;
  name: string;
  originPort: string;
  destinationPort: string;
  departureAt: string;
  arrivalAt: string;
  startDate: string;
  endDate: string;
  days: ImportedVoyageDay[];
};

export type ItineraryImport = {
  voyages: ImportedVoyage[];
  warnings: string[];
  sheetName: string;
  sourceRows: number;
  dateFrom: string;
  dateTo: string;
  portDays: number;
  seaDays: number;
};

type RawDay = {
  date: string;
  destinations: string[];
  countries: string[];
  arrivals: string[];
  departures: string[];
  sea: boolean;
};

function nextCalendarDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function shareTurnaroundDays(voyages: ImportedVoyage[]) {
  const normalized = voyages.map((voyage) => ({
    ...voyage,
    days: voyage.days.map((day) => ({ ...day })),
  }));
  const previousIndexByYacht = new Map<string, number>();

  normalized.forEach((voyage, index) => {
    const previousIndex = previousIndexByYacht.get(voyage.yachtId);
    const previous =
      previousIndex === undefined ? undefined : normalized[previousIndex];
    const firstDay = voyage.days[0];
    const alreadyShared = previous?.endDate === voyage.startDate;
    const consecutive = previous
      ? nextCalendarDate(previous.endDate) === voyage.startDate
      : false;

    if (previous && firstDay && !alreadyShared && consecutive) {
      const sharedDay: ImportedVoyageDay = {
        ...firstDay,
        id: `${previous.id}_${firstDay.calendarDate}`,
        voyageId: previous.id,
        sequenceNumber: previous.days.length + 1,
      };
      previous.days.push(sharedDay);
      previous.destinationPort = sharedDay.location;
      previous.name = `${previous.originPort} to ${sharedDay.location}`;
      previous.arrivalAt = `${sharedDay.calendarDate}T${sharedDay.arrivalTime ?? "23:59"}`;
      previous.endDate = sharedDay.calendarDate;
    }

    previousIndexByYacht.set(voyage.yachtId, index);
  });

  return normalized;
}

const normalized = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("text" in value) return String(value.text ?? "").trim();
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
  }
  return String(value).trim();
}

function excelDate(value: ExcelJS.CellValue): string {
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === "number")
    date = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
  else {
    const text = cellText(value);
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.valueOf())) date = parsed;
  }
  if (!date || Number.isNaN(date.valueOf())) return "";
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function excelTime(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined || value === "") return "";
  if (value instanceof Date)
    return `${String(value.getUTCHours()).padStart(2, "0")}:${String(value.getUTCMinutes()).padStart(2, "0")}`;
  if (typeof value === "number") {
    const minutes = Math.round((value % 1) * 24 * 60) % (24 * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }
  const text = cellText(value);
  const match = text.match(/(\d{1,2}):(\d{2})/);
  if (match) return `${match[1]!.padStart(2, "0")}:${match[2]!}`;
  return "";
}

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))];
}

export async function parseItineraryWorkbook(
  buffer: Buffer,
  yachts: ImportYacht[],
): Promise<ItineraryImport> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Uint8Array.from(buffer).buffer);
  const sheet = workbook.worksheets.find(
    (candidate) => candidate.name.trim().toLowerCase() === "all",
  );
  if (!sheet) throw new Error('The workbook must contain a sheet named "ALL".');

  const columns = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, column) => {
    columns.set(normalized(cellText(cell.value)), column);
  });
  const required = ["Yacht", "Cruise Number", "Date", "Country", "ETA", "ETD"];
  for (const name of required)
    if (!columns.has(normalized(name)))
      throw new Error(`The "ALL" sheet is missing the "${name}" column.`);
  const destinationColumn =
    columns.get("destination") ?? columns.get("desination");
  if (!destinationColumn)
    throw new Error('The "ALL" sheet is missing the "Destination" column.');

  const yachtByName = new Map(
    yachts.flatMap((yacht) => [
      [normalized(yacht.name), yacht],
      [normalized(yacht.id), yacht],
    ]),
  );
  const groups = new Map<
    string,
    {
      yacht: ImportYacht;
      cruiseNumber: string;
      days: Map<string, RawDay>;
    }
  >();
  const warnings = new Set<string>();
  let sourceRows = 0;

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const yachtName = cellText(row.getCell(columns.get("yacht")!).value);
    const cruiseNumber = cellText(
      row.getCell(columns.get("cruisenumber")!).value,
    ).replace(/\.0+$/, "");
    const date = excelDate(row.getCell(columns.get("date")!).value);
    if (!yachtName && !cruiseNumber && !date) continue;
    sourceRows += 1;
    const yacht = yachtByName.get(normalized(yachtName));
    if (!yacht) {
      warnings.add(`Yacht "${yachtName || "blank"}" is not configured.`);
      continue;
    }
    if (!cruiseNumber || !date) {
      warnings.add(`Row ${rowNumber} has no cruise number or valid date.`);
      continue;
    }
    const destination = cellText(row.getCell(destinationColumn).value);
    const country = cellText(row.getCell(columns.get("country")!).value);
    const arrival = excelTime(row.getCell(columns.get("eta")!).value);
    const departure = excelTime(row.getCell(columns.get("etd")!).value);
    const isSea = /^(sailing\s*time|at\s*sea)$/i.test(destination);
    const groupKey = `${yacht.id}:${cruiseNumber}`;
    let group = groups.get(groupKey);
    if (!group) {
      group = { yacht, cruiseNumber, days: new Map() };
      groups.set(groupKey, group);
    }
    let day = group.days.get(date);
    if (!day) {
      day = {
        date,
        destinations: [],
        countries: [],
        arrivals: [],
        departures: [],
        sea: true,
      };
      group.days.set(date, day);
    }
    if (!isSea && destination) day.destinations.push(destination);
    if (!isSea && country) day.countries.push(country);
    if (arrival) day.arrivals.push(arrival);
    if (departure) day.departures.push(departure);
    day.sea = day.sea && isSea;
  }

  const parsedVoyages = [...groups.values()]
    .map((group): ImportedVoyage | null => {
      const rawDays = [...group.days.values()].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      if (!rawDays.length) return null;
      const voyageId = `${group.yacht.id}_${group.cruiseNumber}`;
      const days = rawDays.map((day, index): ImportedVoyageDay => {
        const destinations = unique(day.destinations);
        const countries = unique(day.countries);
        const location = day.sea
          ? "At Sea"
          : destinations
              .map((destination, destinationIndex) => {
                const country =
                  countries[destinationIndex] ??
                  (countries.length === 1 ? countries[0] : "");
                return country ? `${destination}, ${country}` : destination;
              })
              .join(" · ");
        return {
          id: `${voyageId}_${day.date}`,
          yachtId: group.yacht.id,
          voyageId,
          calendarDate: day.date,
          sequenceNumber: index + 1,
          dayType: day.sea ? "sea" : "port",
          location: location || "At Sea",
          country: countries.join(" · "),
          arrivalTime: day.arrivals.length
            ? [...day.arrivals].sort()[0]!
            : null,
          departureTime: day.departures.length
            ? [...day.departures].sort().at(-1)!
            : null,
          source: "itinerary_excel",
        };
      });
      const first = days[0]!;
      const last = days.at(-1)!;
      return {
        id: voyageId,
        yachtId: group.yacht.id,
        voyageNumber: group.cruiseNumber,
        name: `${first.location} to ${last.location}`,
        originPort: first.location,
        destinationPort: last.location,
        departureAt: `${first.calendarDate}T${first.departureTime ?? "00:00"}`,
        arrivalAt: `${last.calendarDate}T${last.arrivalTime ?? "23:59"}`,
        startDate: first.calendarDate,
        endDate: last.calendarDate,
        days,
      };
    })
    .filter((voyage): voyage is ImportedVoyage => voyage !== null)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const voyages = shareTurnaroundDays(parsedVoyages);

  if (!voyages.length)
    throw new Error("No valid itineraries were found in the workbook.");
  const allDays = voyages.flatMap((voyage) => voyage.days);
  const allDates = allDays
    .map((day) => day.calendarDate)
    .sort((a, b) => a.localeCompare(b));
  return {
    voyages,
    warnings: [...warnings],
    sheetName: sheet.name,
    sourceRows,
    dateFrom: allDates[0]!,
    dateTo: allDates.at(-1)!,
    portDays: allDays.filter((day) => day.dayType === "port").length,
    seaDays: allDays.filter((day) => day.dayType === "sea").length,
  };
}
