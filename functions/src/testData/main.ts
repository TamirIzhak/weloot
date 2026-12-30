import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

import { addTestData, clearTestData } from './testData';

// The `test-data` and `clear-test-data` jobs (.github/workflows/dev-jobs.yml). The project is fixed on purpose: test
// data must never reach staging or production. Output is public: counts and error codes only.
const JOBS = { 'test-data': addTestData, 'clear-test-data': clearTestData };

const job = JOBS[process.argv[2] as keyof typeof JOBS];
if (!job) {
  console.error('Unknown job');
  process.exit(2);
}
job(getFirestore(initializeApp({ projectId: 'development-1c64a' }))).then(
  (counts) => console.log(counts),
  (error: unknown) => {
    const code = (error as { code?: unknown }).code;
    console.error('Failed:', code ?? (error instanceof Error ? error.message : 'unknown error'));
    process.exitCode = 1;
  },
);
