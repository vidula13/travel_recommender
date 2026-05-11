# Arrivia Travel Concierge — Agentic Recommendations API

An MCP-native service that enables AI agents to generate personalised travel
recommendations for members, with full enforcement of partner-specific
business rules in a multi-tenant architecture.

---

## Quick Start

```bash
npm install
npm run dev         # Start frontend + API server at http://localhost:3001
npm test            # Run test suite (16 tests)
npm run mcp         # Start MCP server (stdio transport, health on :3000)
```

**Demo members:** M001 (Gold/BANK_A), M002 (Silver/BANK_B), M003 (Platinum/CRUISE_CO), M004 (Silver/BANK_A)

`npm run dev` and `npm run mcp` can run at the same time. The demo API/frontend
uses port `3001`, while the MCP process exposes its health endpoint on `3000`.

## Frontend

A minimal browser UI is available alongside the demo API server for
demonstration purposes.

**Start the server:**

```bash
npm run dev
```

Then open `http://localhost:3001` in your browser.

The frontend allows you to select any demo member and see their personalised
recommendations in real time. It displays the member's loyalty tier, partner
name, all applied rules (caps, exclusions, tier multipliers), and each
recommendation with estimated loyalty points.

The UI is served by the same lightweight HTTP server that exposes the
`/api/recommendations` endpoint and `/health` check — no additional framework
or build step required.

**API endpoint used by the frontend:**

```
GET /api/recommendations?memberId=M001
```

---

## MCP Tools

| Tool                    | Description                                                         |
| ----------------------- | ------------------------------------------------------------------- |
| `get_member_profile`  | Retrieve member loyalty tier, travel history, and partner rules     |
| `get_recommendations` | Generate personalised recommendations with partner rule enforcement |
| `get_partner_rules`   | Inspect a partner's caps, exclusions, and tier multipliers          |

All MCP tool success responses include a `correlationId` field so a caller can
reference the exact execution in logs when debugging or reporting an incident.

### Connecting to AI (Claude Code/GPT) Desktop

Add to your AI Desktop `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "arrivia-travel-concierge": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/src/mcp/server.ts"]
    }
  }
}
```

---

## Section A — Architecture & Trade-offs

### Architecture Overview

The service is composed of three layers that deliberately share no logic:

![1776463243374](image/README/1776463243374.png)

**MCP Server Layer** (`src/mcp/`) is intentionally thin. Each tool validates
input via Zod, generates a correlation ID, delegates to the service layer,
and handles errors. No business logic lives here.

**Service Layer** (`src/services/`) owns all logic. `RecommendationService`
is the core — it fetches member data, retrieves partner config (via cache),
enforces exclusion rules, applies tier multipliers, scores destinations,
applies the partner cap, and returns a structured result with an audit trail
(`appliedRules`) that the AI agent can reason about.

**Demo HTTP Layer** (`src/api/`) is intentionally thin, just like the MCP
layer. It exists only to demonstrate the recommendation flow end to end in a
browser and reuses the same service layer rather than duplicating logic.

**Mock Upstream Services** (`src/mocks/`) implement the same interfaces
(`IMemberService`, `IPartnerService`) that real upstream integrations would.
Swapping mocks for real HTTP clients requires changing only the DI
registration in `server.ts` — nothing else.

Services are instantiated **once at startup** and injected via constructor.
This mirrors how a production service would manage connection pools and
HTTP clients, and makes the dependency graph explicit and testable.

---

### Design Trade-off 1: TypeScript over Python and C#/.NET

******Decision:****** TypeScript (Node.js) was chosen as the implementation language.

******Why over Python:****** Python is the dominant language in the agentic/LLM
ecosystem and its MCP SDK is first-class. However, this service is not an
AI reasoning layer — it is a typed, multi-tenant API that enforces business
rules across partner boundaries. TypeScript's static typing catches
contract mismatches at compile time (e.g. a **`PartnerConfig`** missing a
required field, a **`BookingType`** value that doesn't exist). In a system
where a silent type error can cause wrong recommendations for an entire
partner's member base, compile-time safety outweighs Python's ecosystem
convenience.

******Why over C#/.NET:****** C# would have provided the strongest typing and
the best built-in DI container. The deciding factor was the MCP SDK.
The TypeScript SDK is Anthropic's reference implementation — it is the
most mature, best documented, and has the most community examples. The
.NET **`ModelContextProtocol`** NuGet package is newer with significantly
thinner documentation. For a PoC where MCP correctness is the core
technical requirement, building on the reference implementation reduces
risk. C# would be the stronger choice if this service were evolving into
a larger .NET microservices ecosystem where SDK maturity matters less than
consistency with the surrounding stack.

******Trade-off accepted:****** TypeScript's DI is manual compared to ASP.NET
Core's built-in container. This is mitigated by the small service scope —
constructor injection with three services is manageable without a
framework. If the service grows significantly, a lightweight DI library
(e.g. **`tsyringe`**) could be introduced without architectural changes.

---

### Design Trade-off 2: Stdio Transport vs SSE/HTTP

**Decision:** The MCP server uses stdio transport for the PoC.

**Why:** Stdio is the canonical MCP transport for local and development use.
It requires zero networking configuration, no port management, no CORS
handling, and works immediately with Claude Desktop and Claude Code. For a
four-week PoC, it removes an entire class of infrastructure problems.

**Trade-off accepted:** Stdio is not suitable for a deployed, multi-tenant
service. A production deployment would require SSE (Server-Sent Events) over
HTTPS so the agent connects over the network rather than spawning a subprocess.

**Alternative rejected:** SSE for the PoC. While more production-realistic,
it adds session management, connection lifecycle handling, and auth complexity
that would consume significant time without changing the core recommendation
logic or MCP tool design.

---

---

### Handling Partner Configuration Changes

When a partner changes their recommendation cap or adds a new category
exclusion, the following applies:

**Within the TTL window (0-5 minutes):** The cached config continues to serve
requests. Members may temporarily see recommendations that don't reflect the
new rules. Acceptable for non-critical business rule changes.

**After TTL expiry:** The cache entry is evicted on the next request for that
partner. The updated config is fetched from upstream, cached, and all
subsequent requests reflect the new rules immediately.

**For urgent changes:** The `PartnerConfigCache` exposes `invalidate(partnerId)`
which can be wired to an admin endpoint or a webhook from the partner config
service. In a multi-instance deployment, invalidation must broadcast to all
instances — which is the primary driver for migrating to a Redis-backed cache
with pub/sub.

**No code changes are required** to handle new exclusion categories or updated
caps — the `excludedCategories` array and `recommendationCap` field are read
dynamically from config on every (non-cached) fetch. The system is
data-driven, not hardcoded.

---

---

## Section B — Production Readiness & Incident Response

### Incident Runbook: Cruise Recommendations Appearing for Excluded Partner

**Symptom:** Member reports seeing cruise recommendations via the AI Concierge
despite their partner (e.g. BANK_A) having `excludedCategories: ["cruise"]`
in partner configuration.

**Severity:** High — partner business rule violation, potential regulatory
or contractual issue.

#### Step 1 — Confirm the report

Gather from the member:

* Member ID
* Timestamp of the session
* Screenshot or description of the recommendation shown

#### Step 2 — Check monitoring first

Before diving into logs, check whether automated monitoring caught this:

* Check error rate dashboards for anomalies around the incident time
* Check partner config cache hit/miss metrics for unexpected patterns
* Check whether any alert fired for `appliedRules` missing expected
  exclusions for BANK_A

If monitoring did not detect it before the member reported it, that is a
second incident to address alongside the root cause. An alert on
`appliedRules` content validation for partners with known exclusions should
exist and fire automatically.

#### Step 3 — Check current partner config

```bash
# Via MCP tool
# Input: { "partner_id": "BANK_A" }

# Or directly against partner config service
curl https://partner-config-service/partners/BANK_A
```

**If cruise is NOT in excludedCategories:** Config was recently changed or
never set. Data issue, not a service issue. Escalate to partner config team.

**If cruise IS in excludedCategories:** Service failed to enforce a rule that
was present. Continue to Step 4.

#### Step 4 — Trace the specific request

```bash
# Search CloudWatch / Datadog
memberId=<ID> AND timestamp>=<incident_time> AND tool=get_recommendations
```

Find the completed log entry and inspect `appliedRules`.

**If `appliedRules` does NOT contain `"Excluded categories: cruise"`:**
The rule was not applied. Config fetch returned a config without the
exclusion, or filtering logic failed.

**If `appliedRules` DOES contain the exclusion:** Service applied the rule
correctly. Issue is downstream — the AI agent may have ignored the structured
response and generated recommendations from its own knowledge.

#### Step 5 — Check cache state

```bash
# Check MCP process health endpoint on each instance
curl http://<instance-ip>:3000/health
# Returns cache stats including which partner IDs are cached
# The local demo API exposes its own /health endpoint on port 3001
```

If any instance is serving stale config, force-invalidate. With in-process
cache (current implementation), each instance must be invalidated
individually. With Redis-backed cache (Week 2), a single call propagates
to all instances.

#### Step 6 — Reproduce and verify fix

Replay `get_recommendations` with the same member ID. Confirm cruise
recommendations no longer appear and `appliedRules` contains
`"Excluded categories: cruise"`.

#### Step 7 — Post-incident

* Document root cause and timeline
* If cache timing issue: reduce TTL or add config change webhook.
  Prioritise Redis migration if multiple instances are involved.
* If logic bug: add regression test before deploying the fix
* If monitoring did not catch it: add alert on `appliedRules` content
  validation for partners with known exclusions

---

### Section B2 — Where AI Coding Assistants Get This Wrong

**Scenario: AI generates logic that passes tests but fails in production**

AI coding assistants produce logic that is structurally correct for the inputs
they can see —> mock data, but silently fails for edge cases they cannot
anticipate.

**Example 1 — Casing assumptions (logic bug)**

An AI assistant might generate category exclusion filtering like this:

```typescript
// AI-generated — looks correct, has a subtle bug
const filtered = destinations.filter(dest =>
  !partnerConfig.excludedCategories.includes(dest.category)
);
```

This passes every test written against clean mock data. The bug emerges when
the partner config service returns category strings with inconsistent casing —
`"Cruise"` instead of `"cruise"`, or `"CRUISE"` from a legacy system. The
`includes()` check is case-sensitive. Cruise recommendations silently appear
for partners that should exclude them — exactly the incident in the runbook.

**How I caught it:** Read the filtering logic line by line asking "what does
this assume about input data?" Casing consistency is never guaranteed from an
external service. Added a test with deliberately miscased data, and normalised
at the boundary:

```typescript
const excluded = partnerConfig.excludedCategories.map(c => c.toLowerCase());
const filtered = destinations.filter(dest =>
  !excluded.includes(dest.category.toLowerCase())
);
```

**Example 2 — Incorrect scaling architecture (architecture misconception)**

When asked to design a caching strategy for partner config, the AI confidently
suggested an in-process `Map` cache with TTL as a complete solution. This
works correctly for a single instance and passes all tests. The architectural
error only surfaces at scale: in a horizontally scaled deployment with multiple
service instances, each instance maintains its own cache. A cache invalidation
call clears only one instance. Other instances continue serving stale partner
config, meaning rule enforcement is inconsistent depending on which pod handles
a given request.

The AI presented this as a complete production solution without flagging the
multi-instance failure mode. I caught it by asking explicitly: "how does this
behave when three instances are running behind a load balancer?" The correct
answer is a Redis-backed shared cache with pub/sub invalidation. The AI agreed
when prompted but did not volunteer it.

**The general principle:** AI tools reason well about structure, pattern, and
single-instance correctness. They do not spontaneously reason about distributed
systems failure modes, external contract assumptions, or operational behaviour
under real load. Any logic that crosses a service boundary or depends on
external data requires manual review beyond what tests alone can verify.

---

## Section C — AI Collaboration Log

### Interaction 1 — Initial Architecture

**Asked:** How to structure a TypeScript MCP server that enforces multi-tenant
partner rules, with mocked upstream services.

**Received:** A proposed folder structure and technology stack
(Express + MCP SDK + Zod).

**Kept:** The layered architecture separating MCP tools, services, and mocks.
The interface-driven design for `IMemberService` and `IPartnerService` was
exactly right — it made testing and mock-swapping clean.

**Changed:** Removed Express entirely. The brief asked for an MCP server, not
a REST API. Adding Express would have added complexity without meeting any
requirement. The health check is handled by a minimal `http.createServer` call
instead. This was a deliberate simplification the AI did not suggest.

### Interaction 2 — Recommendation Scoring Logic

**Asked:** Generate the core recommendation scoring and filtering logic in
`RecommendationService`.

**Received:** A complete implementation with destination pool, tier multipliers,
category filtering, and score ranking.

**Kept:** The overall structure and the `appliedRules` audit trail — that was
a strong idea that makes the service genuinely agent-friendly. An AI agent can
read `appliedRules` and explain to the user why they received specific
recommendations.

**Changed:** The AI generated services being instantiated inside each tool
handler on every invocation. This is incorrect for production — connection
pools and HTTP clients cannot be recreated per request. Moved all service
instantiation to server startup with constructor injection. Later, once the
service result included `memberName` and `partnerName`, I also removed
duplicate member/partner fetches from the demo API layer. Neither fix was
suggested by the AI — both were identified through independent review.

### Interaction 3 — Senior Code Review

**Asked:** Perform a critical CTO-level review of the codebase identifying
production gaps, scalability issues, and agent-specific design weaknesses.

**Received:** A thorough review identifying improvements around caching,
structured logging, service instantiation, input sanitisation, health checks,
a third MCP tool, response-contract cleanup, and test hardening.

**Kept:** Most of them were implemented. The one intentional deviation was
pagination: I explored it, then removed it to keep the PoC contract simpler
for both the MCP tool and the demo UI. Given the small destination pool and
partner caps in this challenge, always returning the full post-rule result set
was the clearer choice.

**Pushed back on — caching architecture:** The review suggested an in-process
`Map` cache as a complete solution. I flagged that this breaks in a
horizontally scaled deployment — each instance maintains its own cache state,
and invalidation does not propagate across instances. The correct production
design is a Redis-backed shared cache with pub/sub invalidation. The current
implementation uses in-process cache with this limitation explicitly documented,
and Redis migration is scoped to Week 2. The AI agreed with the Redis approach
when challenged but did not identify the multi-instance failure mode
unprompted.

**Pushed back on — Express for health endpoint:** The review suggested adding
Express. Rejected — a full HTTP framework for a single `/health` route is
unnecessary overhead. Used Node's built-in `http.createServer` instead,
keeping the dependency footprint minimal.

---

## Four-Week Delivery Plan

### Week 1 — Ships (this submission)

* MCP server with 3 tools (stdio transport)
* Partner rule enforcement (caps, category exclusions, tier multipliers)
* In-process TTL cache for partner config (single instance)
* Structured JSON logging with correlation IDs
* Input validation and sanitisation
* Health endpoints for MCP (`3000`) and the demo API (`3001`)
* Case-normalized exclusion enforcement with regression coverage
* 16 unit tests covering rule enforcement and key edge cases
* CLI demo and Docker container

### Week 2 — Production hardening

* Redis-backed shared partner config cache with pub/sub invalidation
* Retry logic with exponential backoff and jitter on upstream calls
* Circuit breakers per upstream dependency with configurable fail policy
  (`failurePolicy: 'closed' | 'open'` per partner)
* Per-partner rate limiting (token bucket, Redis-backed)
* SSE transport option alongside stdio
* Admin endpoint for manual cache invalidation
* Idempotency key support on `get_recommendations`
* MCP response schema versioning (`schemaVersion` field on all responses)
* Integration test suite against real-like HTTP mocks

### Week 3 — Observability and operations

* Metrics emission (request count, latency p50/p95/p99, cache hit/miss rate)
* Alerting rules:
  * Error rate > 1%
  * p99 latency > 500ms
  * `appliedRules` missing expected exclusions for known partners (catches
    the cruise incident before members report it)
* Distributed tracing via OpenTelemetry (correlation IDs already in place)
* Runbook documentation for all known failure modes
* Load testing and performance baseline
* Multi-instance deployment validation

### Week 4 — Real upstream integration

* Replace mock services with real HTTP clients
* Auth handling for upstream services (API keys, mTLS, service tokens)
* Environment-specific configuration (dev/staging/prod)
* Replace hardcoded destination pool with `CatalogueService` integration
* Staging deployment and partner UAT
* Go/no-go review

---

### Known Limitations of Current Implementation

| Limitation                 | Impact                                                | Fix                            | Scheduled   |
| -------------------------- | ----------------------------------------------------- | ------------------------------ | ----------- |
| In-process cache only      | Inconsistent rule enforcement across instances        | Redis cache with pub/sub       | Week 2      |
| No idempotency keys        | Duplicate side effects on agent retries (future risk) | Redis key store                | Week 2      |
| No schema versioning       | Breaking changes silently fail agents                 | `schemaVersion` field        | Week 2      |
| No circuit breakers        | Upstream failure cascades                             | Per-dependency circuit breaker | Week 2      |
| No rate limiting           | Agents can flood the service                          | Token bucket per partner       | Week 2      |
| Hardcoded destination pool | Cannot update without a deploy                        | CatalogueService               | Week 4      |
| Stdio transport only       | Cannot deploy as a networked service                  | SSE transport                  | Week 2      |
| No persistence             | Recommendations not audited                           | Audit log store                | Week 3      |
| No feedback loop           | Agent interactions don't improve scoring              | Interaction store              | Post Week 4 |
