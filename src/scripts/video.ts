// Video board: thumbnail cards; tapping a card loads the youtube-nocookie player in its place.
import { playInCard, renderVideoCard } from "../lib/board-dom";
import { initBoard } from "./board-list";

const root = document.querySelector<HTMLElement>("[data-board]");
if (root) {
  const label = root.dataset.play ?? "";
  void initBoard(root, {
    kind: "videos",
    accept: (item) => item.youtubeId !== undefined,
    render: (item, cat) => renderVideoCard(document, item, label, cat),
  });
  root.querySelector("[data-list]")!.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest(".vcard__btn");
    const card = btn?.closest<HTMLElement>(".vcard");
    if (card) playInCard(card).focus();
  });
}
