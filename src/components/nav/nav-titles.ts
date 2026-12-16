/** Each page's short name: the mobile top bar's compact title once the large
 *  one scrolls off, and where the uplink says a tap is going. */
const TITLES: [prefix: string, title: string][] = [
  ["/dashboard", "Home"],
  ["/log/", "Workout"],
  ["/log", "Log"],
  ["/programs/", "Program"],
  ["/programs", "Programs"],
  ["/progress", "Progress"],
  ["/history/", "Session"],
  ["/history", "History"],
  ["/templates", "Templates"],
  ["/exercises", "Exercises"],
  ["/settings", "Profile"],
];

export function titleFor(pathname: string) {
  return TITLES.find(([p]) => pathname === p || pathname.startsWith(p))?.[1] ?? "";
}
