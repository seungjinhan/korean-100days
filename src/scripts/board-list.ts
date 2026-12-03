// Shared client for the video and info boards. The whole collection is read once (REST), then
// filtered, searched and paged here; filters and page live in the URL so Back and sharing work.
import {
  boardParamsToSearch,
  DEFAULT_PARAMS,
  fetchBoard,
  filterItems,
  isCategory,
  pageWindow,
  paginate,
  parseBoardParams,
  type BoardItem,
  type BoardKind,
  type BoardParams,
} from "../lib/board";
import type { Lang } from "../i18n/langs";

export interface BoardOptions {
  kind: BoardKind;
  /** Build one row; return null to skip an item (e.g. a video without a valid id). */
  render(item: BoardItem, categoryLabel: string): HTMLLIElement | null;
  /** Use the copy kept in sessionStorage instead of refetching (Back to this list). Reloads always refetch. */
  useCache: boolean;
}

const DEBOUNCE_MS = 250;
const cacheKey = (kind: BoardKind) => `k100.board.v1.${kind}`;

function readCache(kind: BoardKind): BoardItem[] | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(cacheKey(kind)) ?? "null") as unknown;
    return Array.isArray(v) ? (v as BoardItem[]) : null;
  } catch {
    return null;
  }
}
function writeCache(kind: BoardKind, items: BoardItem[]): void {
  try {
    sessionStorage.setItem(cacheKey(kind), JSON.stringify(items));
  } catch {
    /* storage full or unavailable: Back will refetch */
  }
}

/** Wire up a `[data-board]` root; resolves once the first render (or an error/offline state) is shown. */
export async function initBoard(root: HTMLElement, opts: BoardOptions): Promise<void> {
  const d = root.dataset;
  const lang = d.lang as Lang;
  const cats = JSON.parse(d.cats ?? "{}") as Record<string, string>;
  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const list = q<HTMLUListElement>("[data-list]");
  const skeleton = q("[data-skeleton]");
  const heading = q("[data-heading]");
  const msg = q("[data-msg]");
  const retry = q<HTMLButtonElement>("[data-retry]");
  const clearFilters = q<HTMLButtonElement>("[data-clear-filters]");
  const pager = q("[data-pager]");
  const form = q<HTMLFormElement>("[data-search]");
  const input = q<HTMLInputElement>('input[type="search"]');
  const clear = q<HTMLButtonElement>("[data-clear]");
  const fill = (tpl: string | undefined, vars: Record<string, string | number>) =>
    (tpl ?? "").replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

  let items: BoardItem[] | null = null;
  let params: BoardParams = parseBoardParams(location.search);
  let busy = false;
  let timer = 0;

  const say = (text: string, visible: boolean) => {
    msg.textContent = text;
    msg.classList.toggle("sr-only", !visible);
  };

  function syncControls(): void {
    for (const r of root.querySelectorAll<HTMLInputElement>('[data-cat] input[type="radio"]')) r.checked = r.value === params.cat;
    for (const r of root.querySelectorAll<HTMLInputElement>('[data-scope] input[type="radio"]')) r.checked = r.value === params.scope;
    if (document.activeElement !== input) input.value = params.q;
    clear.hidden = !input.value;
  }

  function renderPager(page: number, totalPages: number): void {
    pager.hidden = totalPages <= 1;
    pager.replaceChildren();
    if (totalPages <= 1) return;
    const btn = (label: string, to: number, opts: { aria?: string; current?: boolean; disabled?: boolean } = {}) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pg";
      b.textContent = label;
      b.dataset.page = String(to);
      if (opts.aria) b.setAttribute("aria-label", opts.aria);
      if (opts.current) b.setAttribute("aria-current", "page");
      if (opts.disabled) b.disabled = true;
      return b;
    };
    pager.append(btn("‹", page - 1, { aria: d.prev, disabled: page === 1 }));
    for (const n of pageWindow(page, totalPages)) {
      if (n === "…") {
        const gap = document.createElement("span");
        gap.className = "pg pg--gap";
        gap.setAttribute("aria-hidden", "true");
        gap.textContent = "…";
        pager.append(gap);
      } else pager.append(btn(String(n), n, { aria: fill(d.pageLabel, { n }), current: n === page }));
    }
    pager.append(btn("›", page + 1, { aria: d.next, disabled: page === totalPages }));
  }

  /** Draw the current page of the filtered items. `focusList`: page change, so move focus to the list heading. */
  function render(focusList = false): void {
    if (!items) return;
    syncControls();
    const filtered = filterItems(items, { category: params.cat, langScope: params.scope, lang, q: params.q });
    const { pageItems, page, totalPages } = paginate(filtered, params.page);
    if (page !== params.page) {
      params = { ...params, page };
      history.replaceState(history.state, "", location.pathname + boardParamsToSearch(params));
    }
    const rows: HTMLLIElement[] = [];
    for (const item of pageItems) {
      const row = opts.render(item, item.category ? (cats[item.category] ?? "") : "");
      if (row) rows.push(row);
    }
    list.replaceChildren(...rows);
    const count = fill(d.count, { count: filtered.length });
    heading.textContent = count;
    heading.hidden = items.length === 0;
    clearFilters.hidden = true;
    if (items.length === 0) say(d.empty ?? "", true); // empty-state: nothing on the board yet
    else if (filtered.length === 0) {
      say(d.noResults ?? "", true); // no-results: filtered to nothing
      clearFilters.hidden = false;
    } else say(count, false); // announce the new count without showing it twice
    renderPager(page, totalPages);
    if (focusList) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start" });
    }
  }

  function update(patch: Partial<BoardParams>, how: { push: boolean; focusList?: boolean }): void {
    params = { ...params, ...patch };
    const url = location.pathname + boardParamsToSearch(params);
    if (how.push) history.pushState(null, "", url);
    else history.replaceState(history.state, "", url);
    render(how.focusList);
  }

  async function load(): Promise<void> {
    if (busy) return;
    busy = true;
    retry.setAttribute("aria-disabled", "true"); // keep focus on Retry while it works
    skeleton.hidden = false;
    list.setAttribute("aria-busy", "true");
    say(d.loading ?? "", false);
    let failed = false;
    try {
      if (!navigator.onLine) throw new Error("offline");
      items = await fetchBoard(opts.kind);
      writeCache(opts.kind, items);
    } catch {
      failed = true;
    }
    busy = false;
    skeleton.hidden = true;
    list.removeAttribute("aria-busy");
    retry.removeAttribute("aria-disabled");
    if (failed) {
      say(navigator.onLine ? (d.error ?? "") : (d.offline ?? ""), true);
      retry.hidden = false;
      return;
    }
    const hadFocus = document.activeElement === retry;
    retry.hidden = true;
    render(hadFocus);
  }

  // ---------- events ----------
  root.querySelector("[data-cat]")!.addEventListener("change", (e) => {
    const v = (e.target as HTMLInputElement).value;
    if (v === "all" || isCategory(v)) update({ cat: v, page: 1 }, { push: true });
  });
  root.querySelector("[data-scope]")!.addEventListener("change", (e) => {
    update({ scope: (e.target as HTMLInputElement).value === "all" ? "all" : "mine", page: 1 }, { push: true });
  });
  const applySearch = () => {
    clearTimeout(timer);
    if (input.value !== params.q) update({ q: input.value, page: 1 }, { push: false });
  };
  input.addEventListener("input", () => {
    clear.hidden = !input.value;
    clearTimeout(timer);
    timer = window.setTimeout(applySearch, DEBOUNCE_MS);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    applySearch();
  });
  const clearSearch = () => {
    input.value = "";
    clear.hidden = true;
    applySearch();
    input.focus();
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) {
      e.preventDefault();
      clearSearch();
    }
  });
  clear.addEventListener("click", clearSearch);
  clearFilters.addEventListener("click", () => {
    input.value = "";
    update({ ...DEFAULT_PARAMS }, { push: true, focusList: true });
  });
  pager.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button[data-page]");
    if (b && !b.disabled) update({ page: Number(b.dataset.page) }, { push: true, focusList: true });
  });
  retry.addEventListener("click", () => void load());
  window.addEventListener("popstate", () => {
    params = parseBoardParams(location.search);
    render();
  });
  // offline-state: come back by itself once the connection returns.
  window.addEventListener("online", () => !items && void load());

  syncControls();
  const cached = opts.useCache ? readCache(opts.kind) : null;
  if (cached) {
    items = cached;
    skeleton.hidden = true;
    render();
  } else await load();
}
