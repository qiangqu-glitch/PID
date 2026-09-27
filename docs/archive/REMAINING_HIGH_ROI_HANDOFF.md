# PID Tuning Remaining High-ROI Handoff

Updated: 2026-07-13
Baseline: v1.0.0 release worktree

Current release evidence and the completed 1-18 matrix are recorded in `V1_RELEASE_HANDOFF.md`. The remainder of this file is retained as historical context.

## Purpose

This is the current handoff list for remaining high-value ROI work. Older ROI files in this repo are useful history, but many entries there have already shipped in v0.3-v0.8 and should not be treated as active backlog without re-checking `index.html`.

## Just Completed in v0.8.0

- Robustness PM now uses unwrapped phase at gain crossover.
- CSV step quality gate now uses percent of PV span (`abs(dPV / pvRange) * 100 >= 1`).
- CSV IPDT auto-classification is more conservative for short/slow data.
- Conservative / Normal / Aggressive tuning profile selector was added.
- Markdown field summary now includes method basis, limitations, field procedure, and rollback plan.
- Minimal formula regression test added at `tests/formula-regression.test.js`.

Verification already run:

- `node tests/formula-regression.test.js`
- inline `<script>` parse check via Node `new Function(...)`
- `git diff --check`
- staged and commit diff sensitive-keyword scan

## Completed in v0.9.0

- Bad Actor Ranking / Loop Triage: current loop plus saved history are ranked by risk class, OP saturation, robustness, CSV fit score, diagnostic class, and CPM/Harris result.
- Real CSV Parser: `parseCSVLine()` / `parseCSVRows()` now support quoted fields, escaped quotes, semicolon/tab delimiter detection, and decimal comma when the delimiter is not comma.
- Expanded Formula Regression Tests: `tests/formula-regression.test.js` now executes extracted parser/scoring/formatting helpers and checks multiple formula golden cases.
- DCS Conversion Precision Guard: `roundTripLossSec()` checks minute-display round-trip loss and warns when displayed precision can alter Ti/Td materially.
- Extreme Time-Axis Engineering Format: simulation, fit, and diagnostic time labels use `formatTime()` for microseconds / milliseconds / seconds / minutes / hours.
- Field Validation Evidence Record: original parameters, applied parameters, validation status, rollback trigger, and notes are stored in history/share state and exported in TXT/Markdown.

## Remaining Work After v0.9.0

No outstanding high-ROI items remain from the six-item list in this handoff. The sections below are retained as historical implementation notes and future enhancement context, not as active backlog.

## Historical High-ROI Work Notes

### P1. Bad Actor Ranking / Loop Triage

Status: completed in v0.9.0.

Why it matters: plant engineers usually need to decide which loop to fix first. The app already computes risk signals, diagnostics, saturation, robustness, Harris/CPM, fit quality, and history records, but it does not combine them into a ranked action list.

Smallest useful scope:

- Add a "Bad Actor Ranking" export/view based on saved history plus current diagnostic result.
- Score each loop with transparent weighted factors:
  - sustained oscillation or stiction diagnosis
  - OP saturation percent
  - low CPM/Harris index
  - poor robustness (`Ms > 2`, `GM < 2`, `PM < 30`)
  - dead-time dominant ratio (`tau / T`)
  - weak CSV fit quality or short observation warning
- Output top loops with "why ranked high" and "next action".

Keep out of scope:

- no plant-wide database
- no cloud sync
- no automatic retuning
- no hidden ML ranking

Suggested verification:

- synthetic saved-history entries produce deterministic ranking
- current-loop diagnostic can be included without saved history
- ranking explains every score component in Chinese and English

### P2. Real CSV Parser for Quoted Fields and Locale Numbers

Status: completed in v0.9.0. `cleanCSVData()` still handles BOM/mixed line endings, and parser helpers now handle quoted fields and decimal comma for semicolon/tab files.

Why it matters: DCS/Excel exports often contain quoted timestamps, tag names, comments, or comma decimals. A single bad split can corrupt time/PV/OP columns.

Smallest useful scope:

- Replace ad hoc row splitting with a small dependency-free CSV tokenizer supporting:
  - quoted fields
  - escaped quotes
  - comma, semicolon, tab delimiter auto-detection
  - optional decimal comma only when delimiter is not comma
- Preserve current column mapping UI.

Suggested verification:

- quoted header: `"time, sec",PV,OP`
- semicolon file with decimal commas: `0,0;10,5;40,0`
- mixed empty lines and BOM still parse
- existing simple CSV behavior unchanged

### P3. Expand Formula Regression Tests Beyond Static Sentinels

Status: completed in v0.9.0. Tests now execute extracted helpers and formula golden cases.

Why it matters: the app is a large single-file calculator. The new test catches key source regressions, but it does not execute `calc()`, CSV identification, or controller conversion paths against numerical golden cases.

Smallest useful scope:

- Extract or expose pure calculation helpers in a testable way without changing browser behavior.
- Add golden tests for:
  - FOPDT Lambda PI
  - FOPDT Rivera IMC-PID
  - SOPDT SIMC PID series-to-ISA conversion
  - IPDT Lambda and SIMC PI
  - Series PID feasibility boundary (`Td / Ti <= 0.25`)
  - DCS conversion precision
  - CSV FOPDT/IPDT/SOPDT identification on synthetic data

Keep out of scope:

- no package manager required
- no browser automation unless UI behavior is changed

Suggested verification:

- `node tests/formula-regression.test.js`
- add a second test file only if the first becomes too broad

### P4. DCS Conversion Precision Guard

Status: completed in v0.9.0. `roundTripLossSec()` powers the DCS minute-conversion precision warning.

Why it matters: field engineers may copy rounded values into DCS systems that use minutes, repeats/min, proportional band, or vendor-specific PID structures. Rounding can create avoidable mismatch, especially for small `Ti`/`Td`.

Smallest useful scope:

- In the DCS conversion table, flag values where displayed precision can alter the original by more than 0.1-0.5%.
- Prefer showing an extra precision digit instead of adding a new workflow.
- Add an export note for units: seconds vs minutes, gain vs PB, repeats/min vs integral time.

Suggested verification:

- test a small `Ti` such as `0.35 s`
- test minute-based conversion round-trip
- confirm no warning for ordinary values like `Ti=60 s`

### P5. Chart Axis Engineering Format for Extreme Time Scales

Status: completed in v0.9.0. Time axes now use `formatTime()`.

Why it matters: extreme fast/slow loops can render unreadable labels such as tiny decimals or huge seconds. This is mostly a usability issue, but it affects trust in results during edge-case reviews.

Smallest useful scope:

- Add one formatter for chart axis time labels:
  - microseconds / milliseconds / seconds / minutes / hours
- Apply to main simulation, fit chart, diagnostic chart only where values are time axes.

Suggested verification:

- `T=0.01 s`, `tau=0.001 s`
- `T=10000 s`, `tau=1000 s`
- labels remain readable in Chinese and English

### P6. Field Validation Evidence Record

Status: completed in v0.9.0. Validation evidence now includes original parameters, applied parameters, status, rollback trigger, and notes.

Why it matters: in real plants, "approved for download" usually needs a small-step result, operator acceptance, and rollback values. A compact record improves field discipline without adding a database.

Smallest useful scope:

- Add optional fields for:
  - pre-download Kc/Ti/Td
  - post-download small-step result
  - operator/engineer note
  - rollback trigger observed
- Include these in TXT/MD exports and history.

Suggested verification:

- blank fields do not clutter normal export
- entered validation fields persist in history/share state
- Markdown output remains concise

## Medium ROI / Defer Unless Requested

- ISE/ITAE optimizer: useful for advanced users, but higher complexity and easier to misuse than Lambda/SIMC.
- FFT/system identification: valuable only for users with good-quality data and enough sampling discipline.
- More detailed valve hysteresis compensation: do diagnosis first; compensation without maintenance can hide equipment problems.
- Multi-loop or MIMO decoupling: too large for the current single-file tool unless a user brings a concrete plant case.

## Do Not Prioritize

- Online adaptive tuning / OAT.
- ARX/ARMAX modeling framework.
- MPC/DMC framework.
- Cloud parameter sync.
- Plant-wide database.

Reason: all have high implementation and validation cost. They also change the product from a lightweight engineering calculator into a larger control-performance platform.

## Implementation Notes for the Next Agent

- Main app remains `index.html`; avoid broad rewrites.
- All user-visible strings must be added to both `TX.zh` and `TX.en`.
- Use the existing style: compact functions, no dependencies, browser-openable HTML.
- Keep tests dependency-free unless the user explicitly approves a new toolchain.
- Before changing ranking/diagnostics, inspect:
  - `getRiskRows()`
  - `diagnoseTrend()`
  - `validationRecord()`
  - `saveHist()` / `loadHist()`
  - `buildSummaryMarkdown()`
- Before changing CSV logic, inspect:
  - `cleanCSVData()`
  - `parseCSV()`
  - `fitFOPDT()`
  - `setFitWindowDefaults()`
