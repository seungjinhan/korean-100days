// The site's one entrance: the first 6 elements fade and rise in with a 40ms stagger (styles in global.css).
// The hidden start state lives only under .enter-item, so with scripting off everything is simply visible.
export function enter(items: HTMLElement[]): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  items.slice(0, 6).forEach((el, i) => {
    el.classList.remove("enter-item");
    el.style.setProperty("--i", String(i));
    void el.offsetWidth; // restart the animation when a section is shown again
    el.classList.add("enter-item");
  });
}
