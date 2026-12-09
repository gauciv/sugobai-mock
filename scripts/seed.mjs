// Seeds the live app with the sample people and jobs from js/sample.js, so the Android app isn't empty.
// Each sample person is a real account (src/sample-accounts.js), and every record is written as its
// owner through the normal security rules: jobs are replayed step by step (post, quote, hire, visit,
// pay, review), exactly as the app would make them.
//
//   node scripts/seed.mjs              seeds production (sugobai-app)
//   node scripts/seed.mjs --emulator   seeds the local emulators (firebase emulators:start)
//
// Safe to run again: accounts are reused, and records that already exist are skipped.
import { createRequire } from "node:module";
import { initializeApp } from "firebase/app";
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { firebaseConfig } from "../src/firebase-config.js";
import { SAMPLE_PASSWORD, sampleEmail } from "../src/sample-accounts.js";

const require = createRequire(import.meta.url);
const { sampleData } = require("../js/sample.js");
const EMULATOR = process.argv.includes("--emulator");
const data = sampleData(Date.now());

/* ---------- Accounts ---------- */
const sessions = {};
async function session(key) {
  if (sessions[key]) return sessions[key];
  const app = initializeApp(firebaseConfig, key);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  const db = getFirestore(app);
  if (EMULATOR) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  let cred;
  try { cred = await signInWithEmailAndPassword(auth, sampleEmail(key), SAMPLE_PASSWORD); }
  catch (err) {
    if (!["auth/invalid-credential", "auth/user-not-found"].includes(err.code)) throw err;
    cred = await createUserWithEmailAndPassword(auth, sampleEmail(key), SAMPLE_PASSWORD);
  }
  return (sessions[key] = { uid: cred.user.uid, db });
}

const keys = [...new Set([...data.people.map((p) => p.id), ...data.workers.map((w) => w.id)])];
for (const key of keys) await session(key);
const uid = (key) => (key ? sessions[key].uid : key);
const dbOf = (key) => sessions[key].db;
console.log(`${keys.length} sample accounts ready`);

const exists = async (key, path) => (await getDoc(doc(dbOf(key), path))).exists();
let written = 0, skipped = 0;
async function once(key, path, write) {
  if (await exists(key, path)) { skipped++; return false; }
  await write();
  written++;
  return true;
}

/* ---------- Profiles ---------- */
const peopleByKey = Object.fromEntries(data.people.map((p) => [p.id, p]));
const workersByKey = Object.fromEntries(data.workers.map((w) => [w.id, w]));
for (const key of keys) {
  const p = peopleByKey[key];
  const w = workersByKey[key];
  const base = p || { name: w.name, area: w.area, photo: w.photo, since: w.since };
  const verification = { idType: (p || w).verification.idType, at: (p || w).verification.at };
  await once(key, `users/${uid(key)}`, () => setDoc(doc(dbOf(key), "users", uid(key)), {
    name: base.name, area: base.area, photo: base.photo, since: base.since, createdAt: verification.at - 3600000,
    idVerified: true, verification, sample: key,
  }));
  // Ratings and counts from before the sample starts.
  const history = { ...(p && { rating: p.rating, hires: p.hires }), ...(w && { rating: w.rating, reviewCount: w.reviewCount, jobsDone: w.jobsDone }) };
  await once(key, `history/${uid(key)}`, () => setDoc(doc(dbOf(key), "history", uid(key)), history));
}
for (const w of data.workers) {
  await once(w.id, `workers/${uid(w.id)}`, async () => {
    const ref = doc(dbOf(w.id), "workers", uid(w.id));
    const submittedAt = w.verification.at - 2 * 3600000;
    await setDoc(ref, {
      name: w.name, photo: w.photo, category: w.category, services: w.services, area: w.area, travel: w.travel,
      days: w.days, hours: w.hours, rate: w.rate, unit: w.unit, from: w.from, available: w.available,
      credential: w.credential, work: w.work, idVerified: false, status: "review",
      verification: { idType: w.verification.idType, callSlot: "Now, next free reviewer", submittedAt },
      since: w.since, spotlightUntil: null, updatedAt: submittedAt,
    });
    // Approved after the (sample) verification call; Spotlight bought for those who have it.
    await updateDoc(ref, {
      idVerified: true, status: "approved", "verification.approvedAt": w.verification.at,
      spotlightUntil: w.spotlightUntil, updatedAt: w.verification.at,
    });
  });
}
console.log("profiles done");

/* ---------- Jobs, replayed in order ---------- */
const between = (a, b, f) => Math.round(a + (b - a) * f);
for (const j of data.jobs) {
  const client = j.clientId;
  const cdb = dbOf(client);
  const ref = (db) => doc(db, "jobs", j.id);
  const secret = data.secrets[j.id] || { address: `House ${(j.id.length * 7) % 90 + 3}, ${j.area}` };
  const posted = await once(client, `jobs/${j.id}`, async () => {
    const batch = writeBatch(cdb);
    batch.set(ref(cdb), {
      title: j.title, category: j.category, details: j.details, area: j.area, budget: j.budget, day: j.day, window: j.window,
      clientId: uid(client), invited: uid(j.invited), status: "Open", hired: null, stage: null, offers: {}, change: null, payment: null, times: {}, createdAt: j.createdAt,
    });
    batch.set(doc(cdb, "jobs", j.id, "private", "details"), { address: secret.address, gate: null });
    await batch.commit();
  });
  if (!posted) continue;

  // Quotes, oldest first.
  for (const [pro, q] of Object.entries(j.offers).sort((a, b) => a[1].at - b[1].at)) {
    await updateDoc(ref(dbOf(pro)), { [`offers.${uid(pro)}`]: { items: q.items, total: q.total, when: q.when, credits: q.credits, at: q.at } });
  }
  if (!j.hired) continue;

  const pro = j.hired;
  const pdb = dbOf(pro);
  const t = j.times;
  const hiredAt = t.hired;
  const finishedAt = t.finished ?? t.done ?? Date.now();
  {
    const batch = writeBatch(cdb);
    batch.update(ref(cdb), { status: "Hired", hired: uid(pro), "times.hired": hiredAt });
    batch.update(doc(cdb, "jobs", j.id, "private", "details"), { gate: secret.gate || String(1000 + ((hiredAt / 1000) % 9000 | 0)) });
    await batch.commit();
  }
  const order = ["on-the-way", "arrived", "working", "finished"];
  const until = j.stage ? order.indexOf(j.stage) : -1;
  for (let i = 0; i <= until; i++) {
    const stage = order[i];
    const at = t[stage] ?? between(hiredAt, finishedAt, (i + 1) / 5);
    if (stage === "finished" && j.change) {
      await updateDoc(ref(pdb), { change: { items: j.change.items, total: j.change.total, reason: j.change.reason, status: "pending", at: j.change.at } });
      await updateDoc(ref(cdb), { "change.status": j.change.status });
    }
    await updateDoc(ref(stage === "working" ? cdb : pdb), { stage, [`times.${stage}`]: at });
  }
  if (j.status !== "Done") continue;

  const review = data.reviews.find((r) => r.jobId === j.id);
  {
    const batch = writeBatch(cdb);
    batch.update(ref(cdb), { status: "Done", payment: j.payment, "times.done": t.done });
    batch.set(doc(cdb, "reviews", j.id), { jobId: j.id, workerId: uid(pro), clientId: uid(client), stars: review.stars, text: review.text, at: review.at });
    await batch.commit();
  }
  const back = data.clientReviews.find((r) => r.jobId === j.id);
  if (back) await setDoc(doc(pdb, "clientReviews", j.id), { jobId: j.id, clientId: uid(client), workerId: uid(pro), stars: back.stars, text: back.text, at: back.at });
}
console.log("jobs done");

/* ---------- Credits ---------- */
for (const [key, entries] of Object.entries(data.wallet)) {
  await once(key, `wallets/${uid(key)}`, () => setDoc(doc(dbOf(key), "wallets", uid(key)), {
    balance: entries.reduce((total, e) => total + e.credits, 0),
    entries: [...entries].sort((a, b) => b.at - a.at),
  }));
}

console.log(`Seeded ${EMULATOR ? "the emulators" : firebaseConfig.projectId}: ${written} records written, ${skipped} already there.`);
process.exit(0);
