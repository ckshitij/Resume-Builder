# Resume Builder — Chrome Extension

Local-first resume editor using the shared React UI from `../shared`.

## Features

- Full editor + live preview in a **full Chrome tab** (click the toolbar icon)
- Auto-save to **IndexedDB** (data stays on your device)
- List, load, and delete saved resumes
- PDF export via browser print (WYSIWYG)
- **AI assistant** (optional): improves the resume and answers questions about it, or builds a resume from a job link or pasted description and refines it in conversation, reviewed change by change
- **Import**: **Continue with LinkedIn** opens LinkedIn beside the app, and dropping the saved PDF anywhere creates the resume, with undo. Takes a LinkedIn profile PDF or data export (ZIP/CSV), parsed locally without AI. With an AI service connected, also other PDFs and pasted text

## Development

```bash
npm install --prefix ../shared   # shared UI dependencies
npm install
npm run dev
```

1. Open Chrome → **Extensions** → enable **Developer mode**
2. Click **Load unpacked**
3. Select the `dist/` folder (created after first build)

While developing, `npm run dev` watches and rebuilds. Click **Reload** on the extension card after changes.

## Testing

```bash
npx playwright install chromium   # first time only
npm run build
npm run test:pdf
npm run test:linkedin
```

`test:pdf` exports a PDF from every template and checks the text an ATS parser would read from it: contact details, headings, section order, and separated skills.

`test:linkedin` checks the LinkedIn PDF reader against the spacing, wrapping and page breaks of a real LinkedIn PDF, with invented content. It needs no browser.

## Production / Chrome Web Store

### 1. Build store package

```bash
npm run package:store
```

This runs a production build and creates:

```
release/resume-builder-extension.zip
```

Upload that zip to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

### 2. Privacy policy

Required for store submission. Host `../docs/privacy-policy.html` (e.g. via GitHub Pages):

```
https://ckshitij.github.io/Resume-Builder/docs/privacy-policy.html
```

### 3. Listing copy & checklist

See **[CHROME_WEB_STORE.md](./CHROME_WEB_STORE.md)** for store description, permission justifications, screenshot tips, and pre-submit checklist.

## Usage

1. Click the **Resume Builder** icon in the toolbar — opens a full tab
2. Edit your resume — changes auto-save locally every 2 seconds
3. Set the **Resume name** in the header or on the **Saved** tab
4. Open the **Saved** tab to switch or delete resumes
5. On the **AI** tab, click **Turn on free AI** and sign in to OpenRouter. Or open **Use your own AI key instead** and choose Claude, OpenAI, Google Gemini, OpenRouter or another OpenAI-compatible service and enter your own API key. A local Ollama server uses `http://localhost:11434/v1`
6. In a section, type rough notes (optional) and click **Improve with AI** for versions to choose from
7. On the **Import** tab, click **Continue with LinkedIn**, or drop your LinkedIn ZIP or PDF anywhere on the page. It always creates a new resume
8. Click **PDF** — allow pop-ups if prompted, then choose **Save as PDF** in the print dialog

## Architecture

| Piece | Location |
|---|---|
| Shared UI | `../shared/src` (imported via `@shared` alias) |
| Local storage | `src/storage/indexedDbRepository.ts` |
| PDF export | `exportPdfViaPrint` — opens print HTML in new tab |
| AI services, prompts, schemas | `../shared/src/ai` |
| LinkedIn PDF and export parsers | `../shared/src/linkedin` |
| Draft comparison | `../shared/src/assistant` |
| LinkedIn window | `src/linkedInWindow.ts` (opens it only; the page is never read) |
| Job link reading | `src/jobPage.ts`, text extraction in `../shared/src/job` |
| Interface theme | `../shared/src/theme.css` (kept out of `App.css`, which is copied into exported PDFs) |
| App icon | `icons/icon.svg`; the PNG sizes are rendered from it, with a simpler drawing at 16px |
| Free AI sign-in | `src/freeSignIn.ts`, with model choice in `../shared/src/ai/freeAI.ts` |
| API key storage | `src/storage/aiConnectionStore.ts` |
| Service worker | `src/background.ts` — opens side panel on icon click |

## Security

- API keys live in `chrome.storage.session` (memory only). If the user chooses to remember one, `chrome.storage.local` holds it encrypted with AES-256-GCM, using a key derived from their passphrase (PBKDF2-SHA256, 600,000 iterations)
- The free AI signs in with OAuth and PKCE, so there is no shared key or server. Its key asks for a $1 limit and a 90-day expiry, and only free models are requested. It is saved with AES-256-GCM under a non-extractable key in IndexedDB (`src/storage/deviceKey.ts`). This stops the key being read from a copied settings file, but not by someone who controls the Chrome profile
- Keys go only to the chosen service, in a header. AI requests refuse redirects and send no cookies or referrer
- The content security policy allows only bundled scripts, no frames, and connections only over HTTPS or to this computer
- AI output is treated as untrusted: it is checked against a schema, shown as plain text, and applied only after review
- The extension has no content scripts, no access to browsing history, and no access to websites at install. Reading a job link asks for that one site, fetches the page once without cookies, and gives the access up. Pages are parsed without running their scripts. LinkedIn pages are never read

See [../docs/chrome-extension-plan.md](../docs/chrome-extension-plan.md) for the full roadmap.
