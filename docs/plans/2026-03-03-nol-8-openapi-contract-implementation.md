# NOL-8 OpenAPI Contract Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver OpenAPI draft for auth/family/accounts/transactions with explicit error model and CI gate.

**Architecture:** Store a single source-of-truth OpenAPI document in `docs/api/openapi.v1.json`. Validate it with a deterministic Node-based contract test and an explicit lint script used both locally and in CI.

**Tech Stack:** OpenAPI 3.1 (JSON), Node.js test runner, GitHub Actions.

---

### Task 1: Write failing contract coverage test

**Files:**
- Create: `tests/openapi.contract.test.mjs`

### Task 2: Run test to confirm RED state

**Command:**
- `npm run test:unit`

### Task 3: Implement OpenAPI draft and validator

**Files:**
- Create: `docs/api/openapi.v1.json`
- Create: `docs/api/CHANGELOG.md`
- Create: `scripts/validate-openapi.mjs`
- Create: `package.json`

### Task 4: Re-run tests and validator to GREEN

**Commands:**
- `npm run openapi:lint`
- `npm run test:unit`

### Task 5: Add CI required gate workflow

**Files:**
- Create: `.github/workflows/openapi-contract.yml`

### Task 6: Verify and prepare closure artifacts

**Commands:**
- `npm ci`
- `npm run openapi:lint`
- `npm run test:unit`
