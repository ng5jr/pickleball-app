import type { ReactNode } from "react";

const icons: Record<string, ReactNode> = {
  home: <path d="m3 11 9-8 9 8v10h-6v-6H9v6H3Z" />,
  programme: (
    <path
      d="M258.50375,4612.4466 L250.55575,4604.4986 C252.27775,4600.7656 257.33675,4599.8536 260.24275,4602.7596 C263.14875,4605.6656 262.23675,4610.7246 258.50375,4612.4466 Z M256.21775,4612.9896 C252.79075,4613.1106 249.89175,4610.2116 250.01275,4606.7846 Z M246.70775,4616.2946 C246.31675,4615.9036 246.31675,4615.2706 246.70775,4614.8806 L249.68775,4611.9006 C250.09875,4612.4286 250.57375,4612.9036 251.10175,4613.3146 L248.12175,4616.2946 C247.73075,4616.6846 247.09775,4616.6846 246.70775,4616.2946 Z M256.76075,4599.0356 C250.73775,4598.4726 246.33075,4604.6946 248.63575,4610.1236 L244.58575,4614.1736 C243.80475,4614.9546 243.80475,4616.2206 244.58575,4617.0016 L246.00075,4618.4156 C246.78175,4619.1966 248.04775,4619.1966 248.82875,4618.4156 L252.87775,4614.3666 C258.03575,4616.5566 264.13675,4612.6926 263.99875,4606.7996 C263.90475,4602.8066 260.73675,4599.4076 256.76075,4599.0356 Z"
      transform="translate(-244 -4599)"
      fill="currentColor"
      stroke="none"
    />
  ),
  matches: <path d="M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h3" />,
  leaderboard: <path d="M8 20H4v-7h4zm6 0h-4V4h4zm6 0h-4v-11h4z" />,
  stats: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-5 4-7 8-7s7 2 8 7" />
    </>
  ),
};
const items = [
  ["home", "/", "Home"],
  ["programme", "/scheduler", "Play"],
  ["matches", "/matches", "Matches"],
  ["leaderboard", "/leaderboard", "Leaders"],
  ["stats", "/stats", "My stats"],
] as const;
export default function GuestFrame({
  active,
  name,
  children,
}: {
  active: string;
  name: string;
  children: ReactNode;
}) {
  return (
    <div className="guestShell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="guestHeader">
        <a href="/">
          <img
            src="/brand/rcyc-primary.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </a>
        {/* <a className="guestAvatar" href="/stats" aria-label="Open my stats">
          {name
            .split(" ")
            .map((part) => part[0])
            .join("")
            .slice(0, 2)}
        </a> */}
      </header>
      <main id="content">{children}</main>
      <nav className="bottomNav" aria-label="Guest navigation">
        {items.map(([key, href, label]) => (
          <a key={key} href={href} className={active === key ? "active" : ""}>
            <svg viewBox="0 0 24 24">{icons[key]}</svg>
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
