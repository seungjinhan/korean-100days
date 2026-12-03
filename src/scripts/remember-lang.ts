import { isLang } from "../i18n/langs";
import { loadProgress, saveProgress, setLang } from "../lib/progress";

/** Save the language of any clicked `a[data-lang]` before the browser follows the link. */
export function rememberLangOnClick(root: ParentNode = document): void {
  root.querySelectorAll<HTMLAnchorElement>("a[data-lang]").forEach((a) => {
    a.addEventListener("click", () => {
      const lang = a.dataset.lang;
      if (lang && isLang(lang)) saveProgress(setLang(loadProgress(), lang));
    });
  });
}
