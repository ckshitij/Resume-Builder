import { extractJobText, isLinkedIn, type JobPageReader } from '@shared/job/jobPage';

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 20_000;

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let html = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return html + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('This page is too large to read. Paste the job description instead.');
    }
    html += decoder.decode(value, { stream: true });
  }
}

/**
 * Reads one job page. Chrome asks the user to allow that one site, and the access is given up straight after.
 * Must be called directly from a click, or Chrome refuses to show the prompt.
 */
export const readJobPage: JobPageReader = async (url, signal) => {
  if (isLinkedIn(url)) {
    throw new Error("LinkedIn doesn't allow other apps to read its pages. Paste the job description, or use the link on the company's own site.");
  }
  const access = { origins: [`https://${url.hostname}/*`] };
  if (!await chrome.permissions.request(access)) {
    throw new Error(`To read the link, allow access to ${url.hostname}. You can also paste the job description.`);
  }
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.any([signal, timeout]),
    });
    if (response.status === 404 || response.status === 410) {
      throw new Error('This job page was not found. The posting may have closed.');
    }
    if (!response.ok) {
      throw new Error(`${url.hostname} didn't allow the page to be read. Paste the job description instead.`);
    }
    if (!/html/i.test(response.headers.get('content-type') ?? '')) {
      throw new Error('This link is not a web page. Paste the job description instead.');
    }
    return extractJobText(await readLimited(response));
  } catch (e) {
    if (timeout.aborted) throw new Error(`${url.hostname} took too long to answer. Paste the job description instead.`);
    if (e instanceof TypeError) {
      throw new Error("The page could not be read. If the link redirects, open it and copy the final address, or paste the job description.");
    }
    throw e;
  } finally {
    await chrome.permissions.remove(access).catch(() => undefined);
  }
};
