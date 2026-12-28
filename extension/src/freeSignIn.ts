import { signInToFreeAI } from '@shared/ai/freeAI';

/** Chrome shows the sign-in page and hands back only the address it finishes on. */
export const freeSignIn = () => signInToFreeAI(chrome.identity.getRedirectURL('openrouter'), async (url) => {
  try {
    return await chrome.identity.launchWebAuthFlow({ url, interactive: true });
  } catch (e) {
    const closed = /did not approve|cancel|closed/i.test(e instanceof Error ? e.message : '');
    throw new Error(closed
      ? 'Sign-in was closed before it finished.'
      // Chrome reports this for any page that fails on the way, not only the first.
      : 'A sign-in page failed to load. Try again, or sign in at openrouter.ai in a normal tab first and then turn on free AI here.');
  }
});
