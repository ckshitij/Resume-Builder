# Chrome Web Store Listing

Copy the sections below into the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) when submitting **Resume Builder**.

---

## Package

Build the upload zip:

```bash
cd extension
npm run package:store
```

Upload: `extension/release/resume-builder-extension.zip`

---

## Store listing

### Name

```
Resume Builder
```

### Summary (short description, max 132 characters)

```
Build ATS-friendly resumes with live preview. Saved locally on your device — no account required.
```

### Description

```
Resume Builder helps you create professional, ATS-friendly resumes directly in Chrome.

FEATURES
• Live preview — see your resume update as you type
• Section manager — add, remove, and reorder Experience, Education, Skills, Projects, and more
• Four templates — ATS Optimized, Classic, Modern, Minimal
• Fonts & colors — customize appearance with ATS-safe options
• ATS score — real-time compatibility checks with actionable tips
• PDF export — download a print-ready PDF that matches your preview
• Auto-save — your work is saved locally every few seconds
• Multiple resumes — create, switch, and delete saved resumes
• LinkedIn import — log in to LinkedIn beside the app, save your profile as a PDF and drop it in. Data exports work too. Everything is read on your device with no AI needed
• AI suggestions (optional) — turn rough notes into a polished summary, role or project, and choose the version you like
• AI assistant (optional) — share a job link or paste the description, and AI builds your resume for it. Refine it in conversation and review every change before applying it. Start free with an OpenRouter account (no key or card, daily limit), or use your own Claude, OpenAI, Google Gemini or OpenRouter key, billed by that service

PRIVACY FIRST
• No account or sign-up required for the resume builder. The optional free AI uses a free OpenRouter account
• Resume data is stored locally in your browser (IndexedDB)
• Your content is never uploaded to our servers
• If you turn on AI features, the content you submit goes directly from your browser to the AI service you choose. Free models may keep it or use it for training
• Your API key is kept in memory, or encrypted with your passphrase if you choose to save it. The free AI's key is saved encrypted on your device
• We do not sell user data

HOW TO USE
1. Click the extension icon to open the side panel
2. Fill in your details and customize your design
3. Export PDF — allow pop-ups if prompted, then choose "Save as PDF" in the print dialog

Open source: https://github.com/ckshitij/Resume-Builder
```

### Category

**Productivity**

### Language

**English**

---

## Privacy practices

### Privacy policy URL

Host `docs/privacy-policy.html` via GitHub Pages, then use:

```
https://ckshitij.github.io/Resume-Builder/docs/privacy-policy.html
```

To enable GitHub Pages: repo **Settings → Pages → Source: Deploy from branch → main → /docs** (or root with path).

Until Pages is live, you can also host the file on any public HTTPS URL.

### Single purpose

```
Help users create, edit, and export professional resumes in the browser.
```

### Permission justifications

| Permission | Justification |
|---|---|
| `storage` | Save resume data, and the user's own AI service key if they add one (in memory, or encrypted), locally in the browser. |
| `identity` | Open OpenRouter's sign-in page (`launchWebAuthFlow`, OAuth with PKCE) when the user turns on the free AI. The user's Google account and Chrome profile are not read. |
| Optional access to `https://*/*` | Never requested at install. When the user enters a job link, Chrome asks for access to that one site. The extension reads the page once, without cookies, to get the job description, then gives the access up. Job postings can be on any company's site, so the sites cannot be listed in advance. |
| `sidePanel` | Display the resume editor and live preview in Chrome's side panel. |

### Data usage certification

- Does **not** sell user data
- Does **not** use data for unrelated purposes
- Does **not** use data for creditworthiness or lending

### Data disclosure

Optional AI features send resume content to the AI service the user chooses, at their request. In the dashboard's data usage form, declare **Personally identifiable information** and **Authentication information** (the user's API key, or the key OpenRouter issues when they sign in).

### Remote code

**No** — all code is bundled in the extension package.

---

## Graphic assets

| Asset | File |
|---|---|
| Store icon (128×128) | `extension/icons/icon128.png` |
| Screenshots | Capture from side panel after loading unpacked extension |

**Screenshot tips (1280×800 or 640×400):**
1. Editor with sections sidebar + live preview
2. Design panel with template/font options
3. ATS score panel
4. Saved resumes list
5. PDF print preview (optional)

---

## Distribution

- **Visibility:** Public (or Unlisted for beta testing)
- **Regions:** All regions (or your preference)
- **Pricing:** Free

---

## Pre-submit checklist

- [ ] `npm run package:store` succeeds
- [ ] Privacy policy URL is live (HTTPS)
- [ ] Icons are final (not placeholder)
- [ ] 1–5 screenshots uploaded
- [ ] Version bumped in `extension/manifest.json` for updates
- [ ] Tested on fresh Chrome profile (install unpacked from `dist/`)

---

## After approval

Share link format:

```
https://chrome.google.com/webstore/detail/<extension-id>
```

The extension ID is shown in the developer dashboard after first upload.
