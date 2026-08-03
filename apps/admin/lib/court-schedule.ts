import "server-only";

export interface CourtSlot {
  voyageDayId: string;
  startTime: string;
  endTime: string;
}

export const slotsOverlap = (left: CourtSlot, right: CourtSlot) =>
  left.voyageDayId === right.voyageDayId &&
  left.startTime < right.endTime &&
  left.endTime > right.startTime;

export function eventSlot(data: FirebaseFirestore.DocumentData): CourtSlot {
  const effective = data.hasPendingChanges
    ? { ...data, ...(data.pendingChanges ?? {}) }
    : data;
  return {
    voyageDayId: String(effective.voyageDayId ?? ""),
    startTime: String(effective.startTime ?? ""),
    endTime: String(effective.endTime ?? ""),
  };
}

export function tournamentSlots(data: FirebaseFirestore.DocumentData): CourtSlot[] {
  return Array.isArray(data.sessions)
    ? data.sessions.map((session: Record<string, unknown>) => ({
        voyageDayId: String(session.voyageDayId ?? ""),
        startTime: String(session.startTime ?? ""),
        endTime: String(session.endTime ?? ""),
      }))
    : [];
}
