// One function per screen. Screens only render content from DB and state; the shell is in index.html.
const SCREENS = {};

const MASCOT = "assets/sugobai-mark-256.webp";

function searchForm(placeholder = "Try “leaking sink” or “aircon”") {
  return `<form class="search" role="search" data-form="search">
    ${icon("magnifying-glass")}
    <input name="q" type="search" value="${esc(state.query)}" placeholder="${esc(placeholder)}" aria-label="Search pros and services" enterkeyhint="search" />
  </form>`;
}

// Closest first, then best rated. The account holder never shows up in their own results.
function rankedWorkers({ category = "", query = "", filters = {} } = {}) {
  const q = query.toLowerCase();
  const from = homeArea();
  return Object.values(DB.workers).filter((w) => {
    if (w.id === DB.me) return false;
    const cat = categoryById(w.category);
    const s = workerStats(w);
    if (category && w.category !== category) return false;
    if (filters.verified && !w.idVerified) return false;
    if (filters.today && !w.available) return false;
    if (filters.top && !(s.rating >= 4.8)) return false;
    if (q && !`${w.name} ${cat.label} ${cat.trade} ${w.area} ${w.about} ${(w.work || []).map((x) => x.title).join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => distanceKm(from, a.area) - distanceKm(from, b.area) || (workerStats(b).rating ?? 0) - (workerStats(a).rating ?? 0));
}

// The orange slab: the one loud thing in the app. Home in both modes, and the welcome screen.
function slab({ area, areaLabel, title, below = "" }) {
  return `<header class="slab">
    <div class="slab-top">
      <span class="wordmark">SugoBai</span>
      <button class="area-button" type="button" data-action="area" aria-label="Change area, currently ${esc(area)}">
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
      <span class="trade-text"><b>${c.label}</b><span>${pros.length ? `from ${money(low)}` : "No pros yet"}</span></span>
    </button>`;
  }).join("");
  return `
    ${slab({ area, areaLabel: area, title: `What needs fixing, ${firstName(me().name)}?`, below: searchForm() })}
    <nav class="trades" aria-label="Services">${board}</nav>
    <section class="section">
      ${sectionHead("Pros near you", all.length > 3 ? `<button class="btn btn-ghost" type="button" data-action="all-pros">See all</button>` : "")}
      ${state.loading ? skeletonList(2) : all.length ? proList(all.slice(0, 3), area)
        : emptyState({ icon: "toolbox", title: "No pros on SugoBai yet", text: "Post the job anyway. Pros who join nearby will see it and send offers.", action: `<button class="btn btn-primary" type="button" data-action="post-job">${icon("plus")}Post a job</button>` })}
    </section>`;
};

/* ---------- Pro list and search ---------- */
SCREENS.Pros = () => {
  const cat = categoryById(state.category);
  const list = rankedWorkers({ category: state.category, query: state.query, filters: state.filters });
  const title = state.query ? "Search" : cat ? cat.plural : "Pros near you";
  const chip = (key, label, iconName) => `<button class="chip" type="button" data-action="filter" data-id="${key}" aria-pressed="${state.filters[key]}">${iconName ? icon(iconName) : ""}${label}</button>`;
  const anyFilter = Object.values(state.filters).some(Boolean);
  const count = `${list.length} ${list.length === 1 ? "pro" : "pros"}${state.query ? ` for “${esc(state.query)}”` : ""} near ${esc(homeArea())}`;
  return `
    ${navHeader({ title: esc(title) })}
    ${searchForm(cat ? `Search ${cat.plural.toLowerCase()}` : "Search pros and services")}
    <div class="chips pros-chips" role="group" aria-label="Filters">
      ${chip("verified", "ID verified", "seal-check")}${chip("today", "Available today")}${chip("top", "4.8+ rating", "star")}
    </div>
    <p class="pros-count">${count}</p>
    ${state.loading ? skeletonList(3) : list.length
      ? proList(list, homeArea())
      : emptyState({
        icon: "magnifying-glass",
        title: "No pros match",
        text: anyFilter ? "Try turning off a filter." : state.query ? "Try a different word, like “fan” or “sink”." : "Post the job and pros who join nearby can send offers.",
        action: anyFilter ? `<button class="btn btn-secondary" type="button" data-action="clear-filters">Clear filters</button>`
          : `<button class="btn btn-primary" type="button" data-action="post-job">${icon("plus")}Post a job</button>`,
      })}`;
};

/* ---------- Worker profile ---------- */
function reviewItem({ person, sub, stars, text, action, id }) {
  return `<li class="review">
    <button class="review-head" type="button" data-action="${action}" data-id="${id}">${avatar(person, 36)}<span><b>${esc(person.name)}</b><span>${esc(sub)}</span></span></button>
    ${stars ? `<div class="review-stars" aria-label="${stars} out of 5 stars">${icon("star-fill", "icon-sm").repeat(stars)}</div>` : ""}
    <p>${esc(text)}</p>
  </li>`;
}

SCREENS.Worker = () => {
  const w = workerById(state.workerId);
  if (!w) return navHeader() + emptyState({ icon: "user", title: "Profile not found", text: "This pro may have closed their worker profile." });
  const cat = categoryById(w.category);
  const own = w.id === DB.me;
  const saved = DB.saved.includes(w.id);
  const work = (w.work || []).filter((x) => x.photo);
  const tabs = ["About", "Work", "Reviews"];

  let body;
  if (state.workerTab === "Work") {
    body = work.length
      ? `<div class="work-grid">${work.map((x) => `<figure><img src="${esc(x.photo)}" alt="" loading="lazy" /><figcaption>${esc(x.title)}</figcaption></figure>`).join("")}</div>`
      : `<p class="quiet">No photos of past work yet.</p>`;
  } else if (state.workerTab === "Reviews") {
    const list = DB.reviews.filter((r) => r.workerId === w.id);
    body = list.length
      ? `<ul class="reviews">${list.map((r) => {
        const p = personById(r.clientId);
        return reviewItem({ person: p, sub: `${p.area}, ${fmtMonth(r.at)}`, stars: r.stars, text: r.text, action: "open-client", id: p.id });
      }).join("")}</ul>`
      : `<p class="quiet">No reviews yet. Reviews appear after a finished job.</p>`;
  } else {
    const cred = w.credential
      ? `<div class="credential">${rowIcon("certificate", "is-trust")}<div><b>${esc(w.credential.title)}</b><span>${esc(w.credential.issuer)}, ${esc(w.credential.year)}</span></div></div>`
      : "";
    body = `${w.about ? `<p class="about">${esc(w.about)}</p>` : ""}${cred}
      <dl class="facts">
        <div><dt>${icon("clock", "icon-sm")}Next available</dt><dd>${w.available ? "Today" : "Tomorrow"}</dd></div>
        <div><dt>${icon("calendar-blank", "icon-sm")}On SugoBai since</dt><dd>${esc(w.since)}</dd></div>
      </dl>`;
  }

  const end = own
    ? `<button class="icon-btn on-photo" type="button" data-action="edit-worker" aria-label="Edit worker profile">${icon("pencil-simple")}</button>`
    : saveButton(w, saved, "on-photo");
  return `
    <div class="cover ${work.length ? "" : "is-empty"}">
      ${work.length ? `<img src="${esc(work[0].photo)}" alt="${esc(work[0].title)}" />` : `<span class="cover-icon">${icon(cat.icon)}</span>`}
      ${navHeader({ cls: "on-cover", end }).replace('class="icon-btn"', 'class="icon-btn on-photo"')}
    </div>
    <section class="profile-id">
      ${avatar(w, 88, { verified: w.idVerified })}
      <h1>${esc(w.name)}</h1>
      <p>${esc(cat.trade)} in ${esc(w.area)}${own ? "" : `, ${distanceKm(homeArea(), w.area)} km away`}</p>
      ${trustLine(w)}
    </section>
    <div class="tabs" role="tablist" aria-label="Profile sections">
      ${tabs.map((t) => `<button type="button" role="tab" aria-selected="${state.workerTab === t}" data-action="worker-tab" data-id="${t}">${t}</button>`).join("")}
    </div>
    <div class="profile-body" role="tabpanel">${body}</div>
    ${own ? `<p class="own-note">${icon("user", "icon-sm")}This is how homeowners see your profile.</p>` : `<div class="action-bar">
      ${priceTag(w, "is-bar")}
      <button class="icon-btn icon-btn-outline" type="button" data-action="message" data-id="${esc(w.id)}" aria-label="Message ${esc(firstName(w.name))}">${icon("chat-circle")}</button>
      <button class="btn btn-primary" type="button" data-action="request" data-id="${esc(w.id)}">Request</button>
    </div>`}`;
};

/* ---------- Homeowner profile ---------- */
// Deliberately unlike the worker profile: no cover, tabs or hire bar. Pros see who's asking,
// how they treat pros, and what they need done right now.
SCREENS.Client = () => {
  const c = personById(state.clientId);
  const asWorker = state.role === "worker";
  const s = clientStats(c);
  const open = DB.jobs.filter((j) => j.clientId === c.id && j.status === "Open");
  const reviews = DB.clientReviews.filter((r) => r.clientId === c.id);
  return `
    ${navHeader()}
    <section class="client-head">
      ${avatar(c, 72, { verified: c.idVerified })}
      <div>
        <span class="client-role">${icon("house", "icon-sm")}Homeowner</span>
        <h1>${esc(c.name)}</h1>
        <p>${esc(c.area)}${c.since ? `, on SugoBai since ${esc(c.since)}` : ""}</p>
      </div>
    </section>
    <div class="facts-row">
      ${s.rating != null ? `<span>${icon("star-fill", "icon-sm")}<b>${s.rating.toFixed(1)}</b> from pros</span>` : ""}
      <span>${icon("check-circle", "icon-sm")}<b>${s.hires}</b> ${s.hires === 1 ? "pro" : "pros"} hired</span>
      ${c.idVerified ? `<span class="trust-verified">${icon("seal-check", "icon-sm")}ID verified</span>` : ""}
    </div>
    <section class="section">
      ${sectionHead("Open jobs")}
      ${open.length
        ? open.map((job) => workerJobSlip(job, { poster: false, canOffer: asWorker && job.category === myWorker()?.category })).join("")
        : `<p class="quiet">No open jobs right now.</p>`}
    </section>
    ${reviews.length ? `<section class="section">
      ${sectionHead("What pros say")}
      <ul class="reviews">${reviews.map((r) => {
        const w = workerById(r.workerId);
        return reviewItem({ person: w, sub: `${categoryById(w.category).trade}, ${fmtMonth(r.at)}`, text: r.text, action: "open-worker", id: w.id });
      }).join("")}</ul>
    </section>` : ""}
    ${asWorker && c.id !== DB.me ? `<div class="action-bar action-bar-single">
      <button class="btn btn-secondary" type="button" data-action="message-client" data-id="${esc(c.id)}">${icon("chat-circle")}Message ${esc(firstName(c.name))}</button>
    </div>` : ""}`;
};

/* ---------- Jobs ---------- */
const STATUS = {
  Open: ["Open", "badge-open"],
  Requested: ["Requested", "badge-neutral"],
  Hired: ["Hired", "badge-done"],
  Done: ["Done", "badge-neutral"],
  Declined: ["Declined", "badge-neutral"],
};
const WHEN_TEXT = { Today: "can start today", Tomorrow: "can start tomorrow", "This week": "can start this week" };

function badge(status) {
  const [label, cls] = STATUS[status] || [status, "badge-neutral"];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function slipMeta(job, from) {
  const cat = categoryById(job.category);
  const where = from ? `${esc(job.area)}, ${distanceKm(from, job.area)} km` : esc(job.area);
  return `<div class="slip-meta"><span>${icon(cat.icon, "icon-sm")}${cat.label}</span><span>${icon("map-pin", "icon-sm")}${where}</span></div>`;
}

function offerRow(job, w) {
  const t = job.offers[w.id];
  return `<div class="offer">
    <button class="offer-who" type="button" data-action="open-worker" data-id="${esc(w.id)}">
      ${avatar(w, 44, { verified: w.idVerified })}
      <span class="offer-body"><b>${esc(w.name)}</b>${trustLine(w, { jobs: false })}<span><b class="offer-price">${money(t.price)}</b>, ${esc(WHEN_TEXT[t.when] || t.when)}</span></span>
    </button>
    <button class="btn btn-secondary btn-sm" type="button" data-action="hire" data-id="${esc(job.id)}:${esc(w.id)}">Hire</button>
  </div>`;
}

// A job as a job-order slip: the job on top, a torn-off stub underneath for who's on it.
function homeownerJobSlip(job) {
  const hired = job.hired && personById(job.hired);
  const offers = Object.keys(job.offers || {}).map(workerById).filter(Boolean);
  const review = DB.reviews.find((r) => r.jobId === job.id);
  let stub;
  if (hired && job.status !== "Declined") {
    const note = { Requested: "Waiting for them to accept", Hired: "Hired. Message to set a schedule.", Done: review ? `Done. You gave ${review.stars} ${review.stars === 1 ? "star" : "stars"}.` : "Done" }[job.status];
    stub = `<div class="offer">
      <button class="offer-who" type="button" data-action="open-thread" data-id="${esc(threadIdFor(job.clientId, hired.id))}">
        ${avatar(hired, 44, { verified: hired.idVerified })}
        <span class="offer-body"><b>${esc(hired.name)}</b><span>${note}</span></span>
      </button>
      ${job.status === "Hired" ? `<button class="btn btn-secondary btn-sm" type="button" data-action="complete" data-id="${esc(job.id)}">Mark done</button>` : ""}
    </div>`;
  } else if (job.status === "Declined") {
    stub = `<p class="stub-label is-muted">${esc(firstName(hired?.name || "The pro"))} can't take this job. Delete it and post it to everyone instead.</p>`;
  } else if (offers.length) {
    stub = `<p class="stub-label">${offers.length} ${offers.length === 1 ? "offer" : "offers"}</p>${offers.map((w) => offerRow(job, w)).join("")}`;
  } else {
    stub = `<p class="stub-label is-muted">No offers yet. Nearby pros get notified when you post.</p>`;
  }
  return `<article class="slip">
    <div class="slip-top">${badge(job.status)}<span class="slip-time">${esc(fmtAgo(job.createdAt))}</span>
      ${job.status === "Done" ? "" : `<button class="icon-btn slip-delete" type="button" data-action="delete-job" data-id="${esc(job.id)}" aria-label="Delete ${esc(job.title)}">${icon("trash")}</button>`}
    </div>
    <h3 class="slip-title">${esc(job.title)}</h3>
    <div class="slip-line">${slipMeta(job)}<span class="slip-budget"><b>${money(job.budget)}</b><span>budget</span></span></div>
    <div class="slip-stub">${stub}</div>
  </article>`;
}

function workerJobSlip(job, { poster = true, canOffer = true } = {}) {
  const client = personById(job.clientId);
  const mine = job.hired === DB.me;
  const offered = job.offers?.[DB.me];
  let action = "";
  if (mine && job.status === "Requested") {
    action = `<div class="slip-actions">
      <button class="btn btn-secondary btn-sm" type="button" data-action="decline" data-id="${esc(job.id)}">Decline</button>
      <button class="btn btn-primary btn-sm" type="button" data-action="accept" data-id="${esc(job.id)}">Accept</button>
    </div>`;
  } else if (mine && job.status === "Done") {
    action = badge("Done");
  } else if (mine) {
    action = `<button class="btn btn-secondary btn-sm" type="button" data-action="message-client" data-id="${esc(client.id)}">${icon("chat-circle", "icon-sm")}Message ${esc(firstName(client.name))}</button>`;
  } else if (offered) {
    action = `<span class="badge badge-neutral">${icon("paper-plane-right")}Offer sent, ${money(offered.price)}</span>`;
  } else if (canOffer) {
    action = `<button class="btn btn-primary btn-sm" type="button" data-action="offer" data-id="${esc(job.id)}">Send offer</button>`;
  }
  return `<article class="slip">
    <div class="slip-top">
      ${poster ? `<button class="slip-poster" type="button" data-action="open-client" data-id="${esc(client.id)}">${avatar(client, 28)}<b>${esc(client.name)}</b></button>` : badge(job.status)}
      <span class="slip-time">${esc(fmtAgo(job.createdAt))}</span>
    </div>
    <h3 class="slip-title">${esc(job.title)}</h3>
    ${job.details ? `<p class="slip-details">${esc(job.details)}</p>` : ""}
    <div class="slip-line">${slipMeta(job, workArea())}</div>
    <div class="slip-stub slip-stub-end"><span class="slip-budget is-start"><b>${money(job.budget)}</b><span>${mine && job.status !== "Requested" ? `${job.status === "Done" ? "done for" : "hired by"} ${esc(firstName(client.name))}` : "budget"}</span></span>${action}</div>
  </article>`;
}

// Open jobs in the worker's trade, plus anything they've been asked to do or hired for. Closest first.
function workerJobs() {
  const self = myWorker();
  if (!self) return [];
  return DB.jobs
    .filter((j) => j.clientId !== DB.me && (j.hired === DB.me ? j.status !== "Declined" : j.category === self.category && j.status === "Open"))
    .sort((a, b) => distanceKm(self.area, a.area) - distanceKm(self.area, b.area));
}

// Worker-mode home: today's availability, new jobs to offer on, and offers waiting on a reply.
function workerHome() {
  const self = myWorker();
  const jobs = workerJobs();
  const asked = jobs.filter((j) => j.hired === DB.me && j.status === "Requested");
  const fresh = jobs.filter((j) => j.status === "Open" && !j.offers?.[DB.me]).slice(0, 3);
  const mine = DB.jobs.filter((j) => j.offers?.[DB.me] || (j.hired === DB.me && j.status !== "Requested"));
  const toggle = `<label class="switch">
      <input type="checkbox" data-action="availability" ${self.available ? "checked" : ""} />
      <span class="switch-track" aria-hidden="true"></span>
      <span>${self.available ? "Taking jobs today" : "Not taking jobs today"}</span>
    </label>`;
  return `
    ${slab({ area: self.area, areaLabel: `Working in ${self.area}`, title: `Ready for work, ${firstName(self.name)}?`, below: toggle })}
    ${asked.length ? `<section class="section">${sectionHead("Asked for you")}${asked.map((j) => workerJobSlip(j)).join("")}</section>` : ""}
    <section class="section">
      ${sectionHead(`New ${categoryById(self.category).label.toLowerCase()} jobs`, `<button class="btn btn-ghost" type="button" data-action="tab" data-tab="Jobs">See all</button>`)}
      ${state.loading ? skeletonList(2) : fresh.length ? fresh.map((job) => workerJobSlip(job)).join("") : `<p class="quiet">No new jobs nearby. They show up here as soon as they're posted.</p>`}
    </section>
    ${mine.length ? `<section class="section">
      ${sectionHead("Your offers")}
      <div class="list">${mine.map((job) => {
        const client = personById(job.clientId);
        const hired = job.hired === DB.me;
        return row({
          lead: avatar(client, 44),
          title: esc(job.title),
          meta: hired ? `${job.status === "Done" ? "Done for" : "Hired by"} ${esc(firstName(client.name))}`
            : job.hired ? `${esc(firstName(client.name))} hired someone else`
            : `${money(job.offers[DB.me].price)} to ${esc(firstName(client.name))}, waiting for a reply`,
          end: chevron(), action: "open-thread", id: threadIdFor(job.clientId, DB.me),
        });
      }).join("")}</div>
    </section>` : ""}`;
}

SCREENS.Jobs = () => {
  if (state.role === "worker") {
    const self = myWorker();
    const jobs = workerJobs();
    return `${pageHeader(`${categoryById(self.category).label} jobs`, { sub: `Near ${esc(self.area)}, closest first` })}
      ${state.loading ? skeletonList(3) : jobs.length ? jobs.map((job) => workerJobSlip(job)).join("") : emptyState({ icon: "briefcase", title: "No open jobs nearby", text: "New requests show up here as soon as they're posted." })}`;
  }
  const mine = DB.jobs.filter((j) => j.clientId === DB.me);
  const post = `<button class="btn btn-primary btn-sm" type="button" data-action="post-job">${icon("plus", "icon-sm")}Post a job</button>`;
  if (!mine.length) {
    return `${pageHeader("Your jobs")}
      ${emptyState({ icon: "briefcase", title: "No jobs yet", text: "Say what you need done and nearby pros will send you offers.", action: `<button class="btn btn-primary" type="button" data-action="post-job">${icon("plus")}Post a job</button>` })}`;
  }
  return `${pageHeader("Your jobs", { end: post })}${mine.map(homeownerJobSlip).join("")}`;
};

/* ---------- Inbox and thread ---------- */
// Homeowner mode shows chats with pros; worker mode shows chats with clients.
function visibleThreads() {
  const key = state.role === "worker" ? "workerId" : "clientId";
  return Object.values(DB.threads).filter((t) => t[key] === DB.me && t.last);
}
const counterpart = (t) => personById(state.role === "worker" ? t.clientId : t.workerId);

SCREENS.Inbox = () => {
  const threads = visibleThreads();
  if (!threads.length) {
    return `${pageHeader("Inbox")}${emptyState({
      icon: "chat-circle",
      title: "No messages yet",
      text: state.role === "worker" ? "Homeowners who message you will show up here." : "Message a pro from their profile to ask about price or schedule.",
      action: state.role === "worker" ? "" : `<button class="btn btn-secondary" type="button" data-action="all-pros">Find a pro</button>`,
    })}`;
  }
  return `${pageHeader("Inbox")}<div class="list list-bleed">${threads.map((t) => {
    const other = counterpart(t);
    const unread = t.unread?.[DB.me] && t.last.from !== DB.me;
    return row({
      lead: avatar(other, 48, { verified: !!workerById(other.id)?.idVerified && t.workerId === other.id }),
      top: `<span class="row-top"><span class="row-title">${esc(other.name)}</span><span class="row-end">${esc(fmtWhen(t.last.at))}</span></span>`,
      meta: `${unread ? `<span class="unread-dot"><span class="visually-hidden">New: </span></span>` : ""}${t.last.from === DB.me ? "You: " : ""}${esc(t.last.text)}`,
      action: "open-thread", id: t.id, cls: unread ? "is-unread" : "",
    });
  }).join("")}</div>`;
};

SCREENS.Thread = () => {
  const id = state.threadId;
  const [clientId, workerId] = id.split("__");
  const otherId = clientId === DB.me ? workerId : clientId;
  const other = personById(otherId);
  const isPro = otherId === workerId;
  const messages = DB.messages[id] || [];
  const sub = isPro ? (workerById(otherId)?.idVerified ? `<span class="trust-verified">ID verified</span>` : `<span>${esc(categoryById(workerById(otherId)?.category)?.trade || "Pro")}</span>`) : `<span>${esc(other.area)}</span>`;
  const title = `<span class="thread-title">${avatar(other, 36)}<span><b>${esc(other.name)}</b>${sub}</span></span>`;
  const end = `<button class="btn btn-ghost" type="button" data-action="${isPro ? "open-worker" : "open-client"}" data-id="${esc(other.id)}">Profile</button>`;
  return `
    ${navHeader({ title, end })}
    <div class="thread">
      ${messages.length ? "" : `<p class="thread-hint">Ask ${esc(firstName(other.name))} about price, schedule or what to prepare.</p>`}
      ${messages.map((m) => `<div class="bubble ${m.from === DB.me ? "mine" : ""}"><p>${esc(m.text)}</p><time>${esc(fmtWhen(m.at))}</time></div>`).join("")}
    </div>
    <form class="composer" data-form="message">
      <input name="text" autocomplete="off" maxlength="1000" placeholder="Message ${esc(firstName(other.name))}" aria-label="Message" enterkeyhint="send" />
      <button class="icon-btn composer-send" type="submit" aria-label="Send">${icon("paper-plane-right")}</button>
    </form>`;
};

/* ---------- Profile tab ---------- */
SCREENS.Profile = () => {
  const worker = state.role === "worker";
  const user = me();
  const self = myWorker();
  const sub = worker ? `${categoryById(self.category).trade} in ${self.area}` : `Homeowner in ${user.area}`;
  const head = `<div class="account">
      ${avatar(user, 72, { verified: user.idVerified })}
      <div class="account-name"><h2>${esc(user.name)}</h2><p>${esc(sub)}</p></div>
      <button class="icon-btn icon-btn-outline" type="button" data-action="edit-profile" aria-label="Edit your name, photo and area">${icon("pencil-simple")}</button>
    </div>
    ${worker ? `<div class="account-trust">${trustLine(self)}</div>` : ""}`;

  const rows = worker
    ? [
      row({ lead: rowIcon("user"), title: "View my public profile", meta: "What homeowners see", end: chevron(), action: "my-profile" }),
      row({ lead: rowIcon("toolbox"), title: "Edit worker profile", meta: "Trade, rate, about and photos", end: chevron(), action: "edit-worker" }),
      row({ lead: rowIcon("arrows-left-right"), title: "Switch to homeowner mode", meta: "Book pros for your own home", end: chevron(), action: "switch-role" }),
    ]
    : [
      row({ lead: rowIcon("map-pin"), title: "Your area", meta: `${esc(user.area)}, Cebu City`, end: chevron(), action: "area" }),
      row({ lead: rowIcon("arrows-left-right"), title: self ? "Switch to worker mode" : "Work on SugoBai", meta: self ? "Find jobs and get hired near you" : "Set up a worker profile and get hired", end: chevron(), action: "switch-role" }),
    ];
  if (DB.mode === "live") rows.push(row({ lead: rowIcon("sign-out"), title: "Sign out", end: "", action: "sign-out" }));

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

  return `${pageHeader("Profile")}${head}<div class="list account-rows">${rows.join("")}</div>${savedList}`;
};

/* ---------- Edit profile (also first-run setup in the app) ---------- */
function photoPicker(name, src, label, person) {
  return `<div class="photo-picker">
    <span class="photo-preview" data-preview="${name}">${src ? `<img src="${esc(src)}" alt="" />` : `<span class="avatar-initials">${esc(initials(person?.name || ""))}</span>`}</span>
    <label class="btn btn-secondary btn-sm">${icon("camera", "icon-sm")}${esc(label)}<input class="visually-hidden" type="file" accept="image/*" data-photo="${name}" data-size="320" /></label>
  </div>`;
}

SCREENS.EditProfile = () => {
  const user = me() || {};
  const setup = !me();
  return `
    ${setup ? pageHeader("Finish your profile", { sub: "Pros see your name, photo and area when you post a job." }) : navHeader({ title: "Edit profile" })}
    <form class="form-screen" data-form="profile">
      ${photoPicker("avatar", user.photo, user.photo ? "Change photo" : "Add a photo", user)}
      <label class="field">Full name<input name="name" required maxlength="60" autocomplete="name" value="${esc(user.name || "")}" /></label>
      <label class="field">Your area in Cebu City<select name="area">${areaOptions(user.area || "Lahug")}</select></label>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">${setup ? "Continue" : "Save changes"}</button>
    </form>`;
};

/* ---------- Worker profile setup and editing ---------- */
SCREENS.WorkerSetup = () => {
  const w = myWorker() || { category: "electrical", rate: "", unit: "visit", from: true, about: "", area: homeArea(), work: [], credential: null, available: true };
  const work = [0, 1, 2].map((i) => w.work?.[i] || { title: "", photo: "" });
  return `
    ${navHeader({ title: myWorker() ? "Edit worker profile" : "Work on SugoBai" })}
    <form class="form-screen" data-form="worker">
      ${myWorker() ? "" : `<p class="form-intro">Homeowners near you will see this profile when they look for help. You can change it anytime.</p>`}
      ${fieldset("Your trade", optionGrid("category", CATEGORIES.map((c) => ({ value: c.id, label: c.label, icon: c.icon })), w.category))}
      <div class="field-row">
        <label class="field">Your rate (₱)<input name="rate" type="number" inputmode="numeric" min="50" max="100000" step="10" required value="${esc(w.rate)}" placeholder="600" /></label>
        <label class="field">Per<select name="unit">${UNITS.map((u) => `<option ${u === w.unit ? "selected" : ""}>${u}</option>`).join("")}</select></label>
      </div>
      <label class="check"><input type="checkbox" name="from" ${w.from ? "checked" : ""} /><span>This is a starting price. Bigger jobs cost more.</span></label>
      <label class="field">Where you're based<select name="area">${areaOptions(w.area)}</select></label>
      <label class="field">About your work<textarea name="about" rows="4" maxlength="600" placeholder="What you do, how long you've done it, and what homeowners can expect.">${esc(w.about)}</textarea></label>
      ${fieldset("Photos of past work", `<p class="field-hint">Real photos of jobs you've finished. They're the first thing homeowners look at.</p>
        <div class="work-slots">${work.map((x, i) => `<div class="work-slot">
          <label class="work-photo" data-preview="work${i}">${x.photo ? `<img src="${esc(x.photo)}" alt="" />` : `<span>${icon("camera")}Add photo</span>`}
            <input class="visually-hidden" type="file" accept="image/*" data-photo="work${i}" data-size="720" aria-label="Photo ${i + 1}" /></label>
          <input name="workTitle${i}" maxlength="60" placeholder="What was the job?" value="${esc(x.title)}" aria-label="Caption for photo ${i + 1}" />
        </div>`).join("")}</div>`)}
      ${fieldset("TESDA certificate (optional)", `<div class="field-row field-row-wide">
        <input name="credTitle" maxlength="120" placeholder="Electrical Installation and Maintenance NC II" value="${esc(w.credential?.title || "")}" aria-label="Certificate title" />
        <input name="credYear" type="number" inputmode="numeric" min="1980" max="2100" placeholder="Year" value="${esc(w.credential?.year || "")}" aria-label="Year issued" />
      </div>`)}
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">${myWorker() ? "Save changes" : "Create worker profile"}</button>
    </form>`;
};

/* ---------- Sign in (Android app only) ---------- */
SCREENS.Splash = () => `<div class="splash"><img src="${MASCOT}" alt="SugoBai" width="112" height="112" /><span class="role-switch-bar"></span></div>`;

SCREENS.Welcome = () => `
  <div class="welcome">
    <img class="welcome-mascot" src="${MASCOT}" alt="" width="176" height="176" />
    <h1 class="welcome-mark">SugoBai</h1>
    <p>Trusted hands for home jobs in Cebu. Book a pro, or get hired for the work you do.</p>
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
  ${pageHeader("Create an account", { sub: "One account for both hiring pros and getting hired." })}
  <form class="form-screen" data-form="sign-up">
    <label class="field">Full name<input name="name" required maxlength="60" autocomplete="name" /></label>
    <label class="field">Email<input name="email" type="email" required autocomplete="email" inputmode="email" /></label>
    <label class="field">Password<input name="password" type="password" required autocomplete="new-password" minlength="6" placeholder="At least 6 characters" /></label>
    <label class="field">Your area in Cebu City<select name="area">${areaOptions("Lahug")}</select></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Create account</button>
  </form>`;

/* ---------- Sheets ---------- */
function areaSheet() {
  const asWorker = state.role === "worker";
  const current = asWorker ? workArea() : homeArea();
  return sheet(asWorker ? "Where you work" : "Your area in Cebu City", `<div class="list list-compact">${Object.keys(AREAS).map((area) => row({
    lead: rowIcon("map-pin"),
    title: esc(area),
    end: area === current ? `<span class="row-end row-check">${icon("check")}</span>` : "",
    action: "set-area", id: area,
  })).join("")}</div>`);
}

function deleteJobSheet(job) {
  const n = Object.keys(job.offers || {}).length;
  const hired = job.hired && personById(job.hired);
  const effect = hired && job.status !== "Declined" ? ` ${esc(firstName(hired.name))} will see that it's cancelled.`
    : n ? ` The ${n === 1 ? "offer" : `${n} offers`} on it will be declined.` : "";
  return sheet("Delete this job?", `<p class="sheet-text">“${esc(job.title)}” will be removed from SugoBai.${effect}</p>
    <div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="close-sheet">Keep job</button>
      <button class="btn btn-danger" type="button" data-action="confirm-delete" data-id="${esc(job.id)}">${icon("trash")}Delete</button>
    </div>`);
}

function offerSheet(job) {
  const client = personById(job.clientId);
  const cat = categoryById(job.category);
  const name = firstName(client.name);
  return sheet("Send an offer", `<form data-form="offer" data-id="${esc(job.id)}">
    <div class="sheet-job">${rowIcon(cat.icon, "is-accent")}<div><b>${esc(job.title)}</b><span>${esc(name)} in ${esc(job.area)}, budget ${money(job.budget)}</span></div></div>
    <label class="field">Your price (₱)<input name="price" type="number" inputmode="numeric" min="50" step="10" required value="${esc(job.budget)}" /></label>
    ${fieldset("When can you start?", optionGrid("when", WHEN, "Tomorrow"))}
    <label class="field">Message to ${esc(name)}<textarea name="note" rows="3" maxlength="500">Hi ${esc(name)}, I've done this kind of ${esc(cat.label.toLowerCase())} job many times. I'll bring my own tools.</textarea></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">${icon("paper-plane-right")}Send offer</button>
  </form>`);
}

function jobFields({ title = "", category = "electrical", details = "", budget = "", area = homeArea() } = {}, { pickCategory = true } = {}) {
  return `<label class="field">What do you need done?<input name="title" required maxlength="80" placeholder="Fix a leaking kitchen sink" value="${esc(title)}" /></label>
    ${pickCategory ? fieldset("Service", optionGrid("category", CATEGORIES.map((c) => ({ value: c.id, label: c.label, icon: c.icon })), category)) : `<input type="hidden" name="category" value="${category}" />`}
    <label class="field">Details<textarea name="details" rows="3" maxlength="500" placeholder="What's the problem, and when do you need it done?">${esc(details)}</textarea></label>
    <div class="field-row">
      <label class="field">Budget (₱)<input name="budget" type="number" inputmode="numeric" min="50" step="10" required placeholder="600" value="${esc(budget)}" /></label>
      <label class="field">Area<select name="area">${areaOptions(area)}</select></label>
    </div>
    <p class="form-error" role="alert"></p>`;
}

function postJobSheet() {
  return sheet("Post a job", `<form data-form="post-job">${jobFields({ category: state.category || "electrical" })}
    <button class="btn btn-primary btn-block" type="submit">Post job</button>
  </form>`);
}

function requestSheet(worker) {
  const cat = categoryById(worker.category);
  return sheet(`Request ${firstName(worker.name)}`, `<form data-form="request" data-id="${esc(worker.id)}">
    <p class="sheet-text">Only ${esc(firstName(worker.name))} gets this request. They can accept or decline.</p>
    ${jobFields({ title: `${cat.label} work`, category: worker.category, budget: worker.rate }, { pickCategory: false })}
    <button class="btn btn-primary btn-block" type="submit">Send request</button>
  </form>`);
}

function reviewSheet(job) {
  const w = personById(job.hired);
  return sheet("Mark as done", `<form data-form="review" data-id="${esc(job.id)}">
    <p class="sheet-text">How did ${esc(firstName(w.name))} do? Your review shows on their profile.</p>
    <fieldset class="field stars-field"><legend class="visually-hidden">Rating</legend>
      <div class="stars-input">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="stars" value="${n}" id="star-${n}" ${n === 5 ? "checked" : ""} required /><label for="star-${n}" aria-label="${n} ${n === 1 ? "star" : "stars"}">${icon("star-fill")}</label>`).join("")}</div>
    </fieldset>
    <label class="field">Review<textarea name="text" rows="3" maxlength="500" required placeholder="Was the work good? On time? Fair price?"></textarea></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Mark done and post review</button>
  </form>`);
}

function signOutSheet() {
  return sheet("Sign out?", `<p class="sheet-text">You'll need your email and password to sign back in.</p>
    <div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="close-sheet">Cancel</button>
      <button class="btn btn-danger" type="button" data-action="confirm-sign-out">${icon("sign-out")}Sign out</button>
    </div>`);
}
