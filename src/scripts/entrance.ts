// The site's entrances (styles in global.css). "rise" (home first open): the first 6 elements fade up 120ms apart.
// "fade" (a lesson section change): opacity only, no stagger. Under reduced motion the CSS turns both into a 160ms fade.
// The hidden start state lives only under .enter-item, so with scripting off everything is simply visible.
export function enter(items: HTMLElement[], mode: "rise" | "fade" = "rise"): void {
  items.slice(0, 6).forEach((el, i) => {
    el.classList.remove("enter-item", "enter-item--fade");
    if (mode === "rise") el.style.setProperty("--i", String(i));
    void el.offsetWidth; // restart the animation when a section is shown again
    el.classList.add("enter-item");
    if (mode === "fade") el.classList.add("enter-item--fade");
  });
}
