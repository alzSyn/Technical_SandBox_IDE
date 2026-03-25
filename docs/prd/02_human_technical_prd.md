# Human-Centric Technical PRD — Architectural Roadmap
> **Project:** Technical Assessment Sandbox  
> **Version:** 0.1.0 · **Date:** 2026-03-25  
> **Audience:** Engineering Lead, Senior Developers, Product Stakeholders

---

## Table of Contents
1. [Executive Summary](#1-executive-summary)
2. [Tech Stack](#2-tech-stack)
3. [Architecture Overview](#3-architecture-overview)
4. [Component Deep Dives](#4-component-deep-dives)
5. [Security & Integrity](#5-security--integrity)
6. [Behavioral Analysis: Memorization vs. Problem-Solving](#6-behavioral-analysis-memorization-vs-problem-solving)
7. [Infrastructure & Deployment](#7-infrastructure--deployment)
8. [Development Phases](#8-development-phases)

---

## 1. Executive Summary

### The Problem
Traditional technical assessments (LeetCode-style) measure whether a candidate *can produce* a correct answer, but not *how* they get there. With LLMs and code snippet repositories, a candidate can paste a memorized solution in under two minutes and receive a "pass." This tells us nothing about their actual engineering ability.

### Our Solution
A **browser-based assessment sandbox** that monitors the complete *journey* of a solution — from the first keystroke to final submission. It provides candidates with a **sandboxed AI assistant** (intentionally constrained to give hints, not answers) and uses **behavioral telemetry** to distinguish between genuine problem-solving and pattern regurgitation.

### Key Differentiators
- **Process over output:** We evaluate *how* the code was written, not just *what* was written.
- **Sandboxed AI:** Candidates get a helpful AI — but one that cannot write code for them.
- **Behavioral fingerprinting:** Typing patterns, pause analysis, and code evolution timelines reveal cognitive process.
- **OSINT contextualization:** Public profile data adds a third dimension of verification.

---

## 2. Tech Stack

### 2.1 Overview

| Layer                  | Technology                     | Rationale                                                                 |
|------------------------|--------------------------------|---------------------------------------------------------------------------|
| **Frontend**           | React 18+ (Vite)              | Component-based UI, rich editor integration, real-time WebSocket support  |
| **Code Editor**        | Monaco Editor (via `@monaco-editor/react`) | VS Code-grade editing with full event API access              |
| **Backend API**        | FastAPI (Python 3.11+)        | Async-first, auto-generated OpenAPI docs, Pydantic validation            |
| **Real-time Transport**| WebSockets (via FastAPI)      | Sub-100ms event streaming from editor to backend                         |
| **LLM Orchestration**  | LangGraph                     | Multi-agent workflows with state machines, built-in checkpointing        |
| **LLM Provider**       | OpenAI GPT-4o / Anthropic Claude (configurable) | Best-in-class reasoning for constrained hint generation    |
| **Message Queue**      | Redis Streams                 | High-throughput event ingestion, pub/sub for real-time metrics            |
| **Primary Database**   | PostgreSQL 16                 | Relational integrity for sessions, candidates, and evaluations           |
| **Time-Series Store**  | TimescaleDB (PG extension)    | Optimized storage and querying for keystroke/telemetry event streams      |
| **Code Execution**     | Docker containers (ephemeral) | Isolated, time-limited sandboxes for running candidate code              |
| **Object Storage**     | MinIO (S3-compatible)         | Snapshot chain storage, report PDFs, replay data                         |
| **Auth**               | JWT + OAuth2 (FastAPI)        | Stateless auth for API, session-scoped tokens for candidates             |
| **Deployment**         | Docker Compose (dev) → K8s (prod) | Local dev parity, scalable production                                |

### 2.2 Frontend Architecture

```
src/
├── App.tsx                    # Root with routing
├── components/
│   ├── onboarding/            # MOD_01: Candidate intake forms
│   ├── editor/                # MOD_02: Monaco Editor wrapper + event capture
│   ├── ai-panel/              # MOD_03: Chat-style AI assistant panel
│   ├── timer/                 # Countdown + session controls
│   └── common/                # Buttons, modals, layout primitives
├── hooks/
│   ├── useEditorEvents.ts     # Captures and batches editor events
│   ├── useWebSocket.ts        # WebSocket lifecycle management
│   └── useAIAssistant.ts      # AI query + rate-limit state
├── stores/
│   └── sessionStore.ts        # Zustand store for session state
├── services/
│   ├── api.ts                 # REST API client (Axios/fetch)
│   └── telemetry.ts           # Event batching + WebSocket sender
└── types/
    └── events.ts              # TypeScript types matching AI Context PRD schemas
```

**Key design decisions:**
- **Event batching:** Editor events are buffered client-side (50ms window) and sent as batches over WebSocket to avoid overwhelming the backend.
- **Optimistic UI:** The editor remains responsive regardless of network latency; events are queued locally and replayed on reconnection.
- **Monaco Editor integration:** We hook into `onDidChangeModelContent`, `onDidChangeCursorPosition`, and `onDidPaste` for granular event capture.

### 2.3 Backend Architecture

```
app/
├── main.py                    # FastAPI app entry point
├── api/
│   ├── v1/
│   │   ├── sessions.py        # Session CRUD + lifecycle
│   │   ├── editor_ws.py       # WebSocket handler for editor events
│   │   ├── ai_assistant.py    # AI query endpoint
│   │   ├── code_runner.py     # Code execution trigger
│   │   ├── evaluation.py      # Evaluation pipeline trigger
│   │   └── reports.py         # Report retrieval
│   └── deps.py                # Dependency injection (DB, Redis, etc.)
├── agents/
│   ├── supervisor.py          # LangGraph supervisor agent
│   ├── hint_agent.py          # Hint generation node
│   ├── explainer_agent.py     # Concept explanation node
│   ├── diagnostics_agent.py   # Error diagnosis node
│   └── graph.py               # LangGraph graph definition + compilation
├── services/
│   ├── telemetry.py           # Event ingestion + derived metric computation
│   ├── evaluation.py          # Dual-layer evaluation orchestration
│   ├── osint.py               # OSINT data collection workers
│   ├── sandbox.py             # Docker container lifecycle for code execution
│   └── reporting.py           # Report compilation + PDF generation
├── models/
│   ├── candidate.py           # SQLAlchemy/SQLModel ORM models
│   ├── session.py
│   ├── events.py
│   └── evaluation.py
├── schemas/
│   ├── requests.py            # Pydantic request models
│   └── responses.py           # Pydantic response models
└── core/
    ├── config.py              # Settings via pydantic-settings
    ├── security.py            # JWT, hashing, auth middleware
    └── database.py            # DB engine + session factory
```

### 2.4 LangGraph Multi-Agent Design

The AI assistant is built as a **LangGraph StateGraph** with the following topology:

```mermaid
graph TD
    A[Candidate Query] --> B{Supervisor}
    B -->|intent: hint| C[Hint Agent]
    B -->|intent: explanation| D[Explainer Agent]
    B -->|intent: error_help| E[Diagnostics Agent]
    B -->|intent: blocked| F[Rate Limit / Fallback]
    C --> G{Post-Filter}
    D --> G
    E --> G
    G -->|PASS| H[Deliver Response]
    G -->|FAIL| I{Retry < 3?}
    I -->|Yes| B
    I -->|No| J[Generic Fallback]
```

**State shape (LangGraph):**
```python
class AssistantState(TypedDict):
    session_id: str
    candidate_query: str
    candidate_code_context: str          # Last 30 lines around cursor
    intent: Literal["hint", "explanation", "error_help", "unknown"]
    agent_response: str
    validation_passed: bool
    retry_count: int
    requests_remaining: int
    response_history: list[dict]         # For conversation continuity
```

**Why LangGraph?**
- Built-in **state checkpointing** — if the server restarts, conversation state is preserved.
- **Conditional routing** edges make the supervisor pattern natural to implement.
- Native support for **human-in-the-loop** breakpoints (useful for future admin override features).
- Simple **observability** — each node execution is traceable via LangSmith.

---

## 3. Architecture Overview

### 3.1 Event-Driven Telemetry Architecture

The system is built on an **event-driven architecture** where every meaningful user action becomes an immutable event in a stream.

```
┌──────────────────────────────────────────────────────────────────────┐
│                          BROWSER (React)                            │
│                                                                      │
│  Monaco Editor ──▶ Event Capture Hook ──▶ WebSocket Sender          │
│  AI Panel ─────────────────────────────▶ REST API Client            │
└──────────────────────────────┬───────────────────────────────────────┘
                               │
                    WebSocket + HTTPS
                               │
┌──────────────────────────────▼───────────────────────────────────────┐
│                        FastAPI Gateway                               │
│                                                                      │
│  WS Handler ──▶ Redis Stream (raw events)                           │
│  REST ─────────▶ Request Router ──▶ LangGraph / Services            │
└────────┬───────────────────────────────────┬─────────────────────────┘
         │                                   │
         ▼                                   ▼
┌─────────────────────┐           ┌──────────────────────┐
│  Event Processor    │           │  LangGraph Agents    │
│  (Consumer Group)   │           │                      │
│                     │           │  Supervisor           │
│  • Parse + validate │           │   ├── Hint Agent     │
│  • Compute derived  │           │   ├── Explainer      │
│    metrics          │           │   └── Diagnostics    │
│  • Anomaly detect   │           │                      │
│  • Write to DB      │           │  Post-Filter         │
└────────┬────────────┘           └──────────┬───────────┘
         │                                   │
         ▼                                   ▼
┌────────────────────────────────────────────────────────────────────┐
│                    PostgreSQL + TimescaleDB                        │
│                                                                    │
│  sessions ──── candidates ──── keystroke_events (hypertable)      │
│  evaluations ── competency_maps ── reports                        │
└────────────────────────────────────────────────────────────────────┘
```

**Why event-driven?**
1. **Decoupled processing:** The editor's WebSocket handler writes to Redis and returns immediately. A separate consumer processes events at its own pace.
2. **Replay capability:** Because events are immutable, we can rebuild the entire session state by replaying the event stream — critical for debugging and auditing.
3. **Scalability:** Redis Streams consumer groups allow horizontal scaling of event processors.
4. **Real-time metrics:** A second consumer can compute derived metrics in real-time and push them to an admin dashboard via SSE.

### 3.2 Containerized Code Execution Sandbox

When a candidate clicks "Run Code," the following happens:

```
1. Backend receives POST /api/v1/sessions/{id}/code/run
2. Latest code snapshot is retrieved
3. A Docker container is spun up:
   - Image: language-specific (e.g., python:3.11-slim)
   - Resources: 256MB RAM, 0.5 CPU, no network
   - Timeout: 10 seconds
   - Read-only filesystem except /tmp
   - No access to host network, devices, or volumes
4. Code is injected + test cases are executed
5. stdout, stderr, exit code, execution time are captured
6. Container is destroyed
7. Results are returned to the frontend
```

**Security constraints for the execution sandbox:**
- `--network=none` — no internet access
- `--memory=256m --cpus=0.5` — resource caps
- `--read-only` — no persistent writes
- `--security-opt=no-new-privileges` — privilege escalation blocked
- PID limit: 50 processes max
- Syscall whitelist via seccomp profile

---

## 4. Component Deep Dives

### 4.1 Automated Onboarding (MOD_01)

**User Flow:**
1. Candidate receives an assessment link (e.g., `https://assess.example.com/invite/{token}`).
2. They land on a clean onboarding page: name, email, optional GitHub/LinkedIn.
3. Based on the `target_role` attached to their invite token, the system selects a challenge from the pool.
4. Candidate reviews challenge description, confirms language choice, and enters the sandbox.

**Technical Notes:**
- Invite tokens are single-use, time-limited JWTs containing `target_role` and `challenge_pool_id`.
- Challenge selection is randomized within the difficulty tier to prevent answer sharing.
- If GitHub/LinkedIn is provided, an OSINT background job is enqueued immediately (runs in parallel with the assessment).

### 4.2 Monitored Editor (MOD_02)

The editor is a **Monaco Editor** instance wrapped in a React component. The key technical challenge is capturing granular events without impacting editor performance.

**Event capture strategy:**
- `onDidChangeModelContent` fires on every text change and provides the exact range, text, and replacement.
- Events are buffered in a local array and flushed every 50ms via WebSocket.
- Each event gets a client-side `sequence_number` (monotonically increasing) to guarantee ordering.
- A full snapshot is taken on `Ctrl+S` / auto-save (every 30 seconds) and pushed as a separate message.

**Paste detection:**
- The `onDidPaste` event from Monaco is unreliable. Instead, we detect pastes by observing `onDidChangeModelContent` events where the inserted text length significantly exceeds what's possible via typing (threshold: 50 chars in < 100ms).

**Anti-cheat: Tab monitoring:**
- `document.visibilityState` and `blur`/`focus` events track when the candidate leaves the tab.
- Extended absences (> 10s) trigger a gentle notification; extreme absences (> 60s) are flagged for review.
- Browser dev tools detection is implemented via timing attacks and `debugger` statement detection.

### 4.3 Sandboxed AI Assistant (MOD_03)

**Philosophy:** The AI should be a *tutor*, not a *coder*. It can explain concepts, give hints, and help diagnose errors — but it cannot produce working code.

**How constraints are enforced:**

| Constraint                   | Enforcement Mechanism                                     |
|------------------------------|-----------------------------------------------------------|
| No full solutions            | System prompt instructs agent; post-filter validates       |
| Max 3 code lines             | Post-filter counts lines between ` ``` ` blocks and rejects |
| Placeholders required        | Regex check for `/* YOUR CODE HERE */` in any code snippet  |
| No function bodies           | AST parsing of code snippets to detect complete functions    |
| Rate limiting                | Token bucket algorithm (6/min, 30 total) enforced server-side |
| Context isolation            | Agent sees only last 30 lines of candidate code, no test cases |

**The post-filter is the true guardrail.** Even if the LLM hallucinates past its system prompt constraints, the post-filter catches violations before the response reaches the candidate. This defense-in-depth approach ensures the sandbox holds even when the underlying model behaves unexpectedly.

### 4.4 Behavioral Telemetry (MOD_04)

This module transforms raw event streams into behavioral insights. Think of it as an **analytics engine for coding behavior.**

**Key insight:** Different cognitive processes produce different typing patterns.

| Pattern              | Typing Speed | Pauses       | Delete Ratio | Code Growth     | AI Usage    |
|----------------------|-------------|--------------|--------------|-----------------|-------------|
| **Genuine solving**  | Moderate    | Frequent, varied | Moderate  | Gradual, non-linear | Targeted   |
| **Memorized answer** | Fast burst  | Few, short   | Very low     | Sudden jump      | None        |
| **Copy-paste job**   | Normal      | Some long    | Low          | Step-function jumps | Low        |
| **AI-dependent**     | Slow        | Very frequent| High         | Fragmented       | Excessive   |

The telemetry module computes 12 derived metrics (detailed in the AI Context PRD) and uses them to classify the candidate's approach.

### 4.5 Dual-Layer Evaluation (MOD_05)

**Layer 1 — Did the code work?**
- Test case pass rates (visible + hidden)
- Static analysis (complexity, duplication, naming)
- Performance profiling (time, memory, Big-O estimation)

**Layer 2 — How was the code written?**
- Problem-solving pattern classification (linear / iterative / exploratory / chaotic / memorized)
- AI usage quality scoring (did they ask good questions?)
- Journey coherence (does the code evolution make logical sense?)
- Anomaly flag aggregation

**Why two layers?**
A candidate who produces a perfect O(n log n) solution in 90 seconds with zero pauses and zero AI usage is *more suspicious* than one who struggles for 30 minutes and submits a working O(n²) solution. Layer 2 catches what Layer 1 cannot.

**Competency mapping** combines both layers using weighted scoring across 8 competencies (correctness, quality, performance awareness, problem decomposition, debugging skill, AI proficiency, integrity, adaptability) to produce a final recommendation.

---

## 5. Security & Integrity

### 5.1 OSINT Backgrounding Logic

**Purpose:** Not to spy, but to *contextualize*. If a candidate claims 5 years of Python experience but has zero Python repos and their GitHub shows only HTML/CSS, that's a data point worth surfacing.

**How it works:**
1. During onboarding, if the candidate provides a GitHub handle and/or LinkedIn URL, a background worker is spawned.
2. The worker hits the relevant public APIs (GitHub REST API, Stack Overflow API) and scrapes public LinkedIn data (with the candidate's consent, collected at onboarding).
3. Data is normalized into a `BackgroundReport` with consistency scores.
4. Key outputs:
   - **Experience estimate** based on commit history age and frequency.
   - **Skill match** — does their public work align with the challenge language?
   - **Discrepancy flag** — claimed experience vs. observable evidence.

**Privacy guardrails:**
- Only publicly available data is accessed.
- Candidate explicitly consents during onboarding.
- OSINT data is stored for 90 days, then purged.
- Background reports are only accessible to the hiring team, not the candidate.

### 5.2 Anti-Cheat Monitoring

```
┌─────────────────────────────────────────────────────┐
│              ANTI-CHEAT LAYERS                      │
│                                                     │
│  Layer 1: Browser-Side Detection                    │
│  ├── Tab blur/focus monitoring                      │
│  ├── Clipboard paste size detection                 │
│  ├── Dev tools open detection                       │
│  └── Screen share detection (optional)              │
│                                                     │
│  Layer 2: Event-Stream Analysis                     │
│  ├── Typing speed anomaly detection                 │
│  ├── Sudden code volume spikes                      │
│  ├── Paste-to-keystroke ratio analysis              │
│  └── Timeline gap analysis                          │
│                                                     │
│  Layer 3: Post-Session Forensics                    │
│  ├── Code similarity search (against known sols)    │
│  ├── Snapshot chain coherence validation             │
│  ├── AI usage pattern analysis                      │
│  └── Cross-reference with OSINT profile             │
│                                                     │
│  Layer 4: Human Review Trigger                      │
│  ├── Aggregated risk score > threshold → human flag │
│  └── Any "critical" anomaly → immediate flag        │
└─────────────────────────────────────────────────────┘
```

The system is designed to be **non-invasive** — no screen recording, no keystroke logging of content (only structure), no webcam by default. It detects suspicious patterns from the *metadata* of the candidate's behavior, not the content itself.

---

## 6. Behavioral Analysis: Memorization vs. Problem-Solving

This is the intellectual core of the system. Here's how we differentiate:

### 6.1 The Signal Matrix

| Signal                        | Problem-Solver                              | Memorizer                                   |
|-------------------------------|---------------------------------------------|----------------------------------------------|
| **Code growth curve**         | Gradual, with plateaus and dips             | One steep ramp, no dips                      |
| **First run timing**          | After 40-60% of time elapsed                | Within first 10-20%                          |
| **Pause patterns**            | Mixed: short thinking pauses + longer planning pauses | Few, uniformly short                |
| **Delete/refactor ratio**     | 15-30% of characters typed are deletions    | < 5% deletion rate                          |
| **AI interaction quality**    | "Why does X approach fail for edge case Y?" | No AI usage, or "How do I solve this?"       |
| **Error types encountered**   | Logic errors, off-by-one, edge cases        | Syntax errors from imperfect recall, or none |
| **Code evolution coherence**  | Logical progression: structure → logic → edge cases | Appears "fully formed" early               |

### 6.2 Classification Algorithm (Simplified)

```python
def classify_approach(metrics: BehavioralMetrics) -> str:
    score = 0.0
    
    # High code growth linearity → likely memorized
    if metrics.code_growth_linearity > 0.95:
        score += 2.0
    
    # Very low delete ratio → likely memorized
    if metrics.delete_to_type_ratio < 0.05:
        score += 1.5
    
    # Fast first run (< 20% of time) → likely memorized
    if metrics.first_run_time_ratio < 0.2:
        score += 1.5
    
    # Low pause frequency → likely memorized
    if metrics.pause_frequency < 3:
        score += 1.0
    
    # Zero AI usage with high paste ratio → suspicious
    if metrics.ai_requests == 0 and metrics.paste_volume_ratio > 0.3:
        score += 2.0
    
    # Classify
    if score >= 5.0:
        return "memorized"
    elif score >= 3.0:
        return "possibly_memorized"
    else:
        return "genuine_problem_solving"
```

> **Important:** This classifier produces a *signal*, not a *verdict*. All classifications above "genuine" are surfaced to a human reviewer with supporting evidence. The system never auto-rejects a candidate.

### 6.3 What "Journey Coherence" Means

We reconstruct the candidate's code evolution as a timeline of snapshots and ask: **"Does this evolution tell a logical story?"**

A coherent journey looks like:
```
1. Empty file
2. Function signature + comments outlining approach
3. Core logic implementation (with bugs)
4. First test run → failures
5. Debug: fix off-by-one error
6. Second test run → more passes
7. Handle edge case
8. Refactor variable names
9. Final submission
```

An incoherent journey looks like:
```
1. Empty file
2. Complete, working solution appears in one paste
3. Minor formatting changes
4. Submission
```

The coherence score is computed by analyzing the *logical dependency* between consecutive snapshots — does snapshot N+1 logically follow from snapshot N?

---

## 7. Infrastructure & Deployment

### 7.1 Development Environment

```yaml
# docker-compose.yml (simplified)
services:
  frontend:
    build: ./frontend
    ports: ["3000:3000"]
    volumes: ["./frontend/src:/app/src"]
  
  backend:
    build: ./backend
    ports: ["8000:8000"]
    depends_on: [postgres, redis]
    environment:
      - DATABASE_URL=postgresql://...
      - REDIS_URL=redis://redis:6379
      - OPENAI_API_KEY=${OPENAI_API_KEY}
  
  postgres:
    image: timescale/timescaledb:latest-pg16
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]
  
  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
  
  code-runner:
    image: docker:dind
    privileged: true
    # Used by backend to spawn ephemeral containers
```

### 7.2 Production Considerations

- **Horizontal scaling:** Backend is stateless (JWT auth, Redis sessions); scale with replicas behind a load balancer.
- **Event backpressure:** If Redis Streams lag grows beyond a threshold, the WebSocket handler applies backpressure by buffering events client-side.
- **Database partitioning:** `keystroke_events` is partitioned by `session_id` and time (TimescaleDB hypertable).
- **Container pool:** Pre-warm a pool of code execution containers to reduce cold-start latency.

---

## 8. Development Phases

### Phase 1: Foundation (Weeks 1-3)
- [ ] Project scaffolding (React + Vite, FastAPI, Docker Compose)
- [ ] PostgreSQL + TimescaleDB schema migrations
- [ ] Basic session CRUD API
- [ ] Monaco Editor integration with event capture
- [ ] WebSocket event pipeline (browser → FastAPI → Redis → DB)

### Phase 2: Core Assessment (Weeks 4-6)
- [ ] Code execution sandbox (Docker containers)
- [ ] Test case runner + result reporting
- [ ] LangGraph AI assistant (supervisor + 3 sub-agents)
- [ ] AI constraint enforcement (post-filter pipeline)
- [ ] Rate limiting + budget tracking

### Phase 3: Intelligence (Weeks 7-9)
- [ ] Behavioral telemetry metric computation
- [ ] Anomaly detection engine
- [ ] Dual-layer evaluation pipeline
- [ ] Journey state tracking + coherence scoring
- [ ] Competency mapping + scoring

### Phase 4: Context & Reporting (Weeks 10-11)
- [ ] OSINT backgrounding workers (GitHub, LinkedIn, SO)
- [ ] Report generation + PDF export
- [ ] Session replay viewer
- [ ] Admin dashboard for hiring teams

### Phase 5: Hardening (Week 12+)
- [ ] End-to-end testing
- [ ] Security audit (container escape, prompt injection, data privacy)
- [ ] Performance testing (100 concurrent sessions target)
- [ ] Documentation + deployment runbooks

---

*End of Human-Centric Technical PRD — v0.1.0*
