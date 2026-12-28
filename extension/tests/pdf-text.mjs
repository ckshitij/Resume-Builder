/**
 * Exports a PDF from every template in the built extension and checks the text a parser would read.
 * Run with: npm run build && npm run test:pdf
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { chromium } from 'playwright';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const TEMPLATES = ['ats', 'classic', 'modern', 'minimal'];
const SUMMARY = 'Builds reliable payment systems and leads small teams that ship often.';

const section = (type, title) => ({ id: `sec-${type}`, type, title, enabled: true });
const resume = (templateId) => ({
  id: templateId,
  title: `Test ${templateId}`,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  data: {
    personalInfo: {
      fullName: 'Asha Rao', email: 'asha@example.com', phone: '+1 555 010 9999', location: 'Pune, India',
      website: '', linkedIn: 'linkedin.com/in/asha', github: '', summary: SUMMARY,
    },
    sections: [
      section('personal', 'Contact'), section('summary', 'Professional Summary'),
      section('experience', 'Work Experience'), section('education', 'Education'),
      section('skills', 'Skills'), section('projects', 'Projects'),
    ],
    experience: [{
      id: 'e1', company: 'Acme', position: 'Lead Engineer', location: 'Pune', startDate: '2021-03', endDate: '',
      current: true, companyDescription: '', description: 'Ran the API team\nCut hosting costs by 20%',
    }],
    education: [{
      id: 'd1', institution: 'State University', degree: 'BSc', field: 'Physics', location: '',
      startDate: '2014', endDate: '2018', gpa: '',
    }],
    skills: ['Go', 'Apache Kafka', 'Machine Learning'],
    projects: [{ id: 'p1', name: 'Ledger Kit', url: '', description: 'Open source ledger.', technologies: 'React Native, Redis' }],
    certifications: [], languages: [], customSections: [],
    customization: { templateId, primaryColor: '#1a1a1a', fontFamily: 'Arial, Helvetica, sans-serif', fontSize: 11, atsMode: false },
  },
});

async function pdfText(bytes) {
  const pdf = await getDocument({ data: new Uint8Array(bytes) }).promise;
  let text = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const { items } = await (await pdf.getPage(i)).getTextContent();
    text += `${items.map((item) => item.str + (item.hasEOL ? '\n' : '')).join('')}\n`;
  }
  return text;
}

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1440, height: 1000 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
const printer = await chromium.launch();
let failed = false;

try {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const app = await context.newPage();
  app.setDefaultTimeout(10_000);
  await app.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
  // Opening the Saved tab first makes sure the app has created its database.
  await app.getByRole('tab', { name: 'Saved', exact: true }).click();
  await app.getByText('No saved resumes yet').waitFor();
  await app.evaluate((rows) => new Promise((resolve, reject) => {
    const open = indexedDB.open('resume-builder-extension');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('resumes', 'readwrite');
      rows.forEach((row) => tx.objectStore('resumes').put(row));
      tx.oncomplete = () => { open.result.close(); resolve(); };
    };
  }), TEMPLATES.map(resume));
  await app.reload();
  await app.getByRole('tab', { name: 'Saved', exact: true }).click();

  for (const template of TEMPLATES) {
    await app.locator('.resume-item', { hasText: `Test ${template}` }).click();
    await app.locator(`.resume-${template}`).first().waitFor();
    const [preview] = await Promise.all([
      context.waitForEvent('page'),
      app.getByRole('button', { name: 'PDF' }).click(),
    ]);
    await preview.waitForLoadState();
    const html = await preview.content();
    await preview.close();

    const page = await printer.newPage();
    await page.setContent(html);
    const text = (await pdfText(await page.pdf({ preferCSSPageSize: true, printBackground: true })))
      .replace(/\s+/g, ' ');
    if (process.env.PDF_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.PDF_SCREENSHOTS, `${template}.png`) });
    await page.close();

    try {
      for (const expected of ['Asha Rao', 'asha@example.com', '+1 555 010 9999', 'Mar 2021 — Present', 'Ran the API team']) {
        assert.ok(text.includes(expected), `missing "${expected}"`);
      }
      assert.equal(text.split(SUMMARY).length - 1, 1, 'the summary should appear exactly once');
      assert.match(text, /Go ?, Apache Kafka ?, Machine Learning/, 'skills should be separated by commas');
      assert.match(text, /React Native ?, Redis/, 'technologies should be separated by commas');
      assert.match(text, /Lead Engineer · Acme/, 'job title and company should be separated');
      const headings = ['Professional Summary', 'Work Experience', 'Education', 'Projects'];
      const positions = headings.map((heading) => text.toLowerCase().indexOf(heading.toLowerCase()));
      assert.ok(!positions.includes(-1), `unreadable heading: ${headings[positions.indexOf(-1)]}`);
      assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'sections should be in order');
      console.log(`ok   ${template}`);
    } catch (error) {
      failed = true;
      console.error(`FAIL ${template}: ${error.message}\n${text}\n`);
    }
  }
} finally {
  await Promise.all([context.close(), printer.close()]);
}
process.exit(failed ? 1 : 0);
