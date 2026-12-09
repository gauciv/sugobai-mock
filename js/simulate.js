// Sample pros and customers respond to what you do, so one phone can walk through a whole job:
// your posted job gets quotes, the pro you hire heads over, a customer you quoted hires you and pays.
// Each sample person acts through the same API as you (window.SIM_ADAPTER: in memory on the web demo,
// signed in as their own sample account in the app), so the rules apply to them too.
const SIM = (() => {
  const planned = new Set();
  const rand = (a, b) => a + Math.random() * (b - a);
  const round50 = (n) => Math.max(50, Math.round(n / 50) * 50);
  const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const isSample = (id) => !!window.SIM_ADAPTER?.isSample(id);

  function plan(key, delay, fn) {
    if (planned.has(key)) return;
    planned.add(key);
    setTimeout(async () => {
      try { await fn(await window.SIM_ADAPTER.as(key.split("|")[1])); window.dataChanged?.(); }
      catch (err) { console.warn("simulated", key, err?.code || err?.message); }
    }, delay);
  }

  const MATERIALS = {
    electrical: ["Wire and connectors", "Breaker", "Outlet and cover", "Switch and box"],
    plumbing: ["Fittings and tape", "Replacement part", "PVC pipe and glue", "Valve"],
    carpentry: ["Lumber", "Hinges and screws", "Wood filler and paint", "Brackets"],
  };
  function quoteFor(job, workerId) {
    const h = hash(job.id + workerId);
    const labor = round50(job.budget * rand(0.45, 0.6));
    const parts = round50(job.budget * rand(0.2, 0.45));
    const items = [{ label: "Labor", amount: labor }, { label: MATERIALS[job.category][h % 4], amount: parts }];
    return { items, total: labor + parts, when: WHEN[h % 2] };
  }
  const PRO_REVIEWS = ["Clear about the problem and paid right after the job.", "Had the area ready when I arrived. Easy to work with.", "Approved everything quickly in the app. Would work for them again."];
  const CLIENT_REVIEWS = ["Arrived on time, said the gate code, and explained the work before starting.", "Neat work and the price matched the quote.", "Careful and polite. Cleaned up before leaving."];

  // You're the customer; sample pros respond.
  function asCustomer(job) {
    const id = job.id;
    if (job.status === "Open" && !isFull(job)) {
      const reach = (w) => [w.area, ...(w.travel || [])].includes(job.area);
      const pros = job.invited ? [workerById(job.invited)].filter(Boolean)
        : Object.values(DB.workers).filter((w) => w.category === job.category && reach(w));
      pros.filter((w) => isSample(w.id) && !job.offers?.[w.id]).slice(0, MAX_QUOTES - quoteCount(job)).forEach((w, i) => {
        plan(`quote|${w.id}|${id}`, 5000 + i * 7000 + rand(0, 3000), (api) => api.sendQuote(id, quoteFor(job, w.id)));
      });
    }
    if (job.status === "Hired" && isSample(job.hired)) {
      const pro = job.hired;
      if (!job.stage) plan(`otw|${pro}|${id}`, 6000, (api) => api.setStage(id, "on-the-way"));
      if (job.stage === "on-the-way") plan(`arrive|${pro}|${id}`, 9000, (api) => api.setStage(id, "arrived"));
      if (job.stage === "working") {
        const wantsChange = hash(id) % 3 === 0 && !job.change;
        if (wantsChange) {
          const extra = round50(agreedPrice(job) * 0.2);
          const base = job.offers[pro].items;
          plan(`change|${pro}|${id}`, 9000, (api) => api.proposeChange(id, {
            items: [...base, { label: "Extra part found on site", amount: extra }], total: sum(base) + extra,
            reason: "Once I opened it up, one more part was worn out. It needs replacing for the repair to last.",
          }));
        } else if (!job.change || job.change.status !== "pending") {
          plan(`finish|${pro}|${id}`, 11000, (api) => api.setStage(id, "finished"));
        }
      }
    }
    if (job.status === "Done" && isSample(job.hired) && !DB.clientReviews.some((r) => r.jobId === id)) {
      plan(`rate|${job.hired}|${id}`, 5000, (api) => api.reviewClient(id, { stars: 5, text: PRO_REVIEWS[hash(id) % 3] }));
    }
  }

  // You're the pro; the sample customer responds to quotes you sent in this session.
  function asPro(job) {
    const id = job.id;
    const client = job.clientId;
    const mine = job.offers?.[DB.me];
    if (job.status === "Open" && mine && typeof mine.at === "number" && Date.now() - mine.at < 30 * 60000) {
      plan(`hire|${client}|${id}`, 12000, (api) => api.hire(id, DB.me));
    }
    if (job.status === "Hired" && job.hired === DB.me) {
      if (job.stage === "arrived") plan(`code|${client}|${id}`, 6000, (api) => api.setStage(id, "working"));
      if (job.change?.status === "pending") plan(`answer|${client}|${id}|${job.change.at}`, 7000, (api) => api.answerChange(id, true));
      if (job.stage === "finished") {
        plan(`pay|${client}|${id}`, 8000, (api) => api.completeJob(id, {
          method: PAY_METHODS[hash(id) % 2], matched: true, stars: 5, text: CLIENT_REVIEWS[hash(id) % 3],
        }));
      }
    }
  }

  function tick() {
    if (!DB.me || !DB.loaded || !window.SIM_ADAPTER) return;
    for (const job of DB.jobs) {
      if (job.clientId === DB.me) asCustomer(job);
      else if (isSample(job.clientId)) asPro(job);
    }
  }
  setInterval(tick, 3000);
  return { tick };
})();
