// Jobs: the customer's and the pro's view of one job, from request to rating (APP-FLOWS.md, "One job").

const STATUS = {
  Open: ["Waiting for quotes", "badge-open"],
  Hired: ["Hired", "badge-done"],
  Done: ["Done", "badge-neutral"],
  Cancelled: ["Cancelled", "badge-neutral"],
  Declined: ["Declined", "badge-neutral"],
};
const WHEN_TEXT = { Today: "Can come today", Tomorrow: "Can come tomorrow", "This week": "Can come this week" };

function statusBadge(job) {
  const [label, cls] = job.status === "Hired" ? [stageOf(job).label, "badge-done"] : STATUS[job.status] || [job.status, "badge-neutral"];
  return badge(label, cls);
}

function jobMeta(job, from) {
  const cat = categoryById(job.category);
  const where = from && from !== job.area ? `${esc(job.area)}, ${distanceKm(from, job.area)} km` : esc(job.area);
  return `<div class="slip-meta"><span>${icon(cat.icon, "icon-sm")}${cat.label}</span><span>${icon("map-pin", "icon-sm")}${where}</span><span>${icon("calendar-blank", "icon-sm")}${esc(job.day)}, ${esc(job.window.toLowerCase())}</span></div>`;
}

const reportable = (job) => job.status === "Done" && Date.now() - (job.times?.done ?? 0) < 7 * DAY;
const share = (job) => {
  const pro = personById(job.hired);
  return `${firstName(pro.name)} is doing a SugoBai job: “${job.title}” at ${DB.secrets[job.id]?.address || job.area}, ${job.day.toLowerCase()} ${job.window.toLowerCase()}. Customer: ${personById(job.clientId).name}. Gate code ${DB.secrets[job.id]?.gate || ""}.`;
};

/* ---------- Lists ---------- */
// The customer's job in a list: the job, then a stub with where it stands.
function customerJobSlip(job) {
  const pro = job.hired && workerById(job.hired);
  const quotes = Object.values(job.offers || {});
  let stub;
  if (pro) {
    const note = job.status === "Done" ? `Paid ${money(job.payment?.total ?? agreedPrice(job))}` : job.stage === "finished" ? "Finished. Confirm and pay." : job.stage === "arrived" ? "At your gate. Check the code." : stageOf(job).label;
    stub = `<span class="slip-who">${avatar(pro, 32, { verified: true })}<span><b>${esc(pro.name)}</b><span>${note}</span></span></span>`;
  } else if (job.status === "Open" && quotes.length) {
    stub = `<span class="stub-label">${quotes.length} ${quotes.length === 1 ? "quote" : "quotes"}, from ${money(Math.min(...quotes.map((q) => q.total)))}</span><span class="row-end">${icon("caret-right")}</span>`;
  } else if (job.status === "Open") {
    stub = `<span class="stub-label is-muted">${job.invited ? `Sent to ${esc(firstName(personById(job.invited).name))}` : "Nearby pros are being notified"}</span>`;
  } else {
    stub = `<span class="stub-label is-muted">${job.status === "Declined" ? `${esc(firstName(personById(job.invited).name))} can't take it` : "Cancelled"}</span>`;
  }
  return `<button class="slip slip-link" type="button" data-action="open-job" data-id="${esc(job.id)}">
    <span class="slip-top">${statusBadge(job)}<span class="slip-time">${esc(fmtAgo(job.createdAt))}</span></span>
    <span class="slip-title">${esc(job.title)}</span>
    <span class="slip-line">${jobMeta(job)}</span>
    <span class="slip-stub">${stub}</span>
  </button>`;
}

// A job as a pro sees it in a list: the customer, the job, and what quoting costs.
function workerJobSlip(job) {
  const client = personById(job.clientId);
  const quote = job.offers?.[DB.me];
  const mine = job.hired === DB.me;
  let end;
  if (mine) end = statusBadge(job);
  else if (quote) end = job.hired ? badge("Not chosen") : refundDue(job) ? badge("Credits due back", "badge-open") : badge(`Quoted ${money(quote.total)}`);
  else end = `<span class="cost">${icon("coins", "icon-sm")}${creditsLabel(quoteCost(job))}</span>`;
  return `<button class="slip slip-link" type="button" data-action="open-job" data-id="${esc(job.id)}">
    <span class="slip-top"><span class="slip-poster">${avatar(client, 28, { verified: client.idVerified })}<b>${esc(client.name)}</b></span><span class="slip-time">${esc(fmtAgo(job.createdAt))}</span></span>
    <span class="slip-title">${job.invited === DB.me && !quote ? `${icon("arrow-counter-clockwise", "icon-sm")}` : ""}${esc(job.title)}</span>
    ${job.details ? `<span class="slip-details">${esc(job.details)}</span>` : ""}
    <span class="slip-line">${jobMeta(job, workArea())}</span>
    <span class="slip-stub slip-stub-end"><span class="slip-budget is-start"><b>${money(mine ? agreedPrice(job) : job.budget)}</b><span>${mine ? "agreed" : `budget, ${jobSize(job).label.toLowerCase()}`}</span></span>${end}</span>
  </button>`;
}

/* ---------- Pro mode home ---------- */
function workerHome() {
  const self = myWorker();
  if (!self.idVerified) return applicationStatus();
  const { invites, fresh, active } = myWorkerJobs();
  const toggle = `<label class="switch">
      <input type="checkbox" data-action="availability" ${self.available ? "checked" : ""} />
      <span class="switch-track" aria-hidden="true"></span>
      <span>${self.available ? "Taking jobs today" : "Not taking jobs today"}</span>
    </label>`;
  const credits = `<button class="credit-chip" type="button" data-action="wallet" aria-label="Sugo Credits: ${DB.wallet.balance}">${icon("coins")}<b>${DB.wallet.balance}</b></button>`;
  return `
    ${slab({ area: self.area, areaLabel: self.area, title: `Ready for work, ${firstName(self.name)}?`, below: toggle, end: credits })}
    ${active.length ? `<section class="section">${sectionHead("Your jobs")}${active.map(workerJobSlip).join("")}</section>` : ""}
    ${invites.length ? `<section class="section">${sectionHead("Asked for you")}${invites.map(workerJobSlip).join("")}</section>` : ""}
    <section class="section">
      ${sectionHead(`New ${categoryById(self.category).label.toLowerCase()} jobs`, fresh.length > 3 ? `<button class="btn btn-ghost" type="button" data-action="jobs-tab" data-id="new">See all ${fresh.length}</button>` : "")}
      ${state.loading ? skeletonList(2) : fresh.length ? fresh.slice(0, 3).map(workerJobSlip).join("")
        : `<p class="quiet">No new jobs in ${esc([self.area, ...(self.travel || [])].join(", "))}. They show up here as soon as they're posted.</p>`}
    </section>
    ${isPromoted(self) ? "" : `<section class="section">${row({ lead: rowIcon("megaphone", "is-accent"), title: "Get seen first in " + esc(self.area), meta: `Barangay Spotlight, ${money(SPOTLIGHT.price)} for ${SPOTLIGHT.days} days`, end: chevron(), action: "spotlight", cls: "row-card" })}</section>`}`;
}

/* ---------- Jobs tab ---------- */
SCREENS.Jobs = () => {
  if (state.role === "worker") {
    if (!myWorker().idVerified) return `${pageHeader("Jobs")}${emptyState({ icon: "hourglass", title: "Jobs open after approval", text: "Once your verification is done, jobs near you show up here." })}`;
    const j = myWorkerJobs();
    const earned = j.done.reduce((t, x) => t + (x.payment?.total ?? agreedPrice(x)), 0);
    const tab = state.jobsTab;
    const lists = { new: [...j.invites, ...j.fresh], quotes: j.quotes, active: j.active, done: j.done };
    const empty = {
      new: ["briefcase", "No new jobs nearby", "New requests in your barangays show up here as soon as they're posted."],
      quotes: ["paper-plane-right", "No quotes waiting", "Quotes you send show here until the customer chooses."],
      active: ["wrench", "No jobs in progress", "When a customer hires you, the job, address and gate code show here."],
      done: ["flag-checkered", "No finished jobs yet", "Finished jobs and what you earned show here."],
    }[tab];
    const list = lists[tab];
    return `${pageHeader("Jobs", { end: `<button class="credit-chip is-quiet" type="button" data-action="wallet">${icon("coins")}<b>${DB.wallet.balance}</b></button>` })}
      ${segments("jobs-tab", [["new", "New", lists.new.length], ["quotes", "Quotes", j.quotes.length], ["active", "Active", j.active.length], ["done", "Done"]], tab)}
      ${tab === "done" && list.length ? `<p class="earned">${icon("coins", "icon-sm")}Earned <b>${money(earned)}</b> from ${list.length} ${list.length === 1 ? "job" : "jobs"}, paid to you directly</p>` : ""}
      ${list.length ? list.map(workerJobSlip).join("") : emptyState({ icon: empty[0], title: empty[1], text: empty[2] })}`;
  }
  const mine = DB.jobs.filter((x) => x.clientId === DB.me);
  const post = `<button class="btn btn-primary btn-sm" type="button" data-action="post-job">${icon("plus", "icon-sm")}Post a job</button>`;
  if (!mine.length) {
    return `${pageHeader("Your jobs")}${emptyState({ icon: "briefcase", title: "No jobs yet", text: "Post what needs fixing. Verified pros nearby send itemized quotes, and you choose.", action: post })}`;
  }
  const groups = [
    ["In progress", mine.filter((x) => x.status === "Hired")],
    ["Waiting for quotes", mine.filter((x) => x.status === "Open")],
    ["Finished", mine.filter((x) => x.status === "Done")],
    ["Closed", mine.filter((x) => ["Cancelled", "Declined"].includes(x.status))],
  ].filter(([, list]) => list.length);
  return `${pageHeader("Your jobs", { end: post })}${groups.map(([title, list]) => `<section class="section">${sectionHead(title)}${list.map(customerJobSlip).join("")}</section>`).join("")}`;
};

/* ---------- One job ---------- */
function jobHead(job, { asPro }) {
  const client = personById(job.clientId);
  const size = jobSize(job);
  return `<section class="job-head">
    <div class="slip-top">${statusBadge(job)}<span class="slip-time">Posted ${esc(fmtAgo(job.createdAt))}</span></div>
    <h1>${esc(job.title)}</h1>
    ${jobMeta(job, asPro ? workArea() : null)}
    ${job.details ? `<p class="job-details">${esc(job.details)}</p>` : ""}
    <dl class="facts">
      <div><dt>${icon("coins", "icon-sm")}Budget</dt><dd>${money(job.budget)}, ${esc(size.label.toLowerCase())}</dd></div>
      ${asPro ? `<div><dt>${icon("house", "icon-sm")}Customer</dt><dd><button class="link" type="button" data-action="open-client" data-id="${esc(client.id)}">${esc(client.name)}</button>${client.idVerified ? `, ID verified` : ""}</dd></div>` : ""}
    </dl>
  </section>`;
}

// The hired job's progress, step by step.
function tracker(job) {
  const order = [null, "on-the-way", "arrived", "working", "finished"];
  const at = order.indexOf(job.stage ?? null);
  const done = job.status === "Done";
  return `<ol class="tracker">${order.map((s, i) => {
    const st = STAGES[s];
    const cls = done || i < at ? "is-done" : i === at ? "is-now" : "";
    const time = job.times?.[s ?? "hired"];
    return `<li class="${cls}"><span class="tracker-dot">${icon(done || i < at ? "check" : st.icon, "icon-sm")}</span><span>${st.label}${typeof time === "number" && (done || i <= at) ? `<small>${esc(fmtWhen(time))}</small>` : ""}</span></li>`;
  }).join("")}</ol>`;
}

function privateBox(job, { asPro }) {
  const secret = DB.secrets[job.id] || {};
  const hiredView = job.status === "Hired";
  return `<section class="private">
    <p class="private-label">${icon("lock-simple", "icon-sm")}${asPro ? "Only you and the customer see this" : job.hired ? `Only you and ${esc(firstName(personById(job.hired).name))} see this` : "Only the pro you hire sees your address"}</p>
    ${secret.address ? `<p class="private-address">${icon("map-pin", "icon-sm")}${esc(secret.address)}</p>` : ""}
    ${secret.gate && hiredView ? `<div class="gate">
      <span class="gate-code" aria-label="Gate code ${esc(secret.gate.split("").join(" "))}">${esc(secret.gate)}</span>
      <span>${asPro ? "Say this code at the gate. The customer checks it before letting you in." : `Ask ${esc(firstName(personById(job.hired).name))} to say this code at your gate before you let them in.`}</span>
    </div>` : ""}
  </section>`;
}

function quoteCard(job, workerId, { asPro = false } = {}) {
  const w = workerById(workerId) || personById(workerId);
  const q = job.offers[workerId];
  const s = w.category ? workerStats(w) : {};
  return `<article class="quote">
    <button class="quote-who" type="button" data-action="open-worker" data-id="${esc(w.id)}">
      ${avatar(w, 44, { verified: w.idVerified })}
      <span><b>${esc(w.name)}</b><span>${s.rating != null ? `${icon("star-fill", "icon-sm")}${s.rating.toFixed(1)} (${s.reviews}), ` : ""}${distanceKm(job.area, w.area)} km away</span></span>
      ${asPro ? "" : chevron()}
    </button>
    ${w.credential ? `<p class="pro-cred">${icon("certificate", "icon-sm")}${esc(credentialShort(w.credential.title))}</p>` : ""}
    ${itemsTable(q.items, q.total)}
    <p class="quote-when">${icon("clock", "icon-sm")}${esc(WHEN_TEXT[q.when] || q.when)}${typeof q.at === "number" ? `, sent ${esc(fmtAgo(q.at).toLowerCase())}` : ""}</p>
    ${!asPro && job.status === "Open" ? `<button class="btn btn-primary btn-block" type="button" data-action="hire" data-id="${esc(job.id)}:${esc(w.id)}">Hire ${esc(firstName(w.name))} for ${money(q.total)}</button>` : ""}
  </article>`;
}

function changeCard(job, { asPro }) {
  const c = job.change;
  if (!c) return "";
  const pro = firstName(personById(job.hired).name);
  const was = job.offers[job.hired].total;
  const head = { pending: asPro ? "Waiting for the customer to approve" : `${esc(pro)} asked to change the price`, approved: "Price change approved", declined: "Price change declined" }[c.status];
  return `<section class="change ${c.status === "pending" ? "is-pending" : ""}">
    <h2>${icon("list-checks", "icon-sm")}${head}</h2>
    <p class="change-reason">“${esc(c.reason)}”</p>
    ${itemsTable(c.items, c.total, { strike: was })}
    ${c.status === "pending" && !asPro ? `<div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="answer-change" data-id="${esc(job.id)}:no">Decline</button>
      <button class="btn btn-primary" type="button" data-action="answer-change" data-id="${esc(job.id)}:yes">Approve ${money(c.total)}</button>
    </div>` : ""}
    ${c.status === "declined" ? `<p class="quiet">The original quote of ${money(was)} stands.</p>` : ""}
  </section>`;
}

function doneBox(job, { asPro }) {
  const review = DB.reviews.find((r) => r.jobId === job.id);
  const back = DB.clientReviews.find((r) => r.jobId === job.id);
  const p = job.payment || {};
  const stars = (n) => `<span class="review-stars" aria-label="${n} out of 5 stars">${icon("star-fill", "icon-sm").repeat(n)}</span>`;
  return `<section class="paid">
    <p class="paid-total"><b>${money(p.total ?? agreedPrice(job))}</b><span>paid by ${esc(p.method || "cash")} ${asPro ? "to you" : `to ${esc(firstName(personById(job.hired).name))}`}${p.matched === false ? ", different from the quote" : ", same as agreed"}</span></p>
    ${review ? `<div class="paid-review"><span>${asPro ? `${esc(firstName(personById(job.clientId).name))} rated you` : "You rated"}</span>${stars(review.stars)}<p>${esc(review.text)}</p></div>` : ""}
    ${back ? `<div class="paid-review"><span>${asPro ? "You rated the customer" : `${esc(firstName(personById(job.hired).name))} rated you`}</span>${stars(back.stars)}<p>${esc(back.text)}</p></div>`
      : asPro ? `<button class="btn btn-primary btn-block" type="button" data-action="rate-client" data-id="${esc(job.id)}">${icon("star")}Rate ${esc(firstName(personById(job.clientId).name))}</button>` : ""}
  </section>`;
}

function customerJob(job) {
  const quotes = Object.keys(job.offers || {});
  const pro = job.hired && personById(job.hired);
  let body = "";
  if (job.status === "Open") {
    body = `<section class="section">
      ${sectionHead(job.invited ? `Sent to ${firstName(personById(job.invited).name)}` : `Quotes, ${quotes.length} of ${MAX_QUOTES}`)}
      ${quotes.length ? `<p class="quiet">Compare the itemized prices. Nothing is charged through SugoBai: you pay the pro directly when the job is done.</p>${quotes.map((id) => quoteCard(job, id)).join("")}`
        : `<div class="waiting">${icon("hourglass")}<p><b>Waiting for quotes</b>${job.invited ? `${esc(firstName(personById(job.invited).name))} gets your request first.` : `Verified ${esc(categoryById(job.category).plural.toLowerCase())} who cover ${esc(job.area)} are notified. Most quotes come within the hour.`}</p></div>`}
    </section>`;
  } else if (job.status === "Hired") {
    const stage = job.stage ?? null;
    let cta = "";
    if (stage === "arrived") {
      cta = `<div class="cta-box"><p><b>${esc(firstName(pro.name))} is at your gate</b>Ask them to say the gate code. Let them in only if it matches.</p>
        ${DB.secrets[job.id]?.gate ? `<span class="gate-code" aria-label="Your gate code">${esc(DB.secrets[job.id].gate)}</span>` : ""}
        <div class="sheet-actions"><button class="btn btn-secondary" type="button" data-action="report" data-id="${esc(job.id)}">It doesn't match</button>
        <button class="btn btn-primary" type="button" data-action="code-matches" data-id="${esc(job.id)}">${icon("check")}Code matches</button></div></div>`;
    } else if (stage === "finished") {
      cta = `<div class="cta-box"><p><b>${esc(firstName(pro.name))} marked the job finished</b>Check the work, pay them directly by cash or GCash, then confirm here.</p>
        <button class="btn btn-primary btn-block" type="button" data-action="confirm-pay" data-id="${esc(job.id)}">Confirm and rate</button></div>`;
    }
    body = `${cta}${changeCard(job, { asPro: false })}
      <section class="section">${sectionHead("Progress")}${tracker(job)}</section>
      ${privateBox(job, { asPro: false })}
      <section class="section">${sectionHead(`Agreed price, ${money(agreedPrice(job))}`)}${quoteCard(job, job.hired)}</section>`;
  } else if (job.status === "Done") {
    body = `${doneBox(job, { asPro: false })}
      <section class="section">${sectionHead("Quote")}${itemsTable((job.change?.status === "approved" ? job.change : job.offers[job.hired]).items, agreedPrice(job))}</section>
      <div class="job-actions"><button class="btn btn-primary btn-block" type="button" data-action="book" data-id="${esc(job.hired)}">${icon("arrow-counter-clockwise")}Book ${esc(firstName(pro.name))} again</button></div>`;
  } else {
    body = `<p class="quiet center">${job.status === "Declined" ? `${esc(firstName(personById(job.invited).name))} can't take this job. Post it to all nearby pros instead.` : "You cancelled this job. Pros who quoted got their credits back."}</p>
      ${job.status === "Declined" ? `<div class="job-actions"><button class="btn btn-primary btn-block" type="button" data-action="post-job" data-id="${esc(job.category)}">Post to all pros</button></div>` : ""}`;
  }
  const foot = job.status === "Open"
    ? `<div class="job-actions"><button class="btn btn-ghost btn-block" type="button" data-action="cancel-job" data-id="${esc(job.id)}">Cancel this job</button></div>`
    : reportable(job) || job.status === "Hired" ? `<div class="job-actions"><button class="btn btn-ghost btn-block" type="button" data-action="report" data-id="${esc(job.id)}">${icon("warning-circle", "icon-sm")}Report a problem</button></div>` : "";
  return `${navHeader({ title: "Your job" })}${jobHead(job, { asPro: false })}${body}${foot}`;
}

function proJob(job) {
  const quote = job.offers?.[DB.me];
  const mine = job.hired === DB.me;
  const client = firstName(personById(job.clientId).name);
  let body = "";
  if (!quote && job.status === "Open") {
    const cost = quoteCost(job);
    const taken = quoteCount(job);
    body = `<section class="quote-offer">
      ${job.invited === DB.me ? `<p class="invite-note">${icon("arrow-counter-clockwise", "icon-sm")}${esc(client)} hired you before and asked you directly.</p>` : `<p class="quiet">${taken ? `${taken} of ${MAX_QUOTES} quotes sent so far.` : "No quotes yet. Be the first."} The customer sees each line of your price.</p>`}
      <button class="btn btn-primary btn-block" type="button" data-action="quote" data-id="${esc(job.id)}">${icon("paper-plane-right")}Send a quote, ${costText(cost)}</button>
      <p class="fine center">You have ${creditsLabel(DB.wallet.balance)}. Credits come back if ${esc(client)} cancels or doesn't choose within 48 hours.</p>
      ${job.invited === DB.me ? `<button class="btn btn-ghost btn-block" type="button" data-action="decline-invite" data-id="${esc(job.id)}">I can't take this job</button>` : ""}
    </section>`;
  } else if (!mine && quote) {
    const refunded = DB.wallet.entries.some((e) => e.kind === "refund" && e.jobId === job.id);
    const note = job.status === "Hired" || job.status === "Done" ? `${esc(client)} hired another pro for this job.`
      : refundDue(job) ? (refunded ? `Your ${creditsLabel(quote.credits)} came back.` : `${job.status === "Cancelled" ? `${esc(client)} cancelled` : `${esc(client)} didn't choose within 48 hours`}. Your ${creditsLabel(quote.credits)} can come back.`)
      : `Waiting for ${esc(client)} to choose. If they don't within 48 hours, your ${creditsLabel(quote.credits)} come back.`;
    body = `<section class="section">${sectionHead("Your quote")}<p class="quiet">${note}</p>
      ${refundDue(job) && !refunded ? `<button class="btn btn-primary btn-block" type="button" data-action="refund" data-id="${esc(job.id)}">${icon("coins")}Get ${creditsLabel(quote.credits)} back</button>` : ""}
      ${quoteCard(job, DB.me, { asPro: true })}</section>`;
  } else if (mine && job.status === "Hired") {
    const st = stageOf(job);
    let cta;
    if (st.pro) cta = `<button class="btn btn-primary btn-block" type="button" data-action="stage" data-id="${esc(job.id)}:${st.next}">${icon(STAGES[st.next].icon)}${esc(st.pro)}</button>`;
    else if (job.stage === "arrived") cta = `<div class="cta-box"><p><b>Say the gate code</b>${esc(client)} checks it in the app, then lets you in.</p></div>`;
    else cta = `<div class="cta-box"><p><b>Waiting for ${esc(client)}</b>They confirm the job and how they paid. Collect ${money(agreedPrice(job))} by cash or GCash.</p></div>`;
    if (job.stage === "working" && job.change?.status === "pending") cta = `<div class="cta-box"><p><b>Waiting for ${esc(client)} to approve the new price</b>Keep working on what was already agreed.</p></div>`;
    body = `<div class="job-actions">${cta}</div>
      ${changeCard(job, { asPro: true })}
      ${privateBox(job, { asPro: true })}
      <div class="job-actions job-actions-row">
        <button class="btn btn-secondary" type="button" data-action="family-share" data-id="${esc(job.id)}">${icon("share-network", "icon-sm")}Share with family</button>
        ${job.stage === "working" && job.change?.status !== "pending" ? `<button class="btn btn-secondary" type="button" data-action="change" data-id="${esc(job.id)}">${icon("list-checks", "icon-sm")}Change the price</button>` : ""}
      </div>
      <section class="section">${sectionHead("Progress")}${tracker(job)}</section>
      <section class="section">${sectionHead(`Agreed price, ${money(agreedPrice(job))}`)}${itemsTable(job.offers[DB.me].items, job.offers[DB.me].total)}</section>`;
  } else if (mine && job.status === "Done") {
    body = doneBox(job, { asPro: true });
  } else {
    body = `<p class="quiet center">This job is closed.</p>`;
  }
  const foot = reportable(job) || (mine && job.status === "Hired")
    ? `<div class="job-actions"><button class="btn btn-ghost btn-block" type="button" data-action="report" data-id="${esc(job.id)}">${icon("warning-circle", "icon-sm")}Report a problem</button></div>` : "";
  return `${navHeader({ title: "Job" })}${jobHead(job, { asPro: true })}${body}${foot}`;
}

SCREENS.Job = () => {
  const job = jobById(state.jobId);
  if (!job) return navHeader() + emptyState({ icon: "briefcase", title: "Job not found", text: "The customer may have removed it." });
  return job.clientId === DB.me ? customerJob(job) : proJob(job);
};

/* ---------- Posting a job (or asking one pro again) ---------- */
SCREENS.PostJob = () => {
  const pro = state.inviteId && workerById(state.inviteId);
  const cat = pro ? pro.category : state.postCategory || "plumbing";
  const lastAddress = Object.entries(DB.secrets).find(([id]) => jobById(id)?.clientId === DB.me)?.[1]?.address || "";
  return `
    ${navHeader({ title: pro ? `Book ${esc(firstName(pro.name))} again` : "Post a job" })}
    <form class="form-screen" data-form="post-job">
      ${pro ? `<div class="sheet-job">${avatar(pro, 44, { verified: true })}<div><b>${esc(pro.name)}</b><span>Only ${esc(firstName(pro.name))} gets this request. If they can't take it, you can post it to everyone.</span></div></div>
        <input type="hidden" name="category" value="${esc(cat)}" />`
        : fieldset("What kind of job?", optionGrid("category", CATEGORIES.map((c) => ({ value: c.id, label: c.label, icon: c.icon })), cat))}
      <label class="field">What's wrong?<input name="title" required maxlength="80" placeholder="Kitchen faucet keeps dripping" /></label>
      <label class="field">Details<textarea name="details" rows="3" maxlength="500" placeholder="What happens, since when, and anything the pro should bring."></textarea></label>
      ${fieldset("When should they come?", optionGrid("day", DAY_PREFS, "Tomorrow", { cols: 4 }) + optionGrid("window", WINDOWS, "Morning"))}
      <label class="field">Budget estimate (₱)<input name="budget" type="number" inputmode="numeric" min="100" max="200000" step="50" required placeholder="800" />
        <span class="field-hint">Under ₱1,000 is a minor job, up to ₱3,000 standard, above that major. Pros quote the real price.</span></label>
      <label class="field">Barangay<select name="area">${areaOptions(homeArea())}</select></label>
      <label class="field">Address<input name="address" required maxlength="120" autocomplete="street-address" placeholder="House number, street or sitio" value="${esc(lastAddress)}" />
        <span class="field-hint">${icon("lock-simple", "icon-sm")}Only the pro you hire sees this.</span></label>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">${pro ? `Send to ${esc(firstName(pro.name))}` : "Post job"}</button>
    </form>`;
};

/* ---------- Sheets ---------- */
function lineEditor(items) {
  const rows = [...items, { label: "", amount: "" }, { label: "", amount: "" }].slice(0, Math.max(items.length + 1, 3));
  return `<div class="lines">${rows.map((x, i) => `<div class="line">
    <input name="label${i}" maxlength="40" placeholder="${["Labor", "Materials", "Other"][i] || "Other"}" value="${esc(x.label)}" aria-label="Line ${i + 1}" ${i === 0 ? "required" : ""} />
    <input name="amount${i}" type="number" inputmode="numeric" min="0" max="200000" step="10" placeholder="₱" value="${esc(x.amount)}" aria-label="Amount for line ${i + 1}" ${i === 0 ? "required" : ""} />
  </div>`).join("")}</div>
  <p class="lines-total">Total <b data-total>${money(sum(items))}</b></p>`;
}

function quoteSheet(job) {
  const cost = quoteCost(job);
  const enough = DB.wallet.balance >= cost;
  const client = firstName(personById(job.clientId).name);
  return sheet("Send a quote", `<form data-form="quote" data-id="${esc(job.id)}" data-lines>
    <p class="sheet-text">List each part of your price. ${esc(client)} sees every line, and you can't charge more later without their approval.</p>
    ${lineEditor([{ label: "Labor", amount: "" }, { label: "Materials", amount: "" }])}
    ${fieldset("When can you come?", optionGrid("when", WHEN, job.day === "Today" ? "Today" : "Tomorrow"))}
    <p class="cost-line">${icon("coins", "icon-sm")}Costs ${costText(cost)}. You have ${creditsLabel(DB.wallet.balance)}.</p>
    <p class="form-error" role="alert"></p>
    ${enough ? `<button class="btn btn-primary btn-block" type="submit">${icon("paper-plane-right")}Send quote</button>`
      : `<button class="btn btn-primary btn-block" type="button" data-action="wallet">Buy credits to quote</button>`}
  </form>`);
}

function changeSheet(job) {
  const base = job.offers[job.hired].items;
  return sheet("Change the price", `<form data-form="change" data-id="${esc(job.id)}" data-lines>
    <p class="sheet-text">If the job is bigger than you quoted, send the new itemized price. ${esc(firstName(personById(job.clientId).name))} approves or declines it in the app.</p>
    ${lineEditor(base)}
    <label class="field">What changed?<textarea name="reason" rows="3" maxlength="300" required placeholder="What you found and why it needs more work or parts."></textarea></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Send for approval</button>
  </form>`);
}

function starsField() {
  return `<fieldset class="field stars-field"><legend class="visually-hidden">Rating</legend>
    <div class="stars-input">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="stars" value="${n}" id="star-${n}" ${n === 5 ? "checked" : ""} required /><label for="star-${n}" aria-label="${n} ${n === 1 ? "star" : "stars"}">${icon("star-fill")}</label>`).join("")}</div>
  </fieldset>`;
}

function paySheet(job) {
  const pro = firstName(personById(job.hired).name);
  return sheet("Confirm and rate", `<form data-form="pay" data-id="${esc(job.id)}">
    <p class="sheet-text">Pay ${esc(pro)} ${money(agreedPrice(job))} directly. SugoBai doesn't take a cut from the job.</p>
    ${fieldset("How did you pay?", optionGrid("method", PAY_METHODS, "Cash", { cols: 2 }))}
    ${fieldset(`Was the final charge ${money(agreedPrice(job))}?`, optionGrid("matched", [{ value: "yes", label: "Yes, as agreed" }, { value: "no", label: "No, it changed" }], "yes", { cols: 2 }))}
    ${fieldset(`Rate ${pro}`, starsField())}
    <label class="field">Review<textarea name="text" rows="3" maxlength="500" required placeholder="Was the work good? On time? Did the price match?"></textarea></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Confirm job done</button>
  </form>`);
}

function rateClientSheet(job) {
  const name = firstName(personById(job.clientId).name);
  return sheet(`Rate ${name}`, `<form data-form="rate-client" data-id="${esc(job.id)}">
    <p class="sheet-text">Other pros see this before they quote for ${esc(name)}.</p>
    ${starsField()}
    <label class="field">Review<textarea name="text" rows="3" maxlength="500" required placeholder="Were they home on time? Clear about the job? Paid as agreed?"></textarea></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">Post rating</button>
  </form>`);
}

function reportSheet(job) {
  const reasons = ["Code didn't match", "Didn't show up", "Charged more than agreed", "Poor or unsafe work", "Rude or unsafe behavior", "Something else"];
  return sheet("Report a problem", `<form data-form="report" data-id="${esc(job.id)}">
    <p class="sheet-text">The SugoBai team reviews every report and messages you within 24 hours. You can report a job for 7 days after it's done.</p>
    ${fieldset("What happened?", optionGrid("reason", reasons, "", { cols: 2 }))}
    <label class="field">Details<textarea name="details" rows="3" maxlength="500" placeholder="What happened, and when."></textarea></label>
    <p class="form-error" role="alert"></p>
    <button class="btn btn-danger btn-block" type="submit">Send report</button>
  </form>`);
}

function cancelJobSheet(job) {
  const quotes = quoteCount(job);
  return sheet("Cancel this job?", `<p class="sheet-text">“${esc(job.title)}” closes and pros can't quote on it anymore.${quotes ? ` The ${quotes === 1 ? "pro who quoted gets their credits" : `${quotes} pros who quoted get their credits`} back.` : ""}</p>
    <div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="close-sheet">Keep job</button>
      <button class="btn btn-danger" type="button" data-action="confirm-cancel" data-id="${esc(job.id)}">Cancel job</button>
    </div>`);
}

function hireSheet(job, workerId) {
  const w = workerById(workerId);
  const others = quoteCount(job) - 1;
  return sheet(`Hire ${firstName(w.name)}?`, `<div class="sheet-job">${avatar(w, 44, { verified: true })}<div><b>${esc(w.name)}</b><span>${money(job.offers[workerId].total)}, ${esc((WHEN_TEXT[job.offers[workerId].when] || "").toLowerCase())}</span></div></div>
    <ul class="checks checks-plain">
      <li>${icon("lock-simple")}<span>${esc(firstName(w.name))} sees your address and gets a 4-digit gate code. Let them in only when they say it.</span></li>
      <li>${icon("coins")}<span>You pay ${esc(firstName(w.name))} directly when the job is done, by cash or GCash.</span></li>
      ${others > 0 ? `<li>${icon("x")}<span>The other ${others === 1 ? "pro is" : `${others} pros are`} told you chose someone else.</span></li>` : ""}
    </ul>
    <div class="sheet-actions">
      <button class="btn btn-secondary" type="button" data-action="close-sheet">Not yet</button>
      <button class="btn btn-primary" type="button" data-action="confirm-hire" data-id="${esc(job.id)}:${esc(w.id)}">Hire ${esc(firstName(w.name))}</button>
    </div>`);
}
