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
  | "waitlisted"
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

export function rankForElo(elo: number): PlayerRank {
  if (elo >= 1800) return "Diamond";
  if (elo >= 1600) return "Platinum";
  if (elo >= 1400) return "Gold";
  if (elo >= 1200) return "Silver";
  return "Bronze";
}

export function eloChange(
  teamRating: number,
  opponentRating: number,
  won: boolean,
  k = 32,
) {
  const expected = 1 / (1 + 10 ** ((opponentRating - teamRating) / 400));
  return Math.round(k * ((won ? 1 : 0) - expected));
}

export interface GuestRegistration {
  id: string;
  eventId: string;
  shorePaxId: string;
  status: RegistrationStatus;
  waitlistPosition: number | null;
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
