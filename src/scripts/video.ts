// Video board: thumbnail cards; tapping a card loads the youtube-nocookie player in its place.
import { playInCard, renderVideoCard } from "../lib/board-dom";
import { initBoard } from "./board-list";

const root = document.querySelector<HTMLElement>("[data-board]");
if (root) {
  const label = root.dataset.play ?? "";
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  void initBoard(root, {
    kind: "videos",
    useCache: nav?.type === "back_forward",
    render: (item, cat) => (item.youtubeId ? renderVideoCard(document, item, label, cat) : null),
  });
  root.querySelector("[data-list]")!.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest(".vcard__btn");
    const card = btn?.closest<HTMLElement>(".vcard");
    if (card) playInCard(card).focus();
  });
}
