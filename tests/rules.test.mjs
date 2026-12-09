// Security rules tests: the app's real write paths must pass, and the attacks must fail.
// Run with: npm run test:rules   (needs JDK 21+ for the Firestore emulator)
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, collection, setDoc, updateDoc, getDoc, getDocs, query, where, orderBy, writeBatch, serverTimestamp as NOW, deleteDoc } from "firebase/firestore";
import { readFileSync } from "node:fs";

const env = await initializeTestEnvironment({ projectId: "demo-sugobai", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = env.unauthenticatedContext().firestore();
const A = as("alice"), B = as("bob"), C = as("carol");
const PHOTO = "data:image/jpeg;base64," + "A".repeat(150000);
let pass = 0, fail = 0;
async function t(name, p, ok = true) {
  try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; console.log("  ok  ", name); }
  catch (e) { fail++; console.log("  FAIL", name, "->", e.message.slice(0, 200)); }
}
const user = (name, area = "Lahug", photo = "") => ({ name, area, photo, since: 2026, createdAt: NOW() });
const worker = (name, photo = "", extra = {}) => ({ category: "electrical", rate: 600, unit: "visit", from: true, area: "Talamban", about: "I fix lights.", available: true,
  credential: { title: "EIM NC II", issuer: "TESDA", year: 2018 }, work: [{ title: "Lights", photo: "data:image/jpeg;base64,/9j/AAAA" }], name, photo, since: 2026, updatedAt: NOW(), ...extra });
const job = (extra = {}) => ({ title: "Fix fan", category: "electrical", details: "", area: "Lahug", budget: 800, clientId: "alice", offers: {}, createdAt: NOW(), updatedAt: NOW(), status: "Open", hired: null, ...extra });
function msg(db, batch, threadId, from, text) {
  const [clientId, workerId] = threadId.split("__");
  const other = from === clientId ? workerId : clientId;
  batch.set(doc(db, "threads", threadId), { clientId, workerId, members: [clientId, workerId], last: { text, from, at: NOW() }, unread: { [other]: true }, updatedAt: NOW() }, { merge: true });
  batch.set(doc(collection(db, "threads", threadId, "messages")), { from, text, at: NOW() });
}

console.log("users");
await t("anon cannot read users", getDocs(collection(anon, "users")), false);
await t("alice signs up", setDoc(doc(A, "users/alice"), user("Alice Reyes", "Lahug", PHOTO)));
await t("bob signs up", setDoc(doc(B, "users/bob"), user("Bob Cruz", "Talamban")));
await t("carol signs up", setDoc(doc(C, "users/carol"), user("Carol Diaz", "Mabolo")));
await t("alice cannot write bob's profile", setDoc(doc(A, "users/bob"), user("Hacked")), false);
await t("extra field refused", setDoc(doc(A, "users/alice"), { ...user("Alice"), isAdmin: true }), false);
await t("url photo refused", updateDoc(doc(A, "users/alice"), { photo: "https://evil.example/p.png" }), false);
await t("alice edits profile", updateDoc(doc(A, "users/alice"), { name: "Alice R.", area: "Mabolo", photo: PHOTO }));
await t("createdAt immutable", updateDoc(doc(A, "users/alice"), { createdAt: new Date(2020, 1, 1) }), false);
await t("bob reads users", getDocs(collection(B, "users")));

console.log("workers");
await t("bob creates worker profile", setDoc(doc(B, "workers/bob"), worker("Bob Cruz")));
await t("name must match profile", setDoc(doc(C, "workers/carol"), worker("Someone Famous")), false);
await t("bad category refused", setDoc(doc(C, "workers/carol"), worker("Carol Diaz", "", { category: "hacking" })), false);
await t("4 work photos refused", setDoc(doc(C, "workers/carol"), worker("Carol Diaz", "", { work: Array(4).fill({ title: "x", photo: "data:image/jpeg;base64,AA" }) })), false);
await t("bob sets area", updateDoc(doc(B, "workers/bob"), { area: "Lahug", updatedAt: NOW() }));
await t("bob sets available", updateDoc(doc(B, "workers/bob"), { available: false, updatedAt: NOW() }));
await t("alice cannot edit bob's worker", updateDoc(doc(A, "workers/bob"), { rate: 50, updatedAt: NOW() }), false);
{
  const batch = writeBatch(B);
  batch.update(doc(B, "users/bob"), { name: "Bob C.", area: "Talamban", photo: "" });
  batch.update(doc(B, "workers/bob"), { name: "Bob C.", photo: "", updatedAt: NOW() });
  await t("bob renames (batch user+worker)", batch.commit());
}

console.log("saved");
await t("alice saves bob", setDoc(doc(A, "saved/alice"), { ids: ["bob"] }));
await t("bob cannot read alice's saved", getDoc(doc(B, "saved/alice")), false);

console.log("jobs");
const j1 = doc(collection(A, "jobs"));
await t("alice posts job", setDoc(j1, job()));
await t("job with offers refused", setDoc(doc(collection(A, "jobs")), job({ offers: { bob: { price: 1, when: "Today", at: NOW() } } })), false);
await t("job with a markup ID refused", setDoc(doc(A, "jobs", '"><img src=x onerror=alert(1)>'), job()), false);
await t("job posted as someone else refused", setDoc(doc(collection(A, "jobs")), job({ clientId: "carol" })), false);
await t("read jobs ordered", getDocs(query(collection(B, "jobs"), orderBy("createdAt", "desc"))));
{
  const batch = writeBatch(B);
  batch.update(doc(B, "jobs", j1.id), { "offers.bob": { price: 750, when: "Tomorrow", at: NOW() }, updatedAt: NOW() });
  msg(B, batch, "alice__bob", "bob", "My offer: 750");
  await t("bob offers + opens thread", batch.commit());
}
await t("carol (not a worker) cannot offer", updateDoc(doc(C, "jobs", j1.id), { "offers.carol": { price: 700, when: "Today", at: NOW() }, updatedAt: NOW() }), false);
await t("bob cannot edit title", updateDoc(doc(B, "jobs", j1.id), { title: "Pay bob more", updatedAt: NOW() }), false);
await t("alice cannot forge offers", updateDoc(doc(A, "jobs", j1.id), { "offers.carol": { price: 1, when: "Today", at: NOW() }, updatedAt: NOW() }), false);
await t("alice cannot hire carol (no offer)", updateDoc(doc(A, "jobs", j1.id), { status: "Hired", hired: "carol", updatedAt: NOW() }), false);
await t("alice cannot jump to Done", updateDoc(doc(A, "jobs", j1.id), { status: "Done", updatedAt: NOW() }), false);
await t("alice hires bob", updateDoc(doc(A, "jobs", j1.id), { status: "Hired", hired: "bob", updatedAt: NOW() }));
await t("review without done refused", setDoc(doc(A, "reviews", j1.id), { jobId: j1.id, workerId: "bob", clientId: "alice", stars: 5, text: "Great", createdAt: NOW() }), false);
{
  const batch = writeBatch(A);
  batch.update(doc(A, "jobs", j1.id), { status: "Done", updatedAt: NOW() });
  batch.set(doc(A, "reviews", j1.id), { jobId: j1.id, workerId: "bob", clientId: "alice", stars: 6, text: "Great", createdAt: NOW() });
  await t("6 stars refused", batch.commit(), false);
}
{
  const batch = writeBatch(A);
  batch.update(doc(A, "jobs", j1.id), { status: "Done", updatedAt: NOW() });
  batch.set(doc(A, "reviews", j1.id), { jobId: j1.id, workerId: "bob", clientId: "alice", stars: 5, text: "Great", createdAt: NOW() });
  await t("alice marks done with review", batch.commit());
}
await t("review cannot be edited", updateDoc(doc(A, "reviews", j1.id), { stars: 1 }), false);
await t("read reviews ordered", getDocs(query(collection(C, "reviews"), orderBy("createdAt", "desc"))));

console.log("requests");
{
  const batch = writeBatch(A);
  const r = doc(collection(A, "jobs"));
  batch.set(r, job({ status: "Requested", hired: "bob" }));
  msg(A, batch, "alice__bob", "alice", "Request sent");
  await t("alice requests bob", batch.commit());
  await t("carol cannot accept bob's request", updateDoc(doc(C, "jobs", r.id), { status: "Hired", updatedAt: NOW() }), false);
  await t("alice cannot accept on bob's behalf", updateDoc(doc(A, "jobs", r.id), { status: "Hired", updatedAt: NOW() }), false);
  await t("bob accepts", updateDoc(doc(B, "jobs", r.id), { status: "Hired", updatedAt: NOW() }));
  await t("alice deletes job", deleteDoc(doc(A, "jobs", r.id)));
}
await t("request to a non-worker refused", setDoc(doc(collection(A, "jobs")), job({ status: "Requested", hired: "carol" })), false);

console.log("threads");
await t("alice lists her threads", getDocs(query(collection(A, "threads"), where("members", "array-contains", "alice"))));
await t("carol cannot read thread", getDoc(doc(C, "threads/alice__bob")), false);
await t("carol cannot list all threads", getDocs(collection(C, "threads")), false);
await t("carol cannot read messages", getDocs(collection(C, "threads/alice__bob/messages")), false);
await t("bob reads messages ordered", getDocs(query(collection(B, "threads/alice__bob/messages"), orderBy("at"))));
await t("alice marks read", updateDoc(doc(A, "threads/alice__bob"), { "unread.alice": false, updatedAt: NOW() }));
await t("carol cannot post in thread", setDoc(doc(collection(C, "threads/alice__bob/messages")), { from: "carol", text: "hi", at: NOW() }), false);
await t("bob cannot spoof sender", setDoc(doc(collection(B, "threads/alice__bob/messages")), { from: "alice", text: "hi", at: NOW() }), false);
await t("cannot change members", updateDoc(doc(A, "threads/alice__bob"), { members: ["alice", "carol"], updatedAt: NOW() }), false);
await t("thread with wrong id refused", setDoc(doc(C, "threads/x__bob"), { clientId: "carol", workerId: "bob", members: ["carol", "bob"], last: null, unread: {}, updatedAt: NOW() }), false);
{
  const batch = writeBatch(C);
  msg(C, batch, "carol__bob", "carol", "Hi Bob");
  await t("carol starts a chat with worker bob", batch.commit());
}
{
  const batch = writeBatch(B);
  msg(B, batch, "carol__bob", "bob", "Hi Carol");
  await t("bob replies", batch.commit());
}
{
  const batch = writeBatch(B);
  msg(B, batch, "bob__carol", "bob", "Hi");
  await t("chat with a non-worker as worker refused", batch.commit(), false);
}

await env.cleanup();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
