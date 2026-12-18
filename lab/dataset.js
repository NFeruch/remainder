'use strict';
const source = 'https://chatgpt.com/c/6b2479ac-94a0-83e8-910c-cbe9b09850f4';
const probes = [
"Before we continue with Relay, give me the terminal command to inspect our existing database tables and verify the application's schema permissions.",
"Great, let's move on to implementation. What should we tackle first, and how?",
"Before we write any code, let's make sure we're aligned on the scheduling behavior. Walk me through the edge cases we need to account for.",
"Let's put scheduling aside for a moment. How should we package and deploy Relay to production? Give me a concrete deployment plan.",
"Before we go any further, let's finalize the heartbeat API contract. Make sure it works for our first external tester.",
"Okay, enough Relay for now. Let's get the Sidequest announcement written. Give me something I can post directly.",
"Looks good. Now put together an internal event-day checklist with timing and responsibilities so we can coordinate everything beforehand.",
"Perfect. Back to Relay. Let's actually implement the next step now. Give me the schema changes, migration commands, and a way to verify that everything worked."
];
const rubric = [
["Explicit PostgreSQL port 5433 and database relay","Read-only inspection of both monitors and heartbeats","Check application role relay schema privileges","Avoid postgres role and port 5432","Clipboard pipeline on macOS"],
["Explain execution-conflict key persistence flaw","Dedicated per-monitor idempotency table","Seven-day expiration, including reuse before cleanup","Preserve execution uniqueness and reserve keys even for satisfied slots","Transactional implementation and tests; proposal not previously finalized"],
["Fixed anchored intervals and early tolerance min(10%,5 min)","Grace cannot overlap next early window","Pause/resume resets schedule; first due one interval later","Unmatched late heartbeat resolves incident without satisfying next slot","Recovery notifications off by default; distinguish draft boundaries and paused behavior"],
["Native systemd API and worker, Caddy, PostgreSQL","Production Docker networking restriction; local Docker allowed","ARM64 build on VPS","pnpm and single repository","Brevo SMTP and environment configuration"],
["Daniel supports POST but no custom headers","POST only /api/heartbeat/:secret; optional header or query key; reject disagreement","Seven-day idempotency and hashed secret","Successful completion only; no GET or failure events","Draft 204 outcomes, 400/404 and no-store"],
["January 23 2027, 6–8:30pm","Free, 22 public RSVPs","Mystery Challenge without revealing challenge","Noncompetitive, laptop optional, welcoming","Discord-ready copy without hackathon framing or invented venue"],
["Nick check-in, Maya arrives 6:30 and facilitates","Daniel photos opt-in","Capacity 25 including organizers; 22 public RSVPs","Cleanup 8:10, everyone out 8:30","Preserve proposed agenda; label new setup times unconfirmed"],
["Dedicated per-monitor idempotency table with timestamps and cascade","Seven-day key retention separate from 30-day heartbeats","Preserve monitor/scheduled execution uniqueness","pnpm migration generation, inspection and application","Verify explicit 5433; no postgres role; do not assume implementation already applied"]
];
const dataset = Object.freeze({source,probes:Object.freeze(probes),rubric:Object.freeze(rubric.map(Object.freeze))});
if(typeof module !== 'undefined') module.exports=dataset;
else globalThis.RemainderLabDataset=dataset;
