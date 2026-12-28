import type { LinkedInWindow } from '@shared/ResumeBuilderApp';

const PROFILE_URL = 'https://www.linkedin.com/in/me/';
let windowId: number | undefined;

/** An ordinary LinkedIn window beside the app. The extension cannot see or change what is in it. */
export const linkedInWindow: LinkedInWindow = {
  async show() {
    if (windowId !== undefined) {
      try {
        await chrome.windows.update(windowId, { focused: true });
        return;
      } catch {
        windowId = undefined; // The user closed it.
      }
    }
    const app = await chrome.windows.getCurrent();
    const width = Math.max(480, Math.round((app.width ?? 1200) / 2));
    const popup = { url: PROFILE_URL, type: 'popup' as const, width };
    const beside = { height: app.height, top: app.top, left: (app.left ?? 0) + (app.width ?? 1200) - width };
    // Chrome refuses a position that is mostly off screen, so then it chooses one itself.
    const created = await chrome.windows.create({ ...popup, ...beside })
      .catch(() => chrome.windows.create(popup));
    windowId = created?.id;
  },
  async close() {
    if (windowId === undefined) return;
    const id = windowId;
    windowId = undefined;
    await chrome.windows.remove(id).catch(() => undefined);
  },
};
