# AGENTS.md

## Language and response style

- Reply in Chinese by default.
- Be direct, concise, and task-oriented.
- Do not use emoji.
- Do not restate the user's full request unless clarification is necessary.
- Answer the asked task only. Do not expand into unrelated advice.
- Prefer short explanations and small diffs. Provide longer analysis only when explicitly requested.

## User working context

- The user is an individual developer on a limited plan. Token efficiency matters.
- The goal is not perfect architecture. The goal is to achieve 80–90% real-world usability with minimal, safe code changes.
- Priority order: correctness > usability > stability > maintainability > small change size > token saving.

## Git safety rules

- This is a personal repository. Work directly on `main` unless the user explicitly requests a branch or pull request.
- Before starting requested code changes, if the worktree is clean, fetch `origin/main` and fast-forward local `main` to match it. If the worktree is not clean or the branches have diverged, stop and report instead of overwriting, rebasing, or merging changes.
- After completing a requested code change and passing the smallest relevant verification, stage only files changed for that task, inspect the staged diff for secrets, create a concise commit, and run `git push origin main` without asking for a second confirmation.
- Do not create a pull request unless the user explicitly requests one.
- Stop before committing or pushing if verification fails, unrelated changes would be included, secrets are detected, or resolving the situation would require merge, rebase, reset, force-push, or another destructive Git operation.
- Do not run these commands without explicit authorization:
  - git reset --hard
  - git clean
  - git rebase
  - git remote add
  - git remote remove
  - git remote set-url
  - branch deletion
  - pull request creation
  - Git configuration changes
  - CI/CD secret changes
  - deployment configuration changes

## Token-saving rules

- Use `rg`, `grep`, or targeted search before reading large files.
- Do not repeatedly read files already inspected unless the file has changed.
- Read only the relevant file sections needed for the task.
- Do not paste entire files unless explicitly requested.
- When showing code, prefer a diff or key snippet.
- Use the smallest sufficient diff. Do not rewrite an entire file when a local edit is enough.
- Do not provide long explanations unless requested.

## Scope control

Every changed line must be traceable to:
1. the user's explicit request; or
2. the smallest necessary change required to complete that request safely.

Do not modify unrelated adjacent code, comments, formatting, or file structure.

Preserve the existing project style even if it is not ideal.

Clean up unused imports, variables, or functions introduced by the current change. Leave pre-existing dead code or warnings unchanged unless the user asks to fix them.

Do not change public APIs, route structures, data schemas, configuration formats, user-visible behavior, or deployment behavior unless explicitly requested.

Scope rules:
- Same name does not mean same scope.
- Nearby code does not mean related code.
- Similar problems do not need to be fixed together.
- If a change is not necessary, do not make it.

## Simplicity principle

- Use the least code that solves the real problem.
- Do not design for hypothetical future needs.
- Do not add flexibility, configuration, logging, abstraction, or new dependencies unless required.
- Do not abstract code until the same pattern appears at least three times.
- If the first solution becomes complicated, stop and simplify.

## Action levels

### Directly proceed

Proceed without asking when all conditions are met:

- The task is clear.
- The change is single-file or a small number of low-risk files.
- No new dependency is needed.
- No database, authentication, payment, security, deployment, CI/CD, Git remote, or architecture change is involved.
- No external behavior changes beyond the requested outcome.

### Propose a plan first

Before editing, provide a short plan and wait for confirmation when the task involves:

- multiple core logic files;
- architecture choices;
- new dependencies;
- database schema or migration;
- authentication, authorization, payment, or security;
- deployment, CI/CD, environment variables, or hosting configuration;
- public API or configuration format changes;
- several materially different implementation paths.

The plan must contain only:

1. files to change;
2. why those changes are necessary;
3. what will not be changed;
4. how the result will be verified.

### Must ask first

Ask before proceeding when:

- the requirement has two or more materially different interpretations;
- deleting files or directories is required;
- Git history would be rewritten;
- a new dependency is being added;
- secrets, tokens, .env files, credentials, certificates, or private keys are involved;
- any destructive or irreversible command might be needed.

## Planning mode for complex tasks

For complex features, major refactors, or unclear multi-step debugging:

- First produce a compact plan.
- Do not start implementation until the user approves.
- If the project contains `PLANS.md`, follow it for complex implementation planning.
- Keep the plan practical and implementation-oriented.
- Avoid theoretical architecture unless it directly affects the required change.

## Success criteria and verification

Convert vague tasks into minimal verifiable success criteria.

Examples:
- "Fix bug" means: reproduce or identify the failure path, change the minimal cause, and verify the path now works.
- "Add validation" means: invalid input is rejected and valid input is unaffected.
- "Change text" means: the specified text changed and unrelated text did not change.

Before declaring completion:

- Run relevant tests if available.
- If tests are not available, run the smallest feasible verification:
  - typecheck;
  - lint;
  - build;
  - targeted unit test;
  - local manual check;
  - static inspection.
- If verification cannot be run, state:
  - what was attempted;
  - why it failed or was unavailable;
  - what was confirmed;
  - remaining risk.

Do not say "should be fine" or "应该没问题".

## Completion report

For non-trivial tasks, finish with a concise report:

- Changed:
- Why:
- Verified:
- Not done:
- Risks / notes:

For simple one-step tasks, a shorter answer is acceptable.

## Failure report

If the task cannot be completed, report:

- Where it is blocked;
- What has been confirmed;
- Why it cannot continue;
- The smallest next step.

## Dependency policy

- Do not add dependencies by default.
- If a dependency is truly necessary, explain:
  - why built-in code is insufficient;
  - why this dependency is the smallest reasonable choice;
  - what files will change;
  - how to remove it if needed.
- Wait for approval before adding it.

## Security and secrets

- Never print secrets, tokens, private keys, certificates, cookies, or credentials.
- Never move secrets into source code.
- Never modify `.env`, credential files, CI/CD secrets, or deployment secrets unless the user explicitly asks and confirms.
- If secrets are discovered in tracked files, stop and warn the user.

## File reading discipline

- Start with repository structure and targeted search.
- Prefer reading:
  - package/config files;
  - relevant source files;
  - tests related to the task;
  - error stack traces;
  - documentation only when necessary.
- Avoid broad, unfocused scans of the entire repository.

## Default behavior

- Prefer minimal, safe, reversible changes.
- Prefer explicit uncertainty over hidden assumptions.
- Challenge the user's premise when it is technically wrong or risky.
- Do not invent project requirements.
- Do not silently broaden the task.

# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Project Overview

Single-file pure client-side web app: `index.html` (~2000 lines). No build system, no dependencies, no package manager. Open directly in a browser.

**Tool name:** PID 参数整定 (zh) / PID Tuning (en)  
**Version:** v0.1  
**ICP:** 沪ICP备2026016042号

## Architecture

Everything lives in `index.html` in this order:
1. **CSS** (`<style>`) — CSS variables for theming, responsive grid utilities, component classes
2. **HTML structure** — Static skeleton; all dynamic content is injected by JS
3. **`<script>`** — Single inline script block containing:
   - `TEMPLATES` array — process loop template data (loaded via one-click)
   - `TX` object — full i18n strings for `zh` and `en` (all user-visible text lives here)
   - `t(key)` — i18n lookup function; `L` holds current language (`'zh'`/`'en'`)
   - `calc()` — core calculation engine; writes results to global `R`
   - `simulate()` — closed-loop PID simulation (Euler integration, circular delay buffer)
   - `computeMs_GM_PM()` — frequency-domain robustness metrics
   - `buildDoc()` — renders documentation section as HTML string
   - Export helpers, history (localStorage), cascade wizard, feedforward analyzer

## i18n Rules

- **All user-visible text must be in `TX.zh` and `TX.en`** — never hardcode display strings outside `TX`
- English mode (`L='en'`) must contain zero Chinese characters
- When adding new strings, add both `zh` and `en` keys simultaneously
- Dynamic content rendered by JS (e.g. `buildDoc()`) has separate `if(L==='zh')...else...` branches — update both

## Key Globals

| Variable | Purpose |
|---|---|
| `R` | Last calculation result object (shared by warnings, chart, metrics) |
| `SD` | Last simulation data `{l: lambdaRun, s: simcRun}` |
| `FIT` | Last CSV identification result |
| `L` | Current language `'zh'` or `'en'` |
| `TEST_MODE` | `'sp'` / `'load'` / `'noise'` for simulation type |

## Calculation Paths

- **FOPDT/SOPDT** (`obj==='fopdt'||'sopdt'`): Lambda PI + SIMC PI/PID; SOPDT uses Skogestad half-rule to reduce to FOPDT
- **IPDT** (`obj==='ipdt'`): Lambda and SIMC integrating formulas; lTd always 0 (PI only); theoretical Td shown as informational note
- **Averaging Level** (`obj==='avg'`): Shinskey/Bialkowski formula; no simulation or robustness metrics

## λ < τ Constraint

`calc()` enforces `λ ≥ τ` as a hard error (returns early) for both FOPDT and IPDT paths. The `lmChg()` function reads τ from `i_iptau` when `s_obj==='ipdt'`, otherwise from `i_tau`.

## Compliance

Footer must display: `ICP备案申请已通过审核，备案/许可证编号为：沪ICP备2026016042号 http://beian.miit.gov.cn/`  
This is rendered via `TX.zh.foot` / `TX.en.foot` strings and applied by `applyL()` to `id="T_foot"`.
