import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

// The Admin SDK, initialized once per instance on first use (not at import time, so tests and the build
// never need credentials).

function app() {
  // By name: checking a caller's sign-in opens firebase-functions' own app first, and that one isn't ours.
  return getApps().find(({ name }) => name === '[DEFAULT]') ?? initializeApp();
}

export function adminAuth(): Auth {
  return getAuth(app());
}

export function adminDb(): Firestore {
  return getFirestore(app());
}

/** The project's files: listing, chat and feedback photos. */
export function adminBucket() {
  return getStorage(app()).bucket();
}
