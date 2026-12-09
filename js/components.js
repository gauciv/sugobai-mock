// Template components. Each returns an HTML string.

function icon(name, cls = "") {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// People are shown as ID-photo squares, not circles: the app is about knowing who comes to your house.
function avatar(person, size = 44, { verified = false } = {}) {
  const badge = verified ? `<span class="avatar-badge" title="ID verified">${icon("seal-check")}</span>` : "";
  const face = person?.photo
    ? `<img src="${esc(person.photo)}" alt="" width="${size}" height="${size}" loading="lazy" />`
    : `<span class="avatar-initials">${esc(initials(person?.name))}</span>`;
  return `<span class="avatar" style="--size:${size}px">${face}${badge}</span>`;
}

// Verified ID, rating, jobs done. Same order and form everywhere a worker appears.
function trustLine(worker, { jobs = true } = {}) {
  const s = workerStats(worker);
  const id = worker.idVerified ? `<span class="trust-item trust-verified">${icon("seal-check")}ID verified</span>` : "";
  const rating = s.rating != null
    ? `<span class="trust-item">${icon("star-fill")}<b>${s.rating.toFixed(1)}</b><span>(${s.reviews})</span></span>`
    : `<span class="trust-item trust-new">${icon("sparkle")}New on SugoBai</span>`;
  const done = jobs && s.jobs ? `<span class="trust-item">${icon("check-circle")}${s.jobs}<span>${s.jobs === 1 ? "job" : "jobs"}</span></span>` : "";
  return `<div class="trust">${id}${rating}${done}</div>`;
}

// A price set like a hand-lettered tag: the number in condensed heavy type, the unit underneath.
function priceTag(worker, cls = "") {
  return `<span class="price-tag ${cls}">${worker.from ? `<small>from</small>` : ""}<b>${money(worker.rate)}</b><span>per ${esc(worker.unit)}</span></span>`;
}

function availability(worker) {
  return worker.available
    ? `<span class="availability is-today">Available today</span>`
    : `<span class="availability">Not taking jobs today</span>`;
}

function saveButton(worker, saved, cls = "") {
  const label = saved ? `Remove ${worker.name} from saved` : `Save ${worker.name}`;
  return `<button class="icon-btn save ${cls} ${saved ? "is-on" : ""}" type="button" data-action="save" data-id="${esc(worker.id)}" aria-pressed="${saved}" aria-label="${esc(label)}">${icon(saved ? "heart-fill" : "heart")}</button>`;
}

// One worker in a list. The whole entry opens the profile; save is its own button above the link.
function proItem(worker, { from } = {}) {
  const cat = categoryById(worker.category);
  const km = distanceKm(from, worker.area);
  const photos = (worker.work || []).filter((w) => w.photo).slice(0, 3);
  return `<article class="pro">
    <button class="pro-link" type="button" data-action="open-worker" data-id="${esc(worker.id)}"><span class="visually-hidden">View ${esc(worker.name)}</span></button>
    <div class="pro-head">
      ${avatar(worker, 52, { verified: worker.idVerified })}
      <div class="pro-id">
        <h3>${esc(worker.name)}</h3>
        <p>${esc(cat.trade)} in ${esc(worker.area)}${km ? `, ${km} km` : ""}</p>
      </div>
      ${priceTag(worker)}
    </div>
    ${trustLine(worker)}
    ${photos.length ? `<div class="pro-work">${photos.map((w) => `<img src="${esc(w.photo)}" alt="${esc(w.title)}" loading="lazy" />`).join("")}</div>` : ""}
    <div class="pro-foot">${availability(worker)}${worker.id === DB.me ? "" : saveButton(worker, DB.saved.includes(worker.id))}</div>
  </article>`;
}

function proList(workers, from) {
  return `<div class="pro-list">${workers.map((w) => proItem(w, { from })).join("")}</div>`;
}

// Placeholder entries shown while results load.
function skeletonList(count) {
  const item = `<div class="skeleton-item" aria-hidden="true">
    <div class="skeleton-head"><span class="skeleton skeleton-square"></span><span class="skeleton-lines"><span class="skeleton" style="width:60%"></span><span class="skeleton" style="width:40%"></span></span></div>
    <span class="skeleton skeleton-block"></span>
  </div>`;
  return `<div class="pro-list" role="status"><span class="visually-hidden">Loading</span>${item.repeat(count)}</div>`;
}

function pageHeader(title, { sub = "", end = "" } = {}) {
  return `<header class="page-header"><div class="page-header-row"><h1>${esc(title)}</h1>${end}</div>${sub ? `<p>${sub}</p>` : ""}</header>`;
}

function navHeader({ title = "", back = "back", end = "", cls = "" } = {}) {
  return `<header class="nav-header ${cls}">
    <button class="icon-btn" type="button" data-action="${back}" aria-label="Back">${icon("arrow-left", "icon-lg")}</button>
    <div class="nav-header-title">${title}</div>
    ${end}
  </header>`;
}

function emptyState({ icon: name, title, text, action = "" }) {
  return `<div class="empty"><span class="empty-icon">${icon(name)}</span><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;
}

function row({ lead, title, meta = "", end = "", action, id = "", top = "", cls = "" }) {
  const attrs = action ? `type="button" data-action="${action}" ${id ? `data-id="${esc(id)}"` : ""}` : "";
  const tag = action ? "button" : "div";
  return `<${tag} class="row ${cls}" ${attrs}>${lead}<span class="row-body">${top || `<span class="row-title">${title}</span>`}${meta ? `<span class="row-meta">${meta}</span>` : ""}</span>${end}</${tag}>`;
}

function rowIcon(name, cls = "") {
  return `<span class="row-icon ${cls}">${icon(name)}</span>`;
}

function chevron() {
  return `<span class="row-end">${icon("caret-right")}</span>`;
}

function sectionHead(title, end = "") {
  return `<div class="section-head"><h2>${esc(title)}</h2>${end}</div>`;
}

function sheet(title, body) {
  return `<div class="sheet-backdrop" data-action="close-sheet">
    <section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2><button class="icon-btn" type="button" data-action="close-sheet" aria-label="Close">${icon("x")}</button></div>
      ${body}
    </section>
  </div>`;
}

function areaOptions(selected) {
  return Object.keys(AREAS).map((a) => `<option ${a === selected ? "selected" : ""}>${esc(a)}</option>`).join("");
}

// A row of radio "keys", used for service, unit and start-day choices.
function optionGrid(name, options, checked, { cols = 3 } = {}) {
  return `<div class="option-grid" style="--cols:${cols}">${options.map((o) => {
    const value = typeof o === "string" ? o : o.value;
    const label = typeof o === "string" ? o : o.label;
    return `<label class="option"><input type="radio" name="${name}" value="${esc(value)}" ${value === checked ? "checked" : ""} required /><span>${o.icon ? icon(o.icon) : ""}${esc(label)}</span></label>`;
  }).join("")}</div>`;
}

function fieldset(legend, inner) {
  return `<fieldset class="field"><legend>${esc(legend)}</legend>${inner}</fieldset>`;
}
