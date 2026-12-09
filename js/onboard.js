// Becoming a verified pro, customer ID checks, and Sugo Credits (APP-FLOWS.md).
// Verification and payments are simulated: ID photos and selfies never leave the phone, and nothing is charged.

const APPLY_STEPS = ["Trade and services", "Where and when", "Credential", "Rate and past work", "Identity", "Video call", "Code of conduct"];
const CALL_SLOTS = ["Now, next free reviewer", "Today, 4:00 PM", "Tomorrow, 9:00 AM", "Tomorrow, 2:00 PM"];
const CONDUCT = [
  ["clock", "Show up when you said you would, or update the job before the time."],
  ["lock-simple", "Say the gate code at the door. Never ask to be let in without it."],
  ["list-checks", "Charge only what the customer approved in the app. Bigger work needs a new price, approved first."],
  ["house", "Treat every home with respect, and keep the customer's address and details private."],
  ["shield-check", "Work safely. Turn off power or water before you start, and don't take jobs beyond your credential."],
  ["star", "Earn ratings only from real jobs. Fake reviews and paying for ratings get you removed."],
];

// The application being filled in. Kept in memory until it's submitted.
function applyDraft() {
  if (!state.apply) {
    const w = myWorker();
    state.apply = {
      step: 0,
      data: {
        category: w?.category || "electrical", services: w?.services || [], area: w?.area || homeArea(), travel: w?.travel || [],
        days: w?.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours: w?.hours || "8 AM to 5 PM",
        credTitle: "", credNumber: "", credValid: new Date().getFullYear() + 2, rate: "", unit: "visit", from: true,
        workTitles: ["", "", ""], idType: ID_TYPES[0], callSlot: CALL_SLOTS[0],
      },
    };
  }
  return state.apply;
}

function stepHeader(step) {
  const pct = Math.round((step / APPLY_STEPS.length) * 100);
  return `${navHeader({ back: "apply-back", title: `Step ${step} of ${APPLY_STEPS.length}` })}
    <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
    ${pageHeader(APPLY_STEPS[step - 1])}`;
}

SCREENS.Apply = () => {
  const { step, data: d } = applyDraft();
  if (step === 0) {
    return `${navHeader({ back: "apply-back" })}
      <div class="apply-intro">
        <img src="${MASCOT}" alt="" width="96" height="96" />
        <h1>Get hired near CTU</h1>
        <p>SugoBai only lists verified pros, so customers book with confidence. It takes about 10 minutes, then a short video call.</p>
        <ul class="checks checks-plain">
          <li>${icon("identification-card")}<span><b>A valid government ID</b>PhilSys, driver's license, UMID, passport, PRC ID and others</span></li>
          <li>${icon("certificate")}<span><b>Your TESDA certificate</b>NC II in electrical, plumbing or carpentry, or a PRC license for master electricians</span></li>
          <li>${icon("camera")}<span><b>Photos of jobs you've done</b>Up to 3. Customers look at these first.</span></li>
          <li>${icon("video-camera")}<span><b>A 30-minute video call</b>A SugoBai reviewer checks your ID and certificate with you.</span></li>
        </ul>
        <p class="fine">Signing up is free. After approval you get ${WELCOME_CREDITS} free Sugo Credits for your first quotes.</p>
        <button class="btn btn-primary btn-block" type="button" data-action="apply-start">Start</button>
      </div>`;
  }
  const cat = categoryById(d.category);
  const forms = {
    1: `${fieldset("Your trade", optionGrid("category", CATEGORIES.map((c) => ({ value: c.id, label: c.label, icon: c.icon })), d.category))}
      ${fieldset(`What ${cat.plural.toLowerCase()} jobs do you take?`, `<p class="field-hint">Pick at least one. Customers search by these.</p>${checkChips("services", SERVICES[d.category], d.services)}`)}`,
    2: `<label class="field">Where you're based<select name="area">${areaOptions(d.area)}</select></label>
      ${fieldset("Other barangays you'll go to", checkChips("travel", Object.keys(AREAS), d.travel))}
      ${fieldset("Days you work", checkChips("days", DAYS, d.days))}
      <label class="field">Hours<select name="hours">${HOURS.map((h) => `<option ${h === d.hours ? "selected" : ""}>${h}</option>`).join("")}</select></label>`,
    3: `<p class="form-intro">SugoBai lists only certified pros. We check your certificate number on the ${d.category === "electrical" ? "TESDA Registry or PRC verification" : "TESDA Registry"}.</p>
      <label class="field">Certificate<select name="credTitle">${CREDENTIALS[d.category].map((t) => `<option ${t === d.credTitle ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
      <div class="field-row">
        <label class="field">Certificate number<input name="credNumber" required inputmode="numeric" pattern="[0-9]{7,14}" maxlength="14" placeholder="14 digits on your NC" value="${esc(d.credNumber)}" /></label>
        <label class="field">Valid until<select name="credValid">${[0, 1, 2, 3, 4, 5].map((i) => new Date().getFullYear() + i).map((y) => `<option ${y === Number(d.credValid) ? "selected" : ""}>${y}</option>`).join("")}</select></label>
      </div>
      ${fieldset("Photo of the certificate", `<p class="field-hint">The whole certificate, readable. Used for the check only.</p>${photoSlot("cert", { src: drafts.cert, label: "Take a photo", cls: "is-doc" })}`)}`,
    4: `<div class="field-row">
        <label class="field">Starting rate (₱)<input name="rate" type="number" inputmode="numeric" min="100" max="100000" step="10" required value="${esc(d.rate)}" placeholder="600" /></label>
        <label class="field">Per<select name="unit">${UNITS.map((u) => `<option ${u === d.unit ? "selected" : ""}>${u}</option>`).join("")}</select></label>
      </div>
      <label class="check"><input type="checkbox" name="from" ${d.from ? "checked" : ""} /><span>This is a starting price. You'll quote each job in full.</span></label>
      ${fieldset("Photos of past work", `<p class="field-hint">Real jobs you finished. Profiles with photos get hired more.</p>
        <div class="work-slots">${[0, 1, 2].map((i) => `<div class="work-slot">${photoSlot(`work${i}`, { src: drafts[`work${i}`] })}
          <input name="workTitle${i}" maxlength="60" placeholder="What was the job?" value="${esc(d.workTitles[i])}" aria-label="Caption for photo ${i + 1}" /></div>`).join("")}</div>`)}`,
    5: `<p class="form-intro">${icon("lock-simple", "icon-sm")}Your ID photo and selfie are used for this check only. They aren't shown to anyone or kept on your profile.</p>
      <label class="field">ID type<select name="idType">${ID_TYPES.map((t) => `<option ${t === d.idType ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <div class="id-slots">
        ${fieldset("Front of your ID", photoSlot("idFront", { src: drafts.idFront, label: "Take a photo", icon: "identification-card", cls: "is-doc" }))}
        ${fieldset("A selfie", photoSlot("selfie", { src: drafts.selfie, label: "Take a selfie", icon: "user-focus", capture: "user", size: 480, cls: "is-face" }))}
      </div>`,
    6: `<p class="form-intro">A SugoBai reviewer calls you in the app. Have your ID and certificate with you. The call takes about 30 minutes.</p>
      ${fieldset("Pick a time", `<div class="option-list">${CALL_SLOTS.map((s) => `<label class="option"><input type="radio" name="callSlot" value="${esc(s)}" ${s === d.callSlot ? "checked" : ""} required /><span>${icon(s.startsWith("Now") ? "video-camera" : "calendar-blank")}${esc(s)}</span></label>`).join("")}</div>`)}`,
    7: `<ul class="conduct">${CONDUCT.map(([i, t]) => `<li>${icon(i)}<span>${esc(t)}</span></li>`).join("")}</ul>
      <p class="fine">Breaking these can get you suspended. Customers can report a job for 7 days after it's done.</p>
      <label class="check"><input type="checkbox" name="agree" required /><span>I've read the SugoBai code of conduct and agree to follow it.</span></label>
      <label class="field">Type your full name to sign<input name="signature" required autocomplete="off" placeholder="${esc(me().name)}" /></label>`,
  };
  return `${stepHeader(step)}<form class="form-screen" data-form="apply" data-step="${step}">
    ${forms[step]}
    <p class="form-error" role="alert"></p>
    <button class="btn btn-primary btn-block" type="submit">${step === APPLY_STEPS.length ? "Submit for review" : "Continue"}</button>
  </form>`;
};

/* ---------- After submitting: checks, then the call ---------- */
// The checks finish on their own a little after submitting; then the reviewer is ready.
const CHECKS = [
  ["identification-card", "ID is valid", 8000],
  ["user-focus", "Selfie matches your ID", 16000],
  ["certificate", "Certificate found on the registry", 26000],
];
const applicant = () => DB.preview || myWorker();
function checksDone(a) { return Date.now() - (a.verification?.submittedAt ?? 0) > CHECKS.at(-1)[2]; }

function applicationStatus() {
  const a = applicant();
  const since = Date.now() - (a.verification?.submittedAt ?? 0);
  const ready = checksDone(a);
  const cred = a.credential?.title.includes("PRC") ? "PRC" : "TESDA";
  const items = CHECKS.map(([i, label, after]) => {
    const done = since > after;
    const now = !done && (CHECKS.find(([, , t]) => since <= t)?.[1] === label);
    return `<li class="${done ? "is-done" : now ? "is-now" : ""}"><span class="tracker-dot">${icon(done ? "check" : i, "icon-sm")}</span><span>${label.replace("registry", `${cred} registry`)}<small>${done ? "Checked" : now ? "Checking" : "Waiting"}</small></span></li>`;
  }).join("");
  return `${DB.preview ? navHeader({ title: "Application" }) : pageHeader("Your application")}
    <section class="status-hero">
      <span class="status-icon">${icon(ready ? "video-camera" : "hourglass")}</span>
      <h1>${ready ? "Your video call is ready" : "We're checking your documents"}</h1>
      <p>${ready ? "A reviewer is ready to go through your ID and certificate with you." : "This usually takes a few minutes. You can leave the app; we'll keep going."}</p>
    </section>
    <ol class="tracker">${items}
      <li class="${ready ? "is-now" : ""}"><span class="tracker-dot">${icon("video-camera", "icon-sm")}</span><span>Video call with a reviewer<small>${esc(a.verification?.callSlot || "")}</small></span></li>
    </ol>
    ${ready ? `<div class="job-actions"><button class="btn btn-primary btn-block" type="button" data-action="join-call">${icon("video-camera")}Join call</button></div>` : ""}
    <section class="section">
      ${sectionHead("What customers will see")}
      ${proItem({ ...a, idVerified: true, available: true, spotlightUntil: null, rating: null }, { from: a.area })}
    </section>`;
}
SCREENS.Application = () => applicationStatus();

// The verification call, simulated: a reviewer walks through the checks; you answer each step.
const CALL_SCRIPT = [
  ["Hi {name}, I'm Kaye from SugoBai. Thanks for applying. This call is recorded for verification.", "Hi, ready"],
  ["Please hold your {id} next to your face, so I can see both clearly.", "I'm holding it up"],
  ["Thanks. Now show me your {cred} certificate, front side.", "Showing it now"],
  ["If you open up a job and it's bigger than your quote, what do you do?", "Send a new price for approval first"],
  ["That's right. And when you arrive at a customer's gate?", "I say the gate code"],
  ["Everything checks out, {name}. You're approved. Welcome to SugoBai!", "End call"],
];
SCREENS.Call = () => {
  const a = applicant();
  const step = state.callStep;
  const [line, reply] = CALL_SCRIPT[step];
  const fill = (s) => s.replace("{name}", firstName(a.name)).replace("{id}", a.verification?.idType || "ID").replace("{cred}", a.credential?.title.includes("PRC") ? "PRC" : "TESDA");
  const self = drafts.selfie || a.photo;
  return `<div class="call">
    <div class="call-top"><span class="call-live">${icon("video-camera", "icon-sm")}Verification call</span><span class="call-time" data-call-clock>0:00</span></div>
    <div class="call-reviewer"><span class="avatar-initials">KD</span><b>Kaye D.</b><span>SugoBai verification team</span></div>
    <div class="call-self">${self ? `<img src="${esc(self)}" alt="You" />` : `<span class="avatar-initials">${esc(initials(a.name))}</span>`}</div>
    <div class="call-caption" aria-live="polite"><p>${esc(fill(line))}</p>
      <button class="btn ${step === CALL_SCRIPT.length - 1 ? "btn-danger" : "btn-primary"} btn-block" type="button" data-action="call-next">${step === CALL_SCRIPT.length - 1 ? icon("phone-disconnect") : ""}${esc(reply)}</button>
    </div>
    <div class="call-controls">
      <span class="call-btn">${icon("microphone")}</span><span class="call-btn">${icon("video-camera")}</span>
      <button class="call-btn is-end" type="button" data-action="call-leave" aria-label="Leave call">${icon("phone-disconnect")}</button>
    </div>
  </div>`;
};

SCREENS.Approved = () => {
  const a = DB.approvedPreview || myWorker();
  const preview = !!DB.approvedPreview;
  return `<div class="approved">
    ${avatar(a, 96, { verified: true })}
    <h1>${preview ? "Your approval preview" : "You're a verified pro"}</h1>
    <p>${preview ? "After approval, customers" : "Customers"} in ${esc([a.area, ...(a.travel || [])].join(", "))} can ${preview ? "find you" : "now find you"}.</p>
    <ul class="checks">
      <li>${icon("seal-check")}<span><b>ID verified</b>On your profile and every quote</span></li>
      <li>${icon("certificate")}<span><b>${a.credential?.title.includes("PRC") ? "PRC" : "TESDA"} checked</b>${esc(a.credential?.title || "")}</span></li>
      <li>${icon("coins")}<span><b>${WELCOME_CREDITS} welcome credits</b>${preview ? "Granted after a real approval" : "Enough for about 5 quotes on minor jobs"}</span></li>
    </ul>
    <button class="btn btn-primary btn-block" type="button" data-action="approved-done">${preview ? "Return to pro home" : "See jobs near you"}</button>
  </div>`;
};

/* ---------- Customers: ID check before the first request ---------- */
SCREENS.VerifyId = () => {
  if (state.verifying) {
    const since = Date.now() - state.verifying;
    const steps = [["identification-card", "Reading your ID", 1500], ["user-focus", "Matching your selfie", 3200], ["seal-check", "Done", 4200]];
    return `${navHeader({ title: "Verify your ID" })}<section class="status-hero"><span class="status-icon">${icon("shield-check")}</span><h1>Checking your ID</h1><p>This takes a few seconds.</p></section>
      <ol class="tracker">${steps.map(([i, label, t], n) => {
        const done = since > t;
        const now = !done && (n === 0 || since > steps[n - 1][2]);
        return `<li class="${done ? "is-done" : now ? "is-now" : ""}"><span class="tracker-dot">${icon(done ? "check" : i, "icon-sm")}</span><span>${label}</span></li>`;
      }).join("")}</ol>`;
  }
  return `${navHeader({ title: "Verify your ID" })}
    <form class="form-screen" data-form="verify-id">
      <p class="form-intro">Pros verify their ID to work on SugoBai. Customers do too, before their first request, so pros know who they're visiting.</p>
      <label class="field">ID type<select name="idType">${ID_TYPES.map((t) => `<option>${t}</option>`).join("")}</select></label>
      <div class="id-slots">
        ${fieldset("Front of your ID", photoSlot("idFront", { src: drafts.idFront, label: "Take a photo", icon: "identification-card", cls: "is-doc" }))}
        ${fieldset("A selfie", photoSlot("selfie", { src: drafts.selfie, label: "Take a selfie", icon: "user-focus", capture: "user", size: 480, cls: "is-face" }))}
      </div>
      <p class="fine">${icon("lock-simple", "icon-sm")}Your photos are used for this check only. Pros see the "ID verified" badge, never the ID.</p>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">Verify my ID</button>
    </form>`;
};

/* ---------- Edit pro profile (after approval) ---------- */
SCREENS.WorkerEdit = () => {
  const w = myWorker();
  const work = [0, 1, 2].map((i) => w.work?.[i] || { title: "", photo: "" });
  return `${navHeader({ title: "Edit pro profile" })}
    <form class="form-screen" data-form="worker-edit">
      ${fieldset("Services", checkChips("services", SERVICES[w.category], w.services))}
      <label class="field">Where you're based<select name="area">${areaOptions(w.area)}</select></label>
      ${fieldset("Other barangays you'll go to", checkChips("travel", Object.keys(AREAS), w.travel || []))}
      ${fieldset("Days you work", checkChips("days", DAYS, w.days || []))}
      <label class="field">Hours<select name="hours">${HOURS.map((h) => `<option ${h === w.hours ? "selected" : ""}>${h}</option>`).join("")}</select></label>
      <div class="field-row">
        <label class="field">Starting rate (₱)<input name="rate" type="number" inputmode="numeric" min="100" max="100000" step="10" required value="${esc(w.rate)}" /></label>
        <label class="field">Per<select name="unit">${UNITS.map((u) => `<option ${u === w.unit ? "selected" : ""}>${u}</option>`).join("")}</select></label>
      </div>
      <label class="check"><input type="checkbox" name="from" ${w.from ? "checked" : ""} /><span>This is a starting price.</span></label>
      ${fieldset("Photos of past work", `<div class="work-slots">${work.map((x, i) => `<div class="work-slot">${photoSlot(`work${i}`, { src: x.photo })}
        <input name="workTitle${i}" maxlength="60" placeholder="What was the job?" value="${esc(x.title)}" aria-label="Caption for photo ${i + 1}" /></div>`).join("")}</div>`)}
      <p class="fine">To change your trade or credential, message SugoBai help. It needs a new check.</p>
      <p class="form-error" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">Save changes</button>
    </form>`;
};

/* ---------- Sugo Credits ---------- */
function spotlightTaken(area) {
  return Object.values(DB.workers).filter((w) => w.id !== DB.me && w.area === area && isPromoted(w)).length;
}

SCREENS.Wallet = () => {
  const self = myWorker();
  const base = BUNDLES[0].price / BUNDLES[0].credits;
  const taken = spotlightTaken(self.area);
  const spot = isPromoted(self)
    ? `<p class="spot-on">${icon("megaphone", "icon-sm")}You're Promoted in ${esc(self.area)} until ${fmtDate(self.spotlightUntil)}.</p>
       <button class="btn btn-secondary btn-block" type="button" data-action="spotlight">Add ${SPOTLIGHT.days} more days, ${money(SPOTLIGHT.price)}</button>`
    : taken >= SPOTLIGHT.perArea ? `<p class="quiet">All ${SPOTLIGHT.perArea} spots in ${esc(self.area)} are taken this week. Check again in a few days.</p>`
    : `<button class="btn btn-secondary btn-block" type="button" data-action="spotlight">Get Spotlight, ${money(SPOTLIGHT.price)}</button>`;
  return `${navHeader({ title: "Sugo Credits" })}
    <section class="wallet-hero">
      <span class="wallet-balance">${icon("coins")}<b>${DB.wallet.balance}</b></span>
      <p>credits, worth ${money(DB.wallet.balance * CREDIT_PRICE)}. You spend credits only when you send a quote.</p>
    </section>
    <section class="section">
      ${sectionHead("Buy credits")}
      <div class="bundles">${BUNDLES.map((b, i) => {
        const save = Math.round((1 - b.price / b.credits / base) * 100);
        return `<button class="bundle" type="button" data-action="buy" data-id="${i}"><b>${b.credits}</b><span>credits</span><strong>${money(b.price)}</strong>${save > 0 ? `<small>Save ${save}%</small>` : `<small>${money(CREDIT_PRICE)} each</small>`}</button>`;
      }).join("")}</div>
    </section>
    <section class="section spotlight">
      ${sectionHead("Barangay Spotlight")}
      <p class="quiet">Show first when customers in ${esc(self.area)} look for ${esc(categoryById(self.category).plural.toLowerCase())}, for ${SPOTLIGHT.days} days. Marked “Promoted”. Only ${SPOTLIGHT.perArea} pros per barangay, ${SPOTLIGHT.perArea - taken > 0 ? `${SPOTLIGHT.perArea - taken} ${SPOTLIGHT.perArea - taken === 1 ? "spot" : "spots"} open` : "all taken"}. It doesn't change your rating or badges.</p>
      ${spot}
    </section>
    <section class="section">
      ${sectionHead("What a quote costs")}
      <dl class="items items-plain">
        <div><dt>Minor job, budget under ${money(1000)}</dt><dd>${creditsLabel(3)}</dd></div>
        <div><dt>Standard job, ${money(1000)} to ${money(3000)}</dt><dd>${creditsLabel(5)}</dd></div>
        <div><dt>Major job, over ${money(3000)}</dt><dd>${creditsLabel(8)}</dd></div>
        <div><dt>Book again, a past customer asks you</dt><dd>${creditsLabel(2)}</dd></div>
      </dl>
      <p class="fine">Credits come back if the customer cancels, or doesn't choose within 48 hours.</p>
    </section>
    <section class="section">
      ${sectionHead("History")}
      ${DB.wallet.entries.length ? `<div class="list">${DB.wallet.entries.map((e) => row({
        lead: rowIcon({ buy: "coins", welcome: "sparkle", quote: "paper-plane-right", refund: "arrow-counter-clockwise", spotlight: "megaphone" }[e.kind] || "receipt"),
        title: esc(e.label),
        meta: `${esc(fmtWhen(e.at))}${e.price ? `, ${money(e.price)}` : ""}`,
        end: e.credits ? `<span class="row-end amount ${e.credits > 0 ? "is-plus" : ""}">${e.credits > 0 ? "+" : ""}${e.credits}</span>` : "",
        action: e.jobId && jobById(e.jobId) ? "open-job" : "", id: e.jobId || "",
      })).join("")}</div>` : `<p class="quiet">Nothing yet.</p>`}
    </section>`;
};

// Store checkout, simulated: Google Play billing in the launched app.
function checkoutSheet(item) {
  return sheet("Checkout", `<div class="checkout">
    <div class="sheet-job">${rowIcon(item.icon, "is-accent")}<div><b>${esc(item.title)}</b><span>${esc(item.sub)}</span></div><strong>${money(item.price)}</strong></div>
    ${fieldset("Pay with", optionGrid("pay", ["GCash", "Maya", "Card"], "GCash"))}
    <p class="test-mode">${icon("warning-circle", "icon-sm")}Test mode: you won't be charged.</p>
    <button class="btn btn-primary btn-block" type="button" data-action="confirm-buy" data-id="${esc(item.key)}">Pay ${money(item.price)}</button>
  </div>`);
}
