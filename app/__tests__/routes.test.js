/* global __dirname, it, expect */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const APP = join(__dirname, '../src/app');

/** Pages without the header on purpose: the tabs, a link that only leads on, and the developers' own. */
const WITHOUT = /^(\(tabs\)|l|dev)\//;

// A page left out gets no header or back button, and sits under the phone's status bar (#264).
it('lists every page in the root layout', () => {
  const layout = readFileSync(join(APP, '_layout.tsx'), 'utf8');
  const pages = readdirSync(APP, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.tsx') && !file.endsWith('_layout.tsx'))
    .map((file) => file.replace(/\.tsx$/, ''))
    .filter((page) => !WITHOUT.test(page));
  expect(pages.length).toBeGreaterThan(20);
  expect(pages.filter((page) => !layout.includes(`name="${page}"`))).toEqual([]);
});
