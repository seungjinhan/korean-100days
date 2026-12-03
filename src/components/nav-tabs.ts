/** The four top-level sections, shared by NavBar, BottomTabBar and Base's `active` prop. */
export const TABS = ["learn", "video", "test", "info"] as const;
export type Tab = (typeof TABS)[number];

/** Inner markup of 24×24 stroke icons (book, play, check-list, info). */
export const TAB_ICONS: Record<Tab, string> = {
  learn: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  video: '<circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z"/>',
  test: '<path d="M10 6h11M10 12h11M10 18h11"/><path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
};
