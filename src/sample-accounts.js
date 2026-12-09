// Sample people on the live app are ordinary accounts, made by scripts/seed.mjs from js/sample.js.
// The app signs in as them (in a second, in-memory Firebase instance) to answer what a real user does:
// see js/simulate.js. The emails use a reserved test domain and receive no mail.
// The password is shared and ships in the app, so these accounts hold nothing private.
export const SAMPLE_DOMAIN = "sugobai.example";
export const SAMPLE_PASSWORD = "sugobai-sample-2026";
export const sampleEmail = (key) => `${key}@${SAMPLE_DOMAIN}`;
