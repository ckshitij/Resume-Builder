/**
 * Checks the LinkedIn PDF reader against the layout of a real "Save to PDF" file, with invented content.
 * Positions and sizes are in points, as LinkedIn's generator writes them.
 * Run with: npm run test:linkedin
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { outputFiles } = await build({
  entryPoints: [path.join(root, 'shared/src/linkedin/profilePdf.ts')],
  bundle: true, write: false, format: 'esm', platform: 'node', external: ['pdfjs-dist/*'], logLevel: 'error',
});
const { parseProfileItems } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);

const SIDE = 21;
const MAIN = 223;
const PAGE_HEIGHT = 792;
/** [size, left, right, top on the page, text] */
const page = (number, rows) => rows.map(([size, left, right, top, text]) => (
  { size, left, right, top: top + (number - 1) * PAGE_HEIGHT, page: number, text }
));

const items = [
  ...page(1, [
    [13, SIDE, 66, 54, 'Contact'],
    [10.5, SIDE, 79, 73, '5550109999'], [10.5, 82, 117, 73, '(Home)'],
    [10.5, SIDE, 151, 86, 'asha.rao.engineer@example.co'], [10.5, SIDE, 30, 99, 'm'],
    [11, SIDE, 157, 123, 'www.linkedin.com/in/asharao'], [11, SIDE, 70, 137, '(LinkedIn)'],
    [13, SIDE, 77, 173, 'Top Skills'],
    [10.5, SIDE, 102, 192, 'Distributed Systems'], [10.5, SIDE, 82, 210, 'Go'],
    [13, SIDE, 85, 262, 'Languages'],
    [10.5, SIDE, 43, 281, 'hindi'], [10.5, 46, 138, 281, '(Native or Bilingual)'], [10.5, SIDE, 54, 299, 'english'],
    [13, SIDE, 96, 334, 'Certifications'],
    [10.5, SIDE, 153, 353, 'Git Techniques'],
    [10.5, SIDE, 131, 371, 'Parallel and Concurrent'], [10.5, SIDE, 159, 383, 'Programming Part 1'],
    [10.5, SIDE, 119, 401, 'Learning Kubernetes'],
    [26, MAIN, 431, 65, 'Asha Rao'],
    [12, MAIN, 581, 86, 'Go | Storage | Ad Tech'], [12, MAIN, 352, 102, 'Berlin Metropolitan Area'],
    [15.75, MAIN, 290, 139, 'Summary'],
    [12, MAIN, 586, 165, 'I lead backend work on real-time analytics and campaign'],
    [12, MAIN, 554, 183, 'systems, achieving significant gains'],
    [12, MAIN, 542, 201, 'in performance and reliability.'],
    [15.75, MAIN, 302, 417, 'Experience'],
    [12, MAIN, 297, 447, 'North Finance'], [11.5, MAIN, 318, 463, 'Software Engineer'],
    [10.5, MAIN, 315, 478, 'May 2026 - Present'], [10.5, 318, 368, 478, '(8 months)'],
    [10.5, MAIN, 299, 492, 'Berlin, Germany'],
    [12, MAIN, 263, 605, 'Lemon'], [10.5, MAIN, 257, 622, '2 years'],
    [11.5, MAIN, 344, 643, 'Staff Engineer'],
    [10.5, MAIN, 364, 658, 'January 2026 - February 2026'], [10.5, 367, 417, 658, '(2 months)'],
    [11.5, MAIN, 458, 691, 'Senior Engineer'],
    [10.5, MAIN, 351, 706, 'March 2024 - January 2026'], [10.5, 354, 442, 706, '(1 year 11 months)'],
    [10.5, MAIN, 376, 721, 'Pune District, Maharashtra, India'],
    [10.5, MAIN, 569, 742, 'Ad company providing a platform for new media'],
    [9, 383, 404, 778, 'Page'], [9, 407, 412, 778, '1'], [9, 414, 422, 778, 'of'], [9, 424, 429, 778, '2'],
  ]),
  ...page(2, [
    [10.5, MAIN, 549, 54, '- Built a retargeting platform tracking 20K+'],
    [10.5, MAIN, 362, 72, 'conversions across marketing'], [10.5, MAIN, 260, 90, 'funnels.'],
    [10.5, MAIN, 549, 108, '- Improved dashboards by introducing server-'],
    [10.5, MAIN, 560, 126, 'side filters and by adding indexes to the busiest tables'],
    [10.5, MAIN, 382, 144, 'in the database.'],
    [10.5, MAIN, 533, 180, '- Delivered solutions meeting or exceeding'], [10.5, MAIN, 347, 198, 'expectations.'],
    [12, MAIN, 360, 345, 'Vault LLC'], [10.5, MAIN, 304, 361, '3 years 6 months'],
    [11.5, MAIN, 371, 383, 'Associate Engineer'],
    [10.5, MAIN, 341, 397, 'July 2018 - October 2020'], [10.5, MAIN, 248, 412, 'Pune'],
    [12, MAIN, 378, 454, 'Coast Services'], [11.5, MAIN, 324, 470, 'Intern'],
    [10.5, MAIN, 340, 484, 'June 2017 - August 2017'], [10.5, MAIN, 357, 499, 'Mumbai Metropolitan Region'],
    [10.5, MAIN, 410, 520, 'Embedded systems'],
    [15.75, MAIN, 293, 580, 'Education'],
    [12, MAIN, 440, 605, 'Institute of Technology, Pune'],
    [10.5, MAIN, 423, 623, "Bachelor's degree, Information Technology"], [10.5, 426, 495, 623, '· (2014 - 2018)'],
  ]),
];

const profile = parseProfileItems(items);
assert(profile, 'the layout was not recognised');
const { personalInfo, experience, education, skills, certifications, languages } = profile;

assert.deepEqual(personalInfo, {
  fullName: 'Asha Rao', email: 'asha.rao.engineer@example.com', phone: '5550109999',
  linkedIn: 'linkedin.com/in/asharao', website: '', github: '', location: 'Berlin Metropolitan Area',
  summary: 'I lead backend work on real-time analytics and campaign systems, achieving significant gains in performance and reliability.',
});
assert.deepEqual(
  experience.map((e) => [e.company, e.position, e.location, e.startDate, e.endDate, e.current]),
  [
    ['North Finance', 'Software Engineer', 'Berlin, Germany', '2026-05', '', true],
    ['Lemon', 'Staff Engineer', '', '2026-01', '2026-02', false],
    ['Lemon', 'Senior Engineer', 'Pune District, Maharashtra, India', '2024-03', '2026-01', false],
    ['Vault LLC', 'Associate Engineer', 'Pune', '2018-07', '2020-10', false],
    ['Coast Services', 'Intern', 'Mumbai Metropolitan Region', '2017-06', '2017-08', false],
  ],
);
assert.equal(experience[2].companyDescription, 'Ad company providing a platform for new media');
assert.deepEqual(experience[2].description.split('\n'), [
  'Built a retargeting platform tracking 20K+ conversions across marketing funnels.',
  'Improved dashboards by introducing server-side filters and by adding indexes to the busiest tables in the database.',
  'Delivered solutions meeting or exceeding expectations.',
]);
assert.equal(experience[4].description, 'Embedded systems');
assert.deepEqual(education.map((e) => [e.institution, e.degree, e.field, e.startDate, e.endDate]),
  [['Institute of Technology, Pune', "Bachelor's degree", 'Information Technology', '2014', '2018']]);
assert.deepEqual(skills, ['Distributed Systems', 'Go']);
assert.deepEqual(certifications.map((c) => c.name), ['Git Techniques', 'Parallel and Concurrent Programming Part 1', 'Learning Kubernetes']);
assert.deepEqual(languages, [{ name: 'Hindi', proficiency: 'Native' }, { name: 'English', proficiency: '' }]);
console.log('ok   LinkedIn PDF');
