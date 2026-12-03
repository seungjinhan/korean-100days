// PWA client: service worker registration + update snackbar, install card, offline banner. Kept tiny (page budget).
import { dismissInstall, loadProgress, saveProgress } from "../lib/progress";
import { isWaitingUpdate } from "../lib/sw-update";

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

// nagging: install card, shown at most until the learner says "Not now".
const card = $("[data-install]");
let deferred: (Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }) | null = null;
if (card) {
  const hide = () => (card.hidden = true);
  const dismiss = () => {
    saveProgress(dismissInstall(loadProgress()));
    hide();
  };
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    if (loadProgress().installDismissed) return;
    deferred = e as typeof deferred;
    card.hidden = false;
  });
  window.addEventListener("appinstalled", hide);
  $("[data-install-add]")?.addEventListener("click", () => {
    hide();
    const d = deferred;
    deferred = null;
    void d?.prompt().then(() => d.userChoice).then((c) => c.outcome === "dismissed" && dismiss()).catch(() => {});
  });
  $("[data-install-dismiss]")?.addEventListener("click", dismiss);
  card.addEventListener("keydown", (e) => e.key === "Escape" && dismiss());
}

// snackbar: a waiting worker means new lessons were added; offer one refresh, once per version.
function offerUpdate(worker: ServiceWorker, reg: ServiceWorkerRegistration): void {
  const bar = $("[data-snackbar]");
  if (!bar) return;
  const ch = new MessageChannel();
  ch.port1.onmessage = (e: MessageEvent<string>) => {
    // Same lessons: the worker skipped waiting and is already taking over, so there is nothing to refresh.
    if (!isWaitingUpdate(worker, reg)) return;
    try {
      if (localStorage.getItem(SEEN_KEY) === e.data) return;
      localStorage.setItem(SEEN_KEY, e.data);
    } catch {
      /* storage unavailable: show it this once */
    }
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
