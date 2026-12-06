// Sites where the user turned on the Nibly button that appears next to selected text.
// Kept apart from the settings object: the popup and the settings page both change it, and the
// settings page saves its whole settings object at once, which would overwrite a concurrent change.

export const BUTTON_SITES_KEY = "buttonSites";

/** Id of the content script registered for those sites (chrome.scripting.registerContentScripts). */
export const BUTTON_SCRIPT_ID = "nibly-button";
export const BUTTON_SCRIPT_FILE = "src/selection-button.js";

/**
 * The site key for a page URL ("https://outlook.office.com"), or null for pages Nibly can't run on.
 * Ports are dropped because match patterns can't contain them.
 * @param {string | undefined} url
 */
export function siteOf(url) {
  if (!url) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.protocol === "https:" && u.hostname === "chromewebstore.google.com") return null; // never scriptable
  return `${u.protocol}//${u.hostname}`;
}

/** Match pattern for a site key: "https://outlook.office.com/*". @param {string} site */
export function sitePattern(site) {
  return `${site}/*`;
}

/** Host shown to the user: "outlook.office.com". @param {string} site */
export function siteLabel(site) {
  return site.replace(/^https?:\/\//, "");
}

/** @returns {Promise<string[]>} */
export async function loadButtonSites() {
  const { [BUTTON_SITES_KEY]: sites } = await chrome.storage.local.get(BUTTON_SITES_KEY);
  return Array.isArray(sites) ? sites.filter((s) => typeof s === "string") : [];
}

/** @param {string} site @param {boolean} on */
export async function setButtonSite(site, on) {
  const sites = new Set(await loadButtonSites());
  if (on) sites.add(site);
  else sites.delete(site);
  await chrome.storage.local.set({ [BUTTON_SITES_KEY]: [...sites].sort() });
}

/** Whether the button is on for a site: chosen by the user and access still granted. @param {string} site */
export async function buttonEnabled(site) {
  if (!(await loadButtonSites()).includes(site)) return false;
  return chrome.permissions.contains({ origins: [sitePattern(site)] });
}
