// Sample people and jobs. The web demo loads them into memory (js/demo.js); scripts/seed.mjs writes the
// same records to Firestore as real accounts, so the Android app isn't empty. Times are relative to `now`.
// Names are fictional; photos are credited in ASSETS_CREDITS.md.

function sampleData(now = Date.now()) {
  const min = (n) => now - n * 60000;
  const hr = (n) => now - n * 3600000;
  const day = (n) => now - n * 86400000;
  const photo = (id) => `assets/people/${id}.webp`;

  // Customers. Rating is what pros gave them; hires are jobs before the sample starts.
  const people = [
    ["mika", "Mika Ramos", "Tejero", 2026, 4.9, 6],
    ["joy", "Joy Rosales", "Carreta", 2026, 5.0, 9],
    ["paolo", "Paolo Diaz", "Tinago", 2026, 4.8, 4],
    ["lena", "Lena Mercado", "Lorega San Miguel", 2026, 4.9, 7],
    ["carlo", "Carlo Mendoza", "T. Padilla", 2026, 4.7, 3],
    ["bea", "Bea Villanueva", "Tinago", 2026, 5.0, 11],
    ["nestor", "Nestor Gabuya", "Carreta", 2026, 4.8, 2],
    ["rhea", "Rhea Uy", "T. Padilla", 2026, 4.9, 2],
    ["arnel", "Arnel Sy", "Lorega San Miguel", 2026, 4.8, 3],
    ["grace", "Grace Sanchez", "Tejero", 2026, 5.0, 5],
    ["cherry", "Cherry Lim", "Tinago", 2026, 4.9, 1],
    ["luis", "Luis Tumulak", "Carreta", 2026, 4.8, 2],
  ].map(([id, name, area, since, rating, hires]) => ({
    id, name, area, since, rating, hires, photo: photo(id), idVerified: true, verification: { idType: "PhilSys National ID", at: day(40) },
  }));

  const verified = (d) => ({ idType: "PhilSys National ID", at: day(d) });
  const workers = [
    { id: "jun", name: "Jun Cabahug", category: "electrical", area: "Tejero", travel: ["Carreta", "T. Padilla", "Tinago"],
      services: ["Ceiling fans", "Lights and fixtures", "Outlets and switches", "Breakers and panels"],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours: "8 AM to 5 PM", rate: 600, unit: "visit", from: true, available: true,
      credential: { title: "Electrical Installation and Maintenance NC II", number: "18072202003418", validUntil: 2028 },
      rating: 4.9, reviewCount: 38, jobsDone: 52, since: 2026, verification: verified(60),
      work: ["Kitchen wall lights", "Wall outlet replacement", "Pendant light installed"] },
    { id: "ana", name: "Ana Pacaña", category: "electrical", area: "T. Padilla", travel: ["Tejero", "Tinago", "Lorega San Miguel"],
      services: ["Outlets and switches", "Lights and fixtures", "Rewiring"],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri"], hours: "9 AM to 6 PM", rate: 500, unit: "visit", from: true, available: true,
      credential: { title: "Electrical Installation and Maintenance NC II", number: "21072202011275", validUntil: 2026 },
      rating: 4.8, reviewCount: 19, jobsDone: 23, since: 2026, verification: verified(55), spotlightUntil: now + 4 * 86400000,
      work: ["Switch installation", "Outlet wiring", "Safety check with a tester"] },
    { id: "arvin", name: "Arvin Tan", category: "electrical", area: "Carreta", travel: ["Tejero"],
      services: ["Outlets and switches", "Aircon wiring", "Breakers and panels"],
      days: ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], hours: "1 PM to 9 PM", rate: 550, unit: "visit", from: true, available: true,
      credential: { title: "Registered Master Electrician (PRC)", number: "0045127", validUntil: 2029 },
      rating: 4.7, reviewCount: 9, jobsDone: 12, since: 2026, verification: verified(30),
      work: ["Outlet strip wired", "Four-gang outlet installed", "Hallway ceiling light"] },
    { id: "rico", name: "Rico Abellana", category: "plumbing", area: "Lorega San Miguel", travel: ["T. Padilla", "Tejero"],
      services: ["Leaks and pipes", "Faucets and sinks", "Toilets", "Clogged drains"],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours: "7 AM to 4 PM", rate: 550, unit: "visit", from: true, available: false,
      credential: { title: "Plumbing NC II", number: "16072202007762", validUntil: 2027 },
      rating: 4.8, reviewCount: 42, jobsDone: 57, since: 2026, verification: verified(62),
      work: ["Water line repair", "New bathroom faucet", "Shower enclosure installed"] },
    { id: "ramil", name: "Ramil Ouano", category: "plumbing", area: "Tinago", travel: ["Tejero", "Carreta", "T. Padilla"],
      services: ["Clogged drains", "Leaks and pipes", "Water pumps and tanks"],
      days: ["Mon", "Wed", "Thu", "Fri", "Sat", "Sun"], hours: "8 AM to 5 PM", rate: 500, unit: "visit", from: true, available: true,
      credential: { title: "Plumbing NC II", number: "19072202004120", validUntil: 2027 },
      rating: 4.7, reviewCount: 14, jobsDone: 20, since: 2026, verification: verified(41), spotlightUntil: now + 2 * 86400000,
      work: ["New water lines roughed in", "Shower pipe stub-out", "Towel warmer hooked up"] },
    { id: "edgar", name: "Edgar Rosal", category: "plumbing", area: "Carreta", travel: ["Tejero", "Lorega San Miguel"],
      services: ["Toilets", "Faucets and sinks", "Water heaters", "Leaks and pipes"],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri"], hours: "8 AM to 5 PM", rate: 600, unit: "visit", from: true, available: true,
      credential: { title: "Plumbing NC II", number: "11072202000893", validUntil: 2026 },
      rating: 4.9, reviewCount: 35, jobsDone: 48, since: 2026, verification: verified(58),
      work: ["Shower and toilet installed", "Water line on a finished wall", "Bathroom vanity hookup"] },
    { id: "tomas", name: "Tomas Alcoseba", category: "carpentry", area: "Tejero", travel: ["Carreta", "Tinago"],
      services: ["Cabinets and shelves", "Furniture repair", "Doors and hinges"],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours: "7 AM to 4 PM", rate: 850, unit: "day", from: false, available: true,
      credential: { title: "Carpentry NC II", number: "12072202002251", validUntil: 2027 },
      rating: 4.9, reviewCount: 31, jobsDone: 40, since: 2026, verification: verified(61),
      work: ["Wooden corner shelf", "Cabinet hinge repair", "Narra table and stool"] },
    { id: "dodong", name: "Dodong Villaflor", category: "carpentry", area: "Lorega San Miguel", travel: ["T. Padilla", "Tejero", "Carreta"],
      services: ["Doors and hinges", "Ceilings and walls", "Termite damage", "Furniture repair"],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours: "7 AM to 4 PM", rate: 800, unit: "day", from: false, available: true,
      credential: { title: "Carpentry NC III", number: "09072202001184", validUntil: 2027 },
      rating: 4.8, reviewCount: 27, jobsDone: 35, since: 2026, verification: verified(50),
      work: ["Door edge planed to close", "Trim boards cut to size", "Old window frames restored"] },
  ].map((w) => ({
    spotlightUntil: null, ...w, photo: photo(w.id), idVerified: true,
    work: w.work.map((title, i) => ({ title, photo: `assets/work/${w.id}-${i + 1}.webp` })),
  }));

  const q = (items, when, at, credits) => ({ items: items.map(([label, amount]) => ({ label, amount })), total: items.reduce((t, [, a]) => t + a, 0), when, credits, at });
  const job = (j) => ({ details: "", invited: null, hired: null, stage: null, offers: {}, change: null, payment: null, times: {}, day: "This week", window: "Morning", ...j });

  const jobs = [
    // Jun's own home in Tejero: he hires pros too (the demo account).
    job({ id: "job-faucet", title: "Kitchen faucet keeps dripping", category: "plumbing", details: "Drips all night even when closed tight. Single-handle faucet, about 6 years old.", area: "Tejero", budget: 700, clientId: "jun", status: "Open", day: "Tomorrow", window: "Morning", createdAt: hr(3),
      offers: { ramil: q([["Labor", 400], ["Faucet cartridge", 250]], "Tomorrow", hr(2), 3), rico: q([["Labor", 450], ["Cartridge and O-rings", 300]], "This week", min(70), 3) } }),
    job({ id: "job-cabinet", title: "Cabinet door hanging off its hinge", category: "carpentry", details: "Upper kitchen cabinet. One hinge pulled out of the particle board.", area: "Tejero", budget: 600, clientId: "jun", status: "Hired", hired: "tomas", stage: "on-the-way", day: "Today", window: "Afternoon", createdAt: day(1),
      offers: { tomas: q([["Labor", 350], ["2 soft-close hinges", 180], ["Wood filler", 60]], "Today", hr(20), 3) }, times: { hired: hr(18), "on-the-way": min(12) } }),
    job({ id: "job-door", title: "Bathroom door won't close", category: "carpentry", details: "Door swelled after the rains and scrapes the frame.", area: "Tejero", budget: 900, clientId: "jun", status: "Done", hired: "dodong", stage: "finished", createdAt: day(12),
      offers: { dodong: q([["Labor", 600], ["Sanding and sealant", 150]], "Tomorrow", day(12), 3) },
      payment: { method: "Cash", matched: true, total: 750 }, times: { hired: day(12), finished: day(11), done: day(11) } }),

    // Jobs Jun can quote on as an electrician (he covers Tejero, Carreta, T. Padilla and Tinago).
    job({ id: "job-invite", title: "Check outlets before a party", category: "electrical", details: "Two outlets spark when plugged in. Want them checked before Saturday.", area: "Carreta", budget: 600, clientId: "joy", invited: "jun", status: "Open", day: "This week", window: "Afternoon", createdAt: min(40) }),
    job({ id: "job-fan", title: "Ceiling fan wobbles and hums", category: "electrical", details: "Sala fan, about 5 years old. Wobbles on high and the hum is getting louder.", area: "Tejero", budget: 800, clientId: "mika", status: "Open", day: "Tomorrow", window: "Morning", createdAt: min(25) }),
    job({ id: "job-breaker", title: "Breaker trips at night", category: "electrical", details: "Main breaker trips when the aircon and rice cooker run together. Old panel.", area: "Carreta", budget: 1500, clientId: "nestor", status: "Open", day: "Today", window: "Evening", createdAt: min(15),
      offers: { arvin: q([["Panel inspection", 500], ["20A breaker", 650], ["Labor", 400]], "Today", min(8), 5) } }),
    job({ id: "job-rewire", title: "Rewire the kitchen outlets", category: "electrical", details: "Outlets get warm. Old wiring, want it replaced with a dedicated line for the ref.", area: "Tinago", budget: 3500, clientId: "bea", status: "Open", day: "Weekend", window: "Morning", createdAt: hr(5),
      offers: { ana: q([["Labor, 1 day", 1800], ["Wire and conduit", 1400], ["Outlets", 450]], "This week", hr(4), 8), arvin: q([["Labor", 2000], ["Materials", 1700]], "This week", hr(3), 8) } }),
    job({ id: "job-switch", title: "Replace a dead light switch", category: "electrical", details: "Hallway switch stopped working. Bulb is fine.", area: "T. Padilla", budget: 400, clientId: "rhea", status: "Open", day: "This week", window: "Evening", createdAt: hr(6) }),
    // Jun's quotes waiting on an answer, and one the customer gave to someone else.
    job({ id: "job-aircon", title: "Aircon outlet is loose", category: "electrical", details: "The plug wobbles and the outlet gets warm.", area: "Tinago", budget: 500, clientId: "paolo", status: "Open", day: "Tomorrow", window: "Afternoon", createdAt: hr(4),
      offers: { jun: q([["Labor", 300], ["Heavy-duty outlet", 180]], "Tomorrow", hr(2), 3) } }),
    job({ id: "job-outlets", title: "Add two outlets in the bedroom", category: "electrical", details: "Concrete wall, surface wiring is fine.", area: "T. Padilla", budget: 900, clientId: "carlo", status: "Hired", hired: "ana", day: "Tomorrow", window: "Morning", createdAt: day(1),
      offers: { jun: q([["Labor", 450], ["2 outlets and wire", 420]], "Tomorrow", hr(22), 3), ana: q([["Labor", 400], ["Outlets, wire, molding", 380]], "Tomorrow", hr(21), 3) }, times: { hired: hr(19) } }),
    // Jun's jobs: one booked for tomorrow, two finished.
    job({ id: "job-porch", title: "Wall lights for the front porch", category: "electrical", details: "Two outdoor wall lights, already bought. Switch should be inside the door.", area: "Lorega San Miguel", budget: 1200, clientId: "lena", status: "Hired", hired: "jun", day: "Tomorrow", window: "Afternoon", createdAt: day(2),
      offers: { jun: q([["Labor", 700], ["Wire, box and switch", 350]], "Tomorrow", day(2), 5) }, times: { hired: hr(30) } }),
    job({ id: "job-grace", title: "Install a ceiling fan", category: "electrical", details: "Fan is already bought. Existing light fixture on the ceiling.", area: "Tejero", budget: 800, clientId: "grace", status: "Done", hired: "jun", stage: "finished", createdAt: day(6),
      offers: { jun: q([["Labor", 600], ["Fan bracket", 150]], "Today", day(6), 3) }, payment: { method: "GCash", matched: true, total: 750 }, times: { hired: day(6), finished: day(5), done: day(5) } }),
    job({ id: "job-cherry", title: "Fix a tripping breaker", category: "electrical", details: "Bathroom breaker trips when the heater is on.", area: "Tinago", budget: 1200, clientId: "cherry", status: "Done", hired: "jun", stage: "finished", createdAt: day(9),
      offers: { jun: q([["Labor", 500], ["30A breaker", 550]], "Tomorrow", day(9), 5) }, change: { items: [{ label: "Labor", amount: 500 }, { label: "30A breaker", amount: 550 }, { label: "Heater wire replaced", amount: 250 }], total: 1300, reason: "The heater wire was burnt at the terminal. It had to be replaced for the breaker to hold.", status: "approved", at: day(8) },
      payment: { method: "Cash", matched: true, total: 1300 }, times: { hired: day(9), finished: day(8), done: day(8) } }),

    // The rest of the marketplace.
    job({ id: "job-drain", title: "Clogged bathroom drain", category: "plumbing", details: "Water pools in the shower. Already tried a plunger.", area: "Carreta", budget: 600, clientId: "luis", status: "Open", day: "Today", window: "Afternoon", createdAt: min(50),
      offers: { edgar: q([["Labor", 400], ["Drain snake rental", 100]], "Today", min(30), 3) } }),
    job({ id: "job-pump", title: "Water pump won't start", category: "plumbing", details: "Pump hums but no water comes up from the tank.", area: "Tinago", budget: 2500, clientId: "paolo", status: "Open", day: "Tomorrow", window: "Morning", createdAt: hr(2) }),
    job({ id: "job-toilet", title: "Running toilet", category: "plumbing", details: "Flush keeps running for minutes after each use.", area: "Lorega San Miguel", budget: 500, clientId: "arnel", status: "Open", day: "This week", window: "Morning", createdAt: hr(7),
      offers: { rico: q([["Labor", 300], ["Flapper and fill valve", 220]], "This week", hr(6), 3) } }),
    job({ id: "job-termite", title: "Termites in the door frame", category: "carpentry", details: "Soft wood at the bottom of the back door frame. Saw tiny tunnels.", area: "Lorega San Miguel", budget: 4000, clientId: "lena", status: "Open", day: "This week", window: "Morning", createdAt: hr(9),
      offers: { dodong: q([["Labor, 2 days", 1600], ["Frame lumber", 1400], ["Termite treatment", 900]], "This week", hr(8), 8) } }),
    job({ id: "job-shelf", title: "Build shelves in the sala", category: "carpentry", details: "Three floating shelves for books, about 1 meter each.", area: "Tejero", budget: 2000, clientId: "grace", status: "Open", day: "Weekend", window: "Morning", createdAt: hr(10) }),
    job({ id: "job-heater", title: "Install a shower heater", category: "plumbing", details: "Heater is already bought. Need it connected to the existing line.", area: "Carreta", budget: 1800, clientId: "joy", status: "Done", hired: "edgar", stage: "finished", createdAt: day(14),
      offers: { edgar: q([["Labor", 900], ["Fittings", 650]], "Tomorrow", day(14), 5) }, payment: { method: "GCash", matched: true, total: 1550 }, times: { hired: day(14), finished: day(13), done: day(13) } }),
  ];

  // Private details: only the customer and the hired pro see them.
  const secrets = {
    "job-cabinet": { address: "45 Sitio Sto. Niño, Tejero", gate: "4821" },
    "job-door": { address: "45 Sitio Sto. Niño, Tejero", gate: "1937" },
    "job-porch": { address: "12-B Lorega Street, Lorega San Miguel", gate: "6054" },
    "job-grace": { address: "8 Sitio Kalubihan, Tejero", gate: "3310" },
    "job-cherry": { address: "Unit 3, 21 Tinago Road, Tinago", gate: "7742" },
    "job-outlets": { address: "77 T. Padilla Street, T. Padilla", gate: "5186" },
    "job-heater": { address: "3 Sitio Lawis, Carreta", gate: "2068" },
  };

  const review = (jobId, workerId, clientId, stars, text, at) => ({ id: jobId, jobId, workerId, clientId, stars, text, at });
  const reviews = [
    review("job-door", "dodong", "jun", 5, "Planed the door and sealed the edge. It closes without a sound now.", day(11)),
    review("job-grace", "jun", "grace", 5, "Arrived on time, installed the fan and cleaned up after. He showed me the breaker he used.", day(5)),
    review("job-cherry", "jun", "cherry", 5, "Found a burnt heater wire and asked before adding it to the bill. Fair and careful.", day(8)),
    review("job-heater", "edgar", "joy", 5, "Explained the quote clearly and finished on time. The heater works great.", day(13)),
    review("old-rico-1", "rico", "mika", 5, "Fixed the leak under the sink in under an hour. Fair price.", day(40)),
    review("old-ana-1", "ana", "lena", 5, "Checked all our outlets before we moved in and found two loose ones.", day(35)),
    review("old-tomas-1", "tomas", "joy", 5, "The shelves are solid and he matched the wood to our cabinets.", day(50)),
    review("old-ramil-1", "ramil", "joy", 4, "Unclogged our kitchen drain in 20 minutes and showed me what caused it.", day(30)),
    review("old-arvin-1", "arvin", "carlo", 5, "Added an outlet for our aircon and labeled the breaker. Polite and careful.", day(25)),
    review("old-edgar-1", "edgar", "bea", 5, "Fixed the running toilet and a leaking faucet in one visit.", day(45)),
    review("old-dodong-1", "dodong", "arnel", 5, "Rehung our warped bedroom door. It closes properly for the first time in years.", day(28)),
  ];
  const clientReviews = [
    review("job-grace", "jun", "grace", 5, "Fan was already unboxed and the area was clear. Paid through GCash right away.", day(5)),
    review("job-cherry", "jun", "cherry", 5, "Approved the extra wire quickly in the app. Easy to work with.", day(8)),
    review("job-heater", "edgar", "joy", 5, "Sent clear details and was home on time.", day(13)),
    review("job-door", "dodong", "jun", 5, "Gate code ready and paid in cash on the spot.", day(11)),
  ];

  // Jun's Sugo Credits as a pro: welcome credits, a bundle, and what his quotes cost.
  const wallet = {
    jun: [
      ["welcome", 20, 0, "Welcome credits", null, day(60)],
      ["buy", 50, 336, "Bought 50 credits", null, day(20)],
      ["quote", -3, 0, "Quote: Install a ceiling fan", "job-grace", day(6)],
      ["quote", -5, 0, "Quote: Fix a tripping breaker", "job-cherry", day(9)],
      ["quote", -5, 0, "Quote: Wall lights for the front porch", "job-porch", day(2)],
      ["quote", -3, 0, "Quote: Add two outlets in the bedroom", "job-outlets", hr(22)],
      ["quote", -3, 0, "Quote: Aircon outlet is loose", "job-aircon", hr(2)],
    ].map(([kind, credits, price, label, jobId, at], i) => ({ id: `e${i}`, kind, credits, price, label, jobId, at })),
  };

  return { people, workers, jobs, secrets, reviews, clientReviews, wallet };
}

if (typeof module !== "undefined") module.exports = { sampleData };
