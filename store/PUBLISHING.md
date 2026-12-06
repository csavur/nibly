# Publishing to the Chrome Web Store

## Before you start: ChatGPT plan eligibility

OpenAI's "Sign in with ChatGPT" plan usage is open to **open-source and locally hosted apps**; **paid or remotely hosted apps** must apply through the [interest form](https://openai.com/form/sign-in-with-chatgpt-interest/) (limited trial with selected partners). Nibly runs locally in the browser, is free, and has no backend, which fits the open-source path **if the source is public under an open-source license**. To stay on the safe side:

1. Done: the source is public at https://github.com/csavur/nibly under the MIT license. Link it from the store listing (the "Homepage URL" / support fields).
2. Keep the extension free. If you ever charge for it or add a backend, switch to the commercial path (interest form) first.
3. If in doubt, ask OpenAI through the interest form before publishing. OpenAI doesn't notify you if they decide an app isn't eligible; users would see `subscription_sharing_user_not_eligible` errors.
4. Decision (2026-11-18): the "Continue with ChatGPT" button stays text-only (the approved label on black / on white in dark mode) and does not use the ChatGPT logo, so no OpenAI brand assets or approval are needed. No OpenAI or ChatGPT logos appear anywhere in Nibly or its store listing.

## Your developer account

You registered with a personal Google account. That works, but note:

- The listing shows a publisher name and a **contact email** that users can see. Use **hellonibly@gmail.com** (Settings page in the dashboard, then verify it - publishing is blocked until it is verified), not your personal address. It is also the contact in `PRIVACY.md`.
- If you declare yourself a **trader** (EU DSA), your address and phone number are published. As a free, non-commercial hobby project you can usually declare non-trader; if it's for a company, publish as the company.
- If this may become a company product, consider moving it under a **group publisher** (a Google Group your company owns) early, so ownership isn't tied to one person. Transferring items later is possible but goes through support.
- 2-Step Verification is required on the account.

## One-time setup

1. Sign in at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) with the Google account that will own the listing (a company account is better than a personal one).
2. Pay the one-time **$5 registration fee** and verify the contact email.
3. Decide **trader vs non-trader** status (EU Digital Services Act). If you publish as a business, you must provide business address and contact details, which are shown publicly.
4. Privacy policy URL: https://github.com/csavur/nibly/blob/main/PRIVACY.md (public once pushed; its contact line points to GitHub Issues).

## Each release

For an update of the existing item, run `scripts/chrome-web-store-update.sh`: it runs the tests, builds the zip, and walks you through the dashboard, putting each text from this guide on the clipboard. By hand:

1. Bump `version` in `manifest.json` (and `package.json`).
2. `npm test && npm run package`
3. Dashboard → **New item** (first time) or the item → **Package → Upload new package** → upload `dist/nibly-<version>.zip`. The store won't take a new package while a review is pending: wait for it, or cancel it and resubmit.
4. Fill in or review the tabs below (paste the description and permission justifications again whenever they changed), then **Submit for review**. Reviews typically take from a few hours to a few days; the first submission is usually the slowest.

## Store listing tab

**Name:** Nibly - AI Fix & Rewrite
(Checked 2026-11-18: no extension named "Nibly" in the Chrome Web Store. Still search USPTO / EUIPO trademarks and the web before submitting. Do not put "ChatGPT", "OpenAI", "Claude" or "Gemini" in the name or icon.)

**Summary (max 132 chars):**
Fix grammar or rewrite selected text with right-click. Use your ChatGPT plan, an API key (Claude, Gemini...) or a local model.

**Category:** Productivity → Tools (or Workflow & Planning)

**Description:**

```
Write better emails and messages without leaving the page.

Select text anywhere - in Gmail, Outlook, a form, any text box - right-click, and choose:
• Fix and review - corrects mistakes and shows you every change before it goes in
• Rewrite - makes it clearer, more concise and more professional

Press Enter and the result replaces your selection in place, with one-click Undo. Keyboard shortcuts: Alt+Shift+F to fix, Alt+Shift+R to rewrite (Ctrl+Shift+F / Ctrl+Shift+R on Mac).

Or click the Nibly icon in the toolbar, type or paste any text, and copy the fixed or rewritten version.

On sites where right-click doesn't show Nibly (like Outlook on the web), turn on the Nibly button for that site: Fix and Rewrite appear right next to the text you select.

BRING YOUR OWN AI
• Your ChatGPT plan (Go, Plus, Pro, Business) - just sign in, no API key
• API keys: OpenAI, Anthropic Claude, Google Gemini, OpenRouter
• Local and private: Ollama, LM Studio - your text never leaves your computer
• Any OpenAI-compatible server

PRIVATE BY DESIGN
• No account, no tracking, no analytics, no servers of ours
• Your API key or ChatGPT sign-in stays in your browser
• Text is sent only to the provider you choose, only when you click Fix or Rewrite
• Network access is requested only for the provider you configure

CUSTOMIZABLE
• Edit the Fix and Rewrite instructions
• Every fix shown before it goes in; optional review for rewrites
• Pick any model your provider offers

Nibly is free, open source (github.com/csavur/nibly) and has no ads. If it saves you time, you can buy me a coffee: buymeacoffee.com/csavur
```

**Graphics** (generated by `npm run store-images` into `store/images/`, using the real extension UI):
- Icon 128×128: `icons/icon-128.png`
- Screenshots 1280×800, upload in this order: `screenshot-1.png` (right-click menu), `screenshot-2.png` (review with highlighted fixes), `screenshot-3.png` (fixed in place + Undo), `screenshot-4.png` (rewrite), `screenshot-5.png` (settings / bring your own AI).
- Small promo tile 440×280: `promo-small.png`.

**Support email:** hellonibly@gmail.com (also the dashboard's contact email).

**Support / homepage URL:** https://github.com/csavur/nibly (Issues for support).

## Privacy practices tab

**Single purpose:**
Fix or rewrite text the user selects, using an AI provider the user configures.

**Permission justifications:**

| Permission | Justification |
| --- | --- |
| `contextMenus` | Adds "Fix and review" and "Rewrite" entries to the right-click menu shown when text is selected. This is the main way to use the extension; keyboard shortcuts, the toolbar popup and the optional Nibly button are the others. |
| `activeTab` | When the user clicks a Nibly menu entry, presses a Nibly shortcut or opens the toolbar popup, gives temporary access to that tab so the extension can read the selected text and replace it with the result (the popup only reads the tab's address, to offer the Nibly button for that site). No access to any tab without that action. |
| `scripting` | Injects the small script that reads the selection, shows progress, and inserts the result into the tab the user invoked the extension on (together with activeTab). Also registers the Nibly button script on the sites where the user turned the button on. |
| `storage` | Saves the user's settings (provider, model, API key, custom instructions) locally. |
| Optional host permissions (`https://*/*`, `http://*/*`) | Users choose their own AI provider, including self-hosted and local servers (e.g. `http://localhost:11434` for Ollama) whose address cannot be known in advance. Access is requested at runtime only for the single origin the user enters, when they click Connect in the settings page. For "Continue with ChatGPT", access is requested for `auth.openai.com` (sign-in), `api.openai.com` (requests) and `127.0.0.1` (OpenAI's sign-in redirect target, read to complete sign-in). When the user switches on the Nibly button for a site in the toolbar popup, access is requested for that one site, so the button can appear next to text selected there; switching it off gives the access back. Nothing is granted at install. |

**Remote code:** No, I am not using remote code. (All JavaScript is in the package. Network calls only send text to the user's AI API and receive text back.)

**Data usage - check:**
- **Personally identifiable information / Personal communications / Website content:** The selected text may contain these. Check "Personal communications" and "Website content" to be safe.
- **Authentication information:** Yes - the user's API key or ChatGPT sign-in tokens, stored locally.
- **Personally identifiable information:** Yes if ChatGPT sign-in is used - the account email and name are stored locally to show which account is connected.

**Certify:**
- I do not sell or transfer user data to third parties, outside of the approved use cases (sending the selection to the AI provider the user configured is the extension's single purpose and is user-initiated).
- I do not use or transfer user data for purposes unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** the public URL of `PRIVACY.md`.

## Distribution tab

- Visibility: start with **Unlisted** (installable via link, not searchable) to try the store build with a few people, then switch to **Public**.
- Regions: all.

## Common rejection reasons to avoid

- Permission not justified or broader than needed - this build requests no host access at install.
- Missing or vague privacy policy, or data-use disclosures that don't match the policy.
- Description keyword stuffing, or other companies' brand names in the title/icon.
- Code obfuscation - this build is plain, readable JavaScript with no minification, which reviewers can read directly.
