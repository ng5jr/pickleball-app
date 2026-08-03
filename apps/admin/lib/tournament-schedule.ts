import { activityWindow, timeToMinutes } from "./activity-times";
import type { VoyageDaySummary } from "./voyages";

export const MATCH_MINUTES = 20;

export interface PlannedTournamentSession {
  voyageDayId: string;
  startTime: string;
  endTime: string;
  label: string;
  location: string;
  plannedMatches: number;
}

export interface EliminationStage {
  id: string;
  label: string;
  matches: number;
}

const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const roundedDuration = (matches: number) =>
  Math.ceil((matches * MATCH_MINUTES) / 15) * 15;

export function sessionDuration(matches: number) {
  return roundedDuration(matches);
}

export function endTimeForMatches(startTime: string, matches: number) {
  const start = timeToMinutes(startTime);
  if (start === null || matches < 1) return "";
  const end = start + roundedDuration(matches);
  return end < 24 * 60 ? toTime(end) : "";
}

export function tournamentMatchCount(
  activityType: "competitive_singles" | "competitive_doubles",
  capacity: number,
) {
  const teams = activityType === "competitive_singles" ? capacity : Math.floor(capacity / 2);
  return Math.max(0, teams - 1);
}

export function eliminationRounds(teamCount: number) {
  if (teamCount < 2) return [];
  const bracketSize = 2 ** Math.ceil(Math.log2(teamCount));
  const rounds: number[] = [];
  const openingMatches = teamCount - bracketSize / 2;
  if (openingMatches > 0) rounds.push(openingMatches);
  for (let teams = bracketSize / 2; teams > 1; teams /= 2) rounds.push(teams / 2);
  return rounds;
}

function stageLabel(index: number, totalRounds: number) {
  const roundsFromFinal = totalRounds - index;
  if (roundsFromFinal === 1) return "Final";
  if (roundsFromFinal === 2) return "Semifinals";
  if (roundsFromFinal === 3) return "Quarterfinals";
  return index === 0 ? "Opening round" : `Round ${index + 1}`;
}

export function eliminationStages(teamCount: number): EliminationStage[] {
  const rounds = eliminationRounds(teamCount);
  return rounds.map((matches, index) => ({
    id: `stage_${index + 1}`,
    label: stageLabel(index, rounds.length),
    matches,
  }));
}

function matchesThatFit(minutes: number, maximum: number) {
  let matches = Math.min(maximum, Math.floor(minutes / MATCH_MINUTES));
  while (matches > 0 && roundedDuration(matches) > minutes) matches--;
  return matches;
}

export function generateTournamentSchedule(
  days: VoyageDaySummary[],
  selectedDayIds: string[],
  teamCount: number,
) {
  const availableDays = days
    .filter((day) => selectedDayIds.includes(day.id))
    .sort((left, right) => left.calendarDate.localeCompare(right.calendarDate));
  const rounds = eliminationRounds(teamCount);
  const sessions: PlannedTournamentSession[] = [];
  let dayIndex = 0;
  let cursor = availableDays[0] ? activityWindow(availableDays[0]).start : 0;
  let unscheduledMatches = rounds.reduce((sum, matches) => sum + matches, 0);

  rounds.forEach((roundMatches, roundIndex) => {
    let remainingInRound = roundMatches;
    let part = 1;
    while (remainingInRound > 0 && dayIndex < availableDays.length) {
      const day = availableDays[dayIndex]!;
      const window = activityWindow(day);
      cursor = Math.max(cursor, window.start);
      const fit = matchesThatFit(window.end - cursor, remainingInRound);
      if (!fit) {
        dayIndex++;
        cursor = availableDays[dayIndex] ? activityWindow(availableDays[dayIndex]!).start : 0;
        continue;
      }
      const duration = roundedDuration(fit);
      const baseLabel = stageLabel(roundIndex, rounds.length);
      sessions.push({
        voyageDayId: day.id,
        startTime: toTime(cursor),
        endTime: toTime(cursor + duration),
        label: fit === roundMatches ? baseLabel : `${baseLabel} · Part ${part}`,
        location: "The Bowl Club",
        plannedMatches: fit,
      });
      remainingInRound -= fit;
      unscheduledMatches -= fit;
      cursor += duration;
      part++;
    }
  });

  return { sessions, unscheduledMatches };
}

export function sessionMatchCapacity(startTime: string, endTime: string) {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  return start === null || end === null || end <= start
    ? 0
    : Math.floor((end - start) / MATCH_MINUTES);
}
