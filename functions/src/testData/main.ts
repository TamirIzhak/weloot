import { initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

import { checkMatches, repairMatches, timeMatches } from '../matching/checkMatches';
import { oneChat } from './oneChat';
import { addTestData, clearTestData, isTestPerson } from './testData';

// The `test-data`, `clear-test-data`, `one-chat` and `check-matches` jobs (.github/workflows/dev-jobs.yml). The project is fixed on purpose: test
// data must never reach staging or production. Output is public: counts and error codes only.
const JOBS = {
  'test-data': addTestData,
  'clear-test-data': clearTestData,
  'one-chat': oneChat,
  'check-matches': async (db: Firestore) => {
    const { counts, wrong } = await checkMatches(db);
    const repaired = await repairMatches(db, wrong);
    const stillWrong = repaired > 0 ? (await checkMatches(db)).wrong.length : 0;
    return { ...counts, repaired, stillWrong, ...(await timeMatches(db, isTestPerson, 6)) };
  },
};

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
