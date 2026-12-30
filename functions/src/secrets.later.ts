import { defineSecret, defineString } from 'firebase-functions/params';

// Credentials for integrations that aren't built yet. Don't import this file: once a declaration is in the deployed
// bundle, every deploy fails until its value exists. Move it to ./secrets.ts in the PR that starts using it.

// UPC/EAN barcode lookup provider (#14, OPEN-6)
export const UPC_LOOKUP_API_KEY = defineSecret('UPC_LOOKUP_API_KEY');

// Phase 2 (not used in the MVP, PRD Appendix A): Tranzila payments (#28, OPEN-2)
export const TRANZILA_TERMINAL = defineSecret('TRANZILA_TERMINAL');
export const TRANZILA_API_KEY = defineSecret('TRANZILA_API_KEY');
export const TRANZILA_NOTIFY_SECRET = defineSecret('TRANZILA_NOTIFY_SECRET');

// Phase 2: DONE smart lockers (#31, OPEN-7). The base URL is not a credential, so it is a plain parameter
// (set per project in functions/.env.<projectId>), e.g. https://l2l-api-test.cleanbox.co.il/ for dev.
export const DONE_BASE_URL = defineString('DONE_BASE_URL');
export const DONE_USERNAME = defineSecret('DONE_USERNAME');
export const DONE_PASSWORD = defineSecret('DONE_PASSWORD');
export const DONE_WEBHOOK_SECRET = defineSecret('DONE_WEBHOOK_SECRET');
