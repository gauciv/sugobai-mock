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
  filters: { near: false, today: false, top: false },
  workerId: null,
  workerTab: "About",
  clientId: null,
  jobId: null,
  jobsTab: "new",             // pro mode Jobs tab: new, quotes, active, done
  inviteId: null,             // PostJob: asking one pro again
  postCategory: "",
  apply: null,                // pro application in progress: { step, data }
  afterVerify: null,          // where to go once the customer's ID is verified
  verifying: 0,               // VerifyId: when the check started
  callStep: 0,
};
let rendered = "";            // the view currently on screen
let drafts = {};              // compressed photos picked in a form, by field name

const TABS = ["Home", "Jobs", "Activity", "Profile"];
const AUTH_VIEWS = ["Welcome", "SignIn", "SignUp"];
const PUSHED = ["Pros", "Worker", "Client", "Job", "PostJob", "EditProfile", "WorkerEdit", "Apply", "Application", "VerifyId", "Wallet", "SignIn", "SignUp"];
const NO_TABBAR = ["Worker", "Client", "Job", "PostJob", "EditProfile", "WorkerEdit", "Apply", "Application", "VerifyId", "Wallet", "Call", "Approved", "Splash", ...AUTH_VIEWS];
const FORM_VIEWS = ["EditProfile", "WorkerEdit", "PostJob", "Apply", "VerifyId", "SignIn", "SignUp"];   // live updates never wipe what's typed here
const KEEP = ["view", "workerTab", "workerId", "clientId", "jobId", "category", "query", "inviteId", "postCategory"];

let toastTimer;
function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2800);
}

function setRole(role) {
  state.role = role;
  localStorage.setItem("sugobai.role", role);
}

function go(view, patch = {}) {
  if (PUSHED.includes(view)) state.stack.push(Object.fromEntries(KEEP.map((k) => [k, state[k]])));
  else state.stack = [];
  if (FORM_VIEWS.includes(view) && view !== rendered) drafts = {};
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
  if (AUTH_VIEWS.includes(state.view) || state.view === "Splash") { state.view = DB.intent === "work" && !myWorker() ? "Apply" : "Home"; state.stack = []; }
  if (state.role === "worker" && !myWorker()) setRole("homeowner");
  return state.view;
}

function currentTab(view) {
  if (TABS.includes(view)) return view;
  if (["Job", "PostJob"].includes(view)) return "Jobs";
  if (["Wallet", "WorkerEdit", "VerifyId", "EditProfile"].includes(view)) return "Profile";
  return "Home";
}

/* ---------- Activity: what's new since you last looked ---------- */
const seenKey = () => `sugobai.seen.${DB.me}.${state.role}`;
// First visit: only the last few hours count as new.
const activitySeen = () => Number(localStorage.getItem(seenKey()) || Date.now() - 6 * 3600000);
let lastUnseen = null;
function updateBadge(view) {
  if (!DB.me || !me()) return;
  if (view === "Activity") localStorage.setItem(seenKey(), String(Date.now()));
  const unseen = activityFeed().filter((e) => e.at > activitySeen() && !e.mine);
  const tab = document.querySelector('.tab[data-tab="Activity"]');
  let dot = tab.querySelector(".tab-count");
  if (unseen.length && view !== "Activity") {
    if (!dot) { dot = document.createElement("span"); dot.className = "tab-count"; tab.append(dot); }
    dot.textContent = unseen.length > 9 ? "9+" : unseen.length;
  } else dot?.remove();
  // Something new happened while the app was open: say so once.
  if (lastUnseen && unseen.length && unseen[0].key !== lastUnseen && view !== "Activity" && !sheetRoot.innerHTML) {
    const tmp = document.createElement("div");
    tmp.innerHTML = unseen[0].text;
    showToast(tmp.textContent);
  }
  lastUnseen = unseen[0]?.key || lastUnseen || "none";
}

function render({ keepScroll = false } = {}) {
  const view = resolveView();
  const same = view === rendered;
  const top = scrollEl.scrollTop;
  // Keep what the person is typing when a live update re-renders the same screen.
  const typed = same ? [...scrollEl.querySelectorAll("input[name], textarea[name], select[name]")].filter((el) => !["radio", "checkbox", "file"].includes(el.type)).map((el) => [el.name, el.value]) : [];
  const checked = same ? [...scrollEl.querySelectorAll("input[type=radio], input[type=checkbox]")].filter((el) => !el.dataset.action).map((el) => [el.name, el.value, el.checked]) : [];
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
    if (el) el.value = value;
  }
  for (const [name, value, on] of checked) {
    const el = scrollEl.querySelector(`input[name="${name}"][value="${CSS.escape(value)}"]`);
    if (el) el.checked = on;
  }
  if (focused) scrollEl.querySelector(`[name="${focused}"]`)?.focus({ preventScroll: true });
  scrollEl.querySelectorAll("form[data-lines]").forEach(updateTotal);

  scrollEl.scrollTop = keepScroll || same ? top : 0;
  scrollEl.querySelectorAll("img").forEach((img) => { if (img.complete && img.naturalWidth) markLoaded(img); });
  updateBadge(view);
}

// Called by the backend whenever data arrives.
window.dataChanged = () => {
  const view = resolveView();
  if (view === rendered && FORM_VIEWS.includes(view)) { updateBadge(view); return; }
  if (view === rendered && sheetRoot.innerHTML) { updateBadge(view); return; }   // don't redraw under an open sheet
  render({ keepScroll: true });
};

// Screens that change with time (checks running, a call, refunds coming due) redraw every few seconds.
setInterval(() => {
  if (sheetRoot.innerHTML) return;
  if (["Application", "VerifyId"].includes(rendered) || (rendered === "Home" && state.role === "worker" && myWorker() && !myWorker().idVerified)) render({ keepScroll: true });
  if (rendered === "VerifyId" && state.verifying && Date.now() - state.verifying > 4800) finishCustomerCheck();
}, 1000);

function openSheet(html) {
  sheetRoot.innerHTML = html;
  sheetRoot.querySelector(".sheet")?.focus({ preventScroll: true });
  sheetRoot.querySelectorAll("form[data-lines]").forEach(updateTotal);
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
  "no-credits": "You don't have enough credits for this quote. Buy credits, then send it.",
  "quote-closed": "This job isn't taking quotes anymore.",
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
      const preview = document.querySelector(`[data-preview="${key}"]`);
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
  // Applying: the services list follows the trade.
  if (input.matches("form[data-form=apply] input[name=category]")) {
    Object.assign(applyDraft().data, { category: input.value, services: [], credTitle: "" });
    render({ keepScroll: true });
  }
});

// Quote and price-change forms: the total follows the lines.
function readLines(form) {
  const items = [];
  for (let i = 0; form.elements[`label${i}`]; i++) {
    const label = form.elements[`label${i}`].value.trim();
    const amount = Number(form.elements[`amount${i}`].value);
    if (label && amount > 0) items.push({ label, amount });
  }
  return items;
}
function updateTotal(form) {
  const el = form.querySelector("[data-total]");
  if (el) el.textContent = money(sum(readLines(form)));
}
document.addEventListener("input", (event) => {
  const form = event.target.closest("form[data-lines]");
  if (form) updateTotal(form);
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
  if (toWorker && !myWorker()) { state.apply = null; return go("Apply"); }
  if (appEl.querySelector(".role-switch")) return;
  const overlay = document.createElement("div");
  overlay.className = "role-switch";
  overlay.setAttribute("role", "status");
  overlay.innerHTML = `${avatar(me(), 72)}
    <p><b>${toWorker ? "Pro mode" : "Customer mode"}</b><span>${toWorker ? "Find jobs and get hired near you" : "Book pros for your home"}</span></p>
    <span class="role-switch-bar"></span>`;
  closeSheet();
  toastEl.classList.remove("visible");
  appEl.append(overlay);
  setTimeout(() => { setRole(toWorker ? "worker" : "homeowner"); lastUnseen = null; go("Home"); }, 450);
  setTimeout(() => overlay.classList.add("is-leaving"), 1100);
  setTimeout(() => overlay.remove(), 1400);
}

// Customers verify their ID once, before their first request.
function needsId(then) {
  if (me().idVerified) return false;
  state.afterVerify = then;
  state.verifying = 0;
  go("VerifyId");
  return true;
}
function finishCustomerCheck() {
  state.verifying = 0;
  drafts = {};
  showToast("ID verified. Pros will see the badge on your requests.");
  const next = state.afterVerify;
  state.afterVerify = null;
  state.stack.pop();
  if (next) go(next.view, next.patch);
  else back();
}

function startPost(patch) {
  const next = { view: "PostJob", patch: { inviteId: null, postCategory: "", ...patch } };
  if (!needsId(next)) go(next.view, next.patch);
}

let pendingBuy = null;
const ACTIONS = {
  back,
  go: (el) => go(el.dataset.id),
  "close-sheet": (el, event) => { if (event.target === el || el.matches("button")) closeSheet(); },
  tab: (el) => { state.category = ""; state.query = ""; go(el.dataset.tab); },
  category: (el) => go("Pros", { category: el.dataset.id, query: "" }),
  "all-pros": () => { setRole("homeowner"); go("Pros", { category: "", query: "" }); },
  "clear-filters": () => { state.filters = { near: false, today: false, top: false }; render(); },
  filter: (el) => { const key = el.dataset.id; state.filters[key] = !state.filters[key]; render({ keepScroll: true }); },
  "open-worker": (el) => go("Worker", { workerId: el.dataset.id, workerTab: "About" }),
  "open-client": (el) => go("Client", { clientId: el.dataset.id }),
  "open-job": (el) => { if (jobById(el.dataset.id)) go("Job", { jobId: el.dataset.id }); },
  "worker-tab": (el) => { state.workerTab = el.dataset.id; render({ keepScroll: true }); },
  "jobs-tab": (el) => { state.jobsTab = el.dataset.id; if (rendered === "Jobs") render(); else go("Jobs"); },
  save: (el) => toggleSaved(el.dataset.id),
  area: () => openSheet(areaSheet()),
  "set-area": async (el) => {
    const area = el.dataset.id;
    closeSheet();
    const ok = await attempt(() => API.setArea(area, { asWorker: state.role === "worker" }));
    if (!ok) return;
    const done = () => showToast(state.role === "worker" ? `Based in ${area}` : `Showing pros near ${area}`);
    if (DB.mode === "live") { render({ keepScroll: true }); return done(); }
    // Demo: show skeletons briefly, as the real app would while results load.
    state.loading = true;
    render();
    setTimeout(() => { state.loading = false; render({ keepScroll: true }); done(); }, 700);
  },

  /* Customer */
  "post-job": (el) => { setRole("homeowner"); startPost({ postCategory: el.dataset.id || state.category || "" }); },
  book: (el) => startPost({ inviteId: pastPros().includes(el.dataset.id) ? el.dataset.id : null, postCategory: workerById(el.dataset.id)?.category }),
  hire: (el) => { const [jobId, workerId] = el.dataset.id.split(":"); openSheet(hireSheet(jobById(jobId), workerId)); },
  "confirm-hire": (el) => {
    const [jobId, workerId] = el.dataset.id.split(":");
    closeSheet();
    attempt(async () => {
      await API.hire(jobId, workerId);
      render({ keepScroll: true });
      showToast(`You hired ${firstName(workerById(workerId).name)}. Your gate code is ready.`);
    });
  },
  "code-matches": (el) => attempt(async () => {
    await API.setStage(el.dataset.id, "working");
    render({ keepScroll: true });
    showToast("Code matched. The job is in progress.");
  }),
  "answer-change": (el) => {
    const [jobId, answer] = el.dataset.id.split(":");
    attempt(async () => {
      await API.answerChange(jobId, answer === "yes");
      render({ keepScroll: true });
      showToast(answer === "yes" ? "New price approved" : "Price change declined. The original quote stands.");
    });
  },
  "confirm-pay": (el) => openSheet(paySheet(jobById(el.dataset.id))),
  "cancel-job": (el) => openSheet(cancelJobSheet(jobById(el.dataset.id))),
  "confirm-cancel": (el) => {
    closeSheet();
    attempt(async () => {
      await API.cancelJob(el.dataset.id);
      render({ keepScroll: true });
      showToast("Job cancelled");
    });
  },
  "verify-id": () => { state.afterVerify = null; state.verifying = 0; go("VerifyId"); },

  /* Pro */
  quote: (el) => openSheet(quoteSheet(jobById(el.dataset.id))),
  "decline-invite": (el) => attempt(async () => {
    await API.declineInvite(el.dataset.id);
    back();
    showToast("Declined. The customer can post it to other pros.");
  }),
  stage: (el) => {
    const [jobId, stage] = el.dataset.id.split(":");
    attempt(async () => {
      await API.setStage(jobId, stage);
      render({ keepScroll: true });
      showToast({ "on-the-way": "The customer knows you're on the way", arrived: "The customer knows you're at the gate", finished: "Marked finished. Collect your payment." }[stage] || "Updated");
    });
  },
  change: (el) => openSheet(changeSheet(jobById(el.dataset.id))),
  "rate-client": (el) => openSheet(rateClientSheet(jobById(el.dataset.id))),
  refund: (el) => attempt(async () => {
    const job = jobById(el.dataset.id);
    await API.claimRefund(job.id);
    render({ keepScroll: true });
    showToast(`${creditsLabel(job.offers[DB.me].credits)} back in your wallet`);
  }),
  "family-share": async (el) => {
    const text = share(jobById(el.dataset.id));
    try {
      if (navigator.share) await navigator.share({ title: "SugoBai job", text });
      else { await navigator.clipboard.writeText(text); showToast("Job details copied. Paste them to your family."); }
    } catch { /* closed the share sheet */ }
  },
  "share-profile": async () => {
    const w = myWorker();
    const text = `${w.name}, verified ${categoryById(w.category).trade.toLowerCase()} on SugoBai. Book me at sugobai-app.web.app`;
    try {
      if (navigator.share) await navigator.share({ title: "SugoBai", text });
      else { await navigator.clipboard.writeText(text); showToast("Copied. Paste it in your group chats."); }
    } catch { /* closed */ }
  },
  wallet: () => { closeSheet(); go("Wallet"); },
  buy: (el) => {
    const b = BUNDLES[Number(el.dataset.id)];
    pendingBuy = { key: "bundle", icon: "coins", title: `${b.credits} Sugo Credits`, sub: "Spend them on quotes", price: b.price, run: () => API.buyCredits(b), done: `Added ${b.credits} credits` };
    openSheet(checkoutSheet(pendingBuy));
  },
  spotlight: () => {
    const area = myWorker().area;
    pendingBuy = { key: "spotlight", icon: "megaphone", title: "Barangay Spotlight", sub: `${SPOTLIGHT.days} days in ${area}, marked Promoted`, price: SPOTLIGHT.price, run: () => API.buySpotlight(), done: `You're Promoted in ${area} for ${SPOTLIGHT.days} days` };
    openSheet(checkoutSheet(pendingBuy));
  },
  "confirm-buy": (el) => {
    if (!pendingBuy) return;
    const item = pendingBuy;
    el.disabled = true;
    el.textContent = "Paying…";
    setTimeout(() => attempt(async () => {
      await item.run();
      pendingBuy = null;
      closeSheet();
      render({ keepScroll: true });
      showToast(item.done);
    }), 900);
  },

  /* Applying as a pro */
  "apply-start": () => { applyDraft().step = 1; render(); },
  "apply-back": () => {
    const a = applyDraft();
    if (a.step > 0) { a.step -= 1; render(); } else { state.apply = null; back(); }
  },
  "join-call": () => go("Call", { callStep: 0 }),
  "call-next": () => {
    if (state.callStep < CALL_SCRIPT.length - 1) { state.callStep += 1; render(); return; }
    attempt(async () => {
      await API.approveWorker();
      drafts = {};
      state.stack = [];
      go("Approved");
    });
  },
  "call-leave": () => { state.view = DB.preview ? "Application" : "Home"; render(); showToast("You left the call. Join again when you're ready."); },
  "approved-done": () => { DB.approvedPreview = null; setRole("worker"); state.stack = []; state.jobsTab = "new"; go("Home"); },
  "preview-apply": () => { state.apply = null; go("Apply"); },

  /* Account */
  "switch-role": switchRole,
  "my-profile": () => go("Worker", { workerId: DB.me, workerTab: "About" }),
  "edit-profile": () => go("EditProfile"),
  "edit-worker": () => go("WorkerEdit"),
  help: () => openSheet(helpSheet()),
  "open-messenger": () => { closeSheet(); showToast("Messenger help opens at launch. For now, report problems from the job screen."); },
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
  "delete-account": () => openSheet(deleteAccountSheet()),
  "confirm-delete-account": () => {
    closeSheet();
    attempt(async () => {
      await API.deleteAccount();
      if (DB.mode === "demo") return showToast("Demo account kept. In the app, this deletes your account.");
      setRole("homeowner");
      state.stack = [];
      state.view = "Welcome";
      render();
      showToast("Your account was deleted");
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
  if (!el || !appEl.contains(el) || el.matches("input[type=checkbox]") || !el.dataset.action) return;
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
const invalid = (message) => { throw Object.assign(new Error(message), { userMessage: message }); };

const FORMS = {
  search: (data) => go("Pros", { query: text(data, "q"), category: state.view === "Pros" ? state.category : "" }),
  "post-job": (data, form) => attempt(async () => {
    const invite = state.inviteId;
    const job = {
      title: text(data, "title"), category: text(data, "category"), details: text(data, "details"), area: text(data, "area"),
      budget: Number(data.get("budget")), day: text(data, "day"), window: text(data, "window"), invited: invite || null,
    };
    const id = await API.postJob(job, { address: text(data, "address") });
    state.stack = [];
    go("Job", { jobId: id });
    state.stack = [{ view: "Jobs" }];
    showToast(invite ? `Sent to ${firstName(workerById(invite).name)}` : "Posted. Nearby pros are being notified.");
  }, form),
  quote: (data, form) => attempt(async () => {
    const job = jobById(form.dataset.id);
    const items = readLines(form);
    if (!items.length) invalid("Add at least one line with a price.");
    await API.sendQuote(job.id, { items, total: sum(items), when: text(data, "when") });
    closeSheet();
    render({ keepScroll: true });
    showToast(`Quote sent to ${firstName(personById(job.clientId).name)}. ${creditsLabel(quoteCost(job))} used.`);
  }, form),
  change: (data, form) => attempt(async () => {
    const items = readLines(form);
    if (!items.length) invalid("Add at least one line with a price.");
    await API.proposeChange(form.dataset.id, { items, total: sum(items), reason: text(data, "reason") });
    closeSheet();
    render({ keepScroll: true });
    showToast("Sent. The customer approves it in the app.");
  }, form),
  pay: (data, form) => attempt(async () => {
    const job = jobById(form.dataset.id);
    await API.completeJob(job.id, { method: text(data, "method"), matched: data.get("matched") === "yes", stars: Number(data.get("stars")), text: text(data, "text") });
    closeSheet();
    render({ keepScroll: true });
    showToast(`Done. Your review is on ${firstName(personById(job.hired).name)}'s profile.`);
  }, form),
  "rate-client": (data, form) => attempt(async () => {
    await API.reviewClient(form.dataset.id, { stars: Number(data.get("stars")), text: text(data, "text") });
    closeSheet();
    render({ keepScroll: true });
    showToast("Rating posted");
  }, form),
  report: (data, form) => attempt(async () => {
    if (!data.get("reason")) invalid("Pick what happened.");
    await API.report(form.dataset.id, { reason: text(data, "reason"), details: text(data, "details") });
    closeSheet();
    showToast("Report sent. The SugoBai team will message you within 24 hours.");
  }, form),
  "verify-id": (data, form) => attempt(async () => {
    if (!drafts.idFront) invalid("Add a photo of the front of your ID.");
    if (!drafts.selfie) invalid("Add a selfie.");
    await API.verifyCustomer({ idType: text(data, "idType") });
    state.verifying = Date.now();
    render();
  }, form),
  apply: (data, form) => attempt(async () => {
    const a = applyDraft();
    const d = a.data;
    const step = Number(form.dataset.step);
    if (step === 1) {
      Object.assign(d, { category: text(data, "category"), services: data.getAll("services") });
      if (!d.services.length) invalid("Pick at least one service.");
    } else if (step === 2) {
      Object.assign(d, { area: text(data, "area"), travel: data.getAll("travel").filter((x) => x !== text(data, "area")), days: data.getAll("days"), hours: text(data, "hours") });
      if (!d.days.length) invalid("Pick the days you work.");
    } else if (step === 3) {
      Object.assign(d, { credTitle: text(data, "credTitle"), credNumber: text(data, "credNumber"), credValid: Number(data.get("credValid")) });
      if (!drafts.cert) invalid("Add a photo of your certificate.");
    } else if (step === 4) {
      Object.assign(d, { rate: Number(data.get("rate")), unit: text(data, "unit"), from: data.get("from") === "on", workTitles: [0, 1, 2].map((i) => text(data, `workTitle${i}`)) });
    } else if (step === 5) {
      d.idType = text(data, "idType");
      if (!drafts.idFront) invalid("Add a photo of the front of your ID.");
      if (!drafts.selfie) invalid("Add a selfie.");
    } else if (step === 6) {
      d.callSlot = text(data, "callSlot");
    } else if (step === 7) {
      const typed = text(data, "signature").toLowerCase().replace(/\s+/g, " ");
      if (typed !== me().name.toLowerCase().replace(/\s+/g, " ")) invalid(`Type your name exactly as on your account: ${me().name}`);
      await API.submitApplication({
        category: d.category, services: d.services, area: d.area, travel: d.travel, days: d.days, hours: d.hours,
        rate: d.rate, unit: d.unit, from: d.from, available: true,
        credential: { title: d.credTitle, number: d.credNumber, validUntil: d.credValid },
        work: [0, 1, 2].map((i) => ({ title: d.workTitles[i] || "Past job", photo: drafts[`work${i}`] || "" })).filter((w) => w.photo),
        verification: { idType: d.idType, callSlot: d.callSlot },
      });
      state.apply = null;
      state.stack = [];
      if (DB.preview) go("Application");
      else { setRole("worker"); go("Home"); }
      showToast("Submitted. We're checking your documents.");
      return;
    }
    a.step = step + 1;
    render();
  }, form),
  "worker-edit": (data, form) => attempt(async () => {
    const old = myWorker().work || [];
    const services = data.getAll("services");
    if (!services.length) invalid("Pick at least one service.");
    await API.saveWorkerProfile({
      services, area: text(data, "area"), travel: data.getAll("travel").filter((x) => x !== text(data, "area")), days: data.getAll("days"), hours: text(data, "hours"),
      rate: Number(data.get("rate")), unit: text(data, "unit"), from: data.get("from") === "on",
      work: [0, 1, 2].map((i) => ({ title: text(data, `workTitle${i}`) || "Past job", photo: drafts[`work${i}`] ?? old[i]?.photo ?? "" })).filter((w) => w.photo),
    });
    back();
    showToast("Pro profile saved");
  }, form),
  profile: (data, form) => attempt(async () => {
    const setup = !me();
    await API.saveProfile({ name: text(data, "name"), area: text(data, "area"), photo: drafts.avatar });
    if (setup) { state.stack = []; state.view = DB.intent === "work" ? "Apply" : "Home"; render(); }
    else { back(); showToast("Profile saved"); }
  }, form),
  "sign-in": (data, form) => attempt(() => API.signIn(text(data, "email"), String(data.get("password"))), form),
  "sign-up": (data, form) => attempt(() => {
    DB.intent = text(data, "intent");
    return API.signUp({ name: text(data, "name"), email: text(data, "email"), password: String(data.get("password")), area: text(data, "area") });
  }, form),
};

// Android back button (wired up by the app build).
window.handleBack = () => {
  if (sheetRoot.innerHTML) { closeSheet(); return true; }
  if (rendered === "Apply") { ACTIONS["apply-back"](); return true; }
  if (rendered === "Call" || rendered === "Approved") return true;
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
