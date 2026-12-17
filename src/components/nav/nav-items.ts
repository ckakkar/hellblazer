import {
  LayoutDashboard,
  PlusCircle,
  History,
  TrendingUp,
  ClipboardList,
  Dumbbell,
  User,
  CalendarRange,
  Library,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Other pages it stands for (Library: Programs, Templates, Exercises). */
  match?: string[];
};

/** Where the lifter keeps what they train from: one place, three kinds. */
export const LIBRARY: NavItem[] = [
  { href: "/programs", label: "Programs", icon: CalendarRange },
  { href: "/templates", label: "Templates", icon: ClipboardList },
  { href: "/exercises", label: "Exercises", icon: Dumbbell },
];

const LIBRARY_TAB: NavItem = {
  href: "/programs",
  label: "Library",
  icon: Library,
  match: LIBRARY.map((i) => i.href),
};

/**
 * Desktop sidebar, in groups: what you read every day (Home, the record,
 * your progress), then the library you train from. Logging isn't a row:
 * the sidebar's start button (or the workout under way) is it, and Profile
 * is the lifter's own card at the foot.
 */
export const NAV_SECTIONS: { label?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/dashboard", label: "Home", icon: LayoutDashboard },
      { href: "/history", label: "History", icon: History },
      { href: "/progress", label: "Progress", icon: TrendingUp },
    ],
  },
  { label: "Library", items: LIBRARY },
];

/** Phone dock: Home, the record, Log in the middle, progress, the library.
 *  Profile is the top bar's. */
export const BOTTOM_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/history", label: "History", icon: History },
  { href: "/log", label: "Log", icon: PlusCircle },
  { href: "/progress", label: "Progress", icon: TrendingUp },
  LIBRARY_TAB,
];

/**
 * The iPad app's tab bar, for a window too narrow for the sidebar (Split
 * View, Slide Over). Workouts aren't run on an iPad, so there's no Log.
 */
export const IPAD_BOTTOM_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/history", label: "History", icon: History },
  { href: "/progress", label: "Progress", icon: TrendingUp },
  LIBRARY_TAB,
  { href: "/settings", label: "Profile", icon: User },
];
