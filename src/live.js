// Firestore backend for the Android app. Bundled by scripts/build-app.mjs into www/js/live.js,
// where it replaces js/demo.js. It fills the same DB cache the screens read (js/core.js) and
// implements the same API the demo does, so the screens don't know which one they're running on.
import { initializeApp } from "firebase/app";
import {
  initializeAuth, indexedDBLocalPersistence, onAuthStateChanged, connectAuthEmulator,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail,
} from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  collection, doc, query, where, orderBy, onSnapshot,
  setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, connectFirestoreEmulator,
} from "firebase/firestore";
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from "@capacitor/core";
import { App } from "@capacitor/app";
import { firebaseConfig } from "./firebase-config.js";

DB.mode = "live";

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager(undefined) }) });

// Development only: www/index.html?emulator talks to the local emulators (firebase.json), never production.
if (new URLSearchParams(location.search).has("emulator")) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

const NOW = serverTimestamp;
const ms = (t) => (t && typeof t.toMillis === "function" ? t.toMillis() : Date.now());
const read = (snap) => snap.data({ serverTimestamps: "estimate" });
const uid = () => auth.currentUser?.uid;
const changed = () => window.dataChanged?.();

let unsubs = [];
let messageUnsub = null;
let watched = null;

function resetDB() {
  Object.assign(DB, { me: null, loaded: false, users: {}, workers: {}, jobs: [], reviews: [], clientReviews: [], threads: {}, messages: {}, saved: [] });
}

function listen(ref, onData) {
  unsubs.push(onSnapshot(ref, (snap) => { onData(snap); changed(); }, (err) => console.warn("listener", err.code, err.message)));
}

// Everything is small enough for a class-sized marketplace to keep in memory and update live.
function subscribe(me) {
  listen(collection(db, "users"), (snap) => {
    DB.users = Object.fromEntries(snap.docs.map((d) => [d.id, { id: d.id, ...read(d) }]));
    DB.loaded = true;
  });
  listen(collection(db, "workers"), (snap) => {
    DB.workers = Object.fromEntries(snap.docs.map((d) => [d.id, { id: d.id, idVerified: false, ...read(d) }]));
  });
  listen(query(collection(db, "jobs"), orderBy("createdAt", "desc")), (snap) => {
    DB.jobs = snap.docs.map((d) => {
      const j = read(d);
      const offers = Object.fromEntries(Object.entries(j.offers || {}).map(([k, o]) => [k, { ...o, at: ms(o.at) }]));
      return { id: d.id, ...j, offers, createdAt: ms(j.createdAt) };
    });
  });
  listen(query(collection(db, "reviews"), orderBy("createdAt", "desc")), (snap) => {
    DB.reviews = snap.docs.map((d) => { const r = read(d); return { id: d.id, ...r, at: ms(r.createdAt) }; });
  });
  listen(query(collection(db, "threads"), where("members", "array-contains", me)), (snap) => {
    const list = snap.docs.map((d) => { const t = read(d); return { id: d.id, ...t, last: t.last && { ...t.last, at: ms(t.last.at) }, updated: ms(t.updatedAt) }; });
    list.sort((a, b) => b.updated - a.updated);
    DB.threads = Object.fromEntries(list.map((t) => [t.id, t]));
    watchMessages();
  });
  listen(doc(db, "saved", me), (snap) => { DB.saved = snap.exists() ? snap.data().ids || [] : []; });
}

// Messages are only loaded for the chat that's open, once the chat exists (members only can read it).
function watchMessages() {
  if (!watched || !DB.threads[watched] || messageUnsub?.id === watched) return;
  messageUnsub?.();
  const id = watched;
  const stop = onSnapshot(query(collection(db, "threads", id, "messages"), orderBy("at")), (snap) => {
    DB.messages[id] = snap.docs.map((d) => { const m = read(d); return { from: m.from, text: m.text, at: ms(m.at) }; });
    changed();
  }, (err) => console.warn("messages", err.code));
  messageUnsub = Object.assign(() => stop(), { id });
}

// Add a message to a chat, creating the chat on the first one. Merging keeps the other unread flag intact.
function addMessage(batch, threadId, text) {
  const [clientId, workerId] = threadId.split("__");
  const other = uid() === clientId ? workerId : clientId;
  batch.set(doc(db, "threads", threadId), {
    clientId, workerId, members: [clientId, workerId],
    last: { text, from: uid(), at: NOW() }, unread: { [other]: true }, updatedAt: NOW(),
  }, { merge: true });
  batch.set(doc(collection(db, "threads", threadId, "messages")), { from: uid(), text, at: NOW() });
}

const jobDoc = (id) => doc(db, "jobs", id);
const newJob = (data, extra) => ({
  title: data.title, category: data.category, details: data.details, area: data.area, budget: data.budget,
  clientId: uid(), offers: {}, createdAt: NOW(), updatedAt: NOW(), ...extra,
});

window.API = {
  start() {
    onAuthStateChanged(auth, (user) => {
      for (const stop of unsubs) stop();
      unsubs = [];
      messageUnsub?.(); messageUnsub = null; watched = null;
      resetDB();
      DB.authReady = true;
      if (user) { DB.me = user.uid; subscribe(user.uid); }
      changed();
    });
  },
  watchThread(id) { watched = id; watchMessages(); },

  async signIn(email, password) { await signInWithEmailAndPassword(auth, email, password); },
  async signUp({ name, email, password, area }) {
    DB.pendingProfile = true;   // show the splash, not the profile form, while the profile is written
    try {
      const { user } = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, "users", user.uid), { name, area, photo: "", since: new Date().getFullYear(), createdAt: NOW() });
    } finally {
      DB.pendingProfile = false;
      changed();
    }
  },
  async signOut() { await signOut(auth); },
  async resetPassword(email) { await sendPasswordResetEmail(auth, email); },

  async saveProfile({ name, area, photo }) {
    const old = DB.users[uid()];
    const next = { name, area, photo: photo ?? old?.photo ?? "" };
    const batch = writeBatch(db);
    if (old) batch.update(doc(db, "users", uid()), next);
    else batch.set(doc(db, "users", uid()), { ...next, since: new Date().getFullYear(), createdAt: NOW() });
    if (DB.workers[uid()]) batch.update(doc(db, "workers", uid()), { name, photo: next.photo, updatedAt: NOW() });
    await batch.commit();
  },
  async saveWorkerProfile(data) {
    const user = DB.users[uid()];
    await setDoc(doc(db, "workers", uid()), {
      category: data.category, rate: data.rate, unit: data.unit, from: data.from, area: data.area, about: data.about,
      available: data.available, credential: data.credential, work: data.work,
      name: user.name, photo: user.photo || "", since: DB.workers[uid()]?.since ?? new Date().getFullYear(), updatedAt: NOW(),
    });
  },
  async setArea(area, { asWorker }) {
    if (asWorker) await updateDoc(doc(db, "workers", uid()), { area, updatedAt: NOW() });
    else await updateDoc(doc(db, "users", uid()), { area });
  },
  async setAvailable(available) { await updateDoc(doc(db, "workers", uid()), { available, updatedAt: NOW() }); },
  async toggleSaved(id) {
    const ids = DB.saved.includes(id) ? DB.saved.filter((s) => s !== id) : [...DB.saved, id];
    await setDoc(doc(db, "saved", uid()), { ids });
  },

  async postJob(data) { await setDoc(doc(collection(db, "jobs")), newJob(data, { status: "Open", hired: null })); },
  async requestWorker(workerId, data, note) {
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "jobs")), newJob(data, { status: "Requested", hired: workerId }));
    addMessage(batch, threadIdFor(uid(), workerId), note);
    await batch.commit();
  },
  async respondRequest(jobId, accept) { await updateDoc(jobDoc(jobId), { status: accept ? "Hired" : "Declined", updatedAt: NOW() }); },
  async deleteJob(jobId) { await deleteDoc(jobDoc(jobId)); },
  async sendOffer(jobId, { price, when, note }) {
    const job = jobById(jobId);
    const batch = writeBatch(db);
    batch.update(jobDoc(jobId), { [`offers.${uid()}`]: { price, when, at: NOW() }, updatedAt: NOW() });
    addMessage(batch, threadIdFor(job.clientId, uid()), note);
    await batch.commit();
  },
  async hire(jobId, workerId) { await updateDoc(jobDoc(jobId), { status: "Hired", hired: workerId, updatedAt: NOW() }); },
  async completeJob(jobId, { stars, text }) {
    const job = jobById(jobId);
    const batch = writeBatch(db);
    batch.update(jobDoc(jobId), { status: "Done", updatedAt: NOW() });
    batch.set(doc(db, "reviews", jobId), { jobId, workerId: job.hired, clientId: uid(), stars, text, createdAt: NOW() });
    await batch.commit();
  },
  async sendMessage(threadId, text) {
    const batch = writeBatch(db);
    addMessage(batch, threadId, text);
    watched = threadId;
    await batch.commit();
  },
  async markRead(threadId) { await updateDoc(doc(db, "threads", threadId), { [`unread.${uid()}`]: false, updatedAt: NOW() }); },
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
