import { strFromU8, unzip } from 'fflate';
import type { ImportedProfile } from '../ai/types';
import { parseCsv } from './csv';

/** Far above any real profile, and low enough that a hostile ZIP can't exhaust memory. */
const MAX_TABLE_BYTES = 10 * 1024 * 1024;
const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024;

type Row = Record<string, string>;
type Tables = Partial<Record<TableName, Row[]>>;

const TABLES = [
  'profile', 'positions', 'education', 'skills', 'projects',
  'certifications', 'languages', 'emailaddresses', 'phonenumbers',
] as const;
type TableName = (typeof TABLES)[number];

/** "Basic_Export/Email Addresses.csv" → "emailaddresses"; null for files we don't use. */
function tableName(path: string): TableName | null {
  const file = path.split('/').pop()?.toLowerCase() ?? '';
  if (!file.endsWith('.csv')) return null;
  const name = file.slice(0, -4).replace(/[^a-z]/g, '');
  return TABLES.find((table) => table === name) ?? null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** LinkedIn writes "Jan 2021" or "2021"; the editor stores YYYY-MM or YYYY. */
export function toResumeDate(value = ''): string {
  const year = value.match(/\b(?:19|20)\d{2}\b/)?.[0];
  if (!year) return '';
  const word = value.match(/[a-z]{3,}/i)?.[0].slice(0, 3).toLowerCase();
  const month = word ? MONTHS.indexOf(word) + 1 : Number(value.match(/^\d{4}-(\d{2})/)?.[1] ?? 0);
  return month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, '0')}` : year;
}

export function toBullets(value = ''): string {
  return value
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[•●▪◦·–-]|\*(?=\s))\s*/, '').trim())
    .filter(Boolean)
    .join('\n');
}

export function toProficiency(value = ''): string {
  const v = value.toLowerCase();
  if (v.includes('native') || v.includes('bilingual')) return 'Native';
  if (v.includes('full professional')) return 'Fluent';
  if (v.includes('limited')) return 'Intermediate';
  if (v.includes('elementary')) return 'Basic';
  return v ? 'Professional' : '';
}

/** Websites look like "[PORTFOLIO:https://a.dev,OTHER:https://github.com/a]". */
function websites(value = ''): string[] {
  return value.match(/https?:\/\/[^\s,\]]+/g) ?? [];
}

export function profileFromTables(tables: Tables): ImportedProfile {
  const profile = tables.profile?.[0] ?? {};
  const emails = tables.emailaddresses ?? [];
  const links = websites(profile['Websites']);
  const github = links.find((url) => /\/\/(www\.)?github\.com\//i.test(url)) ?? '';

  return {
    personalInfo: {
      fullName: [profile['First Name'], profile['Last Name']].filter(Boolean).join(' '),
      email: (emails.find((e) => e['Primary']?.toLowerCase() === 'yes') ?? emails[0])?.['Email Address'] ?? '',
      phone: tables.phonenumbers?.[0]?.['Number'] ?? '',
      location: profile['Geo Location'] ?? '',
      website: links.find((url) => url !== github) ?? '',
      linkedIn: '',
      github,
      summary: profile['Summary'] || profile['Headline'] || '',
    },
    experience: (tables.positions ?? []).map((row) => ({
      company: row['Company Name'] ?? '',
      position: row['Title'] ?? '',
      location: row['Location'] ?? '',
      startDate: toResumeDate(row['Started On']),
      endDate: toResumeDate(row['Finished On']),
      current: !row['Finished On'],
      companyDescription: '',
      description: toBullets(row['Description']),
    })),
    education: (tables.education ?? []).map((row) => ({
      institution: row['School Name'] ?? '',
      degree: row['Degree Name'] ?? '',
      field: '',
      location: '',
      startDate: toResumeDate(row['Start Date']),
      endDate: toResumeDate(row['End Date']),
      gpa: '',
    })),
    skills: (tables.skills ?? []).map((row) => row['Name'] ?? '').filter(Boolean),
    projects: (tables.projects ?? []).map((row) => ({
      name: row['Title'] ?? '',
      url: row['Url'] ?? '',
      description: toBullets(row['Description']),
      technologies: '',
    })),
    certifications: (tables.certifications ?? []).map((row) => ({
      name: row['Name'] ?? '',
      issuer: row['Authority'] ?? '',
      date: toResumeDate(row['Started On']),
      url: row['Url'] ?? '',
    })),
    languages: (tables.languages ?? []).map((row) => ({
      name: row['Name'] ?? '',
      proficiency: toProficiency(row['Proficiency']),
    })),
  };
}

function unzipTables(bytes: Uint8Array): Promise<Record<string, Uint8Array>> {
  return new Promise((resolve, reject) => {
    // The archive also holds messages and connections; only resume tables are unpacked.
    unzip(bytes, { filter: (file) => tableName(file.name) !== null && file.originalSize <= MAX_TABLE_BYTES }, (error, files) => {
      if (error) reject(new Error('This ZIP file could not be read.'));
      else resolve(files);
    });
  });
}

/** Reads LinkedIn's data export: the ZIP itself, or CSV files taken out of it. */
export async function readDataExport(files: File[]): Promise<ImportedProfile> {
  const tables: Tables = {};
  for (const file of files) {
    if (file.size > MAX_ARCHIVE_BYTES) throw new Error('This file is too large to read.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries = file.name.toLowerCase().endsWith('.zip')
      ? await unzipTables(bytes)
      : { [file.name]: bytes };
    for (const [path, content] of Object.entries(entries)) {
      const name = tableName(path);
      if (name) tables[name] = parseCsv(strFromU8(content));
    }
  }
  if (Object.keys(tables).length === 0) {
    throw new Error('No LinkedIn profile data found. Choose the ZIP from LinkedIn, or its Profile.csv and Positions.csv.');
  }
  return profileFromTables(tables);
}
