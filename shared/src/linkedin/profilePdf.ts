import type { ImportedProfile } from '../ai/types';
import { toBullets, toProficiency, toResumeDate } from './dataExport';

/** One visual line of text on the page. */
export interface PdfLine {
  text: string;
  size: number;
  left: number;
  right: number;
  /** Distance from the top of the document, counting earlier pages. */
  top: number;
  page: number;
}

interface TextItem {
  text: string;
  size: number;
  left: number;
  right: number;
  top: number;
  page: number;
}

const MAIN_HEADINGS = ['Summary', 'Experience', 'Education'];
const SIDEBAR_HEADINGS = [
  'Contact', 'Top Skills', 'Languages', 'Certifications', 'Honors-Awards', 'Publications', 'Patents',
];
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const DATE = `(?:${MONTH} )?\\d{4}`;
const DATE_RANGE = new RegExp(`^(${DATE})(?:\\s*[-–]\\s*(${DATE}|Present))?(?:\\s*\\(.*\\))?$`);
/** Where the sidebar's text column ends on LinkedIn's page. */
const SIDEBAR_RIGHT = 157;
const DURATION = /^(?:\d+ years?)?\s*(?:\d+ months?)?$/;
const BULLET = /^\s*[•●▪◦·*–-]\s+/;

async function readTextItems(bytes: Uint8Array): Promise<TextItem[]> {
  // The legacy build includes polyfills for older Chrome versions.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const loading = pdfjs.getDocument({ data: bytes });
  try {
    const pdf = await loading.promise;
    const items: TextItem[] = [];
    let offset = 0;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { height } = page.getViewport({ scale: 1 });
      for (const item of (await page.getTextContent()).items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [, , c, d, x, y] = item.transform as number[];
        items.push({
          text: item.str.replace(/\u00a0/g, ' '),
          size: Math.hypot(c, d),
          left: x,
          right: x + item.width,
          top: offset + height - y,
          page: number,
        });
      }
      offset += height;
    }
    return items;
  } finally {
    await loading.destroy();
  }
}

/** The PDF's text in its own reading order, for any layout. */
export async function readPdfText(file: File): Promise<string> {
  let text = '';
  let previous: TextItem | undefined;
  for (const item of await readTextItems(new Uint8Array(await file.arrayBuffer()))) {
    if (previous) text += Math.abs(previous.top - item.top) < 2 ? ' ' : '\n';
    text += item.text;
    previous = item;
  }
  return text;
}

function toLines(items: TextItem[]): PdfLine[] {
  const lines: PdfLine[] = [];
  for (const item of [...items].sort((a, b) => a.top - b.top || a.left - b.left)) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.top - item.top) < 2) {
      const gap = item.left - line.right > item.size * 0.15;
      line.text += (gap && !line.text.endsWith(' ') ? ' ' : '') + item.text;
      line.right = Math.max(line.right, item.right);
      line.size = Math.max(line.size, item.size);
    } else {
      lines.push({ ...item });
    }
  }
  return lines
    .map((line) => ({ ...line, text: line.text.replace(/\s+/g, ' ').trim() }))
    .filter((line) => !/^Page \d+ of \d+$/.test(line.text));
}

/** Groups lines under the headings; anything before the first heading is under "". */
function bySection(lines: PdfLine[], headings: string[]): Record<string, PdfLine[]> {
  const sections: Record<string, PdfLine[]> = { '': [] };
  const headingSize = Math.max(0, ...lines.filter((l) => headings.includes(l.text)).map((l) => l.size));
  let current = '';
  for (const line of lines) {
    if (headings.includes(line.text) && line.size > headingSize - 0.5) {
      current = line.text;
      sections[current] ??= [];
    } else sections[current].push(line);
  }
  return sections;
}

/** Whether a line follows directly on from the one before, without a blank line between them. */
function isAdjacent(previous: PdfLine, line: PdfLine, maxGap: number): boolean {
  return previous.page !== line.page || line.top - previous.top < line.size * maxGap;
}

function append(text: string, next: string): string {
  return /\w-$/.test(text) ? text + next : `${text} ${next}`;
}

/** Rejoins lines that were only broken to fit the column, keeping bullets and paragraphs apart. */
function toParagraphs(lines: PdfLine[], columnRight: number): string[] {
  const result: string[] = [];
  lines.forEach((line, i) => {
    const previous = lines[i - 1];
    if (!previous || BULLET.test(line.text) || !isAdjacent(previous, line, 2.4)) {
      result.push(line.text);
      return;
    }
    const last = result.length - 1;
    const charWidth = (line.right - line.left) / Math.max(1, line.text.length);
    const firstWord = line.text.split(' ')[0].length + 1;
    const wasFull = previous.right + firstWord * charWidth > columnRight;
    const isLong = previous.right > previous.left + (columnRight - previous.left) * 0.75;
    const endsSentence = /[.!?:;]$/.test(previous.text);
    const startsNew = /^\p{Lu}/u.test(line.text);
    // People often paste text that already has line breaks, so a short line can still be mid-sentence.
    const continues = wasFull || !startsNew || (!endsSentence && (isLong || BULLET.test(result[last])));
    if (continues) result[last] = append(result[last], line.text);
    else result.push(line.text);
  });
  return result;
}

/** Sidebar entries are set further apart than the lines within one. */
function toEntries(lines: PdfLine[]): string[] {
  const result: string[] = [];
  lines.forEach((line, i) => {
    const previous = lines[i - 1];
    if (previous && previous.page === line.page && isAdjacent(previous, line, 1.5)) {
      result[result.length - 1] = append(result[result.length - 1], line.text);
    } else result.push(line.text);
  });
  return result;
}

/** A location sits right under the dates; a description starts further down. */
function isLocationLine(line: PdfLine, date: PdfLine): boolean {
  if (BULLET.test(line.text)) return false;
  if (line.page === date.page) return line.top - date.top < line.size * 1.6;
  // At the top of a new page only the wording can tell them apart.
  return line.text.length <= 70 && !/[.:;!?]$/.test(line.text)
    && (/^[^,]+(?:, [^,]+){1,2}$/.test(line.text) || /\b(?:Area|Region)$/.test(line.text) || /^Remote$/i.test(line.text));
}

function parseExperience(lines: PdfLine[], columnRight: number): ImportedProfile['experience'] {
  interface Block { company: string; position: string; range: RegExpMatchArray; start: number; body: number }
  const blocks: Block[] = [];

  lines.forEach((line, i) => {
    const range = line.text.match(DATE_RANGE);
    const above = lines[i - 1];
    // A role's date sits under its title, which is set larger than the date.
    if (!range || !above || above.size <= line.size + 0.2) return;

    const floor = blocks.length ? blocks[blocks.length - 1].body : 0;
    let start = i - 1;
    while (start > floor && Math.abs(lines[start - 1].size - above.size) < 0.2) start--;
    let title = lines.slice(start, i);

    let cursor = start;
    if (cursor > floor && DURATION.test(lines[cursor - 1].text)) cursor--;
    const companyEnd = cursor;
    while (cursor > floor && lines[cursor - 1].size > above.size + 0.2) cursor--;
    let company = lines.slice(cursor, companyEnd);
    if (company.length) start = cursor;
    else if (title.length > 1) {
      // Company and title are set at the same size.
      company = title.slice(0, 1);
      title = title.slice(1);
    }

    blocks.push({
      company: company.map((l) => l.text).join(' ') || blocks[blocks.length - 1]?.company || '',
      position: title.map((l) => l.text).join(' '),
      range, start, body: i + 1,
    });
  });

  return blocks.map((block, i) => {
    let body = lines.slice(block.body, blocks[i + 1]?.start ?? lines.length);
    const isLocation = body.length > 0 && isLocationLine(body[0], lines[block.body - 1]);
    const location = isLocation ? body[0].text : '';
    if (isLocation) body = body.slice(1);

    const paragraphs = toParagraphs(body, columnRight);
    // One plain line above a bullet list introduces the company or the role.
    const hasIntro = paragraphs.length > 1 && !BULLET.test(paragraphs[0]) && BULLET.test(paragraphs[1]);
    const intro = hasIntro && paragraphs[0].length <= 250 ? paragraphs.shift() ?? '' : '';
    return {
      company: block.company,
      position: block.position,
      location,
      startDate: toResumeDate(block.range[1]),
      endDate: block.range[2] === 'Present' ? '' : toResumeDate(block.range[2]),
      current: block.range[2] === 'Present',
      companyDescription: intro,
      description: toBullets(paragraphs.join('\n')),
    };
  });
}

function parseEducation(lines: PdfLine[]): ImportedProfile['education'] {
  const schoolSize = Math.max(0, ...lines.map((l) => l.size));
  const entries: { school: string; detail: string }[] = [];
  for (const line of lines) {
    const last = entries[entries.length - 1];
    if (line.size > schoolSize - 0.2) {
      if (last && !last.detail) last.school += ` ${line.text}`;
      else entries.push({ school: line.text, detail: '' });
    } else if (last) last.detail += `${last.detail ? ' ' : ''}${line.text}`;
  }
  return entries.map(({ school, detail }) => {
    const years = detail.match(new RegExp(`\\(?(${DATE})(?:\\s*[-–]\\s*(${DATE}))?\\)?\\s*$`));
    const study = (years ? detail.slice(0, years.index) : detail).replace(/[\s·]+$/, '');
    const comma = study.indexOf(', ');
    return {
      institution: school,
      degree: comma < 0 ? study : study.slice(0, comma),
      field: comma < 0 ? '' : study.slice(comma + 2),
      location: '',
      startDate: years?.[2] ? toResumeDate(years[1]) : '',
      endDate: toResumeDate(years?.[2] ?? years?.[1]),
      gpa: '',
    };
  });
}

function parseContact(lines: PdfLine[]) {
  // An email address too long for the column carries on at the start of the next line.
  const at = lines.findIndex((l) => /^[^\s@]+@[^\s@]+$/.test(l.text));
  const rest = lines[at + 1];
  const wraps = at >= 0 && rest && rest.page === lines[at].page && isAdjacent(lines[at], rest, 1.5)
    && /^[\w.-]+$/.test(rest.text) && lines[at].right + (rest.right - rest.left) > SIDEBAR_RIGHT;
  const email = at < 0 ? '' : lines[at].text + (wraps ? rest.text : '');
  // Long addresses wrap mid-word, so links are matched with the line breaks removed.
  const joined = lines.map((l) => l.text).join('');
  const github = joined.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+/i)?.[0] ?? '';
  const site = lines.map((l) => l.text.match(/^(\S+\.\S+) \((?:Personal|Portfolio|Blog|Other|Company)\)$/)?.[1])
    .find((url) => url && !/github\.com/i.test(url));
  return {
    linkedIn: joined.match(/linkedin\.com\/in\/[^\s(]+/i)?.[0] ?? '',
    email: /\.[^.]{2,}$/.test(email) ? email : '',
    phone: joined.match(/(\+?[\d(][\d\s().-]{6,}\d)\s*\((?:Mobile|Home|Work)\)/)?.[1] ?? '',
    website: site ?? '',
    github,
  };
}

/** Returns null when the lines do not follow LinkedIn's English profile layout. */
export function parseProfileItems(items: TextItem[]): ImportedProfile | null {
  if (!items.some((item) => /linkedin/i.test(item.text))) return null;
  const nameSize = Math.max(...items.map((i) => i.size));
  const nameItem = items.find((i) => i.size === nameSize);
  if (!nameItem) return null;

  const isMain = (item: TextItem) => item.left > nameItem.left - 5;
  const mainLines = toLines(items.filter(isMain));
  const sideLines = toLines(items.filter((i) => !isMain(i)));
  const main = bySection(mainLines, MAIN_HEADINGS);
  const side = bySection(sideLines, SIDEBAR_HEADINGS);
  const contact = parseContact(side['Contact'] ?? []);
  if (!contact.linkedIn || (!main['Experience'] && !main['Education'])) return null;

  const right = Math.max(...mainLines.map((l) => l.right));
  const experience = parseExperience(main['Experience'] ?? [], right);
  // Finding the heading but no roles means the layout has changed.
  if (main['Experience']?.length && experience.length === 0) return null;

  const intro = main[''];
  const name = intro.filter((l) => l.size > nameSize - 0.5).map((l) => l.text).join(' ');
  const underName = intro.filter((l) => l.size <= nameSize - 0.5);

  return {
    personalInfo: {
      ...contact,
      fullName: name,
      location: underName.length > 1 ? underName[underName.length - 1].text : '',
      summary: toParagraphs(main['Summary'] ?? [], right).join('\n')
        || underName.slice(0, -1).map((l) => l.text).join(' '),
    },
    experience,
    education: parseEducation(main['Education'] ?? []),
    skills: toEntries(side['Top Skills'] ?? []),
    projects: [],
    certifications: toEntries(side['Certifications'] ?? []).map((name) => ({ name, issuer: '', date: '', url: '' })),
    languages: toEntries(side['Languages'] ?? []).map((text) => {
      const [, language, level] = text.match(/^(.*?)(?:\s*\((.*)\))?$/) ?? [];
      const name = language ?? text;
      return { name: name.charAt(0).toUpperCase() + name.slice(1), proficiency: toProficiency(level) };
    }),
  };
}

export interface LocalPdf {
  /** Null when the file isn't a LinkedIn profile we can read. */
  profile: ImportedProfile | null;
  /** True when every page is only an image, as when a PDF is printed to PDF again. */
  imageOnly: boolean;
}

/** Reads a LinkedIn "Save to PDF" file on this device. */
export async function readProfilePdf(file: File): Promise<LocalPdf> {
  let items: TextItem[];
  try {
    items = await readTextItems(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return { profile: null, imageOnly: false };
  }
  return { profile: items.length ? parseProfileItems(items) : null, imageOnly: items.length === 0 };
}
