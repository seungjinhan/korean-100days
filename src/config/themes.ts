// The three visual themes (spec 2026-12-03-visual-themes §4.2). Single source for the CSS tokens
// (src/lib/theme-css.ts), the theme-color values and the contrast test (tests/unit/contrast.test.ts).

export const THEMES = ["paper", "sky", "hanji"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "hanji";
export const THEME_KEY = "k100.theme.v1";

/** All values are #rrggbb. `heroBgEnd` equals `heroBg` when the hero card has no gradient. */
export interface Palette {
  bg: string;
  card: string;
  surface: string;
  ink: string;
  muted: string;
  line: string; // decorative dividers only
  border: string; // control borders, >= 3:1
  accent: string;
  onAccent: string;
  success: string;
  danger: string;
  heroBg: string;
  heroBgEnd: string;
  heroInk: string;
  heroMuted: string;
  heroAccent: string; // progress bar fill
  heroTrack: string; // progress bar track
  heroBtnBg: string;
  heroBtnInk: string;
  scrim: string; // dialog backdrop (drawn at 50% alpha)
  scrimStrong: string; // behind the video play badge (drawn at 65% alpha)
  onScrim: string; // glyph on scrimStrong
}

export const PALETTES: Record<Theme, { light: Palette; dark: Palette; radius: string }> = {
  // Warm paper: cream background, deep navy text, orange accent, white cards with a soft shadow.
  paper: {
    light: {
      bg: "#FBF7F0", card: "#FFFCF7", surface: "#F1E9DC", ink: "#1E2433", muted: "#5B6170",
      line: "#E4D9C7", border: "#8C8172", accent: "#B4441E", onAccent: "#FFFFFF",
      success: "#2F7A5B", danger: "#B3261E",
      heroBg: "#FFFAF2", heroBgEnd: "#FFF6EA", heroInk: "#1E2433", heroMuted: "#5B6170",
      heroAccent: "#D9582B", heroTrack: "#F1E9DC", heroBtnBg: "#B4441E", heroBtnInk: "#FFFFFF",
      scrim: "#14110E", scrimStrong: "#14110E", onScrim: "#FFFCF7",
    },
    dark: {
      bg: "#1A1714", card: "#24201C", surface: "#2E2924", ink: "#F2ECE3", muted: "#B8AFA3",
      line: "#3A332C", border: "#8F8577", accent: "#F08A5D", onAccent: "#1A1714",
      success: "#6CC39C", danger: "#F2A19B",
      heroBg: "#24201C", heroBgEnd: "#24201C", heroInk: "#F2ECE3", heroMuted: "#B8AFA3",
      heroAccent: "#F08A5D", heroTrack: "#3A332C", heroBtnBg: "#F08A5D", heroBtnInk: "#1A1714",
      scrim: "#14110E", scrimStrong: "#14110E", onScrim: "#FFFCF7",
    },
    radius: "14px",
  },
  // Clear sky: light blue background, blue gradient hero card, green completion.
  sky: {
    light: {
      bg: "#F4F7FF", card: "#FBFCFF", surface: "#E3EAFF", ink: "#0B1A3A", muted: "#52607A",
      line: "#D5DEF2", border: "#7A869E", accent: "#1F4CD0", onAccent: "#FFFFFF",
      success: "#067856", danger: "#B3261E",
      heroBg: "#2F5BEA", heroBgEnd: "#4064CF", heroInk: "#FFFFFF", heroMuted: "#E8EEFF",
      heroAccent: "#FFFFFF", heroTrack: "#1E3FA8", heroBtnBg: "#FFFFFF", heroBtnInk: "#1F4CD0",
      scrim: "#0B1220", scrimStrong: "#0B1220", onScrim: "#FBFCFF",
    },
    dark: {
      bg: "#0B1220", card: "#141C2E", surface: "#1C2740", ink: "#E6ECF8", muted: "#9AA8C2",
      line: "#24304A", border: "#6B7A96", accent: "#7FA6FF", onAccent: "#0B1220",
      success: "#3CCF98", danger: "#F2A19B",
      heroBg: "#1D3980", heroBgEnd: "#2F5BEA", heroInk: "#FFFFFF", heroMuted: "#E3EAFF",
      heroAccent: "#FFFFFF", heroTrack: "#142A66", heroBtnBg: "#E6ECF8", heroBtnInk: "#1D3980",
      scrim: "#0B1220", scrimStrong: "#0B1220", onScrim: "#FBFCFF",
    },
    radius: "14px",
  },
  // Hanji and dancheong: hanji off-white, ink-navy hero card, dancheong red and jade, square corners.
  hanji: {
    light: {
      bg: "#F6F2E9", card: "#FFFDF8", surface: "#E9E1D0", ink: "#1C2541", muted: "#555B6E",
      line: "#E2D9C6", border: "#8A8170", accent: "#B0372E", onAccent: "#FFFFFF",
      success: "#2C6E5A", danger: "#8A4B00",
      heroBg: "#1C2541", heroBgEnd: "#1C2541", heroInk: "#F6F2E9", heroMuted: "#C3C7D4",
      heroAccent: "#E9B949", heroTrack: "#3A4466", heroBtnBg: "#F6F2E9", heroBtnInk: "#B0372E",
      scrim: "#14161F", scrimStrong: "#14161F", onScrim: "#FFFDF8",
    },
    dark: {
      bg: "#14161F", card: "#1D2130", surface: "#262B3D", ink: "#EDE7DA", muted: "#A9AEBF",
      line: "#2F354A", border: "#767D93", accent: "#E46A5E", onAccent: "#14161F",
      success: "#5FB59A", danger: "#F2B35E",
      heroBg: "#232A44", heroBgEnd: "#232A44", heroInk: "#EDE7DA", heroMuted: "#B4B9CA",
      heroAccent: "#E9B949", heroTrack: "#3A4466", heroBtnBg: "#EDE7DA", heroBtnInk: "#9E2F27",
      scrim: "#14161F", scrimStrong: "#14161F", onScrim: "#FFFDF8",
    },
    radius: "6px",
  },
};
