# NOL-9 Monorepo + Base CI Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver baseline monorepo structure and CI quality gates for Family Finance MVP.

**Architecture:** Establish a workspace-first repository shape with `apps/web`, `apps/api`, and shared `packages/*` contracts/config directories. Enforce TL gates via root scripts for lint, typecheck, and unit tests, then run the same commands in a GitHub Actions workflow.

**Tech Stack:** Node.js 22, npm workspaces, GitHub Actions, Node test runner.

---

### Task 1: Scaffold baseline workspace structure

**Files:**
- Create: `apps/web/src/index.js`
- Create: `apps/web/test/web.test.js`
- Create: `apps/api/src/index.js`
- Create: `apps/api/test/api.test.js`
- Create: `packages/contracts/src/index.js`
- Create: `packages/eslint-config/README.md`
- Create: `packages/tsconfig/README.md`

### Task 2: Define root quality-gate commands

**Files:**
- Create: `package.json`
- Create: `scripts/lint.mjs`
- Create: `scripts/typecheck.mjs`

### Task 3: Add base CI workflow

**Files:**
- Create: `.github/workflows/quality-gates.yml`

### Task 4: Verify commands and capture evidence

**Commands:**
- `npm ci`
- `npm run lint`
- `npm run typecheck`
- `npm run test:unit`

### Task 5: Prepare TL closure artifacts in Linear

**Outputs:**
- PR link in `NOL-9`
- Checks evidence summary
- END LOG with DoD mapping
