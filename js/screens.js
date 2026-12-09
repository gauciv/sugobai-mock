// One function per screen. Screens only render content from DB and state; the shell is in index.html.
// Job screens are in js/jobs.js; pro onboarding, ID checks and credits in js/onboard.js.
const SCREENS = {};

const MASCOT = "assets/sugobai-mark-256.webp";
const TAGLINE = "Guba sa balay? Sugo lang, Bai!";

function searchForm(placeholder = "Try “tulo sa gripo” or “ceiling fan”") {
  return `<form class="search" role="search" data-form="search">
    ${icon("magnifying-glass")}
    <input name="q" type="search" value="${esc(state.query)}" placeholder="${esc(placeholder)}" aria-label="Search pros and services" enterkeyhint="search" />
  </form>`;
}

// Verified pros only. Promoted first (at most 3 per barangay), then closest, then best rated.
// The account holder never shows up in their own results.
function rankedWorkers({ category = "", query = "", filters = {} } = {}) {
  const q = query.toLowerCase();
  const from = homeArea();
  const list = Object.values(DB.workers).filter((w) => {
    if (w.id === DB.me || !w.idVerified) return false;
    const cat = categoryById(w.category);
    const s = workerStats(w);
    if (category && w.category !== category) return false;
    if (filters.today && !w.available) return false;
    if (filters.top && !(s.rating >= 4.8)) return false;
    if (filters.near && ![w.area, ...(w.travel || [])].includes(from)) return false;
    if (q && !`${w.name} ${cat.label} ${cat.trade} ${cat.bisaya} ${w.area} ${(w.services || []).join(" ")} ${(w.work || []).map((x) => x.title).join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const promoted = list.filter((w) => isPromoted(w) && w.area === from).slice(0, SPOTLIGHT.perArea);
  const rest = list.filter((w) => !promoted.includes(w))
    .sort((a, b) => distanceKm(from, a.area) - distanceKm(from, b.area) || (workerStats(b).rating ?? 0) - (workerStats(a).rating ?? 0));
  return [...promoted, ...rest];
}

// The orange slab: the one loud thing in the app. Home in both modes.
function slab({ area, areaLabel, title, below = "", end = "" }) {
  return `<header class="slab">
    <div class="slab-top">
      <span class="wordmark">SugoBai</span>
      ${end}
      <button class="area-button" type="button" data-action="area" aria-label="Change barangay, currently ${esc(area)}">
        ${icon("map-pin", "icon-sm")}<span>${esc(areaLabel)}</span>${icon("caret-down", "icon-sm")}
      </button>
    </div>
    <img class="slab-mascot" src="${MASCOT}" alt="" width="128" height="128" />
    <h1 class="slab-title">${esc(title)}</h1>
    ${below}
  </header>`;
}

/* ---------- Home ---------- */
SCREENS.Home = () => {
  if (state.role === "worker") return workerHome();
  const area = homeArea();
  const all = rankedWorkers();
  const board = CATEGORIES.map((c) => {
    const pros = all.filter((w) => w.category === c.id);
    const low = pros.length ? Math.min(...pros.map((w) => w.rate)) : 0;
    return `<button class="trade" type="button" data-action="category" data-id="${esc(c.id)}">
      <span class="trade-icon">${icon(c.icon)}</span>
      <span class="trade-text"><b>${c.label}</b><span lang="ceb">${c.bisaya}</span><span class="trade-from">${pros.length ? `from ${money(low)}` : "No pros yet"}</span></span>
    </button>`;
  }).join("");
  // A job in progress comes first: it's what the customer opens the app for.
  const live = DB.jobs.filter((j) => j.clientId === DB.me && (j.status === "Hired" || (j.status === "Open" && quoteCount(j))));
  return `
    ${slab({ area, areaLabel: area, title: `What needs fixing, ${firstName(me().name)}?`, below: searchForm() })}
    <nav class="trades" aria-label="Services">${board}</nav>
    ${live.length ? `<section class="section">${sectionHead("Your jobs")}${live.slice(0, 2).map(customerJobSlip).join("")}</section>` : ""}
    <section class="section">
      ${sectionHead("Verified pros near you", all.length > 3 ? `<button class="btn btn-ghost" type="button" data-action="all-pros">See all</button>` : "")}
      ${state.loading ? skeletonList(2) : all.length ? proList(all.slice(0, 3), area)
        : emptyState({ icon: "toolbox", title: "No verified pros yet", text: "Post the job anyway. Pros who finish verification nearby will see it and send quotes.", action: `<button class="btn btn-primary" type="button" data-action="post-job">${icon("plus")}Post a job</button>` })}
    </section>
    <p class="home-note">${icon("seal-check", "icon-sm")}Every pro on SugoBai showed a valid ID on a video call, and their TESDA or PRC credential was checked on the registry.</p>`;
};

/* ---------- Pro list and search ---------- */
SCREENS.Pros = () => {
  const cat = categoryById(state.category);
  const hasCat = !!state.category;
  const list = rankedWorkers({ category: state.category, query: state.query, filters: state.filters });
  const title = state.query ? "Search" : hasCat ? cat.plural : "Verified pros";
  const chip = (key, label, iconName) => `<button class="chip" type="button" data-action="filter" data-id="${key}" aria-pressed="${state.filters[key]}">${iconName ? icon(iconName) : ""}${label}</button>`;
  const anyFilter = Object.values(state.filters).some(Boolean);
  const count = `${list.length} ${list.length === 1 ? "pro" : "pros"}${state.query ? ` for “${esc(state.query)}”` : ""} near ${esc(homeArea())}`;
  return `
    ${navHeader({ title: esc(title) })}
    ${searchForm(hasCat ? `Search ${cat.plural.toLowerCase()}` : "Search pros and services")}
    <div class="chips pros-chips" role="group" aria-label="Filters">
      ${chip("near", "Covers my barangay", "map-pin")}${chip("today", "Available today")}${chip("top", "4.8+ rating", "star")}
    </div>
    <p class="pros-count">${count}</p>
    ${state.loading ? skeletonList(3) : list.length
      ? proList(list, homeArea())
      : emptyState({
        icon: "magnifying-glass",
        title: "No pros match",
        text: anyFilter ? "Try turning off a filter." : state.query ? "Try a different word, like “fan” or “tubo”." : "Post the job, and pros who join nearby can send quotes.",
        action: anyFilter ? `<button class="btn btn-secondary" type="button" data-action="clear-filters">Clear filters</button>`
          : `<button class="btn btn-primary" type="button" data-action="post-job">${icon("plus")}Post a job</button>`,
      })}`;
};

/* ---------- Pro profile ---------- */
function reviewItem({ person, sub, stars, text, action, id }) {
  return `<li class="review">
    <button class="review-head" type="button" data-action="${action}" data-id="${esc(id)}">${avatar(person, 36)}<span><b>${esc(person.name)}</b><span>${esc(sub)}</span></span></button>
    ${stars ? `<div class="review-stars" aria-label="${stars} out of 5 stars">${icon("star-fill", "icon-sm").repeat(stars)}</div>` : ""}
    <p>${esc(text)}</p>
  </li>`;
}

// What "verified" covers, spelled out where customers decide (proposal, section 11a).
function verifiedFacts(w) {
  const prc = w.credential?.title.includes("PRC");
  return `<ul class="checks">
    <li>${icon("check-circle")}<span><b>ID and face checked</b>${w.verification?.idType ? `${esc(w.verification.idType)}, on a video call` : "On a video call"}</span></li>
    ${w.credential ? `<li>${icon("check-circle")}<span><b>${esc(w.credential.title)}</b>Checked on the ${prc ? "PRC" : "TESDA"} registry, valid until ${esc(w.credential.validUntil)}</span></li>` : ""}
    <li>${icon("check-circle")}<span><b>Signed the SugoBai code of conduct</b>Ratings come only from finished jobs</span></li>
  </ul>`;
}

SCREENS.Worker = () => {
  const w = workerById(state.workerId);
  if (!w) return navHeader() + emptyState({ icon: "user", title: "Profile not found", text: "This pro may have closed their profile." });
  const cat = categoryById(w.category);
  const own = w.id === DB.me;
  const saved = DB.saved.includes(w.id);
  const work = (w.work || []).filter((x) => x.photo);
  const tabs = ["About", "Work", "Reviews"];
  const hiredBefore = pastPros().includes(w.id);

  let body;
  if (state.workerTab === "Work") {
    body = work.length
      ? `<div class="work-grid">${work.map((x) => `<figure><img src="${esc(x.photo)}" alt="" loading="lazy" /><figcaption>${esc(x.title)}</figcaption></figure>`).join("")}</div>`
      : `<p class="quiet">No photos of past work yet.</p>`;
  } else if (state.workerTab === "Reviews") {
    const list = DB.reviews.filter((r) => r.workerId === w.id);
    body = list.length
      ? `<p class="quiet">Only customers who finished a job with ${esc(firstName(w.name))} can rate them.</p><ul class="reviews">${list.map((r) => {
        const p = personById(r.clientId);
        return reviewItem({ person: p, sub: `${p.area}, ${fmtMonth(r.at)}`, stars: r.stars, text: r.text, action: "open-client", id: p.id });
      }).join("")}</ul>`
      : `<p class="quiet">No reviews yet. Reviews appear after a finished job.</p>`;
  } else {
    body = `${verifiedFacts(w)}
      ${sectionHead("Services")}
      <div class="chips chips-wrap">${(w.services || []).map((s) => `<span class="chip chip-static">${esc(s)}</span>`).join("")}</div>
      <dl class="facts">
        <div><dt>${icon("map-pin", "icon-sm")}Covers</dt><dd>${esc([w.area, ...(w.travel || [])].join(", "))}</dd></div>
        <div><dt>${icon("calendar-blank", "icon-sm")}Works</dt><dd>${esc(dayRange(w.days))}, ${esc(w.hours)}</dd></div>
        <div><dt>${icon("clock", "icon-sm")}Next available</dt><dd>${w.available ? "Today" : "Tomorrow"}</dd></div>
      </dl>`;
  }

  const end = own
    ? `<button class="icon-btn on-photo" type="button" data-action="edit-worker" aria-label="Edit pro profile">${icon("pencil-simple")}</button>`
    : saveButton(w, saved, "on-photo");
  return `
    <div class="cover ${work.length ? "" : "is-empty"}">
      ${work.length ? `<img src="${esc(work[0].photo)}" alt="${esc(work[0].title)}" />` : `<span class="cover-icon">${icon(cat.icon)}</span>`}
      ${navHeader({ cls: "on-cover", end }).replace('class="icon-btn"', 'class="icon-btn on-photo"')}
    </div>
    <section class="profile-id">
      ${avatar(w, 88, { verified: w.idVerified })}
      <h1>${esc(w.name)}</h1>
      <p>${esc(cat.trade)} (${esc(cat.bisaya)}) in ${esc(w.area)}${own ? "" : `, ${distanceKm(homeArea(), w.area)} km away`}</p>
      ${trustLine(w)}
      ${isPromoted(w) ? `<span class="promoted">Promoted</span>` : ""}
    </section>
    <div class="tabs" role="tablist" aria-label="Profile sections">
      ${tabs.map((t) => `<button type="button" role="tab" aria-selected="${state.workerTab === t}" data-action="worker-tab" data-id="${t}">${t}</button>`).join("")}
    </div>
    <div class="profile-body" role="tabpanel">${body}</div>
    ${own ? `<p class="own-note">${icon("user", "icon-sm")}This is how customers see your profile.</p>` : `<div class="action-bar">
      ${priceTag(w, "is-bar")}
      <button class="btn btn-primary" type="button" data-action="book" data-id="${esc(w.id)}">${hiredBefore ? "Book again" : "Request a quote"}</button>
    </div>`}`;
};

// "Mon to Sat", or a list when the days aren't in a row.
function dayRange(days = []) {
  const idx = days.map((d) => DAYS.indexOf(d)).sort((a, b) => a - b);
  if (idx.length === 7) return "Every day";
  const run = idx.length > 2 && idx.every((d, i) => i === 0 || d === idx[i - 1] + 1);
  return run ? `${DAYS[idx[0]]} to ${DAYS[idx.at(-1)]}` : idx.map((d) => DAYS[d]).join(", ");
}

/* ---------- Customer profile, as pros see it ---------- */
SCREENS.Client = () => {
  const c = personById(state.clientId);
  const s = clientStats(c);
  const open = DB.jobs.filter((j) => j.clientId === c.id && j.status === "Open" && !j.invited);
  const reviews = DB.clientReviews.filter((r) => r.clientId === c.id);
  return `
    ${navHeader()}
    <section class="client-head">
      ${avatar(c, 72, { verified: c.idVerified })}
      <div>
        <span class="client-role">${icon("house", "icon-sm")}Customer</span>
        <h1>${esc(c.name)}</h1>
        <p>${esc(c.area)}${c.since ? `, on SugoBai since ${esc(c.since)}` : ""}</p>
      </div>
    </section>
    <div class="facts-row">
      ${s.rating != null ? `<span>${icon("star-fill", "icon-sm")}<b>${s.rating.toFixed(1)}</b> from pros</span>` : ""}
      <span>${icon("check-circle", "icon-sm")}<b>${s.hires}</b> ${s.hires === 1 ? "pro" : "pros"} hired</span>
      ${c.idVerified ? `<span class="trust-verified">${icon("seal-check", "icon-sm")}ID verified</span>` : ""}
    </div>
    ${state.role === "worker" && open.length ? `<section class="section">
      ${sectionHead("Open jobs")}
      ${open.map((job) => workerJobSlip(job)).join("")}
    </section>` : ""}
    <section class="section">
      ${sectionHead("What pros say")}
      ${reviews.length ? `<ul class="reviews">${reviews.map((r) => {
        const w = workerById(r.workerId) || personById(r.workerId);
        return reviewItem({ person: w, sub: `${categoryById(w.category).trade}, ${fmtMonth(r.at)}`, stars: r.stars, text: r.text, action: "open-worker", id: w.id });
      }).join("")}</ul>` : `<p class="quiet">No reviews from pros yet.</p>`}
    </section>`;
};

/* ---------- Activity: what happened on your jobs (replaces chat, proposal v1) ---------- */
function activityFeed() {
  const items = [];
  const add = (at, iconName, text, action, id, mine = false) => { if (typeof at === "number") items.push({ at, icon: iconName, text, action, id, key: `${action}:${id}:${at}`, mine }); };
  const name = (id) => esc(firstName(personById(id).name));
  const title = (j) => `“${esc(j.title)}”`;
  const asPro = state.role === "worker";
  for (const j of DB.jobs) {
    const t = j.times || {};
    if (j.clientId === DB.me) {
      if (asPro) continue;
      for (const [wid, q] of Object.entries(j.offers || {})) add(q.at, "paper-plane-right", `<b>${name(wid)}</b> sent a quote for ${title(j)}: ${money(q.total)}`, "open-job", j.id);
      if (j.hired) {
        add(t["on-the-way"], "person-simple-walk", `<b>${name(j.hired)}</b> is on the way`, "open-job", j.id);
        add(t.arrived, "lock-simple", `<b>${name(j.hired)}</b> is at your gate. Ask them to say the code.`, "open-job", j.id);
        add(t.finished, "flag-checkered", `<b>${name(j.hired)}</b> finished ${title(j)}. Confirm and pay.`, "open-job", j.id);
        if (j.change) add(j.change.at, "list-checks", `<b>${name(j.hired)}</b> asked to change the quote to ${money(j.change.total)}`, "open-job", j.id);
      }
      if (j.status === "Declined") add(j.createdAt, "x", `${name(j.invited)} can't take ${title(j)}`, "open-job", j.id);
    } else if (asPro && (j.hired === DB.me || j.offers?.[DB.me] || j.invited === DB.me)) {
      if (j.invited === DB.me) add(j.createdAt, "arrow-counter-clockwise", `<b>${name(j.clientId)}</b> asked you to quote ${title(j)}`, "open-job", j.id);
      if (j.hired === DB.me) {
        add(t.hired, "check-circle", `<b>${name(j.clientId)}</b> hired you for ${title(j)}`, "open-job", j.id);
        add(t.working, "lock-simple", `<b>${name(j.clientId)}</b> confirmed your gate code`, "open-job", j.id);
        add(t.done, "coins", `<b>${name(j.clientId)}</b> paid ${money(j.payment?.total ?? agreedPrice(j))} by ${esc(j.payment?.method || "cash")}`, "open-job", j.id);
      } else if (j.hired && j.offers?.[DB.me]) add(t.hired, "user", `${name(j.clientId)} hired another pro for ${title(j)}`, "open-job", j.id);
      if (j.status === "Cancelled") add(t.cancelled, "x", `${name(j.clientId)} cancelled ${title(j)}`, "open-job", j.id);
    }
  }
  for (const r of DB.reviews) if (asPro && r.workerId === DB.me) add(r.at, "star", `<b>${name(r.clientId)}</b> rated you ${r.stars} ${r.stars === 1 ? "star" : "stars"}`, "open-job", r.jobId);
  for (const r of DB.clientReviews) if (!asPro && r.clientId === DB.me) add(r.at, "star", `<b>${name(r.workerId)}</b> rated you ${r.stars} ${r.stars === 1 ? "star" : "stars"} as a customer`, "open-job", r.jobId);
  if (asPro) for (const e of DB.wallet.entries) if (e.kind !== "quote") add(e.at, "coins", `${esc(e.label)}${e.credits ? `: ${e.credits > 0 ? "+" : ""}${creditsLabel(e.credits)}` : ""}`, "wallet", "", true);
  if (asPro && myWorker()?.idVerified) {
    for (const j of myWorkerJobs().fresh) if (Date.now() - j.createdAt < DAY) add(j.createdAt, categoryById(j.category).icon, `New job near you: ${title(j)} in ${esc(j.area)}`, "open-job", j.id);
  }
  return items.sort((a, b) => b.at - a.at);
}

SCREENS.Activity = () => {
  const items = activityFeed();
  const seen = activitySeen();
  if (!items.length) {
    return `${pageHeader("Activity")}${emptyState({ icon: "list-checks", title: "Nothing yet", text: state.role === "worker" ? "New jobs near you, and what customers do with your quotes, show up here." : "Quotes, arrivals and payments on your jobs show up here." })}`;
  }
  return `${pageHeader("Activity")}<div class="list list-bleed">${items.slice(0, 60).map((e) => row({
    lead: rowIcon(e.icon, e.at > seen && !e.mine ? "is-accent" : ""),
    top: `<span class="row-top"><span class="row-text">${e.text}</span><span class="row-end">${esc(fmtWhen(e.at))}</span></span>`,
    action: e.action, id: e.id, cls: e.at > seen && !e.mine ? "is-unread" : "",
  })).join("")}</div>
  <p class="quiet center">${icon("chat-circle", "icon-sm")}Need help with a job? <button class="link" type="button" data-action="help">Message us on Messenger</button></p>`;
};

/* ---------- Profile tab ---------- */
SCREENS.Profile = () => {
  const worker = state.role === "worker";
  const user = me();
  const self = myWorker();
  const sub = worker ? `${categoryById(self.category).trade} in ${self.area}` : `Customer in ${user.area}`;
  const head = `<div class="account">
      ${avatar(user, 72, { verified: user.idVerified })}
      <div class="account-name"><h2>${esc(user.name)}</h2><p>${esc(sub)}</p></div>
      <button class="icon-btn icon-btn-outline" type="button" data-action="edit-profile" aria-label="Edit your name, photo and barangay">${icon("pencil-simple")}</button>
    </div>
    ${worker ? `<div class="account-trust">${trustLine(self)}</div>` : ""}`;

  const idRow = user.idVerified
    ? row({ lead: rowIcon("seal-check", "is-trust"), title: "ID verified", meta: esc(user.verification?.idType || "Valid ID") })
    : row({ lead: rowIcon("identification-card", "is-accent"), title: "Verify your ID", meta: "Needed before your first request", end: chevron(), action: "verify-id" });
  const rows = worker
    ? [
      row({ lead: rowIcon("coins", "is-accent"), title: "Sugo Credits", meta: `${creditsLabel(DB.wallet.balance)}${isPromoted(self) ? `, Promoted until ${fmtDate(self.spotlightUntil)}` : ""}`, end: chevron(), action: "wallet" }),
      row({ lead: rowIcon("user"), title: "View my public profile", meta: "What customers see", end: chevron(), action: "my-profile" }),
      row({ lead: rowIcon("toolbox"), title: "Edit pro profile", meta: "Services, barangays, rate and photos", end: chevron(), action: "edit-worker" }),
      row({ lead: rowIcon("paper-plane-right"), title: "Share my profile", meta: "Post it in the groups you already use", end: chevron(), action: "share-profile" }),
      row({ lead: rowIcon("arrows-left-right"), title: "Switch to customer mode", meta: "Book pros for your own home", end: chevron(), action: "switch-role" }),
      ...(DB.mode === "demo" ? [row({ lead: rowIcon("identification-card"), title: "Preview pro sign-up", meta: "The verification a new pro goes through", end: chevron(), action: "preview-apply" })] : []),
    ]
    : [
      idRow,
      row({ lead: rowIcon("map-pin"), title: "Your barangay", meta: esc(user.area), end: chevron(), action: "area" }),
      row({ lead: rowIcon("arrows-left-right"), title: self ? "Switch to pro mode" : "Work on SugoBai", meta: self ? "Find jobs and get hired near you" : "Apply as a verified pro", end: chevron(), action: "switch-role" }),
    ];
  const more = [
    row({ lead: rowIcon("chat-circle"), title: "Help", meta: "Message us on Messenger", end: chevron(), action: "help" }),
    ...(DB.mode === "live" ? [row({ lead: rowIcon("sign-out"), title: "Sign out", action: "sign-out" })] : []),
    row({ lead: rowIcon("trash"), title: "Delete account", meta: "Removes your profile and jobs", action: "delete-account", cls: "is-danger" }),
  ];

  const saved = DB.saved.map(workerById).filter(Boolean);
  const savedList = worker ? "" : `<section class="section">
      ${sectionHead("Saved pros")}
      ${saved.length
        ? `<div class="list">${saved.map((w) => row({
          lead: avatar(w, 44, { verified: w.idVerified }),
          title: esc(w.name),
          meta: `${esc(categoryById(w.category).trade)} in ${esc(w.area)}`,
          end: chevron(), action: "open-worker", id: w.id,
        })).join("")}</div>`
        : `<p class="quiet">Tap ${icon("heart", "icon-sm")} on a pro to keep them here.</p>`}
    </section>`;

  return `${pageHeader("Profile")}${head}<div class="list account-rows">${rows.join("")}</div>${savedList}
    <div class="list account-rows">${more.join("")}</div>
    <p class="fine">SugoBai v1.1. Phone numbers stay hidden. Your address is shown only to the pro you hire.</p>`;
};

/* ---------- Edit profile (also first-run setup in the app) ---------- */
SCREENS.EditProfile = () => {
  const user = me() || {};
  const setup = !me();
  return `
    ${setup ? pageHeader("Finish your profile", { sub: "Pros see your name, photo and barangay when you request a quote." }) : navHeader({ title: "Edit profile" })}
    <form class="form-screen" data-form="profile">
      <div class="photo-picker">${photoSlot("avatar", { src: user.photo, label: user.photo ? "Change photo" : "Add a photo", size: 320, cls: "is-avatar" })}</div>
      <label class="field">Full name<input name="name" required maxlength="60" autocomplete="name" value="${esc(user.name || "")}" /></label>
      <label class="field">Your barangay<select name="area">${areaOptions(user.area || "Tejero")}</select></label>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">${setup ? "Continue" : "Save changes"}</button>
    </form>`;
};

/* ---------- Sign in (Android app only) ---------- */
SCREENS.Splash = () => `<div class="splash"><img src="${MASCOT}" alt="SugoBai" width="112" height="112" /><span class="role-switch-bar"></span></div>`;

SCREENS.Welcome = () => `
  <div class="welcome">
    <img class="welcome-mascot" src="${MASCOT}" alt="" width="176" height="176" />
    <h1 class="welcome-mark">SugoBai</h1>
    <p class="welcome-tag" lang="ceb">${TAGLINE}</p>
    <p>Verified plumbers, electricians and carpenters near CTU, with the full price before anyone comes over.</p>
    <div class="welcome-actions">
      <button class="btn btn-ink btn-block" type="button" data-action="go" data-id="SignUp">Create an account</button>
      <button class="btn btn-outline-ink btn-block" type="button" data-action="go" data-id="SignIn">Sign in</button>
    </div>
  </div>`;

SCREENS.SignIn = () => `
  ${navHeader()}
  ${pageHeader("Sign in")}
  <form class="form-screen" data-form="sign-in">
    <label class="field">Email<input name="email" type="email" required autocomplete="email" inputmode="email" /></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="current-password" minlength="6" /></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Sign in</button>
    <button class="btn btn-ghost btn-block" type="button" data-action="reset-password">Forgot your password?</button>
  </form>`;

SCREENS.SignUp = () => `
  ${navHeader()}
  ${pageHeader("Create an account", { sub: "Free for customers. Pros pay only when they send a quote." })}
  <form class="form-screen" data-form="sign-up">
    ${fieldset("What brings you here?", optionGrid("intent", [{ value: "hire", label: "I need a pro", icon: "house" }, { value: "work", label: "I'm a pro", icon: "toolbox" }], "hire", { cols: 2 }))}
    <label class="field">Full name<input name="name" required maxlength="60" autocomplete="name" /></label>
    <label class="field">Email<input name="email" type="email" required autocomplete="email" inputmode="email" /></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="new-password" minlength="6" placeholder="At least 6 characters" /></label>
    <label class="field">Your barangay<select name="area">${areaOptions("Tejero")}</select></label>
    <p class="fine">By creating an account you agree to the SugoBai terms and privacy notice. We never show your phone number or email to other users.</p>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Create account</button>
  </form>`;

/* ---------- Sheets ---------- */
function areaSheet() {
  const asWorker = state.role === "worker";
  const current = asWorker ? workArea() : homeArea();
  return sheet(asWorker ? "Where you're based" : "Your barangay", `<p class="sheet-text">SugoBai is open in 5 barangays near CTU Main. More open once enough pros are verified there.</p>
    <div class="list list-compact">${Object.keys(AREAS).map((area) => row({
    lead: rowIcon("map-pin"),
    title: esc(area),
    end: area === current ? `<span class="row-end row-check">${icon("check")}</span>` : "",
    action: "set-area", id: area,
  })).join("")}</div>`);
}

function helpSheet() {
  return sheet("Help", `<p class="sheet-text">Message the SugoBai team on Facebook Messenger. We answer from 8 AM to 8 PM, every day.</p>
    <div class="list list-compact">
      ${row({ lead: rowIcon("chat-circle", "is-accent"), title: "Message SugoBai", meta: "Facebook Messenger", end: chevron(), action: "open-messenger" })}
      ${row({ lead: rowIcon("warning-circle"), title: "Report a problem with a job", meta: "Open the job, then tap Report", end: "" })}
    </div>`);
}

function signOutSheet() {
  return sheet("Sign out?", `<p class="sheet-text">You'll need your email and password to sign back in.</p>
    <div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="close-sheet">Cancel</button>
      <button class="btn btn-danger" type="button" data-action="confirm-sign-out">${icon("sign-out")}Sign out</button>
    </div>`);
}

function deleteAccountSheet() {
  return sheet("Delete your account?", `<p class="sheet-text">Your profile, pro profile and open jobs are removed from SugoBai. Finished jobs stay in the other person's history without your name. This can't be undone.</p>
    ${DB.mode === "demo" ? `<p class="sheet-text">This is the web demo, so nothing will be deleted.</p>` : ""}
    <div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="close-sheet">Keep account</button>
      <button class="btn btn-danger" type="button" data-action="confirm-delete-account">${icon("trash")}Delete</button>
    </div>`);
}
