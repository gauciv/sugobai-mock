// Security rules tests: the app's real write paths (src/live.js) must pass, and the attacks must fail.
// Run with: npm run test:rules   (needs JDK 21+ for the Firestore emulator)
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, collection, setDoc, updateDoc, getDoc, getDocs, writeBatch, deleteDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";

const env = await initializeTestEnvironment({ projectId: "demo-sugobai", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
const as = (uid, email = `${uid}@mail.test`) => env.authenticatedContext(uid, { email }).firestore();
const anon = env.unauthenticatedContext().firestore();
// alice: customer. bob, carol: pros (electrical, plumbing). dan: unverified pro. sam: sample account.
const A = as("alice"), B = as("bob"), C = as("carol"), D = as("dan"), S = as("sam", "sam@sugobai.example");
const PHOTO = "data:image/jpeg;base64," + "A".repeat(150000);
const now = () => Date.now();
let pass = 0, fail = 0;
async function t(name, p, ok = true) {
  try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; console.log("  ok  ", name); }
  catch (e) { fail++; console.log("  FAIL", name, "->", e.message.slice(0, 200)); }
}
const user = (name, extra = {}) => ({ name, area: "Tejero", photo: "", since: 2026, createdAt: now(), idVerified: false, verification: null, ...extra });
const verified = { idVerified: true, verification: { idType: "UMID", at: now() } };
const worker = (name, extra = {}) => ({
  name, photo: "", category: "electrical", services: ["Ceiling fans"], area: "Tejero", travel: ["Carreta"], days: ["Mon", "Tue"], hours: "8 AM to 5 PM",
  rate: 600, unit: "visit", from: true, available: true,
  credential: { title: "Electrical Installation and Maintenance NC II", number: "18072202003418", validUntil: 2028 },
  work: [{ title: "Lights", photo: "data:image/jpeg;base64,/9j/AAAA" }],
  idVerified: false, status: "review", verification: { idType: "UMID", callSlot: "Now, next free reviewer", submittedAt: now() - 60000 },
  since: 2026, spotlightUntil: null, updatedAt: now(), ...extra,
});
const approve = (db, uid) => updateDoc(doc(db, "workers", uid), { idVerified: true, status: "approved", "verification.approvedAt": now(), updatedAt: now() });
const job = (extra = {}) => ({
  title: "Fan wobbles", category: "electrical", details: "", area: "Tejero", budget: 800, day: "Tomorrow", window: "Morning",
  clientId: "alice", invited: null, status: "Open", hired: null, stage: null, offers: {}, change: null, payment: null, times: {}, createdAt: now(), ...extra,
});
const quote = (credits = 3, extra = {}) => ({ items: [{ label: "Labor", amount: 400 }, { label: "Bracket", amount: 150 }], total: 550, when: "Tomorrow", credits, at: now(), ...extra });
function post(db, id, data, address = "45 Sitio Sto. Nino") {
  const batch = writeBatch(db);
  batch.set(doc(db, "jobs", id), data);
  batch.set(doc(db, "jobs", id, "private", "details"), { address, gate: null });
  return batch.commit();
}
function hire(db, id, workerId, gate = "4821") {
  const batch = writeBatch(db);
  batch.update(doc(db, "jobs", id), { status: "Hired", hired: workerId, "times.hired": now() });
  batch.update(doc(db, "jobs", id, "private", "details"), { gate });
  return batch.commit();
}
const step = (db, id, stage) => updateDoc(doc(db, "jobs", id), { stage, [`times.${stage}`]: now() });

console.log("users");
await t("anon cannot read users", getDocs(collection(anon, "users")), false);
await t("alice signs up", setDoc(doc(A, "users/alice"), user("Alice Reyes")));
await t("bob signs up", setDoc(doc(B, "users/bob"), user("Bob Cruz")));
await t("carol signs up", setDoc(doc(C, "users/carol"), user("Carol Diaz")));
await t("dan signs up", setDoc(doc(D, "users/dan"), user("Dan Uy")));
await t("alice cannot write bob's profile", setDoc(doc(A, "users/bob"), user("Hacked")), false);
await t("extra field refused", updateDoc(doc(A, "users/alice"), { isAdmin: true }), false);
await t("url photo refused", updateDoc(doc(A, "users/alice"), { photo: "https://evil.example/p.png" }), false);
await t("sample photo path allowed", updateDoc(doc(A, "users/alice"), { photo: "assets/people/mika.webp" }));
await t("path traversal photo refused", updateDoc(doc(A, "users/alice"), { photo: "assets/../secret.webp" }), false);
await t("verified without verification refused", updateDoc(doc(A, "users/alice"), { idVerified: true }), false);
await t("alice verifies her ID", updateDoc(doc(A, "users/alice"), verified));
await t("createdAt immutable", updateDoc(doc(A, "users/alice"), { createdAt: now() - 1000 }), false);
await t("future time refused", updateDoc(doc(A, "users/alice"), { verification: { idType: "UMID", at: now() + 3600000 } }), false);
await t("rating on a profile refused", updateDoc(doc(A, "users/alice"), { rating: 5 }), false);
await t("normal account can't set a sample key", updateDoc(doc(A, "users/alice"), { sample: "alice" }), false);
await t("normal account can't write history", setDoc(doc(A, "history/alice"), { hires: 40 }), false);
await t("sample account marks its profile", setDoc(doc(S, "users/sam"), user("Sam Sample", { ...verified, sample: "sam" })));
await t("sample account writes its history", setDoc(doc(S, "history/sam"), { rating: 4.9, hires: 6 }));
await t("sample history out of range refused", setDoc(doc(S, "history/sam"), { rating: 9 }), false);
await t("sample account can't write another's history", setDoc(doc(S, "history/alice"), { hires: 1 }), false);
await t("bob reads users", getDocs(collection(B, "users")));

console.log("workers");
await t("bob applies (review)", setDoc(doc(B, "workers/bob"), worker("Bob Cruz")));
await t("carol applies as plumber", setDoc(doc(C, "workers/carol"), worker("Carol Diaz", { category: "plumbing", services: ["Toilets"], credential: { title: "Plumbing NC II", number: "1234567", validUntil: 2027 } })));
await t("dan applies", setDoc(doc(D, "workers/dan"), worker("Dan Uy")));
await t("can't create already approved", setDoc(doc(as("eve"), "workers/eve"), worker("Eve", { idVerified: true, status: "approved" })), false);
await t("name must match profile", setDoc(doc(as("frank"), "workers/frank"), worker("Someone Famous")), false);
await t("services from another trade refused", updateDoc(doc(B, "workers/bob"), { services: ["Toilets"], updatedAt: now() }), false);
await t("credential of another trade refused", setDoc(doc(as("gil"), "users/gil"), user("Gil")).then(() => setDoc(doc(as("gil"), "workers/gil"), worker("Gil", { credential: { title: "Plumbing NC II", number: "1234567", validUntil: 2027 } }))), false);
await t("4 work photos refused", updateDoc(doc(B, "workers/bob"), { work: Array(4).fill({ title: "x", photo: "data:image/jpeg;base64,AA" }), updatedAt: now() }), false);
await t("verified without approval refused", updateDoc(doc(B, "workers/bob"), { idVerified: true, updatedAt: now() }), false);
await t("bob approved", approve(B, "bob"));
await t("carol approved", approve(C, "carol"));
await t("approved can't go back to review", updateDoc(doc(B, "workers/bob"), { idVerified: false, status: "review", verification: { idType: "UMID", callSlot: "Now, next free reviewer", submittedAt: (await getDoc(doc(B, "workers/bob"))).data().verification.submittedAt }, updatedAt: now() }), false);
await t("category immutable", updateDoc(doc(B, "workers/bob"), { category: "plumbing", services: ["Toilets"], updatedAt: now() }), false);
await t("bob edits services and travel", updateDoc(doc(B, "workers/bob"), { services: ["Ceiling fans", "Rewiring"], travel: ["Carreta", "Tinago"], updatedAt: now() }));
await t("home barangay in travel refused", updateDoc(doc(B, "workers/bob"), { travel: ["Tejero"], updatedAt: now() }), false);
await t("spotlight 7 days", updateDoc(doc(B, "workers/bob"), { spotlightUntil: now() + 7 * 86400000, updatedAt: now() }));
await t("spotlight a month refused", updateDoc(doc(B, "workers/bob"), { spotlightUntil: now() + 30 * 86400000, updatedAt: now() }), false);
await t("normal pro can't set rating", updateDoc(doc(B, "workers/bob"), { rating: 5, reviewCount: 99, updatedAt: now() }), false);
await t("alice cannot edit bob's worker", updateDoc(doc(A, "workers/bob"), { rate: 100, updatedAt: now() }), false);
{
  const batch = writeBatch(B);
  batch.update(doc(B, "users/bob"), { name: "Bob C." });
  batch.update(doc(B, "workers/bob"), { name: "Bob C.", updatedAt: now() });
  await t("bob renames (user and worker together)", batch.commit());
}

console.log("jobs: posting");
await t("unverified customer can't post", post(D, "job-dan", job({ clientId: "dan" })), false);
await t("markup job ID refused", post(A, "<img src=x>", job()), false);
await t("job posted with private address", post(A, "job-fan", job()));
await t("job created already hired refused", post(A, "job-cheat", job({ status: "Hired", hired: "bob" })), false);
await t("job for someone else refused", post(A, "job-other", job({ clientId: "bob" })), false);
await t("private doc for someone else's job refused", setDoc(doc(B, "jobs/job-fan/private/details"), { address: "x", gate: null }), false);
await t("signed-in pro reads jobs", getDocs(collection(B, "jobs")));
await t("pro can't read address before hire", getDoc(doc(B, "jobs/job-fan/private/details")), false);
await t("customer reads address", getDoc(doc(A, "jobs/job-fan/private/details")));
await t("customer can't edit the posted title", updateDoc(doc(A, "jobs/job-fan"), { title: "Changed" }), false);

console.log("jobs: quotes");
await t("wrong credit cost refused", updateDoc(doc(B, "jobs/job-fan"), { "offers.bob": quote(1) }), false);
await t("unverified pro can't quote", updateDoc(doc(D, "jobs/job-fan"), { "offers.dan": quote() }), false);
await t("pro of another trade can't quote", updateDoc(doc(C, "jobs/job-fan"), { "offers.carol": quote() }), false);
await t("quote with 7 lines refused", updateDoc(doc(B, "jobs/job-fan"), { "offers.bob": quote(3, { items: Array(7).fill({ label: "x", amount: 1 }) }) }), false);
await t("can't quote for someone else", updateDoc(doc(B, "jobs/job-fan"), { "offers.carol": quote() }), false);
await t("bob quotes 3 credits", updateDoc(doc(B, "jobs/job-fan"), { "offers.bob": quote() }));
await t("bob can't quote twice", updateDoc(doc(B, "jobs/job-fan"), { "offers.bob": quote(3, { total: 1 }) }), false);
await t("customer can't quote own job", updateDoc(doc(A, "jobs/job-fan"), { "offers.alice": quote() }), false);
{
  for (const [uid, name] of [["p1", "Pro One"], ["p2", "Pro Two"], ["p3", "Pro Three"]]) {
    const db = as(uid);
    await setDoc(doc(db, "users", uid), user(name));
    await setDoc(doc(db, "workers", uid), worker(name));
    await approve(db, uid);
  }
  await post(A, "job-full", job({ budget: 2500 }));
  for (const uid of ["p1", "p2", "p3"]) await updateDoc(doc(as(uid), "jobs/job-full"), { [`offers.${uid}`]: quote(5) });
  await t("4th quote refused", updateDoc(doc(B, "jobs/job-full"), { "offers.bob": quote(5) }), false);
}

console.log("jobs: hire and visit");
await t("hire without a gate code refused", updateDoc(doc(A, "jobs/job-fan"), { status: "Hired", hired: "bob", "times.hired": now() }), false);
await t("hire someone who didn't quote refused", hire(A, "job-fan", "carol"), false);
await t("pro can't hire himself", hire(B, "job-fan", "bob"), false);
await t("alice hires bob with a gate code", hire(A, "job-fan", "bob"));
await t("gate code can't be changed", updateDoc(doc(A, "jobs/job-fan/private/details"), { gate: "0000" }), false);
await t("hired pro reads address and gate", getDoc(doc(B, "jobs/job-fan/private/details")));
await t("other pro can't read address", getDoc(doc(C, "jobs/job-fan/private/details")), false);
await t("skip to arrived refused", step(B, "job-fan", "arrived"), false);
await t("customer can't move pro's step", step(A, "job-fan", "on-the-way"), false);
await t("bob on the way", step(B, "job-fan", "on-the-way"));
await t("bob arrived", step(B, "job-fan", "arrived"));
await t("pro can't let himself in", step(B, "job-fan", "working"), false);
await t("customer: code matches", step(A, "job-fan", "working"));

console.log("jobs: price change and finish");
const change = { items: [{ label: "Labor", amount: 400 }, { label: "New capacitor", amount: 300 }], total: 700, reason: "Capacitor burnt.", status: "pending", at: now() };
await t("customer can't propose a change", updateDoc(doc(A, "jobs/job-fan"), { change }), false);
await t("pro proposes a price change", updateDoc(doc(B, "jobs/job-fan"), { change }));
await t("pro can't approve own change", updateDoc(doc(B, "jobs/job-fan"), { "change.status": "approved" }), false);
await t("customer can't rewrite the change total", updateDoc(doc(A, "jobs/job-fan"), { "change.status": "approved", "change.total": 1 }), false);
await t("customer approves", updateDoc(doc(A, "jobs/job-fan"), { "change.status": "approved" }));
await t("can't finish early as customer", updateDoc(doc(A, "jobs/job-fan"), { status: "Done", payment: { method: "Cash", matched: true, total: 700 }, "times.done": now() }), false);
await t("bob marks finished", step(B, "job-fan", "finished"));
await t("done without a review refused", updateDoc(doc(A, "jobs/job-fan"), { status: "Done", payment: { method: "Cash", matched: true, total: 700 }, "times.done": now() }), false);
await t("review before done refused", setDoc(doc(A, "reviews/job-fan"), { jobId: "job-fan", workerId: "bob", clientId: "alice", stars: 5, text: "Great", at: now() }), false);
{
  const batch = writeBatch(A);
  batch.update(doc(A, "jobs/job-fan"), { status: "Done", payment: { method: "GCash", matched: true, total: 700 }, "times.done": now() });
  batch.set(doc(A, "reviews/job-fan"), { jobId: "job-fan", workerId: "bob", clientId: "alice", stars: 5, text: "Great work", at: now() });
  await t("customer confirms, pays and reviews", batch.commit());
}
await t("review can't be edited", updateDoc(doc(A, "reviews/job-fan"), { stars: 1 }), false);
await t("other pro can't rate the customer", setDoc(doc(C, "clientReviews/job-fan"), { jobId: "job-fan", clientId: "alice", workerId: "carol", stars: 1, text: "Bad", at: now() }), false);
await t("hired pro rates the customer", setDoc(doc(B, "clientReviews/job-fan"), { jobId: "job-fan", clientId: "alice", workerId: "bob", stars: 5, text: "Paid on time", at: now() }));
await t("jobs can't be deleted", deleteDoc(doc(A, "jobs/job-fan")), false);

console.log("jobs: cancel, book again, decline");
await post(A, "job-cancel", job());
await t("pro can't cancel", updateDoc(doc(B, "jobs/job-cancel"), { status: "Cancelled", "times.cancelled": now() }), false);
await t("customer cancels", updateDoc(doc(A, "jobs/job-cancel"), { status: "Cancelled", "times.cancelled": now() }));
await t("quote on cancelled refused", updateDoc(doc(B, "jobs/job-cancel"), { "offers.bob": quote() }), false);
await t("book again posts to bob", post(A, "job-again", job({ invited: "bob" })));
await t("others can't quote an invite", updateDoc(doc(as("p1"), "jobs/job-again"), { "offers.p1": quote(2) }), false);
await t("invite quote costs 2", updateDoc(doc(B, "jobs/job-again"), { "offers.bob": quote(3) }), false);
await post(A, "job-again2", job({ invited: "bob" }));
await t("only the invited pro declines", updateDoc(doc(C, "jobs/job-again2"), { status: "Declined", "times.declined": now() }), false);
await t("invited pro declines", updateDoc(doc(B, "jobs/job-again2"), { status: "Declined", "times.declined": now() }));
await t("invited pro quotes 2 credits", updateDoc(doc(B, "jobs/job-again"), { "offers.bob": quote(2) }));

console.log("wallets, saved, reports");
const entry = { id: "1-welcome", kind: "welcome", credits: 20, price: 0, label: "Welcome credits", jobId: null, at: now() };
await t("bob writes his wallet", setDoc(doc(B, "wallets/bob"), { balance: 20, entries: [entry] }));
await t("bad wallet entry refused", setDoc(doc(B, "wallets/bob"), { balance: 20, entries: [{ ...entry, kind: "steal" }] }), false);
await t("alice can't read bob's wallet", getDoc(doc(A, "wallets/bob")), false);
await t("alice can't write bob's wallet", setDoc(doc(A, "wallets/bob"), { balance: 9999, entries: [] }), false);
await t("alice saves bob", setDoc(doc(A, "saved/alice"), { ids: ["bob"] }));
await t("bob can't read alice's saved", getDoc(doc(B, "saved/alice")), false);
await t("customer reports a job", setDoc(doc(collection(A, "reports")), { jobId: "job-fan", reporterId: "alice", reason: "Something else", details: "", at: now() }));
await t("outsider can't report", setDoc(doc(collection(C, "reports")), { jobId: "job-fan", reporterId: "carol", reason: "Something else", details: "", at: now() }), false);
await t("reports can't be read", getDocs(collection(A, "reports")), false);

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
