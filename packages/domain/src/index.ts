export type EventStatus =
  | "draft"
  | "scheduled"
  | "published"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "archived";
export type RegistrationStatus =
  | "registered"
  | "withdrawn"
  | "removed_by_admin"
  | "checked_in"
  | "no_show"
  | "completed";
export type AdminRole =
  | "fleet_admin"
  | "yacht_admin"
  | "programme_manager"
  | "scorer"
  | "read_only";

export interface ProgrammeEvent {
  id: string;
  title: string;
  dateLabel: string;
  timeLabel: string;
  location: string;
  format: string;
  level: string;
  capacity: number;
  registered: number;
  status: EventStatus;
}

export interface Passenger {
  shorePaxId: string;
  accountUid: string;
  name: string;
  bookingNo: string;
  reserPassno: string;
  cardNo: string;
  cabinNo: string;
  sex: string;
  dateOfBirth: string;
  fop: string;
  nationality: string;
  placeOfBirth: string;
  language: string;
  contact: string;
  emerContNo: string;
  emerContName: string;
  emerContEmail: string;
  photo: unknown;
  salutation: string;
  countryCode: string;
  cityName: string;
  statePro: string;
  phoneNumber: string;
  email: string;
  addressLine: string;
  postalCode: string;
  addressType: string;
  smoking?: string;
}

export interface PassengerContextProps {
  userFirstName: string;
  userLastName: string;
  userPassenger: Passenger;
  coPassengers: Passenger[];
}

export type PlayerRank = "Bronze" | "Silver" | "Gold" | "Platinum" | "Diamond";

export type MeritCategory = "journey" | "competitive" | "community" | "fleet";
export type MeritAwardType = "automatic" | "manual";
export type MeritIconKey =
  | "paddle"
  | "victory"
  | "bracket"
  | "finalist"
  | "trophy"
  | "streak"
  | "partners"
  | "regular"
  | "fleet"
  | "seasoned"
  | "sportsmanship"
  | "welcome"
  | "teamwork"
  | "ambassador";

export interface MeritDefinition {
  id: string;
  name: string;
  description: string;
  category: MeritCategory;
  awardType: MeritAwardType;
  iconKey: MeritIconKey;
  threshold?: number;
}

export const MERIT_DEFINITIONS = [
  { id: "first-match", name: "First Match", description: "Completed a first scored pickleball match with RCYC.", category: "journey", awardType: "automatic", iconKey: "paddle", threshold: 1 },
  { id: "first-victory", name: "First Victory", description: "Recorded a first competitive match win.", category: "competitive", awardType: "automatic", iconKey: "victory", threshold: 1 },
  { id: "tournament-competitor", name: "Tournament Competitor", description: "Completed a match in an RCYC knockout tournament.", category: "competitive", awardType: "automatic", iconKey: "bracket", threshold: 1 },
  { id: "finalist", name: "Finalist", description: "Earned a place in a tournament final.", category: "competitive", awardType: "automatic", iconKey: "finalist", threshold: 1 },
  { id: "tournament-champion", name: "Tournament Champion", description: "Won an RCYC tournament final.", category: "competitive", awardType: "automatic", iconKey: "trophy", threshold: 1 },
  { id: "winning-streak", name: "Winning Streak", description: "Won three scored matches in succession.", category: "competitive", awardType: "automatic", iconKey: "streak", threshold: 3 },
  { id: "trusted-partner", name: "Trusted Partner", description: "Completed doubles matches with three different partners.", category: "community", awardType: "automatic", iconKey: "partners", threshold: 3 },
  { id: "court-regular", name: "Court Regular", description: "Completed five scored RCYC matches.", category: "journey", awardType: "automatic", iconKey: "regular", threshold: 5 },
  { id: "fleet-player", name: "Fleet Player", description: "Completed rated matches aboard two RCYC yachts.", category: "fleet", awardType: "automatic", iconKey: "fleet", threshold: 2 },
  { id: "seasoned-player", name: "Seasoned Player", description: "Completed ten scored RCYC matches.", category: "journey", awardType: "automatic", iconKey: "seasoned", threshold: 10 },
  { id: "sportsmanship", name: "Sportsmanship", description: "Recognized for respect, fair play and gracious conduct.", category: "community", awardType: "manual", iconKey: "sportsmanship" },
  { id: "welcoming-spirit", name: "Welcoming Spirit", description: "Helped another guest feel confident and included on court.", category: "community", awardType: "manual", iconKey: "welcome" },
  { id: "great-partner", name: "Great Partner", description: "Recognized for communication, encouragement and teamwork.", category: "community", awardType: "manual", iconKey: "teamwork" },
  { id: "voyage-ambassador", name: "Voyage Ambassador", description: "Made an exceptional contribution to onboard pickleball.", category: "fleet", awardType: "manual", iconKey: "ambassador" },
] as const satisfies readonly MeritDefinition[];

export type MeritId = (typeof MERIT_DEFINITIONS)[number]["id"];

export function meritDefinition(id: string) {
  return MERIT_DEFINITIONS.find((merit) => merit.id === id);
}

export const RCYC_DURP = {
  name: "RCYC DURP",
  minimum: 2,
  maximum: 8,
  provisional: 3.5,
} as const;

function clampRating(value: number) {
  return Math.min(RCYC_DURP.maximum, Math.max(RCYC_DURP.minimum, value));
}

export function legacyEloToDurp(elo: number) {
  return Number(clampRating(3.5 + (elo - 1000) / 400).toFixed(3));
}

export function rcycDurpRating(
  data: { durpRating?: unknown; elo?: unknown } | undefined,
) {
  const stored = Number(data?.durpRating);
  if (Number.isFinite(stored) && stored >= RCYC_DURP.minimum)
    return Number(clampRating(stored).toFixed(3));
  const legacy = Number(data?.elo);
  return Number.isFinite(legacy)
    ? legacyEloToDurp(legacy)
    : RCYC_DURP.provisional;
}

export function rcycDurpReliability(ratedMatches: number) {
  if (ratedMatches <= 0) return 0;
  return Math.min(100, Math.round(100 * (1 - Math.exp(-ratedMatches / 6))));
}

export function rankForDurp(rating: number): PlayerRank {
  if (rating >= 4.5) return "Diamond";
  if (rating >= 4) return "Platinum";
  if (rating >= 3.5) return "Gold";
  if (rating >= 3) return "Silver";
  return "Bronze";
}

export function durpExpectedShare(
  teamRating: number,
  opponentRating: number,
) {
  return 1 / (1 + 10 ** ((opponentRating - teamRating) / 2));
}

export function rcycDurpChange(
  teamRating: number,
  opponentRating: number,
  teamScore: number,
  opponentScore: number,
  ratedMatches: number,
) {
  const points = teamScore + opponentScore;
  if (points <= 0) return 0;
  const actualShare = teamScore / points;
  const expectedShare = durpExpectedShare(teamRating, opponentRating);
  const movement = ratedMatches < 3 ? 0.65 : ratedMatches < 8 ? 0.35 : 0.18;
  return Number((movement * (actualShare - expectedShare)).toFixed(3));
}

export interface GuestRegistration {
  id: string;
  eventId: string;
  shorePaxId: string;
  status: RegistrationStatus;
}

export interface TournamentMatch {
  id: string;
  eventId: string;
  round: number;
  slot: number;
  teamA: string[];
  teamB: string[];
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  status: "pending" | "ready" | "completed";
}

export const EVENT_TRANSITIONS: Readonly<
  Record<EventStatus, readonly EventStatus[]>
> = {
  draft: ["scheduled", "cancelled"],
  scheduled: ["published", "draft", "cancelled"],
  published: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: ["archived"],
  cancelled: ["archived"],
  archived: [],
};

export const PERMISSIONS = {
  fleet_admin: [
    "fleet:manage",
    "voyage:manage",
    "event:publish",
    "result:approve",
    "audit:view",
  ],
  yacht_admin: [
    "voyage:manage",
    "event:publish",
    "result:approve",
    "audit:view",
  ],
  programme_manager: ["event:manage", "registration:manage", "result:submit"],
  scorer: ["attendance:manage", "result:submit"],
  read_only: ["operations:view"],
} as const satisfies Record<AdminRole, readonly string[]>;
