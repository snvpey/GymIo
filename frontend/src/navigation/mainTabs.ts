import type { Ionicons } from "@expo/vector-icons";

/** Route names of the bottom tab bar, in display order. */
export type MainTabName = "Home" | "Workouts" | "Performance" | "Profile" | "Settings";

type IconName = keyof typeof Ionicons.glyphMap;

export type MainTab = {
  name: MainTabName;
  /** i18n key of the tab's name, read out by VoiceOver (the bar shows icons only). */
  titleKey: string;
  icon: IconName;
  iconOutline: IconName;
};

/**
 * GYM-205: the tab bar. Exercices is no longer a tab of its own, it is the third section of the
 * Workouts tab (Mes workouts, Tout prêts, Exercices).
 */
export const MAIN_TABS: readonly MainTab[] = [
  { name: "Home", titleKey: "tabs.home", icon: "home", iconOutline: "home-outline" },
  { name: "Workouts", titleKey: "tabs.workouts", icon: "barbell", iconOutline: "barbell-outline" },
  { name: "Performance", titleKey: "tabs.performanceShort", icon: "bar-chart", iconOutline: "bar-chart-outline" },
  // GYM-214: the view others have of oneself (photo, followers, follows).
  { name: "Profile", titleKey: "tabs.profile", icon: "person", iconOutline: "person-outline" },
  // GYM-213: the former Profil tab (identity, measurements, privacy, account) is now Réglages.
  { name: "Settings", titleKey: "tabs.settings", icon: "settings", iconOutline: "settings-outline" },
];

export function mainTabIcon(name: string, focused: boolean): IconName | undefined {
  const tab = MAIN_TABS.find((candidate) => candidate.name === name);
  if (!tab) return undefined;
  return focused ? tab.icon : tab.iconOutline;
}
