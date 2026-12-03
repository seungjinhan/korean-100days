// Admin client. Loads the Firebase SDK (dynamic imports, admin page only; Firestore Lite), signs in with Google,
// and lists / creates / edits / deletes videos and posts. All stored text goes into the DOM via textContent.
import { ADMIN_UID, firebaseConfig } from "../config/firebase";
import { BODY_MAX, toDoc, validate, type FieldErrors, type FormValues } from "../lib/admin-form";
import type { BoardKind } from "../lib/board";

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const SVG = "http://www.w3.org/2000/svg";
const FIELDS = ["title", "youtubeUrl", "body", "category", "lang"] as const;
type Field = (typeof FIELDS)[number];

const root = $("main.admin");
const LANG_LABEL: Record<string, string> = { all: "전체", ...(JSON.parse(root.dataset.langLabels ?? "{}") as Record<string, string>) };
const CAT_LABEL = JSON.parse(root.dataset.catLabels ?? "{}") as Record<string, string>;
const views = { signin: $('[data-view="signin"]'), denied: $('[data-view="denied"]'), admin: $('[data-view="admin"]') };
const boot = $("[data-boot]");

function show(view: keyof typeof views | null): void {
  boot.hidden = true;
  for (const [k, el] of Object.entries(views)) el.hidden = k !== view;
}

// ---------- toast (always-mounted polite live region; pauses on hover/focus) ----------
function toast(text: string): void {
  const region = $("[data-toasts]");
  const p = document.createElement("p");
  p.className = "toast";
  p.textContent = text;
  region.append(p);
  let timer = 0;
  const arm = () => (timer = window.setTimeout(() => p.remove(), 4000));
  p.addEventListener("pointerenter", () => clearTimeout(timer));
  p.addEventListener("pointerleave", arm);
  arm();
}

// ---------- confirmation-dialog / unsaved-changes (native <dialog>, Cancel first and focused) ----------
function confirmDialog(o: { title: string; body: string; cancel: string; ok: string }): Promise<boolean> {
  const dlg = $<HTMLDialogElement>("[data-dialog]");
  const cancel = $<HTMLButtonElement>("[data-dlg-cancel]", dlg);
  const ok = $<HTMLButtonElement>("[data-dlg-ok]", dlg);
  $("#dlg-title", dlg).textContent = o.title;
  $("#dlg-body", dlg).textContent = o.body;
  cancel.textContent = o.cancel;
  ok.textContent = o.ok;
  const opener = document.activeElement as HTMLElement | null;
  return new Promise((resolve) => {
    const done = (v: boolean) => {
      dlg.removeEventListener("close", onClose);
      dlg.removeEventListener("click", onBackdrop);
      cancel.onclick = ok.onclick = null;
      if (dlg.open) dlg.close();
      opener?.focus();
      resolve(v);
    };
    const onClose = () => done(false); // Esc
    // Only a click outside the dialog box (on the backdrop) cancels; clicks on its padding also target <dialog>.
    const onBackdrop = (e: MouseEvent) => {
      if (e.target !== dlg) return;
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) done(false);
    };
    dlg.addEventListener("close", onClose);
    dlg.addEventListener("click", onBackdrop);
    cancel.onclick = () => done(false);
    ok.onclick = () => done(true);
    dlg.showModal();
    cancel.focus();
  });
}

async function main(): Promise<void> {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import("firebase/app"),
    import("firebase/auth"),
    import("firebase/firestore/lite"), // REST-based: far smaller, and calls reject when offline instead of waiting
  ]);
  const app = initializeApp(firebaseConfig);
  const a = auth.getAuth(app);
  const db = fs.getFirestore(app);
  const provider = new auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  // ---------- social-sign-in / permission-denied ----------
  const signinMsg = $("[data-signin-msg]");
  let denied = false;

  document.querySelectorAll<HTMLButtonElement>("[data-signin]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      if (btn.getAttribute("aria-busy") === "true") return;
      btn.setAttribute("aria-busy", "true");
      signinMsg.textContent = "";
      try {
        await auth.signInWithPopup(a, provider);
      } catch (err) {
        const code = (err as { code?: string }).code ?? "";
        if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return; // stay on this screen
        denied = false;
        show("signin");
        if (code === "auth/popup-blocked") signinMsg.textContent = "팝업이 차단됐어요. 브라우저에서 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.";
        else if (code === "auth/unauthorized-domain") signinMsg.textContent = "이 주소에서는 로그인할 수 없어요. Firebase 콘솔의 승인된 도메인을 확인해 주세요.";
        else signinMsg.textContent = `로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요. (${code || "알 수 없는 오류"})`;
      } finally {
        btn.removeAttribute("aria-busy");
      }
    }),
  );

  auth.onAuthStateChanged(a, (user) => {
    if (!user) {
      if (!denied) show("signin");
      return;
    }
    if (user.uid !== ADMIN_UID) {
      // Show which account was used (and its UID, so the owner can set ADMIN_UID), then sign out at once.
      denied = true;
      $("[data-denied-email]").textContent = user.email ?? "(이메일 없음)";
      $("[data-denied-uid]").textContent = user.uid;
      show("denied");
      void auth.signOut(a);
      return;
    }
    denied = false;
    $("[data-admin-email]").textContent = user.email ?? "";
    show("admin");
    void loadList();
  });

  $("[data-signout]").addEventListener("click", async () => {
    if (!(await leaveEditor())) return;
    form.hidden = true;
    lists.hidden = false;
    await auth.signOut(a);
  });

  // ---------- tabs + list ----------
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panel = $("#board-panel");
  const listEl = $<HTMLUListElement>("[data-admin-list]");
  const listMsg = $("[data-list-msg]");
  const listRetry = $<HTMLButtonElement>("[data-list-retry]");
  let kind: BoardKind = "videos";
  const cache = new Map<string, Record<string, unknown>>();

  function selectTab(tab: HTMLButtonElement, focus: boolean): void {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    }
    if (focus) tab.focus();
    panel.setAttribute("aria-labelledby", tab.id);
    kind = tab.dataset.kind as BoardKind;
    void loadList();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab, false));
    tab.addEventListener("keydown", (e) => {
      const n = tabs.length;
      const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      selectTab(tabs[to], true);
    });
  });

  const fmtDate = (ts: unknown) =>
    ts instanceof fs.Timestamp ? new Intl.DateTimeFormat("ko", { dateStyle: "medium", timeStyle: "short" }).format(ts.toDate()) : "";

  let listToken = 0;
  async function loadList(): Promise<void> {
    const token = ++listToken;
    const k = kind;
    listMsg.textContent = "불러오는 중…";
    listRetry.hidden = true;
    listEl.replaceChildren();
    try {
      const snap = await fs.getDocs(fs.query(fs.collection(db, k), fs.orderBy("createdAt", "desc")));
      if (token !== listToken) return;
      cache.clear();
      for (const d of snap.docs) {
        const data = d.data();
        cache.set(d.id, data);
        listEl.append(renderRow(d.id, data));
      }
      listMsg.textContent = snap.empty ? "아직 글이 없어요. '새 글 쓰기'로 첫 글을 올려 보세요." : `${snap.size}개`;
    } catch (err) {
      if (token !== listToken) return;
      listMsg.textContent = `목록을 불러오지 못했어요. (${(err as { code?: string }).code ?? "오류"})`;
      listRetry.hidden = false;
    }
  }
  listRetry.addEventListener("click", () => void loadList());

  function renderRow(id: string, data: Record<string, unknown>): HTMLLIElement {
    const title = String(data.title ?? "");
    const li = document.createElement("li");
    li.className = "admin-row";
    const main = document.createElement("div");
    main.className = "admin-row__main";
    const t = document.createElement("span");
    t.className = "admin-row__title";
    t.textContent = title || "(제목 없음)";
    const meta = document.createElement("span");
    meta.className = "admin-row__meta";
    const cat = Object.hasOwn(CAT_LABEL, String(data.category)) ? CAT_LABEL[String(data.category)] : "분류 없음";
    meta.textContent = [cat, LANG_LABEL[String(data.lang)] ?? String(data.lang ?? ""), fmtDate(data.createdAt)].filter(Boolean).join(" · ");
    main.append(t, meta);
    const actions = document.createElement("div");
    actions.className = "admin-row__actions";
    const btn = (label: string, onClick: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn--quiet";
      b.textContent = label;
      const sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = `: ${title}`;
      b.append(sr);
      b.addEventListener("click", onClick);
      return b;
    };
    actions.append(
      btn("수정", () => openEditor(id)),
      btn("삭제", () => void remove(id, title)),
    );
    li.append(main, actions);
    return li;
  }

  async function remove(id: string, title: string): Promise<void> {
    const yes = await confirmDialog({
      title: "이 글을 삭제할까요?",
      body: `“${title}” 글을 삭제하면 되돌릴 수 없어요.`,
      cancel: "취소",
      ok: "삭제",
    });
    if (!yes) return;
    try {
      await fs.deleteDoc(fs.doc(db, kind, id));
      toast("삭제했어요");
      await loadList();
      panel.focus();
    } catch (err) {
      listMsg.textContent = `삭제하지 못했어요. (${(err as { code?: string }).code ?? "오류"})`;
    }
  }

  // ---------- editor: inline-validation, textarea counter, unsaved-changes ----------
  const lists = $("[data-lists]");
  const form = $<HTMLFormElement>("[data-editor]");
  const heading = $("[data-editor-title]");
  const formMsg = $("[data-form-msg]");
  const saveBtn = $<HTMLButtonElement>("[data-save]");
  const counter = $("#f-body-count");
  const input = (f: Field) => form.elements.namedItem(f) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  let editingId: string | null = null;
  let snapshot = "";

  const values = (): FormValues => ({
    title: input("title").value,
    youtubeUrl: input("youtubeUrl").value,
    body: input("body").value,
    lang: input("lang").value,
    category: input("category").value,
  });
  const dirty = () => !form.hidden && JSON.stringify(values()) !== snapshot;

  function setError(f: Field, msg: string | undefined): void {
    const el = input(f);
    const out = $(`#f-${f}-err`);
    out.replaceChildren();
    if (msg) {
      const icon = document.createElementNS(SVG, "svg");
      icon.setAttribute("width", "16");
      icon.setAttribute("height", "16");
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.setAttribute("fill", "none");
      icon.setAttribute("stroke", "currentColor");
      icon.setAttribute("stroke-width", "2.5");
      icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7v6M12 17h.01");
      icon.append(path);
      const span = document.createElement("span");
      span.textContent = msg;
      out.append(icon, span);
      el.setAttribute("aria-invalid", "true");
    } else el.removeAttribute("aria-invalid");
  }

  function check(f?: Field): FieldErrors {
    const errs = validate(kind, values());
    for (const name of f ? [f] : FIELDS) setError(name, errs[name]);
    return errs;
  }

  function updateCounter(): void {
    const n = input("body").value.length;
    const warn = n >= BODY_MAX * 0.9;
    counter.textContent = `${n} / ${BODY_MAX}자${warn ? " · 한도에 가까워요" : ""}`;
    counter.classList.toggle("counter--warn", warn);
  }

  // Check a field when the user leaves it, not while typing; once flagged, re-check as they fix it.
  for (const f of FIELDS) {
    const el = input(f);
    el.addEventListener("blur", () => check(f));
    el.addEventListener("input", () => el.getAttribute("aria-invalid") === "true" && check(f));
  }
  input("body").addEventListener("input", updateCounter);

  function openEditor(id: string | null): void {
    editingId = id;
    const data = id ? (cache.get(id) ?? {}) : {};
    const isVideo = kind === "videos";
    heading.textContent = `${isVideo ? "영상" : "정보 글"} ${id ? "수정" : "새로 쓰기"}`;
    $("[data-body-label]").textContent = isVideo ? "설명" : "본문";
    form.querySelector<HTMLElement>("[data-video-only]")!.hidden = !isVideo;
    input("title").value = String(data.title ?? "");
    input("youtubeUrl").value = String(data.youtubeUrl ?? "");
    input("body").value = String((isVideo ? data.description : data.body) ?? "");
    input("lang").value = String(data.lang ?? "all");
    input("category").value = typeof data.category === "string" && Object.hasOwn(CAT_LABEL, data.category) ? data.category : "";
    for (const f of FIELDS) setError(f, undefined);
    formMsg.textContent = "";
    updateCounter();
    snapshot = JSON.stringify(values());
    lists.hidden = true;
    form.hidden = false;
    heading.focus();
  }

  function closeEditor(): void {
    form.hidden = true;
    lists.hidden = false;
    editingId = null;
    panel.focus();
  }

  /** unsaved-changes: ask before discarding edits. Resolves true when it is fine to leave. */
  async function leaveEditor(): Promise<boolean> {
    if (!dirty()) return true;
    const leave = await confirmDialog({
      title: "저장하지 않은 내용이 있어요",
      body: "지금 나가면 고친 내용이 사라져요.",
      cancel: "계속 편집",
      ok: "나가기",
    });
    if (leave) snapshot = JSON.stringify(values());
    return leave;
  }

  $("[data-new]").addEventListener("click", () => openEditor(null));
  $("[data-cancel]").addEventListener("click", async () => {
    if (await leaveEditor()) closeEditor();
  });
  window.addEventListener("beforeunload", (e) => {
    if (!dirty()) return;
    e.preventDefault();
    e.returnValue = ""; // older browsers need this to show the prompt
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (saveBtn.getAttribute("aria-busy") === "true") return;
    const errs = check();
    const first = FIELDS.find((f) => errs[f]);
    if (first) {
      input(first).focus();
      return;
    }
    saveBtn.setAttribute("aria-busy", "true");
    saveBtn.textContent = "저장 중…";
    formMsg.textContent = "";
    try {
      const fields = toDoc(kind, values()); // throws if the YouTube id is missing: never saved without one
      if (editingId) await fs.updateDoc(fs.doc(db, kind, editingId), { ...fields, updatedAt: fs.serverTimestamp() });
      else await fs.addDoc(fs.collection(db, kind), { ...fields, createdAt: fs.serverTimestamp(), updatedAt: fs.serverTimestamp() });
      snapshot = JSON.stringify(values());
      toast("저장했어요");
      closeEditor();
      void loadList();
    } catch (err) {
      formMsg.textContent = `저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요. (${(err as { code?: string }).code ?? "오류"})`;
    } finally {
      saveBtn.removeAttribute("aria-busy");
      saveBtn.textContent = "저장";
    }
  });
}

main().catch(() => {
  boot.textContent = "관리자 화면을 불러오지 못했어요. 연결을 확인하고 새로고침해 주세요.";
});
