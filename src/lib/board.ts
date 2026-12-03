// Board reads via the Firestore REST API (no Firebase SDK on learner pages, spec §4.7).
// Requests carry no API key: videos/posts allow public reads in firestore.rules.
import { PROJECT_ID } from "../config/firebase";
import type { Lang } from "../i18n/langs";
import { isYouTubeId } from "./youtube";

export type BoardKind = "videos" | "posts";
/** Shared by both boards; the slugs are stored in Firestore, so never rename them. */
export const CATEGORIES = ["conversation", "grammar", "pronunciation", "culture", "notice"] as const;
export type Category = (typeof CATEGORIES)[number];
export const isCategory = (x: unknown): x is Category => (CATEGORIES as readonly unknown[]).includes(x);

export interface BoardItem {
  id: string;
  title: string;
  body: string;
  youtubeId?: string;
  lang: string;
  /** Missing on old documents: those show under "All" only. */
  category?: Category;
  createdAt: string;
}

export const PAGE_SIZE = 10;
/** Safety cap: the whole board is read in one request and filtered in the browser (no full-text search in Firestore). */
export const MAX_ITEMS = 1000;
const API = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const DOC_ID = /^[A-Za-z0-9_-]{1,128}$/;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
const defaultFetch: Fetch = (input, init) => fetch(input, init);

/** runQuery body for the whole collection, newest first. A single-field order needs no composite index. */
export function buildAllQuery(kind: BoardKind): object {
  return {
    structuredQuery: {
      from: [{ collectionId: kind }],
      orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
      limit: MAX_ITEMS,
    },
  };
}

type Fields = Record<string, { stringValue?: string; timestampValue?: string } | undefined>;
interface RestDoc {
  name?: string;
  fields?: Fields;
}

function parseDoc(doc: RestDoc): BoardItem | null {
  const f = doc.fields ?? {};
  const id = doc.name?.split("/").pop();
  const createdAt = f.createdAt?.timestampValue;
  if (!id || !createdAt) return null;
  const item: BoardItem = {
    id,
    title: f.title?.stringValue ?? "",
    // videos store their text as `description`, posts as `body`.
    body: f.body?.stringValue ?? f.description?.stringValue ?? "",
    lang: f.lang?.stringValue ?? "all",
    createdAt,
  };
  const cat = f.category?.stringValue;
  if (isCategory(cat)) item.category = cat;
  const yt = f.youtubeId?.stringValue;
  if (yt !== undefined && isYouTubeId(yt)) item.youtubeId = yt;
  return item;
}

/** Items from a runQuery response; entries without a `document` (readTime only) are skipped. */
export function parseRunQuery(json: unknown): BoardItem[] {
  if (!Array.isArray(json)) return [];
  const out: BoardItem[] = [];
  for (const entry of json as { document?: RestDoc }[]) {
    const item = entry?.document && parseDoc(entry.document);
    if (item) out.push(item);
  }
  return out;
}

async function request(fetchImpl: Fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch (cause) {
    throw new Error("network error", { cause });
  }
}

export async function fetchBoard(kind: BoardKind, fetchImpl: Fetch = defaultFetch): Promise<BoardItem[]> {
  const res = await request(fetchImpl, `${API}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildAllQuery(kind)),
  });
  if (!res.ok) throw new Error(`board request failed: HTTP ${res.status}`);
  return parseRunQuery(await res.json());
}

/** One info post, or null when it does not exist (or the id is not a plain document id). */
export async function fetchPost(id: string, fetchImpl: Fetch = defaultFetch): Promise<BoardItem | null> {
  if (!DOC_ID.test(id)) return null;
  const res = await request(fetchImpl, `${API}/posts/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`post request failed: HTTP ${res.status}`);
  return parseDoc((await res.json()) as RestDoc);
}

// ---------- filter, search, paging (all in the browser) ----------

export type LangScope = "mine" | "all";
export interface BoardFilter {
  category?: Category | "all";
  langScope: LangScope;
  lang: Lang;
  q: string;
}

const fold = (s: string) => s.normalize("NFC").toLowerCase();

/** `mine` = items for every language plus the learner's own. Search: every word of q in title or body. */
export function filterItems(items: readonly BoardItem[], f: BoardFilter): BoardItem[] {
  const words = fold(f.q).split(/\s+/).filter(Boolean);
  return items.filter((it) => {
    if (f.category && f.category !== "all" && it.category !== f.category) return false;
    if (f.langScope === "mine" && it.lang !== "all" && it.lang !== f.lang) return false;
    if (!words.length) return true;
    const text = fold(`${it.title}\n${it.body}`);
    return words.every((w) => text.includes(w));
  });
}

export function paginate<T>(items: readonly T[], page: number, size = PAGE_SIZE): { pageItems: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const p = Number.isFinite(page) ? Math.min(Math.max(1, Math.trunc(page)), totalPages) : 1;
  return { pageItems: items.slice((p - 1) * size, p * size), page: p, totalPages };
}

/** Page buttons to show: first, last, current ±1 (`compact`: current only); "…" stands for two or more hidden pages. */
export function pageWindow(page: number, totalPages: number, compact = false): (number | "…")[] {
  const around = compact ? [page] : [page - 1, page, page + 1];
  const keep = [...new Set([1, ...around, totalPages])].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  for (const n of keep) {
    const prev = out[out.length - 1];
    if (typeof prev === "number" && n - prev === 2) out.push(prev + 1);
    else if (typeof prev === "number" && n - prev > 2) out.push("…");
    out.push(n);
  }
  return out;
}

export interface BoardParams {
  cat: Category | "all";
  scope: LangScope;
  q: string;
  page: number;
}
export const DEFAULT_PARAMS: Readonly<BoardParams> = { cat: "all", scope: "mine", q: "", page: 1 };

/** Read `?cat=&scope=&q=&page=`; anything unknown falls back to the default. */
export function parseBoardParams(search: string): BoardParams {
  const sp = new URLSearchParams(search);
  const cat = sp.get("cat");
  const page = Number(sp.get("page"));
  return {
    cat: isCategory(cat) ? cat : "all",
    scope: sp.get("scope") === "all" ? "all" : "mine",
    q: sp.get("q") ?? "",
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** The query string for params, leaving out defaults ("" when everything is default). */
export function boardParamsToSearch(p: BoardParams): string {
  const sp = new URLSearchParams();
  if (p.cat !== "all") sp.set("cat", p.cat);
  if (p.scope !== "mine") sp.set("scope", p.scope);
  if (p.q) sp.set("q", p.q);
  if (p.page > 1) sp.set("page", String(p.page));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ---------- sessionStorage copy (saves Firestore reads: the Spark plan allows 50k a day) ----------

export const CACHE_MAX_AGE_MS = 10 * 60 * 1000;
const cacheKey = (kind: BoardKind) => `k100.board.v2.${kind}`;

const isItem = (x: unknown): x is BoardItem => {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    ["id", "title", "body", "lang", "createdAt"].every((k) => typeof o[k] === "string") &&
    (o.youtubeId === undefined || (typeof o.youtubeId === "string" && isYouTubeId(o.youtubeId))) &&
    (o.category === undefined || isCategory(o.category))
  );
};

/** The cached items when the copy is well-formed and younger than CACHE_MAX_AGE_MS; otherwise null. */
export function parseBoardCache(raw: string | null, now: number): BoardItem[] | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { at?: unknown; items?: unknown };
    if (typeof v?.at !== "number" || v.at > now || now - v.at > CACHE_MAX_AGE_MS) return null;
    return Array.isArray(v.items) && v.items.every(isItem) ? v.items : null;
  } catch {
    return null;
  }
}

export function readBoardCache(kind: BoardKind): BoardItem[] | null {
  try {
    return parseBoardCache(sessionStorage.getItem(cacheKey(kind)), Date.now());
  } catch {
    return null;
  }
}

export function writeBoardCache(kind: BoardKind, items: BoardItem[]): void {
  try {
    sessionStorage.setItem(cacheKey(kind), JSON.stringify({ at: Date.now(), items }));
  } catch {
    /* storage full or unavailable: the next visit refetches */
  }
}
