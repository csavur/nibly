// Toolbar popup: type or paste text, Fix or Rewrite it, copy the result. Also turns the Nibly
// button on or off for the current site.
//
// The AI call runs in the service worker (runPopupJob in background.js), which writes the job's
// state to session storage. The popup only renders that state, so closing the popup mid-request
// loses nothing: reopening it shows the result. The draft text is kept the same way.

import { activeConnection, loadSettings } from "../settings.js";
import { buttonEnabled, siteLabel, siteOf, sitePattern } from "../sites.js";

const JOB_KEY = "popupJob"; // written by background.js
const DRAFT_KEY = "popupDraft";

/** @typedef {{id: string, actionId: "fix" | "rewrite", input: string, status: "busy" | "done" | "error",
 *   progress?: string, result?: string, error?: {message: string, link?: {text: string, url: string}, actions?: string[]}}} Job */

const LABELS = {
  fix: { busy: "Fixing…", done: "Fixed", none: "Looks good - no mistakes found" },
  rewrite: { busy: "Rewriting…", done: "Rewritten", none: "Nothing to change" },
};

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const textEl = /** @type {HTMLTextAreaElement} */ ($("text"));
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

/** @type {Job | null} */
let job = null;

async function init() {
  const stored = await chrome.storage.session.get([DRAFT_KEY, JOB_KEY]);
  textEl.value = typeof stored[DRAFT_KEY] === "string" ? stored[DRAFT_KEY] : "";
  textEl.setSelectionRange(textEl.value.length, textEl.value.length);
  render(stored[JOB_KEY] ?? null);

  textEl.addEventListener("input", () => chrome.storage.session.set({ [DRAFT_KEY]: textEl.value }));
  textEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !(isMac ? e.metaKey : e.ctrlKey)) return;
    e.preventDefault();
    start(e.shiftKey ? "rewrite" : "fix");
  });
  $("fix").addEventListener("click", () => start("fix"));
  $("rewrite").addEventListener("click", () => start("rewrite"));
  $("copy").addEventListener("click", onCopy);
  $("useResult").addEventListener("click", onUseResult);
  $("openSettings").addEventListener("click", openSettings);
  $("keys").replaceChildren(...keyHint());

  chrome.storage.session.onChanged.addListener((changes) => {
    if (changes[JOB_KEY]) render(changes[JOB_KEY].newValue ?? null);
  });

  const settings = await loadSettings();
  $("planNote").hidden = !activeConnection(settings).signIn; // Sign in with ChatGPT guidelines
  await initSiteToggle();
}

// ---------------------------------------------------------------------------------------------
// Fix / Rewrite

/** @param {"fix" | "rewrite"} actionId */
function start(actionId) {
  const text = textEl.value;
  if (!text.trim()) {
    showError({ message: "Type or paste some text first." });
    textEl.focus();
    return;
  }
  chrome.runtime.sendMessage({ type: "popup:run", actionId, text });
  render({ id: "", actionId, input: text.trim(), status: "busy", progress: "" });
}

/** @param {Job | null} next */
function render(next) {
  job = next;
  const busy = job?.status === "busy";
  for (const id of ["fix", "rewrite"]) {
    const btn = $(id);
    btn.toggleAttribute("disabled", busy);
    btn.setAttribute("aria-busy", String(busy && job?.actionId === id));
  }
  $("busy").hidden = !busy;
  $("error").hidden = job?.status !== "error";
  $("result").hidden = job?.status !== "done";
  if (!job) return;

  const labels = LABELS[job.actionId] ?? LABELS.fix;
  if (busy) {
    $("busyTitle").textContent = labels.busy;
    const p = job.progress ?? "";
    $("progress").textContent = p.length > 300 ? `…${p.slice(-300)}` : p;
  } else if (job.status === "error") {
    showError(job.error ?? { message: "Something went wrong." }, job);
  } else if (job.status === "done") {
    showResult(job, labels);
  }
}

/** @param {Job} done @param {typeof LABELS.fix} labels */
function showResult(done, labels) {
  const result = done.result ?? "";
  const same = result.trim() === done.input.trim();
  const diff = done.actionId === "fix" && !same ? globalThis.NiblyDiff?.diffWords(done.input, result) : null;
  $("resultTitle").textContent = same ? labels.none : labels.done;
  $("chip").hidden = !diff;
  if (diff) $("chip").textContent = diff.changes === 1 ? "1 change" : `${diff.changes} changes`;
  const out = $("output");
  out.replaceChildren();
  if (diff) {
    for (const op of diff.ops) out.append(op.type === "same" ? op.text : Object.assign(document.createElement(op.type), { textContent: op.text }));
  } else {
    out.textContent = result;
  }
  $("copy").replaceChildren("Copy");
  $("copy").focus(); // Enter copies
}

/**
 * @param {{message: string, link?: {text: string, url: string}, actions?: string[]}} err
 * @param {Job} [failed]  the job that failed, for Try again
 */
function showError(err, failed) {
  $("error").hidden = false;
  $("errorText").textContent = err.message;
  const buttons = [];
  if (failed && err.actions?.includes("retry")) {
    buttons.push(button("Try again", "btn", () => retry(failed)));
  }
  if (err.actions?.includes("settings")) buttons.push(button("Open settings", buttons.length ? "btn" : "btn primary", openSettings));
  if (err.link?.url?.startsWith("https://")) {
    const url = err.link.url;
    buttons.push(button(err.link.text, "btn primary", () => chrome.tabs.create({ url })));
  }
  $("errorActions").replaceChildren(...buttons);
}

/** @param {Job} failed */
function retry(failed) {
  chrome.runtime.sendMessage({ type: "popup:run", actionId: failed.actionId, text: failed.input });
  render({ ...failed, status: "busy", progress: "" });
}

async function onCopy() {
  if (job?.status !== "done") return;
  await navigator.clipboard.writeText(job.result ?? "");
  const copyBtn = $("copy");
  copyBtn.textContent = "Copied ✓";
  setTimeout(() => copyBtn.isConnected && copyBtn.replaceChildren("Copy"), 1600);
}

/** Put the result in the text box to keep working on it. */
async function onUseResult() {
  if (job?.status !== "done") return;
  textEl.value = job.result ?? "";
  await chrome.storage.session.set({ [DRAFT_KEY]: textEl.value });
  await chrome.storage.session.remove(JOB_KEY);
  textEl.focus();
}

function openSettings() {
  chrome.runtime.openOptionsPage();
  window.close();
}

// ---------------------------------------------------------------------------------------------
// The Nibly button on the current site

async function initSiteToggle() {
  // Opening the popup grants activeTab, which makes the tab's URL readable.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = siteOf(tab?.url);
  if (!site) return;
  const toggle = /** @type {HTMLInputElement} */ ($("siteToggle"));
  $("siteName").textContent = siteLabel(site);
  toggle.checked = await buttonEnabled(site);
  $("siteRow").hidden = false;

  toggle.addEventListener("change", () => {
    const on = toggle.checked;
    // The service worker stores the choice and registers the script, so it completes even if the
    // popup closes while the permission prompt is open. Send it before prompting.
    chrome.runtime.sendMessage({ type: "buttonSite:set", site, on });
    if (!on) return;
    // Must be called straight from the click (user gesture).
    chrome.permissions.request({ origins: [sitePattern(site)] }).then(
      (granted) => {
        if (granted) return;
        toggle.checked = false;
        chrome.runtime.sendMessage({ type: "buttonSite:set", site, on: false });
      },
      () => (toggle.checked = false),
    );
  });
}

// ---------------------------------------------------------------------------------------------
// Helpers

/** @param {string} label @param {string} className @param {() => void} onclick */
function button(label, className, onclick) {
  return Object.assign(document.createElement("button"), { type: "button", className, textContent: label, onclick });
}

function keyHint() {
  const kbd = (/** @type {string} */ k) => Object.assign(document.createElement("kbd"), { textContent: k });
  const mod = isMac ? "⌘" : "Ctrl";
  return [kbd(`${mod}↵`), " Fix ", kbd(isMac ? "⇧⌘↵" : "Ctrl⇧↵"), " Rewrite"];
}

init();
