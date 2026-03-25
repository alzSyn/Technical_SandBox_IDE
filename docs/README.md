# Technical Assessment Sandbox — Documentation

## PRD Directory (`docs/prd/`)

| Document | Purpose | Audience |
|----------|---------|----------|
| [`01_ai_context_prd.md`](prd/01_ai_context_prd.md) | Machine-readable specification with data schemas, constraint parameters, state machines, and API contracts | LLM agents during development |
| [`02_human_technical_prd.md`](prd/02_human_technical_prd.md) | Architectural roadmap with stack rationale, system design, behavioral analysis methodology, and phased plan | Engineering lead, senior devs |

## Stack Summary

- **Frontend:** React 18+ (Vite) + Monaco Editor
- **Backend:** FastAPI (Python 3.11+)
- **LLM Orchestration:** LangGraph (multi-agent)
- **Database:** PostgreSQL 16 + TimescaleDB
- **Queue:** Redis Streams
- **Code Execution:** Docker (ephemeral containers)
