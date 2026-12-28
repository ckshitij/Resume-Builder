/** Reads the text of a job posting for a link. Provided by the host app, which controls site access. */
export type JobPageReader = (url: URL, signal: AbortSignal) => Promise<string>;

const MAX_LENGTH = 20_000;
const MIN_LENGTH = 200;
const BLOCKS = 'p,div,section,article,ul,ol,li,h1,h2,h3,h4,h5,h6,tr,table,dl,dt,dd,blockquote,header';
const NOISE = 'script,style,noscript,template,svg,iframe,nav,footer,form,button,select,dialog,[hidden],[aria-hidden="true"]';

/** Returns the link when the whole input is one web address, otherwise null. */
export function parseJobLink(input: string): URL | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const hasScheme = /^https?:\/\//i.test(text);
  if (!hasScheme && !/^[\w-]+(\.[\w-]+)+(\/|$)/.test(text)) return null;
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    url.protocol = 'https:';
    url.username = '';
    url.password = '';
    return url;
  } catch {
    return null;
  }
}

export function isLinkedIn(url: URL): boolean {
  return /(^|\.)(linkedin\.com|lnkd\.in)$/i.test(url.hostname);
}

function textOf(root: Element): string {
  root.querySelectorAll(NOISE).forEach((el) => el.remove());
  root.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  root.querySelectorAll('li').forEach((el) => el.prepend('• '));
  root.querySelectorAll(BLOCKS).forEach((el) => { el.prepend('\n'); el.append('\n'); });
  return (root.textContent ?? '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/•\s+/g, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/(\n• [^\n]*)\n+(?=• )/g, '$1\n')
    .trim();
}

/** DOMParser documents are inert: scripts never run and nothing is loaded. */
function htmlToText(html: string): string {
  const text = textOf(new DOMParser().parseFromString(html, 'text/html').body);
  // Some job boards escape their description twice.
  return /<(p|li|br|div|ul)\b[^>]*>/i.test(text)
    ? textOf(new DOMParser().parseFromString(text, 'text/html').body)
    : text;
}

type Json = Record<string, unknown>;

function findPosting(node: unknown, depth = 0): Json | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  if (!Array.isArray(node)) {
    const type = (node as Json)['@type'];
    if ([type].flat().includes('JobPosting')) return node as Json;
  }
  for (const child of Object.values(node)) {
    const found = findPosting(child, depth + 1);
    if (found) return found;
  }
  return null;
}

const asText = (value: unknown) => (typeof value === 'string' ? htmlToText(value) : '');

/** Most job boards describe the posting in schema.org data, which is cleaner than the page itself. */
function fromStructuredData(doc: Document): string {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let posting: Json | null = null;
    try {
      posting = findPosting(JSON.parse(script.textContent ?? ''));
    } catch {
      continue;
    }
    const description = asText(posting?.description);
    if (!posting || !description) continue;
    const company = asText((posting.hiringOrganization as Json | undefined)?.name);
    const heading = [asText(posting.title), company].filter(Boolean).join(' at ');
    const extras = ['responsibilities', 'qualifications', 'skills']
      .map((key) => asText(posting[key]))
      .filter((text) => text && !description.includes(text));
    return [heading, description, ...extras].filter(Boolean).join('\n\n');
  }
  return '';
}

export function extractJobText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  let text = fromStructuredData(doc);
  if (text.length < MIN_LENGTH) {
    const title = doc.title.trim();
    const body = textOf(doc.querySelector('main, [role="main"]') ?? doc.body);
    text = body.includes(title) ? body : `${title}\n\n${body}`;
    if (body.length < MIN_LENGTH) text = '';
  }
  if (!text) {
    throw new Error("This page doesn't include a readable job description. Copy the description from the page and paste it here.");
  }
  return text.slice(0, MAX_LENGTH);
}
