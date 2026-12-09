// Reference data, the data cache every screen reads, selectors and formatters.
// Shared by both builds: the web demo fills DB from js/demo.js, the Android app from Firestore (src/live.js).
// How the app works is set by the venture proposal; see design-audit/APP-FLOWS.md.

// The 5 launch barangays around CTU Main, with approximate centers for distance estimates.
const AREAS = {
  Tejero: [10.3046, 123.9094],
  Carreta: [10.3079, 123.9117],
  "Lorega San Miguel": [10.3083, 123.9015],
  "T. Padilla": [10.3013, 123.9043],
  Tinago: [10.2972, 123.9091],
};

// The 3 launch trades, with the Bisaya word people search for.
const CATEGORIES = [
  { id: "electrical", label: "Electrical", trade: "Electrician", plural: "Electricians", bisaya: "Elektrisyan", icon: "lightning" },
  { id: "plumbing", label: "Plumbing", trade: "Plumber", plural: "Plumbers", bisaya: "Tubero", icon: "pipe-wrench" },
  { id: "carpentry", label: "Carpentry", trade: "Carpenter", plural: "Carpenters", bisaya: "Panday", icon: "hammer" },
];

const SERVICES = {
  electrical: ["Outlets and switches", "Ceiling fans", "Lights and fixtures", "Breakers and panels", "Rewiring", "Aircon wiring"],
  plumbing: ["Leaks and pipes", "Clogged drains", "Faucets and sinks", "Toilets", "Water heaters", "Water pumps and tanks"],
  carpentry: ["Cabinets and shelves", "Doors and hinges", "Furniture repair", "Furniture assembly", "Ceilings and walls", "Termite damage"],
};
// What a pro must hold to work in each trade. Electrical also accepts a PRC license (Registered Master Electrician).
const CREDENTIALS = {
  electrical: ["Electrical Installation and Maintenance NC II", "Registered Master Electrician (PRC)"],
  plumbing: ["Plumbing NC II", "Plumbing NC I"],
  carpentry: ["Carpentry NC II", "Carpentry NC III"],
};

const UNITS = ["visit", "hour", "half day", "day"];
const WHEN = ["Today", "Tomorrow", "This week"];             // when a pro can come
const DAY_PREFS = ["Today", "Tomorrow", "This week", "Weekend"];
const WINDOWS = ["Morning", "Afternoon", "Evening"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = ["7 AM to 4 PM", "8 AM to 5 PM", "9 AM to 6 PM", "1 PM to 9 PM", "Any time"];
const ID_TYPES = ["PhilSys National ID", "Driver's license", "UMID", "Passport", "PRC ID", "Postal ID", "Voter's ID"];
const PAY_METHODS = ["Cash", "GCash"];

/* ---------- Sugo Credits (proposal, Table 8) ---------- */
const CREDIT_PRICE = 7;
const BUNDLES = [{ credits: 20, price: 140 }, { credits: 50, price: 336 }, { credits: 120, price: 756 }];
const WELCOME_CREDITS = 20;
const SPOTLIGHT = { price: 79, days: 7, perArea: 3 };
const MAX_QUOTES = 3;
const REFUND_AFTER = 48 * 3600000;

// Job size comes from the customer's budget; a direct "Book again" request costs 2.
function jobSize(job) {
  if (job.budget < 1000) return { label: "Minor job", credits: 3 };
  if (job.budget <= 3000) return { label: "Standard job", credits: 5 };
  return { label: "Major job", credits: 8 };
}
const quoteCost = (job) => (job.invited ? 2 : jobSize(job).credits);
const creditsLabel = (n) => `${n} ${n === 1 ? "credit" : "credits"}`;

/* ---------- Job stages after hiring (proposal, Table 7) ---------- */
// The pro moves each step, except "working", which the customer sets when the gate code matches.
const STAGES = {
  null: { label: "Hired", pro: "I'm on my way", next: "on-the-way", icon: "person-simple-walk" },
  "on-the-way": { label: "On the way", pro: "I've arrived", next: "arrived", icon: "map-pin" },
  arrived: { label: "At the gate", pro: null, next: "working", icon: "lock-simple" },
  working: { label: "Working", pro: "Mark finished", next: "finished", icon: "wrench" },
  finished: { label: "Finished", pro: null, next: null, icon: "flag-checkered" },
};

const DB = {
  mode: "demo",       // "demo" (web, sample data) or "live" (app, Firestore)
  authReady: false,   // live: first auth state is known
  loaded: false,      // live: first snapshot of users has arrived
  me: null,           // signed-in account id
  users: {},          // id -> { id, name, area, photo, since, idVerified, verification }
  workers: {},        // id -> { id, name, photo, category, services, area, travel, days, hours, rate, unit, from, available,
                      //        credential: { title, number, validUntil }, work: [{ title, photo }], idVerified, since, spotlightUntil }
  jobs: [],           // newest first, see APP-FLOWS.md:
                      // { id, title, category, details, area, budget, day, window, clientId, invited, status, hired, stage,
                      //   offers: { workerId: { items: [{ label, amount }], total, when, credits, at } },
                      //   change: { items, total, reason, status, at }, payment: { method, matched, total }, times: {}, createdAt }
  secrets: {},        // jobId -> { address, gate }: only for the customer and the hired pro
  reviews: [],        // customer about pro: { id, jobId, workerId, clientId, stars, text, at }
  clientReviews: [],  // pro about customer: { id, jobId, clientId, workerId, stars, text, at }
  wallet: { balance: 0, entries: [] },   // the signed-in pro's credits: entries { id, kind, credits, price, label, jobId, at }
  saved: [],
};

const categoryById = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
const workerById = (id) => DB.workers[id];
const personById = (id) => DB.users[id] || DB.workers[id] || { id, name: "SugoBai user", photo: "", area: "Tejero" };
const me = () => DB.users[DB.me];
const myWorker = () => DB.workers[DB.me];
const homeArea = () => me()?.area || "Tejero";
const workArea = () => myWorker()?.area || homeArea();
const jobById = (id) => DB.jobs.find((j) => j.id === id);
const isPromoted = (w) => typeof w.spotlightUntil === "number" && w.spotlightUntil > Date.now();

// Rating, review count and jobs done. The demo carries totals from before the sample data starts.
function workerStats(w) {
  const mine = DB.reviews.filter((r) => r.workerId === w.id);
  const done = DB.jobs.filter((j) => j.hired === w.id && j.status === "Done").length;
  if (w.rating != null) return { rating: w.rating, reviews: w.reviewCount, jobs: w.jobsDone + done };
  return { rating: mine.length ? mine.reduce((total, r) => total + r.stars, 0) / mine.length : null, reviews: mine.length, jobs: done };
}

function clientStats(p) {
  const hires = (p.hires ?? 0) + DB.jobs.filter((j) => j.clientId === p.id && j.hired && ["Hired", "Done"].includes(j.status)).length;
  const rated = DB.clientReviews.filter((r) => r.clientId === p.id && r.stars);
  const rating = p.rating ?? (rated.length ? rated.reduce((total, r) => total + r.stars, 0) / rated.length : null);
  return { rating, hires };
}

// The price the job was agreed at: the hired pro's quote, or an approved scope change.
function agreedPrice(job) {
  if (job.change?.status === "approved") return job.change.total;
  return job.offers?.[job.hired]?.total ?? job.budget;
}
const stageOf = (job) => STAGES[job.stage ?? null] || STAGES.null;
const quoteCount = (job) => Object.keys(job.offers || {}).length;
const isFull = (job) => quoteCount(job) >= MAX_QUOTES;

// The signed-in pro's jobs, by where they stand.
function myWorkerJobs() {
  const self = myWorker();
  if (!self) return { invites: [], fresh: [], quotes: [], active: [], done: [] };
  const reach = [self.area, ...(self.travel || [])];
  const mine = (j) => j.hired === DB.me;
  const open = DB.jobs.filter((j) => j.status === "Open" && j.clientId !== DB.me && !j.offers?.[DB.me]);
  return {
    invites: open.filter((j) => j.invited === DB.me),
    fresh: open.filter((j) => !j.invited && j.category === self.category && reach.includes(j.area) && !isFull(j))
      .sort((a, b) => distanceKm(self.area, a.area) - distanceKm(self.area, b.area)),
    quotes: DB.jobs.filter((j) => j.offers?.[DB.me] && !mine(j)),
    active: DB.jobs.filter((j) => mine(j) && j.status === "Hired"),
    done: DB.jobs.filter((j) => mine(j) && j.status === "Done"),
  };
}

// A quote comes back as credits when the customer cancels, or doesn't choose within 48 hours.
function refundDue(job, workerId = DB.me) {
  const quote = job.offers?.[workerId];
  if (!quote || job.hired === workerId) return false;
  if (job.status === "Cancelled") return true;
  return job.status === "Open" && typeof quote.at === "number" && Date.now() - quote.at > REFUND_AFTER;
}

// Pros the customer has hired before, for "Book again".
const pastPros = () => [...new Set(DB.jobs.filter((j) => j.clientId === DB.me && j.status === "Done").map((j) => j.hired))];

// Road distance estimate between two barangays, in km.
function distanceKm(from, to) {
  if (!AREAS[from] || !AREAS[to]) return 0;
  const [a1, o1] = AREAS[from];
  const [a2, o2] = AREAS[to];
  const rad = Math.PI / 180;
  const h = Math.sin(((a2 - a1) * rad) / 2) ** 2 + Math.cos(a1 * rad) * Math.cos(a2 * rad) * Math.sin(((o2 - o1) * rad) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
  return Math.max(0.3, Math.round(km * 10) / 10);
}

/* ---------- Formatters ---------- */
function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const money = (n) => `₱${Number(n).toLocaleString("en-PH")}`;
const firstName = (name = "") => name.split(" ")[0];
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase();
const sum = (items) => items.reduce((total, x) => total + Number(x.amount || 0), 0);

const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Times in lists and the activity feed. Demo data may use ready-made strings, which pass through.
function fmtWhen(at) {
  if (typeof at !== "number") return at || "";
  const today = startOfDay(Date.now());
  if (at >= today) return new Date(at).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
  if (at >= today - DAY) return "Yesterday";
  if (at >= today - 6 * DAY) return new Date(at).toLocaleDateString("en-PH", { weekday: "short" });
  return new Date(at).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

// "25 min ago" style, for when a job was posted.
function fmtAgo(at) {
  if (typeof at !== "number") return at || "";
  const min = Math.round((Date.now() - at) / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.round(min / 60)} hr ago`;
  if (min < 48 * 60) return "Yesterday";
  return new Date(at).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

// Review dates as "Oct 2026".
function fmtMonth(at) {
  if (typeof at !== "number") return at || "";
  return new Date(at).toLocaleDateString("en-PH", { month: "short", year: "numeric" });
}

const fmtDate = (at) => new Date(at).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
const newGateCode = () => String(Math.floor(1000 + Math.random() * 9000));
