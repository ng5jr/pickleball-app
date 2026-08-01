import type { Passenger, PassengerContextProps } from "@rcyc/domain";

const names = [
  "Alexandra Morgan",
  "Daniel Morgan",
  "Sofia Bennett",
  "James Bennett",
  "Maya Chen",
  "Oliver Chen",
  "Elena Rossi",
  "Marco Rossi",
];
export const mockPassengers: Passenger[] = names.map((name, index) => ({
  shorePaxId: `TEST-PAX-${String(index + 1).padStart(3, "0")}`,
  accountUid: `test-account-${index + 1}`,
  name,
  bookingNo: `TEST-BOOKING-${Math.floor(index / 2) + 1}`,
  reserPassno: String(index + 1),
  cardNo: `TEST-${1000 + index}`,
  cabinNo: `${String(601 + Math.floor(index / 2))}`,
  sex: index % 2 ? "M" : "F",
  dateOfBirth: "1985-01-01",
  fop: "",
  nationality: index < 2 ? "United States" : "United Kingdom",
  placeOfBirth: "",
  language: "en",
  contact: "",
  emerContNo: "",
  emerContName: "",
  emerContEmail: "",
  photo: null,
  salutation: index % 2 ? "Mr" : "Ms",
  countryCode: "",
  cityName: "",
  statePro: "",
  phoneNumber: "",
  email: `test.guest${index + 1}@example.com`,
  addressLine: "",
  postalCode: "",
  addressType: "",
}));
export function contextForPassenger(
  shorePaxId: string,
): PassengerContextProps | null {
  const userPassenger = mockPassengers.find(
    (item) => item.shorePaxId === shorePaxId,
  );
  if (!userPassenger) return null;
  const parts = userPassenger.name.split(" ");
  return {
    userFirstName: parts[0] ?? "Guest",
    userLastName: parts.slice(1).join(" "),
    userPassenger,
    coPassengers: mockPassengers.filter(
      (item) =>
        item.bookingNo === userPassenger.bookingNo &&
        item.shorePaxId !== shorePaxId,
    ),
  };
}
