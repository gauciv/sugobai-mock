// Firestore backend for the Android app. Bundled by scripts/build-app.mjs into www/js/live.js,
// where it replaces js/demo.js. It fills the same DB cache the screens read (js/core.js) and
// implements the same API the demo does, so the screens don't know which one they're running on.
// Data model and who may write what: firestore.rules. Times are client milliseconds.
import { initializeApp, deleteApp } from "firebase/app";
import {
  initializeAuth, indexedDBLocalPersistence, inMemoryPersistence, onAuthStateChanged, connectAuthEmulator,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, deleteUser,
} from "firebase/auth";
import {
  initializeFirestore, getFirestore, persistentLocalCache, persistentSingleTabManager,
  collection, doc, query, orderBy, onSnapshot, setDoc, updateDoc, writeBatch, connectFirestoreEmulator,
} from "firebase/firestore";
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from "@capacitor/core";
import { App } from "@capacitor/app";
import { firebaseConfig } from "./firebase-config.js";
import { SAMPLE_PASSWORD, sampleEmail } from "./sample-accounts.js";

DB.mode = "live";
const EMULATOR = new URLSearchParams(location.search).has("emulator");

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager(undefined) }) });

// Development only: www/index.html?emulator talks to the local emulators (firebase.json), never production.
if (EMULATOR) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

const read = (snap) => snap.data();
const changed = () => window.dataChanged?.();
const year = () => new Date().getFullYear();

let unsubs = [];
const secretUnsubs = new Map();

function resetDB() {
  for (const stop of secretUnsubs.values()) stop();
  secretUnsubs.clear();
  history = {};
  Object.assign(DB, { me: null, loaded: false, users: {}, workers: {}, jobs: [], secrets: {}, reviews: [], clientReviews: [], wallet: { balance: 0, entries: [] }, saved: [] });
}

function listen(ref, onData) {
  unsubs.push(onSnapshot(ref, (snap) => { onData(snap); changed(); }, (err) => console.warn("listener", err.code, err.message)));
}

// The address and gate code of jobs you're part of: readable only by the customer and the hired pro.
function watchSecrets(me) {
  const wanted = new Set(DB.jobs.filter((j) => j.clientId === me || j.hired === me).map((j) => j.id));
  for (const [id, stop] of secretUnsubs) if (!wanted.has(id)) { stop(); secretUnsubs.delete(id); delete DB.secrets[id]; }
  for (const id of wanted) {
    if (secretUnsubs.has(id)) continue;
    const stop = onSnapshot(doc(db, "jobs", id, "private", "details"), (snap) => {
      if (snap.exists()) DB.secrets[id] = snap.data();
      changed();
    }, (err) => console.warn("details", id, err.code));
    secretUnsubs.set(id, stop);
  }
}

// Sample accounts carry ratings and counts from before the sample starts (history/{uid}).
let history = {};
const withHistory = (id, data) => ({ id, ...data, ...history[id] });

// Everything is small enough for a class-sized marketplace to keep in memory and update live.
function subscribe(me) {
  let users = [], workers = [];
  const merge = () => {
    DB.users = Object.fromEntries(users.map((d) => [d.id, withHistory(d.id, read(d))]));
    DB.workers = Object.fromEntries(workers.map((d) => [d.id, withHistory(d.id, { idVerified: false, ...read(d), sample: DB.users[d.id]?.sample })]));
  };
  listen(collection(db, "history"), (snap) => {
    history = Object.fromEntries(snap.docs.map((d) => [d.id, read(d)]));
    merge();
  });
  listen(collection(db, "users"), (snap) => {
    users = snap.docs;
    merge();
    DB.loaded = true;
  });
  listen(collection(db, "workers"), (snap) => {
    workers = snap.docs;
    merge();
  });
  listen(query(collection(db, "jobs"), orderBy("createdAt", "desc")), (snap) => {
    DB.jobs = snap.docs.map((d) => ({ id: d.id, ...read(d) }));
    watchSecrets(me);
  });
  listen(collection(db, "reviews"), (snap) => {
    DB.reviews = snap.docs.map((d) => ({ id: d.id, ...read(d) })).sort((a, b) => b.at - a.at);
  });
  listen(collection(db, "clientReviews"), (snap) => {
    DB.clientReviews = snap.docs.map((d) => ({ id: d.id, ...read(d) })).sort((a, b) => b.at - a.at);
  });
  listen(doc(db, "saved", me), (snap) => { DB.saved = snap.exists() ? snap.data().ids || [] : []; });
  listen(doc(db, "wallets", me), (snap) => {
    const w = snap.exists() ? snap.data() : { balance: 0, entries: [] };
    DB.wallet = { balance: w.balance, entries: [...w.entries].sort((a, b) => b.at - a.at) };
  });
}

const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const MAX_ENTRIES = 200;

// Every write the app makes, as the account `uid()` on database `db`. The signed-in person uses it,
// and so do sample people (js/simulate.js), each on their own in-memory sign-in.
function dataApi(db, uid) {
  const jobDoc = (id) => doc(db, "jobs", id);
  const secretDoc = (id) => doc(db, "jobs", id, "private", "details");
  const job = (id) => jobById(id);
  const self = () => uid() === DB.me;

  // Credits are simulated: the wallet is the pro's own record, and no payment moves.
  function walletEntry(batch, kind, credits, price, label, jobId = null) {
    const entry = { id: `${Date.now()}-${kind}`, kind, credits, price, label, jobId, at: Date.now() };
    batch.set(doc(db, "wallets", uid()), { balance: DB.wallet.balance + credits, entries: [entry, ...DB.wallet.entries].slice(0, MAX_ENTRIES) });
  }

  return {
    async saveProfile({ name, area, photo }) {
      const old = DB.users[uid()];
      const next = { name, area, photo: photo ?? old?.photo ?? "" };
      const batch = writeBatch(db);
      if (old) batch.update(doc(db, "users", uid()), next);
      else batch.set(doc(db, "users", uid()), { ...next, since: year(), createdAt: Date.now(), idVerified: false, verification: null });
      if (DB.workers[uid()]) batch.update(doc(db, "workers", uid()), { name, photo: next.photo, updatedAt: Date.now() });
      await batch.commit();
    },
    async verifyCustomer({ idType }) {
      await updateDoc(doc(db, "users", uid()), { idVerified: true, verification: { idType, at: Date.now() } });
    },
    async submitApplication(data) {
      const user = DB.users[uid()];
      await setDoc(doc(db, "workers", uid()), {
        ...data, name: user.name, photo: user.photo || "", idVerified: false, status: "review",
        verification: { ...data.verification, submittedAt: Date.now() }, since: year(), spotlightUntil: null, updatedAt: Date.now(),
      });
    },
    // Simulated approval: the verification call happens in the app, so the app records its result.
    async approveWorker() {
      const w = DB.workers[uid()];
      const batch = writeBatch(db);
      batch.update(doc(db, "workers", uid()), { idVerified: true, status: "approved", verification: { ...w.verification, approvedAt: Date.now() }, updatedAt: Date.now() });
      if (self()) walletEntry(batch, "welcome", WELCOME_CREDITS, 0, "Welcome credits");
      await batch.commit();
    },
    async saveWorkerProfile(patch) {
      await updateDoc(doc(db, "workers", uid()), { ...patch, updatedAt: Date.now() });
    },
    async setArea(area, { asWorker }) {
      if (asWorker) {
        const w = DB.workers[uid()];
        await updateDoc(doc(db, "workers", uid()), { area, travel: (w.travel || []).filter((a) => a !== area), updatedAt: Date.now() });
      } else await updateDoc(doc(db, "users", uid()), { area });
    },
    async setAvailable(available) { await updateDoc(doc(db, "workers", uid()), { available, updatedAt: Date.now() }); },
    async toggleSaved(id) {
      const ids = DB.saved.includes(id) ? DB.saved.filter((s) => s !== id) : [...DB.saved, id];
      await setDoc(doc(db, "saved", uid()), { ids });
    },

    async postJob(data, { address }, id = `job-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`) {
      const batch = writeBatch(db);
      batch.set(jobDoc(id), {
        title: data.title, category: data.category, details: data.details, area: data.area, budget: data.budget,
        day: data.day, window: data.window, invited: data.invited || null, clientId: uid(),
        status: "Open", hired: null, stage: null, offers: {}, change: null, payment: null, times: {}, createdAt: data.createdAt ?? Date.now(),
      });
      batch.set(secretDoc(id), { address, gate: null });
      await batch.commit();
      return id;
    },
    async cancelJob(id) { await updateDoc(jobDoc(id), { status: "Cancelled", "times.cancelled": Date.now() }); },
    async declineInvite(id) { await updateDoc(jobDoc(id), { status: "Declined", "times.declined": Date.now() }); },
    async sendQuote(id, quote) {
      const j = job(id);
      if (!j || j.status !== "Open" || j.offers?.[uid()] || isFull(j)) fail("quote-closed");
      const credits = quoteCost(j);
      if (self() && DB.wallet.balance < credits) fail("no-credits");
      const batch = writeBatch(db);
      batch.update(jobDoc(id), { [`offers.${uid()}`]: { items: quote.items, total: quote.total, when: quote.when, credits, at: quote.at ?? Date.now() } });
      if (self()) walletEntry(batch, "quote", -credits, 0, `Quote: ${j.title}`, id);
      await batch.commit();
    },
    async hire(id, workerId, at = Date.now()) {
      const batch = writeBatch(db);
      batch.update(jobDoc(id), { status: "Hired", hired: workerId, "times.hired": at });
      batch.update(secretDoc(id), { gate: newGateCode() });
      await batch.commit();
    },
    async setStage(id, stage, at = Date.now()) { await updateDoc(jobDoc(id), { stage, [`times.${stage}`]: at }); },
    async proposeChange(id, change) { await updateDoc(jobDoc(id), { change: { items: change.items, total: change.total, reason: change.reason, status: "pending", at: change.at ?? Date.now() } }); },
    async answerChange(id, approve) { await updateDoc(jobDoc(id), { "change.status": approve ? "approved" : "declined" }); },
    async completeJob(id, { method, matched, stars, text, at = Date.now() }) {
      const j = job(id);
      const batch = writeBatch(db);
      batch.update(jobDoc(id), { status: "Done", payment: { method, matched, total: agreedPrice(j) }, "times.done": at });
      batch.set(doc(db, "reviews", id), { jobId: id, workerId: j.hired, clientId: uid(), stars, text, at });
      await batch.commit();
    },
    async reviewClient(id, { stars, text, at = Date.now() }) {
      const j = job(id);
      await setDoc(doc(db, "clientReviews", id), { jobId: id, clientId: j.clientId, workerId: uid(), stars, text, at });
    },
    async report(jobId, { reason, details }) {
      await setDoc(doc(collection(db, "reports")), { jobId, reporterId: uid(), reason, details, at: Date.now() });
    },
    async buyCredits({ credits, price }) {
      const batch = writeBatch(db);
      walletEntry(batch, "buy", credits, price, `Bought ${credits} credits`);
      await batch.commit();
    },
    async buySpotlight() {
      const w = DB.workers[uid()];
      const until = Math.max(Date.now(), w.spotlightUntil || 0) + SPOTLIGHT.days * DAY;
      const batch = writeBatch(db);
      batch.update(doc(db, "workers", uid()), { spotlightUntil: until, updatedAt: Date.now() });
      walletEntry(batch, "spotlight", 0, SPOTLIGHT.price, `Barangay Spotlight, ${w.area}`);
      await batch.commit();
    },
    async claimRefund(jobId) {
      const j = job(jobId);
      if (!refundDue(j) || DB.wallet.entries.some((e) => e.kind === "refund" && e.jobId === jobId)) return;
      const batch = writeBatch(db);
      walletEntry(batch, "refund", j.offers[uid()].credits, 0, `Refund: ${j.title}`, jobId);
      await batch.commit();
    },
  };
}

window.API = {
  ...dataApi(db, () => auth.currentUser?.uid),
  start() {
    onAuthStateChanged(auth, (user) => {
      for (const stop of unsubs) stop();
      unsubs = [];
      resetDB();
      DB.authReady = true;
      if (user) { DB.me = user.uid; subscribe(user.uid); }
      changed();
    });
  },
  async signIn(email, password) { await signInWithEmailAndPassword(auth, email, password); },
  async signUp({ name, email, password, area }) {
    DB.pendingProfile = true;   // show the splash, not the profile form, while the profile is written
    try {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, "users", user.uid), { name, area, photo: "", since: year(), createdAt: Date.now(), idVerified: false, verification: null });
    } finally {
      DB.pendingProfile = false;
      changed();
    }
  },
  async signOut() { await signOut(auth); },
  async resetPassword(email) { await sendPasswordResetEmail(auth, email); },
  // Removes what's yours (profile, pro profile, saved list, credits), cancels your open jobs, then the sign-in.
  async deleteAccount() {
    const me = auth.currentUser.uid;
    const batch = writeBatch(db);
    for (const j of DB.jobs.filter((x) => x.clientId === me && x.status === "Open")) batch.update(doc(db, "jobs", j.id), { status: "Cancelled", "times.cancelled": Date.now() });
    batch.delete(doc(db, "users", me));
    if (DB.workers[me]) batch.delete(doc(db, "workers", me));
    batch.delete(doc(db, "saved", me));
    batch.delete(doc(db, "wallets", me));
    await batch.commit();
    try { await deleteUser(auth.currentUser); }
    catch (err) {
      if (err.code === "auth/requires-recent-login") err.userMessage = "Your profile was removed. Sign in again to finish deleting your sign-in.";
      throw err;
    }
  },
};

/* ---------- Sample people (js/simulate.js) ---------- */
// Each sample account signs in once, on its own in-memory Firebase instance, and acts through dataApi.
const sampleApis = new Map();
const sampleKey = (id) => DB.users[id]?.sample || DB.workers[id]?.sample;
window.SIM_ADAPTER = {
  isSample: (id) => id !== DB.me && !!sampleKey(id),
  as(id) {
    if (!sampleApis.has(id)) {
      sampleApis.set(id, (async () => {
        const other = initializeApp(firebaseConfig, `sample-${id}`);
        const otherAuth = initializeAuth(other, { persistence: inMemoryPersistence });
        const otherDb = getFirestore(other);
        if (EMULATOR) {
          connectAuthEmulator(otherAuth, "http://127.0.0.1:9099", { disableWarnings: true });
          connectFirestoreEmulator(otherDb, "127.0.0.1", 8080);
        }
        try {
          await signInWithEmailAndPassword(otherAuth, sampleEmail(sampleKey(id)), SAMPLE_PASSWORD);
        } catch (err) {
          sampleApis.delete(id);
          await deleteApp(other);
          throw err;
        }
        return dataApi(otherDb, () => otherAuth.currentUser?.uid);
      })());
    }
    return sampleApis.get(id);
  },
};

/* ---------- Native shell ---------- */
if (Capacitor.isNativePlatform()) {
  // Hardware back: let the app go back a screen; leave the app only from a top-level screen.
  App.addListener("backButton", () => { if (!window.handleBack?.()) App.exitApp(); });
  // Gesture bar icons: light on the ink tab bar, dark on paper and white screens.
  let last;
  window.onScreen = (view, hasTabbar) => {
    const style = hasTabbar ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
    if (style === last) return;
    last = style;
    SystemBars.setStyle({ style, bar: SystemBarType.NavigationBar }).catch(() => {});
  };
}
