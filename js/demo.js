// In-memory backend for the web demo (sugobai-app.web.app). The Android app build leaves this file out
// and runs on Firestore (src/live.js) with the same API. Sample content comes from js/sample.js.

const DEMO_SECRETS = {};
(function loadDemo() {
  const data = sampleData();
  DB.mode = "demo";
  DB.me = "jun";
  DB.authReady = true;
  DB.loaded = true;
  for (const p of data.people) DB.users[p.id] = p;
  for (const w of data.workers) DB.workers[w.id] = w;
  // Jun is one person with two modes: he hires pros for his home in Tejero and takes electrical jobs.
  const jun = DB.workers.jun;
  DB.users.jun = { id: "jun", name: jun.name, area: "Tejero", photo: jun.photo, since: jun.since, idVerified: true, verification: jun.verification };
  DB.jobs = data.jobs.sort((a, b) => b.createdAt - a.createdAt);
  DB.reviews = data.reviews;
  DB.clientReviews = data.clientReviews;
  // Addresses are private: the demo account sees those of jobs it's part of, and others once hired.
  for (const j of DB.jobs) DEMO_SECRETS[j.id] = data.secrets[j.id] || { address: `House ${(j.id.length * 7) % 90 + 3}, ${j.area}`, gate: null };
  DB.secrets = Object.fromEntries(Object.entries(DEMO_SECRETS).filter(([id]) => jobById(id).clientId === "jun" || jobById(id).hired === "jun"));
  DB.wallet = { balance: data.wallet.jun.reduce((t, e) => t + e.credits, 0), entries: data.wallet.jun.slice().reverse() };
  DB.saved = ["rico", "tomas"];
})();

// Same calls as the Firestore backend, applied in memory, made as `who` (the demo account, or a sample person).
function demoApi(who) {
  const uid = () => who();
  const job = (id) => jobById(id);
  const fail = (code) => { throw Object.assign(new Error(code), { code }); };
  const entry = (kind, credits, price, label, jobId = null) => {
    if (uid() !== DB.me) return;   // sample pros' credits aren't tracked
    DB.wallet.balance += credits;
    DB.wallet.entries.unshift({ id: `e${Date.now()}${Math.random()}`, kind, credits, price, label, jobId, at: Date.now() });
  };
  return {
    start() {},
    async signOut() {},
    async toggleSaved(id) { DB.saved = DB.saved.includes(id) ? DB.saved.filter((s) => s !== id) : [...DB.saved, id]; },
    async setArea(area, { asWorker }) { if (asWorker) myWorker().area = area; else me().area = area; },
    async setAvailable(available) { myWorker().available = available; },
    async saveProfile({ name, area, photo }) {
      Object.assign(me(), { name, area, ...(photo !== undefined && { photo }) });
      if (myWorker()) Object.assign(myWorker(), { name, ...(photo !== undefined && { photo }) });
    },
    async verifyCustomer({ idType }) { Object.assign(me(), { idVerified: true, verification: { idType, at: Date.now() } }); },
    // Jun is already a pro, so the demo runs the application as a preview beside his real profile.
    async submitApplication(data) {
      const app = { ...data, id: DB.me, name: me().name, photo: me().photo, idVerified: false, status: "review", since: new Date().getFullYear(),
        spotlightUntil: null, verification: { ...data.verification, submittedAt: Date.now() } };
      if (myWorker()) DB.preview = app;
      else DB.workers[DB.me] = app;
    },
    async approveWorker() {
      if (DB.preview) {
        DB.approvedPreview = DB.preview;
        DB.preview = null;
        return;
      }
      Object.assign(myWorker(), { idVerified: true, status: "approved" });
      entry("welcome", WELCOME_CREDITS, 0, "Welcome credits");
    },
    async saveWorkerProfile(patch) { Object.assign(myWorker(), patch); },

    async postJob(data, { address }) {
      const id = `job-${Date.now()}`;
      DB.jobs.unshift({ id, ...data, clientId: uid(), status: "Open", hired: null, stage: null, offers: {}, change: null, payment: null, times: {}, createdAt: Date.now() });
      DEMO_SECRETS[id] = { address, gate: null };
      if (uid() === DB.me) DB.secrets[id] = DEMO_SECRETS[id];
      return id;
    },
    async cancelJob(id) { Object.assign(job(id), { status: "Cancelled", times: { ...job(id).times, cancelled: Date.now() } }); },
    async declineInvite(id) { job(id).status = "Declined"; },
    async sendQuote(id, quote) {
      const j = job(id);
      if (j.status !== "Open" || j.offers[uid()] || isFull(j)) fail("quote-closed");
      const credits = quoteCost(j);
      if (uid() === DB.me && DB.wallet.balance < credits) fail("no-credits");
      j.offers[uid()] = { ...quote, credits, at: Date.now() };
      entry("quote", -credits, 0, `Quote: ${j.title}`, id);
    },
    async hire(id, workerId) {
      const j = job(id);
      Object.assign(j, { status: "Hired", hired: workerId, times: { ...j.times, hired: Date.now() } });
      DEMO_SECRETS[id].gate = newGateCode();
      if (workerId === DB.me || j.clientId === DB.me) DB.secrets[id] = DEMO_SECRETS[id];
    },
    async setStage(id, stage) { const j = job(id); Object.assign(j, { stage, times: { ...j.times, [stage]: Date.now() } }); },
    async proposeChange(id, change) { job(id).change = { ...change, status: "pending", at: Date.now() }; },
    async answerChange(id, approve) { job(id).change.status = approve ? "approved" : "declined"; },
    async completeJob(id, { method, matched, stars, text }) {
      const j = job(id);
      Object.assign(j, { status: "Done", payment: { method, matched, total: agreedPrice(j) }, times: { ...j.times, done: Date.now() } });
      DB.reviews.unshift({ id, jobId: id, workerId: j.hired, clientId: uid(), stars, text, at: Date.now() });
    },
    async reviewClient(id, { stars, text }) {
      const j = job(id);
      DB.clientReviews.unshift({ id, jobId: id, workerId: uid(), clientId: j.clientId, stars, text, at: Date.now() });
    },
    async report() {},
    async buyCredits({ credits, price }) { entry("buy", credits, price, `Bought ${credits} credits`); },
    async buySpotlight() {
      const w = myWorker();
      w.spotlightUntil = Math.max(Date.now(), w.spotlightUntil || 0) + SPOTLIGHT.days * DAY;
      DB.wallet.entries.unshift({ id: `e${Date.now()}`, kind: "spotlight", credits: 0, price: SPOTLIGHT.price, label: `Barangay Spotlight, ${w.area}`, jobId: null, at: Date.now() });
    },
    async claimRefund(jobId) {
      const j = job(jobId);
      entry("refund", j.offers[DB.me].credits, 0, `Refund: ${j.title}`, jobId);
    },
    async deleteAccount() {},
  };
}

window.API = demoApi(() => DB.me);
// Sample people act through the same calls (js/simulate.js).
window.SIM_ADAPTER = { as: (id) => Promise.resolve(demoApi(() => id)), isSample: (id) => id !== DB.me && !!(DB.users[id] || DB.workers[id]) };
