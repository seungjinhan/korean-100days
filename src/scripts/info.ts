// Info board list. Remembers scroll position and the opened post so "Back to list" restores them (back-navigation);
// the filters and page come back from the URL, the items from the sessionStorage copy (board-list.ts).
import { renderInfoRow } from "../lib/board-dom";
import { initBoard } from "./board-list";

const RETURN_KEY = "k100.info.return";
interface ReturnState {
  y: number;
  id: string;
}

function takeReturnState(): ReturnState | null {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    const s = raw ? (JSON.parse(raw) as ReturnState) : null;
    return s && typeof s.y === "number" && typeof s.id === "string" ? s : null;
  } catch {
    return null;
  }
}

const root = document.querySelector<HTMLElement>("[data-board]");
if (root) {
  const { locale = "en", postBase = "" } = root.dataset;
  const list = root.querySelector<HTMLElement>("[data-list]")!;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  let fromPost = false;
  try {
    fromPost = new URL(document.referrer).pathname === postBase;
  } catch {
    /* no referrer */
  }
  // Always consume the saved position, so it can never be restored later on an unrelated visit.
  const taken = takeReturnState();
  const saved = nav?.type === "back_forward" || fromPost ? taken : null;
  if (saved) history.scrollRestoration = "manual";

  list.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("a.irow__link");
    if (!a) return;
    try {
      sessionStorage.setItem(RETURN_KEY, JSON.stringify({ y: scrollY, id: a.dataset.id ?? "" } satisfies ReturnState));
    } catch {
      /* storage unavailable: no restore */
    }
  });

  // Restored from the back/forward cache: the page is already as it was; drop the position saved on the way out.
  window.addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    try {
      sessionStorage.removeItem(RETURN_KEY);
    } catch {
      /* storage unavailable */
    }
  });

  void initBoard(root, {
    kind: "posts",
    render: (item, cat) => renderInfoRow(document, item, `${postBase}?id=${encodeURIComponent(item.id)}`, locale, cat),
  }).then(() => {
    if (!saved) return;
    window.scrollTo(0, saved.y);
    list.querySelector<HTMLElement>(`a[data-id="${CSS.escape(saved.id)}"]`)?.focus({ preventScroll: true });
  });
}
