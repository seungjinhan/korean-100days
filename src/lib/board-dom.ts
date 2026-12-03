// DOM builders for the boards. Stored text only ever goes in via textContent (spec §4.8 XSS);
// YouTube URLs are built from the validated id, never from a stored link.
import type { BoardItem } from "./board";
import { embedUrl, thumbnailUrl } from "./youtube";

const SVG = "http://www.w3.org/2000/svg";

export function formatDate(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Category label as text (never colour alone); nothing for uncategorized items. */
function tag(doc: Document, label: string): HTMLSpanElement[] {
  return label ? [el(doc, "span", "tag", label)] : [];
}

function time(doc: Document, iso: string, locale: string, cls: string): HTMLTimeElement {
  const t = el(doc, "time", cls, formatDate(iso, locale));
  t.setAttribute("datetime", iso);
  return t;
}

/** Pattern: card. The title button covers the whole card; the thumbnail is decorative. Needs item.youtubeId. */
export function renderVideoCard(doc: Document, item: BoardItem, playLabel: string, categoryLabel: string): HTMLLIElement {
  const id = item.youtubeId!;
  const li = el(doc, "li", "vcard");
  li.dataset.id = id;
  li.dataset.title = item.title;
  const media = el(doc, "div", "vcard__media");
  const img = el(doc, "img");
  img.setAttribute("src", thumbnailUrl(id));
  img.setAttribute("alt", "");
  img.setAttribute("loading", "lazy");
  img.setAttribute("decoding", "async");
  img.setAttribute("width", "320");
  img.setAttribute("height", "180");
  const icon = doc.createElementNS(SVG, "svg");
  icon.setAttribute("class", "vcard__play");
  icon.setAttribute("viewBox", "0 0 48 48");
  icon.setAttribute("aria-hidden", "true");
  const circle = doc.createElementNS(SVG, "circle");
  for (const [k, v] of [["cx", "24"], ["cy", "24"], ["r", "22"]]) circle.setAttribute(k, v);
  const tri = doc.createElementNS(SVG, "path");
  tri.setAttribute("d", "M19 15l15 9-15 9z");
  icon.append(circle, tri);
  media.append(img, icon);

  const meta = el(doc, "div", "vcard__meta");
  meta.append(...tag(doc, categoryLabel));
  const h = el(doc, "h2", "vcard__title");
  const btn = el(doc, "button", "vcard__btn", item.title);
  btn.type = "button";
  btn.append(el(doc, "span", "sr-only", ` · ${playLabel}`));
  h.append(btn);
  li.append(media, ...(categoryLabel ? [meta] : []), h);
  if (item.body) li.append(el(doc, "p", "vcard__body", item.body));
  return li;
}

/** Swap the thumbnail for the youtube-nocookie player (loaded only now, to save data). */
export function playInCard(card: HTMLElement): HTMLIFrameElement {
  const doc = card.ownerDocument;
  const title = card.dataset.title ?? "";
  const frame = el(doc, "iframe");
  frame.setAttribute("src", embedUrl(card.dataset.id ?? ""));
  frame.setAttribute("title", title);
  frame.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture; fullscreen");
  frame.setAttribute("allowfullscreen", "");
  frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  const media = card.querySelector(".vcard__media")!;
  media.replaceChildren(frame);
  const btn = card.querySelector(".vcard__btn");
  btn?.replaceWith(doc.createTextNode(title));
  card.classList.add("vcard--playing");
  return frame;
}

/** Pattern: list. The whole row is one link whose name starts with the title. */
export function renderInfoRow(doc: Document, item: BoardItem, href: string, locale: string, categoryLabel: string): HTMLLIElement {
  const li = el(doc, "li", "irow");
  const a = el(doc, "a", "irow__link");
  a.setAttribute("href", href);
  a.dataset.id = item.id;
  const meta = el(doc, "span", "irow__meta");
  meta.append(...tag(doc, categoryLabel), time(doc, item.createdAt, locale, "irow__date"));
  a.append(el(doc, "span", "irow__title", item.title), meta);
  li.append(a);
  return li;
}

/** The post itself; the body keeps its line breaks via CSS white-space: pre-line. */
export function renderPost(doc: Document, item: BoardItem, locale: string, categoryLabel: string): HTMLElement {
  const article = el(doc, "article", "post");
  const meta = el(doc, "p", "post__meta");
  meta.append(...tag(doc, categoryLabel), time(doc, item.createdAt, locale, "post__date muted"));
  article.append(el(doc, "h1", "post__title", item.title), meta, el(doc, "div", "post__body", item.body));
  return article;
}
