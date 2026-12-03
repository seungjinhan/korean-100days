// YouTube helpers. Only an 11-char video id is ever stored or put in a URL; never a stored link (spec §4.8 XSS).
const ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

export const isYouTubeId = (id: string): boolean => ID.test(id);

/** The video id from a youtube.com / youtu.be link, or null when the link is anything else. */
export function extractYouTubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1];
  else if (WATCH_HOSTS.has(host)) {
    id = u.pathname === "/watch" ? u.searchParams.get("v") : /^\/(?:shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[1];
  }
  return id && ID.test(id) ? id : null;
}

function checked(id: string): string {
  if (!ID.test(id)) throw new Error("invalid YouTube id");
  return id;
}

export const thumbnailUrl = (id: string): string => `https://i.ytimg.com/vi/${checked(id)}/mqdefault.jpg`;
export const embedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${checked(id)}?autoplay=1`;
