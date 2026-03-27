# AI Context PRD — Machine-Readable Framework
> **Project:** Technical Assessment Sandbox  
> **Version:** 0.1.0 · **Date:** 2026-03-25  
> **Stack:** React · FastAPI · LangGraph  
> **Purpose:** Provide an LLM-consumable specification so that any agent can maintain state, enforce constraints, and drive implementation without ambiguity.

---

## 1. System Overview

```
┌────────────────────────────────────────────────────────────────┐
│                    ASSESSMENT SANDBOX                          │
│                                                                │
│  ┌──────────────┐   ┌──────────────┐   ┌───────────────────┐  │
│  │  Automated    │──▶│  Monitored   │──▶│  Sandboxed AI     │  │
│  │  Onboarding   │   │  Editor      │   │  Assistant        │  │
│  └──────────────┘   └──────┬───────┘   └───────────────────┘  │
│                            │                                   │
│                            ▼                                   │
│  ┌──────────────┐   ┌──────────────┐   ┌───────────────────┐  │
│  │  Behavioral   │   │  Dual-Layer  │   │  OSINT            │  │
│  │  Telemetry    │◀──│  Evaluation  │──▶│  Backgrounding    │  │
│  └──────────────┘   └──────────────┘   └───────────────────┘  │
│                            │                                   │
│                            ▼                                   │
│                     ┌──────────────┐                           │
│                     │  Reporting   │                           │
│                     └──────────────┘                           │
└────────────────────────────────────────────────────────────────┘
```

### 1.1 Module Registry

| Module ID | Module Name           | Upstream Dependency  | Primary Output              |
|-----------|-----------------------|----------------------|-----------------------------|
| `MOD_01`  | Automated Onboarding  | —                    | `CandidateProfile`          |
| `MOD_02`  | Monitored Editor      | `MOD_01`             | `EditorSession`             |
| `MOD_03`  | Sandboxed AI Assistant | `MOD_02`             | `AIInteractionLog`          |
| `MOD_04`  | Behavioral Telemetry  | `MOD_02`, `MOD_03`   | `TelemetryStream`           |
| `MOD_05`  | Dual-Layer Evaluation  | `MOD_02`, `MOD_04`   | `EvaluationResult`          |
| `MOD_06`  | OSINT Backgrounding   | `MOD_01`             | `BackgroundReport`          |
| `MOD_07`  | Reporting             | `MOD_05`, `MOD_06`   | `AssessmentReport`          |

---

## 2. Component Logic & Flow

### 2.1 MOD_01 — Automated Onboarding

**Purpose:** Collect candidate identity, verify credentials, select challenge, and initialize a session.

**State Machine:**
```
IDLE ──▶ COLLECTING_INFO ──▶ VERIFYING ──▶ CHALLENGE_SELECTION ──▶ SESSION_READY
                                │
                                ▼
                            REJECTED
```

**Inputs:**
```json
{
  "candidate_name": "string",
  "candidate_email": "string (email)",
  "resume_url": "string (url) | null",
  "github_handle": "string | null",
  "linkedin_url": "string (url) | null",
  "target_role": "enum(junior_dev, mid_dev, senior_dev, lead, architect)",
  "preferred_language": "enum(python, javascript, typescript, java, go, rust, cpp)"
}
```

**Outputs → `CandidateProfile`:**
```json
{
  "candidate_id": "uuid",
  "session_id": "uuid",
  "profile": { /* mirrored inputs */ },
  "assigned_challenge": {
    "challenge_id": "string",
    "title": "string",
    "difficulty": "enum(easy, medium, hard, expert)",
    "time_limit_minutes": "int",
    "description_md": "string",
    "test_cases": [
      {
        "input": "any",
        "expected_output": "any",
        "is_hidden": "bool"
      }
    ]
  },
  "session_config": {
    "ai_assist_enabled": true,
    "ai_assist_mode": "enum(hint_only, scaffolding, pseudo_code)",
    "webcam_proctoring": "bool",
    "clipboard_monitoring": "bool"
  },
  "created_at": "ISO-8601"
}
```

**Rules:**
1. `candidate_id` is a deterministic UUIDv5 seeded from `(email, session_timestamp)`.
2. Challenge assignment uses a mapping: `target_role → difficulty_tier → random_selection(challenge_pool)`.
3. If `resume_url` or `github_handle` is provided, immediately enqueue `MOD_06` (OSINT Backgrounding) as a background task.

---

### 2.2 MOD_02 — Monitored Editor

**Purpose:** Provide a browser-based code editor with real-time capture of every interaction.

**Core Events Emitted:**
```typescript
type EditorEvent =
  | { type: "KEYSTROKE";         timestamp: number; key: string; cursor_pos: [number, number]; }
  | { type: "PASTE";             timestamp: number; content: string; source: "clipboard" | "drag"; length: number; }
  | { type: "DELETE";            timestamp: number; range: { start: [number, number]; end: [number, number] }; deleted_text: string; }
  | { type: "SELECTION";         timestamp: number; range: { start: [number, number]; end: [number, number] }; }
  | { type: "CURSOR_MOVE";       timestamp: number; from: [number, number]; to: [number, number]; }
  | { type: "FILE_SAVE";         timestamp: number; snapshot_hash: string; }
  | { type: "CODE_RUN";          timestamp: number; trigger: "manual" | "auto_save"; }
  | { type: "TAB_BLUR";          timestamp: number; duration_ms: number | null; }
  | { type: "TAB_FOCUS";         timestamp: number; }
  | { type: "AI_ASSIST_REQUEST"; timestamp: number; query: string; context_lines: number[]; }
  | { type: "AI_ASSIST_RESPONSE";timestamp: number; response_id: string; tokens_used: number; };
```

**Snapshot Strategy:**
- A full code snapshot is stored on every `FILE_SAVE` event.
- Snapshots are diff-compressed against the previous snapshot (using a Myers-diff algorithm) to form a `SnapshotChain`.
- Each snapshot is identified by `snapshot_hash = SHA-256(code_content)`.

**Editor Configuration Schema:**
```json
{
  "editor_id": "string",
  "session_id": "uuid",
  "language": "string",
  "theme": "dark | light",
  "font_size": 14,
  "tab_size": 2,
  "auto_complete": false,
  "linting_enabled": true,
  "read_only_files": ["string"],
  "starter_code": "string | null",
  "time_started": "ISO-8601",
  "time_limit_ms": "int"
}
```

**Rules:**
1. `auto_complete` is always `false` — the AI assistant is the only code-assist mechanism.
2. All `PASTE` events where `length > 50` characters are flagged for review.
3. `TAB_BLUR` events longer than 10 seconds trigger an integrity warning.
4. Every event is assigned a monotonically increasing `sequence_number` to guarantee ordering even if timestamps collide.

---

### 2.3 MOD_03 — Sandboxed AI Assistant

**Purpose:** Provide a constrained AI helper that guides without solving.

**Constraint Parameters (Critical):**

```json
{
  "sandbox_rules": {
    "max_response_tokens": 300,
    "max_code_lines_in_response": 5,
    "allowed_response_types": ["hint", "explanation", "pseudo_code", "error_diagnosis", "documentation_link"],
    "blocked_response_types": ["full_solution", "copy_paste_code", "complete_function", "boilerplate_generation"],
    "code_generation_rules": {
      "max_contiguous_code_lines": 3,
      "must_contain_placeholder": true,
      "placeholder_token": "/* YOUR CODE HERE */",
      "no_function_bodies": true,
      "no_class_implementations": true,
      "allow_single_line_examples": true,
      "allow_syntax_corrections": true
    },
    "context_rules": {
      "can_read_candidate_code": true,
      "can_reference_test_cases": false,
      "can_reference_hidden_tests": false,
      "max_context_window_lines": 30
    },
    "rate_limiting": {
      "max_requests_per_minute": 6,
      "max_requests_total": 30,
      "cooldown_after_limit_seconds": 60
    },
    "escalation_rules": {
      "if_candidate_stuck_minutes": 10,
      "escalation_action": "offer_structured_hint",
      "max_escalations": 3
    }
  }
}
```

**LangGraph Agent Topology:**

```
┌─────────────────────────────────────────────────┐
│               SUPERVISOR AGENT                  │
│  (Routes queries, enforces sandbox_rules)       │
└──────┬────────────┬────────────────┬────────────┘
       │            │                │
       ▼            ▼                ▼
┌────────────┐ ┌──────────┐ ┌──────────────────┐
│ HINT AGENT │ │ EXPLAINER│ │ ERROR DIAGNOSTICS│
│            │ │ AGENT    │ │ AGENT            │
└────────────┘ └──────────┘ └──────────────────┘
```

- **Supervisor Agent:** Classifies the candidate's request, enforces all `sandbox_rules`, and routes to the correct sub-agent. Acts as the guardrail layer.
- **Hint Agent:** Returns Socratic-style hints. Never more than 2 sentences. Always ends with a question.
- **Explainer Agent:** Answers conceptual "why/how" questions about algorithms, data structures, and language features. No code allowed in responses.
- **Error Diagnostics Agent:** Reads the candidate's error output, identifies the likely cause, and suggests a debugging direction (e.g., "Check the type of variable on line 12"). May include up to 1 corrective code line.

**Response Validation Pipeline:**
```
candidate_query
    │
    ▼
┌────────────────┐     ┌─────────────────┐     ┌──────────────────┐
│ Intent Classify │────▶│ Route to Agent  │────▶│ Generate Response │
└────────────────┘     └─────────────────┘     └────────┬─────────┘
                                                        │
                                                        ▼
                                               ┌────────────────┐
                                               │ POST-FILTER    │
                                               │ • Line count   │
                                               │ • Token count  │
                                               │ • Code detect  │
                                               │ • Placeholder? │
                                               └───────┬────────┘
                                                       │
                                            ┌──────────┴──────────┐
                                            │ PASS                │ FAIL
                                            ▼                     ▼
                                       DELIVER             REGENERATE
                                       TO CANDIDATE        (max 2 retries)
```

**Rules:**
1. If post-filter fails 3 times, return a generic fallback: _"I can point you in the right direction, but I can't write the code for you. Try breaking the problem into smaller steps."_
2. All AI interactions are logged to `AIInteractionLog` with full prompt/response pairs for later evaluation.
3. The candidate's remaining AI request budget is displayed in the UI.

---

### 2.4 MOD_04 — Behavioral Telemetry

**Purpose:** Aggregate raw editor events into behavioral signals that feed evaluation.

**Derived Metrics:**

| Metric ID | Metric Name                | Computation                                                                 | Unit       |
|-----------|----------------------------|-----------------------------------------------------------------------------|------------|
| `BT_01`   | Typing Speed (WPM)        | `keystroke_count / (active_typing_duration_seconds / 60) / 5`              | words/min  |
| `BT_02`   | Pause Frequency            | Count of pauses > 3 seconds between keystrokes                            | count      |
| `BT_03`   | Pause Duration Distribution| Histogram of pause lengths bucketed: `[3-5s, 5-10s, 10-30s, 30s+]`        | histogram  |
| `BT_04`   | Delete-to-Type Ratio       | `total_delete_chars / total_typed_chars`                                   | ratio      |
| `BT_05`   | Paste Frequency            | Count of paste events                                                       | count      |
| `BT_06`   | Paste Volume Ratio         | `total_pasted_chars / total_chars_in_final_code`                           | ratio      |
| `BT_07`   | Iteration Velocity         | `code_run_events / active_time_minutes`                                    | runs/min   |
| `BT_08`   | AI Dependency Score        | `ai_requests / (code_run_events + ai_requests)`                            | ratio 0-1  |
| `BT_09`   | Focus Stability            | `1 - (total_blur_duration / total_session_duration)`                       | ratio 0-1  |
| `BT_10`   | Code Growth Linearity      | Linear regression R² of `(timestamp, lines_of_code)` over snapshot chain   | R² 0-1     |
| `BT_11`   | Refactor Index             | `(delete_events_touching_existing_code) / total_edit_events`               | ratio 0-1  |
| `BT_12`   | Cognitive Load Proxy       | Weighted average of `BT_03` (pause distribution) skew toward 30s+ pauses  | score 0-10 |

**Anomaly Detection Flags:**

```json
{
  "anomaly_flags": [
    {
      "flag_id": "ANO_01",
      "name": "bulk_paste_detected",
      "trigger": "PASTE event with length > 200 chars",
      "severity": "high",
      "action": "flag_for_review"
    },
    {
      "flag_id": "ANO_02",
      "name": "typing_speed_spike",
      "trigger": "BT_01 exceeds 120 WPM for a sustained 30-second window",
      "severity": "medium",
      "action": "flag_for_review"
    },
    {
      "flag_id": "ANO_03",
      "name": "sudden_code_completion",
      "trigger": "Code grows by > 20 lines between consecutive snapshots with no proportional keystroke events",
      "severity": "critical",
      "action": "flag_for_review + pause_session_optional"
    },
    {
      "flag_id": "ANO_04",
      "name": "prolonged_tab_blur",
      "trigger": "TAB_BLUR duration > 60 seconds",
      "severity": "high",
      "action": "flag_for_review + prompt_candidate"
    },
    {
      "flag_id": "ANO_05",
      "name": "zero_ai_usage",
      "trigger": "Candidate completes challenge without a single AI request AND BT_06 > 0.3",
      "severity": "medium",
      "action": "flag_for_review"
    }
  ]
}
```

**Telemetry Event Schema (Standardized):**

```json
{
  "event_id": "uuid",
  "session_id": "uuid",
  "candidate_id": "uuid",
  "sequence_number": "int",
  "timestamp": "ISO-8601",
  "event_category": "enum(editor, ai_assist, navigation, system)",
  "event_type": "string (from EditorEvent.type)",
  "payload": { /* event-specific data */ },
  "derived_metrics_snapshot": {
    "current_wpm": "float | null",
    "current_loc": "int",
    "ai_requests_remaining": "int"
  }
}
```

---

### 2.5 MOD_05 — Dual-Layer Evaluation

**Purpose:** Assess candidate output through two independent lenses.

#### Layer 1: Automated Code Evaluation

```json
{
  "auto_eval": {
    "test_results": {
      "visible_tests_passed": "int",
      "visible_tests_total": "int",
      "hidden_tests_passed": "int",
      "hidden_tests_total": "int"
    },
    "static_analysis": {
      "cyclomatic_complexity": "float",
      "maintainability_index": "float",
      "code_duplication_percentage": "float",
      "naming_convention_score": "float (0-1)",
      "linting_issues": "int"
    },
    "performance": {
      "execution_time_ms": "int",
      "memory_peak_mb": "float",
      "big_o_estimated": "string (e.g., 'O(n log n)')"
    }
  }
}
```

#### Layer 2: Behavioral / Process Evaluation

```json
{
  "behavioral_eval": {
    "problem_solving_pattern": "enum(linear, iterative, exploratory, chaotic, memorized)",
    "indicators": {
      "linear": "Steady code growth, few deletions, no significant refactors",
      "iterative": "Multiple run-test-fix cycles, moderate deletions, refactoring present",
      "exploratory": "Long pauses, many cursor movements, experiments with different approaches",
      "chaotic": "Erratic typing, high delete ratio, many pastes, inconsistent patterns",
      "memorized": "Fast initial burst, low pause frequency, near-zero delete ratio, low AI usage"
    },
    "classification_confidence": "float (0-1)",
    "ai_usage_quality": {
      "total_requests": "int",
      "conceptual_questions": "int",
      "direct_solution_attempts": "int",
      "quality_score": "float (0-1)"
    },
    "journey_coherence_score": "float (0-1)",
    "red_flags": ["string"]
  }
}
```

**Competency Mapping Schema:**

```json
{
  "competency_map": {
    "candidate_id": "uuid",
    "session_id": "uuid",
    "competencies": [
      {
        "competency_id": "string",
        "name": "string",
        "category": "enum(technical, behavioral, cognitive)",
        "score": "float (0-100)",
        "confidence": "float (0-1)",
        "evidence": [
          {
            "source": "enum(auto_eval, behavioral_eval, ai_interaction, telemetry)",
            "metric_id": "string",
            "value": "any",
            "weight": "float"
          }
        ]
      }
    ],
    "overall_score": "float (0-100)",
    "overall_confidence": "float (0-1)",
    "recommendation": "enum(strong_hire, hire, maybe, no_hire, flag_for_human_review)"
  }
}
```

**Competency Catalog:**

| Competency ID | Name                    | Category    | Weight | Primary Sources                    |
|---------------|-------------------------|-------------|--------|------------------------------------|
| `C_01`        | Code Correctness        | technical   | 0.25   | `auto_eval.test_results`           |
| `C_02`        | Code Quality            | technical   | 0.15   | `auto_eval.static_analysis`        |
| `C_03`        | Performance Awareness   | technical   | 0.10   | `auto_eval.performance`            |
| `C_04`        | Problem Decomposition   | cognitive   | 0.15   | `BT_03`, `BT_10`, journey coherence|
| `C_05`        | Debugging Skill         | technical   | 0.10   | `BT_07`, error diagnostics usage   |
| `C_06`        | AI Tool Proficiency     | behavioral  | 0.10   | `BT_08`, `ai_usage_quality`        |
| `C_07`        | Integrity               | behavioral  | 0.10   | Anomaly flags, `BT_09`, OSINT      |
| `C_08`        | Adaptability            | cognitive   | 0.05   | Refactor index, approach pivots    |

---

### 2.6 MOD_06 — OSINT Backgrounding

**Purpose:** Passively collect publicly available data to contextualize the candidate's claimed experience level.

**Data Sources:**

| Source        | Data Collected                                                       | API / Method             |
|---------------|----------------------------------------------------------------------|--------------------------|
| GitHub        | Repos, commit frequency, languages, contribution graph, starred repos| GitHub REST API v3       |
| LinkedIn      | Headline, experience timeline, skills endorsements                   | Scraped (with consent)   |
| Stack Overflow| Reputation, top tags, answer quality                                 | SO API v2.3              |
| Resume        | Parsed skills, years of experience, education                        | Internal NLP parser      |

**Output → `BackgroundReport`:**

```json
{
  "candidate_id": "uuid",
  "sources_checked": ["github", "linkedin", "stackoverflow", "resume"],
  "github_summary": {
    "total_repos": "int",
    "total_commits_last_year": "int",
    "primary_languages": ["string"],
    "contribution_consistency": "enum(daily, weekly, sporadic, inactive)",
    "notable_projects": ["string"]
  },
  "experience_estimate": {
    "years_active_coding": "float",
    "claimed_years": "float | null",
    "discrepancy_flag": "bool"
  },
  "skill_match": {
    "challenge_language_proficiency": "enum(none, beginner, intermediate, advanced, expert)",
    "evidence": ["string"]
  },
  "integrity_signals": {
    "profile_completeness": "float (0-1)",
    "consistency_score": "float (0-1)",
    "flags": ["string"]
  }
}
```

**Rules:**
1. OSINT runs asynchronously during the candidate's session — never blocks the assessment.
2. All data collection must comply with platform ToS. Only public data is accessed.
3. The `discrepancy_flag` triggers when `claimed_years` and `years_active_coding` differ by more than 2 years.

---

### 2.7 MOD_07 — Reporting

**Purpose:** Compile all evaluation data into a structured, actionable report.

**Output → `AssessmentReport`:**

```json
{
  "report_id": "uuid",
  "candidate_id": "uuid",
  "session_id": "uuid",
  "generated_at": "ISO-8601",
  "summary": {
    "overall_score": "float (0-100)",
    "recommendation": "enum(strong_hire, hire, maybe, no_hire, flag_for_human_review)",
    "headline": "string (1-2 sentence AI-generated summary)"
  },
  "sections": {
    "code_evaluation": { /* from MOD_05 Layer 1 */ },
    "behavioral_evaluation": { /* from MOD_05 Layer 2 */ },
    "competency_map": { /* from MOD_05 */ },
    "background_check": { /* from MOD_06 */ },
    "integrity_assessment": {
      "anomaly_flags_triggered": ["ANO_XX"],
      "ai_usage_summary": {},
      "tab_blur_summary": {},
      "paste_summary": {},
      "overall_integrity_score": "float (0-1)"
    },
    "session_replay": {
      "snapshot_chain_url": "string (URL to replay endpoint)",
      "total_snapshots": "int",
      "total_events": "int",
      "session_duration_minutes": "float"
    }
  },
  "metadata": {
    "challenge": { /* from MOD_01 assigned_challenge */ },
    "evaluator_version": "string",
    "model_versions": {
      "behavioral_classifier": "string",
      "competency_scorer": "string"
    }
  }
}
```

---

## 3. State Management — Solution Journey Tracking

### 3.1 Journey Model

The system tracks a candidate's solution as a **directed acyclic graph (DAG)** of states:

```
BLANK_SLATE
    │
    ▼
INITIAL_SCAFFOLD ──▶ ... ──▶ WORKING_DRAFT_N
    │                              │
    ▼                              ▼
FIRST_RUN                    RUN_N (test results)
    │                              │
    ▼                              ▼
DEBUG_CYCLE_1 ──▶ ... ──▶ DEBUG_CYCLE_N
                                   │
                                   ▼
                             FINAL_SUBMISSION
```

### 3.2 Journey State Object

```json
{
  "journey_id": "uuid",
  "session_id": "uuid",
  "current_phase": "enum(scaffolding, drafting, testing, debugging, refining, submitted)",
  "phase_transitions": [
    {
      "from_phase": "string",
      "to_phase": "string",
      "triggered_by": "string (event_type)",
      "timestamp": "ISO-8601",
      "snapshot_hash": "string"
    }
  ],
  "total_phases_visited": "int",
  "time_in_phase_ms": {
    "scaffolding": "int",
    "drafting": "int",
    "testing": "int",
    "debugging": "int",
    "refining": "int"
  },
  "code_evolution": [
    {
      "snapshot_hash": "string",
      "timestamp": "ISO-8601",
      "lines_of_code": "int",
      "diff_from_previous": "string (unified diff)",
      "tests_passing": "int",
      "tests_total": "int"
    }
  ]
}
```

### 3.3 Phase Transition Rules

| Current Phase  | Trigger Event                                  | Next Phase   |
|----------------|------------------------------------------------|--------------|
| `scaffolding`  | First 5+ lines of non-comment code written     | `drafting`   |
| `drafting`     | First `CODE_RUN` event                          | `testing`    |
| `testing`      | Test failure detected                           | `debugging`  |
| `testing`      | All visible tests pass                          | `refining`   |
| `debugging`    | Code edited after failed test                   | `drafting`   |
| `refining`     | Candidate clicks "Submit"                       | `submitted`  |
| Any phase      | Timer expires                                   | `submitted`  |

---

## 4. Data Flow Summary

```
                   ┌─────────┐
                   │ Browser │
                   │ Client  │
                   └────┬────┘
                        │ WebSocket (events)
                        │ HTTP (API calls)
                        ▼
                   ┌─────────┐
                   │ FastAPI  │
                   │ Gateway  │
                   └────┬────┘
                        │
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
   ┌────────────┐ ┌──────────┐ ┌──────────┐
   │ Event Queue│ │ LangGraph│ │ OSINT    │
   │ (Redis)    │ │ Agents   │ │ Workers  │
   └─────┬──────┘ └────┬─────┘ └────┬─────┘
         │              │            │
         ▼              ▼            ▼
   ┌──────────────────────────────────────┐
   │         PostgreSQL / TimescaleDB     │
   │  (Events, Snapshots, Sessions,       │
   │   Evaluations, Reports)              │
   └──────────────────────────────────────┘
```

---

## 5. API Contract Summary

| Endpoint                                | Method | Module  | Purpose                              |
|-----------------------------------------|--------|---------|--------------------------------------|
| `/api/v1/sessions`                      | POST   | MOD_01  | Create new assessment session         |
| `/api/v1/sessions/{id}`                 | GET    | MOD_01  | Get session status                    |
| `/api/v1/sessions/{id}/editor`          | WS     | MOD_02  | WebSocket for editor events           |
| `/api/v1/sessions/{id}/ai/query`        | POST   | MOD_03  | Send query to sandboxed AI            |
| `/api/v1/sessions/{id}/ai/budget`       | GET    | MOD_03  | Get remaining AI request budget       |
| `/api/v1/sessions/{id}/code/run`        | POST   | MOD_02  | Execute candidate code in sandbox     |
| `/api/v1/sessions/{id}/code/submit`     | POST   | MOD_02  | Final submission                      |
| `/api/v1/sessions/{id}/telemetry`       | GET    | MOD_04  | Get current telemetry metrics         |
| `/api/v1/sessions/{id}/evaluate`        | POST   | MOD_05  | Trigger evaluation pipeline           |
| `/api/v1/sessions/{id}/report`          | GET    | MOD_07  | Get final assessment report           |
| `/api/v1/candidates/{id}/background`    | GET    | MOD_06  | Get OSINT background report           |

---

## 6. Keystroke Logging Schema (Normalized)

```sql
CREATE TABLE keystroke_events (
    event_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id       UUID NOT NULL REFERENCES sessions(session_id),
    candidate_id     UUID NOT NULL,
    sequence_number  BIGINT NOT NULL,
    timestamp        TIMESTAMPTZ NOT NULL,
    event_type       VARCHAR(30) NOT NULL,
    key_value        VARCHAR(10),
    cursor_line      INT,
    cursor_col       INT,
    content          TEXT,
    content_length   INT,
    metadata         JSONB,
    created_at       TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT uq_session_sequence UNIQUE (session_id, sequence_number)
);

-- Hypertable for TimescaleDB (if used)
-- SELECT create_hypertable('keystroke_events', 'timestamp');

CREATE INDEX idx_ke_session ON keystroke_events(session_id, timestamp);
CREATE INDEX idx_ke_type ON keystroke_events(event_type);
```

---

*End of AI Context PRD — v0.1.0*
