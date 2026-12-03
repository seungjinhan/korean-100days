// One info post (/<lang>/info/post/?id=…). States: skeleton, not found, error with retry, offline.
import { fetchPost, readBoardCache } from "../lib/board";
import { renderPost } from "../lib/board-dom";

const root = document.querySelector<HTMLElement>("[data-post]");
if (root) {
  const d = root.dataset;
  const skeleton = root.querySelector<HTMLElement>("[data-skeleton]")!;
  const msg = root.querySelector<HTMLElement>("[data-msg]")!;
  const retry = root.querySelector<HTMLButtonElement>("[data-retry]")!;
  const id = new URLSearchParams(location.search).get("id") ?? "";
  let busy = false;

  const say = (text: string, visible: boolean) => {
    msg.textContent = text;
    msg.classList.toggle("sr-only", !visible);
  };

  /** `fresh`: Retry skips the list copy and asks Firestore. */
  async function load(fresh = false): Promise<void> {
    if (busy) return;
    busy = true;
    retry.setAttribute("aria-disabled", "true");
    skeleton.hidden = false;
    root!.setAttribute("aria-busy", "true");
    say(d.loading ?? "", false);
    let state: "ok" | "missing" | "error" | "offline" = "error";
    try {
      // The board list kept in sessionStorage (under 10 minutes old) already has the post: no extra read.
      const cachedItem = fresh ? undefined : readBoardCache("posts")?.find((it) => it.id === id);
      if (!cachedItem && !navigator.onLine) throw new Error("offline");
      const item = cachedItem ?? (await fetchPost(id));
      if (item) {
        document.querySelector("[data-placeholder-title]")?.remove();
        const cats = JSON.parse(d.cats ?? "{}") as Record<string, string>;
        skeleton.replaceWith(renderPost(document, item, d.locale ?? "en", item.category ? (cats[item.category] ?? "") : ""));
        document.title = `${item.title} · Korean 100 Days`;
        state = "ok";
      } else state = "missing";
    } catch {
      state = navigator.onLine ? "error" : "offline";
    }
    busy = false;
    root!.removeAttribute("aria-busy");
    retry.removeAttribute("aria-disabled");
    if (state === "ok") {
      say("", false);
      retry.hidden = true;
      return;
    }
    skeleton.hidden = true;
    say(state === "missing" ? (d.missing ?? "") : state === "offline" ? (d.offline ?? "") : (d.error ?? ""), true);
    retry.hidden = state === "missing";
  }

  retry.addEventListener("click", () => void load(true));
  window.addEventListener("online", () => !retry.hidden && void load(true));

  // "Back to list": when we came from the list, go back in history so the browser restores it as it was.
  document.querySelector<HTMLAnchorElement>("[data-back]")?.addEventListener("click", (e) => {
    try {
      const a = e.currentTarget as HTMLAnchorElement;
      if (history.length > 1 && new URL(document.referrer).pathname === new URL(a.href).pathname) {
        e.preventDefault();
        history.back();
      }
    } catch {
      /* no referrer: follow the link */
    }
  });

  void load();
}
