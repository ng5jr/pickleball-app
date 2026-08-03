export const todayDate = () => new Date().toISOString().slice(0, 10);

export function isCurrentOrFutureVoyage(
  data: { endDate?: unknown },
  today = todayDate(),
) {
  const endDate = String(data.endDate ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(endDate) && endDate >= today;
}
