export type AdminNavSection =
  | "overview"
  | "voyages"
  | "programme"
  | "guests"
  | "matches"
  | "leaderboard";

const items: Array<{
  key: AdminNavSection;
  href: string;
  label: string;
  path: string;
}> = [
  { key: "overview", href: "/", label: "Overview", path: "M4 4h6v6H4zm10 0h6v10h-6zM4 14h6v6H4zm10 4h6v2h-6z" },
  { key: "voyages", href: "/voyages", label: "Voyages", path: "M4 17h16M6 17l2-10h8l2 10M10 7V4h4v3" },
  { key: "guests", href: "/guests", label: "Guests", path: "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-1a3 3 0 1 0 0-6m-15 15c1-5 3-7 7-7s6 2 7 7m0-6c4 0 6 2 7 6" },
  { key: "matches", href: "/matches", label: "Matches & results", path: "M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h3" },
  { key: "leaderboard", href: "/leaderboard", label: "Leaderboard", path: "M5 20V10h3v10m4 0V4h3v16m4 0v-7h3v7" },
];

export default function AdminNav({
  active,
  activeClassName,
}: {
  active: AdminNavSection;
  activeClassName?: string;
}) {
  return (
    <nav aria-label="Operations">
      {items.map((item) => (
        <a
          className={active === item.key ? activeClassName : undefined}
          href={item.href}
          key={item.key}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d={item.path} />
          </svg>
          {item.label}
        </a>
      ))}
    </nav>
  );
}
