// UI state, routing, events. Data lives in DB (js/core.js) and changes only through API (js/demo.js or the app's Firestore backend).
const appEl = document.querySelector("#app");
const scrollEl = document.querySelector("#app-scroll");
const sheetRoot = document.querySelector("#sheet-root");
const toastEl = document.querySelector("#toast");

const state = {
  role: localStorage.getItem("sugobai.role") || "homeowner",   // or "worker"
  loading: false,             // demo: brief skeleton while results for a new area "load"
  view: "Home",
  stack: [],                  // previous views, for back
  category: "",               // Pros: category filter
  query: "",                  // Pros: search text
  filters: { verified: false, today: false, top: false },
  workerId: null,
  workerTab: "About",
  clientId: null,
  threadId: null,
};
let rendered = "";            // the view currently on screen
let drafts = {};              // compressed photos picked in a form, by field name

const TABS = ["Home", "Jobs", "Inbox", "Profile"];
const AUTH_VIEWS = ["Welcome", "SignIn", "SignUp"];
const PUSHED = ["Pros", "Worker", "Client", "Thread", "EditProfile", "WorkerSetup", "SignIn", "SignUp"];
const NO_TABBAR = ["Worker", "Client", "Thread", "EditProfile", "WorkerSetup", "Splash", ...AUTH_VIEWS];
const FORM_VIEWS = ["EditProfile", "WorkerSetup", "SignIn", "SignUp"];   // live updates never wipe what's typed here

let toastTimer;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2600);
}

function setRole(role) {
  state.role = role;
  localStorage.setItem("sugobai.role", role);
}

function go(view, patch = {}) {
  if (PUSHED.includes(view)) state.stack.push({ view: state.view, workerTab: state.workerTab, workerId: state.workerId, clientId: state.clientId, threadId: state.threadId, category: state.category, query: state.query });
  else state.stack = [];
  if (FORM_VIEWS.includes(view)) drafts = {};
  Object.assign(state, patch, { view });
  render();
}

function back() {
  const prev = state.stack.pop();
  if (prev) Object.assign(state, prev);
  else state.view = DB.me ? "Home" : "Welcome";
  render();
}

// Which screen to show: the app only opens once we know who's signed in and have their profile.
function resolveView() {
  if (!DB.authReady) return "Splash";
  if (!DB.me) return AUTH_VIEWS.includes(state.view) ? state.view : "Welcome";
  if (!DB.loaded) return "Splash";
  if (!me()) return DB.pendingProfile ? "Splash" : "EditProfile";
  if (AUTH_VIEWS.includes(state.view) || state.view === "Splash") { state.view = "Home"; state.stack = []; }
  if (state.role === "worker" && !myWorker()) setRole("homeowner");
  return state.view;
}

function currentTab(view) {
  if (TABS.includes(view)) return view;
  if (view === "Thread") return "Inbox";
  return "Home";
}

function render({ keepScroll = false } = {}) {
  const view = resolveView();
  const same = view === rendered;
  const top = scrollEl.scrollTop;
  // Keep text the person is typing (search, chat) when a live update re-renders the same screen.
  const typed = same ? [...scrollEl.querySelectorAll("input[name], textarea[name]")].map((el) => [el.name, el.value]) : [];
  const focused = same && scrollEl.contains(document.activeElement) ? document.activeElement.name : null;

  scrollEl.innerHTML = (SCREENS[view] || SCREENS.Home)();
  scrollEl.dataset.view = view;
  rendered = view;
  appEl.classList.toggle("no-tabbar", NO_TABBAR.includes(view));
  window.onScreen?.(view, !NO_TABBAR.includes(view));
  document.querySelectorAll(".tab").forEach((tab) => {
    if (tab.dataset.tab === currentTab(view)) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });

  for (const [name, value] of typed) {
    const el = scrollEl.querySelector(`[name="${name}"]`);
    if (el && el.type !== "file") el.value = value;
  }
  if (focused) scrollEl.querySelector(`[name="${focused}"]`)?.focus({ preventScroll: true });

  scrollEl.scrollTop = view === "Thread" ? scrollEl.scrollHeight : keepScroll ? top : 0;
  scrollEl.querySelectorAll("img").forEach((img) => { if (img.complete && img.naturalWidth) markLoaded(img); });
  if (view === "Thread" && DB.threads[state.threadId]?.unread?.[DB.me]) API.markRead(state.threadId);
}

// Called by the Firestore backend whenever data arrives.
window.dataChanged = () => {
  const view = resolveView();
  if (view === rendered && FORM_VIEWS.includes(view)) return;
  render({ keepScroll: true });
};

function openSheet(html) {
  sheetRoot.innerHTML = html;
  sheetRoot.querySelector(".sheet")?.focus({ preventScroll: true });
}
function closeSheet() { sheetRoot.innerHTML = ""; }

/* ---------- Errors, in the interface's voice ---------- */
const ERRORS = {
  "auth/invalid-credential": "That email and password don't match an account.",
  "auth/wrong-password": "That email and password don't match an account.",
  "auth/user-not-found": "That email and password don't match an account.",
  "auth/email-already-in-use": "There's already an account with that email. Sign in instead.",
  "auth/weak-password": "Use a password with at least 6 characters.",
  "auth/invalid-email": "Check the email address. It doesn't look complete.",
  "auth/missing-email": "Enter your email first.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/network-request-failed": "No internet connection. Connect and try again.",
  "permission-denied": "SugoBai couldn't save that. Check the details and try again.",
  unavailable: "No internet connection. Your change will send when you're back online.",
  "photo-too-large": "That photo is too large. Try a different one.",
};
const friendly = (err) => ERRORS[err?.code] || err?.userMessage || "Something went wrong. Try again.";

// Run a backend call. Errors show inside the form when there is one, otherwise as a toast.
async function attempt(fn, form) {
  const button = form?.querySelector("[type=submit]");
  if (button) button.disabled = true;
  form?.querySelector(".form-error")?.replaceChildren();
  try {
    await fn();
    return true;
  } catch (err) {
    console.error(err);
    const box = form?.querySelector(".form-error");
    if (box) {
      box.textContent = friendly(err);
      (button || box).scrollIntoView({ block: "nearest" }); // the error sits just above the button
    } else showToast(friendly(err));
    return false;
  } finally {
    if (button) button.disabled = false;
  }
}

/* ---------- Photos: resized and compressed on the phone before they're saved ---------- */
async function compressImage(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(Object.assign(new Error("bad image"), { userMessage: "That file isn't a photo SugoBai can read." }));
      el.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const limit = max > 400 ? 240000 : 190000;   // stays under the Firestore rules' size caps
    for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= limit) return data;
    }
    throw Object.assign(new Error("too large"), { code: "photo-too-large" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

document.addEventListener("change", async (event) => {
  const input = event.target;
  if (input.matches("input[type=file][data-photo]") && input.files[0]) {
    const key = input.dataset.photo;
    await attempt(async () => {
      drafts[key] = await compressImage(input.files[0], Number(input.dataset.size));
      const preview = scrollEl.querySelector(`[data-preview="${key}"]`);
      preview.querySelector("img, span:not(.visually-hidden)")?.remove();
      const img = Object.assign(document.createElement("img"), { src: drafts[key], alt: "" });
      img.classList.add("is-loaded");
      preview.prepend(img);
    });
  }
  if (input.matches("[data-action=availability]")) {
    await attempt(() => API.setAvailable(input.checked));
    render({ keepScroll: true });
  }
});

/* ---------- Actions ---------- */
function toggleSaved(id) {
  const name = firstName(workerById(id).name);
  const wasSaved = DB.saved.includes(id);
  attempt(async () => {
    await API.toggleSaved(id);
    showToast(wasSaved ? `Removed ${name} from saved` : `Saved ${name}`);
    render({ keepScroll: true });
  });
}

// Same account, other mode: cover the screen with a short handoff so the change reads as one person switching hats.
function switchRole() {
  const toWorker = state.role !== "worker";
  if (toWorker && !myWorker()) return go("WorkerSetup");
  if (appEl.querySelector(".role-switch")) return;
  const overlay = document.createElement("div");
  overlay.className = "role-switch";
  overlay.setAttribute("role", "status");
  overlay.innerHTML = `${avatar(me(), 72)}
    <p><b>${toWorker ? "Worker mode" : "Homeowner mode"}</b><span>${toWorker ? "Find jobs and get hired near you" : "Book pros for your home"}</span></p>
    <span class="role-switch-bar"></span>`;
  closeSheet();
  toastEl.classList.remove("visible");
  appEl.append(overlay);
  setTimeout(() => { setRole(toWorker ? "worker" : "homeowner"); go("Home"); }, 450);
  setTimeout(() => overlay.classList.add("is-leaving"), 1100);
  setTimeout(() => overlay.remove(), 1400);
}

function openThread(id) {
  API.watchThread(id);
  go("Thread", { threadId: id });
}

const ACTIONS = {
  back,
  go: (el) => go(el.dataset.id),
  "close-sheet": (el, event) => { if (event.target === el || el.matches("button")) closeSheet(); },
  tab: (el) => { state.category = ""; state.query = ""; go(el.dataset.tab); },
  category: (el) => go("Pros", { category: el.dataset.id, query: "" }),
  "all-pros": () => { setRole("homeowner"); go("Pros", { category: "", query: "" }); },
  "clear-filters": () => { state.filters = { verified: false, today: false, top: false }; render(); },
  filter: (el) => { const key = el.dataset.id; state.filters[key] = !state.filters[key]; render({ keepScroll: true }); },
  "open-worker": (el) => go("Worker", { workerId: el.dataset.id, workerTab: "About" }),
  "open-client": (el) => go("Client", { clientId: el.dataset.id }),
  "worker-tab": (el) => { state.workerTab = el.dataset.id; render({ keepScroll: true }); },
  save: (el) => toggleSaved(el.dataset.id),
  message: (el) => openThread(threadIdFor(DB.me, el.dataset.id)),
  "message-client": (el) => openThread(threadIdFor(el.dataset.id, DB.me)),
  "open-thread": (el) => openThread(el.dataset.id),
  area: () => openSheet(areaSheet()),
  "set-area": async (el) => {
    const area = el.dataset.id;
    closeSheet();
    const ok = await attempt(() => API.setArea(area, { asWorker: state.role === "worker" }));
    if (!ok) return;
    const done = () => showToast(state.role === "worker" ? `Showing jobs near ${area}` : `Showing pros near ${area}`);
    if (DB.mode === "live") { render({ keepScroll: true }); return done(); }
    // Demo: show skeletons briefly, as the real app would while results load.
    state.loading = true;
    render();
    setTimeout(() => { state.loading = false; render({ keepScroll: true }); done(); }, 700);
  },
  "post-job": () => openSheet(postJobSheet()),
  request: (el) => openSheet(requestSheet(workerById(el.dataset.id))),
  hire: (el) => {
    const [jobId, workerId] = el.dataset.id.split(":");
    attempt(async () => {
      await API.hire(jobId, workerId);
      render({ keepScroll: true });
      showToast(`You hired ${firstName(workerById(workerId).name)}`);
    });
  },
  accept: (el) => attempt(async () => {
    await API.respondRequest(el.dataset.id, true);
    render({ keepScroll: true });
    showToast("Accepted. Message them to set a schedule.");
  }),
  decline: (el) => attempt(async () => {
    await API.respondRequest(el.dataset.id, false);
    render({ keepScroll: true });
    showToast("Declined");
  }),
  complete: (el) => openSheet(reviewSheet(jobById(el.dataset.id))),
  "delete-job": (el) => openSheet(deleteJobSheet(jobById(el.dataset.id))),
  "confirm-delete": (el) => {
    closeSheet();
    attempt(async () => {
      await API.deleteJob(el.dataset.id);
      render({ keepScroll: true });
      showToast("Job deleted");
    });
  },
  offer: (el) => openSheet(offerSheet(jobById(el.dataset.id))),
  "switch-role": switchRole,
  "my-profile": () => go("Worker", { workerId: DB.me, workerTab: "About" }),
  "edit-profile": () => go("EditProfile"),
  "edit-worker": () => go("WorkerSetup"),
  "sign-out": () => openSheet(signOutSheet()),
  "confirm-sign-out": () => {
    closeSheet();
    attempt(async () => {
      await API.signOut();
      setRole("homeowner");
      state.stack = [];
      state.view = "Welcome";
      render();
    });
  },
  "reset-password": () => {
    const form = scrollEl.querySelector("form[data-form=sign-in]");
    const email = form.elements.email.value.trim();
    attempt(async () => {
      if (!email) throw { code: "auth/missing-email" };
      await API.resetPassword(email);
      showToast(`We sent a password reset link to ${email}`);
    }, form);
  },
};

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || !appEl.contains(el) || el.matches("input[type=checkbox]")) return;
  ACTIONS[el.dataset.action]?.(el, event);
});

document.querySelector("#tabbar").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-tab]");
  if (tab) ACTIONS.tab(tab);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && sheetRoot.innerHTML) closeSheet();
});

/* ---------- Forms ---------- */
document.addEventListener("submit", (event) => {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  FORMS[form.dataset.form]?.(new FormData(form), form);
});

const text = (data, key) => String(data.get(key) || "").trim();
const jobData = (data) => ({ title: text(data, "title"), category: text(data, "category"), details: text(data, "details"), area: text(data, "area"), budget: Number(data.get("budget")) });

const FORMS = {
  search: (data) => go("Pros", { query: text(data, "q"), category: state.view === "Pros" ? state.category : "" }),
  "post-job": (data, form) => attempt(async () => {
    await API.postJob(jobData(data));
    closeSheet(); setRole("homeowner"); go("Jobs");
    showToast("Job posted. Nearby pros can now send offers.");
  }, form),
  request: (data, form) => attempt(async () => {
    const worker = workerById(form.dataset.id);
    const job = jobData(data);
    await API.requestWorker(worker.id, job, `Hi ${firstName(worker.name)}, I sent you a request: “${job.title}” in ${job.area}, budget ${money(job.budget)}.`);
    closeSheet(); go("Jobs");
    showToast(`Request sent to ${firstName(worker.name)}`);
  }, form),
  offer: (data, form) => attempt(async () => {
    const job = jobById(form.dataset.id);
    const price = Number(data.get("price"));
    const when = text(data, "when");
    const note = text(data, "note");
    await API.sendOffer(job.id, { price, when, note: `${note ? `${note} ` : ""}My offer: ${money(price)}, ${when.toLowerCase()}.` });
    closeSheet();
    render({ keepScroll: true });
    showToast(`Offer sent to ${firstName(personById(job.clientId).name)}`);
  }, form),
  review: (data, form) => attempt(async () => {
    const job = jobById(form.dataset.id);
    await API.completeJob(job.id, { stars: Number(data.get("stars")), text: text(data, "text") });
    closeSheet();
    render({ keepScroll: true });
    showToast(`Thanks. Your review is on ${firstName(personById(job.hired).name)}'s profile.`);
  }, form),
  message: (data, form) => {
    const value = text(data, "text");
    if (!value) return;
    form.elements.text.value = "";
    attempt(async () => {
      await API.sendMessage(state.threadId, value);
      render();
      scrollEl.querySelector("input[name=text]")?.focus();
    });
  },
  profile: (data, form) => attempt(async () => {
    const setup = !me();
    await API.saveProfile({ name: text(data, "name"), area: text(data, "area"), photo: drafts.avatar });
    if (setup) { state.stack = []; state.view = "Home"; render(); }
    else { back(); showToast("Profile saved"); }
  }, form),
  worker: (data, form) => attempt(async () => {
    const first = !myWorker();
    const old = myWorker()?.work || [];
    const credTitle = text(data, "credTitle");
    await API.saveWorkerProfile({
      category: text(data, "category"),
      rate: Number(data.get("rate")),
      unit: text(data, "unit"),
      from: data.get("from") === "on",
      area: text(data, "area"),
      about: text(data, "about"),
      available: myWorker()?.available ?? true,
      credential: credTitle ? { title: credTitle, issuer: "TESDA", year: Number(data.get("credYear")) || new Date().getFullYear() } : null,
      work: [0, 1, 2].map((i) => ({ title: text(data, `workTitle${i}`), photo: drafts[`work${i}`] ?? old[i]?.photo ?? "" })).filter((w) => w.photo),
    });
    if (first) {
      setRole("worker");
      state.stack = [];
      state.view = "Home";
      render();
      showToast("You're set up. New jobs near you show here.");
    } else { back(); showToast("Worker profile saved"); }
  }, form),
  "sign-in": (data, form) => attempt(() => API.signIn(text(data, "email"), String(data.get("password"))), form),
  "sign-up": (data, form) => attempt(() => API.signUp({ name: text(data, "name"), email: text(data, "email"), password: String(data.get("password")), area: text(data, "area") }), form),
};

// Android back button (wired up by the app build).
window.handleBack = () => {
  if (sheetRoot.innerHTML) { closeSheet(); return true; }
  if (state.stack.length || (PUSHED.includes(rendered) && rendered !== "EditProfile")) { back(); return true; }
  if (DB.me && rendered !== "Home" && TABS.includes(rendered)) { go("Home"); return true; }
  return false;
};

// Presentation QR (web demo only): open full view; close on the X, a click outside the code, or Escape.
const qrView = document.querySelector("#qr-view");
if (qrView) {
  document.querySelector("#qr-open").addEventListener("click", () => qrView.showModal());
  qrView.addEventListener("click", (event) => { if (!event.target.closest("img, p")) qrView.close(); });
}

// Image skeletons: images shimmer until they load (or fail), then stop.
const markLoaded = (img) => img.classList.add("is-loaded");
document.addEventListener("load", (event) => { if (event.target.tagName === "IMG") markLoaded(event.target); }, true);
document.addEventListener("error", (event) => { if (event.target.tagName === "IMG") markLoaded(event.target); }, true);

// Device frame: scale so the whole phone fits the viewport. Only has a visible effect in framed mode.
function fitFrame() {
  const scale = Math.min(1, (innerHeight - 48) / 868, (innerWidth - 48) / 414);
  document.documentElement.style.setProperty("--frame-scale", scale.toFixed(3));
}
addEventListener("resize", fitFrame);
fitFrame();

// On a phone the keyboard shrinks the page. Keep the field being typed in on screen, and its
// form's button and error too when they fit, so a failed sign-in isn't hidden under the keyboard.
function keepFieldInView() {
  const field = document.activeElement;
  if (!field?.matches?.("input, textarea, select") || !field.form) return;
  const button = field.form.querySelector("button[type=submit]");
  const top = field.getBoundingClientRect().top;
  const fits = button && button.getBoundingClientRect().bottom - top < innerHeight - 24;
  (fits ? button : field).scrollIntoView({ block: "nearest" });
}
addEventListener("resize", () => requestAnimationFrame(keepFieldInView));

function tickClock() {
  const el = document.querySelector("#device-time");
  if (el) el.textContent = new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
}
tickClock();
setInterval(tickClock, 30000);

render();
API.start();
