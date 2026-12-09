# SugoBai app flows (v1.1)

How the app implements the revised venture proposal supplied for this class project. The app has to feel like the launched product. Money and verification are simulated: no payment moves, and ID photos never leave the phone.

## Launch scope
- Barangays: Tejero, Carreta, Lorega San Miguel, T. Padilla, Tinago (near CTU Main).
- Trades: Electrical (Elektrisyan), Plumbing (Tubero), Carpentry (Panday).
- Customers use SugoBai free. Workers pay per quote with Sugo Credits.
- No in-app chat (proposal v1). Coordination happens through the job: itemized quotes, preferred time, gate code, scope changes. Help is "Message us on Messenger".

## Sugo Credits (Table 8)
| Item | Credits | Price |
|---|---|---|
| Quote, minor job (budget under ₱1,000) | 3 | ₱21 |
| Quote, standard job (₱1,000 to ₱3,000) | 5 | ₱35 |
| Quote, major job (over ₱3,000) | 8 | ₱56 |
| "Book again" quote (a direct request) | 2 | ₱14 |
| Bundles | 20 / 50 / 120 | ₱140 / ₱336 / ₱756 |
| Welcome credits, once, after verification | 20 | free |
| Barangay Spotlight boost, 7 days, labeled "Promoted", max 3 per barangay | | ₱79 |

Every quote button shows its cost. Credits come back if the customer cancels, or doesn't choose within 48 hours. Checkout says "Test mode: you won't be charged."

## One job, start to finish (Table 7)
1. **Request.** The customer (ID verified before the first request) posts: trade, problem, details, barangay, preferred day and time, a budget estimate (sets the job size), and the home address. The address is private: only the hired pro sees it.
2. **Quotes.** Nearby verified pros in that trade spend credits to send an itemized quote (labor, materials, other lines; total; when they can come). A job takes at most 3 quotes. The customer compares them side by side and hires one.
3. **Hired.** A 4-digit gate code is created. The pro sees the address and the code; the customer sees the code. The pro can share the job details with a family member.
4. **Arrival.** Pro: "On my way", then "I've arrived". The customer asks them to say the code and taps "Code matches" to let them in. The job is now in progress.
5. **Scope change.** If the work turns out bigger, the pro sends a revised itemized total with a reason. The customer approves or declines it in the app.
6. **Finish and pay.** Pro: "Mark finished". The customer confirms, records how they paid (cash or GCash) and whether the final charge matched the quote, and rates the pro.
7. **After.** The pro rates the customer. Either side can report a problem for 7 days. "Book again" sends the same pro a direct request (2 credits for them to quote).

## Worker onboarding (Table 7, stage 1)
Intro (what you'll need, about 10 minutes) → 1 Trade and services → 2 Where and when (barangays covered, days, hours) → 3 Credential (TESDA NC II, or PRC license for Registered Master Electricians: title, number, valid until, certificate photo) → 4 Rate and past-work photos → 5 Identity (ID type, ID photo, selfie) → 6 Video call (pick a 30-minute slot) → 7 Code of conduct (read, agree, type your name) → submitted. The status screen runs the checks: ID, face match, TESDA Registry, then the video call ("Join call"). Approval grants the "ID verified" and "TESDA checked" badges and 20 welcome credits.

## Customer verification
Before the first request: ID type, ID photo, selfie, then a short check. The badge shows on their profile to pros.

## Activity
The Inbox tab is now Activity: a feed of job events (new quote, hired, on the way, arrived, scope change, finished, paid, reviewed, cancelled and refunded, credits bought). Tabs show a count of unseen events.

## Sample data and simulated people
The web demo carries its sample data in `js/sample.js` and uses the in-memory API in `js/demo.js`. The app's Firestore is seeded with the same people as real accounts (`scripts/seed.mjs`). Past ratings and job counts live in `history/{uid}`. In the app, sample pros and customers respond to what you do (quote your job, accept your request, move a job along, hire you), so one phone can walk through the whole flow. The Android bundle contains the shared sample-account password to make this possible; these accounts are for the prototype only.
