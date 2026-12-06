// The Nibly button: a small "Fix | Rewrite" bar shown next to text selected in an editable field.
// Runs only on sites where the user turned it on (registered by background.js for those sites).
// Useful where the page replaces the browser's right-click menu with its own, as Outlook on the
// web does. Clicking a button asks the service worker to run the same flow as the menu entry.
// Classic script (no imports): it is registered as a content script.

(() => {
  if (globalThis.__niblyButton) return;
  globalThis.__niblyButton = true;

  const SITES_KEY = "buttonSites"; // see src/sites.js
  const site = `${location.protocol}//${location.hostname}`;
  const SHOW_DELAY_MS = 220;
  const GAP = 10;

  let enabled = false;
  chrome.storage.local.get(SITES_KEY).then((stored) => {
    enabled = Array.isArray(stored[SITES_KEY]) && stored[SITES_KEY].includes(site);
    if (enabled) schedule();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[SITES_KEY]) return;
    const sites = changes[SITES_KEY].newValue;
    enabled = Array.isArray(sites) && sites.includes(site);
    if (!enabled) hide();
  });

  // ------------------------------------------------------------------------------------------
  // Selection

  /** document.activeElement, descending into open shadow roots. */
  function deepActiveElement() {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  }

  /** @param {Element | null} el */
  function isTextInput(el) {
    if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
    if (el instanceof HTMLInputElement) {
      return ["text", "search", "email", "url", ""].includes(el.type) && !el.readOnly && !el.disabled;
    }
    return false;
  }

  /** @param {Node | null} node */
  function isEditable(node) {
    const el = node instanceof Element ? node : node?.parentElement;
    return !!el?.isContentEditable;
  }

  /**
   * The current selection if it is non-empty text in an editable field, with where to anchor the
   * bar (viewport coordinates) and a key that identifies the selection.
   * @returns {{key: string, anchor: {x: number, top: number, bottom: number}} | null}
   */
  function editableSelection() {
    const active = deepActiveElement();
    if (isTextInput(active)) {
      const el = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (active);
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const text = el.value.slice(start, end);
      if (!text.trim()) return null;
      const box = el.getBoundingClientRect();
      // A text field can't report where the selection is drawn: use the pointer if the user just
      // selected with it inside the field, otherwise the field's bottom edge.
      const p = recentPointer(box);
      const anchor = p ? { x: p.x, top: p.y, bottom: p.y } : { x: box.left + Math.min(box.width, 240) / 2, top: box.bottom, bottom: box.bottom };
      return { key: `i:${start}:${end}:${text}`, anchor };
    }

    const root = active?.shadowRoot ?? document;
    const sel = "getSelection" in root && typeof root.getSelection === "function" ? root.getSelection() : getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!isEditable(range.commonAncestorContainer)) return null;
    const text = sel.toString();
    if (!text.trim()) return null;
    const rects = [...range.getClientRects()].filter((r) => r.width || r.height);
    const box = range.getBoundingClientRect();
    const last = rects.at(-1) ?? box;
    const p = recentPointer(box);
    const anchor = p ? { x: p.x, top: p.y, bottom: p.y } : { x: last.right, top: last.top, bottom: last.bottom };
    return { key: `r:${text}`, anchor };
  }

  /** @type {{x: number, y: number, at: number} | null} */
  let pointer = null;
  let pointerDown = false;

  /** The last pointer-up position if it was recent and near the given box. @param {DOMRect} box */
  function recentPointer(box) {
    if (!pointer || Date.now() - pointer.at > 1500) return null;
    const near = pointer.x >= box.left - 40 && pointer.x <= box.right + 40 && pointer.y >= box.top - 40 && pointer.y <= box.bottom + 40;
    return near ? pointer : null;
  }

  // ------------------------------------------------------------------------------------------
  // UI (isolated in a shadow root so page styles cannot interfere)

  const LOGO = `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f77828"/><stop offset="1" stop-color="#d6400c"/></linearGradient></defs><rect width="24" height="24" rx="6" fill="url(#g)"/><g transform="rotate(45 11.5 12.5)"><rect x="8.6" y="3.6" width="5.8" height="2.6" rx=".5" fill="#fff"/><path d="M11.5 21.2 7.6 13.4c-.3-2.3.3-4.1 1.2-5.3h5.4c.9 1.2 1.5 3 1.2 5.3z" fill="#fff"/><circle cx="11.5" cy="12.6" r="1.1" fill="#e8590c"/><path d="M11.2 13.4h.6l-.1 5.6h-.4z" fill="#e8590c"/></g><path d="M18.6 3.2l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" fill="#fff"/></svg>`;

  const host = document.createElement("nibly-button");
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .bar {
        --bg: #ffffff; --fg: #1f2328; --muted: #5d6670; --line: #e3e6ea; --soft: #f5f6f8; --accent: #e8590c;
        position: fixed; z-index: 2147483646; display: flex; align-items: center; gap: 2px; padding: 3px;
        font: 600 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
        color: var(--fg); background: var(--bg); border: 1px solid var(--line); border-radius: 10px;
        box-shadow: 0 6px 20px rgba(15, 23, 42, .16), 0 1px 3px rgba(15, 23, 42, .08);
        animation: enter .12s ease-out; user-select: none;
      }
      @media (prefers-color-scheme: dark) {
        .bar { --bg: #1c1f24; --fg: #e8eaed; --muted: #9aa3ad; --line: #30353c; --soft: #2a2f36; --accent: #f0702a; box-shadow: 0 6px 20px rgba(0, 0, 0, .5); }
      }
      @media (prefers-reduced-motion: reduce) { .bar { animation: none; } }
      @keyframes enter { from { opacity: 0; transform: translateY(3px); } }
      .logo { width: 20px; height: 20px; margin: 0 3px 0 2px; flex: none; }
      .logo svg { width: 100%; height: 100%; display: block; }
      button {
        all: unset; cursor: pointer; height: 26px; padding: 0 9px; border-radius: 7px; white-space: nowrap;
        display: inline-flex; align-items: center;
      }
      button:hover { background: var(--soft); color: var(--accent); }
      .sep { width: 1px; height: 16px; background: var(--line); }
    </style>
    <div class="bar" role="toolbar" aria-label="Nibly">
      <span class="logo">${LOGO}</span>
      <button type="button" data-action="fix" title="Fix spelling and grammar, and review the changes">Fix</button>
      <span class="sep"></span>
      <button type="button" data-action="rewrite" title="Rewrite the selected text">Rewrite</button>
    </div>`;
  const bar = /** @type {HTMLDivElement} */ (shadow.querySelector(".bar"));

  /** Selection key the user already acted on or dismissed: don't show the bar again for it. */
  let dismissedKey = "";
  let currentKey = "";

  for (const btn of shadow.querySelectorAll("button")) {
    // Keep the page's focus and selection: the flow reads the selection when the click arrives.
    btn.addEventListener("pointerdown", (e) => e.preventDefault());
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dismissedKey = currentKey;
      hide();
      chrome.runtime.sendMessage({ type: "nibly:run", actionId: /** @type {HTMLElement} */ (btn).dataset.action }).catch(() => {});
    });
  }

  function hide() {
    clearTimeout(timer);
    currentKey = "";
    host.remove();
  }

  /** @param {{key: string, anchor: {x: number, top: number, bottom: number}}} info */
  function show(info) {
    currentKey = info.key;
    if (!host.isConnected) document.documentElement.append(host);
    const { width, height } = bar.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    let top = info.anchor.bottom + GAP;
    if (top + height > vh - 4) top = info.anchor.top - GAP - height; // no room below: go above
    const left = Math.min(Math.max(4, info.anchor.x - width / 2), vw - width - 4);
    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(Math.max(4, top))}px`;
  }

  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(update, SHOW_DELAY_MS);
  }

  function update() {
    if (!enabled || pointerDown) return;
    const info = editableSelection();
    if (!info) {
      dismissedKey = "";
      return hide();
    }
    if (info.key === dismissedKey) return hide();
    if (info.key !== currentKey) show(info);
  }

  /** Whether an event came from Nibly's own UI (this bar or the in-page result card). @param {Event} e */
  function fromNibly(e) {
    return e.composedPath().some((n) => n === host || (n instanceof Element && n.localName === "nibly-ui"));
  }

  addEventListener(
    "pointerdown",
    (e) => {
      if (fromNibly(e)) return;
      pointerDown = true;
      if (host.isConnected) hide();
    },
    true,
  );
  addEventListener(
    "pointerup",
    (e) => {
      pointerDown = false;
      if (fromNibly(e) || e.button !== 0) return;
      pointer = { x: e.clientX, y: e.clientY, at: Date.now() };
      schedule();
    },
    true,
  );
  addEventListener(
    "keydown",
    (e) => {
      if (!host.isConnected) return;
      if (e.key === "Escape") {
        dismissedKey = currentKey;
        hide();
      } else if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) {
        hide(); // typing replaces the selection; the bar comes back if a new one is made
      }
    },
    true,
  );
  const CARET_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);
  addEventListener(
    "keyup",
    (e) => {
      if (fromNibly(e)) return;
      // Keyboard selection (Shift+arrows, Select all), or a caret move that may have cleared it.
      if (e.shiftKey || CARET_KEYS.has(e.key) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a")) {
        pointer = null;
        schedule();
      }
    },
    true,
  );
  document.addEventListener("selectionchange", () => {
    if (editableSelection()) return;
    dismissedKey = ""; // the selection is gone: a new one, even of the same text, shows the bar again
    if (host.isConnected) hide();
  });
  addEventListener("scroll", () => host.isConnected && hide(), { capture: true, passive: true });
  addEventListener("resize", () => host.isConnected && hide(), { passive: true });
  addEventListener("blur", () => host.isConnected && hide());
})();
