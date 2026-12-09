// Reference data, the data cache every screen reads, selectors and formatters.
// Shared by both builds: the web demo fills DB from js/demo.js, the Android app from Firestore (src/live.js).

const AREAS = {
  Lahug: [10.3333, 123.8985],
  Mabolo: [10.3185, 123.9150],
  Banilad: [10.3430, 123.9120],
  "IT Park": [10.3300, 123.9060],
  Talamban: [10.3655, 123.9170],
  Guadalupe: [10.3195, 123.8870],
  "Capitol Site": [10.3150, 123.8925],
};

const CATEGORIES = [
  { id: "electrical", label: "Electrical", trade: "Electrician", plural: "Electricians", icon: "lightning" },
  { id: "plumbing", label: "Plumbing", trade: "Plumber", plural: "Plumbers", icon: "pipe-wrench" },
  { id: "cleaning", label: "Cleaning", trade: "House cleaner", plural: "House cleaners", icon: "broom" },
  { id: "carpentry", label: "Carpentry", trade: "Carpenter", plural: "Carpenters", icon: "hammer" },
  { id: "painting", label: "Painting", trade: "Painter", plural: "Painters", icon: "paint-roller" },
  { id: "errands", label: "Errands", trade: "Errand runner", plural: "Errand runners", icon: "moped" },
];

const UNITS = ["visit", "hour", "half day", "day", "errand"];
const WHEN = ["Today", "Tomorrow", "This week"];

const DB = {
  mode: "demo",       // "demo" (web, sample data) or "live" (app, Firestore)
  authReady: false,   // live: first auth state is known
  loaded: false,      // live: first snapshot of users has arrived
  me: null,           // signed-in account id
  users: {},          // id -> { id, name, area, photo, since, idVerified?, rating?, hires? }
  workers: {},        // id -> { id, name, photo, category, area, rate, unit, from, available, about, credential, work: [{ title, photo }], since }
  jobs: [],           // newest first: { id, title, category, details, area, budget, clientId, status, hired, offers: { workerId: { price, when, at } }, createdAt }
  reviews: [],        // { id, jobId, workerId, clientId, stars, text, at }
  clientReviews: [],  // what pros wrote about homeowners (demo only): { clientId, workerId, text, at }
  threads: {},        // id -> { id, clientId, workerId, last: { text, from, at }, unread: { id: bool } }
  messages: {},       // threadId -> [{ from, text, at }]
  saved: [],
};

const categoryById = (id) => CATEGORIES.find((c) => c.id === id);
const workerById = (id) => DB.workers[id];
const personById = (id) => DB.users[id] || DB.workers[id] || { id, name: "SugoBai user", photo: "", area: "Lahug" };
const me = () => DB.users[DB.me];
const myWorker = () => DB.workers[DB.me];
const homeArea = () => me()?.area || "Lahug";
const workArea = () => myWorker()?.area || homeArea();
const threadIdFor = (clientId, workerId) => `${clientId}__${workerId}`;
const jobById = (id) => DB.jobs.find((j) => j.id === id);

// Rating, review count and jobs done. The demo carries its own totals; the app counts real reviews and finished jobs.
function workerStats(w) {
  if (w.rating != null) return { rating: w.rating, reviews: w.reviewCount, jobs: w.jobsDone };
  const mine = DB.reviews.filter((r) => r.workerId === w.id);
  const jobs = DB.jobs.filter((j) => j.hired === w.id && j.status === "Done").length;
  return { rating: mine.length ? mine.reduce((sum, r) => sum + r.stars, 0) / mine.length : null, reviews: mine.length, jobs };
}

function clientStats(p) {
  const hires = p.hires ?? DB.jobs.filter((j) => j.clientId === p.id && j.hired && ["Hired", "Done"].includes(j.status)).length;
  return { rating: p.rating ?? null, hires };
}

// Road distance estimate between two areas, in km.
function distanceKm(from, to) {
  if (!AREAS[from] || !AREAS[to]) return 0;
  const [a1, o1] = AREAS[from];
  const [a2, o2] = AREAS[to];
  const rad = Math.PI / 180;
  const h = Math.sin(((a2 - a1) * rad) / 2) ** 2 + Math.cos(a1 * rad) * Math.cos(a2 * rad) * Math.sin(((o2 - o1) * rad) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
  return Math.max(0.8, Math.round(km * 10) / 10);
}

/* ---------- Formatters ---------- */
function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const money = (n) => `₱${Number(n).toLocaleString("en-PH")}`;
const firstName = (name = "") => name.split(" ")[0];
const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase();

const DAY = 86400000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Chat and inbox times. Demo data uses ready-made strings, which pass through.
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
