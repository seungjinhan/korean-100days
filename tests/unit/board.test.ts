import { afterEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";
import {
  boardParamsToSearch,
  buildAllQuery,
  DEFAULT_PARAMS,
  fetchBoard,
  fetchPost,
  filterItems,
  MAX_ITEMS,
  pageWindow,
  paginate,
  parseBoardParams,
  parseRunQuery,
  type BoardItem,
} from "../../src/lib/board";
import { renderInfoRow, renderPost, renderVideoCard, playInCard } from "../../src/lib/board-dom";

const DOC = "projects/korean-100days/databases/(default)/documents";

// Shape recorded from a Firestore REST `documents:runQuery` response.
const SAMPLE = [
  {
    document: {
      name: `${DOC}/videos/abc123`,
      fields: {
        title: { stringValue: "Greetings" },
        youtubeUrl: { stringValue: "https://youtu.be/dQw4w9WgXcQ" },
        youtubeId: { stringValue: "dQw4w9WgXcQ" },
        description: { stringValue: "Line one\nLine two" },
        lang: { stringValue: "all" },
        category: { stringValue: "conversation" },
        createdAt: { timestampValue: "2026-12-03T10:00:00.123456Z" },
        updatedAt: { timestampValue: "2026-12-03T10:00:00.123456Z" },
      },
      createTime: "2026-12-03T10:00:00.123456Z",
      updateTime: "2026-12-03T10:00:00.123456Z",
    },
    readTime: "2026-12-03T11:00:00Z",
  },
  {
    document: {
      name: `${DOC}/posts/p9`,
      fields: {
        title: { stringValue: "Tip" },
        body: { stringValue: "Body text" },
        lang: { stringValue: "vi" },
        createdAt: { timestampValue: "2026-12-02T09:00:00Z" },
      },
    },
    readTime: "2026-12-03T11:00:00Z",
  },
  { readTime: "2026-12-03T11:00:00Z" },
];

describe("buildAllQuery", () => {
  it("orders the whole collection by createdAt DESC with no lang filter and a safety cap", () => {
    const sq = (buildAllQuery("posts") as any).structuredQuery;
    expect(sq.from).toEqual([{ collectionId: "posts" }]);
    expect(sq.where).toBeUndefined();
    expect(sq.orderBy).toEqual([{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }]);
    expect(sq.limit).toBe(MAX_ITEMS);
    expect(MAX_ITEMS).toBe(1000);
  });
});

describe("parseRunQuery", () => {
  it("returns items and skips entries without a document", () => {
    expect(parseRunQuery(SAMPLE)).toEqual<BoardItem[]>([
      {
        id: "abc123",
        title: "Greetings",
        body: "Line one\nLine two",
        youtubeId: "dQw4w9WgXcQ",
        lang: "all",
        category: "conversation",
        createdAt: "2026-12-03T10:00:00.123456Z",
      },
      { id: "p9", title: "Tip", body: "Body text", lang: "vi", createdAt: "2026-12-02T09:00:00Z" },
    ]);
  });
  it("drops an unknown category (old or bad docs are uncategorized)", () => {
    const bad = structuredClone(SAMPLE.slice(0, 1));
    (bad[0].document!.fields as any).category = { stringValue: "spam" };
    expect(parseRunQuery(bad)[0].category).toBeUndefined();
  });
  it("drops a stored youtubeId that is not a valid 11-char id", () => {
    const bad = structuredClone(SAMPLE.slice(0, 1));
    bad[0].document!.fields.youtubeId = { stringValue: '"><script>' };
    expect(parseRunQuery(bad)[0].youtubeId).toBeUndefined();
  });
  it("returns [] for non-array input", () => {
    expect(parseRunQuery({ error: {} })).toEqual([]);
    expect(parseRunQuery(null)).toEqual([]);
  });
});

describe("fetchBoard", () => {
  it("POSTs the list query to runQuery and parses the result", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(SAMPLE), { status: 200 }));
    const items = await fetchBoard("videos", f);
    expect(items).toHaveLength(2);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      "https://firestore.googleapis.com/v1/projects/korean-100days/databases/(default)/documents:runQuery",
    );
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual(buildAllQuery("videos"));
  });
  it("throws an Error when fetch rejects", async () => {
    const f = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(fetchBoard("posts", f)).rejects.toBeInstanceOf(Error);
  });
  it("throws an Error on a non-OK response (e.g. 403 before rules are deployed)", async () => {
    const f = vi.fn(async () => new Response("[]", { status: 403 }));
    await expect(fetchBoard("posts", f)).rejects.toThrow(/403/);
  });
});

describe("fetchPost", () => {
  it("GETs one post and parses it", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(SAMPLE[1].document), { status: 200 }));
    const item = await fetchPost("p9", f);
    expect(item?.title).toBe("Tip");
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe(
      "https://firestore.googleapis.com/v1/projects/korean-100days/databases/(default)/documents/posts/p9",
    );
  });
  it("returns null on 404 and for ids that are not plain document ids, without fetching", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 404 }));
    expect(await fetchPost("nope", f)).toBeNull();
    f.mockClear();
    expect(await fetchPost("../videos/x", f)).toBeNull();
    expect(await fetchPost("", f)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("throws on other errors", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 500 }));
    await expect(fetchPost("p9", f)).rejects.toBeInstanceOf(Error);
  });
});

describe("board DOM rendering", () => {
  const XSS = "<img src=x onerror=alert(1)>";
  const item = (over: Partial<BoardItem> = {}): BoardItem => ({
    id: "p1",
    title: XSS,
    body: XSS,
    lang: "all",
    createdAt: "2026-12-03T10:00:00Z",
    ...over,
  });

  it("renders html as text", () => {
    const { document } = parseHTML("<!doctype html><html><body></body></html>");
    const row = renderInfoRow(document, item(), "/korean-100days/en/info/post/?id=p1", "en", "Grammar");
    const post = renderPost(document, item(), "en", "Grammar");
    document.body.append(row, post);
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
    expect(row.textContent).toContain(XSS);
    expect(post.textContent).toContain(XSS);
    expect(post.querySelector("h1")?.textContent).toBe(XSS);
  });

  it("video card: one thumbnail img from the id, title and body as text", () => {
    const { document } = parseHTML("<!doctype html><html><body></body></html>");
    const card = renderVideoCard(document, item({ youtubeId: "dQw4w9WgXcQ" }), "Play video", "Grammar");
    document.body.append(card);
    const imgs = document.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("src")).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg");
    expect(imgs[0].getAttribute("loading")).toBe("lazy");
    expect(imgs[0].getAttribute("alt")).toBe("");
    expect(card.textContent).toContain(XSS);
    expect(card.querySelector("button")?.textContent).toContain("Play video");
    expect(card.querySelector(".tag")?.textContent).toBe("Grammar");
  });

  it("playing swaps the thumbnail for the nocookie iframe built from the id", () => {
    const { document } = parseHTML("<!doctype html><html><body></body></html>");
    const card = renderVideoCard(document, item({ youtubeId: "dQw4w9WgXcQ" }), "Play video", "Grammar");
    document.body.append(card);
    const frame = playInCard(card);
    expect(frame.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1");
    expect(frame.getAttribute("title")).toBe(XSS);
    expect(card.querySelector("img")).toBeNull();
    expect(card.querySelector("button")).toBeNull();
  });

  it("info row links to the post and post keeps line breaks as text", () => {
    const { document } = parseHTML("<!doctype html><html><body></body></html>");
    const row = renderInfoRow(document, item({ title: "T" }), "/korean-100days/en/info/post/?id=p1", "en", "Grammar");
    expect(row.querySelector("a")?.getAttribute("href")).toBe("/korean-100days/en/info/post/?id=p1");
    expect(row.querySelector(".tag")?.textContent).toBe("Grammar");
    expect(renderInfoRow(document, item(), "/x/", "en", "").querySelector(".tag")).toBeNull();
    const post = renderPost(document, item({ body: "a\nb" }), "en", "Grammar");
    expect(post.querySelector(".tag")?.textContent).toBe("Grammar");
    expect(post.querySelector(".post__body")?.textContent).toBe("a\nb");
  });
});


describe("filterItems", () => {
  const mk = (id: string, over: Partial<BoardItem>): BoardItem => ({ id, title: id, body: "", lang: "all", createdAt: "2026-12-03T00:00:00Z", ...over });
  const items = [
    mk("a", { category: "grammar", lang: "all", body: "Particles 은/는" }),
    mk("b", { category: "culture", lang: "vi" }),
    mk("c", { category: "grammar", lang: "ja", title: "Polite ENDINGS" }),
    mk("d", { lang: "en" }), // old doc: no category
  ];
  const ids = (xs: BoardItem[]) => xs.map((x) => x.id);
  const f = (o: Partial<Parameters<typeof filterItems>[1]>) =>
    ids(filterItems(items, { category: "all", langScope: "all", lang: "en", q: "", ...o }));

  it("category filter; uncategorized docs show under All only", () => {
    expect(f({ category: "grammar" })).toEqual(["a", "c"]);
    expect(f({ category: "notice" })).toEqual([]);
    expect(f({})).toEqual(["a", "b", "c", "d"]);
  });
  it("mine = lang all or the current language; all = everything", () => {
    expect(f({ langScope: "mine", lang: "vi" })).toEqual(["a", "b"]);
    expect(f({ langScope: "mine", lang: "en" })).toEqual(["a", "d"]);
    expect(f({ langScope: "all", lang: "vi" })).toEqual(["a", "b", "c", "d"]);
  });
  it("search is trimmed and case-insensitive over title and body", () => {
    expect(f({ q: "  polite endings " })).toEqual(["c"]);
    expect(f({ q: "PARTICLES" })).toEqual(["a"]);
    expect(f({ q: "   " })).toEqual(["a", "b", "c", "d"]);
    expect(f({ q: "zzz" })).toEqual([]);
  });
  it("Korean search matches whether the query is NFC or NFD", () => {
    const nfd = "은/는".normalize("NFD");
    expect(nfd).not.toBe("은/는");
    expect(f({ q: nfd })).toEqual(["a"]);
    expect(f({ q: "은/는" })).toEqual(["a"]);
    const nfdItems = [mk("x", { body: "한국어 문법".normalize("NFD") })];
    expect(ids(filterItems(nfdItems, { category: "all", langScope: "all", lang: "en", q: "문법" }))).toEqual(["x"]);
  });
  it("combines category, scope and search", () => {
    expect(f({ category: "grammar", langScope: "mine", lang: "ja", q: "polite" })).toEqual(["c"]);
  });
});

describe("paginate", () => {
  const xs = Array.from({ length: 23 }, (_, i) => i);
  it("returns the page slice and page count", () => {
    expect(paginate(xs, 1, 10)).toEqual({ pageItems: xs.slice(0, 10), page: 1, totalPages: 3 });
    expect(paginate(xs, 3, 10).pageItems).toEqual([20, 21, 22]);
  });
  it("clamps out-of-range and junk pages", () => {
    expect(paginate(xs, 9, 10).page).toBe(3);
    expect(paginate(xs, 0, 10).page).toBe(1);
    expect(paginate(xs, -2, 10).page).toBe(1);
    expect(paginate(xs, Number.NaN, 10).page).toBe(1);
  });
  it("an empty list is one empty page", () => {
    expect(paginate([], 4, 10)).toEqual({ pageItems: [], page: 1, totalPages: 1 });
  });
});

describe("pageWindow", () => {
  it("lists every page when there are few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("keeps first, last and neighbours, with ellipses for gaps", () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, "…", 20]);
    expect(pageWindow(10, 20)).toEqual([1, "…", 9, 10, 11, "…", 20]);
    expect(pageWindow(20, 20)).toEqual([1, "…", 19, 20]);
    expect(pageWindow(3, 20)).toEqual([1, 2, 3, 4, "…", 20]); // a one-page gap shows the page, not "…"
  });
});

describe("board URL params", () => {
  it("defaults for an empty or junk query", () => {
    expect(parseBoardParams("")).toEqual(DEFAULT_PARAMS);
    expect(parseBoardParams("?cat=spam&scope=x&page=-3")).toEqual(DEFAULT_PARAMS);
    expect(DEFAULT_PARAMS).toEqual({ cat: "all", scope: "mine", q: "", page: 1 });
  });
  it("round-trips through the query string", () => {
    const p = { cat: "pronunciation", scope: "all", q: "받침 & ㄹ?", page: 3 } as const;
    const search = boardParamsToSearch(p);
    expect(search.startsWith("?")).toBe(true);
    expect(parseBoardParams(search)).toEqual(p);
  });
  it("omits defaults so the plain list URL stays clean", () => {
    expect(boardParamsToSearch(DEFAULT_PARAMS)).toBe("");
    expect(boardParamsToSearch({ ...DEFAULT_PARAMS, page: 2 })).toBe("?page=2");
  });
});

describe("initBoard (client)", () => {
  const MARKUP = `<!doctype html><html><body><section data-board data-lang="en" data-cats='{"grammar":"Grammar"}'
    data-loading="Loading" data-empty="Empty" data-no-results="NoResults" data-error="Error" data-offline="Offline"
    data-count="{count} items" data-page-label="Page {n}" data-prev="Prev" data-next="Next">
    <form data-search><input type="search"><button type="button" data-clear hidden>x</button></form>
    <fieldset data-cat><input type="radio" name="c" value="all" checked><input type="radio" name="c" value="grammar"></fieldset>
    <fieldset data-scope><input type="radio" name="s" value="mine" checked><input type="radio" name="s" value="all"></fieldset>
    <h2 data-heading tabindex="-1" hidden></h2><ul data-list></ul><div data-skeleton></div><p data-msg></p>
    <button data-retry hidden>Retry</button><button data-clear-filters hidden>Clear</button><nav data-pager hidden></nav>
    </section></body></html>`;
  const docs = (n: number, over: Record<string, { stringValue: string }> = {}) =>
    Array.from({ length: n }, (_, i) => ({
      document: {
        name: `${DOC}/posts/p${i}`,
        fields: {
          title: { stringValue: `T${i}` },
          lang: { stringValue: "all" },
          createdAt: { timestampValue: `2026-12-03T00:${String(59 - i).padStart(2, "0")}:00Z` },
          ...over,
        },
      },
    }));
  const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

  async function setup(responses: (() => Promise<Response>)[], { onLine = true, search = "" } = {}) {
    const { window, document } = parseHTML(MARKUP);
    const loc = { pathname: "/korean-100days/en/info/", search };
    const go = (_s: unknown, _t: string, url: string) => (loc.search = url.slice(loc.pathname.length));
    vi.stubGlobal("window", window);
    vi.stubGlobal("document", document);
    vi.stubGlobal("navigator", { onLine });
    vi.stubGlobal("location", loc);
    vi.stubGlobal("history", { state: null, pushState: vi.fn(go), replaceState: vi.fn(go) });
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {} });
    (window as any).HTMLElement.prototype.scrollIntoView = () => {};
    const f = vi.fn<() => Promise<Response>>();
    for (const r of responses) f.mockImplementationOnce(r);
    vi.stubGlobal("fetch", f);
    const { initBoard } = await import("../../src/scripts/board-list");
    const root = document.querySelector<HTMLElement>("[data-board]")!;
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    const ready = initBoard(root, {
      kind: "posts",
      useCache: false,
      render: (item, cat) => renderInfoRow(document, item, `/p/?id=${item.id}`, "en", cat),
    });
    return { f, q, root, ready, loc, list: q("[data-list]"), document };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("empty board: the empty state, no Clear filters, no pager", async () => {
    const { q, ready } = await setup([json([{ readTime: "x" }])]);
    await ready;
    expect(q("[data-msg]").textContent).toBe("Empty");
    expect(q("[data-clear-filters]").hidden).toBe(true);
    expect(q("[data-pager]").hidden).toBe(true);
    expect(q("[data-skeleton]").hidden).toBe(true);
  });

  it("filtered to nothing: the no-results state with Clear filters, which resets the URL", async () => {
    const { q, ready, loc, list } = await setup([json(docs(3))], { search: "?cat=grammar" });
    await ready;
    expect(list.children).toHaveLength(0);
    expect(q("[data-msg]").textContent).toBe("NoResults");
    expect(q("[data-clear-filters]").hidden).toBe(false);
    q("[data-clear-filters]").click();
    expect(loc.search).toBe("");
    expect(list.children).toHaveLength(3);
    expect(q("[data-heading]").textContent).toBe("3 items");
  });

  it("numbered pages of 10 with aria-current; paging updates the URL and focuses the heading", async () => {
    const { q, ready, loc, list } = await setup([json(docs(23, { category: { stringValue: "grammar" } }))]);
    await ready;
    expect(list.children).toHaveLength(10);
    expect(list.querySelector(".tag")?.textContent).toBe("Grammar");
    const pager = q("[data-pager]");
    expect(pager.hidden).toBe(false);
    expect([...pager.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["‹", "1", "2", "3", "›"]);
    expect(pager.querySelector("[aria-current=page]")?.textContent).toBe("1");
    expect(pager.querySelector("button")!.hasAttribute("disabled")).toBe(true);
    const focus = vi.spyOn(q("[data-heading]"), "focus");
    pager.querySelector<HTMLElement>('[data-page="3"]')!.click();
    expect(loc.search).toBe("?page=3");
    expect(list.children).toHaveLength(3);
    expect(q("[data-pager]").querySelector("[aria-current=page]")?.textContent).toBe("3");
    expect(focus).toHaveBeenCalled();
  });

  it("clamps an out-of-range page from the URL", async () => {
    const { ready, loc, list } = await setup([json(docs(12))], { search: "?page=9" });
    await ready;
    expect(list.children).toHaveLength(2);
    expect(loc.search).toBe("?page=2");
  });

  it("a filter change resets to page 1", async () => {
    const { q, ready, loc, root } = await setup([json(docs(23))], { search: "?page=2" });
    await ready;
    const scopeAll = root.querySelector<HTMLInputElement>('[data-scope] input[value="all"]')!;
    scopeAll.checked = true;
    scopeAll.dispatchEvent(new (root.ownerDocument.defaultView as any).Event("change", { bubbles: true }));
    expect(loc.search).toBe("?scope=all");
    expect(q("[data-pager]").querySelector("[aria-current=page]")?.textContent).toBe("1");
  });

  it("error state with Retry, and Retry loads again", async () => {
    const { q, ready, list } = await setup([json([], 403), json(docs(2))]);
    await ready;
    expect(q("[data-msg]").textContent).toBe("Error");
    expect(q("[data-retry]").hidden).toBe(false);
    q("[data-retry]").click();
    await vi.waitFor(() => expect(list.children).toHaveLength(2));
    expect(q("[data-retry]").hidden).toBe(true);
  });

  it("offline state without fetching", async () => {
    const { f, q, ready } = await setup([json([])], { onLine: false });
    await ready;
    expect(q("[data-msg]").textContent).toBe("Offline");
    expect(f).not.toHaveBeenCalled();
  });
});
