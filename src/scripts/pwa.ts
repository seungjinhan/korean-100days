// PWA client: service worker registration + update snackbar, install card, offline banner. Kept tiny (page budget).
import { dismissInstall, loadProgress, saveProgress } from "../lib/progress";
import { shouldOfferUpdate } from "../lib/sw-update";

const BASE = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel);
const SEEN_KEY = "k100.update.seen";

/** Fill a status line's text, then show it (text first, so a screen reader announces it). */
function show(el: HTMLElement, textEl: HTMLElement = el): void {
  textEl.textContent = textEl.dataset.text ?? "";
  el.hidden = false;
}

// offline-state: role=status banner, in sync with the browser's online state.
const banner = $("[data-offline-banner]");
if (banner) {
  const sync = () => (navigator.onLine ? (banner.hidden = true, banner.textContent = "") : show(banner));
  window.addEventListener("offline", sync);
  window.addEventListener("online", sync);
  sync();
}

// nagging: install card, offered once per browser, right after a lesson is finished, never beside the snackbar.
// "Shown" is recorded on first display (progress.installDismissed), with a session/in-memory fallback.
const card = $("[data-install]");
const SHOWN_KEY = "k100.install.shown";
let deferred: (Event & { prompt(): Promise<void> }) | null = null;
if (card) {
  let finished = false;
  let shown = false;
  const wasShown = (): boolean => {
    if (shown || loadProgress().installDismissed) return true;
    try {
      return sessionStorage.getItem(SHOWN_KEY) === "1";
    } catch {
      return false;
    }
  };
  const maybeShow = () => {
    if (!deferred || !finished || wasShown() || $("[data-snackbar]")?.hidden === false) return;
    shown = true;
    saveProgress(dismissInstall(loadProgress()));
    try {
      sessionStorage.setItem(SHOWN_KEY, "1");
    } catch {
      /* storage unavailable: the in-memory flag covers this page */
    }
    card.hidden = false;
  };
  const hide = () => (card.hidden = true);
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as typeof deferred;
    maybeShow();
  });
  // Fired by src/scripts/lesson.ts when the completion screen opens.
  document.addEventListener("k100:lesson-complete", () => {
    finished = true;
    maybeShow();
  });
  window.addEventListener("appinstalled", hide);
  $("[data-install-add]")?.addEventListener("click", () => {
    hide();
    const d = deferred;
    deferred = null;
    void d?.prompt().catch(() => {});
  });
  $("[data-install-dismiss]")?.addEventListener("click", hide);
  card.addEventListener("keydown", (e) => e.key === "Escape" && hide());
}

// snackbar: a waiting worker means new lessons were added; offer one refresh, once per version.
function offerUpdate(worker: ServiceWorker, reg: ServiceWorkerRegistration): void {
  const bar = $("[data-snackbar]");
  if (!bar) return;
  const ch = new MessageChannel();
  ch.port1.onmessage = (e: MessageEvent<unknown>) => {
    // Same lessons: the worker says it is silent (it skips waiting itself), so there is nothing to refresh.
    const { show: ok, version } = shouldOfferUpdate(e.data, worker, reg);
    if (!ok || !version) return;
    try {
      if (localStorage.getItem(SEEN_KEY) === version) return;
      localStorage.setItem(SEEN_KEY, version);
    } catch {
      /* storage unavailable: show it this once */
    }
    if (card) card.hidden = true; // one notice at a time: the snackbar wins
    show(bar, bar.querySelector<HTMLElement>("p")!);
    let timer = 0;
    const arm = () => (timer = window.setTimeout(() => (bar.hidden = true), 15000));
    const pause = () => clearTimeout(timer);
    bar.addEventListener("pointerenter", pause);
    bar.addEventListener("focusin", pause);
    bar.addEventListener("pointerleave", arm);
    bar.addEventListener("focusout", arm);
    arm();
    bar.querySelector("button")!.addEventListener("click", () => {
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload());
      worker.postMessage({ type: "SKIP_WAITING" });
    });
  };
  worker.postMessage({ type: "VERSION" }, [ch.port2]);
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register(`${BASE}sw.js`, { scope: BASE })
    .then((reg) => {
      // No controller yet means first install: nothing to refresh.
      const check = () => reg.waiting && navigator.serviceWorker.controller && offerUpdate(reg.waiting, reg);
      check();
      // The first load happens before the worker controls the page: have it cache this page and its assets.
      void navigator.serviceWorker.ready.then((r) =>
        r.active?.postMessage({
          type: "CACHE_URLS",
          urls: [location.href, ...performance.getEntriesByType("resource").map((e) => e.name)],
        }),
      );
      reg.addEventListener("updatefound", () =>
        reg.installing?.addEventListener("statechange", (e) => (e.target as ServiceWorker).state === "installed" && check()),
      );
    })
    .catch(() => {});
}
